import { describe, expect, it } from "vitest";
import { loadCoopBattle } from "./coop/maps";
import { readChange, wireChange } from "./coop/protocol";
import { canalDepthInto } from "./canal-water";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { artilleryExplosionProfile, replayDestruction, scriptedHp } from "./destruction";
import { bodyBlocked, dist, groundHeight, offLand, supportHeight, walkSegment, type MapDefinition } from "./map";
import { chargeFor, dangerOf, fromDanger, lightMoment, momentAtHand, momentDown, momentLands, momentPieces, momentRules } from "./moments";
import { pathfind } from "./navigation";
import { dominationMap } from "./offensive";
import type { V3, Vec } from "./engine/vec";
import { Game } from "./simulation";

const mons = (await loadCoopBattle("village", "map")).map,
  spring = (await loadCoopBattle("spring-offensive", "map")).map,
  railhead = (await loadCoopBattle("railhead", "map")).map,
  vaux = (await loadCoopBattle("fort-vaux", "map")).map,
  zeppelin = (await loadCoopBattle("zeppelin", "map")).map;
/** The ground there, or the floor a plan names where there are several. */
const floorAt = (at: { x: number; z: number; y?: number }, map: MapDefinition) => at.y ?? groundHeight(at.x, at.z, map);
const make = (map: MapDefinition, options = {}) =>
  new Game(new WorldCollision(map), true, 3600, 1918, undefined, { map, teamSize: 8, tanks: false, zeroHour: false, ...options });
const run = (g: Game, ticks: number, command: Partial<Command> = {}, seen?: (g: Game) => void) => {
  for (let i = 0; i < ticks; i++) {
    g.step({ ...idle(), ...command });
    seen?.(g);
  }
};
// Stands a man on his own at a spot, everybody else kept out of it.
function alone(g: Game, at: { x: number; z: number; y?: number }) {
  for (const q of g.players) if (q !== g.localPlayer) Object.assign(q, { hp: 0, respawnAt: Infinity, downed: null });
  const p = g.localPlayer;
  Object.assign(p, {
    x: at.x,
    z: at.z,
    y: supportHeight(at.x, at.z, g.map, floorAt(at, g.map) + 0.3, 0.4),
    hp: 100,
    downed: null,
  });
  return p;
}
const open = (g: Game) => (g.moment!.opens = g.tick);

