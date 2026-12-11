import { test, after } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { claimKey, closeAll, COMPLETED, freshDb, type TestDb } from "./db.ts";
import { requestHash, validateRequest } from "../../packages/contracts/src/index.ts";
import { QUESTION, sampleReport } from "../api/fixtures.ts";

after(closeAll);

async function launch(db: TestDb, enrolled: boolean) {
  const ws = await db.store.workspaceForUser(crypto.randomUUID());
  const v = validateRequest({ question: QUESTION, forward_evaluation_opt_in: enrolled });
  assert.ok(v.ok);
  const created = await db.store.createRun({ workspace_id: ws, client: "web", idempotency_key: null, request: v.request, request_hash: await requestHash(v.request) });
  assert.equal(created.kind, "created");
  return { ws, id: created.run_id, fence: (await claimKey(db, created.run_id, "plan")).f };
}

test("only enrolled terminal reports freeze, using the actual revision and six calendar months from launch", async () => {
  const db = await freshDb();
  const { ws, id, fence } = await launch(db, true);
  const report = sampleReport(id);
  assert.deepEqual(await db.store.listAdoption(ws, id), []);
  assert.equal(await db.store.publish(fence, { report, terminal: null }), true);
  assert.deepEqual(await db.sql("select * from research.forward_predictions"), []);
  assert.equal(await db.store.recordAdoption(ws, id, "C1.1", "pursuing"), null);

  assert.equal(await db.store.publish(fence, { report, terminal: COMPLETED }), true);
  assert.equal(await db.store.publish(fence, { report, terminal: COMPLETED }), false);
  const rows = await db.sql<{ snapshot_sha256: string; payload: string; revision: number; valid_dates: boolean }>(`
    select f.snapshot_sha256, f.revision, jsonb_build_object('request', r.request, 'report', rep.report)::text as payload,
      f.frozen_at >= r.created_at and f.due_at = r.created_at + interval '6 months' as valid_dates
    from research.forward_predictions f join research.runs r on f.run_id = r.id
    join research.reports rep using (run_id, revision) where f.run_id = $1`, [id]);
  assert.equal(rows.length, 1);
  assert.equal(rows[0].revision, 2);
  assert.ok(rows[0].valid_dates);
  assert.equal(rows[0].snapshot_sha256, createHash("sha256").update(rows[0].payload).digest("hex"));
  await assert.rejects(db.sql("update research.forward_predictions set frozen_at = now() where run_id = $1", [id]), /append-only/);
});

test("candidate signals are idempotent, consent-bound, isolated by workspace and require a candidate from the freeze", async () => {
  const db = await freshDb();
  const one = await launch(db, true);
  const two = await launch(db, false);
  assert.ok(await db.store.publish(one.fence, { report: sampleReport(one.id), terminal: COMPLETED }));
  assert.ok(await db.store.publish(two.fence, { report: sampleReport(two.id), terminal: COMPLETED }));
  assert.equal((await db.sql("select run_id from research.forward_predictions")).length, 1);
  assert.equal(await db.store.recordAdoption(two.ws, one.id, "C1.1", "pursuing"), null);
  assert.equal(await db.store.recordAdoption(two.ws, two.id, "C1.1", "pursuing"), null);
  assert.equal(await db.store.recordAdoption(one.ws, one.id, "made-up", "pursuing"), null);
  assert.equal(await db.store.listAdoption(two.ws, one.id), null);
  assert.equal(await db.store.listAdoption(two.ws, two.id), null);
  assert.equal(await db.store.recordAdoption(one.ws, one.id, "C1.1", "test_plan_opened"), null);
  const saved = await db.store.recordAdoption(one.ws, one.id, "C1.1", "pursuing");
  assert.ok(saved?.recorded_at);
  assert.deepEqual(await db.store.recordAdoption(one.ws, one.id, "C1.1", "pursuing"), saved);
  assert.deepEqual(await db.store.listAdoption(one.ws, one.id), [saved]);
  for (const role of ["authenticated", "anon"]) {
    await db.pg.exec(`set role ${role}`);
    try {
      await assert.rejects(db.sql("select * from research.forward_predictions"), /permission denied/);
      await assert.rejects(db.sql("select public.rh_record_adoption($1,$2,'C1.1','pursuing')", [one.ws, one.id]), /permission denied/);
      await assert.rejects(db.sql("select public.rh_list_adoption($1,$2)", [one.ws, one.id]), /permission denied/);
    } finally { await db.pg.exec("reset role"); }
  }
});
