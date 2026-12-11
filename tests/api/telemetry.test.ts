import assert from "node:assert/strict";
import { test } from "node:test";
import type { RunEvent } from "../../packages/contracts/src/index.ts";
import { OPENAPI } from "../../supabase/functions/research-api/openapi.ts";
import { TELEMETRY_EVENT_LIMIT } from "../../supabase/functions/research-api/views.ts";
import { QUESTION, sampleReport } from "./fixtures.ts";
import { BOB_KEY, setup } from "./harness.ts";

async function runFixture() {
  const h = await setup();
  const created = await h.call("POST", "/v1/runs", { body: { question: QUESTION } });
  const id: string = created.body.run_id;
  return { ...h, id, path: `/v1/runs/${id}/telemetry`, row: h.store.runs.get(id)! };
}

test("telemetry separates pending reservations from precise settled costs and omits private contents", async () => {
  const { call, store, row, id, path, wakes } = await runFixture();
  row.usage = { settled_micros: 611, reserved_micros: 2271, input_tokens: 5, output_tokens: 8, model_calls: 1, searches: 3, pending: true };
  row.status = "running";
  store.events_.set(id, [{ id: 12, at: row.created_at, type: "job.retry", phase: "planning", cycle: 0, message: "sensitive", data: { query: QUESTION } }]);
  const before = wakes();
  const { status, body, text, headers } = await call("GET", path);
  assert.equal(status, 200);
  assert.equal(headers.get("cache-control"), "no-store");
  assert.deepEqual(body.current_usage, {
    settled_cost_usd: "0.000611", reserved_cost_usd: "0.002271", cap_usd: row.limits.max_cost_usd,
    input_tokens: 5, output_tokens: 8, model_calls: 1, searches: 3, reconciliation: "pending",
  });
  assert.equal(body.event_window.retries, 1);
  assert.equal(body.event_window.last_included_cursor, 12);
  assert.equal(body.event_window.job_failures, 0);
  assert.equal(body.event_window.truncated, false);
  assert.equal(body.published_report, null);
  assert.equal(body.finished_at, null);
  assert.ok(!text.includes(QUESTION) && !text.includes("sensitive"));
  assert.equal(wakes(), before);
  assert.equal(store.runs.size, 1);
  const shape = OPENAPI.components.schemas.RunTelemetry;
  assert.deepEqual(Object.keys(body).sort(), [...shape.required].sort());
});

test("the verified workspace controls every telemetry read", async () => {
  const { call, path, row } = await runFixture();
  assert.equal((await call("GET", path, { token: null })).status, 401);
  const foreign = await call("GET", path + `?workspace_id=${row.workspace_id}`, { token: BOB_KEY });
  const missing = await call("GET", `/v1/runs/${crypto.randomUUID()}/telemetry`, { token: BOB_KEY });
  assert.equal(foreign.status, 404);
  assert.deepEqual(foreign.body, missing.body);
  assert.equal((await call("GET", "/v1/runs/invalid/telemetry")).status, 400);
  assert.equal((await call("GET", path, { token: "jwt-alice" })).status, 200);
});

test("the bounded event prefix distinguishes empty, full and truncated reads and hands off its cursor", async () => {
  const { call, id, row, path, store } = await runFixture();
  const count = TELEMETRY_EVENT_LIMIT;
  store.events_.set(id, []);
  const empty = (await call("GET", path)).body.event_window;
  assert.equal(empty.last_included_cursor, null);
  assert.equal(empty.last_included_at, null);
  assert.equal(empty.included, 0);
  const records: RunEvent[] = Array.from({ length: count }, (_, index) => ({
    id: 10 * (index + 1), at: row.created_at, cycle: 1, phase: "reviewing", type: "review.done", message: "", data: {},
  }));
  store.events_.set(id, records);
  assert.equal((await call("GET", path)).body.event_window.truncated, false);
  records.push({ ...records[count - 1], id: 10 * count + 1, type: "job.failed" });
  const window = (await call("GET", path)).body.event_window;
  assert.deepEqual(window, {
    limit: count, included: count, last_included_cursor: 10 * count, last_included_at: row.created_at,
    truncated: true, retries: 0, job_failures: 0, completed_reviews: count, strategy_revisions: 0,
  });

  // Events can arrive between inspecting telemetry and following its continuation cursor.
  const lookahead = records[count];
  const later = { ...lookahead, id: lookahead.id + 13, type: "job.retry" };
  records.push(later);
  const tail = await call("GET", `/v1/runs/${id}/events?after=${window.last_included_cursor}`);
  assert.equal(tail.status, 200);
  assert.deepEqual(tail.body.events, [lookahead, later]);
  assert.equal(tail.body.next_cursor, later.id);
  assert.deepEqual((await call("GET", path)).body.event_window, window);
});

test("a frozen partial report exposes measured counts only, independent of current costs", async () => {
  const { call, id, row, path, store } = await runFixture();
  row.status = "stopped";
  row.report_completeness = "partial";
  row.stop_reason = "budget_limit";
  assert.equal((await call("GET", path)).body.published_report, null);
  const report = sampleReport(id);
  report.execution.completeness = "partial";
  store.reports.set(id, report);
  const { body, text } = await call("GET", path);
  assert.equal(body.report_completeness, "partial");
  assert.deepEqual(body.published_report, {
    revision: report.revision, generated_at: report.generated_at, candidates: 2, passed_checks: 1,
    rejected: 1, unassessed: 0, sources_inspected: report.coverage.sources_inspected,
  });
  assert.ok(!text.includes(report.sources[0].title));
  assert.ok(!text.includes(report.candidates[0].name));
  row.usage.settled_micros += 199;
  const next = (await call("GET", path)).body;
  assert.notEqual(next.current_usage.settled_cost_usd, body.current_usage.settled_cost_usd);
  assert.deepEqual(next.published_report, body.published_report);
});

for (const read of ["events", "getReport"] as const) {
  test(`an interrupted ${read} read fails telemetry and a retry returns the available data`, async (t) => {
    const { call, id, row, path, store } = await runFixture();
    row.status = "stopped";
    row.report_completeness = "partial";
    const report = sampleReport(id);
    report.execution.completeness = "partial";
    store.reports.set(id, report);
    t.mock.method(store, read, async () => { throw new Error("fixture read interruption"); }, { times: 1 });

    const interrupted = await call("GET", path);
    assert.equal(interrupted.status, 500);
    assert.equal(interrupted.body.error.code, "internal_error");
    assert.equal(interrupted.body.event_window, undefined);
    assert.equal(interrupted.body.published_report, undefined);

    const retried = await call("GET", path);
    assert.equal(retried.status, 200);
    assert.equal(retried.body.event_window.included, 1);
    assert.equal(retried.body.published_report.revision, report.revision);
  });
}