describe.each([
  ["Mons", mons, "blue"],
  ["Spring Offensive", spring, "red"],
  ["Railhead", railhead, "blue"],
  ["Fort Vaux", vaux, "red"],
  ["Fort Vaux with nobody attacking", dominationMap(vaux), "blue"],
  ["Zeppelin", zeppelin, "blue"],
] as const)("the great moment of %s", (_, map, side) => {
  const plan = map.moment!;

  it("is laid where a man can stand and get to", () => {
    const g = make(map, { humanTeam: side });
    expect(bodyBlocked(plan.charge.x, plan.charge.z, floorAt(plan.charge, g.map), 0.4, g.map)).toBe(false);
    for (const team of ["blue", "red"] as const) {
      const from = g.map.spawn[team],
        path = pathfind(from, plan.charge, g.map, true);
      expect(path.length).toBeGreaterThan(0);
      expect(dist(path.at(-1)!, plan.charge)).toBeLessThan(momentRules.reach);
    }
  });

  it("is lit by a man at the charge, burns, and comes down on whoever is under it", () => {
    const g = make(map, { humanTeam: side }),
      p = alone(g, plan.charge);
    expect(momentAtHand(g, p)).toBeUndefined();
    open(g);
    expect(momentAtHand(g, p)).toBe("light");
    const heard: string[] = [];
    const listen = (q: Game) => {
      for (const e of q.events) if (e.type === "moment" && e.tick === q.tick) heard.push(e.phase);
    };
    run(g, plan.light * 30 + 2, { interact: true }, listen);
    expect(g.moment!.stage).toBe("lit");
    // His own side has nothing to do at it now.
    expect(momentAtHand(g, p)).toBeUndefined();
    const under = g.players.find((q) => q.team !== p.team)!,
      on = { x: (plan.danger.a.x + plan.danger.b.x) / 2, z: (plan.danger.a.z + plan.danger.b.z) / 2 };
    Object.assign(p, { x: map.spawn[side].x, z: map.spawn[side].z });
    p.y = map.spawn[side].y ?? supportHeight(p.x, p.z, g.map, 9, 0.4);
    while (g.tick < momentLands(plan, g.moment!) + 40) {
      Object.assign(under, {
        ...on,
        y: supportHeight(on.x, on.z, g.map, plan.charge.y === undefined ? 4 : plan.charge.y + 0.3, 0.4),
        hp: Math.max(under.hp, momentDown(g) ? 0 : 100),
        downed: null,
        protectedUntil: 0,
        // He may be within reach of the charge, and would put it out.
        bagging: undefined,
      });
      if (g.moment!.stage === "down") break;
      run(g, 1, {}, listen);
    }
    run(g, 20, {}, listen);
    expect(new Set(heard)).toEqual(new Set(["lit", "bang", "landed"]));
    expect(momentDown(g)).toBe(true);
    expect(p.hp).toBeGreaterThan(0);
    expect(momentPieces(g.map, plan).every((o) => o.stage === 2)).toBe(true);
    expect(g.map.destruction!.fell![plan.id]).toBe(true);
    for (const b of plan.leaves) expect(g.map.destruction!.objects[b.id!].stage).toBe(0);
    // It leaves its own heaps, not two blocks for every piece of it.
    expect(Object.keys(g.map.destruction!.objects).filter((id) => id.startsWith("rubble-" + plan.pieces))).toHaveLength(0);
  });

  it("is put out by the enemy, and can be lit again later", () => {
    const g = make(map, { humanTeam: side === "blue" ? "red" : "blue" }),
      p = alone(g, plan.charge);
    Object.assign(g.moment!, { stage: "lit", at: g.tick + plan.fuse * 30, by: g.players.find((q) => q.team === side)!.id, team: side });
    expect(momentAtHand(g, p)).toBe("cut");
    run(g, plan.cut * 30 + 2, { interact: true });
    expect(g.moment!.stage).toBe("ready");
    expect(g.moment!.opens).toBeGreaterThan(g.tick + momentRules.again - 60);
  });

  it("leaves another player's page the same ground", () => {
    const g = make(map),
      page = make(map);
    alone(g, map.spawn.blue);
    const changes: Parameters<typeof wireChange>[0][] = [];
    Object.assign(g.moment!, { stage: "lit", at: g.tick + 2, by: -1, team: null });
    run(g, Math.round(plan.drop * 30) + 40, {}, (q) => {
      for (const e of q.events) if (e.type === "destruction" && e.tick === q.tick) changes.push(e.change);
    });
    expect(momentDown(g)).toBe(true);
    for (const change of changes) replayDestruction(page.map, readChange(JSON.parse(JSON.stringify(wireChange(change)))));
    const near = (b: { x: number; z: number }) => dist(b, plan.middle) < 26;
    const boxes = (q: Game) =>
      q.map.boxes
        .filter(near)
        .map((b) => [b.id, b.kind, b.x, b.z, b.w, b.d, b.h, b.baseY])
        .sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : 1));
    expect(boxes(page)).toEqual(boxes(g));
    for (let x = -14; x <= 14; x += 0.7)
      for (let z = -8; z <= 8; z += 0.7) {
        const [px, pz] = [plan.middle.x + x, plan.middle.z + z];
        expect(groundHeight(px, pz, page.map)).toBeCloseTo(groundHeight(px, pz, g.map), 5);
      }
  });

  it("keeps bots out from under it", () => {
    const g = make(map, { teamSize: 16 });
    const { a, b } = plan.danger;
    Object.assign(g.moment!, { stage: "lit", at: g.tick + 9 * 30, by: -1, team: null });
    const men = g.players.slice(1, 7);
    men.forEach((p, i) => {
      const t = (i + 0.5) / 6;
      Object.assign(p, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, hp: 100, downed: null });
      // Beside the wagon or the crates, not in them.
      const from = { x: p.x, z: p.z },
        floor = () => plan.charge.y ?? groundHeight(p.x, p.z, g.map);
      for (let k = 1; bodyBlocked(p.x, p.z, floor(), 0.4, g.map) && k < 24; k++)
        Object.assign(p, { x: from.x + Math.sign(-from.x) * 0.3 * (k >> 1), z: from.z + (k % 2 ? 1 : -1) * 0.3 * (k >> 1) });
      p.y = supportHeight(p.x, p.z, g.map, plan.charge.y === undefined ? 4 : plan.charge.y + 0.3, 0.4);
    });
    // Nobody shoots at them.
    for (const p of g.players) if (!men.includes(p)) Object.assign(p, { hp: 0, respawnAt: Infinity });
    while (g.tick < g.moment!.at - 1) run(g, 1);
    const caught = men.filter((p) => p.hp > 0 && fromDanger(plan, p) < plan.danger.r).length;
    expect(caught).toBeLessThanOrEqual(1);
  });
});

