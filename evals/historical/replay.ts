// Offline audit of prepared sessions. The freeze command has no input for later papers.
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { z } from "zod";
import { canonicalJson } from "../../packages/contracts/src/request.ts";

export const PROTOCOL = {
  cutoff: "2026-03-31",
  window_start: "2026-04-01",
  window_end: "2026-09-30",
  model: "gpt-5.4-mini-2026-03-17",
  // A later paper is "obvious" for a curiosity when independent plain-prompt samples keep reaching it.
  // Fixed before any scoring: a real replay needs at least `obvious_samples` samples per session, and a
  // paper is obvious when at least `obvious_min_hits` samples and `obvious_min_reach` of them anticipate it.
  obvious_samples: 5,
  obvious_min_hits: 2,
  obvious_min_reach: 0.2,
} as const;

const text = z.string().trim().min(1);
const id = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/);
const micros = z.number().int().nonnegative();
const armName = z.enum(["rabbithole", "single_agent_search", "plain_prompt"]);
const release = z.strictObject({ date: z.iso.date(), url: z.httpUrl() });
const paper = z.strictObject({
  id, title: text,
  // Excerpts must come from this exact primary-source version.
  version: release.extend({ excerpts: z.array(text).min(1) }),
  other_releases: z.array(release),
});
const proposal = z.strictObject({ mechanism: text, test: text, prediction: text });
const candidate = z.strictObject({
  id, cycle: z.number().int().positive(), status: z.enum(["passed_checks", "rejected", "unassessed"]),
  ...proposal.shape,
});
const arm = z.strictObject({
  name: armName, source_ids: z.array(text), cost_microusd: micros.nullable(), candidates: z.array(candidate),
});
const session = z.strictObject({
  id, curiosity: text, persona: z.enum(["curious_layperson", "domain_expert", "agent_over_mcp"]),
  narrowing: z.array(z.strictObject({ question: text, answer: text })), spec: text,
  budget_microusd: micros, arms: z.array(arm).min(1),
  // Independent plain-prompt samples for the same curiosity and narrowing answers: no search, no pipeline.
  // They belong to no arm and carry no cost. They only measure how easy each later paper was to reach.
  obvious_samples: z.array(z.array(proposal).min(1)),
});
const corpus = z.strictObject({ papers: z.array(paper).min(1) });
const sessionsInput = z.strictObject({
  purpose: z.enum(["historical_replay", "synthetic_calibration"]),
  model: z.literal(PROTOCOL.model).nullable(), sessions: z.array(session).min(1),
});
const input = sessionsInput.extend(corpus.shape);
const frozenSchema = z.strictObject({ protocol: z.literal("historical.v3"), sha256: z.hash("sha256"), data: input });
const decision = z.discriminatedUnion("anticipated", [
  z.strictObject({ anticipated: z.literal(false), reason: text }),
  z.strictObject({
    anticipated: z.literal(true), reason: text, paper_id: text, mechanism_quote: text, test_quote: text,
    result: z.enum(["supported", "contradicted", "inconclusive", "not_reported"]), result_quote: text.nullable(),
    // Set when a paper in the frozen pre-cutoff input already had both the mechanism and the test.
    already_public: z.strictObject({ paper_id: text, mechanism_quote: text, test_quote: text }).nullable().default(null),
  }),
]);
const review = z.strictObject({
  freeze_sha256: z.hash("sha256"), pool_sha256: z.hash("sha256"), reviewer: text,
  rows: z.array(z.strictObject({ review_id: z.hash("sha256"), proposal, decision })),
});
type Paper = z.infer<typeof paper>;
type Arm = z.infer<typeof arm>;
type Session = z.infer<typeof session>;
type Decision = z.infer<typeof decision>;
const OBVIOUS = "obvious_pool";
// restated: already public before the cutoff. obvious: plain prompting keeps reaching the same paper.
// unmeasured: the session has no samples, so the hit is never counted as a win.
type HitClass = "non_obvious" | "obvious" | "restated" | "unmeasured";

