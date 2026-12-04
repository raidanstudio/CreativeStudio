export const DOMAIN_VERSION = "0.1.0";

export { createAuditRecord, redact } from "./audit.ts";
export type { AuditInput, AuditOutcome, AuditRecord } from "./audit.ts";

export {
  canTransition,
  isGated,
  isStage,
  missingApprovals,
  nextStage,
  STAGES
} from "./workflow.ts";
export type {
  ApprovalState,
  Stage,
  TransitionCode,
  TransitionResult
} from "./workflow.ts";

export type {
  Approval,
  ApprovalDecision,
  ApprovalTarget,
  Asset,
  AssetKind,
  AssetVersion,
  AuditEvent,
  Member,
  MemberRole,
  Project,
  Shot,
  ShotStatus,
  Tenant,
  Timestamp
} from "./types.ts";