describe("Railhead's powder vans", () => {
  const plan = railhead.moment!,
    vans = ["railhead-wagon-2-west", "railhead-wagon-2-east"];
  // Both rakes have been shoved down the line by then.
  const shoved = () => {
    const g = new Game(new WorldCollision(railhead), true, 9000, 1918, undefined, { map: railhead, humanPlayerIds: [] });
    alone(g, railhead.spawn.blue);
    run(g, 95 * 30);
    return g;
  };
  it("carry their fuses and their danger along with them", () => {
    const g = shoved();
    for (const [team, id] of [
      ["blue", vans[0]],
      ["red", vans[1]],
    ] as const) {
      const box = g.map.boxes.find((b) => b.id === id)!,
        at = chargeFor(g, team);
      expect(Math.abs(box.z - railhead.boxes.find((b) => b.id === id)!.z)).toBeCloseTo(6);
      expect(at.z).toBeCloseTo(box.z);
      expect(fromDanger(dangerOf(g), box)).toBeCloseTo(0);
      expect(bodyBlocked(at.x, at.z, groundHeight(at.x, at.z, g.map), 0.45, g.map)).toBe(false);
    }
  });
  it("leave both sidings open where they stood, and the rest of each rake goes on rolling", () => {
    const g = shoved(),
      stood = vans.map((id) => ({ ...g.map.boxes.find((b) => b.id === id)! })),
      across = (b: { x: number; z: number }) =>
        walkSegment({ x: b.x - 2, z: b.z, y: groundHeight(b.x, b.z, g.map) }, { x: b.x + 2, z: b.z }, g.map);
    for (const b of stood) expect(across(b)).toBeFalsy();
    lightMoment(g, g.localPlayer.id, "blue", 0.1);
    run(g, 30);
    expect(momentDown(g)).toBe(true);
    for (const b of stood) expect(across(b)).toBeTruthy();
    const engine = () => g.map.boxes.find((b) => b.id === "railhead-wagon-0-west")!.z,
      before = engine();
    run(g, 60 * 30);
    expect(Math.abs(engine() - before)).toBeCloseTo(6);
    expect(g.map.boxes.some((b) => vans.includes(b.id!))).toBe(false);
  });
  it("don't give way to grenades", () => {
    const g = make(railhead, { teamSize: 6 });
    g.explode({ x: -5.2, y: groundHeight(-5.2, 3, g.map) + 0.3, z: 3 }, -1, null, artilleryExplosionProfile);
    expect(vans.every((id) => g.map.destruction!.objects[id].stage === 0)).toBe(true);
  });
});

