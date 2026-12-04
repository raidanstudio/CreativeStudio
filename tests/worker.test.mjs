import test from "node:test";
import assert from "node:assert/strict";
import { sanitizeFilename, apiActionFor, agentCard } from "../apps/portal-worker/src/index.js";

test("sanitizeFilename strips path traversal and unsafe characters", () => {
  assert.equal(sanitizeFilename("../../unsafe file?.png"), "unsafe-file.png");
});

test("episode detail route maps to the database action", () => {
  const route = apiActionFor("GET", "/api/episodes/SAF-E01", new URLSearchParams());
  assert.deepEqual(route, { action: "episode_detail", payload: { id: "SAF-E01" } });
});

test("production update route maps to the guarded API action", () => {
  const route = apiActionFor("PATCH", "/api/episodes/SAF-E01", new URLSearchParams());
  assert.deepEqual(route, { action: "update_episode", payload: { id: "SAF-E01" } });
});

test("A2A card describes manual task intake and no autonomous production", () => {
  const card = agentCard();
  assert.equal(card.name, "CreativeStudio Coordinator");
  assert.match(card.description, /does not trigger paid generation or production automatically/);
});
