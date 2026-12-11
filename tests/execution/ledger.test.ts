import { after, test } from "node:test";
import assert from "node:assert/strict";
import { claimKey, closeAll, freshDb, withRun } from "./db.ts";

after(closeAll);

test("the workspace ledger reads old and active runs and keeps unresolved costs separate", async () => {
  const db = await freshDb();
  const { ws, run_id } = await withRun(db);
  assert.deepEqual(await db.store.getLedger(ws, run_id), { run_id, steps: [] });
  assert.equal(await db.store.getLedger(crypto.randomUUID(), run_id), null);
  const { f } = await claimKey(db, run_id, "plan");
  const reserve = async (label: string) => {
    const r = await db.store.reserve(f, { kind: "model", micros: 5000, label });
    assert.ok(r.ok);
    return r.reservation_id;
  };
  await db.store.settle(await reserve("finished"), { micros: 1200, input_tokens: 44, output_tokens: 9 });
  await db.store.settle(await reserve("refused"), { released: true });
  await db.store.settle(await reserve("uncertain"), { uncertain: true });
  await reserve("in flight");
  const item = (await db.store.getLedger(ws, run_id))!.steps[0];
  assert.equal(item.key, "plan");
  assert.equal(item.attempts, 1);
  assert.deepEqual(item.charges.map((u) => [u.label, u.state, u.actual_micros]), [
    ["finished", "settled", 1200], ["refused", "released", 0],
    ["uncertain", "pending", null], ["in flight", "reserved", null],
  ]);
  assert.deepEqual([item.charges[0].input_tokens, item.charges[0].output_tokens], [44, 9]);
  assert.deepEqual(item.changes, {});
});
