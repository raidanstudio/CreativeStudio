/**
 * The audit record every protected action emits.
 *
 * It is deliberately a plain object with a fixed shape: it can be logged as one
 * JSON line, written to `audit_events` later, or asserted in a test. Redaction
 * happens here, at construction, so no caller can forget it.
 */

export type AuditOutcome = "allowed" | "denied" | "error";

export type AuditInput = {
  actorId: string | null;
  tenantId?: string | null;
  action: string;
  outcome: AuditOutcome;
  targetKind?: string | null;
  targetId?: string | null;
  correlationId: string;
  detail?: Record<string, unknown>;
  /** Epoch milliseconds; injected by tests. */
  now?: number;
};

export type AuditRecord = {
  at: string;
  actorId: string | null;
  tenantId: string | null;
  action: string;
  outcome: AuditOutcome;
  targetKind: string | null;
  targetId: string | null;
  correlationId: string;
  detail: Record<string, unknown>;
};

const REDACTED = "[redacted]";
const UNSERIALIZABLE = "[unserializable]";
const SENSITIVE_KEY = /authorization|token|secret|password|api[-_]?key|credential|cookie/i;
const MAX_DEPTH = 6;

function redactValue(value: unknown, depth: number, stack: WeakSet<object>): unknown {
  if (value === null || typeof value !== "object") return value;
  if (depth >= MAX_DEPTH) return UNSERIALIZABLE;
  // Only the current path counts: the same object appearing twice in a tree is
  // duplicated, not unserializable. A true cycle is caught here.
  if (stack.has(value)) return UNSERIALIZABLE;
  stack.add(value);

  let result: unknown;
  if (Array.isArray(value)) {
    result = value.map((entry) => redactValue(entry, depth + 1, stack));
  } else {
    const output: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(value)) {
      output[key] = SENSITIVE_KEY.test(key) ? REDACTED : redactValue(entry, depth + 1, stack);
    }
    result = output;
  }

  stack.delete(value);
  return result;
}

/** Deep-copies `detail` with every credential-shaped key replaced. */
export function redact(detail: Record<string, unknown>): Record<string, unknown> {
  const redacted = redactValue(detail, 0, new WeakSet<object>());
  return typeof redacted === "object" && redacted !== null && !Array.isArray(redacted)
    ? (redacted as Record<string, unknown>)
    : {};
}

export function createAuditRecord(input: AuditInput): AuditRecord {
  if (typeof input.action !== "string" || input.action.trim() === "") {
    throw new RangeError("createAuditRecord: action must be a non-empty string");
  }
  if (typeof input.correlationId !== "string" || input.correlationId.trim() === "") {
    throw new RangeError("createAuditRecord: correlationId must be a non-empty string");
  }

  return {
    at: new Date(input.now ?? Date.now()).toISOString(),
    actorId: input.actorId,
    tenantId: input.tenantId ?? null,
    action: input.action,
    outcome: input.outcome,
    targetKind: input.targetKind ?? null,
    targetId: input.targetId ?? null,
    correlationId: input.correlationId,
    detail: redact(input.detail ?? {})
  };
}
