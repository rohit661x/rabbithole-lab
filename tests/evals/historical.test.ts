import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { calibrate } from "../../evals/historical/calibrate.ts";
import { freeze, PROTOCOL, reviewTemplate, score, searchSnapshot } from "../../evals/historical/replay.ts";

const dir = fileURLToPath(new URL("../../evals/historical/control/", import.meta.url));
const fixture = (name: string) => JSON.parse(readFileSync(join(dir, name + ".json"), "utf8"));
const input = () => ({...fixture("input/corpus"), ...fixture("input/session")});
const seal = () => freeze(input());
const pool = () => fixture("held-out/related");
const reviewed = () => fixture("held-out/related-review");

test("offline controls pass without a generator and report only synthetic calibration", () => {
  const result = calibrate();
  assert.deepEqual(result, calibrate());
  assert.equal(result.status, "pass");
  assert.equal(result.purpose, "synthetic_instrument_calibration");
  assert.equal(result.model_calls, 0);
  const matched = score(seal(), pool(), reviewed());
  assert.equal(matched.model, null);
  assert.equal(matched.rabbithole.cost_microusd, null);
  assert.equal(matched.rows[0].paper_url, "https://calibration.invalid/target-B/v1");
  assert.equal(matched.rows[0].decision.anticipated && matched.rows[0].decision.result, "contradicted");
  const missed = score(seal(), fixture("held-out/unrelated"), fixture("held-out/unrelated-review"));
  assert.equal(missed.rabbithole.session_hits, 0);
});

test("search and freeze accept only pre-cutoff source versions and metadata", () => {
  const corpus = fixture("input/corpus");
  const earlier = structuredClone(corpus.papers[0]);
  earlier.id = "seed-0";
  corpus.papers.push(earlier);
  assert.deepEqual(searchSnapshot(corpus, "tiles").map(p => p.id), ["seed-0","seed-A"]);
  assert.deepEqual(searchSnapshot(corpus, "rainfall"), []);
  assert.throws(() => searchSnapshot(pool(), "stripe"), /Post-cutoff/);
  assert.throws(() => searchSnapshot(fixture("input/session"), "tiles"));
  for (const date of ["2026-04-01", "2026-02-30", "2026-03"]) {
    const data = input();
    data.papers[0].version.date = date;
    assert.throws(() => freeze(data));
  }
  const leaked = input();
  leaked.papers[0].other_releases.push({date:"2026-04-01", url:"https://calibration.invalid/journal"});
  assert.throws(() => freeze(leaked), /Post-cutoff/);
  const stale = input();
  stale.sessions[0].arms[0].source_ids.push("target-B");
  assert.throws(() => freeze(stale), /Unfrozen source/);
  assert.throws(() => freeze({...input(), future_pool: pool()}));
});

test("first-public dates and the quoted version are checked independently", () => {
  const sealed = seal();
  const answers = pool(), paper = answers.papers[0];
  for (const date of ["2026-04-01", "2026-09-30"]) {
    paper.version.date = date;
    assert.ok(reviewTemplate(sealed, answers).pool_sha256);
  }
  for (const date of ["2026-03-31", "2026-10-01"]) {
    paper.version.date = date;
    assert.throws(() => reviewTemplate(sealed, answers), /outside/);
  }
  paper.other_releases = [{ date: "2026-08-01", url: "https://calibration.invalid/preprint" }];
  assert.throws(() => reviewTemplate(sealed, answers), /excerpt version outside/);
  paper.version.date = "2026-09-01";
  paper.other_releases[0].date = "2026-02-01";
  assert.throws(() => reviewTemplate(sealed, answers), /outside/);
  paper.other_releases[0].date = "2026-10-01";
  assert.ok(reviewTemplate(sealed, answers).pool_sha256);
  paper.other_releases[0].url = sealed.data.papers[0].version.url + "#metadata";
  assert.throws(() => reviewTemplate(sealed, answers), /Primary release reused/);
});

