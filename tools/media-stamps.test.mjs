import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { expectedFiles } from "./media-check.mjs";
import { clipPieces, currentStamps, lookFiles, staleHeat, staleMedia } from "./media-stamps.mjs";
import { previewShots } from "./map-preview-shots.mjs";

const now = {
  pictures: { verdun: { own: "a", look: "l" }, village: { own: "b", look: "l" } },
  clips: { gas: { own: "c", look: "l" }, charge: { own: "d", look: "l" } },
  readme: { gas: { own: "c", look: "l" } },
};

test("nothing is out of date when the stamps match", () => {
  assert.deepEqual(staleMedia(now, now, { look: true, readme: true }), { pictures: [], clips: [] });
});

test("by day only a map that changed itself is retaken", () => {
  const before = { ...now, pictures: { verdun: { own: "old", look: "l" }, village: { own: "b", look: "old" } }, clips: {} };
  assert.deepEqual(staleMedia(before, now), { pictures: ["verdun"], clips: [] });
});

test("at night a changed look retakes everything filmed with the old one", () => {
  const before = { ...now, pictures: { verdun: now.pictures.verdun, village: { own: "b", look: "old" } }, clips: { gas: now.clips.gas } };
  assert.deepEqual(staleMedia(before, now, { look: true }), { pictures: ["village"], clips: ["charge"] });
});

test("the README's GIFs wait for the run that asks for them", () => {
  const before = { ...now, readme: { gas: { own: "old", look: "l" } } };
  assert.deepEqual(staleMedia(before, now, { look: true }).clips, []);
  assert.deepEqual(staleMedia(before, now, { look: true, readme: true }).clips, ["gas"]);
});

test("a heatmap is replayed when any of its modes was played on another layout", () => {
  const heat = { verdun: { modes: { default: { layout: "1" }, ctf: { layout: "2" } } } };
  assert.deepEqual(
    staleHeat({ verdun: { default: "1", ctf: "2" } }, (id) => heat[id]),
    [],
  );
  assert.deepEqual(
    staleHeat({ verdun: { default: "1", ctf: "3" }, "st-eloi": { default: "1" }, training: { default: "1" } }, (id) => heat[id]),
    ["verdun", "st-eloi"],
  );
});

test("the look is what the renderer loads and the rules don't, without sound or the HUD", () => {
  const imports = (...paths) => ({ imports: paths.map((path) => ({ path })) });
  const inputs = {
    "src/rendering.ts": imports("src/sky.ts", "src/tanks.ts", "src/wall-look.ts", "src/render/ride-sound.ts", "src/flight/hud.ts"),
    "src/simulation.ts": imports("src/tanks.ts", "src/wall-look.ts", "src/ai/aim.ts"),
    ...Object.fromEntries(
      ["src/sky.ts", "src/tanks.ts", "src/wall-look.ts", "src/render/ride-sound.ts", "src/flight/hud.ts", "src/ai/aim.ts"].map((f) => [
        f,
        imports(),
      ]),
    ),
  };
  assert.deepEqual(lookFiles(inputs), ["src/rendering.ts", "src/sky.ts", "src/wall-look.ts"]);
});

test("every picture and clip gets a stamp from the real source, and Ypres by night its own", async () => {
  const stamps = await currentStamps();
  for (const stamp of [...Object.values(stamps.pictures), ...Object.values(stamps.clips)])
    assert.match(stamp.own + stamp.look, /^[0-9a-f]{24}$/);
  assert.notEqual(stamps.pictures.trenches.own, stamps.pictures["night-raid"].own);
  assert.deepEqual(stamps.layouts.beersheba, {});
  assert.ok(stamps.layouts.verdun.default);
});

test("every picture of the game in the README is one that keeps itself current", () => {
  const readme = readFileSync(new URL("../README.md", import.meta.url), "utf8"),
    shown = [...readme.matchAll(/src="((?:docs\/media|public)\/[^"]+)"/g)].map((match) => match[1]),
    kept = [...Object.keys(previewShots), ...clipPieces.map((piece) => piece.name)].flatMap((name) =>
      expectedFiles(name, { readme: true }).map(({ file }) => file),
    );
  assert.ok(shown.length > 6);
  assert.deepEqual(
    shown.filter((file) => !kept.includes(file)),
    [],
  );
});
