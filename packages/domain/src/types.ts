/**
 * The shapes the database returns (snake_case columns mapped to camelCase by the query layer).
 * They mirror `db/migrations/*.sql`; when a migration adds a column, the type here changes in the
 * same commit so the API cannot drift from the schema silently.
 */

import type { Stage } from "./workflow.ts";

export type MemberRole = "owner" | "producer" | "writer" | "artist" | "reviewer" | "viewer";

export type AssetKind =
  | "script"
  | "reference"
  | "storyboard"
  | "render"
  | "audio"
  | "document"
  | "other";

export type ShotStatus =
  | "planned"
  | "prompted"
  | "rendering"
  | "review"
  | "accepted"
  | "rejected";

export type ApprovalTarget = "writing" | "visuals" | "asset" | "shot" | "final";

export type ApprovalDecision = "approved" | "rejected";

/** An ISO-8601 timestamp as Postgres returns it. */
export type Timestamp = string;

export type Tenant = {
  id: string;
  slug: string;
  name: string;
  createdAt: Timestamp;
};

export type Member = {
  tenantId: string;
  userId: string;
  role: MemberRole;
  createdAt: Timestamp;
};

export type Project = {
  id: string;
  tenantId: string;
  title: string;
  logline: string | null;
  stage: Stage;
  writingApprovedAt: Timestamp | null;
  visualsApprovedAt: Timestamp | null;
  /** Increments on every update; the API can use it for optimistic concurrency. */
  revision: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type Asset = {
  id: string;
  tenantId: string;
  projectId: string;
  kind: AssetKind;
  name: string;
  mimeType: string;
  /** Highest version recorded; 0 until the first version is added. */
  latestVersion: number;
  createdBy: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type AssetVersion = {
  id: string;
  tenantId: string;
  assetId: string;
  version: number;
  /** R2 object key. The bytes never live in Postgres. */
  r2Key: string;
  sizeBytes: number;
  checksumSha256: string;
  createdBy: string;
  createdAt: Timestamp;
};

export type Shot = {
  id: string;
  tenantId: string;
  projectId: string;
  sceneNo: number;
  shotNo: number;
  description: string | null;
  status: ShotStatus;
  provider: string | null;
  model: string | null;
  promptText: string | null;
  promptVersion: string | null;
  /** Always 0 while the zero-cost policy holds; a paid value cannot be stored. */
  estimatedCostUsd: number;
  createdAt: Timestamp;
  updatedAt: Timestamp;
};

export type Approval = {
  id: string;
  tenantId: string;
  projectId: string;
  targetKind: ApprovalTarget;
  targetId: string | null;
  decision: ApprovalDecision;
  decidedBy: string;
  note: string | null;
  createdAt: Timestamp;
};

export type AuditEvent = {
  id: number;
  tenantId: string;
  actorId: string | null;
  action: string;
  targetKind: string | null;
  targetId: string | null;
  detail: Record<string, unknown>;
  createdAt: Timestamp;
};
