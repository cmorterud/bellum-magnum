import { describe, expect, it } from "vitest";
import { artilleryTargetReason } from "./artillery";
import { botArtilleryTarget } from "./bot-guns";
import { footSurface } from "./foot-surface";
import { grenadeExplosionProfile } from "./destruction";
import { flagContains } from "./domination";
import { fortLevel, fortLevels, inFortRect } from "./fort-plan";
import { roofHoles, roofHeight } from "./fort-roof";
import { fortVauxMap, fortVaultHeight } from "./fort-vaux-map";
import { bodyBlocked, supportHeight, walkSegment } from "./map";
import { Game } from "./simulation";
import { resolveTeamSize } from "./combat-rules";
import { WorldCollision } from "./collision-world";
import { pathfind } from "./navigation";
import { idle } from "./command";
import { dominationMap } from "./offensive";
import type { V3 } from "./engine/vec";

const { cistern: low, gallery, roof: top } = fortLevels;
const fort = fortVauxMap.fort!;
const match = (map = fortVauxMap, bots = false) =>
  new Game(new WorldCollision(map), bots, 3600, 12345, undefined, { map, ambientArtillery: true, humanPlayerIds: [] });
const flag = (id: string) => fortVauxMap.sectors.find((s) => s.id === id)! as V3 & { id: string; name: string };
const walk = (from: { x: number; z: number; y?: number }, to: { x: number; z: number; y?: number }) => {
  const path = pathfind(from, to, fortVauxMap);
  if (!path.length) return Infinity;
  let at = from,
    length = 0;
  for (const next of [...path, to]) {
    length += Math.hypot(next.x - at.x, (next.y ?? 0) - (at.y ?? 0), next.z - at.z);
    at = next;
  }
  return length;
};

