import assert from "node:assert/strict";
import { readFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import { freeze, reviewTemplate, score, searchSnapshot } from "../../evals/historical/replay.ts";

const folder = new URL("../../evals/historical/control/", import.meta.url);
const fixture = (name: string) => JSON.parse(readFileSync(new URL(name + ".json", folder), "utf8"));
const data = (name: string) => name === "session" ? {...fixture("corpus"), ...fixture("session")} : fixture(name);
function control() {
  const sealed = freeze(data("session")), pool = data("answers"), review = data("review");
  return { sealed, pool, review };
}

test("the real-paper positive control records anticipation and the result as separate facts", () => {
  const { sealed, pool, review } = control();
  const result = score(sealed, pool, review);
  assert.equal(result.purpose, "manual_positive_control");
  assert.equal(result.rabbithole.candidate_hits, 1);
  assert.equal(result.rabbithole.session_hits, 1);
  assert.equal(result.baselines.single_agent_search, null);
  assert.equal(result.rabbithole.cost_microusd, null);
  assert.equal(result.rows[0].paper_url, "https://arxiv.org/abs/2609.24150v1");

  const different = data("session");
  different.sessions[0].arms[0].candidates[0].prediction = "The modified training reduces the accepted sequence length.";
  const changed = freeze(different);
  review.freeze_sha256 = changed.sha256;
  review.rows[0].decision.result = "contradicted";
  const second = score(changed, pool, review);
  assert.equal(second.rabbithole.candidate_hits, 1);
  assert.equal(second.rows[0].decision.anticipated && second.rows[0].decision.result, "contradicted");
});

test("freeze validates date precision, the model snapshot, paper versions, references and stray fields", () => {
  const mutate = (fn: (v: any) => void) => { const v = data("session"); fn(v); return () => freeze(v); };
  assert.throws(mutate(v => { v.papers[0].v1_date = "2026-04-01"; }), /Post-cutoff/);
  assert.throws(mutate(v => { v.papers[0].other_releases = [{date:"2026-05-01", url:"https://example.org/journal"}]; }), /Post-cutoff/);
  assert.throws(mutate(v => { delete v.papers[0].v1_date; }));
  assert.throws(mutate(v => { v.papers[0].v1_date = "2026-02-30"; }));
  assert.throws(mutate(v => { v.papers[0].v1_date = "2026-03"; }));
  assert.throws(mutate(v => { v.model = "gpt-5.4-mini"; }));
  assert.throws(mutate(v => { v.papers[0].updated_abstract = "Newer version"; }));
  assert.throws(mutate(v => { v.sessions[0].arms[0].source_ids = ["2609.24150"]; }), /Unfrozen/);
  assert.throws(mutate(v => { v.sessions[0].arms[0].candidates.push(v.sessions[0].arms[0].candidates[0]); }), /Duplicate/);
});

test("snapshot search resolves ties by id and can never read the session or answer files", () => {
  const snapshot = data("corpus");
  const second = {...snapshot.papers[0], arxiv_id:"2211.17190"};
  snapshot.papers.push(second);
  assert.deepEqual(searchSnapshot(snapshot, "Inference").map(p => p.arxiv_id), ["2211.17190", "2211.17192"]);
  assert.deepEqual(searchSnapshot(snapshot, "unrelated"), []);
  assert.throws(() => searchSnapshot(data("answers"), "verification"), /Post-cutoff/);
  assert.throws(() => searchSnapshot(fixture("session"), "curiosity"));
});

test("the answer pool admits only first-public work in the inclusive window", () => {
  const { sealed, pool } = control();
  for (const date of ["2026-04-01", "2026-09-30"]) {
    pool.papers[0].v1_date = date;
    assert.ok(reviewTemplate(sealed, pool).pool_sha256);
  }
  for (const date of ["2026-03-31", "2026-10-01"]) {
    pool.papers[0].v1_date = date;
    assert.throws(() => reviewTemplate(sealed, pool), /outside/);
  }
  pool.papers[0].v1_date = "2026-09-30";
  pool.papers[0].other_releases.push({date:"2026-01-10", url:"https://example.org/earlier-preprint"});
  assert.throws(() => reviewTemplate(sealed, pool), /outside/);
});

test("a match requires separate traceable evidence for the mechanism, test and reported result", () => {
  const { sealed, pool, review } = control();
  const d = review.rows[0].decision;
  d.paper_id = "9999.12345";
  assert.throws(() => score(sealed, pool, review), /outside/);
  d.paper_id = pool.papers[0].arxiv_id;
  d.test_quote = d.mechanism_quote;
  assert.throws(() => score(sealed, pool, review), /separately/);
  d.test_quote = "a comparison that is absent from this source";
  assert.throws(() => score(sealed, pool, review), /Quoted/);
  d.test_quote = data("review").rows[0].decision.test_quote;
  d.result_quote = null;
  assert.throws(() => score(sealed, pool, review), /own evidence/);
  d.result = "not_reported";
  assert.equal(score(sealed, pool, review).rabbithole.candidate_hits, 1);
});

test("scoring refuses modified snapshots and incomplete, duplicated or stale reviews", () => {
  const { sealed, pool, review } = control();
  assert.throws(() => score(sealed, pool, {...review, rows:[]}), /Missing/);
  assert.throws(() => score(sealed, pool, {...review, rows:[...review.rows, ...review.rows]}), /repeated/);
  pool.papers[0].v1_excerpts.push("Changed after the evidence was reviewed.");
  assert.throws(() => score(sealed, pool, review), /different/);
  sealed.data.sessions[0].spec = "Modified after freezing.";
  assert.throws(() => score(sealed, pool, review), /hash mismatch/);
});

test("paired lift uses equal candidate counts, all cycles and incremental cost", () => {
  const v = data("session"), pool = data("answers");
  const s = v.sessions[0], lab = s.arms[0];
  s.budget_microusd = 1_000_000;
  lab.cost_microusd = 600_000;
  lab.candidates.push({...lab.candidates[0], id:"not-pursued", cycle:2, status:"rejected"});
  const baseline = {...structuredClone(lab), name:"single_agent_search", cost_microusd:100_000};
  s.arms.push(baseline);
  const sealed = freeze(v), template = reviewTemplate(sealed, pool);
  const review = {...template, reviewer:"test", rows:template.rows.map(r => ({
    ...r, decision: r.arm === "rabbithole" && r.candidate_id === "manual-1" ? data("review").rows[0].decision : {anticipated:false,reason:"Explicitly judged unmatched."}
  }))};
  const result = score(sealed, pool, review);
  assert.equal(result.rabbithole.candidates, 2);
  assert.equal(result.rabbithole.candidate_rate, 0.5);
  assert.ok(result.baselines.single_agent_search);
  assert.equal(result.baselines.single_agent_search.absolute_session_lift, 1);
  assert.equal(result.baselines.single_agent_search.absolute_candidate_lift, 0.5);
  assert.equal(result.baselines.single_agent_search.session_lift_per_extra_usd, 2);
  baseline.candidates.pop();
  assert.throws(() => freeze(v), /Unequal/);
});

test("freeze is a separate write-once command", t => {
  const dir = mkdtempSync(join(tmpdir(), "rh-historical-test-"));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const args = [new URL("../../evals/historical/replay.ts", import.meta.url).pathname, "freeze", new URL("corpus.json", folder).pathname, new URL("session.json", folder).pathname, join(dir, "sealed.json")];
  assert.equal(spawnSync(process.execPath, args).status, 0);
  const again = spawnSync(process.execPath, args, {encoding:"utf8"});
  assert.notEqual(again.status, 0);
  assert.match(again.stderr, /EEXIST/);
});
