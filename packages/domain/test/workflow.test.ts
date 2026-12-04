import { describe, expect, it } from "vitest";
import {
  canTransition,
  isGated,
  isStage,
  missingApprovals,
  nextStage,
  STAGES,
  type ApprovalState,
  type Stage
} from "../src/index.ts";

const NONE: ApprovalState = { writing: false, visuals: false };
const BOTH: ApprovalState = { writing: true, visuals: true };

describe("stage vocabulary", () => {
  it("lists the pipeline in order", () => {
    expect(STAGES).toEqual(["writing", "visual_development", "production", "review", "final"]);
  });

  it("recognises only the declared stages", () => {
    expect(isStage("production")).toBe(true);
    expect(isStage("Production")).toBe(false);
    expect(isStage("staging")).toBe(false);
    expect(isStage(7)).toBe(false);
  });

  it("marks the stages that require both approvals", () => {
    expect(isGated("writing")).toBe(false);
    expect(isGated("visual_development")).toBe(false);
    expect(isGated("production")).toBe(true);
    expect(isGated("review")).toBe(true);
    expect(isGated("final")).toBe(true);
  });
});

describe("canTransition", () => {
  it("allows the pre-approval steps without approvals", () => {
    expect(canTransition("writing", "visual_development", NONE)).toEqual({
      allowed: true,
      code: "OK",
      missing: []
    });
  });

  it("refuses production while both approvals are missing, and names them in order", () => {
    const result = canTransition("visual_development", "production", NONE);
    expect(result.allowed).toBe(false);
    expect(result.code).toBe("PRODUCTION_REQUIRES_APPROVALS");
    expect(result.missing).toEqual(["writing", "visuals"]);
  });

  it("names only the approval that is still missing", () => {
    const result = canTransition("visual_development", "production", { writing: true, visuals: false });
    expect(result.missing).toEqual(["visuals"]);
  });

  it("allows production once both approvals exist", () => {
    expect(canTransition("visual_development", "production", BOTH).allowed).toBe(true);
  });

  it("refuses skipping stages", () => {
    const result = canTransition("writing", "production", BOTH);
    expect(result.allowed).toBe(false);
    expect(result.code).toBe("TRANSITION_NOT_ALLOWED");
  });

  it("refuses moving backwards out of production", () => {
    expect(canTransition("production", "visual_development", BOTH).code).toBe("TRANSITION_NOT_ALLOWED");
  });

  it("allows the single rework edge from review back to production", () => {
    expect(canTransition("review", "production", BOTH).allowed).toBe(true);
  });

  it("lets review accept into final", () => {
    expect(canTransition("review", "final", BOTH).allowed).toBe(true);
  });

  it("treats a no-op as its own code rather than a refusal of policy", () => {
    expect(canTransition("writing", "writing", NONE)).toEqual({
      allowed: false,
      code: "SAME_STAGE",
      missing: []
    });
  });

  it("rejects values outside the vocabulary instead of guessing", () => {
    expect(canTransition("writing", "published" as unknown as Stage, BOTH).code).toBe("UNKNOWN_STAGE");
  });

  it("has nowhere to go after final", () => {
    expect(canTransition("final", "production", BOTH).code).toBe("TRANSITION_NOT_ALLOWED");
  });
});

describe("missingApprovals", () => {
  it("returns nothing when both exist", () => {
    expect(missingApprovals(BOTH)).toEqual([]);
  });

  it("reports the visuals approval alone", () => {
    expect(missingApprovals({ writing: true, visuals: false })).toEqual(["visuals"]);
  });
});

describe("nextStage", () => {
  it("walks the accepting path", () => {
    expect(nextStage("writing")).toBe("visual_development");
    expect(nextStage("visual_development")).toBe("production");
    expect(nextStage("production")).toBe("review");
  });

  it("prefers acceptance over rework at the fork", () => {
    expect(nextStage("review")).toBe("final");
  });

  it("ends the pipeline", () => {
    expect(nextStage("final")).toBeNull();
  });
});
