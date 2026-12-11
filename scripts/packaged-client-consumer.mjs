// This file is copied into the isolated consumer by check-packaged-clients.mjs.
import assert from "node:assert/strict";
import { once } from "node:events";
import { writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";
import { Rabbithole } from "@rabbithole/sdk";

const question = "Which measurements help locate a planet around a nearby star?";
const budget = { max_cost_usd: "0.50", max_duration_seconds: 600, max_cycles: 2, max_searches: 24 };
const preview = {
  mode: "preview",
  request: {
    question, context: null, budget, metadata: {},
    constraints: { in_scope: [], out_of_scope: [], allowed_sources: ["arxiv"], evidence_access: "abstracts", include_datasets: false },
  },
};
const token = "fixture-token";
const invalidBudget = { max_cost_usd: "50" };
const unsupported = { code: "unsupported_constraint", message: "The requested budget exceeds the limit.", retryable: false };
const busy = { code: "service_busy", message: "Please retry the preview.", retryable: true };
const expected = ["sdk", "mcp"].flatMap((client) => [
  { client, body: { question, budget: invalidBudget }, status: 422, response: { error: unsupported } },
  { client, body: { question }, status: 503, response: { error: busy } },
  { client, body: { question }, status: 200, response: preview },
]);
let attempts = 0;
const server = createServer(async (req, res) => {
  const step = expected[attempts++];
  try {
    assert.equal(req.url, "/v1/runs/preview");
    assert.equal(req.method, "POST");
    assert.equal(req.headers.authorization, `Bearer ${token}`);
    let raw = "";
    for await (const chunk of req) raw += chunk;
    assert.equal(req.headers["x-rabbithole-client"], step.client);
    assert.deepEqual(JSON.parse(raw), step.body);
    res.writeHead(step.status, { "content-type": "application/json", "retry-after": "0" }).end(JSON.stringify(step.response));
  } catch {
    res.writeHead(400).end("Unexpected request to the preview fixture");
  }
});
server.listen(0, "127.0.0.1");
await once(server, "listening");
const baseUrl = `http://127.0.0.1:${server.address().port}`;
const previewUrl = `${baseUrl}/v1/runs/preview`;

// Install the same fetch guard in the SDK consumer and in the stdio child.
const guard = pathToFileURL(resolve("preview-only.mjs"));
writeFileSync(guard, `
  const send = globalThis.fetch;
  globalThis.fetch = (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url !== ${JSON.stringify(previewUrl)}) throw new Error("Off-fixture fetch blocked");
    return send(input, { ...init, redirect: "error" });
  };
`);
await import(guard.href);

const client = new Client({ name: "clean-install-check", version: "1.0.0" });
try {
  const sdk = new Rabbithole({ apiKey: token, baseUrl, maxRetries: 1, retryBaseDelayMs: 1 });
  await assert.rejects(sdk.runs.preview({ question, budget: invalidBudget }), { code: unsupported.code, status: 422, retryable: false });
  assert.deepEqual(await sdk.runs.preview({ question }), preview);

  const transport = new StdioClientTransport({
    command: resolve("node_modules/.bin/rabbithole-mcp"),
    env: { NODE_OPTIONS: `--import=${guard.href}`, RABBITHOLE_API_KEY: token, RABBITHOLE_BASE_URL: baseUrl },
  });
  await client.connect(transport);
  const { tools } = await client.listTools();
  assert.ok(tools.some(({ name }) => name === "rabbithole_preview_research"));
  const rejected = await client.callTool({ name: "rabbithole_preview_research", arguments: { question, ...invalidBudget } });
  assert.equal(rejected.isError, true);
  assert.deepEqual(rejected.structuredContent, { error: unsupported });
  const result = await client.callTool({ name: "rabbithole_preview_research", arguments: { question } });
  assert.notEqual(result.isError, true);
  assert.deepEqual(result.structuredContent, preview);
  assert.equal(attempts, expected.length);
} finally {
  await client.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