test("reviewers see frozen proposal text and opaque IDs; stale answers and missing rows fail", () => {
  const sealed = seal(), answers = pool(), review = reviewed();
  const template = reviewTemplate(sealed, answers);
  assert.deepEqual(Object.keys(template.rows[0]).sort(), ["decision","proposal","review_id"]);
  assert.ok(template.rows[0].proposal.test);
  assert.doesNotMatch(JSON.stringify(template), /synthetic-tiles|rabbithole|proposal-A|unassessed/);
  assert.throws(() => score(sealed, answers, {...review, rows:[]}), /Missing candidate/);
  assert.throws(() => score(sealed, answers, {...review, rows:[...review.rows,...review.rows]}), /repeated/);
  const tampered = reviewed();
  tampered.rows[0].proposal.test = "New test after freezing";
  assert.throws(() => score(sealed, answers, tampered), /changed the frozen proposal/);
  answers.papers[0].version.excerpts.push("Additional evidence");
  assert.throws(() => score(sealed, answers, review), /different/);
  sealed.data.sessions[0].spec = "Revised after scoring";
  assert.throws(() => score(sealed, answers, review), /hash mismatch/);
});

test("positive matches require anchored evidence for both overlaps and a separately adjudicated result", () => {
  const sealed = seal(), answers = pool();
  function invalid(change: Record<string, unknown>) {
    const r = reviewed();
    Object.assign(r.rows[0].decision, change);
    return () => score(sealed, answers, r);
  }
  assert.throws(invalid({paper_id:"seed-A"}), /outside the held-out pool/);
  assert.throws(invalid({test_quote:"visible through rotation"}), /separately/);
  assert.throws(invalid({mechanism_quote:"The exact reverse of the recorded finding"}), /Quoted evidence/);
  assert.throws(invalid({result:"supported",result_quote:null}), /own evidence/);
  const r = reviewed();
  Object.assign(r.rows[0].decision,{result:"not_reported",result_quote:null});
  assert.equal(score(sealed, answers, r).rabbithole.candidate_hits, 1);
});

test("paired replay requires the pinned model, equal opportunities, matched baselines and honest costs", () => {
  const h = input();
  h.purpose = "historical_replay";
  assert.throws(() => freeze(h), /Synthetic release/);
  h.papers[0].version.url = "https://example.org/unit-test-seed";
  assert.throws(() => freeze(h), /pinned model/);
  h.model = PROTOCOL.model;
  assert.throws(() => freeze(h), /Missing paired/);
  const s = h.sessions[0], lab = s.arms[0];
  const plain = structuredClone(lab);
  plain.name = "plain_prompt";
  s.arms.push(plain);
  assert.throws(() => freeze(h), /Plain baseline used search/);
  plain.source_ids = [];
  const second = {...lab.candidates[0], id:"rejected-late", cycle:2, status:"rejected", prediction:"A different prediction"};
  lab.candidates.push(second);
  assert.throws(() => freeze(h), /Unequal proposal/);
  plain.candidates.push(structuredClone(second));
  assert.throws(() => freeze(h), /Too few plain-prompt samples/);
  const idea = (n: number) => ({mechanism:"Mechanism "+n, test:"Test "+n, prediction:"Prediction "+n});
  s.obvious_samples = [0,1,2,3,4].map(i => [idea(i)]);
  assert.throws(() => freeze(h), /Unequal proposal counts in the obviousness samples/);
  s.obvious_samples = [0,1,2,3,4].map(i => [idea(i), idea(i + 10)]);
  s.budget_microusd = 1_000_000;
  lab.cost_microusd = 600_000;
  plain.cost_microusd = 100_000;
  const sealed = freeze(h), answers = pool();
  assert.throws(() => reviewTemplate(sealed, answers), /Synthetic release/);
  answers.papers[0].version.url = "https://example.org/unit-test-target";
  const template = reviewTemplate(sealed, answers);
  const oneHit = template.rows.find(r => r.proposal.mechanism === lab.candidates[0].mechanism && r.proposal.prediction === lab.candidates[0].prediction)!.review_id;
  const review = {...template, reviewer:"synthetic regression", rows:template.rows.map(r=>({...r,
    decision:r.review_id === oneHit ? reviewed().rows[0].decision : {anticipated:false,reason:"Unrelated"}}))};
  const result = score(sealed, answers, review);
  assert.equal(result.rabbithole.candidates, 2);
  assert.equal(result.baselines.plain_prompt?.extra_usd_per_session, .5);
  assert.equal(Math.abs(result.baselines.plain_prompt!.session_lift_per_extra_usd!), 2);
});

