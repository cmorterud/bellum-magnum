import { resolve } from "node:path";
import { build, defaultClientConditions, defineConfig, type Plugin, type ResolvedConfig } from "vite";
import { buildVersion } from "./tools/build-version";
import { seoPlugin } from "./tools/seo-plugin.mjs";
import { readDespatches } from "./tools/despatches.mjs";
import { physicsHeapPlugin } from "./tools/physics-heap-plugin";

// Two pages: the game and the Armory weapon reference. The map guide is a
// third, built in its own pass (mapGuideBuild below).
// SECTOR_PROFILE_BUILD=1 (npm run profile) links PlayCanvas's profiler build,
// which counts draw calls by kind, triangles, shadow/cull/sort time per frame.
const profileBuild = process.env.SECTOR_PROFILE_BUILD === "1";
// The landing page's despatches: the latest release stamps, read once here.
// The map guide (map-guide/index.html) reads every battlefield, so built
// beside the game it would split the game's code into different shared
// chunks. It gets its own build into the same folder, after the game's.
function mapGuideBuild(define: Record<string, string>): Plugin {
  let config: ResolvedConfig;
  return {
    name: "map-guide-build",
    apply: "build",
    configResolved(resolved) { config = resolved; },
    async closeBundle() {
      await build({
        configFile: false, root: config.root, base: config.base, publicDir: false, logLevel: "warn", define,
        plugins: [seoPlugin(), physicsHeapPlugin()],
        build: { outDir: config.build.outDir, emptyOutDir: false, rollupOptions: { input: { mapGuide: resolve(__dirname, "map-guide/index.html") } } },
      });
    },
  };
}

export default defineConfig(async () => {
  const define = { __BUILD_VERSION__: JSON.stringify(buildVersion()), __DESPATCHES__: JSON.stringify(await readDespatches()) };
  return {
  ...(profileBuild ? { resolve: { conditions: ["profiler", ...defaultClientConditions] } } : {}),
  plugins: [seoPlugin(), physicsHeapPlugin(), mapGuideBuild(define)],
  define,
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        armory: resolve(__dirname, "armory/index.html"),
      },
    },
  },
};
});
