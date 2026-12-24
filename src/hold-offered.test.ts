// Hold the Line stays out of players' reach while it is switched off
// (src/hold-offered.ts). Bringing it back means turning these around.
import { expect, it } from "vitest";
import { battleModes } from "./battle-modes";
import { readClientMessage } from "./coop/protocol";
import { modeChoice } from "./ctf-hud";
import { modeNames } from "./fronts-map";
import { holdMap } from "./hold-line";
import { fields, modeOf } from "./site/catalogue";
import { springOffensiveMap } from "./spring-offensive-map";

it("is in no menu, and a remembered choice of it falls back to the battlefield's own mode", () => {
  for (const field of fields) {
    expect(field.modes.map((m) => m.name)).not.toContain("Hold the Line");
    expect(modeNames(field)).not.toContain("Hold the Line");
    expect(modeOf(field, "hold")).toBe(field.modes[0]);
  }
  expect(modeChoice(springOffensiveMap, "offensive", new URLSearchParams())).not.toContain("Hold the Line");
  expect(battleModes(springOffensiveMap).map((m) => m.id)).not.toContain("hold");
});

it("a co-op room asked for it plays the battlefield's own mode, on the side asked for", () => {
  const join = readClientMessage(
    JSON.stringify({
      type: "join",
      version: 1,
      mapRevision: "x",
      kit: "rifleman",
      setup: { map: "trenches", side: "blue", mode: "hold", versus: true },
    }),
  );
  expect(join).toMatchObject({ setup: { side: "blue", mode: "map", versus: true } });
});

it("is still in the game", () => {
  expect(holdMap(springOffensiveMap).hold).toBeDefined();
});
