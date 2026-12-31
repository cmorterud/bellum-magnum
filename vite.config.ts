import { existsSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { build, defaultClientConditions, defineConfig, type Plugin, type ResolvedConfig } from "vite";
import { buildVersion } from "./tools/build-version";
import { bootRetryPlugin } from "./tools/boot-retry-plugin.mjs";
import { localPolicy } from "./tools/site-headers.mjs";
import { seoPlugin } from "./tools/seo-plugin.mjs";
import { readWhatsNew, whatsNewPlugin } from "./tools/whats-new.mjs";
import { gameFilesPlugin } from "./tools/game-files-plugin";
import { lineCountPlugin } from "./tools/line-count-plugin";
import { bundleBudgetPlugin, vendorChunk } from "./tools/bundle-budget-plugin";

// The website's five pages (home, co-op, missions, PvP and what's new, all booted by src/boot.ts, which also opens the game), the
// Armory weapon reference, the co-op engineering note, the battle pages (battles/) and the privacy page. The map guide and the
// map editor are built in their own pass (mapGuideBuild below).
// SECTOR_PROFILE_BUILD=1 (npm run profile) links PlayCanvas's profiler build,
// which counts draw calls by kind, triangles, shadow/cull/sort time per frame.
const profileBuild = process.env.SECTOR_PROFILE_BUILD === "1";
// The map guide (map-guide/index.html) and the map editor
// (map-editor/index.html) read every battlefield, so built beside the game
// they would split the game's code into different shared chunks. They get
// their own build into the same folder, after the game's.
function mapGuideBuild(define: Record<string, string>): Plugin {
  let config: ResolvedConfig;
  return {
    name: "map-guide-build",
    apply: "build",
    configResolved(resolved) {
      config = resolved;
    },
    async closeBundle() {
      await build({
        configFile: false,
        root: config.root,
        base: config.base,
        publicDir: false,
        logLevel: "warn",
        define,
        plugins: [seoPlugin()],
        build: {
          outDir: config.build.outDir,
          emptyOutDir: false,
          rollupOptions: {
            input: { mapGuide: resolve(__dirname, "map-guide/index.html"), mapEditor: resolve(__dirname, "map-editor/index.html") },
          },
        },
      });
    },
  };
}

// npm run editor: the map editor's Save writes the layout file straight into
// this checkout (src/layouts/<id>.json). Dev server only.
function mapLayoutSave(): Plugin {
  return {
    name: "map-layout-save",
    apply: "serve",
    configureServer(server) {
      server.middlewares.use("/__map-layout", (req, res) => {
        if (req.method !== "POST") {
          res.statusCode = 405;
          res.end();
          return;
        }
        let body = "";
        req.on("data", (chunk) => {
          body += chunk;
          if (body.length > 1 << 20) req.destroy();
        });
        req.on("end", () => {
          try {
            const { map, text } = JSON.parse(body) as { map: string; text: string };
            const file = resolve(__dirname, "src/layouts", `${map}.json`);
            if (!/^[a-z][a-z-]*$/.test(map) || !existsSync(file)) throw Error(`No layout file for ${map}`);
            if ((JSON.parse(text) as { map?: string }).map !== map) throw Error("The file is for another map");
            writeFileSync(file, text);
            res.end("saved");
          } catch (e) {
            res.statusCode = 400;
            res.end(String(e));
          }
        });
      });
    },
  };
}

export default defineConfig(() => {
  const whatsNew = readWhatsNew();
  const define = { __BUILD_VERSION__: JSON.stringify(buildVersion()), __WHATS_NEW__: JSON.stringify(whatsNew) };
  return {
    ...(profileBuild ? { resolve: { conditions: ["profiler", ...defaultClientConditions] } } : {}),
    plugins: [
      seoPlugin(),
      whatsNewPlugin(whatsNew),
      bootRetryPlugin(),
      gameFilesPlugin(),
      lineCountPlugin(),
      mapGuideBuild(define),
      mapLayoutSave(),
      bundleBudgetPlugin({
        entry: resolve(__dirname, "index.html"),
        reportFile: resolve(__dirname, "playtest-artifacts/bundle-size.json"),
        enforce: process.env.BUNDLE_BUDGET !== "off" && !profileBuild,
      }),
    ],
    define,
    // `vite preview` shows a build under the live site's security policy.
    preview: { headers: localPolicy() },
    // The solo simulation's worker (src/sim-worker/) loads battlefields on demand, in chunks.
    worker: { format: "es" as const },
    build: {
      rollupOptions: {
        input: {
          main: resolve(__dirname, "index.html"),
          coop: resolve(__dirname, "co-op/index.html"),
          missions: resolve(__dirname, "missions/index.html"),
          pvp: resolve(__dirname, "pvp/index.html"),
          whatsNew: resolve(__dirname, "whats-new/index.html"),
          armory: resolve(__dirname, "armory/index.html"),
          engineeringCoop: resolve(__dirname, "engineering/co-op/index.html"),
          battleVerdun: resolve(__dirname, "battles/verdun/index.html"),
          battleYpres: resolve(__dirname, "battles/ypres/index.html"),
          battleGallipoli: resolve(__dirname, "battles/gallipoli/index.html"),
          battleSpringOffensive: resolve(__dirname, "battles/spring-offensive/index.html"),
          privacy: resolve(__dirname, "privacy/index.html"),
        },
        // PlayCanvas and the physics engine in chunks of their own, named by
        // their content: a deploy that changes only the game's code leaves
        // them cached in returning players' browsers (tools/bundle-budget-plugin.ts).
        output: { manualChunks: vendorChunk },
      },
    },
  };
});
