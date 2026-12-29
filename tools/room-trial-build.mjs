// What the trial's image holds (worker/trial/Dockerfile): the game's own Worker,
// bundled as a deploy bundles it, and Cloudflare's runtime to run it on.
import { execFileSync } from "node:child_process";
import { chmodSync, copyFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url)),
  out = join(root, "worker/trial/build"),
  bundled = mkdtempSync(join(tmpdir(), "room-trial-"));
execFileSync("npx", ["wrangler", "deploy", "--dry-run", "--outdir", bundled, "--config", "worker/wrangler.jsonc"], {
  cwd: root,
  stdio: ["ignore", "ignore", "inherit"],
});
mkdirSync(out, { recursive: true });
copyFileSync(join(bundled, "coop.js"), join(out, "coop.js"));
// Containers are Linux on x64, whatever this machine is.
copyFileSync(join(root, "node_modules/@cloudflare/workerd-linux-64/bin/workerd"), join(out, "workerd"));
chmodSync(join(out, "workerd"), 0o755);
rmSync(bundled, { recursive: true });
console.log("worker/trial/build is ready.");
