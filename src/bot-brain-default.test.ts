import { expect, test } from "vitest";
import { battlefields, battleModes } from "./battlefields";
import { Game, TestCollision, botSettingsFor } from "./simulation";

// The rollout switch: a map's `botBrain` is the brain both its sides start on.
// Flagging a map changes how the live game plays there, so this list is
// changed on purpose, with the map's scorecard in hand (docs/BOT_BRAIN.md).
const onHive: Record<string, string[]> = {
  "fort-vaux": ["default"],
  zeppelin: ["default"],
  verdun: ["default", "domination", "ctf"],
  village: ["default", "domination", "ctf"],
  gallipoli: ["default", "domination"],
  "spring-offensive": ["default", "domination", "ctf"],
  trenches: ["default", "domination", "ctf"],
  "night-raid": ["default", "ctf"],
  headland: ["default"],
  sawmill: ["default"],
  railhead: ["default", "ctf"],
};

test("every battlefield plays the brain the rollout list says", () => {
  for (const field of battlefields)
    for (const mode of battleModes(field))
      expect([mode.map.id, mode.id, botSettingsFor(mode.map).brain]).toEqual([mode.map.id, mode.id, onHive[field.id]?.includes(mode.id) ? "hive" : "legacy"]);
});

test("a flagged map starts both sides on the hive brain at every level, and a match can still say otherwise", () => {
  const verdun = battlefields.find((m) => m.id === "verdun")!;
  const map = { ...verdun, botBrain: "hive" as const };
  for (const level of ["recruit", "regular", "veteran"] as const) expect(botSettingsFor(map, level).brain).toBe("hive");
  // A flag covers the mode it is set for. An attack map without an even
  // layout of its own names its domination separately (modeBrain); capture
  // the flag never inherits.
  const spring = battlefields.find((m) => m.id === "spring-offensive")!;
  const brains = (m: typeof spring) => Object.fromEntries(battleModes(m).map((mode) => [mode.id, botSettingsFor(mode.map).brain]));
  expect(brains({ ...spring, botBrain: "hive", modeBrain: undefined })).toEqual({ default: "hive", domination: "legacy", ctf: "legacy" });
  expect(brains({ ...spring, botBrain: "legacy", modeBrain: { domination: "hive" } })).toEqual({ default: "legacy", domination: "hive", ctf: "legacy" });
  expect(brains({ ...spring, botBrain: "legacy", modeBrain: { ctf: "hive" } })).toEqual({ default: "legacy", domination: "legacy", ctf: "hive" });
  const options = { map, teamSize: 8, humanPlayerIds: [], ambientArtillery: false };
  const g = new Game(new TestCollision(map), true, 9000, 7, undefined, options);
  expect([g.settingsOf("blue").brain, g.settingsOf("red").brain]).toEqual(["hive", "hive"]);
  const mixed = new Game(new TestCollision(map), true, 9000, 7, undefined, { ...options, sideBrain: { red: "legacy" } });
  expect([mixed.settingsOf("blue").brain, mixed.settingsOf("red").brain]).toEqual(["hive", "legacy"]);
  const off = new Game(new TestCollision(map), true, 9000, 7, { brain: "legacy" }, options);
  expect(off.settingsOf("blue").brain).toBe("legacy");
});
