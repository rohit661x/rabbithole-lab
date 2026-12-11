import assert from "node:assert/strict";
import test from "node:test";
import openapi from "../../docs/openapi.json" with { type: "json" };
import { validateRequest } from "../../packages/contracts/src/request.ts";
import { checkPrelaunch } from "../../scripts/prelaunch-smoke.mjs";

const base = "https://example.invalid/api";
const apiKey = "fake-credential-for-tests";
const httpPreview = "/v1/runs/preview";
const tool = "rabbithole_preview_research";

function fixture({ fail = "" } = {}) {
  const calls: string[] = [];
  const logs: string[] = [];
  const operations = { ...openapi.paths, [httpPreview]: { post: { operationId: "previewRun", responses: { "200": {} } } } };
  async function transport(input: string, init: RequestInit) {
    assert.ok(input.startsWith(base + "/"));
    assert.equal(init.redirect, "error");
    const path = input.slice(base.length);
    const headers = new Headers(init.headers);
    const body = init.body ? JSON.parse(String(init.body)) : undefined;
    const label = path === "/mcp" ? body.method : init.method + " " + path;
    calls.push(label);
    if (init.method === "GET") {
      assert.equal(headers.get("Authorization"), null);
      if (path === "/v1/health") return Response.json({ ok: true, api_version: "v1", engine: "test" });
      assert.equal(path, "/openapi.json");
      return Response.json({ openapi: "3.1.0", paths: fail === "paths" ? {} : operations });
    }
    assert.equal(headers.get("Authorization"), "Bearer " + apiKey);
    if (path === httpPreview) {
      const normalized = validateRequest(body);
      assert.ok(normalized.ok);
      const expected = { mode: "preview", request: normalized.request };
      if (fail === "run") return Response.json({ ...expected, run_id: "private-run-id" });
      if (fail === "redirect") return new Response(null, { status: 307, headers: { Location: "https://other.invalid/" } });
      return Response.json(expected);
    }
    assert.equal(path, "/mcp");
    const result = (value: unknown) => Response.json({ jsonrpc: "2.0", id: body.id, result: value });
    if (body.method === "initialize") return result({ protocolVersion: body.params.protocolVersion, capabilities: { tools: {} }, serverInfo: { name: "rabbithole" } });
    assert.equal(headers.get("MCP-Protocol-Version"), "2025-11-25");
    if (body.method === "notifications/initialized") {
      assert.equal(body.id, undefined);
      return new Response(null, { status: 202 });
    }
    if (body.method === "tools/list") {
      const names = ["rabbithole_start_research", tool, "rabbithole_cancel_run", "rabbithole_get_result", "rabbithole_get_run"];
      if (fail === "catalog") names.pop();
      return result({ tools: names.map(name => ({ name })) });
    }
    assert.equal(body.method, "tools/call");
    assert.equal(body.params.name, tool);
    const { question, allowed_sources, max_cost_usd, max_cycles } = body.params.arguments;
    const normalized = validateRequest({ question, constraints: { allowed_sources }, budget: { max_cost_usd, max_cycles } });
    assert.ok(normalized.ok);
    return result({ structuredContent: { mode: "preview", request: normalized.request }, isError: fail === "mcp" });
  }
  return { calls, logs, run: (key?: string) => checkPrelaunch({ base, apiKey: key, transport, log: (line: string) => logs.push(line) }) };
}

const publicCalls = ["GET /v1/health", "GET /openapi.json"];

test("public smoke sends no credential and makes only two GET requests", async () => {
  const f = fixture();
  await f.run();
  assert.deepEqual(f.calls, publicCalls);
  assert.match(f.logs.at(-1)!, /SKIP/);
});

test("authenticated smoke can call only the two previews and MCP discovery", async () => {
  const f = fixture();
  await f.run(apiKey);
  assert.deepEqual(f.calls, [...publicCalls, "POST /v1/runs/preview", "initialize", "notifications/initialized", "tools/list", "tools/call"]);
  assert.doesNotMatch(f.logs.join("\n"), /fake-credential|planet radius/);
});

test("fail closed on missing routes, redirects, created runs or bad MCP replies", async () => {
  for (const [fail, message] of [["paths", "OpenAPI lost"], ["run", "HTTP preview"], ["redirect", "HTTP 307"], ["catalog", "tool catalog"], ["mcp", "MCP preview"]]) {
    const f = fixture({ fail });
    await assert.rejects(f.run(apiKey), (error: Error) => {
      assert.ok(error.message.includes(message));
      assert.doesNotMatch(error.message, /fake-credential|private-run-id|planet radius/);
      return true;
    });
  }
});
