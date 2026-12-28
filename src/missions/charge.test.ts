import { describe, expect, it } from "vitest";
import { beershebaMap } from "../beersheba-map";
import { isPlayerPlace, lineAt, riderAt, riderCount, secondsTo, shellsBetween } from "../cavalry/course";
import { beersheba, trenchAt } from "../cavalry/setting";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { coopSetup } from "../coop/protocol";
import { walkStep } from "../coop/prediction";
import { CoopRoom } from "../coop/room";
import type { Difficulty } from "../sim-types";
import { Game } from "../simulation";
import "./all";
import { rideSeconds } from "./charge";
import { missionMap } from "./scripts";

const field = missionMap(beershebaMap),
  west = -Math.PI / 2;
const charge = (humans: number[] = [0], stepTicks: 0.5 | 1 = 1, difficulty: Difficulty = "recruit") =>
  new Game(
    new WorldCollision(field),
    true,
    60 * 60 * 30,
    3,
    { difficulty },
    { map: field, humanPlayerIds: humans, teamSize: 32, stepTicks },
  );

/** Someone who rides with the line, and jumps the trench. */
function keepUp(g: Game, id: number): Command {
  const p = g.players[id];
  return { ...idle(), yaw: west, fire: (p.horse?.speed ?? 0) > 9, mantle: p.x < 65.5 && p.x > 58 };
}

describe("the course", () => {
  it("keeps the players' places in the second line, and rides everyone over the first trench together", () => {
    const seats = Array.from({ length: riderCount(beersheba) }, (_, i) => i).filter((i) => isPlayerPlace(beersheba, i));
    expect(seats).toHaveLength(4);
    const seconds = secondsTo(beersheba, 60),
      first = Array.from({ length: beersheba.lines.men }, (_, i) => riderAt(beersheba, i, seconds)!).filter(Boolean);
    expect(first.length).toBeGreaterThan(20);
    const at = first.map((r) => r.x);
    expect(Math.max(...at) - Math.min(...at)).toBeLessThan(16);
  });
  it("keeps the riders who come through about the trenches, sabre in hand, as long as it lasts", () => {
    const through = secondsTo(beersheba, 0) + 10;
    for (let i = 0; i < riderCount(beersheba); i += 5) {
      let was = riderAt(beersheba, i, through);
      for (let t = through; t < through + 500; t += 0.1) {
        const q = riderAt(beersheba, i, t);
        // Clear of the guns and the field walls behind them, which he would ride through.
        expect(q.x).toBeGreaterThan(0);
        expect(q.x).toBeLessThan(110);
        expect(Math.abs(q.z)).toBeLessThan(115);
        expect(Math.hypot(q.x - was.x, q.z - was.z)).toBeLessThan(1.4);
        expect(q.through).toBe(true);
        was = q;
      }
    }
  });
  it("draws the same shells from the same seed, and none of ours once the riders are close", () => {
    const all = shellsBetween(beersheba, 0, 200, 5);
    expect(all).toEqual(shellsBetween(beersheba, 0, 200, 5));
    expect(all.length).toBeGreaterThan(40);
    const close = secondsTo(beersheba, trenchAt(beersheba.trenches[0], 0)!);
    expect(shellsBetween(beersheba, close, close + 20, 5).filter((f) => f.ours && f.x > 40)).toHaveLength(0);
  });
});

