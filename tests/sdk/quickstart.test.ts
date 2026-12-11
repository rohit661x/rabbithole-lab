import { strict as assert } from "node:assert";
import { execFile } from "node:child_process";
import { once } from "node:events";
import { createServer } from "node:http";
import { test } from "node:test";
import { promisify } from "node:util";
import { validateRequest } from "../../packages/contracts/src/request.ts";

const execute = promisify(execFile);

test("the advertised SDK quickstart previews by default and makes no launch request", async (t) => {
  const paths: string[] = [];
  const server = createServer(async (req, res) => {
    paths.push(`${req.method} ${req.url}`);
    if (req.method !== "POST" || req.url !== "/v1/runs/preview") {
      res.writeHead(405).end();
      return;
    }
    let body = "";
    for await (const chunk of req) body += chunk;
    const result = validateRequest(JSON.parse(body));
    assert.ok(result.ok);
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ mode: "preview", request: result.request }));
  });
  server.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve) => server.close(() => resolve())));
  const address = server.address();
  assert.ok(address && typeof address === "object");

  const { stdout } = await execute(process.execPath, ["examples/quickstart.ts", "How do clouds affect transit estimates?"], {
    env: { ...process.env, RABBITHOLE_BASE_URL: `http://127.0.0.1:${address.port}`, RABBITHOLE_API_KEY: "offline-example" },
    timeout: 10000,
  });
  assert.equal(JSON.parse(stdout).mode, "preview");
  assert.deepEqual(paths, ["POST /v1/runs/preview"]);
});
