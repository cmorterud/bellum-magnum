import { describe, expect, it, vi } from "vitest";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { holdSide } from "./hold-line";
import { holdSides } from "./hold-sides";
import { prepareNavigation } from "./navigation";
import { mapCard } from "./maps/cards";
import { Game } from "./simulation";

// Played here though players can't pick it now (src/hold-offered.ts).
vi.mock("./hold-offered", async (real) => ({ ...(await real<typeof import("./hold-offered")>()), holdOffered: true }));

// Hold the Line's share of the bot progress tests (src/bot-progress-suite.ts):
// on every battlefield that offers it, waves cross the ground, are fought and
// end, instead of leaving men standing somewhere the round waits for.
const rules = { waves: 3, seconds: 900, slowest: 300 };

describe("Hold the Line's waves come on and end", () => {
  // Not on a map made for phones, whose card does not have it.
  const cases = battlefields
    .filter((field) => !mapCard(field.id)?.phone)
    .flatMap((field) => battleModes(field).filter((m) => m.id === "hold"));
  it("is offered where it is written out", () => {
    expect(Object.fromEntries(cases.map(({ map }) => [map.id, holdSide(map)]))).toEqual(holdSides);
  });
  for (const { map } of cases)
    it(map.id, { timeout: 300_000 }, () => {
      const g = new Game(new WorldCollision(map), true, 3600 * 30, 12345, { difficulty: "regular" }, { map, humanPlayerIds: [] });
      prepareNavigation(g.map);
      const took: number[] = [];
      let began = 0;
      while (g.phase === "playing" && took.length < rules.waves && g.tick < rules.seconds * 30) {
        g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
        for (const e of g.events) {
          if (e.type !== "hold") continue;
          if (e.phase === "wave") began = g.tick;
          if (e.phase === "beaten") took.push((g.tick - began) / 30);
        }
      }
      // Beaten, or beaten back to the last line and through it: either way it went on.
      expect(took.length === rules.waves || g.phase === "ended", `${took.length} waves in ${g.tick / 30} s`).toBe(true);
      expect(Math.max(0, ...took)).toBeLessThan(rules.slowest);
    });
});
