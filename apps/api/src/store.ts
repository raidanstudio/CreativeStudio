import type { Project, Stage } from "@raidan/domain";

/** The result of asking the store to move a project. A refusal carries the domain code. */
export type AdvanceResult =
  | { ok: true; project: Project }
  | { ok: false; code: string };

/**
 * The persistence boundary the API needs, and nothing more.
 *
 * Phase 4 deliberately ships without a live database: the interface is injected
 * so tests use an in-memory store and the deployed Worker answers
 * `STORE_NOT_CONFIGURED` until the owner applies the Phase 3 migrations. That
 * keeps "no database" an explicit state rather than a silent failure.
 */
export type ProjectStore = {
  get(tenantId: string, projectId: string): Promise<Project | null>;
  advance(tenantId: string, projectId: string, stage: Stage): Promise<AdvanceResult>;
};