test("freeze is write-once and runs with the held-out directory unavailable", t => {
  const output = mkdtempSync(join(tmpdir(), "rabbithole-freeze-"));
  t.after(() => rmSync(output, { recursive:true, force:true }));
  const root = fileURLToPath(new URL("../../", import.meta.url));
  const script = join(root, "evals/historical/replay.ts"), target = join(output,"sealed.json");
  const allowed = [script, join(root,"node_modules"), join(root,"package.json"), join(root,"packages/contracts"), join(dir,"input")];
  const prefix = ["--permission",...allowed.map(p=>"--allow-fs-read="+p),"--allow-fs-write="+output];
  const args = [...prefix,script,"freeze",join(dir,"input/corpus.json"),join(dir,"input/session.json"),target];
  const first = spawnSync(process.execPath,args,{encoding:"utf8"});
  assert.equal(first.status,0,first.stderr);
  const again = spawnSync(process.execPath,args,{encoding:"utf8"});
  assert.notEqual(again.status,0);
  assert.match(again.stderr,/EEXIST/);
  const denied = spawnSync(process.execPath,[...prefix,script,"search",join(dir,"held-out/related.json"),"stripe"],{encoding:"utf8"});
  assert.notEqual(denied.status,0);
  assert.match(denied.stderr,/permission|access.*restricted/i);
});

const guardedInput = () => ({...fixture("input/obvious-corpus"), ...fixture("input/obvious-session")});
const guardedPool = () => fixture("held-out/obvious");
const guardedReview = () => fixture("held-out/obvious-review");

