// Import rules for the layers in ARCHITECTURE.md. `npm run check:deps` runs
// them; CI runs it in the build job. Known cycles waiting on a refactor live in
// .dependency-cruiser-known-violations.json (regenerate with
// `npm run check:deps:baseline` only when you remove some, never to add).
/** @type {import('dependency-cruiser').IConfiguration} */
module.exports = {
  forbidden: [
    {
      name: "no-runtime-cycles",
      comment: "A module must not import itself back at runtime. Type-only imports are fine.",
      severity: "error",
      from: { path: "^(src|worker)/" },
      to: { circular: true },
    },
    {
      name: "engine-stands-alone",
      comment: "src/engine is the reusable core: it may not import game code, the renderer or the network layer.",
      severity: "error",
      from: { path: "^src/engine/" },
      to: { path: "^src/", pathNot: "^src/engine/" },
    },
    {
      name: "engine-core-never-renders",
      comment: "src/engine outside src/engine/render runs on the co-op server and in tools: it may not load PlayCanvas. PlayCanvas techniques live in src/engine/render.",
      severity: "error",
      from: { path: "^src/engine/", pathNot: "^src/engine/render/|\\.test\\.ts$" },
      to: { path: "node_modules/playcanvas", reachable: true },
    },
    {
      name: "net-stands-alone",
      comment: "src/net is the reusable netcode (playout, rewind, delta snapshots, input and room limits): it may import src/net and src/engine and nothing else.",
      severity: "error",
      from: { path: "^src/net/", pathNot: "\\.test\\.ts$" },
      to: { path: "^src/", pathNot: "^src/(net|engine)/" },
    },
    {
      name: "examples-use-layers-only",
      comment: "examples/ are other games built on the reusable layers: they may import src/engine, src/ai and src/net, never the game.",
      severity: "error",
      from: { path: "^examples/" },
      to: { path: "^src/", pathNot: "^src/(engine|ai|net)/" },
    },
    {
      name: "ai-stands-alone",
      comment: "src/ai is the reusable bot AI: it reads a game only through src/ai/world.ts, so it may import src/ai and src/engine and nothing else.",
      severity: "error",
      from: { path: "^src/ai/", pathNot: "\\.test\\.ts$" },
      to: { path: "^src/", pathNot: "^src/(ai|engine)/" },
    },
    {
      name: "simulation-never-renders",
      comment: "The simulation runs on the co-op server and in tests: nothing it reaches may load PlayCanvas.",
      severity: "error",
      from: { path: "^src/simulation\\.ts$" },
      to: { path: "node_modules/playcanvas", reachable: true },
    },
    {
      name: "worker-never-renders",
      comment: "The Cloudflare Worker must not pull in PlayCanvas or browser rendering code.",
      severity: "error",
      from: { path: "^worker/" },
      to: { path: "node_modules/playcanvas", reachable: true },
    },
    {
      name: "no-tests-in-runtime",
      comment: "Runtime code must not import test files.",
      severity: "error",
      from: { path: "^(src|worker)/", pathNot: "\\.test\\.ts$" },
      to: { path: "\\.test\\.ts$" },
    },
  ],
  options: {
    doNotFollow: { path: "node_modules" },
    exclude: { path: "(^|/)(dist|playtest-artifacts)/" },
    // Type-only imports vanish at build time, so they never form runtime cycles or load PlayCanvas.
    tsPreCompilationDeps: false,
    tsConfig: { fileName: "tsconfig.json" },
    enhancedResolveOptions: { exportsFields: ["exports"], conditionNames: ["import", "require", "node", "default", "types"], extensions: [".ts", ".mjs", ".js", ".json"] },
    skipAnalysisNotInRules: true,
  },
};
