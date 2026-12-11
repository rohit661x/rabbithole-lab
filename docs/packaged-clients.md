# Verify the packaged SDK and stdio MCP server

Run this from a repository checkout on macOS or Linux. The first command downloads the project's locked dependencies. The package check then runs offline using the cached tarballs.

```sh
npm ci --no-audit --no-fund
npm run check:packages
```

The initial release verified the happy path on macOS arm64 with Node 22.23.4 and npm 10.9.9. The check uses the TypeScript compiler and official MCP client from the project lockfile. Both Rabbithole packages are version 0.1.0 and marked private.

The Linux CI job starts with a fresh npm cache. The check packs each workspace into a tarball, including the JavaScript and TypeScript declarations built by its prepack hook. A temporary consumer uses npm to select the transitive dependencies it needs from the repository lockfile. The check compares every registry package's version and integrity digest with that lockfile and checks its resolved URL before running an offline `npm ci` with install scripts disabled. The consumer compiles against the SDK's public types, then exercises both interfaces:

- The installed SDK sends a research preview to a loopback HTTP service.
- The official MCP client starts the installed `rabbithole-mcp` executable over stdio, lists tools, and calls `rabbithole_preview_research`.

Each client must surface the fixture’s unsupported-budget error (HTTP 422) and recover from one transient HTTP 503 on a valid preview. Both must return the same normalized request and budget. The fixture expects exactly six requests to `POST /v1/runs/preview`, three from each interface. Both processes restrict fetch to that loopback URL and refuse redirects. The key is synthetic. The check removes the temporary installation when it exits.
