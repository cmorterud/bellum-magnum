import { describe, expect, it } from "vitest";
import { loadCoopBattle } from "./coop/maps";
import { readChange, wireChange } from "./coop/protocol";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { artilleryExplosionProfile, replayDestruction, scriptedHp } from "./destruction";
import { bodyBlocked, dist } from "./map";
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
    for (const [i, q] of g.players.entries()) if (before[i].hp > 0) expect(dist(q, before[i])).toBeLessThan(0.6);
    run(g, s.until - g.tick);
    expect(sceneHolds(g)).toBe(false);
    g.damage(p, 20, -1, null);
    expect(p.hp).toBeLessThan(100);
  });

  it("brings the tower and the Virgin down into the square, on nobody", () => {
    const g = make(),
      objects = () => Object.values(g.map.destruction!.objects),
      tower = () => objects().filter((o) => o.id.startsWith("so-church-tower-") && o.stage < 2);
    expect(tower().every((o) => o.hp === scriptedHp)).toBe(true);
    const standing = tower().length;
    // Shells don't bring it down first.
    const lands = [0, 1, 2, 3].map((k) => ({ x: 2.6, y: g.map.terrain!.bankHeight + k, z: -19 }));
    for (const at of lands) g.explode(at, -1, null, artilleryExplosionProfile);
    expect(tower()).toHaveLength(standing);
    openVillage(g);
    // One man in the way of the heap.
    const man = g.players.find((p) => p.team === "blue" && p.hp > 0)!;
    Object.assign(man, { x: 1.9, z: -5, y: g.map.terrain!.bankHeight });
    const s = g.offensive!.scene!;
    run(g, s.lands! - g.tick);
    expect(tower()).toHaveLength(0);
    const down = objects().filter((o) => o.id.startsWith("so-fallen-") && o.stage < 2);
    expect(down.map((o) => o.id)).toContain("so-fallen-virgin");
    expect(down).toHaveLength(7);
    // The tower leaves its own heaps, not two blocks for every piece of it.
    expect(objects().filter((o) => o.id.startsWith("rubble-so-church-tower-"))).toHaveLength(0);
    expect(man.hp).toBeGreaterThan(0);
    expect(bodyBlocked(man.x, man.z, man.y, 0.4, g.map)).toBe(false);
    // The flag itself is left clear.
    for (const o of down)
      expect(
        Math.hypot(Math.max(0, Math.abs(o.original.x) - o.original.w / 2), Math.max(0, Math.abs(o.original.z) - o.original.d / 2)),
      ).toBeGreaterThan(2);
  });

  it("leaves another player's page the same ground", () => {
    const g = make(),
      page = make();
    const changes: Parameters<typeof wireChange>[0][] = [];
    const heard = () => {
      for (const e of g.events) if (e.type === "destruction") changes.push(e.change);
    };
    take(g, "H");
    run(g, 1);
    heard();
    take(g, "E");
    run(g, 1);
    heard();
    while (g.tick <= g.offensive!.scene!.lands!) {
      run(g, 1);
      heard();
    }
    for (const change of changes) replayDestruction(page.map, readChange(JSON.parse(JSON.stringify(wireChange(change)))));
    const boxes = (q: Game) =>
      q.map.boxes
        .filter((b) => Math.abs(b.x) < 12 && b.z > -30 && b.z < 10)
        .map((b) => [b.id, b.kind, b.x, b.z, b.w, b.d, b.h, b.baseY, b.rubbleStyle])
        .sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
    expect(boxes(page)).toEqual(boxes(g));
  });

  it("ends early for a solo player who skips it, with the tower down", () => {
    const g = make();
    openVillage(g);
    run(g, sceneRules.lead + 5);
    const { deadline } = g.offensive!,
      left = g.offensive!.scene!.until - g.tick;
    skipScene(g);
    expect(g.offensive!.deadline).toBe(deadline - left + 2);
    run(g, 3);
    expect(sceneHolds(g)).toBe(false);
    expect(g.map.destruction!.objects["so-fallen-virgin"]).toBeDefined();
  });

  it("goes without when told to, and the tower can then be shelled", () => {
    const g = make({ scenes: false });
    expect(g.map.destruction!.objects["so-church-tower-virgin"].hp).toBeLessThan(scriptedHp);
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
    expect(g.offensive!.scene!.lands).toBeUndefined();
  });
});