describe("the gun turret of Fort Vaux", () => {
  const plan = vaux.moment!,
    { gallery, roof } = vaux.fort!.levels,
    ramp = plan.ways![0];
  const blown = () => {
    const g = make(vaux);
    alone(g, vaux.spawn.blue);
    lightMoment(g, -1, null, 0);
    run(g, plan.drop * 30 + 200);
    expect(momentDown(g)).toBe(true);
    return g;
  };
  const long = (from: V3, path: Vec[]) =>
    path.reduce((d, v, i) => d + Math.hypot(v.x - (path[i - 1] ?? from).x, v.z - (path[i - 1] ?? from).z), 0);
  it("is whole until then: no way down, and the roof bears a man", () => {
    const g = make(vaux);
    expect(walkSegment(ramp.head, ramp.foot, g.map)).toBe(false);
    for (let x = 22; x < 31; x += 0.5)
      for (let z = -7; z < 0; z += 0.5) expect(supportHeight(x, z, g.map, roof + 1.6)).toBeGreaterThan(roof - 0.9);
  });
  it("opens a way a man walks, down and up, and bots find it", () => {
    const g = blown();
    expect(walkSegment(ramp.head, ramp.foot, g.map)).toBe(true);
    expect(walkSegment(ramp.foot, ramp.head, g.map)).toBe(true);
    const b = vaux.sectors.find((s) => s.id === "B")! as V3,
      d = vaux.sectors.find((s) => s.id === "D")! as V3;
    for (const [from, to] of [
      [b, d],
      [d, b],
    ]) {
      const path = pathfind(from, to, g.map, true);
      expect(path.length).toBeGreaterThan(0);
      expect(long(from, path)).toBeLessThan(32);
      expect(long(from, pathfind(from, to, vaux))).toBeGreaterThan(45);
    }
  });
  it("leaves no bot's path over the hole", () => {
    const g = blown();
    for (const [from, to] of [
      [
        { x: 26, z: -10, y: roof },
        { x: 27, z: 3, y: roof },
      ],
      [
        { x: 35, z: -3, y: roof },
        { x: 20, z: -2, y: roof },
      ],
    ]) {
      const path = pathfind(from, to, g.map, true);
      expect(path.length).toBeGreaterThan(0);
      for (const [i, v] of path.entries()) expect(walkSegment(i ? path[i - 1] : from, v, g.map), `${JSON.stringify(v)}`).toBe(true);
    }
  });
  it("lets a man drop through the hole and walk away", () => {
    const g = blown(),
      p = alone(g, vaux.spawn.blue);
    // Between two lumps of the rim.
    Object.assign(p, { x: 26.6, z: -0.3, y: roof, yaw: 0, vx: 0, vz: 0 });
    run(g, 14, { z: -1, yaw: 0 });
    run(g, 60);
    expect(p.y).toBeLessThan(gallery + 2.5);
    expect(bodyBlocked(p.x, p.z, p.y, 0.3, g.map)).toBe(false);
  });
  it("kills on the roof and in the casemate, and leaves the cistern alone", () => {
    const g = make(vaux, { humanTeam: "red" }),
      [up, down, far] = g.players.slice(1);
    alone(g, vaux.spawn.red);
    for (const [p, at] of [
      [up, { x: 26.9, y: roof, z: -2.7 }],
      [down, { x: 27, y: gallery, z: -1 }],
      [far, { x: 20, y: roof, z: 3.5 }],
    ] as const)
      Object.assign(p, { ...at, hp: 100, downed: null, protectedUntil: 0 });
    lightMoment(g, g.localPlayer.id, "red", 0);
    run(g, 2);
    expect([up, down].every((p) => p.hp <= 0)).toBe(true);
    expect(far.hp).toBeGreaterThan(0);
  });
  it("goes up with the dome where nobody attacks, so that each half has its way down", () => {
    const even = dominationMap(vaux),
      g = make(even);
    expect(even.moment!.ways).toHaveLength(2);
    // Each side has its own charge, on its own half.
    expect(chargeFor(g, "blue").x).toBeCloseTo(-chargeFor(g, "red").x);
    alone(g, even.spawn.blue);
    lightMoment(g, -1, null, 0);
    run(g, plan.drop * 30 + 200);
    for (const { foot, head } of even.moment!.ways!) {
      expect(walkSegment(head, foot, g.map)).toBe(true);
      expect(walkSegment(foot, head, g.map)).toBe(true);
    }
    // No bunk stands in the rubble.
    for (const b of g.map.boxes)
      if (b.kind === "wood" && b.baseY === gallery)
        expect(
          even.moment!.leaves.some(
            (l) => l.baseY === gallery && Math.abs(l.x - b.x) < (l.w + b.w) / 2 && Math.abs(l.z - b.z) < (l.d + b.d) / 2,
          ),
          b.id,
        ).toBe(false);
  });
  it("is only the attackers' to light while the fort is attacked", () => {
    const g = make(vaux, { humanTeam: "blue" }),
      p = alone(g, plan.charge);
    open(g);
    expect(momentAtHand(g, p)).toBeUndefined();
    const free = make(dominationMap(vaux), { humanTeam: "blue" }),
      q = alone(free, free.map.moment!.charge);
    open(free);
    expect(momentAtHand(free, q)).toBe("light");
    // Nobody lights it from the casemate below.
    q.y = gallery;
    expect(momentAtHand(free, q)).toBeUndefined();
  });
});

