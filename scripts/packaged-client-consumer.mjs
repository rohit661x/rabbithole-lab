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
const calls = [];
const server = createServer(async (req, res) => {
  calls.push({ path: req.url, client: req.headers["x-rabbithole-client"] });
  try {
    assert.equal(req.url, "/v1/runs/preview");
    assert.equal(req.method, "POST");
    assert.equal(req.headers.authorization, `Bearer ${token}`);
    let raw = "";
    for await (const chunk of req) raw += chunk;
    assert.equal(JSON.parse(raw).question, question);
    res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(preview));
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
    return send(input, init);
  };
`);
await import(guard.href);

const client = new Client({ name: "clean-install-check", version: "1.0.0" });
try {
  const sdk = new Rabbithole({ apiKey: token, baseUrl, maxRetries: 0 });
  assert.deepEqual(await sdk.runs.preview({ question }), preview);

  const transport = new StdioClientTransport({
    command: resolve("node_modules/.bin/rabbithole-mcp"),
    env: { NODE_OPTIONS: `--import=${guard.href}`, RABBITHOLE_API_KEY: token, RABBITHOLE_BASE_URL: baseUrl },
  });
  await client.connect(transport);
  const { tools } = await client.listTools();
  assert.ok(tools.some(({ name }) => name === "rabbithole_preview_research"));
  const result = await client.callTool({ name: "rabbithole_preview_research", arguments: { question } });
  assert.notEqual(result.isError, true);
  assert.deepEqual(result.structuredContent, preview);
  assert.deepEqual(calls, ["sdk", "mcp"].map((client) => ({ path: "/v1/runs/preview", client })));
} finally {
  await client.close();
  server.closeAllConnections();
  await new Promise((done) => server.close(done));
}
