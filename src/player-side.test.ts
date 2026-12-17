import { expect, it } from "vitest";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { trenchMap } from "./trench-map";
import { gallipoliMap } from "./gallipoli-map";
import { factionFor } from "./loadouts";
import type { MapDefinition } from "./map";

const game = (map: MapDefinition, humanTeam?: "blue" | "red") =>
  new Game(new WorldCollision(map), true, 1800, 12345, undefined, {
    map,
    humanPlayerIds: [0],
    ambientArtillery: false,
    zeroHour: false,
    humanTeam,
  });

it("puts the player and their squad on the side picked in the briefing", () => {
  const blue = game(trenchMap),
    red = game(trenchMap, "red");
  expect(blue.localPlayer.team).toBe("blue");
  expect(red.localPlayer.team).toBe("red");
  // Same numbers a side either way, and the player deploys at their own side's spawn.
  for (const g of [blue, red]) {
    expect(g.players.filter((p) => p.team === "blue").length).toBe(g.teamSize);
    expect(g.players.filter((p) => p.team === "red").length).toBe(g.teamSize);
  }
  expect(Math.abs(red.localPlayer.x - trenchMap.spawn.red.x)).toBeLessThan(Math.abs(red.localPlayer.x - trenchMap.spawn.blue.x));
  expect(factionFor(trenchMap, red.localPlayer.team)).toBe("german");
});

it("keeps the map's roles: picking the Ottoman side at Gallipoli defends", () => {
  const g = game(gallipoliMap, "red");
  expect(factionFor(gallipoliMap, g.localPlayer.team)).toBe("ottoman");
  expect(g.offensive?.attacker).not.toBe(g.localPlayer.team);
  // A few seconds of the round run with the player on the red side.
  for (let i = 0; i < 90; i++) g.step(botCommand(g, g.localPlayer));
  expect(g.tick).toBe(90);
});