describe("the Zeppelin's bombs", () => {
  const plan = zeppelin.moment!,
    hatches = zeppelin.zeppelin!.hatches,
    low = plan.ways![0].foot.y;
  const gone = () => {
    const g = make(zeppelin);
    alone(g, zeppelin.spawn.blue);
    lightMoment(g, -1, null, 0);
    run(g, plan.drop * 30 + 200);
    expect(momentDown(g)).toBe(true);
    return g;
  };
  const long = (from: V3, path: Vec[]) =>
    path.reduce((d, v, i) => d + Math.hypot(v.x - (path[i - 1] ?? from).x, v.z - (path[i - 1] ?? from).z), 0);
  it("hang over hatches that bear a man, with no way down through them", () => {
    const g = make(zeppelin);
    for (const h of hatches)
      for (let x = h.x0 + 0.2; x < h.x1; x += 0.5)
        for (let z = h.z0 + 0.2; z < h.z1; z += 0.5) expect(supportHeight(x, z, g.map, 0.2)).toBe(0);
    for (const { foot, head } of plan.ways!) expect(walkSegment(head, foot, g.map)).toBe(false);
  });
  it("leave a stair on either side of flag C that a man walks down and up, and bots find", () => {
    const g = gone(),
      flag = { x: 0, y: 0, z: 0 };
    for (const { foot, head } of plan.ways!) {
      expect(walkSegment(head, foot, g.map)).toBe(true);
      expect(walkSegment(foot, head, g.map)).toBe(true);
    }
    for (const to of [
      { x: 12, y: low, z: 0.85 },
      { x: -12, y: low, z: 0.85 },
    ]) {
      const path = pathfind(flag, to, g.map);
      expect(path.length).toBeGreaterThan(0);
      for (const [i, v] of path.entries()) expect(walkSegment(i ? path[i - 1] : flag, v, g.map), JSON.stringify(v)).toBe(true);
      expect(long(flag, path)).toBeLessThan(40);
      expect(long(flag, pathfind(flag, to, zeppelin))).toBeGreaterThan(55);
    }
  });
  it("leave the sides the same way to the cars under her, and nobody can step off a stair into the sky", () => {
    const g = gone(),
      car = (id: string) => zeppelin.sectors.find((s) => s.id === id)! as V3,
      flag = { x: 0, y: 0, z: 0 };
    expect(Math.abs(long(flag, pathfind(flag, car("A"), g.map)) - long(flag, pathfind(flag, car("E"), g.map)))).toBeLessThan(8);
    const p = alone(g, zeppelin.spawn.blue);
    for (const { foot, head } of plan.ways!)
      for (const k of [0, 0.15, 0.3, 0.45, 0.6, 0.75, 0.9])
        for (const side of [1, -1]) {
          const x = foot.x + (head.x - foot.x) * k,
            floor = supportHeight(x, foot.z, g.map, foot.y + (head.y - foot.y) * k + 0.5, 0.4);
          Object.assign(p, { x, z: foot.z, y: floor, hp: 100, yaw: 0, vx: 0, vz: 0, hop: null, fall: null, mantle: null });
          run(g, 30, { z: side, yaw: 0, sprint: true });
          expect(p.hp, `${x} ${side}`).toBe(100);
          expect(p.y).toBeGreaterThan(low - 0.1);
        }
  });
  it("kill on a hatch and on the catwalk beneath, and nobody at the flag or on the decks above", () => {
    const g = make(zeppelin, { humanTeam: "red" }),
      [on, under, flag, above] = g.players.slice(1);
    alone(g, zeppelin.spawn.red);
    for (const [p, at] of [
      [on, { x: 3, y: 0, z: 2.6 }],
      [under, { x: 3, y: low, z: 1.2 }],
      [flag, { x: 0, y: 0, z: 0 }],
      [above, { x: 3, y: 5.1, z: 1 }],
    ] as const)
      Object.assign(p, { ...at, hp: 100, downed: null, protectedUntil: 0 });
    lightMoment(g, g.localPlayer.id, "red", 0);
    run(g, 2);
    expect([on, under, flag, above].map((p) => p.hp > 0)).toEqual([false, false, true, true]);
  });
});

