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