function sha256(value: unknown) {
  return createHash("sha256").update(canonicalJson(value)).digest("hex");
}

function unique(values: string[], name: string) {
  if (new Set(values).size !== values.length) throw new Error("Duplicate " + name);
}

function earliest(p: Paper) {
  return [p.version.date, ...p.other_releases.map(r => r.date)].sort()[0];
}

function checkReleases(papers: Paper[], historical: boolean) {
  const knownUrls = new Map<string, string>();
  for (const p of papers) {
    for (const release of [p.version, ...p.other_releases]) {
      const url = new URL(release.url);
      if (historical && url.hostname.endsWith(".invalid")) throw new Error("Synthetic release cannot be scored as historical research");
      url.hash = "";
      const owner = knownUrls.get(url.href);
      if (owner && owner !== p.id) throw new Error("Primary release reused by different paper IDs");
      knownUrls.set(url.href, p.id);
    }
  }
}

function preCutoffPapers(snapshot: unknown) {
  const { papers } = corpus.parse(snapshot);
  unique(papers.map(p => p.id), "input paper");
  for (const p of papers) {
    if ([p.version.date, ...p.other_releases.map(r => r.date)].some(date => date > PROTOCOL.cutoff)) {
      throw new Error("Post-cutoff input or metadata: " + p.id);
    }
  }
  return papers;
}

// Rank only contents of the versioned input file. Ties resolve by stable paper ID.
export function searchSnapshot(snapshot: unknown, query: string) {
  const terms = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []);
  const queryTerms = [...terms(query)];
  return preCutoffPapers(snapshot).map(p => {
    const words = terms([p.title, ...p.version.excerpts].join(" "));
    return { paper: p, matches: queryTerms.filter(term => words.has(term)).length };
  }).filter(r => r.matches > 0)
    .sort((a, b) => b.matches - a.matches || a.paper.id.localeCompare(b.paper.id, "en"))
    .map(r => r.paper);
}

export function freeze(data: unknown) {
  const parsed = input.parse(data);
  preCutoffPapers({ papers: parsed.papers });
  checkReleases(parsed.papers, parsed.purpose === "historical_replay");
  if (parsed.purpose === "historical_replay" && parsed.model !== PROTOCOL.model) throw new Error("Historical replay requires the pinned model snapshot");
  if (parsed.purpose === "synthetic_calibration" && parsed.model !== null) throw new Error("Synthetic proposals must not claim model generation");
  const permitted = new Set(parsed.papers.map(p => p.id));
  unique(parsed.sessions.map(s => s.id), "session");
  for (const s of parsed.sessions) {
    unique(s.arms.map(a => a.name), "arm");
    const lab = s.arms.find(a => a.name === "rabbithole");
    if (!lab) throw new Error("Missing Rabbithole arm in " + s.id);
    if (parsed.purpose === "historical_replay" && !s.arms.some(a => a.name === "plain_prompt")) {
      throw new Error("Missing paired plain baseline in " + s.id);
    }
    for (const a of s.arms) {
      unique(a.candidates.map(c => c.id), "candidate");
      unique(a.source_ids, "source reference");
      if (a.candidates.length !== lab.candidates.length) throw new Error("Unequal proposal counts in " + s.id);
      if (a.source_ids.some(ref => !permitted.has(ref))) throw new Error("Unfrozen source in " + s.id);
      if (a.name === "plain_prompt" && a.source_ids.length) throw new Error("Plain baseline used search");
      if (a.cost_microusd !== null && a.cost_microusd > s.budget_microusd) throw new Error("Arm exceeded its budget");
    }
    if (parsed.purpose === "historical_replay" && s.obvious_samples.length < PROTOCOL.obvious_samples) {
      throw new Error("Too few plain-prompt samples to measure obviousness in " + s.id);
    }
    if (s.obvious_samples.some(sample => sample.length !== lab.candidates.length)) {
      throw new Error("Unequal proposal counts in the obviousness samples of " + s.id);
    }
  }
  const protocol = "historical.v3" as const;
  return { protocol, sha256: sha256({ protocol, ...PROTOCOL, data: parsed }), data: parsed };
}

