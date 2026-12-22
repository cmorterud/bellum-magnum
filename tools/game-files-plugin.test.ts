import { expect, it } from "vitest";
import { gameFiles } from "./game-files-plugin";

it("lists the game's chunk, all it imports and their styles, once each", () => {
  const css = (...names: string[]) => ({ importedCss: new Set(names) });
  const bundle = {
    "boot.js": { type: "chunk", fileName: "boot.js", facadeModuleId: "/r/index.html", imports: [] },
    "main.js": {
      type: "chunk",
      fileName: "main.js",
      facadeModuleId: "/r/src/main.ts",
      imports: ["engine.js", "boot.js"],
      viteMetadata: css("main.css"),
    },
    "engine.js": { type: "chunk", fileName: "engine.js", facadeModuleId: null, imports: ["boot.js"] },
    "armory.js": { type: "chunk", fileName: "armory.js", facadeModuleId: "/r/armory.ts", imports: ["boot.js"] },
  };
  expect(gameFiles(bundle).sort()).toEqual(["boot.js", "engine.js", "main.css", "main.js"]);
  expect(gameFiles({})).toEqual([]);
});
