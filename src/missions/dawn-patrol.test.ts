import { describe, expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { aerodrome, landHeight } from "../flight/land";
import { fly, handling, type Flying } from "../flight/model";
import { flandersSkyMap } from "../flight-map";
import type { Difficulty } from "../sim-types";
import { Game } from "../simulation";
import { bombFall, crewBySelf } from "./dawn-patrol";
import "./all";
import { missionMap } from "./scripts";

const field = missionMap(flandersSkyMap);
function patrol(humans: number[] = [0], difficulty: Difficulty = "regular", seed = 7, stepTicks: 0.5 | 1 = 1, attempt = 0) {
  const g = new Game(
    new WorldCollision(field),
    true,
    60 * 60 * 30,
    seed,
    { difficulty },
    {
      map: field,
      humanPlayerIds: humans,
      teamSize: 2,
      stepTicks,
      attempt,
    },
  );
  return g;
}
const seatsOf = (g: Game) => g.mission!.air!;
const own = (g: Game) => g.mission!.planes!.find((p) => p.side === "ours")!;
/** A pilot who flies like the scripted one, beside whoever has the gun. */
const byItself = (g: Game, id: number): Command => crewBySelf(g, g.players[id]) ?? idle();

describe("flying", () => {
  const up = (): Flying => ({ x: 0, y: 300, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 45, throttle: 1 });
  it("comes round to where the pilot looks, banking into the turn, and levels out", () => {
    const p = up();
    let most = 0;
    for (let i = 0; i < 180; i++) {
      fly(p, { yaw: 1.5, pitch: 0 }, handling.brisfit, 0, 1 / 30);
      most = Math.max(most, p.roll);
    }
    expect(p.yaw).toBeCloseTo(1.5, 1);
    expect(most).toBeGreaterThan(0.7);
    expect(Math.abs(p.roll)).toBeLessThan(0.1);
  });
  it("runs along the grass, lifts off, and can be set down again gently", () => {
    const p: Flying = { x: 0, y: 1.75, z: 0, yaw: 0, pitch: 0, roll: 0, speed: 0, throttle: 1, ground: true };
    for (let i = 0; i < 300; i++) expect(fly(p, { yaw: 0, pitch: 0.2 }, handling.brisfit, 0, 1 / 30)).toBeUndefined();
    expect(p.y).toBeGreaterThan(15);
    p.throttle = 0;
    for (let i = 0; i < 1500 && !(p.ground && p.speed < 1); i++)
      expect(fly(p, { yaw: 0, pitch: p.y > 8 ? -0.15 : -0.03 }, handling.brisfit, 0, 1 / 30)).toBeUndefined();
    expect(p.ground).toBe(true);
    expect(p.speed).toBeLessThan(1);
  });
  it("falls off when she is too slow, and breaks when she is flown into the ground", () => {
    const p = { ...up(), throttle: 0, speed: 24 };
    for (let i = 0; i < 90; i++) fly(p, { yaw: 0, pitch: 0.6 }, handling.brisfit, 0, 1 / 30);
    expect(p.pitch).toBeLessThan(0.45);
    expect(fly({ ...up(), y: 2, pitch: -0.8 }, { yaw: 0, pitch: -0.8 }, handling.brisfit, 0, 1 / 30)).toBe("crash");
  });
});

describe("Dawn Patrol", () => {
  it("starts on the grass with a crew of two, and a scripted observer for a player alone", () => {
    const g = patrol();
    g.step(idle());
    expect(seatsOf(g).pilot).toBe(0);
    expect(g.mission!.partner).toBe(seatsOf(g).gunner);
    expect(own(g).y).toBeCloseTo(aerodrome.y + 1.75, 1);
    expect(landHeight(aerodrome.x, aerodrome.z)).toBeCloseTo(aerodrome.y, 3);
  });
  it.each(["recruit", "regular"] as const)(
    "can be flown from take-off to landing on %s",
    (difficulty) => {
      const g = patrol([0], difficulty);
      for (let i = 0; i < 17 * 60 * 30 && !g.mission!.result; i++) g.step(byItself(g, 0));
      const m = g.mission!;
      expect(m.result, m.reason).toBe("won");
    },
    60_000,
  );
  it("seats two players, and lets them change over once both have asked", () => {
    const g = patrol([0, 1]);
    const step = (c: Partial<Record<number, Partial<Command>>> = {}) =>
      g.stepPlayers(new Map([0, 1].map((id) => [id, { ...idle(), ...c[id] }])));
    step();
    expect(g.mission!.partner).toBeUndefined();
    expect([seatsOf(g).pilot, seatsOf(g).gunner]).toEqual([0, 1]);
    step({ 0: { equip: "primary" } });
    expect(seatsOf(g).swap).toBeUndefined();
    step({ 1: { equip: "primary" } });
    expect(seatsOf(g).swap?.by).toBe(1);
    expect(seatsOf(g).pilot).toBe(0);
    step({ 0: { equip: "sidearm" } });
    expect([seatsOf(g).pilot, seatsOf(g).gunner]).toEqual([1, 0]);
  });
  it("gives a player alone the other seat at once", () => {
    const g = patrol();
    g.step(idle());
    g.step({ ...idle(), equip: "sidearm" });
    expect(seatsOf(g).gunner).toBe(0);
    expect(g.mission!.partner).toBe(seatsOf(g).pilot);
  });
  it("carries both seats evenly at sixty steps a second", () => {
    const g = patrol([0, 1], "recruit", 7, 0.5);
    const fly = () => g.stepPlayers(new Map([0, 1].map((id) => [id, byItself(g, id)])));
    while (g.tick < 700) fly();
    const seat = () => ({ ...g.players[1] });
    let was = seat();
    const strides: number[] = [];
    for (let i = 0; i < 12; i++) {
      fly();
      const now = seat();
      strides.push(Math.hypot(now.x - was.x, now.y - was.y, now.z - was.z));
      was = now;
    }
    expect(Math.min(...strides)).toBeGreaterThan(0.4);
    expect(Math.max(...strides) / Math.min(...strides)).toBeLessThan(1.25);
  });
  it("goes on with a scripted man in the seat of a player who has gone", () => {
    const g = patrol([0, 1], "regular", 7, 0.5);
    for (let i = 0; i < 40; i++) g.stepPlayers(new Map([0, 1].map((id) => [id, byItself(g, id)])));
    Object.assign(g, { humanPlayerIds: [1] });
    for (let i = 0; i < 1000; i++) g.stepPlayers(new Map([[1, byItself(g, 1)]]));
    expect(g.mission!.partner).toBe(0);
    expect(seatsOf(g).ground).toBe(false);
  });
  it("drops a bomb where the mark said it would fall", () => {
    const g = patrol();
    while (g.tick < 900) g.step(byItself(g, 0));
    const at = bombFall(own(g));
    g.step({ ...byItself(g, 0), grenade: true });
    expect(seatsOf(g).falling).toHaveLength(1);
    let last = { ...seatsOf(g).falling[0] };
    while (seatsOf(g).falling.length) {
      last = { ...seatsOf(g).falling[0] };
      g.step(byItself(g, 0));
    }
    expect(Math.hypot(last.x - at.x, last.z - at.z)).toBeLessThan(8);
  });
  it("sends up another machine when one is lost, and fails when there are none", () => {
    const g = patrol([0], "veteran");
    while (g.tick < 400) g.step(byItself(g, 0));
    const spares = seatsOf(g).spares;
    const wreck = () => {
      seatsOf(g).hp = -1;
      for (let i = 0; i < 400 && seatsOf(g).hp < 50 && !g.mission!.result; i++) g.step(byItself(g, 0));
    };
    wreck();
    expect(seatsOf(g).spares).toBe(spares - 1);
    expect(seatsOf(g).hp).toBeGreaterThan(50);
    seatsOf(g).spares = 0;
    wreck();
    expect(g.mission!.result).toBe("failed");
  });
});
