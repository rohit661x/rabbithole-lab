# Rabbithole

**Start with a topic.** Rabbithole helps you turn a curiosity into a question, edit its scope and set a spending cap. Launch the lab to search scholarly abstracts, propose rival hypotheses and review them against fixed criteria. Each candidate's report puts the closest retrieved work, the proposed contribution and the next test together. A pass records an AI review of the evidence inspected. The experiment is still yours to run.

**Status: capped alpha.** You can use it on the website, over HTTP, from the TypeScript SDK, or from an MCP host. Costs are estimates and every run has a hard spending cap. See [`docs/api.md`](docs/api.md).

Live: https://rabbithole-psi-ten.vercel.app · API base: `https://vkgwylcynvnntirqfdbr.supabase.co/functions/v1/research-api` (also at `/api` on the website)

## Use it

| From | How |
| --- | --- |
| Website | Ask a question, adjust the request, start the run, read the report |
| HTTP | `POST /v1/runs` with a bearer API key and an `Idempotency-Key`, poll `GET /v1/runs/{id}`, read `GET /v1/runs/{id}/result` |
| TypeScript | `@rabbithole/sdk` (`packages/sdk-typescript`): `rh.runs.create(...)`, then `rh.runs.waitForResult(id)` |
| MCP, remote | Point your host at `<API base>/mcp` with `Authorization: Bearer rh_live_...` |
| MCP, local | `packages/mcp-server` (`npm run build:mcp`, then `node packages/mcp-server/dist/index.js`) with `RABBITHOLE_API_KEY` set |

Create an API key on the website under **Connect your agent**. The four MCP tools are `rabbithole_start_research`, `rabbithole_get_run`, `rabbithole_get_result` and `rabbithole_cancel_run`.

## How a run works

1. **Plan.** The question is turned into an interpreted question, explicit assumptions, scope, a team of three search specialists, and a review contract: the prior-work check `K1` plus three criteria a demanding reviewer in that field would insist on. The contract is frozen and hashed before any idea exists.
2. **Explore.** Each specialist searches one allowed index (arXiv, OpenAlex, Crossref, PubMed), reads the abstracts and reports what is known and what is open.
3. **Synthesize.** Up to three rival candidates, each with a mechanism, the papers behind it and a proposed test. Never padded.
4. **Review.** Each candidate gets its own prior-work searches and a pass, fail or unknown on every criterion. Unknown never passes.
5. **Decide and adapt.** If a candidate passed, the run assembles its report. If not, and cycles remain, it writes a new strategy version that says what failed and changes the team. It can never change its criteria.
6. **Assemble.** A deterministic report (`report.v1`) with sources, evidence links, every candidate and its review, the strategy history, coverage and standard limitations. It is checked for integrity before it is published.

A run also stops on its cost cap, search cap, deadline, cancellation, a clarification it needs, or a refusal. It always says which, and it still publishes what it has.

### Following up on an idea

Open **Step costs and changes** on a private run to see which papers each research step added, which candidates it affected and how much it cost. Pending reservations appear separately. The ledger starts at launch.

The request card includes an optional six-month follow-up, off by default. For enrolled runs, the service fingerprints the request and final report and records candidate-level actions such as opening a test plan or marking an idea as worth pursuing. Reports stay private. The historical evaluation has a separate offline replay and a worked positive control. Its results are documented in [the evaluation guide](docs/evaluation.md#historical-replay-prototype).

## How it is built

| Path | What it is |
| --- | --- |
| `packages/contracts` | The shared contract: request validation, limits, prices, run and report types, report integrity checks, Markdown rendering, MCP tool definitions. No dependencies |
| `supabase/migrations/202612110000*` | The private `research` schema and the `rh_*` functions: runs, jobs with leases and fencing, budget reservations, idempotency, events, reports, and a 10-second `pg_cron` tick that recovers stuck work and wakes the worker |
| `supabase/functions/_shared/execution` | `RunStore`, the port between the engine and Postgres, and its implementation over the `rh_*` functions |
| `supabase/functions/_shared/research` | The engine: sources, metered model calls, prompts, one file per stage, the report assembler |
| `supabase/functions/research-worker` | Claims jobs and runs stages. Woken by the API, by itself and by the cron tick |
| `supabase/functions/research-api` | The HTTP API, API keys and hosted MCP |
| `supabase/functions/dig` | The original lab engine, still serving the guided questions and older labs |
| `packages/sdk-typescript`, `packages/mcp-server` | The SDK and the stdio MCP server |
| `src/` | The website (Vite and React) |
| `evals/` | A versioned question set, a scorer and a capped runner. See [`docs/evaluation.md`](docs/evaluation.md) |

Decisions are recorded in [`docs/adr/`](docs/adr), the module map and team workflow in [`docs/architecture.md`](docs/architecture.md), and the product brief in [`docs/product-direction.md`](docs/product-direction.md).

## Develop

```sh
npm ci
npm test            # contracts, execution layer on PGlite, engine with fakes, API, SDK, MCP, end to end
npm run typecheck
npm run check:deno  # needs Deno
npm run dev
```

No keys are needed for the tests. A live run costs money: keep `max_cost_usd` small.

## Origin

Built solo at Supabase Builder Day Toronto, 10 December 2026, then rebuilt the same night as a callable research lab. Published in two repos with the same history: [rabbithole](https://github.com/rohit661x/rabbithole), the original, and [rabbithole-lab](https://github.com/rohit661x/rabbithole-lab), the copy used for submission.
