import { describe, expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { dist, testYard, type MapDefinition } from "./map";
import { advanceMusters, musterCount, musterNotice, musterOf, musterPlace, musterRules, pressWhistle } from "./muster";
import { answerCall, calledFlag } from "./ai/call";
import { createBoard } from "./ai/commander";
import type { Picture } from "./ai/picture";
import type { Soldier } from "./sim-types";

// Open ground, the player (blue 0) in the middle, his side round him, the enemy far off.
function field(near = 7) {
  const map: MapDefinition = { ...testYard, boxes: [], spawn: { blue: { x: 0, z: 30 }, red: { x: 0, z: -40 } } };
  const g = new Game(new WorldCollision(map), true, 9000, 12345, undefined, {
    map,
    teamSize: 10,
    ambientArtillery: false,
    assaults: false,
  });
  g.artillery.enabled = false;
  g.sections = {};
  g.sectors.forEach((s, i) => Object.assign(s, i ? { x: 45, z: 45, owner: "blue" } : { x: 0, z: -30, owner: "red" }));
  for (const p of g.players) {
    const mate = p.team === "blue" && p.id > 0 && p.id <= near;
    Object.assign(p, {
      x: p.id === 0 ? 0 : mate ? (p.id % 2 ? 1 : -1) * (10 + p.id) : 48,
      z: p.id === 0 ? 10 : mate ? 18 : p.team === "blue" ? 60 + p.teamIndex : -45,
      y: 0,
      vx: 0,
      vz: 0,
      yaw: 0,
      weapon: "serviceRifle",
      ammo: 5,
      reserve: 60,
      protectedUntil: Infinity,
      assaultId: null,
    });
  }
  return g;
}
const ahead = { yaw: 0, pitch: 0 };
const press = (g: Game) => pressWhistle(g, g.players[0], ahead);
const heard = (g: Game) => g.events.filter((e) => e.type === "muster");

describe("the player's whistle", () => {
  it("calls the men near him, who form a line on him and then go over together", () => {
    const g = field(),
      p = g.players[0];
    press(g);
    const muster = musterOf(g, p)!;
    expect(muster.men.length).toBeGreaterThanOrEqual(6);
    expect(heard(g)[0]).toMatchObject({ phase: "call", actor: 0 });
    const called = muster.men.map((m) => m.id);
    // Two by two to his left and right, no two men on one place.
    for (const m of muster.men)
      for (const n of muster.men)
        if (m !== n && m.x !== undefined && n.x !== undefined) expect(dist(m as Soldier, n as Soldier)).toBeGreaterThan(2);
    let went = -1;
    for (let t = 0; t < musterRules.waitTicks + 5 && went < 0; t++) {
      g.step(idle());
      if (g.events.some((e) => e.type === "whistle" && e.actor === 0)) went = t;
    }
    expect(went).toBeGreaterThan(30);
    // Most were up, so it did not wait its full time.
    expect(went).toBeLessThan(musterRules.waitTicks - 30);
    const going = called.filter((id) => g.players[id].charge?.kind === "squad");
    expect(going.length).toBeGreaterThanOrEqual(called.length * musterRules.ready - 1);
    expect(musterOf(g, p)).toBeUndefined();
    expect(g.charges.readyAt.blue).toBeGreaterThan(g.tick);
  });

  it("goes at a second press with those who are up, and leaves the strays", () => {
    const g = field();
    press(g);
    const muster = musterOf(g, g.players[0])!;
    const [stray, ...rest] = muster.men;
    for (const m of rest) Object.assign(g.players[m.id], { x: m.x, z: m.z });
    Object.assign(g.players[stray.id], { x: 30, z: 40 });
    expect(musterCount(g, muster)).toEqual({ up: rest.length, all: rest.length + 1 });
    press(g);
    expect(g.players[stray.id].charge).toBeFalsy();
    for (const m of rest) expect(g.players[m.id].charge?.kind).toBe("squad");
  });

  it("draws the line again where the player goes", () => {
    const g = field(),
      p = g.players[0];
    press(g);
    p.x += 8;
    g.tick = 10;
    advanceMusters(g);
    const places = musterOf(g, p)!.men.map((m) => musterPlace(g, g.players[m.id])!.at);
    expect(Math.max(...places.map((at) => dist(at, p)))).toBeLessThan(10);
  });

  it("tells him why nobody comes, and spends nothing", () => {
    const g = field(2),
      p = g.players[0];
    press(g);
    expect(musterOf(g, p)).toBeUndefined();
    expect(g.charges.readyAt.blue).toBe(0);
    expect(musterNotice(heard(g)[0], p)).toBe("ONLY 2 MEN NEAR · YOU NEED 3");
    g.events.length = 0;
    g.charges.readyAt.blue = g.tick + 20 * 30;
    press(g);
    expect(musterNotice(heard(g)[0], p)).toBe("WHISTLE READY IN 20s");
  });

  it("lets them go when the player falls", () => {
    const g = field(),
      p = g.players[0];
    press(g);
    p.hp = 0;
    advanceMusters(g);
    expect(g.charges.musters.blue).toBeUndefined();
    expect(g.charges.readyAt.blue).toBe(0);
  });

  it("the hive keeps the men on the flag he took them to until it falls", () => {
    const g = field();
    g.picture = { sides: { blue: { board: createBoard() } } } as unknown as Picture;
    press(g);
    press(g);
    const called = Object.keys(g.picture.sides.blue!.board!.called ?? {}).map(Number);
    expect(called.length).toBeGreaterThan(0);
    expect(calledFlag(g, g.players[called[0]])).toBe(0);
    g.sectors[0].owner = "blue";
    expect(calledFlag(g, g.players[called[0]])).toBeUndefined();
  });

  it("the hive keeps back a squad holding a flag the enemy is on", () => {
    const g = field(),
      squads = g.tactics!.squads.filter((s) => s.team === "blue"),
      board = createBoard();
    g.picture = { sides: { blue: { board } } } as unknown as Picture;
    const all = answerCall(g, "blue", g.players[0], 0, squads, 45, 20);
    board.missions[squads[0].id] = { squad: squads[0].id, kind: "hold", flag: 1, since: 0, on: 0 };
    g.sectors[1].contested = true;
    const spared = answerCall(g, "blue", g.players[0], 0, squads, 45, 20);
    expect(all.some((id) => squads[0].members.includes(id))).toBe(true);
    expect(spared.some((id) => squads[0].members.includes(id))).toBe(false);
    expect(spared.length).toBeGreaterThan(0);
  });
});
