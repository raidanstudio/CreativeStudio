import { describe, expect, it } from "vitest";
import { POLICY_VERSION } from "../src/index.ts";

describe("workspace", () => {
  it("exposes the policy package version", () => {
    expect(POLICY_VERSION).toBe("0.1.0");
  });
});
