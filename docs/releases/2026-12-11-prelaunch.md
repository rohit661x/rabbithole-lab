# December 11 pre-launch release

## First production checkpoint

The public website, HTTP API and hosted MCP can validate a research request without creating a research run. The frontend, API, TypeScript SDK and stdio server share the normalized request contract. The existing start operation remains a separate action with a spending cap.

| Version | What it restores |
| --- | --- |
| [prototype-base-2026-12-11](https://github.com/rohit661x/rabbithole-lab/tree/prototype-base-2026-12-11) | The exact `ec15b81` source, including the original agent-first homepage. |
| [prototype-web-2026-12-11](https://github.com/rohit661x/rabbithole-lab/tree/prototype-web-2026-12-11) | The focused hero, editable topic handoff, connector setup, source comparisons and idea export at `7dd25bb`. |
| [prototype-prelaunch-v1](https://github.com/rohit661x/rabbithole-lab/tree/prototype-prelaunch-v1) | Verified web, API, SDK and MCP preview, private telemetry and offline audit at `e9c504b`. |

## Evidence at e9c504b

- All 267 automated tests passed locally. The frontend, SDK and stdio MCP server built. Deno checked each of the three Edge Functions. [GitHub Actions](https://github.com/rohit661x/rabbithole-lab/actions/runs/48729573843)
- Vercel marked the deployment successful. In an isolated Chrome session, a new guest created a temporary key, registered the hosted tool catalog as reachable, and previewed the entered question on the request card. [Vercel deployment](https://vercel.com/rohits-projects-4c76337c/rabbithole/BkqDtNRRd3CEQVk9TgYAYthSbqY4)
- The production HTTP and hosted MCP previews returned the same normalized draft for the smoke-test question. MCP initialized, acknowledged the client, listed five tools and handled the preview. Authenticated private telemetry returned 404 for an unknown run. The unauthenticated endpoint returned 401.
- The acceptance workspace contained **zero research runs before and after**. Its temporary API key was revoked and a subsequent request returned 401. There was no research-provider invocation as part of this acceptance sequence.
- The homepage passed keyboard and layout checks at 320, 390, 768 and 1440 pixels. The report actions produced identical copied and downloaded text in desktop and mobile Chrome. Scoped accessibility scans returned zero violations for the hero, connector and report action/comparison regions.
- Complete and partial telemetry for a populated workspace, access isolation, and the event-window boundary were exercised in database-backed tests with fake providers. The positive telemetry result was verified in the test database.
- The production Supabase migration dry run reported no pending migrations. The earlier evaluation tables were retained in a private archive during the return to `ec15b81`. Neither preview nor operational telemetry requires a database migration.
- All three tags were restored in a disposable worktree and compared against their target Git trees. The baseline tree hash was `7ba12611165e7b0a2da014fdc1391b6d445a5931`, an exact match for `ec15b81`.

## What the offline audit found

| Recorded public example | Events | Citation references resolved | Tests with a falsifier | Tests with a baseline and falsifier |
| --- | ---: | ---: | ---: | ---: |
| Completed example | 39 | 30 of 30 | 6 | 1 |
| Cancelled example | 38 | 24 of 24 | 3 | 0 |

These are report quality checks on example data. Citation resolution means an identifier has a matching source entry. It does not establish that a paper supports a claim. The fixtures illustrate usage accounting. A report can identify a falsifying result while still omitting the comparison group needed to run a useful experiment.

## Restore any tagged source

Use a fresh worktree so a restore leaves existing edits alone. Substitute the tag and branch name as appropriate.

```sh
git fetch origin main --tags
git worktree add -b restore/prototype-v1 ../rabbithole-restore origin/main
cd ../rabbithole-restore
git restore --source=prototype-prelaunch-v1 --staged --worktree -- .
git diff --cached --exit-code prototype-prelaunch-v1 -- .
git commit -m "Restore the verified pre-launch prototype"
```

Review the commit, run its tests and integrate the restore through main. When the selected tag already matches main, the worktree will have nothing to commit. Vercel deploys main. For a cross-stack restore, deploy the Edge Functions from that same checkout, check public health and OpenAPI, and use the acceptance procedure corresponding to that revision. Keep private data in place. Release-specific reverting and tagged-tree restoration both preserve Git history.

The remaining iterations are tracked in the [prototype plan](../superpowers/plans/2026-12-11-prototype-release.md). For endpoint behavior and evidence definitions, see the [API](../api.md), [private telemetry](../run-telemetry.md) and [offline audit](../evaluation.md).

## Linux packaged-client checkpoint

The v2 release verified the public example, installed clients and six offline historical controls. Its [release notes and original acceptance results](https://github.com/rohit661x/rabbithole-lab/releases/tag/prototype-prelaunch-v2) remain attached to `4bc039e`.

The follow-up fixes a reproducible failure on Linux. An empty npm cache populated by `npm ci` held dependency archives, but the previous consumer install still requested registry metadata and stopped with `ENOTCACHED`. The new consumer uses the repository lockfile and installs both built tarballs offline. It compiles a TypeScript consumer, discovers the preview tool over stdio, and verifies error handling and retry behavior against a loopback fixture.

- Linux x64, Node 24.24.0 and npm 11.21.3: a fresh cache installed 136 project packages. The isolated offline install added 97 packages. Each client received a 422 for an unsupported budget, retried a 503 on a valid request and received the expected preview. The fixture counted exactly six preview requests.
- The local test suite passed all 280 tests with test-file concurrency set to two. Frontend type checking, the production frontend build, SDK and MCP builds, the offline report audit and the six historical calibration checks passed. No research provider participated.
- The workflow runs the clean consumer check on Ubuntu with Node 22. A successful `checks` job on the revision records the CI result. [Reproduce the package check](../packaged-clients.md)
- To undo the checkpoint in a fresh branch from current main, run `git revert -m 1 <checkpoint-merge-sha>`, test the result and merge through a pull request. The original v2 tag preserves the full tree from before the change. This checkpoint changes CI, the test harness and documentation. It requires no database or function migration.

## Browser journey checkpoint

The Ubuntu `checks` job opens the built frontend in Chromium at phone and desktop widths. It exercises keyboard navigation in the agent connector, opens the recorded earworm report, downloads its Markdown and returns to the homepage. A separate request-card check types a question, simulates a guest signup and a rejected preview, then retries. It requires the editor to retain the question and submit the identical draft twice. The test serves `dist/` on loopback and uses synthetic configuration. It needs no account or model credentials.

To reproduce from a fresh checkout on Linux, run these commands at the repository root. The install commands download the project dependencies and the pinned Playwright build of Chromium.

```sh
npm ci
VITE_SUPABASE_URL=https://placeholder.supabase.co VITE_SUPABASE_KEY=placeholder npm run build
browser_env=$(mktemp -d)
python3 -m venv "$browser_env"
"$browser_env/bin/python" -m pip install -r scripts/browser-requirements.txt
"$browser_env/bin/python" -m playwright install --with-deps --only-shell chromium
"$browser_env/bin/python" scripts/check-browser.py
```

If Chromium is already installed, set `CHROMIUM_PATH` to its absolute executable path for the last command and skip the Playwright browser installation. CI uses Playwright’s pinned browser. A successful **Exercise the public lab journey in Chromium** step on a revision records this local browser result. Production alias checks are recorded separately.

## Concurrent telemetry checkpoint

A local PGlite regression test places a worker's partial-report publication between the run-row read and the event-prefix read of one HTTP telemetry request. A second poll observes the published report. A later settlement releases an outstanding reservation and updates current costs while preserving the published summary. All worker inputs use fake model and search services.

The API tests also exercise an interrupted event read, an interrupted report read and continuation beyond the 200-event prefix while another event arrives. To reproduce after `npm ci`, run:

```sh
node --test --test-concurrency=1 tests/api/telemetry.test.ts tests/integration/e2e.test.ts
```

These are deterministic interleavings in the local database and API harness. They do not measure production contention. This checkpoint adds regression coverage and [consumer guidance](../run-telemetry.md) and requires no migration or Edge Function deployment.

## Connector key recovery checkpoint

The connector offers an explicit replacement after a rejected key or after the owner revokes the displayed key. Starting replacement focuses the key-name field. Submitting the form issues the new key. A connection interruption keeps the current key available for retry. [Recovery instructions](../api.md#replace-a-rejected-connector-key)

The browser check above exercises this flow at 390 and 1440 pixels with simulated credentials. At each width it expects one guest signup, two explicit key creations and three discovery attempts. The fixture rejects the first key, interrupts discovery with the replacement, then returns the five-tool catalog on retry. The check allows only the expected service requests.

## Guided draft recovery checkpoint

While the guide is drafting, **Write the request myself** carries the topic and answers into the editable question and moves keyboard focus there. Leaving the guide or reaching its timeout cancels its pending browser request. The editor ignores a superseded response. This describes the browser's behavior; a provider may already have received work before the visitor switched.

The Chromium check uses local fixtures at phone and desktop widths. A simulated guide asks a narrowing question, receives a typed answer and fails to prepare a draft. The visitor retries, switches to manual editing while the retry is pending, and edits the question. The check verifies the retry payload, focus and retained edit. Use the browser reproduction commands above. It needs no hosted account or research provider.

## Rehearse recovery from the five overnight changes

From a full checkout with the release tags, run `python3 scripts/check-release-recovery.py`. CI runs the same command. It uses local Git objects to rehearse these five merge reversals in order in a disposable checkout. The drill checks the tree after each reversal and the final tree against the verified v2 release. It can run without credentials, a database or a research provider.

| Undo this change | Merge to revert with `git revert -m 1` | Expected prior revision in this drill |
| --- | --- | --- |
| Guided draft recovery | [ea6402e](https://github.com/rohit661x/rabbithole-lab/pull/5) | `d54af25` |
| Connector key recovery | [d54af25](https://github.com/rohit661x/rabbithole-lab/pull/4) | `72b08d9` |
| Concurrent telemetry checks | [72b08d9](https://github.com/rohit661x/rabbithole-lab/pull/3) | `aca917b` |
| Browser report and draft checks | [aca917b](https://github.com/rohit661x/rabbithole-lab/pull/2) | `a3fcf5f` |
| Clean Linux package checks | [a3fcf5f](https://github.com/rohit661x/rabbithole-lab/pull/1) | `4bc039e` |

For an individual change, make a branch from current main, revert its merge, test the resulting branch and merge the rollback through a PR. Later changes may depend on it. For an exact v2 restore from a newer main, use the tagged-source procedure above with `prototype-prelaunch-v2`. Its verified tree is `2f9001e3a6f9f388b9a4d8094265528770925490`. For the original baseline use `prototype-base-2026-12-11` at `ec15b81`. These procedures restore source. Keep private data in place.

In an independent restore from `ea6402e`, the recovered v2 source passed all 280 tests after a clean offline install. The frontend, SDK and stdio MCP server built. The recorded earworm report downloaded at 390 and 1440 pixels with the same 18,955-byte Markdown file (SHA-256 `747ccf05779f861a156ef2d2e1bac9260b0773ea5f332e24c3f6e92d9d3641ac`). No production restore was performed.