function prepare(frozen: unknown, answerPool: unknown) {
  const seal = frozenSchema.parse(frozen);
  if (freeze(seal.data).sha256 !== seal.sha256) throw new Error("Frozen input hash mismatch");
  const pool = corpus.parse(answerPool);
  unique([...seal.data.papers, ...pool.papers].map(p => p.id), "paper across snapshot and answer pool");
  checkReleases([...seal.data.papers, ...pool.papers], seal.data.purpose === "historical_replay");
  for (const p of pool.papers) {
    if (earliest(p) < PROTOCOL.window_start || earliest(p) > PROTOCOL.window_end ||
        p.version.date > PROTOCOL.window_end) {
      throw new Error("First public date or excerpt version outside the answer window: " + p.id);
    }
  }
  const assignments = seal.data.sessions.flatMap(s => {
    const row = (arm: Arm["name"] | typeof OBVIOUS, candidate_id: string, sample: number | null, c: z.infer<typeof proposal>) => {
      const identity = { session_id: s.id, arm, candidate_id };
      return {
        ...identity, sample, review_id: sha256({ freeze: seal.sha256, ...identity }),
        proposal: { mechanism: c.mechanism, test: c.test, prediction: c.prediction },
      };
    };
    return [
      ...s.arms.flatMap(a => a.candidates.map(c => row(a.name, c.id, null, c))),
      // Reviewed in the same blind packet, so the reviewer cannot tell a sample from an arm's proposal.
      ...s.obvious_samples.flatMap((sample, i) => sample.map((c, j) => row(OBVIOUS, `${i}.${j}`, i, c))),
    ];
  });
  const rows = assignments.map(({ review_id, proposal }) => ({ review_id, proposal, decision: null }))
    .sort((a, b) => a.review_id.localeCompare(b.review_id, "en"));
  return { seal, pool, assignments, template: { freeze_sha256: seal.sha256, pool_sha256: sha256(pool), reviewer: "", rows } };
}

export function reviewTemplate(frozen: unknown, answerPool: unknown) {
  return prepare(frozen, answerPool).template;
}

function checkQuotes(d: Decision, pool: Paper[], earlier: Paper[]) {
  if (!d.anticipated) return null;
  if (d.already_public) {
    const prior = earlier.find(p => p.id === d.already_public!.paper_id);
    if (!prior) throw new Error("Earlier work must come from the frozen pre-cutoff input");
    const { mechanism_quote: m, test_quote: t } = d.already_public;
    if (m.includes(t) || t.includes(m)) throw new Error("Cite the earlier mechanism and test separately");
    if ([m, t].some(quote => !prior.version.excerpts.some(excerpt => excerpt.includes(quote)))) {
      throw new Error("Quoted evidence missing from the frozen paper");
    }
  }
  const p = pool.find(p => p.id === d.paper_id);
  if (!p) throw new Error("Match cites a paper outside the held-out pool");
  if (d.mechanism_quote.includes(d.test_quote) || d.test_quote.includes(d.mechanism_quote)) throw new Error("Cite the mechanism and the test separately");
  if ((d.result === "not_reported") !== (d.result_quote === null)) throw new Error("Result needs its own evidence");
  for (const quote of [d.mechanism_quote, d.test_quote, d.result_quote]) {
    if (quote !== null && !p.version.excerpts.some(excerpt => excerpt.includes(quote))) {
      throw new Error("Quoted evidence missing from the frozen paper");
    }
  }
  return p.version.url;
}

