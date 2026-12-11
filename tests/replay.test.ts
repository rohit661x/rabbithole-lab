import assert from "node:assert/strict";
import { test } from "node:test";
import type { Node } from "../src/data.ts";
import { replayFrame } from "../src/replay.ts";

const base = Date.parse("2026-12-10T22:00:00Z");
function agent(id: string, role: Node["role"], start: number, finish: number, parent: string | null): Node {
  return {
    id, role, run_id: "recording", parent_id: parent, depth: parent ? 1 : 0, round: 1,
    title: id, brief: null, status: "done", output: { learned: id },
    created_at: new Date(base + start).toISOString(), finished_at: new Date(base + finish).toISOString(),
  };
}
const director = agent("lead", "director", 0, 100, null);
const tool = agent("search", "tool", 20, 30, "lead");
const specialist = agent("researcher", "explorer", 50, 80, "lead");
const nodes = [director, tool, specialist];

test("replay reveals work and its evidence at their recorded timestamps", () => {
  assert.deepEqual(replayFrame(nodes, base - 1), []);
  const first = replayFrame(nodes, base + 25);
  assert.deepEqual(first.map((n) => n.id), ["lead", "search"]);
  assert.equal(first[0].status, "running");
  assert.equal(first[1].output, null);
  assert.equal(first[1].finished_at, null);
  const next = replayFrame(nodes, base + 50);
  assert.equal(next[0].status, "waiting");
  assert.deepEqual(next[1].output, tool.output);
  assert.equal(next[2].output, null);
  assert.deepEqual(replayFrame(nodes, base + 100), nodes);
});

test("restarting a completed recording hides its later results again", () => {
  replayFrame(nodes, base + 100);
  assert.deepEqual(replayFrame(nodes, base).map((n) => [n.id, n.status, n.output]), [["lead", "running", null]]);
  assert.equal(director.status, "done");
});
