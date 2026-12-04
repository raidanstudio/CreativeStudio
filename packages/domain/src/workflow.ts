/**
 * The production pipeline, as data the API, the database and the UI all agree on.
 *
 * `docs/EXECUTION-PLAN.md` gate: Writing → Visual Development → Production → Review → Final, and
 * "no Production until Writing and Visual Development have explicit approved states". The database
 * enforces the approval half with a CHECK constraint; this module states the same rule in a form
 * every caller can share, so a 422 from the API and a rejection from Postgres give one answer.
 */

export const STAGES = [
  "writing",
  "visual_development",
  "production",
  "review",
  "final"
] as const;

export type Stage = (typeof STAGES)[number];

/** The stages that are only reachable once both creative approvals exist. */
const GATED_STAGES: ReadonlySet<Stage> = new Set<Stage>(["production", "review", "final"]);

/** Forward edges only, plus the single rework edge the pipeline diagram defines. */
const EDGES: Readonly<Record<Stage, readonly Stage[]>> = {
  writing: ["visual_development"],
  visual_development: ["production"],
  production: ["review"],
  review: ["production", "final"],
  final: []
};

export type ApprovalState = {
  writing: boolean;
  visuals: boolean;
};

export type TransitionCode =
  | "OK"
  | "SAME_STAGE"
  | "UNKNOWN_STAGE"
  | "TRANSITION_NOT_ALLOWED"
  | "PRODUCTION_REQUIRES_APPROVALS";

export type TransitionResult = {
  allowed: boolean;
  code: TransitionCode;
  /** Codes for approvals that are missing, in pipeline order. Empty when nothing is missing. */
  missing: string[];
};

/** @param value raw input, typically from a request body */
export function isStage(value: unknown): value is Stage {
  return typeof value === "string" && (STAGES as readonly string[]).includes(value);
}

/** @param stage */
export function isGated(stage: Stage): boolean {
  return GATED_STAGES.has(stage);
}

/**
 * Answers whether one stage change is legal. It never mutates anything and never reads I/O: the
 * caller decides how to persist an allowed change and how to report a refused one.
 * @param from current stage
 * @param to requested stage
 * @param approvals which creative approvals exist
 */
export function canTransition(from: Stage, to: Stage, approvals: ApprovalState): TransitionResult {
  if (!isStage(from) || !isStage(to)) {
    return { allowed: false, code: "UNKNOWN_STAGE", missing: [] };
  }

  if (from === to) {
    return { allowed: false, code: "SAME_STAGE", missing: [] };
  }

  if (!EDGES[from].includes(to)) {
    return { allowed: false, code: "TRANSITION_NOT_ALLOWED", missing: [] };
  }

  const missing = missingApprovals(approvals);
  // Review is gated too: a project cannot reach review without the work it reviews.
  if (isGated(to) && missing.length > 0) {
    return { allowed: false, code: "PRODUCTION_REQUIRES_APPROVALS", missing };
  }

  return { allowed: true, code: "OK", missing: [] };
}

/** @param approvals which creative approvals exist */
export function missingApprovals(approvals: ApprovalState): string[] {
  const missing: string[] = [];
  if (!approvals.writing) missing.push("writing");
  if (!approvals.visuals) missing.push("visuals");
  return missing;
}

/**
 * The stage that follows, or null at the end of the pipeline. `review` forks, so a caller that
 * needs a single next stage gets the accepting path and must ask for rework explicitly.
 * @param stage
 */
export function nextStage(stage: Stage): Stage | null {
  if (stage === "review") return "final";
  const edges = EDGES[stage];
  return edges[0] ?? null;
}
