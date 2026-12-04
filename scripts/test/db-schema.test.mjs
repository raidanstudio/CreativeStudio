/**
 * The schema is only "done" if it has executed. These tests run the real migration files against
 * PGlite (PostgreSQL compiled to WASM) and then try to break the guarantees the design claims:
 * tenant isolation, the production gate, immutable history, and zero-cost shots.
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { PGlite } from "@electric-sql/pglite";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  applyMigrations,
  checksumOf,
  detectDrift,
  loadMigrations,
  MigrationDriftError
} from "../lib/migrate.mjs";
import { runAudit } from "../lib/db-audit.mjs";

const HERE = dirname(fileURLToPath(import.meta.url));
const MIGRATIONS = join(HERE, "..", "..", "db", "migrations");

const TENANT_A = "11111111-1111-4111-8111-111111111111";
const TENANT_B = "22222222-2222-4222-8222-222222222222";
const USER_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const USER_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const USER_VIEWER = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";
const PROJECT_A = "10000000-0000-4000-8000-00000000000a";
const PROJECT_B = "10000000-0000-4000-8000-00000000000b";
const ASSET_A = "20000000-0000-4000-8000-00000000000a";

/** @type {PGlite} */
let pg;
/** @type {{exec: (sql: string) => Promise<unknown>, query: (sql: string, params?: unknown[]) => Promise<any>}} */
let db;

const adapt = (instance) => ({
  exec: (sql) => instance.exec(sql),
  query: (sql, params) => instance.query(sql, params)
});

async function seedTenant(id, slug, name) {
  await db.query("insert into public.tenants (id, slug, name) values ($1, $2, $3)", [id, slug, name]);
}

async function seedMember(tenantId, userId, role) {
  await db.query("insert into public.members (tenant_id, user_id, role) values ($1, $2, $3)", [
    tenantId,
    userId,
    role
  ]);
}

async function seedProject(tenantId, id, title, stage = "writing") {
  await db.query(
    "insert into public.projects (id, tenant_id, title, stage) values ($1, $2, $3, $4)",
    [id, tenantId, title, stage]
  );
}

async function seedAsset(tenantId = TENANT_A, projectId = PROJECT_A, id = ASSET_A) {
  await db.query(
    `insert into public.assets (id, tenant_id, project_id, kind, name, mime_type, created_by)
     values ($1, $2, $3, 'render', 'shot-1.png', 'image/png', $4)`,
    [id, tenantId, projectId, USER_A]
  );
}

async function seedVersion(version, r2Key = `studio/${version}.png`, assetId = ASSET_A, tenantId = TENANT_A) {
  await db.query(
    `insert into public.asset_versions
       (tenant_id, asset_id, version, r2_key, size_bytes, checksum_sha256, created_by)
     values ($1, $2, $3, $4, 1024, $5, $6)`,
    [tenantId, assetId, version, r2Key, "a".repeat(64), USER_A]
  );
}

async function seedShot(sceneNo, shotNo, tenantId = TENANT_A, projectId = PROJECT_A) {
  await db.query(
    `insert into public.shots (tenant_id, project_id, scene_no, shot_no)
     values ($1, $2, $3, $4)`,
    [tenantId, projectId, sceneNo, shotNo]
  );
}

async function asUser(userId) {
  await db.exec("set role authenticated");
  await db.query("select set_config('request.jwt.claim.sub', $1, false)", [userId]);
}

async function asAnon() {
  await db.exec("set role anon");
}

beforeAll(async () => {
  pg = await PGlite.create();
  db = adapt(pg);
  await applyMigrations({ db, dir: MIGRATIONS });
}, 120_000);

afterAll(async () => {
  await pg?.close();
});

beforeEach(async () => {
  await db.exec("reset role; reset all;");
  await db.exec("truncate table public.tenants restart identity cascade");
});

afterEach(async () => {
  await db.exec("reset role; reset all;");
});

