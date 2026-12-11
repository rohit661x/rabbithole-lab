# Private run telemetry

Call `GET /v1/runs/{run_id}/telemetry` with the same bearer credential used to inspect a run, or call `await rh.runs.telemetry(runId)` with the TypeScript SDK. The response uses `schema_version: "telemetry.v1"`. A different workspace receives the same 404 as an unknown run. Reading telemetry starts no research.

| Field | How to interpret it |
| --- | --- |
| `status`, `phase`, `cycle`, timestamps | Latest run row read by the API. Start and finish timestamps remain null until recorded. |
| `research_outcome`, `report_completeness`, `stop_reason` | The recorded assessment, available report coverage and reason execution stopped. |
| `current_usage` | Run-level settled cost and outstanding reservations in separate USD decimal strings with six fractional digits. Their sum is the recorded amount against the cap. Reservations may be reconciled after publication. Model calls and searches count unreleased reservations. Token counts reflect usage recorded so far. |
| `event_window` | Counts of recorded retries, failed jobs, completed reviews and strategy revisions in the first 200 events ordered by cursor. `truncated` means at least one later event was present. Continue with the events endpoint using `last_included_cursor` to read further. An empty prefix has null cursor and timestamp. |
| `published_report` | The terminal report revision and publication time, candidate counts by review status, and the report's recorded source-inspection count. A missing report gives null. A published partial report describes only the work it contains. |

The run, event prefix and report are separate workspace-scoped reads. For a running lab, work can advance between reads. A zero within the event prefix describes that prefix only. Passing a check records an AI review decision. Telemetry does not measure novelty, establish what caused an outcome, or attribute spending to individual steps.

### When a run finishes during a read

The API reads the run row first. If it sees an active run, it returns the status and usage from that row and skips the report lookup. Its later event read can already include the worker's publication event. Poll telemetry again for the terminal status and published report. A temporarily newer event cursor is expected under this contract.

For a truncated prefix, pass `last_included_cursor` as `after` to the events endpoint. The page starts with the first event omitted from telemetry and can include events appended since the telemetry response. If a required store read throws, the API returns an error. Retry the GET to obtain a fresh observation. Treating the failed read as zero events or a missing report would discard evidence.
