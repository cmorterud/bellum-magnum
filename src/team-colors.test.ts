// Cody's rule (2026-12-06): blue is always the player's own side and red the
// enemy, whichever army they pick. Uniforms stay historical.
import { expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { trenchMap } from "./trench-map";
import { gallipoliMap } from "./gallipoli-map";
import { enemyAhead, hue, ownThenEnemy, shownState, shownTeam } from "./team-colors";
import { scoreboardTable } from "./scoreboard";
import { offensiveStrip } from "./offensive-hud";
import { casualtyReturn } from "./soldier-record";
import { factionFor, factions } from "./loadouts";
import type { MapDefinition } from "./map";

const game = (map: MapDefinition, humanTeam: "blue" | "red") =>
  new Game(new WorldCollision(map), true, 1800, 12345, undefined, {
    map,
    humanPlayerIds: [0],
    ambientArtillery: false,
    zeroHour: false,
    humanTeam,
    teamSize: 4,
  });

it("shows the viewer's own side blue and the other red", () => {
  expect(shownTeam("blue", "blue")).toBe("blue");
  expect(shownTeam("red", "blue")).toBe("red");
  expect(shownTeam("red", "red")).toBe("blue");
  expect(shownTeam("blue", "red")).toBe("red");
  expect(shownState("neutral", "red")).toBe("neutral");
  expect(shownState("contested", "red")).toBe("contested");
  expect(shownState("blue", "red")).toBe("red");
  // A capture bar fills red when the enemy is ahead on the flag.
  expect(enemyAhead(-0.5, "blue")).toBe(true);
  expect(enemyAhead(-0.5, "red")).toBe(false);
  expect(enemyAhead(0.5, "red")).toBe(true);
});

it("colours a German player's side blue and the British red", () => {
  const g = game(trenchMap, "red");
  expect(factionFor(trenchMap, g.localPlayer.team)).toBe("german");
  expect(hue(g, g.localPlayer.team)).toBe("blue");
  expect(ownThenEnemy(g)).toEqual(["red", "blue"]);
  // The scoreboard lists your own side first, in blue.
  const table = scoreboardTable(g);
  const captions = [...table.matchAll(/<caption class="(\w+)">([^·<]+)/g)].map((m) => [m[1], m[2].trim()]);
  expect(captions).toEqual([
    ["blue", factions.german.name],
    ["red", factions.british.name],
  ]);
  expect(table).toMatch(/<tr class="row blue local-soldier">/);
  // The casualty return's first row (your side) is blue too.
  expect(casualtyReturn(g, []).match(/<tr class="(\w+)">/)![1]).toBe("blue");
});

it("keeps blue on the player's side in attack and defend from either side", () => {
  for (const side of ["blue", "red"] as const) {
    const g = game(gallipoliMap, side);
    expect(g.offensive).toBeTruthy();
    const own = g.localPlayer.team;
    for (const s of g.sectors) s.owner = own;
    expect(offensiveStrip(g)).not.toMatch(/flag-sector red/);
    for (const s of g.sectors) s.owner = own === "blue" ? "red" : "blue";
    expect(offensiveStrip(g)).not.toMatch(/flag-sector blue/);
  }
});