describe("migration runner", () => {
  it("applied every file exactly once", async () => {
    const history = await db.query("select version from public.schema_migrations order by version");
    expect(history.rows.map((row) => row.version)).toEqual(["0001", "0002", "0003", "0004"]);
  });

  it("is idempotent", async () => {
    const result = await applyMigrations({ db, dir: MIGRATIONS });
    expect(result.total).toBe(4);
    expect(result.alreadyApplied).toBe(4);
    expect(result.applied).toEqual([]);
    expect(result.pending).toEqual([]);
  });

  it("hashes line endings the same way, so a CRLF checkout is not false drift", () => {
    expect(checksumOf("select 1;\r\nselect 2;\r\n")).toBe(checksumOf("select 1;\nselect 2;\n"));
    expect(checksumOf("select 1;")).not.toBe(checksumOf("select 2;"));
  });

  it("loads files in version order", async () => {
    const migrations = await loadMigrations(MIGRATIONS);
    expect(migrations.map((migration) => migration.version)).toEqual(["0001", "0002", "0003", "0004"]);
  });

  it("detects a changed checksum and a deleted file without a database", () => {
    const migrations = [{ version: "0001", checksum: "new", filename: "0001_identity.sql" }];
    const applied = new Map([
      ["0001", { name: "identity", checksum: "old" }],
      ["0002", { name: "gone", checksum: "x" }]
    ]);
    const { drift, pending } = detectDrift(migrations, applied);
    expect(drift.map((entry) => entry.version)).toEqual(["0001", "0002"]);
    expect(pending).toEqual([]);
  });

  it("refuses to run when an applied file changed", async () => {
    const dir = await mkdtemp(join(tmpdir(), "raidan-migrations-"));
    try {
      for (const name of ["0001_identity.sql", "0002_projects_assets.sql", "0003_workflow_audit.sql", "0004_rls.sql"]) {
        const source = await readFile(join(MIGRATIONS, name), "utf8");
        const body = name === "0002_projects_assets.sql" ? `${source}\n-- edited after being applied\n` : source;
        await writeFile(join(dir, name), body, "utf8");
      }
      await expect(applyMigrations({ db, dir })).rejects.toBeInstanceOf(MigrationDriftError);
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe("tenant isolation (RLS)", () => {
  beforeEach(async () => {
    await seedTenant(TENANT_A, "studio-a", "Studio A");
    await seedTenant(TENANT_B, "studio-b", "Studio B");
    await seedMember(TENANT_A, USER_A, "owner");
    await seedMember(TENANT_B, USER_B, "owner");
    await seedProject(TENANT_A, PROJECT_A, "Project A");
    await seedProject(TENANT_B, PROJECT_B, "Project B");
  });

  it("shows one tenant's rows to its member and nothing else", async () => {
    await asUser(USER_A);
    const rows = await db.query("select title from public.projects");
    expect(rows.rows).toEqual([{ title: "Project A" }]);
  });

  it("keeps the other tenant's rows invisible, not merely unchangeable", async () => {
    await asUser(USER_B);
    const rows = await db.query("select id from public.projects");
    expect(rows.rows).toEqual([{ id: PROJECT_B }]);
  });

  it("cannot update a row it cannot see", async () => {
    await asUser(USER_A);
    await db.query("update public.projects set title = 'hijacked' where id = $1", [PROJECT_B]);
    await db.exec("reset role");
    const check = await db.query("select title from public.projects where id = $1", [PROJECT_B]);
    expect(check.rows).toEqual([{ title: "Project B" }]);
  });

  it("cannot insert a row into another tenant", async () => {
    await asUser(USER_A);
    await expect(
      db.query("insert into public.projects (tenant_id, title) values ($1, 'smuggled')", [TENANT_B])
    ).rejects.toThrow(/row-level security/i);
  });

  it("lets a viewer read but not write", async () => {
    await seedMember(TENANT_A, USER_VIEWER, "viewer");
    await seedProject(TENANT_A, "10000000-0000-4000-8000-00000000000c", "Visible");

    await asUser(USER_VIEWER);
    const rows = await db.query("select title from public.projects order by title");
    expect(rows.rows).toHaveLength(2);

    await expect(
      db.query("insert into public.projects (tenant_id, title) values ($1, 'not mine to add')", [TENANT_A])
    ).rejects.toThrow(/row-level security/i);
  });

  it("gives anon no way in at all", async () => {
    await asAnon();
    await expect(db.query("select * from public.tenants")).rejects.toThrow(/permission denied/i);
  });
});

describe("production gate", () => {
  beforeEach(async () => {
    await seedTenant(TENANT_A, "studio-a", "Studio A");
    await seedMember(TENANT_A, USER_A, "owner");
    await seedProject(TENANT_A, PROJECT_A, "Gated");
  });

  it("rejects production at the table level while approvals are missing", async () => {
    await expect(
      db.query("update public.projects set stage = 'production' where id = $1", [PROJECT_A])
    ).rejects.toThrow(/projects_stage_requires_approvals|check constraint/i);
  });

  it("stamps the project from an approval row, then allows production", async () => {
    await asUser(USER_A);

    await db.query(
      `insert into public.approvals (tenant_id, project_id, target_kind, decision, decided_by)
       values ($1, $2, 'writing', 'approved', $3)`,
      [TENANT_A, PROJECT_A, USER_A]
    );
    const afterWriting = await db.query(
      "select writing_approved_at, visuals_approved_at from public.projects where id = $1",
      [PROJECT_A]
    );
    expect(afterWriting.rows[0].writing_approved_at).not.toBeNull();
    expect(afterWriting.rows[0].visuals_approved_at).toBeNull();

    // Still gated: one approval is not enough.
    await expect(
      db.query("update public.projects set stage = 'production' where id = $1", [PROJECT_A])
    ).rejects.toThrow(/projects_stage_requires_approvals|check constraint/i);

    await db.query(
      `insert into public.approvals (tenant_id, project_id, target_kind, decision, decided_by)
       values ($1, $2, 'visuals', 'approved', $3)`,
      [TENANT_A, PROJECT_A, USER_A]
    );
    await db.query("update public.projects set stage = 'production' where id = $1", [PROJECT_A]);

    const project = await db.query(
      "select stage, revision, writing_approved_at, visuals_approved_at from public.projects where id = $1",
      [PROJECT_A]
    );
    expect(project.rows[0].stage).toBe("production");
    expect(project.rows[0].visuals_approved_at).not.toBeNull();
    expect(project.rows[0].revision).toBeGreaterThan(1);
  });

  it("does not treat a rejection as an approval", async () => {
    await asUser(USER_A);
    await db.query(
      `insert into public.approvals (tenant_id, project_id, target_kind, decision, decided_by, note)
       values ($1, $2, 'writing', 'rejected', $3, 'rewrite act two')`,
      [TENANT_A, PROJECT_A, USER_A]
    );
    const project = await db.query(
      "select writing_approved_at from public.projects where id = $1",
      [PROJECT_A]
    );
    expect(project.rows[0].writing_approved_at).toBeNull();
  });

  it("requires a target for an asset or shot approval", async () => {
    await expect(
      db.query(
        `insert into public.approvals (tenant_id, project_id, target_kind, decision, decided_by)
         values ($1, $2, 'asset', 'approved', $3)`,
        [TENANT_A, PROJECT_A, USER_A]
      )
    ).rejects.toThrow(/approvals_target_matches_kind|check constraint/i);
  });
});

describe("assets and versions", () => {
  beforeEach(async () => {
    await seedTenant(TENANT_A, "studio-a", "Studio A");
    await seedTenant(TENANT_B, "studio-b", "Studio B");
    await seedMember(TENANT_A, USER_A, "owner");
    await seedMember(TENANT_B, USER_B, "owner");
    await seedProject(TENANT_A, PROJECT_A, "Project A");
    await seedProject(TENANT_B, PROJECT_B, "Project B");
  });

  it("records metadata without any binary column", async () => {
    await seedAsset();
    const asset = await db.query("select name, mime_type, latest_version from public.assets");
    expect(asset.rows).toEqual([{ name: "shot-1.png", mime_type: "image/png", latest_version: 0 }]);
  });

  it("bumps latest_version from the version rows", async () => {
    await seedAsset();
    await seedVersion(1, "studio/a-v1.png");
    await seedVersion(2, "studio/a-v2.png");
    const asset = await db.query("select latest_version from public.assets where id = $1", [ASSET_A]);
    expect(asset.rows[0].latest_version).toBe(2);
  });

  it("refuses to rewrite or delete a version, even for the owner role", async () => {
    await seedAsset();
    await seedVersion(1);

    await expect(
      db.query("update public.asset_versions set size_bytes = 1 where asset_id = $1", [ASSET_A])
    ).rejects.toThrow(/append-only/i);
    await expect(
      db.query("delete from public.asset_versions where asset_id = $1", [ASSET_A])
    ).rejects.toThrow(/append-only/i);

    const rows = await db.query("select version from public.asset_versions");
    expect(rows.rows).toEqual([{ version: 1 }]);
  });

  it("gives a request role no UPDATE privilege on a version, so history cannot move", async () => {
    await seedAsset();
    await seedVersion(1);

    await asUser(USER_A);
    // No column-level filter to slip past: the grant itself does not include UPDATE.
    await expect(
      db.query("update public.asset_versions set size_bytes = 9 where asset_id = $1", [ASSET_A])
    ).rejects.toThrow(/permission denied/i);
    await db.exec("reset role");

    const rows = await db.query("select size_bytes from public.asset_versions where asset_id = $1", [ASSET_A]);
    expect(rows.rows[0].size_bytes).toBe(1024);
  });

  it("refuses a duplicate object key and a duplicate version number", async () => {
    await seedAsset();
    await seedVersion(1, "studio/same.png");
    await expect(seedVersion(2, "studio/same.png")).rejects.toThrow(/duplicate key/i);
    await expect(seedVersion(1, "studio/other.png")).rejects.toThrow(/duplicate key/i);
  });

  it("cannot attach an asset or a version to another tenant's parent", async () => {
    await seedAsset();
    await expect(
      db.query(
        `insert into public.assets (tenant_id, project_id, kind, name, mime_type, created_by)
         values ($1, $2, 'render', 'x.png', 'image/png', $3)`,
        [TENANT_B, PROJECT_A, USER_B]
      )
    ).rejects.toThrow(/foreign key/i);
    await expect(seedVersion(1, "studio/x.png", ASSET_A, TENANT_B)).rejects.toThrow(/foreign key/i);
  });

  it("validates mime type and checksum shape", async () => {
    await seedAsset();
    await expect(
      db.query(
        `insert into public.assets (tenant_id, project_id, kind, name, mime_type, created_by)
         values ($1, $2, 'render', 'y', 'not-a-mime', $3)`,
        [TENANT_A, PROJECT_A, USER_A]
      )
    ).rejects.toThrow(/mime_type|check constraint/i);

    await expect(
      db.query(
        `insert into public.asset_versions
           (tenant_id, asset_id, version, r2_key, size_bytes, checksum_sha256, created_by)
         values ($1, $2, 3, 'studio/three.png', 1, 'short', $3)`,
        [TENANT_A, ASSET_A, USER_A]
      )
    ).rejects.toThrow(/checksum_sha256|check constraint/i);
  });
});

describe("shots and audit", () => {
  beforeEach(async () => {
    await seedTenant(TENANT_A, "studio-a", "Studio A");
    await seedMember(TENANT_A, USER_A, "owner");
    await seedProject(TENANT_A, PROJECT_A, "Project A");
    await seedAsset();
  });

  it("stores a free shot and refuses a paid one", async () => {
    await db.query(
      `insert into public.shots (tenant_id, project_id, scene_no, shot_no, description)
       values ($1, $2, 1, 1, 'establishing')`,
      [TENANT_A, PROJECT_A]
    );
    const shot = await db.query("select estimated_cost_usd::text as cost from public.shots");
    expect(shot.rows[0].cost).toBe("0.00");

    await expect(
      db.query(
        `insert into public.shots (tenant_id, project_id, scene_no, shot_no, estimated_cost_usd)
         values ($1, $2, 1, 2, 1.50)`,
        [TENANT_A, PROJECT_A]
      )
    ).rejects.toThrow(/estimated_cost_usd|check constraint/i);
  });

  it("refuses two shots with the same scene and shot number", async () => {
    await seedShot(1, 1);
    await expect(seedShot(1, 1)).rejects.toThrow(/duplicate key/i);
  });

  it("appends audit events and refuses to rewrite them", async () => {
    await db.query(
      `insert into public.audit_events (tenant_id, actor_id, action, target_kind, target_id)
       values ($1, $2, 'project.created', 'project', $3)`,
      [TENANT_A, USER_A, PROJECT_A]
    );
    await expect(
      db.query("update public.audit_events set action = 'erased'")
    ).rejects.toThrow(/append-only/i);
    await expect(db.query("delete from public.audit_events")).rejects.toThrow(/append-only/i);
  });
});

describe("post-apply audit", () => {
  it("passes on the migrated schema", async () => {
    const report = await runAudit({ db, dir: MIGRATIONS });
    const failures = report.checks.filter((check) => check.status === "fail");
    expect(failures).toEqual([]);
    expect(report.ok).toBe(true);
    expect(report.migrations.applied).toBe(4);
    expect(report.migrations.pending).toEqual([]);
  });

  it("fails when a table loses row level security", async () => {
    await db.exec("alter table public.shots disable row level security");
    try {
      const report = await runAudit({ db, dir: MIGRATIONS });
      expect(report.ok).toBe(false);
      expect(report.checks.find((check) => check.id === "rls:shots")?.status).toBe("fail");
    } finally {
      await db.exec("alter table public.shots enable row level security");
    }
  });

  it("fails when anon gains a privilege", async () => {
    await db.exec("grant select on public.tenants to anon");
    try {
      const report = await runAudit({ db, dir: MIGRATIONS });
      expect(report.ok).toBe(false);
      expect(report.checks.find((check) => check.id === "grants:anon")?.status).toBe("fail");
    } finally {
      await db.exec("revoke select on public.tenants from anon");
    }
  });
});
