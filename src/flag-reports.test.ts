// The map that can be wrong (St Eloi): what each side is told of the flags.
import { expect, test } from "vitest";
import { WorldCollision } from "./collision-world";
import { ctfMap } from "./ctf";
import { advanceReports, agoText, knownFlags, reportAge, reportRules, shownFlags, witnessed } from "./flag-reports";
import { flareTargetReason, requestFlare } from "./flares";
import { groundHeight } from "./map";
import { Game } from "./simulation";
import { stEloiMap } from "./st-eloi-map";
import { trenchMap } from "./trench-map";

const match = (map = stEloiMap) => new Game(new WorldCollision(map), true, 14400, 5, undefined, { map, teamSize: 4 });
const far = (g: Game) => g.players.forEach((p) => Object.assign(p, { x: p.team === "blue" ? -76 : 76, z: 50, hp: 100 }));
const at = (g: Game, id: number, x: number, z: number) => Object.assign(g.players[id], { x, z, y: groundHeight(x, z, g.map) });

test("a crater that falls unseen stays on the map as it was, until somebody looks", () => {
  const g = match(),
    a = g.sectors[0];
  far(g);
  g.tick = 1000;
  Object.assign(a, { owner: "red", control: -1 });
  g.events = [];
  advanceReports(g);
  expect(knownFlags(g, "blue")[0].owner).toBe("blue");
  expect(shownFlags(g)[0].owner).toBe("blue");
  expect(witnessed(g, "blue", "A")).toBe(false);
  expect(g.events).toEqual([]);
  // A man on the lip sees who is in it, and word goes round his side alone.
  const mine = g.players.find((p) => p.team === "blue")!;
  at(g, mine.id, a.x - reportRules.near + 1, a.z);
  advanceReports(g);
  expect(knownFlags(g, "blue")[0].owner).toBe("red");
  expect(g.events).toMatchObject([{ type: "report", team: "blue", sector: "A", owner: "red" }]);
  expect(knownFlags(g, "red")[0].owner).toBe("blue");
  expect(witnessed(g, "blue", "A")).toBe(true);
});

test("an old report says how old it is, and the end of the battle shows how it stood", () => {
  const g = match();
  far(g);
  g.tick = reportRules.old - 1;
  expect(reportAge(g, knownFlags(g, "blue")[6])).toBeUndefined();
  g.tick = 130 * 30;
  expect(reportAge(g, knownFlags(g, "blue")[6])).toBe(130);
  expect(agoText(130)).toBe("2 min ago");
  expect(agoText(47)).toBe("40s ago");
  g.sectors[6].owner = "blue";
  g.phase = "ended";
  expect(shownFlags(g)[6].owner).toBe("blue");
  expect(reportAge(g, shownFlags(g)[6])).toBeUndefined();
});

test("a flare shows a crater to a man across the field", () => {
  const g = match(),
    d = g.sectors[3];
  far(g);
  Object.assign(d, { owner: "red", control: -1 });
  const mine = g.players.find((p) => p.team === "blue")!;
  // On the lip of the great crater's west side, too far to see in the dark.
  at(g, mine.id, -21, 2);
  g.tick = reportRules.lookEvery * 40;
  advanceReports(g);
  expect(knownFlags(g, "blue")[3].owner).toBeNull();
  at(g, mine.id, -18.5, 1);
  g.flares.flares.push({ id: 1, team: "blue", actor: 0, x: d.x, z: d.z, heading: 0, burstAt: g.tick - 60, endsAt: g.tick + 300 });
  advanceReports(g);
  expect(knownFlags(g, "blue")[3].owner).toBe("red");
});

test("only the craters keep reports, and only in domination", () => {
  expect(match(trenchMap).reports).toBeUndefined();
  const raid = match(ctfMap(stEloiMap));
  expect(raid.reports).toBeUndefined();
  expect(knownFlags(raid, "red")).toBe(raid.sectors);
});

test("four flares a side for the whole battle", () => {
  const g = match(),
    p = g.localPlayer;
  for (let i = 0; i < 4; i++) {
    g.tick = g.flares.readyAt.blue;
    expect(requestFlare(g, p, { x: 0, z: 0 })).toBe(true);
  }
  g.tick = g.flares.readyAt.blue;
  expect(flareTargetReason(g, p, { x: 0, z: 0 })).toBe("No flares left");
  expect(g.flares.left).toEqual({ blue: 0, red: 4 });
});
