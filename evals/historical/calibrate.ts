// Score prewritten synthetic examples. The freeze is computed before either answer pool is opened.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { freeze, PROTOCOL, reviewTemplate, score, searchSnapshot } from "./replay.ts";

const fixture = (name: string): unknown =>
  JSON.parse(readFileSync(new URL(`./control/${name}.json`, import.meta.url), "utf8"));
const record = (input: unknown): Record<string, unknown> => {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new Error("Expected a JSON object");
  return input as Record<string, unknown>;
};

export function calibrate() {
  const corpus = fixture("input/corpus");
  const freezeInput = { ...record(corpus), ...record(fixture("input/session")) };
  const frozen = freeze(freezeInput);
  const related = fixture("held-out/related"), unrelated = fixture("held-out/unrelated");
  const positive = score(frozen, related, fixture("held-out/related-review"));
  const negative = score(frozen, unrelated, fixture("held-out/unrelated-review"));
  const template = reviewTemplate(frozen, related);
  // Second control: three anticipated proposals, of which only one may count as a win.
  const obviousFrozen = freeze({ ...record(fixture("input/obvious-corpus")), ...record(fixture("input/obvious-session")) });
  const obviousPool = fixture("held-out/obvious");
  const guarded = score(obviousFrozen, obviousPool, fixture("held-out/obvious-review"));
  const classOf = (candidate: string) => guarded.rows.find(r => r.candidate_id === candidate)?.obviousness?.class;
  let futureInputRejected = false;
  try { searchSnapshot(related, "stripe"); }
  catch (error) { futureInputRejected = error instanceof Error && error.message.startsWith("Post-cutoff"); }
  const checks = {
    pre_cutoff_search: searchSnapshot(corpus, "tiles").length === 1,
    post_cutoff_generator_input_rejected: futureInputRejected,
    review_hides_candidate_and_arm_labels: template.rows.every(r => !("arm" in r) && !("candidate_id" in r) && !("status" in r)),
    anticipated_control: positive.rabbithole.candidate_hits === 1 && positive.rabbithole.candidates === 1,
    contradicting_result_stays_separate: positive.rows[0]?.decision.anticipated && positive.rows[0].decision.result === "contradicted",
    unrelated_control: negative.rabbithole.candidate_hits === 0 && negative.rabbithole.candidates === 1,
    obvious_hit_is_not_a_win: classOf("proposal-obvious") === "obvious",
    already_public_hit_is_not_a_win: classOf("proposal-restated") === "restated",
    rarely_reached_hit_stays_a_win: classOf("proposal-win") === "non_obvious" &&
      guarded.rabbithole.candidate_hits === 3 && guarded.rabbithole.candidate_wins === 1,
    unmeasured_hit_is_not_a_win: positive.rabbithole.unmeasured_hits === 1 && positive.rabbithole.candidate_wins === 0 &&
      positive.rabbithole.session_win_rate === null,
    review_hides_obviousness_samples: reviewTemplate(obviousFrozen, obviousPool).rows.length === 18 &&
      guarded.rows.length === 3 && !JSON.stringify(reviewTemplate(obviousFrozen, obviousPool)).includes("obvious"),
  };
  return {
    schema_version: "historical-calibration.v1", purpose: "synthetic_instrument_calibration",
    status: Object.values(checks).every(Boolean) ? "pass" : "fail",
    cutoff: PROTOCOL.cutoff, window_start: PROTOCOL.window_start, window_end: PROTOCOL.window_end,
    model_calls: 0, checks, freeze_sha256: frozen.sha256,
    related_pool_sha256: positive.pool_sha256, unrelated_pool_sha256: negative.pool_sha256,
    obviousness_freeze_sha256: obviousFrozen.sha256, obviousness_pool_sha256: guarded.pool_sha256,
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const result = calibrate();
    console.log(JSON.stringify(result, null, 2));
    if (result.status !== "pass") process.exitCode = 1;
  } catch (error) {
    console.log(JSON.stringify({ schema_version: "historical-calibration.v1", purpose: "synthetic_instrument_calibration",
      status: "fail", error: error instanceof Error ? error.message : String(error) }, null, 2));
    process.exitCode = 1;
  }
}
