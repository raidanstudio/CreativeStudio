import type { AuditRecord } from "@raidan/domain";

/** Where an audit record goes. Injected so a test can assert without a log. */
export type AuditSink = {
  record(event: AuditRecord): void;
};

/**
 * One JSON line per record. The record is already redacted by
 * `createAuditRecord`, so nothing credential-shaped can reach the log from here.
 */
export const consoleAuditSink: AuditSink = {
  record(event) {
    console.log(JSON.stringify({ audit: event }));
  }
};

/** Collects records in memory. Used by tests and by any future in-process sink. */
export function createMemoryAuditSink(): AuditSink & { events: AuditRecord[] } {
  const events: AuditRecord[] = [];
  return {
    events,
    record(event) {
      events.push(event);
    }
  };
}
