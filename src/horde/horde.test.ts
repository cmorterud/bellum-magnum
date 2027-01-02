import { describe, expect, it } from "vitest";
import { idle } from "../command";
import { lastTrenchMap } from "../last-trench-map";
import { trenchMap } from "../ypres-map";
import { WorldCollision } from "../collision-world";
import { Game } from "../simulation";
import { bodyKind, bodyPart, hordeBody } from "./body";
import { Crowd, dead } from "./crowd";
import { friendCommand } from "./men";
import { hordeRules, hordeTicks, saidTime } from "./plan";
import { hordeForEverybody, hordeListed, keepTrial } from "./offered";
import { hordeNearness, throat } from "./sound";
import { packCrowd, unpackCrowd } from "./wire";

const begin = (seed = 3) =>
  new Game(new WorldCollision(lastTrenchMap), true, 14400, seed, undefined, {
    map: lastTrenchMap,
    humanPlayerIds: [0],
    ambientArtillery: false,
  });
const act = (g: Game) => g.stepPlayers(new Map([[0, g.localPlayer.hp > 0 ? friendCommand(g, g.localPlayer) : idle()]]));

describe("Last Trench", () => {
  it("is on trial", () => {
    expect(hordeListed("", false)).toBe(false);
    expect(hordeListed("?horde", false)).toBe(true);
    expect(hordeListed("", true)).toBe(true);
  });

  it("leaves Ypres by day as it was", () => {
    expect(trenchMap.horde).toBeUndefined();
    expect(trenchMap.terrain!.trenchLines!.every((l) => l.sections.every((s) => !s.posts && !s.step))).toBe(true);
  });

  it("sends the crowd to a page and back", () => {
    const c = Crowd.on(lastTrenchMap, 1);
    for (let i = 0; i < 200; i++) c.rise(50, -30 + i * 0.3, 1);
    const seen = unpackCrowd(packCrowd(c, 1234.5));
    expect(seen.tick).toBe(1234.5);
    expect(seen.all).toHaveLength(c.up);
    for (const s of seen.all) {
      expect(s.x).toBeCloseTo(c.x[s.row], 1);
      expect(s.y).toBeCloseTo(c.y[s.row], 1);
      expect(s.z).toBeCloseTo(c.z[s.row], 1);
      expect(s.state).toBe(c.state[s.row]);
    }
  });

  it("brings them over no man's land, never from behind, and ends when the player is dead", () => {
    const g = begin(),
      line = g.map.horde!.lines[0];
    let nearest = Infinity,
      most = 0;
    const known = new Set<string>();
    while (g.phase === "playing" && g.tick < 75 * 30) {
      act(g);
      const c = g.crowd!;
      most = Math.max(most, c.up);
      for (let i = 0; i < c.top; i++) {
        const key = `${i}:${c.who[i]}`;
        if (c.state[i] === dead.none || known.has(key)) continue;
        known.add(key);
        nearest = Math.min(nearest, c.x[i] - line.x);
      }
    }
    expect(most).toBeGreaterThan(25);
    expect(most).toBeLessThanOrEqual(hordeRules.crowd + 1);
    expect(nearest).toBeGreaterThan(hordeRules.ahead[0] - 3);
    expect(g.horde!.felled).toBeGreaterThan(10);
    // Nobody stands by him now.
    for (const p of g.players) Object.assign(p, { hp: 0, downed: null });
    for (let i = 0; i < 5 && g.phase !== "ended"; i++) act(g);
    expect(g.horde!.ended).toBeDefined();
    expect(hordeTicks(g.horde!, g.tick + 9000)).toBe(hordeTicks(g.horde!, g.tick));
  }, 120_000);

  it("plays the same for the same seed", () => {
    const run = () => {
      const g = begin(8);
      for (let i = 0; i < 1500; i++) act(g);
      return g.horde!.crowd;
    };
    expect(run()).toBe(run());
  }, 120_000);

  it("says a time in words", () => {
    expect(saidTime(30 * 59)).toBe("59 s");
    expect(saidTime(30 * 432)).toBe("7 min 12 s");
  });
});

describe("the body of one of them", () => {
  it.each(["near", "far"] as const)("is sound (%s)", (detail) => {
    const m = hordeBody(detail),
      corners = m.positions.length / 3;
    expect(m.normals).toHaveLength(m.positions.length);
    expect(m.bones).toHaveLength(corners * 4);
    expect(Math.max(...m.indices)).toBeLessThan(corners);
    expect([...m.positions, ...m.normals].every(Number.isFinite)).toBe(true);
    const parts = new Set<number>();
    let eyes = 0;
    for (let i = 0; i < corners; i++) {
      parts.add(m.bones[i * 4]);
      if (m.bones[i * 4 + 1] === bodyKind.eye) eyes++;
    }
    expect(parts.size).toBe(Object.keys(bodyPart).length);
    expect(eyes).toBe(detail === "near" ? 18 : 10);
    // Hundreds of them are drawn at once.
    expect(m.indices.length / 3).toBeLessThan(detail === "near" ? 1700 : 560);
  });
});

describe("the sound of them", () => {
  const c = { top: 3, state: [1, 1, 0], x: [5, 60, 0], y: [0, 0, 0], z: [0, 0, 0] };
  it("is louder the nearer they are, and comes from one who is there", () => {
    expect(hordeNearness(c, { x: 0, z: 0 })).toBeGreaterThan(hordeNearness(c, { x: -40, z: 0 }));
    expect(hordeNearness({ ...c, state: [0, 0, 0] }, { x: 0, z: 0 })).toBe(0);
    let n = 0;
    const call = throat(c, { x: 0, z: 0 }, () => (n = (n + 0.37) % 1));
    expect([5, 60]).toContain(call!.at!.x);
    expect(call!.deep).toBeLessThan(0.75);
  });
});

it("a squad's links keep the trial, and nobody else's get it", () => {
  const link = (search: string) => keepTrial(new URLSearchParams("coop=sq-1&map=last-trench"), search).has("horde");
  expect(link("?map=verdun&horde")).toBe(!hordeForEverybody);
  expect(link("?map=verdun")).toBe(false);
});