type Counts = {
  sessions: number; session_hits: number; candidates: number; candidate_hits: number; cost_microusd: number | null;
  restated_hits: number; obvious_hits: number; unmeasured_hits: number; candidate_wins: number; session_wins: number;
  session_credit: number;
};
type Hit = { class: HitClass; reach: number | null };
function summarize(sessions: Session[], name: Arm["name"], hits: Map<string, Hit>) {
  const counts: Counts = {
    sessions: 0, session_hits: 0, candidates: 0, candidate_hits: 0, cost_microusd: 0,
    restated_hits: 0, obvious_hits: 0, unmeasured_hits: 0, candidate_wins: 0, session_wins: 0, session_credit: 0,
  };
  let measured = true;
  for (const s of sessions) {
    const a = s.arms.find(a => a.name === name);
    if (!a) return null; // No selective baseline averages across unmatched sessions.
    const found = a.candidates.flatMap(c => hits.get([s.id, name, c.id].join(":")) ?? []);
    const wins = found.filter(h => h.class === "non_obvious").length;
    if (!s.obvious_samples.length) measured = false;
    counts.sessions++;
    counts.session_hits += Number(found.length > 0);
    counts.candidates += a.candidates.length;
    counts.candidate_hits += found.length;
    counts.restated_hits += found.filter(h => h.class === "restated").length;
    counts.obvious_hits += found.filter(h => h.class === "obvious").length;
    counts.unmeasured_hits += found.filter(h => h.class === "unmeasured").length;
    counts.candidate_wins += wins;
    counts.session_wins += Number(wins > 0);
    // Threshold-free view: the session's best hit, discounted by how often plain prompting reached that paper.
    counts.session_credit += Math.max(0, ...found.map(h => h.class === "restated" || h.reach === null ? 0 : 1 - h.reach));
    counts.cost_microusd = counts.cost_microusd === null || a.cost_microusd === null ? null : counts.cost_microusd + a.cost_microusd;
  }
  return {
    ...counts, session_rate: counts.session_hits / counts.sessions,
    candidate_rate: counts.candidates ? counts.candidate_hits / counts.candidates : null,
    // The headline. Null unless every session has samples: an unmeasured hit is not a win and not a miss.
    session_win_rate: measured ? counts.session_wins / counts.sessions : null,
    candidate_win_rate: measured && counts.candidates ? counts.candidate_wins / counts.candidates : null,
    session_credit_rate: measured ? counts.session_credit / counts.sessions : null,
  };
}

