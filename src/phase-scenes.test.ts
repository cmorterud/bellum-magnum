import { describe, expect, it } from "vitest";
import { loadCoopBattle } from "./coop/maps";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { dist } from "./map";
import { sceneHolds, sceneNow, sceneRules, skipScene } from "./phase-scenes";
import { Game } from "./simulation";

const { map } = await loadCoopBattle("spring-offensive", "map");
const make = (options = {}) =>
  new Game(new WorldCollision(map), true, 3600, 1918, undefined, { map, teamSize: 8, tanks: false, zeroHour: false, ...options });
const flag = (g: Game, id: string) => g.sectors.findIndex((s) => s.id === id);
// Puts three Germans on a flag that has just fallen.
function take(g: Game, id: string) {
  const s = g.sectors[flag(g, id)];
  g.players
    .filter((p) => p.team === "red")
    .slice(0, 3)
    .forEach((p, i) => {
      Object.assign(p, { x: s.x + 1 + i * 0.9, z: s.z + 2, hp: 100, downed: null, hop: null, fall: null });
      p.y = g.map.terrain!.bankHeight;
    });
  s.owner = "red";
  s.control = -1;
}
const run = (g: Game, ticks: number, command: Partial<Command> = {}) => {
  for (let i = 0; i < ticks; i++) g.step({ ...idle(), ...command });
};
const openVillage = (g: Game) => {
  take(g, "H");
  run(g, 1);
  take(g, "E");
  run(g, 1);
};

describe("scenes between phases", () => {
  it("plays as the village falls, and not at the first flag alone", () => {
    const g = make();
    take(g, "H");
    run(g, 1);
    expect(g.offensive!.scene).toBeUndefined();
    take(g, "E");
    run(g, 1);
    const s = g.offensive!.scene!;
    expect(g.sectors[s.flag].id).toBe("E");
    expect(g.sectors[s.next!].id).toBe("B");
    expect(s.at).toBe(g.tick + sceneRules.lead);
    // Short enough for a battle with other people in it.
    expect(s.until - s.at).toBeLessThan(7 * 30);
    run(g, sceneRules.lead);
    expect(sceneNow(g)).toBe(s);
    expect(s.cast).toHaveLength(3);
    for (const id of s.cast) expect(g.players[id].team).toBe("red");
  });

  it("holds and spares everyone, and the attack's clocks wait", () => {
    const g = make({ humanTeam: "red" });
    openVillage(g);
    const { deadline } = g.offensive!,
      { duration } = g,
      fallen = g.players.find((q) => q.team === "blue")!,
      back = g.tick + 5 * 30;
    Object.assign(fallen, { hp: 0, respawnAt: back });
    run(g, sceneRules.lead);
    const s = g.offensive!.scene!,
      long = s.until - s.at;
    expect(g.offensive!.deadline).toBe(deadline + long);
    expect(g.duration).toBe(duration + long);
    expect(fallen.respawnAt).toBe(back + long);
    const p = g.localPlayer,
      before = g.players.map((q) => ({ x: q.x, z: q.z, hp: q.hp }));
    g.damage(p, 500, -1, null);
    run(g, 30, { z: 1, fire: true });
    expect(p.hp).toBe(before[0].hp);
    // Nobody walks; a man in mid-stride or mid-fall comes to rest.
    // (The gun cars' first crews are put aboard as a battle opens, which this one just has.)
    for (const [i, q] of g.players.entries()) if (before[i].hp > 0 && q.sidecar === undefined) expect(dist(q, before[i])).toBeLessThan(0.6);
    run(g, s.until - g.tick);
    expect(sceneHolds(g)).toBe(false);
    g.damage(p, 20, -1, null);
    expect(p.hp).toBeLessThan(100);
  });

  it("ends early for a solo player who skips it", () => {
    const g = make();
    openVillage(g);
    run(g, sceneRules.lead + 5);
    const { deadline } = g.offensive!,
      left = g.offensive!.scene!.until - g.tick;
    skipScene(g);
    expect(g.offensive!.deadline).toBe(deadline - left + 2);
    run(g, 3);
    expect(sceneHolds(g)).toBe(false);
  });

  it("goes without when told to", () => {
    const g = make({ scenes: false });
    openVillage(g);
    expect(g.offensive!.scene).toBeUndefined();
  });

  it("shows the outpost line's fall once all three have gone", () => {
    const g = make();
    for (const id of ["G", "I", "H"]) {
      expect(g.offensive!.scene).toBeUndefined();
      take(g, id);
      run(g, 1);
    }
    expect(map.offensive!.scenes![g.offensive!.scene!.plan].title).toMatch(/outpost/);
  });
});