describe("the railway bridge at Mons", () => {
  const plan = mons.moment!;
  const blown = () => {
    const g = make(mons);
    alone(g, mons.spawn.blue);
    Object.assign(g.moment!, { stage: "lit", at: g.tick + 1, by: -1, team: null });
    run(g, Math.round(plan.drop * 30) + 40);
    return g;
  };
  it("still stands after any shelling, and only the defenders may blow it", () => {
    const g = make(mons, { humanTeam: "red" });
    for (let k = -8; k <= 8; k += 2) g.explode({ x: 92 + k, y: 3, z: -52 }, 0, "red", artilleryExplosionProfile);
    expect(momentPieces(g.map, plan).every((o) => o.stage === 0 && o.hp >= scriptedHp / 2)).toBe(true);
    const p = alone(g, plan.charge);
    open(g);
    expect(momentAtHand(g, p)).toBeUndefined();
  });
  it("leaves a low way over that men wade, with water either side of it", () => {
    const g = blown();
    for (let x = 84; x <= 100; x += 0.5) {
      const y = groundHeight(x, -52, g.map);
      expect(y).toBeGreaterThan(1.3);
      expect(y).toBeLessThan(2.45);
      expect(offLand(x, -52, 0.4, g.map)).toBe(false);
      expect(bodyBlocked(x, -52, y, 0.4, g.map)).toBe(false);
    }
    expect(groundHeight(92, -52, g.map)).toBeLessThan(1.45);
    expect(canalDepthInto(92, -47.9, g.map)).toBeGreaterThan(0);
    // And bots still find it.
    const path = pathfind({ x: 104, z: -52 }, { x: 80, z: -52 }, g.map, true);
    expect(path.length).toBeGreaterThan(0);
    expect(path.every((v) => v.z < -44)).toBe(true);
  });
});

describe("the church tower on the Spring Offensive", () => {
  const plan = spring.moment!;
  it("gives way to men's heavy shells, but never to stray ones", () => {
    const g = make(spring, { humanTeam: "red" }),
      at = { x: 2.6, y: groundHeight(2.6, -19, g.map) + 1, z: -19 };
    alone(g, spring.spawn.red);
    for (let i = 0; i < 12; i++) g.explode(at, -1, null, artilleryExplosionProfile);
    expect(g.moment!.stage).toBe("ready");
    let shells = 0;
    while (g.moment!.stage === "ready" && shells < 20) {
      g.explode(at, g.localPlayer.id, "red", artilleryExplosionProfile);
      shells++;
    }
    expect(shells).toBeGreaterThan(1);
    expect(shells).toBeLessThan(8);
    expect(g.moment!.sure).toBe(true);
    run(g, momentRules.groan + Math.round(plan.drop * 30) + 5);
    expect(momentDown(g)).toBe(true);
  });
  it("keeps the flag itself clear", () => {
    for (const b of plan.leaves)
      expect(Math.hypot(Math.max(0, Math.abs(b.x) - b.w / 2), Math.max(0, Math.abs(b.z) - b.d / 2))).toBeGreaterThan(2);
  });
});

describe.each([
  ["Ypres", (await loadCoopBattle("trenches", "map")).map, "blue"],
  ["Verdun", (await loadCoopBattle("verdun", "map")).map, "red"],
] as const)("the great moment of %s, a mine", (_, map, side) => {
  const plan = map.moment!;
  it("is fired from where a man can get to, warns, and digs its crater", () => {
    const g = make(map, { humanTeam: side });
    for (const team of ["blue", "red"] as const) {
      const at = chargeFor(g, team);
      expect(bodyBlocked(at.x, at.z, groundHeight(at.x, at.z, g.map), 0.4, g.map)).toBe(false);

      expect(dist(pathfind(g.map.spawn[team], at, g.map, true).at(-1)!, at)).toBeLessThan(momentRules.reach);
    }
    const p = alone(g, chargeFor(g, side)),
      heard: string[] = [];
    open(g);
    const listen = (q: Game) => {
      for (const e of q.events) if (e.type === "mine" && e.tick === q.tick) heard.push(e.phase);
    };
    run(g, plan.light * 30 + 2, { interact: true }, listen);
    expect(g.moment!.stage).toBe("lit");
    Object.assign(p, { x: map.spawn[side].x, z: map.spawn[side].z, y: 3 });
    const was = groundHeight(plan.middle.x, plan.middle.z, g.map);
    run(g, plan.fuse * 30 + 120, {}, listen);
    expect(heard).toEqual(["warning", "blow"]);
    expect(momentDown(g)).toBe(true);
    expect(groundHeight(plan.middle.x, plan.middle.z, g.map)).toBeLessThan(was - 1.5);
  });
  it("is put out where it was lit, and then waits again", () => {
    const g = make(map, { humanTeam: side === "blue" ? "red" : "blue" });
    lightMoment(g, g.players.find((q) => q.team === side)!.id, side);
    alone(g, chargeFor(g, g.localPlayer.team));
    run(g, plan.cut * 30 + 2, { interact: true });
    expect(g.moment!.stage).toBe("ready");
    run(g, plan.fuse * 30);
    expect(g.mine!.opened).toBe(0);
  });
});

