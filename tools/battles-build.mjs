// What a battle server's image holds (worker/battles/Dockerfile): the game's own
// rooms in one file, and Cloudflare's runtime to run them on.
import { chmodSync, copyFileSync, mkdirSync, rmSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = fileURLToPath(new URL("..", import.meta.url)),
  out = join(root, "worker/battles/build");
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
await build({
  entryPoints: [join(root, "worker/battles/inside.ts")],
  outfile: join(out, "inside.js"),
  bundle: true,
  format: "esm",
  target: "es2024",
  external: ["cloudflare:workers"],
  // Names in the errors it reports, as wrangler keeps them.
  keepNames: true,
  logLevel: "warning",
});
// Containers are Linux on x64, whatever this machine is.
copyFileSync(join(root, "node_modules/@cloudflare/workerd-linux-64/bin/workerd"), join(out, "workerd"));
chmodSync(join(out, "workerd"), 0o755);
console.log("worker/battles/build is ready.");
