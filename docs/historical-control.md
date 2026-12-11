# Historical anticipation control

Could Rabbithole have proposed a mechanism and a test before researchers published something similar? The historical evaluator scores **already prepared** proposals against later papers. Its first release calibrates the machinery on synthetic data. All papers, dates, judgments and proposals in the bundled control are invented. The example invokes zero models, contacts zero providers and starts zero research runs.

```sh
npm run --silent eval:historical-control
```

A passing command emits `historical-calibration.v1` with `status: "pass"`, eleven true checks, and fingerprints for the frozen inputs and answer pools. A failed check yields exit code 1. The checks exercise cutoff-safe search, rejection of future input, masked review identities, an anticipated proposal, separate scoring of a contradicted prediction, and rejection of an unrelated match. The positive fixture concerns rotating tiles. Its later paper tests the predicted mechanism but reports equal error rates. The negative pool concerns rain gauges. A second fixture has three anticipated proposals: one that plain prompting keeps reaching, one that was already public, and one real win. Five checks confirm that only the last one counts.

These are calibration fixtures with prewritten judgments. A positive and a negative control establish that the instrument handles those two cases. A false-match rate for a human rater or AI judge requires independent judgments on a larger unrelated pool. Scientific usefulness, novelty and expert demand each require their own evidence.

## Anticipated is not the same as a win

A later paper can match a proposal because the proposal was the obvious next step, or because it restated something already published. Neither should score as a win. Each anticipated proposal therefore gets one of four classes:

| Class | Rule | Counts as a win |
| --- | --- | --- |
| `restated` | The reviewer quotes a paper in the frozen pre-cutoff input that already had both the mechanism and the test (`already_public`). | No |
| `obvious` | Independent plain-prompt samples for the same curiosity keep reaching the same later paper: at least 2 samples and at least 20% of them. | No |
| `non_obvious` | Anticipated, not already public, and reached by fewer samples than that. | Yes |
| `unmeasured` | The session has no samples. | No, and the win rates are `null` |

The samples are `obvious_samples` in each session: separate plain prompts on the pinned model, given the curiosity and the persona's narrowing answers, with no search and no pipeline. Each sample holds as many ideas as the lab produced. A real replay needs at least five per session. They are frozen with the session, belong to no arm and are left out of every cost.

Obviousness attaches to the **later paper**, not to the wording of a proposal. The reviewer judges the samples in the same blind packet as every other proposal, and the scorer counts how many samples reached each paper. No one has to decide whether two proposals "say the same thing". A sample counts once per paper however many of its ideas match. The rule is the same for every arm, so a baseline's obvious hit is discounted exactly like the lab's.

The thresholds are part of the protocol and its hash, fixed before any scoring. Two samples are required because a single match can be luck: if plain prompting reaches a paper 5% of the time, one of five samples hits it in about a quarter of sessions, but two do in about 2%.

The score reports, per arm:

- `session_hits` and `candidate_hits`: every anticipated proposal, as before;
- `restated_hits`, `obvious_hits` and `unmeasured_hits`: the hits that are not wins, by reason;
- `session_wins`, `candidate_wins` and their rates: the headline;
- `session_credit_rate`: a view without the threshold. Each session scores its best hit as one minus the share of samples that reached that paper;
- against each baseline, `absolute_session_win_lift`, `absolute_candidate_win_lift` and `session_win_lift_per_extra_usd`.

Limits. Five samples separate "plain prompting usually gets this" from "it rarely does" and nothing finer. "Obvious" here means obvious to the pinned model without search; an idea obvious to every expert in a field but not to the model still counts as a win, which is why human spot checks stay in the design. Whether an idea was already public depends on the frozen input containing the earlier paper.

## What each participant receives

