import { describe, expect, it } from "vitest";
import { autoGoal } from "./auto-walk";
import { battlefields } from "./battlefields";
import { WorldCollision } from "./collision-world";
import { dist, type V3 } from "./engine/vec";
import { FirstBattle, firstBattleRules } from "./first-battle";
import { walkSegment } from "./map";
import { pathfind, prepareNavigation } from "./navigation";
import { Game } from "./simulation";
import { floorsApart, wayTo } from "./stairways";

const map = (id: string) => battlefields.find((m) => m.id === id)!;
const at = (m: ReturnType<typeof map>, id: string) => m.sectors.find((s) => s.id === id) as V3 & { id: string };

describe("the way to a flag on another floor", () => {
  it("is about as long as the walk a soldier really has, and begins with a stair he can walk to on his own floor", () => {
    for (const id of ["zeppelin", "fort-vaux"]) {
      const m = map(id);
      prepareNavigation(m);
      const starts = [
        ...(["blue", "red"] as const).map((t) => ({ ...m.spawn[t], id: t }) as V3 & { id: string }),
        ...m.sectors.map((s) => at(m, s.id)),
      ];
      for (const from of starts)
        for (const s of m.sectors) {
          const to = at(m, s.id),
            way = wayTo(m, from, to),
            name = `${id} ${from.id} to ${s.id}`;
          if (from.id === s.id) continue;
          expect(!!way.stair, name).toBe(floorsApart(m, from, to) !== 0);
          if (!way.stair) continue;
          let walk = 0,
            last: { x: number; z: number } = from;
          for (const p of pathfind(from, to, m)) {
            walk += dist(last, p);
            last = p;
          }
          expect(way.metres / walk, name).toBeGreaterThan(0.4);
          expect(way.metres / walk, name).toBeLessThan(1.35);
          expect(floorsApart(m, from, way.stair), name).toBe(0);
          expect(dist(pathfind(from, way.stair, m).at(-1)!, way.stair), name).toBeLessThan(1.5);
        }
    }
  });

  it("lets a man through the gun towers' doors off Zeppelin's middle deck", () => {
    const m = map("zeppelin");
    for (const s of [1, -1]) {
      const p = (x: number, z: number) => ({ x: s * x, y: m.zeppelin!.levels.gallery, z: s * z });
      expect(walkSegment(p(-22, -1), p(-22, -2.9), m)).toBe(true);
    }
  });

  it("is a straight line on a map without floors", () => {
    const m = map("railhead"),
      from = { x: 0, y: 0, z: 0 };
    expect(wayTo(m, from, m.sectors[0])).toEqual({ metres: dist(from, m.sectors[0]) });
  });

  it("leads a newcomer on Zeppelin to the hatch in the floor, then to the flag below it", () => {
    const m = map("zeppelin"),
      g = new Game(new WorldCollision(m), true, 9000, 5, undefined, { map: m, teamSize: 5, humanTeam: "blue" }),
      help = new FirstBattle();
    help.begin(true);
    for (const q of g.players) if (q.id !== 0) Object.assign(q, { hp: 0, respawnAt: 1e9 });
    const p = Object.assign(g.localPlayer, { x: -55, y: 0, z: -1.6 });
    help.step(g);
    p.x += firstBattleRules.walked + 1;
    const step = help.step(g);
    expect(step).toMatchObject({ do: "go", flag: { id: "A" }, stair: { up: false } });
    expect(help.goal!.stair!.x).toBeCloseTo(-40.4);
    // Down it, the flag itself.
    Object.assign(p, { x: -47, y: -4.3, z: 1.1 });
    const below = help.step(g);
    expect(below === undefined || (below.do === "go" && !below.stair)).toBe(true);
  });

  it("sends nobody in Fort Vaux to the flag over his head while another is a shorter walk", () => {
    const m = { ...map("fort-vaux"), offensive: undefined },
      g = new Game(new WorldCollision(m), true, 9000, 5, undefined, { map: m, teamSize: 6, humanTeam: "blue" }),
      c = g.sectors.find((s) => s.id === "C")!,
      p = Object.assign(g.localPlayer, { x: c.x, y: c.y, z: c.z });
    for (const s of g.sectors) Object.assign(s, { owner: s === c ? "blue" : null, contested: false });
    expect(dist(p, at(m, "A"))).toBeLessThan(dist(p, at(m, "E")));
    expect(autoGoal(g, p)?.key).toBe("flagE");
  });
});
