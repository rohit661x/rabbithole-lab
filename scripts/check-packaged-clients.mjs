import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const temp = mkdtempSync(join(tmpdir(), "rabbithole-packages-"));
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const projectLock = JSON.parse(readFileSync(join(root, "package-lock.json")));
const clientVersion = projectLock.packages["node_modules/@modelcontextprotocol/sdk"].version;

try {
  const dependencies = { "@modelcontextprotocol/sdk": clientVersion };
  for (const workspace of ["@rabbithole/sdk", "@rabbithole/mcp"]) {
    const output = execFileSync(npm, ["pack", "--workspace", workspace, "--pack-destination", temp, "--json", "--offline", "--foreground-scripts=false"], { cwd: root, encoding: "utf8" });
    const [{ filename, files }] = JSON.parse(output);
    if (!files.some((file) => file.path === "dist/index.js")) throw new Error(`${workspace} tarball is missing dist/index.js`);
    dependencies[workspace] = `file:${filename}`;
  }
  const manifest = { name: "packaged-client-check", private: true, type: "module", dependencies };
  writeFileSync(join(temp, "package.json"), JSON.stringify(manifest));

  // Seed npm with the project's exact external resolutions. npm prunes the
  // unrelated entries and resolves the two tarballs from disk, all offline.
  const externalPackages = Object.fromEntries(Object.entries(projectLock.packages)
    .filter(([path, entry]) => path.startsWith("node_modules/") && !entry.link));
  writeFileSync(join(temp, "package-lock.json"), JSON.stringify({
    name: manifest.name, lockfileVersion: projectLock.lockfileVersion,
    packages: { "": { name: manifest.name, dependencies }, ...externalPackages },
  }));
  const installFlags = ["--offline", "--no-audit", "--no-fund", "--ignore-scripts"];
  execFileSync(npm, ["install", "--package-lock-only", ...installFlags], { cwd: temp, stdio: "inherit" });
  const consumerLock = JSON.parse(readFileSync(join(temp, "package-lock.json")));
  for (const [path, entry] of Object.entries(consumerLock.packages)) {
    if (!path || path === "node_modules/@rabbithole/sdk" || path === "node_modules/@rabbithole/mcp") continue;
    const pinned = externalPackages[path];
    if (!pinned?.integrity || entry.link || entry.resolved !== pinned.resolved ||
        entry.integrity !== pinned.integrity || entry.version !== pinned.version) {
      throw new Error(`Consumer dependency ${path} differs from the repository lockfile`);
    }
  }
  execFileSync(npm, ["ci", ...installFlags], { cwd: temp, stdio: "inherit" });
  writeFileSync(join(temp, "consumer.ts"), [
    'import { Rabbithole, type ResearchPreview } from "@rabbithole/sdk";',
    'export const preview = (sdk: Rabbithole, question: string): Promise<ResearchPreview> => sdk.runs.preview({ question });',
  ].join("\n"));
  const tsDir = join(root, "node_modules", "typescript");
  const tsBin = JSON.parse(readFileSync(join(tsDir, "package.json"))).bin.tsc;
  execFileSync(process.execPath, [join(tsDir, tsBin), "--module", "nodenext", "--target", "es2022", "--strict", "--noEmit", "consumer.ts"], { cwd: temp, stdio: "inherit" });

  // Node resolves every import in this consumer from its clean installation.
  copyFileSync(new URL("./packaged-client-consumer.mjs", import.meta.url), join(temp, "consumer.mjs"));
  execFileSync(process.execPath, ["consumer.mjs"], { cwd: temp, stdio: "inherit" });
  console.log(`Packed SDK and stdio MCP passed with @modelcontextprotocol/sdk ${clientVersion}.`);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