| Step | Inputs | Output |
| --- | --- | --- |
| Prepare | Versioned paper excerpts available through **March 31, 2026**, a curiosity, persona, scope and budget | Proposals for the lab and paired baseline, including rejected and unassessed ideas, plus the plain-prompt obviousness samples |
| Freeze | Earlier corpus and completed sessions | A write-once JSON artifact with a SHA-256 commitment to the protocol, corpus, sessions, proposal count and texts |
| Adjudicate | Unlabelled proposals (arms and samples mixed), later excerpts, and the frozen earlier excerpts for `already_public` | A completed row for every proposal, one decision per pool |
| Score | Frozen artifact, exact answer pool and completed reviews | Citation-checked matches, separate directional outcomes and paired metrics per arm and persona |

The shipped command works with prepared inputs. The included session has `model: null`. A future generation job must follow the pinned model and its knowledge-cutoff requirements in the [evaluation design](superpowers/specs/2026-12-11-evaluation-design.md). A stored model name alone cannot establish training-data isolation.

Give a future generation process a separate input-only directory or read-only volume plus an empty output directory. Keep the answer pool, later paper titles, target-inspired curiosities, review labels and adjudication files outside that process’s filesystem and retrieval access. The freeze command has no answer-pool argument. The tests also run it in a process whose filesystem permissions deny the held-out directory. Commit the freeze fingerprint with an independent timestamp before handing any answer pool to a rater. An artifact and a recomputable hash alone cannot prove when it was written.

The review packet omits arm names, candidate labels, status and cost. Its opaque row IDs bind each verdict to the original proposal. Give the adjudicator the packet and answer corpus only. Comparing the packet against the freeze or the generation logs can reveal the assignment.

## First-public dates and evidence

Eligible answer papers were **first made public from April 1 through September 30, 2026, inclusive**. The evaluator takes the earliest date across a paper’s recorded versions. It also requires the particular version used for quotations to be available by the end of the window. A journal publication after September does not exclude an April preprint when the April text is the evidence.

Each real record needs a stable paper ID, the date and primary-source URL for the quoted version, verbatim excerpts, and dated primary-source URLs for other known releases of the same work. For example, verify the v1 entry in the arXiv submission history and check bioRxiv, medRxiv or the publisher’s first online posting as appropriate. A database ingestion date, issue date or current abstract is insufficient. Deduplicate alternate versions of the same work, including aliases that use another DOI or preprint identifier. The program rejects repeated IDs and shared release URLs across records. A human curator must resolve remaining aliases, confirm the earliest public posting and verify that each excerpt belongs to its cited version. The control itself performs no external lookups.

A human reviewer should record whether the paper pursues the proposed mechanism **and** the proposed test or outcome. An anticipated proposal needs separate quotations for the overlaps. The prediction’s outcome is then adjudicated independently as supported, contradicted, inconclusive or unreported. The scorer checks that the quotations occur in the supplied version. A human must decide whether their meaning supports the judgment. Sample both matches and misses for independent review before reporting scientific performance.

## Reproduce the individual stages

Run from the repository root. Replace the fixture paths with local prepared artifacts when auditing real sessions. Use a fresh output directory for each freeze.

```sh
audit_dir=$(mktemp -d)
control=evals/historical/control
replay=evals/historical/replay.ts

node "$replay" search "$control/input/corpus.json" tiles
node "$replay" freeze "$control/input/corpus.json" "$control/input/session.json" "$audit_dir/frozen.json"
node "$replay" review-template "$audit_dir/frozen.json" "$control/held-out/related.json" > "$audit_dir/blind-review.json"
node "$replay" score "$audit_dir/frozen.json" "$control/held-out/related.json" "$control/held-out/related-review.json"
```

For a real evaluation, a reviewer fills in the generated template instead of using the example decisions. The scorer rejects incomplete or duplicated reviews, altered proposals, a mismatched pool or freeze, unverifiable quotations, and references to unavailable sources. Either a successful or an unsuccessful prediction can have been anticipated. For paired lift, each real session must have a lab arm and a plain-prompt arm with equal proposal counts. The plain baseline gets no retrieved source IDs. Cost-based lift requires recorded costs in both arms and positive incremental lab spend. Missing costs stay unknown.