export function score(frozen: unknown, answerPool: unknown, decisions: unknown) {
  const { seal, pool, assignments, template } = prepare(frozen, answerPool);
  const reviews = review.parse(decisions);
  if (reviews.freeze_sha256 !== template.freeze_sha256 || reviews.pool_sha256 !== template.pool_sha256) {
    throw new Error("Review targets a different freeze or answer pool");
  }
  const key = (r: { session_id: string; arm: string; candidate_id: string }) => [r.session_id, r.arm, r.candidate_id].join(":");
  const expected = new Map(assignments.map(r => [r.review_id, r]));
  const judged = reviews.rows.map(r => {
    const candidate = expected.get(r.review_id);
    if (!candidate) throw new Error("Unknown or repeated candidate review");
    if (canonicalJson(candidate.proposal) !== canonicalJson(r.proposal)) throw new Error("Review changed the frozen proposal");
    expected.delete(r.review_id);
    const paper_url = checkQuotes(r.decision, pool.papers, seal.data.papers);
    return { ...candidate, decision: r.decision, paper_url };
  });
  if (expected.size) throw new Error("Missing candidate review");

  // Which samples reached which later paper, per session. A sample counts once per paper.
  const reached = new Map<string, Set<number>>();
  for (const r of judged) {
    if (r.arm !== OBVIOUS || !r.decision.anticipated) continue;
    const at = r.session_id + ":" + r.decision.paper_id;
    reached.set(at, (reached.get(at) ?? new Set()).add(r.sample!));
  }
  const sampleCount = new Map(seal.data.sessions.map(s => [s.id, s.obvious_samples.length]));
  const hits = new Map<string, Hit>();
  const rows = judged.filter(r => r.arm !== OBVIOUS).map(({ sample: _, ...r }) => {
    if (!r.decision.anticipated) return { ...r, obviousness: null };
    const samples = sampleCount.get(r.session_id)!;
    const sample_hits = reached.get(r.session_id + ":" + r.decision.paper_id)?.size ?? 0;
    const reach = samples ? sample_hits / samples : null;
    const cls: HitClass = r.decision.already_public ? "restated" : reach === null ? "unmeasured"
      : sample_hits >= PROTOCOL.obvious_min_hits && reach >= PROTOCOL.obvious_min_reach ? "obvious" : "non_obvious";
    hits.set(key(r), { class: cls, reach });
    return { ...r, obviousness: { class: cls, samples, sample_hits, reach } };
  });

  function compare(sessions: Session[]) {
    const lab = summarize(sessions, "rabbithole", hits)!;
    const baselines = Object.fromEntries((["single_agent_search", "plain_prompt"] as const).map(name => {
      const base = summarize(sessions, name, hits);
      if (!base) return [name, null];
      const lift = lab.session_rate - base.session_rate;
      const winLift = lab.session_win_rate !== null && base.session_win_rate !== null ? lab.session_win_rate - base.session_win_rate : null;
      const extra = lab.cost_microusd !== null && base.cost_microusd !== null
        ? (lab.cost_microusd - base.cost_microusd) / (1e6 * lab.sessions) : null;
      return [name, {
        ...base, absolute_session_lift: lift,
        absolute_candidate_lift: lab.candidate_rate !== null && base.candidate_rate !== null ? lab.candidate_rate - base.candidate_rate : null,
        extra_usd_per_session: extra, session_lift_per_extra_usd: extra !== null && extra > 0 ? lift / extra : null,
        // Lift on wins only: anticipated, not already public, and not reachable by plain prompting.
        absolute_session_win_lift: winLift,
        absolute_candidate_win_lift: lab.candidate_win_rate !== null && base.candidate_win_rate !== null ? lab.candidate_win_rate - base.candidate_win_rate : null,
        session_win_lift_per_extra_usd: winLift !== null && extra !== null && extra > 0 ? winLift / extra : null,
      }];
    }));
    return { rabbithole: lab, baselines };
  }
  const { sessions, purpose } = seal.data;
  const personas = [...new Set(sessions.map(s => s.persona))];
  return {
    purpose, ...PROTOCOL, model: seal.data.model, freeze_sha256: seal.sha256, pool_sha256: template.pool_sha256, reviewer: reviews.reviewer,
    ...compare(sessions), by_persona: Object.fromEntries(personas.map(p => [p, compare(sessions.filter(s => s.persona === p))])),
    rows,
  };
}

function read(path: string) { return JSON.parse(readFileSync(path, "utf8")); }

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const [command, ...paths] = process.argv.slice(2);
  try {
    if (command === "search" && paths.length === 2) {
      console.log(JSON.stringify(searchSnapshot(read(paths[0]), paths[1]), null, 2));
    } else if (command === "freeze" && paths.length === 3) {
      const sealed = freeze({ ...corpus.parse(read(paths[0])), ...sessionsInput.parse(read(paths[1])) });
      writeFileSync(paths[2], JSON.stringify(sealed, null, 2) + "\n", { flag: "wx" });
      console.log(sealed.sha256);
    } else if (command === "review-template" && paths.length === 2) {
      console.log(JSON.stringify(reviewTemplate(read(paths[0]), read(paths[1])), null, 2));
    } else if (command === "score" && paths.length === 3) {
      console.log(JSON.stringify(score(read(paths[0]), read(paths[1]), read(paths[2])), null, 2));
    } else {
      throw new Error("Usage: replay.ts search CORPUS QUERY | freeze CORPUS SESSIONS NEW_FREEZE | review-template FREEZE POOL | score FREEZE POOL REVIEW");
    }
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  }
}
