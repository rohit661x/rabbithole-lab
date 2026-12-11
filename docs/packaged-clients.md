# Verify the packaged SDK and stdio MCP server

Run this from a repository checkout on macOS or Linux. The check uses npm's local cache for package metadata and dependency tarballs. A fresh machine needs that cache populated before an offline install can succeed.

```sh
npm ci --offline --no-audit --no-fund
npm run check:packages
```

Verified with Node 22.23.4, npm 10.9.9, TypeScript 7.0.2, and the official MCP client 1.32.2 on macOS arm64. Both Rabbithole packages are version 0.1.0 and marked private.

The check packs each workspace into a tarball. Its prepack hook builds the JavaScript and TypeScript declarations. A temporary consumer installs the tarballs with install scripts disabled, compiles against the SDK's public types, then exercises both interfaces:

- The installed SDK sends a research preview to a loopback HTTP service.
- The official MCP client starts the installed `rabbithole-mcp` executable over stdio, lists tools, and calls `rabbithole_preview_research`.

Both clients must return the fixture's normalized request and budget. The check expects exactly two HTTP requests to `POST /v1/runs/preview`, one from each interface. Fetch is restricted to that local URL in both processes. The key is synthetic, and npm runs offline throughout. The temporary installation is removed afterward.
