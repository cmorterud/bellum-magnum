import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";

// The renderer draws a RenderScene (src/render/scene.ts), never the Game
// class: so a replay, a co-op copy or another game's world can be drawn too.
it("keeps the renderer and its views off the Game class", () => {
  const files = [
    "src/rendering.ts",
    ...readdirSync("src/render")
      .filter((f) => f.endsWith(".ts") && !f.endsWith(".test.ts") && f !== "scene.ts")
      .map((f) => `src/render/${f}`),
    "src/battery-render.ts",
    "src/ctf-render.ts",
    "src/sidecar-render.ts",
    "src/tank-render.ts",
    "src/gas-view.ts",
  ];
  const offenders = files.filter((f) => /from "(\.\.?\/)+simulation"/.test(readFileSync(f, "utf8")));
  expect(offenders).toEqual([]);
});
