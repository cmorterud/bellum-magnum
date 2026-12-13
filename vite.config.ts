import { resolve } from "node:path";
import { defaultClientConditions, defineConfig } from "vite";
import { buildVersion } from "./tools/build-version";
import { seoPlugin } from "./tools/seo-plugin.mjs";
import { readDespatches } from "./tools/despatches.mjs";
import { physicsHeapPlugin } from "./tools/physics-heap-plugin";

// Three pages: the game, the Armory weapon reference and the map guide.
// SECTOR_PROFILE_BUILD=1 (npm run profile) links PlayCanvas's profiler build,
// which counts draw calls by kind, triangles, shadow/cull/sort time per frame.
const profileBuild = process.env.SECTOR_PROFILE_BUILD === "1";
// The landing page's despatches: the latest release stamps, read once here.
export default defineConfig(async () => ({
  ...(profileBuild ? { resolve: { conditions: ["profiler", ...defaultClientConditions] } } : {}),
  plugins: [seoPlugin(), physicsHeapPlugin()],
  define: { __BUILD_VERSION__: JSON.stringify(buildVersion()), __DESPATCHES__: JSON.stringify(await readDespatches()) },
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        armory: resolve(__dirname, "armory/index.html"),
        mapGuide: resolve(__dirname, "map-guide/index.html"),
      },
    },
  },
}));