describe("Fort Vaux on three levels", () => {
  it("starts twelve French and twelve Germans, the Germans on the roof and the French in the yard", () => {
    const g = match(fortVauxMap, true);
    expect(g.offensive?.attacker).toBe("red");
    expect(g.teamSize).toBe(12);
    expect(resolveTeamSize(fortVauxMap, 16)).toBe(16);
    expect(g.players.filter((p) => p.faction === "french")).toHaveLength(12);
    expect(g.sectors.map((s) => [s.id, s.name, fortLevel(s.y!)])).toEqual([
      ["A", "Observation dome", "roof"],
      ["B", "Gun turret", "roof"],
      ["C", "Barracks", "gallery"],
      ["D", "East casemate", "gallery"],
      ["E", "Cistern", "cistern"],
    ]);
    for (const p of g.players) {
      expect(bodyBlocked(p.x, p.z, p.y, 0.6, g.map)).toBe(false);
      expect(fortLevel(p.y)).toBe(p.team === "red" ? "roof" : "gallery");
      if (p.team === "blue") expect(inFortRect(p, fort.yard)).toBe(true);
    }
  });

  it("starts domination in the two entries", () => {
    const g = match(dominationMap(fortVauxMap), true);
    for (const p of g.players) {
      expect(bodyBlocked(p.x, p.z, p.y, 0.6, g.map)).toBe(false);
      expect(inFortRect(p, fort.rooms.find((r) => r.id === (p.team === "blue" ? "rear" : "breach"))!)).toBe(true);
    }
  });

  it("leads from every spawn to every flag, down as well as up", () => {
    const g = match();
    const spawns = [
      fortVauxMap.spawn.blue,
      fortVauxMap.spawn.red,
      ...fortVauxMap.offensive!.phases.flatMap((p) => Object.values(p.spawn ?? {})),
    ];
    for (const s of g.sectors) {
      expect(flagContains(g, { x: s.x, z: s.z, y: s.y! }, s)).toBe(true);
      // Never from the floor above or below it.
      for (const y of [low, gallery, top]) if (Math.abs(y - s.y!) > 1) expect(flagContains(g, { x: s.x, z: s.z, y }, s)).toBe(false);
      for (const from of spawns) expect(walk(from, s), `to ${s.name}`).toBeLessThan(130);
      for (const to of g.sectors) if (to !== s) expect(walk(s, to), `${s.name} to ${to.name}`).toBeLessThan(150);
    }
  });

  it("has steps a man walks both ways, on all nine stairs", () => {
    expect(fort.stairs).toHaveLength(9);
    for (const s of fort.stairs) {
      const middle = s.axis === "x" ? (s.z0 + s.z1) / 2 : (s.x0 + s.x1) / 2,
        at = (along: number, y: number) => (s.axis === "x" ? { x: along, z: middle, y } : { x: middle, z: along, y });
      const end = s.axis === "x" ? (s.dir > 0 ? s.x1 : s.x0) : s.dir > 0 ? s.z1 : s.z0;
      const foot = at(s.foot - s.dir * 0.6, s.base),
        head = at(end + s.dir * 0.6, s.base === low ? gallery : top);
      expect(walkSegment(foot, head, fortVauxMap), `up ${s.id}`).toBe(true);
      expect(walkSegment(head, foot, fortVauxMap), `down ${s.id}`).toBe(true);
    }
  });

  it("crosses the galleries by the middle, the service passage and the yard", () => {
    const at = ([x, z]: number[]) => ({ x, z, y: gallery });
    for (const way of [
      [
        [-52, -4],
        [-52, -11],
        [-48, -11],
        [-48, -17],
        [-26, -17],
        [-26, -19],
        [-18, -19],
        [-18, -16],
        [0, -16],
        [0, -5],
      ],
      [
        [-29, 3],
        [-29, 18.6],
        [29, 18.6],
        [29, 3],
      ],
      [
        [0, -16],
        [0, -4],
        [3.4, -3],
        [3.4, 3],
        [0, 4],
        [0, 19],
      ],
    ].map((points) => points.map(at)))
      for (let i = 1; i < way.length; i++)
        expect(walkSegment(way[i - 1], way[i], fortVauxMap), `${JSON.stringify(way[i - 1])} to ${JSON.stringify(way[i])}`).toBe(true);
  });

  it("roofs the galleries over, and opens the yard and the shafts to the sky", () => {
    const g = match(),
      covered = (x: number, z: number, from: number) => g.collision.ray({ x, y: from + 2, z }, { x, y: top + 3, z }) < 1;
    expect(covered(0, -1, gallery)).toBe(true);
    expect(covered(0, -16, gallery)).toBe(true);
    expect(covered(0, 0.5, low)).toBe(true);
    expect(covered(0, 19, gallery)).toBe(false);
    for (const s of fort.stairs.filter((q) => q.base === gallery && q.rubble))
      expect(covered((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2, gallery + 3)).toBe(false);
  });

  it("digs shell holes into the roof that a man can walk out of any way he likes", () => {
    const g = match(),
      p = g.localPlayer;
    for (const h of roofHoles.filter((q) => q.x > 0)) {
      expect(roofHeight(h.x, h.z)).toBeLessThan(top - 0.6);
      expect(supportHeight(h.x, h.z, fortVauxMap, top + 0.2)).toBeCloseTo(roofHeight(h.x, h.z), 3);
      for (let k = 0; k < 8; k++) {
        const yaw = (k / 8) * Math.PI * 2;
        Object.assign(p, { x: h.x, z: h.z, y: roofHeight(h.x, h.z), vx: 0, vz: 0, yaw, hp: 100, hop: undefined, mantle: undefined });
        let out = 0;
        for (let i = 0; i < 90; i++) {
          g.step({ ...idle(), z: -1, yaw });
          out = Math.max(out, Math.hypot(p.x - h.x, p.z - h.z));
        }
        expect(out, `${h.x}, ${h.z} towards ${k * 45}`).toBeGreaterThan(h.radius);
      }
    }
  });

  it("gives each door of the Cistern a pier and matching cover", () => {
    const room = fort.lowRooms.find((r) => r.id === "cistern")!;
    expect(flag("E")).toMatchObject({ x: 0, z: 0, y: low });
    const added = fortVauxMap.boxes.filter((b) => /^fort-(pier-|cistern-barricade|crate-cistern-)/.test(b.id ?? ""));
    expect(added).toHaveLength(6);
    // Whatever stands on one side stands mirrored through the flag on the other.
    for (const b of added) {
      expect(
        added.some((q) => q !== b && Math.abs(q.x + b.x) < 1e-9 && Math.abs(q.z + b.z) < 1e-9 && q.w === b.w && q.d === b.d && q.h === b.h),
        `${b.id} has a twin`,
      ).toBe(true);
      expect(inFortRect(b, room)).toBe(true);
    }
    for (const pier of added.filter((b) => b.id!.startsWith("fort-pier-")))
      expect((pier.baseY ?? 0) + pier.h).toBeGreaterThanOrEqual(fortVaultHeight((pier.z - room.z0) / (room.z1 - room.z0)));
    // Nobody stepping through one door is in view of the other.
    const collision = new WorldCollision(fortVauxMap);
    for (const y of [0.6, 1.25, 1.7]) expect(collision.ray({ x: -8.5, y, z: -3.3 }, { x: 8.5, y, z: 3.3 })).toBeLessThan(1);
  });
});

it("keeps artillery disabled even when explicitly requested or when ambient shells are enabled by the caller", () => {
  const g = match();
  const p = g.players[0],
    target = { x: -25, z: 0, area: true as const };
  expect(g.artillery.enabled).toBe(false);
  expect(g.artillery.ambient.enabled).toBe(false);
  for (let i = 0; i < 2400; i++) {
    g.step(i % 30 === 0 ? { ...idle(), artillery: target } : idle());
    expect(g.events.some((e) => e.type === "artilleryCall" || e.type === "artilleryImpact")).toBe(false);
  }
  expect(artilleryTargetReason(g, p, target)).toBeTruthy();
  expect(botArtilleryTarget(g, p)).toBeNull();
  expect(g.artillery.missions).toHaveLength(0);
  expect(g.artillery.shells).toHaveLength(0);
});

it("breaks timber cover with grenades and preserves the fort shell, walkway and footing", () => {
  const g = match();
  const barricade = g.map.boxes.find((b) => b.id === "fort-cistern-barricade")!;
  g.explode({ x: barricade.x, y: 0.5, z: barricade.z - 0.25 }, -1, null, grenadeExplosionProfile);
  expect(g.map.boxes.some((b) => b.id === barricade.id)).toBe(false);
  expect(g.map.boxes.filter((b) => b.kind === "bunker")).toHaveLength(fortVauxMap.boxes.filter((b) => b.kind === "bunker").length);
  expect(supportHeight(7, 5.7, g.map, 0.23)).toBeCloseTo(0.18);
  expect(footSurface({ x: 0, z: 0, y: 0 }, g.map, [])).toBe("splash");
  expect(footSurface({ x: 7, z: 5.7, y: 0.18 }, g.map, [])).toBe("concrete");
  expect(footSurface({ x: -29, z: 0, y: gallery }, g.map, [])).toBe("wood");
  expect(footSurface({ x: 0, z: 0, y: gallery }, g.map, [])).toBe("concrete");
  expect(footSurface({ x: 0, z: 0, y: top }, g.map, [])).toBe("mud");
});