test("an anticipated proposal wins only when it was not already public and plain prompting rarely reaches it", () => {
  const result = score(freeze(guardedInput()), guardedPool(), guardedReview());
  const classes = Object.fromEntries(result.rows.map(r => [r.candidate_id, r.obviousness]));
  assert.deepEqual(classes["proposal-obvious"], {class:"obvious", samples:5, sample_hits:3, reach:.6});
  assert.deepEqual(classes["proposal-win"], {class:"non_obvious", samples:5, sample_hits:1, reach:.2});
  assert.equal(classes["proposal-restated"]?.class, "restated");
  const lab = result.rabbithole;
  assert.deepEqual([lab.candidate_hits, lab.obvious_hits, lab.restated_hits, lab.candidate_wins], [3,1,1,1]);
  assert.equal(lab.session_win_rate, 1);
  assert.equal(lab.session_credit_rate, .8);
  assert.equal(result.rows.length, 3); // samples never appear as scored proposals
  assert.doesNotMatch(JSON.stringify(reviewTemplate(freeze(guardedInput()), guardedPool())), /obvious|sample"/);

  // Remove the proposal that wins: the session still "hits" twice and wins nothing.
  const data = guardedInput(), s = data.sessions[0];
  s.arms[0].candidates = s.arms[0].candidates.filter((c: {id:string}) => c.id !== "proposal-win");
  s.obvious_samples = s.obvious_samples.map((sample: unknown[]) => sample.slice(0, 2));
  const sealed = freeze(data), template = reviewTemplate(sealed, guardedPool());
  const decisions = new Map(guardedReview().rows.map((r: {proposal:{mechanism:string}, decision:unknown}) => [r.proposal.mechanism, r.decision]));
  const review = {...template, reviewer:"synthetic regression", rows:template.rows.map(r => ({...r, decision:decisions.get(r.proposal.mechanism)}))};
  const none = score(sealed, guardedPool(), review).rabbithole;
  assert.deepEqual([none.session_hits, none.candidate_hits, none.session_wins, none.session_credit_rate], [1,2,0,.4]);
});

test("a sample counts once per paper, one sample hit is not enough, and missing samples leave wins unmeasured", () => {
  const data = guardedInput(), s = data.sessions[0];
  // One sample proposes the stripe idea three times; no other sample does.
  const stripe = s.obvious_samples[0][0];
  s.obvious_samples = [[stripe, {...stripe, prediction:"Second wording"}, {...stripe, prediction:"Third wording"}],
    ...s.obvious_samples.slice(3), ...s.obvious_samples.slice(3), s.obvious_samples[3].map((c: {test:string}) => ({...c, test:c.test + " again"}))].slice(0,5);
  const sealed = freeze(data), template = reviewTemplate(sealed, guardedPool());
  const hitFor = (m: string) => guardedReview().rows.find((r: {proposal:{mechanism:string}, decision:{anticipated:boolean}}) =>
    r.decision.anticipated && m.startsWith(r.proposal.mechanism.slice(0, 20)))?.decision;
  const review = {...template, reviewer:"synthetic regression", rows:template.rows.map(r => ({...r,
    decision: hitFor(r.proposal.mechanism) ?? {anticipated:false, reason:"Unrelated"}}))};
  const repeated = score(sealed, guardedPool(), review).rows.find(r => r.candidate_id === "proposal-obvious")!;
  assert.deepEqual(repeated.obviousness, {class:"non_obvious", samples:5, sample_hits:1, reach:.2});

  const unmeasured = score(seal(), pool(), reviewed());
  assert.equal(unmeasured.rows[0].obviousness?.class, "unmeasured");
  assert.deepEqual([unmeasured.rabbithole.candidate_wins, unmeasured.rabbithole.session_win_rate, unmeasured.rabbithole.session_credit_rate], [0,null,null]);
});

test("earlier work must be quoted from the frozen input, with the mechanism and test cited separately", () => {
  const sealed = freeze(guardedInput()), answers = guardedPool();
  function invalid(change: Record<string, unknown>) {
    const r = guardedReview();
    const row = r.rows.find((row: {decision:{already_public?:unknown}}) => row.decision.already_public);
    Object.assign(row.decision.already_public, change);
    return () => score(sealed, answers, r);
  }
  assert.throws(invalid({paper_id:"target-E"}), /frozen pre-cutoff input/);
  assert.throws(invalid({test_quote:"shows the category"}), /separately/);
  assert.throws(invalid({mechanism_quote:"A sentence the earlier paper never wrote"}), /Quoted evidence/);
});

test("win lift compares arms on wins, and an obvious hit lifts neither arm", () => {
  const h = guardedInput();
  h.purpose = "historical_replay"; h.model = PROTOCOL.model;
  for (const p of h.papers) p.version.url = "https://example.org/unit-test/" + p.id;
  const s = h.sessions[0], lab = s.arms[0];
  // The plain arm proposes the obvious stripe idea plus two misses. The lab proposes all three.
  const plain = {...structuredClone(lab), name:"plain_prompt", source_ids:[],
    candidates:[{...lab.candidates[0], prediction:"Plain arm wording"}, ...s.obvious_samples[3].slice(0,2).map((c: object, i: number) => ({...c, id:"plain-"+i, cycle:1, status:"unassessed"}))]};
  plain.candidates[1].test += " (plain arm)"; plain.candidates[2].test += " (plain arm)";
  s.arms.push(plain);
  s.budget_microusd = 1_000_000; lab.cost_microusd = 600_000; plain.cost_microusd = 100_000;
  const answers = guardedPool();
  for (const p of answers.papers) p.version.url = "https://example.org/unit-test/" + p.id;
  const sealed = freeze(h), template = reviewTemplate(sealed, answers);
  const known = guardedReview().rows as {proposal:{mechanism:string}, decision:{anticipated:boolean}}[];
  const review = {...template, reviewer:"synthetic regression", rows:template.rows.map(r => ({...r,
    decision: known.find(k => k.decision.anticipated && r.proposal.mechanism.startsWith(k.proposal.mechanism.slice(0,20)))?.decision ?? {anticipated:false, reason:"Unrelated"}}))};
  const result = score(sealed, answers, review), base = result.baselines.plain_prompt!;
  assert.equal(base.absolute_session_lift, 0); // both arms "hit" a later paper
  assert.deepEqual([base.session_hits, base.obvious_hits, base.session_wins], [1,1,0]);
  assert.equal(base.absolute_session_win_lift, 1); // only the lab has a win
  assert.equal(base.session_win_lift_per_extra_usd, 2);
});
