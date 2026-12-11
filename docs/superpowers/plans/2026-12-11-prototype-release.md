# Rabbithole pre-launch prototype

## What this release is for

A person should be able to bring a topic, review the question and its limits, and decide whether to launch. An agent should be able to prepare the same request over HTTP or MCP. The acceptance check ends after the preview. The public lab and development fixtures let a visitor inspect an example outcome without launching research.

## Product and implementation plan

| Journey | Implementation | Acceptance check |
| --- | --- | --- |
| Start with a topic | Keep the question field and Connect your agent in the hero. Offer editable examples and starting fields. Put the public example below the hero. | At phone and desktop widths, the visitor can reach the field and connector. Switching to a precise question carries their text forward. |
| Recover a draft | Keep the topic and answers when optional guidance stalls. Offer retry and manual editing. | A late reply cannot replace the manual editor or a new draft. Test with delayed responses. |
| Inspect the report | Put the closest linked source alongside the proposed difference. State whether the lab inspected metadata, an abstract, or full text. | Older and partial reports render. Metadata alone does not establish a finding. |
| Take an idea away | Copy or download one candidate with its source, proposed test and a result that would count against it. | Both actions produce the same text. Download works when clipboard permission is denied. |
| Connect an agent | Issue a workspace key, choose a client, test tool discovery, and provide an authenticated read-only HTTP example. | A fresh key discovers the expected tools. A revoked key fails. Neither check starts a run. |
| Preview a request | Use the same request validator for the browser, HTTP, SDK and MCP preview. Show the normalized question, allowed evidence and limits. | Equivalent input returns equivalent normalized output. An unsupported limit fails. No run, job, reservation or model call is created. |
| Audit a recorded result | Use the offline evaluation command on the public complete and partial fixtures. Report evidence coverage, proposed tests, events and available cost data. | The output is reproducible without a key. Unavailable information is explicit. |

## Implementation boundaries

The source of truth for research requests and tools is `packages/contracts`. The Vercel app is a client of the Supabase research API. Hosted MCP and the local stdio server adapt the same service for agent clients. Keep the preview separate from the explicit start operation. Preview confirms request shape and limits. A workspace’s remaining allowance or service availability can change before launch.

Use the existing React components, accessible form controls, typography and colors in `src`. Use the existing `Ask` form for both homepage entry points. Keep the connector’s setup controls in `src/Connect.tsx` and report presentation in `src/RunPage.tsx`. Empty states and downloadable text must distinguish a proposed experiment from an observed result. Keep private runs in their owning workspace.

## Release verification

1. Use the lockfile with `npm ci`. Run `npm test`, `npm run build`, `npm run build:sdk`, `npm run build:mcp` and `npm run check:deno`.
2. Verify the homepage on a small phone, tablet and desktop. Open the agent connector, follow the public example, and switch from a typed question to manual setup. For guided flows, intercept the research provider and exercise success, delay and failure.
3. With `npm run dev`, open `/?run=fixture` and `/?run=fixture-cancelled`. Check a linked paper, evidence depth, missing fields, copy, and downloaded text. These fixtures are development-only.
   The named public sample at `/?example=earworms` exercises the report design on Vercel without initializing a guest account or reading private runs. Check its direct URL, the homepage link, return navigation and downloads.
4. Exercise authenticated preview and discovery in an isolated test workspace. Use a temporary key, revoke it after testing, and exclude credentials and private content from output. Check unauthorized and invalid requests too.
5. Check the live homepage and its assets through the production alias. Compare the live OpenAPI paths with the repository, check the release commit’s Vercel status, and record the commit, exact test results and limitations.

## Restore a release

The `prototype-base-2026-12-11` Git tag points to the exact source tree of `ec15b81`. Commit `94be1df` restored that tree on main while retaining the intervening history. Public example URLs and existing private records were preserved.

Keep a named release tag for every verified production checkpoint. To undo a release, revert its merge commit against its first parent on a new branch, run the checks, then merge into main. Vercel follows main. Redeploy the research API from the same revision when its contract changes. A Vercel-only rollback restores the frontend bundle. For an individual UI change, revert its feature commit or feature merge.

## Before declaring the prototype ready for a real launch

Check error recovery with network interruptions, the SDK and both MCP transports against the same request, and the current private-workspace authorization behavior. Distinguish fixture evidence, hosted no-launch verification, and historical paid-run evidence in any release report. The evaluation design and longer-term research quality benchmarks remain tracked separately.

## Overnight checkpoints

Pick the next unchecked item using the latest commits and verified results. Record the revision, command or URL, actual result and remaining limitation. A fixture or local result should say so. Retain private credentials only in the authorized test process.

1. Exercise the deployed HTTP, hosted MCP and web previews against the same workspace and confirm its run list stays empty. Check the zero-spend path after revocation. Use `node scripts/prelaunch-smoke.mjs` for repeatable hosted checks.
2. Verify the local stdio package and TypeScript SDK from clean installable artifacts. Use a disposable local service to test discovery, invalid limits, successful preview and retry behavior. Record precisely which client versions were exercised.
3. Cross-check a complete and partial recorded report against the offline audit. Confirm traceable citations, missing baselines and unknowns. Build coverage for any additional failure exposed by the audit.
4. Check private telemetry with updates arriving between the run and event reads. Show settled costs separately from open reservations. Add coverage for a missing report, a truncated event window, and a workspace with no access.
5. Inspect the mobile and keyboard paths through input, preview, connector, report and export. Check disconnect/retry at the point where a user could otherwise lose work.
6. From a clean checkout, rerun the release checks, verify the public alias against the tagged revision and rehearse restoring a release in a disposable worktree. Rehearse outside production.
7. Publish a morning summary in the repository and reply with live links, test counts, measured gaps, actual launch count for the acceptance workspace and the release and restore tags.

- [API and MCP reference](../../api.md)
- [Offline evaluation](../../evaluation.md)
- [Private run telemetry](../../run-telemetry.md)
- [System architecture](../../architecture.md)
- [Evaluation design](../specs/2026-12-11-evaluation-design.md)
