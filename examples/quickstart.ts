// Preview a research question and its normalized limits.
//
//   export RABBITHOLE_API_KEY=rh_live_...
//   node examples/quickstart.ts "Which retrieval strategies reduce unsupported claims in research assistants?"
//
// Node 22.18+ runs .ts directly. Outside this repo, import from "@rabbithole/sdk" instead.
// Add --launch to start paid research explicitly. To resume after restarting the
// process, reuse the RABBITHOLE_IDEMPOTENCY_KEY printed before the launch.
import { parseArgs } from "node:util";
import { Rabbithole, RabbitholeError } from "../packages/sdk-typescript/src/index.ts";

const { values, positionals } = parseArgs({ options: { launch: { type: "boolean" } }, allowPositionals: true });
if (positionals.length > 1) throw new Error('Usage: node examples/quickstart.ts [--launch] "your question"');
const question = positionals[0] ?? "Which retrieval strategies reduce unsupported claims in research assistants?";
const draft = { question, budget: { max_cost_usd: "0.50", max_cycles: 2 } };
const rh = new Rabbithole({ apiKey: process.env.RABBITHOLE_API_KEY, baseUrl: process.env.RABBITHOLE_BASE_URL });

async function launch() {
  const idempotencyKey = process.env.RABBITHOLE_IDEMPOTENCY_KEY || crypto.randomUUID();
  console.error(`For this request, reuse RABBITHOLE_IDEMPOTENCY_KEY=${idempotencyKey} on any retry.`);
  const run = await rh.runs.create(draft, { idempotencyKey });
  console.error(`run ${run.run_id} ${run.created ? "started" : "already existed"}; watch it at ${run.links.web}`);

  let last = "";
  const { run: final } = await rh.runs.waitForResult(run.run_id, {
    timeoutMs: 20 * 60_000,
    onUpdate: (v) => {
      const line = `${v.status} / ${v.phase} / cycle ${v.cycle} / $${v.usage.estimated_cost_usd}`;
      if (line !== last) console.error((last = line));
    },
  });
  console.error(`finished: ${final.status}, ${final.research_outcome ?? "not assessed"}, ${final.report_completeness} report`);
  console.log(await rh.runs.markdown(run.run_id));
}

try {
  if (values.launch) await launch();
  else console.log(JSON.stringify(await rh.runs.preview(draft), null, 2));
} catch (e) {
  if (e instanceof RabbitholeError) {
    // A timeout or abort never loses the run: resume with waitForResult(e.runId).
    console.error(`${e.code}: ${e.message}${e.runId ? ` (run ${e.runId})` : ""}${e.idempotencyKey ? ` (retry with RABBITHOLE_IDEMPOTENCY_KEY=${e.idempotencyKey})` : ""}`);
    process.exit(1);
  }
  throw e;
}
