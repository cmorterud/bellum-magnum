// Bundles tools/map-guide-stamps.ts and returns its stamps (see there).
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

export function mapGuideStamps(maps = []) {
  const bundle = join(mkdtempSync(join(tmpdir(), "map-guide-")), "stamps.mjs");
  execFileSync(
    "npx",
    ["esbuild", "tools/map-guide-stamps.ts", "--bundle", "--platform=node", "--format=esm", `--outfile=${bundle}`, "--log-level=warning"],
    { stdio: "inherit" },
  );
  return JSON.parse(execFileSync("node", [bundle, ...maps], { encoding: "utf8", maxBuffer: 1 << 26 }));
}