describe("the powder magazine at Verdun", () => {
  it("lays the wood down round it, the same on another player's page", async () => {
    const { map } = await loadCoopBattle("verdun", "map"),
      g = make(map),
      page = make(map),
      standing = (q: Game) =>
        Object.values(q.map.destruction!.objects)
          .filter((o) => o.original.kind === "tree" && o.stage < 2 && dist(o.original, map.moment!.middle) < 30)
          .map((o) => o.id);
    alone(g, map.spawn.blue);
    const before = standing(g).length;
    expect(before).toBeGreaterThan(20);
    lightMoment(g, -1, null, 1);
    let most = 0;
    run(g, 150, {}, (q) => {
      let felled = 0;
      for (const e of q.events)
        if (e.type === "destruction" && e.tick === q.tick) {
          felled += e.change.objects.length;
          replayDestruction(page.map, readChange(JSON.parse(JSON.stringify(wireChange(e.change)))));
        }
      if (!g.mine!.opened || g.tick > g.mine!.at + 4) most = Math.max(most, felled);
    });
    expect(standing(g)).toHaveLength(0);
    expect(standing(page)).toHaveLength(0);
    // A ring at a time.
    expect(most).toBeLessThan(60);
  });
});

describe("the cliff at the Nek", async () => {
  const { map } = await loadCoopBattle("gallipoli", "map"),
    plan = map.moment!,
    foot = { x: 10, z: -71 },
    lip = { x: 12, z: -54 };
  it("shuts the way up until it comes down, and then men climb it", () => {
    const g = make(map, { humanTeam: "blue" });
    const climbs = () => {
      for (let k = 0; k < 19; k++) {
        const at = (n: number) => ({ x: 7.3 + (n / 19) * 3, z: foot.z + ((lip.z - foot.z) * n) / 19 });
        if (!walkSegment(at(k), at(k + 1), g.map)) return false;
      }
      return true;
    };
    expect(climbs()).toBe(false);
    alone(g, map.spawn.blue);
    const long = (path: { x: number; z: number }[]) => path.reduce((d, v, i) => d + (i ? dist(v, path[i - 1]) : 0), 0),
      before = pathfind(foot, lip, g.map, true);
    lightMoment(g, g.localPlayer.id, "blue", 1);
    run(g, 30 + plan.drop * 30 + 150);
    expect(momentDown(g)).toBe(true);
    const after = pathfind(foot, lip, g.map, true);
    expect(after.length).toBeGreaterThan(0);
    expect(long(after)).toBeLessThan(26);
    if (before.length) expect(long(before)).toBeGreaterThan(long(after) + 15);
    // From the gully where the attackers come up, too.
    const up = pathfind({ x: -4, z: -66 }, lip, g.map, true);
    expect(up.length).toBeGreaterThan(0);
    expect(long(up)).toBeLessThan(45);
    // Nothing is left hanging over the slope or under it.
    for (const b of g.map.boxes)
      if (dist(b, plan.middle) < 6) expect(Math.abs((b.baseY ?? 0) - groundHeight(b.x, b.z, g.map))).toBeLessThan(0.8);
  });
  it("digs the same slope on another player's page", () => {
    const g = make(map),
      page = make(map);
    alone(g, map.spawn.blue);
    lightMoment(g, -1, null, 0);
    run(g, plan.drop * 30 + 30, {}, (q) => {
      for (const e of q.events)
        if (e.type === "destruction" && e.tick === q.tick)
          replayDestruction(page.map, readChange(JSON.parse(JSON.stringify(wireChange(e.change)))));
    });
    for (let x = 0; x <= 24; x += 0.7)
      for (let z = -74; z <= -52; z += 0.7) expect(groundHeight(x, z, page.map)).toBeCloseTo(groundHeight(x, z, g.map), 5);
  });
});