describe("The Last Charge", () => {
  it("holds the horses until the whistle, and carries a rider over the trench", { timeout: 60_000 }, () => {
    const g = charge();
    g.step(idle());
    const p = g.players[0];
    expect(p.horse?.tied).toBe(true);
    while (g.tick < 30 * 150 && g.mission!.stage !== "split" && !g.mission!.result) {
      g.step(keepUp(g, 0));
      if (g.tick < 30 * 19) expect(p.x).toBeGreaterThan(955);
    }
    expect(g.mission!.stage).toBe("split");
    expect(g.mission!.goals.length).toBeGreaterThan(1);
  });
  it("keeps a player in the line, whatever he does with the reins, and lets go of them past the trench", { timeout: 60_000 }, () => {
    for (const c of [{ x: 0, z: 1 }, { x: 1, z: 0 }, { x: -1, z: 0, sprint: true }, { yaw: 0.4 }, { interact: true }]) {
      const g = charge(),
        p = g.players[0];
      while (g.tick < 30 * 75) g.step({ ...idle(), yaw: west, ...c });
      expect(p.horse).toBeDefined();
      expect(Math.abs(p.x - lineAt(beersheba, rideSeconds(g.mission!.ride!, g.tick)))).toBeLessThan(12);
      expect(Math.abs(p.z - p.horse!.rail!.z)).toBeLessThan(9);
    }
    const g = charge();
    while ((g.tick < 30 * 150 && g.mission!.stage === "ride") || g.tick < 30) g.step(keepUp(g, 0));
    g.step(idle());
    expect(g.players[0].horse?.rail).toBeUndefined();
  });
  it("rides evenly at sixty steps a second, and no faster than at thirty", { timeout: 60_000 }, () => {
    const ride = (stepTicks: 0.5 | 1) => {
      const g = charge([0], stepTicks),
        p = g.players[0],
        strides: number[] = [];
      while (g.tick < 30 * 50) {
        const from = p.x;
        g.step({ ...idle(), yaw: west });
        if (g.tick > 30 * 45) strides.push(from - p.x);
      }
      return { x: p.x, strides };
    };
    const whole = ride(1),
      half = ride(0.5);
    expect(Math.abs(whole.x - half.x)).toBeLessThan(8);
    expect(Math.max(...half.strides) / Math.min(...half.strides)).toBeLessThan(1.15);
  });
  it("throws a rider whose horse is shot, and brings him another", { timeout: 60_000 }, () => {
    const g = charge(),
      p = g.players[0];
    while (g.tick < 30 * 60) g.step(keepUp(g, 0));
    p.horse!.hp = 0;
    g.step(idle());
    expect(p.horse).toBeUndefined();
    expect(p.thrown).toBeDefined();
    for (let i = 0; i < 30 * 25 && !p.horse; i++) g.step({ ...idle(), yaw: west, interact: i % 10 === 0 });
    expect(p.hp).toBeGreaterThan(0);
    expect(p.horse).toBeDefined();
  });
  it("comes to the last stand with two wells saved, and is lost with two blown", () => {
    for (const [blown, result] of [
      [1, undefined],
      [2, "failed"],
    ] as const) {
      const g = charge();
      g.step(idle());
      const m = g.mission!;
      for (let i = 0; i < 30 * 170 && m.stage !== "wells"; i++) {
        g.players[0].hp = 100;
        for (const q of g.players)
          if (q.team === "red" && m.stage === "split") g.damage(q, 500, 0, null, { kind: "artillery", weapon: "Shell", from: q });
        if (m.stage === "ride" && m.ride!.from! > 0) m.ride!.from = g.tick - 30 * 140;
        if (m.stage === "ride") g.players[0].x = 40;
        g.step({ ...idle(), yaw: west });
      }
      expect(m.stage).toBe("wells");
      // The rest go up by their fuses, long since burnt.
      for (const [i, q] of m.goals.filter((q) => q.reach).entries())
        if (i >= blown) {
          Object.assign(q, { done: true, open: false });
          m.ride!.safe.push(i);
        }
      if (blown === 2) m.ride!.safe.length = 0;
      m.tally.fuse = -100_000;
      for (let i = 0; i < 200 && !m.result && m.stage === "wells"; i++) g.step(idle());
      expect(m.result).toBe(result);
      expect(m.stage).toBe(result ? "wells" : "stand");
    }
  }, 60_000);
  it("takes four players in one room, whose clients get every horse", { timeout: 90_000 }, () => {
    const kits = ["rifleman", "rifleman", "rifleman", "rifleman"] as const,
      room = new CoopRoom([...kits], 907, { ...coopSetup("beersheba", false, false), mode: "mission" as const }, field, 0, 0.5),
      g = room.game;
    while (g.tick < 30 * 60) {
      g.stepPlayers(new Map([0, 1, 2, 3].map((id) => [id, keepUp(g, id)])));
    }
    expect(g.players.slice(0, 4).every((p) => p.horse && p.x < 800)).toBe(true);
    // The others' places come from the clock, so a hundred horses cost the wire next to nothing.
    expect(JSON.stringify(room.snapshot().mission).length).toBeLessThan(4000);
  });
  it("is ridden on the page just as in the room", { timeout: 60_000 }, () => {
    const g = charge([0], 0.5),
      p = g.players[0];
    while (g.tick < 30 * 40) g.step(keepUp(g, 0));
    const page = structuredClone(p);
    let furthest = 0;
    for (let i = 0; i < 120; i++) {
      const c = { ...idle(), yaw: west + 0.3 * Math.sin(i / 20), x: i % 30 < 2 ? -1 : 0, mantle: i === 60 };
      walkStep({ tick: g.tick, dt: 0.5, map: g.map, collision: g.collision } as never, page, { ...c });
      g.step(c);
      furthest = Math.max(furthest, Math.hypot(page.x - p.x, page.y - p.y, page.z - p.z));
    }
    expect(furthest).toBeLessThan(0.05);
  });
});
