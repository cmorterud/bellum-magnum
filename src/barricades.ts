// Sandbag walls across the galleries of Fort Vaux, with a slit to shoot
// through. The garrison puts them up and puts them back up; a grenade, a
// charge or a man pulling at the bags brings one down. Never every way to a
// flag is shut: each group keeps at least one open, so there is always a
// longer way round.
import { addDestructible, setCoverDamage, type CoverShape, type DestructionChange } from "./destruction";
import { fortLevels } from "./fort-plan";
import type { Box } from "./map";
import type { V3, Vec } from "./engine/vec";
import type { Command } from "./command";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";

export interface BarricadeSpot extends V3 {
  id: string;
  /** The flag it covers; at most `barricadeRules.most` of a group stand at once. */
  flag: string;
  /** Which way men walk through it, and how wide the gallery is. */
  axis: "x" | "z";
  width: number;
  /** Up already when an attack opens. */
  ready?: true;
}
export const barricadeRules = {
  most: { C: 2, D: 2, E: 1 } as Record<string, number>,
  thickness: 0.55,
  // The slit runs between these heights, round a standing man's rifle.
  slitFrom: 1.2,
  slitTo: 1.62,
  height: 2.05,
  // Two pieces; a grenade near either takes both.
  hp: 90,
  // Seconds to build one, and to pull one down.
  build: 5,
  clear: 6,
  reach: 1.9,
  // Seconds before the same gallery can be shut again.
  again: 20,
};
const { gallery, cistern: low } = fortLevels;
export const barricadeSpots: BarricadeSpot[] = [
  { id: "c-entry", flag: "C", axis: "x", x: -39.5, y: gallery, z: 0, width: 4, ready: true },
  { id: "c-middle", flag: "C", axis: "x", x: -12, y: gallery, z: 3, width: 4, ready: true },
  { id: "c-yard", flag: "C", axis: "z", x: -29, y: gallery, z: 11, width: 3.5 },
  { id: "d-entry", flag: "D", axis: "x", x: 39.5, y: gallery, z: 0, width: 4, ready: true },
  { id: "d-middle", flag: "D", axis: "x", x: 12, y: gallery, z: -3, width: 4 },
  { id: "d-yard", flag: "D", axis: "z", x: 29, y: gallery, z: 11, width: 3.5, ready: true },
  { id: "e-west", flag: "E", axis: "x", x: -8.8, y: low, z: -3.3, width: 2.2 },
  { id: "e-east", flag: "E", axis: "x", x: 8.8, y: low, z: 3.3, width: 2.2 },
];

export interface BarricadeState {
  /** How many times each has been built, for the ids of its boxes, which of those came down last, and when. */
  built: Record<string, number>;
  down: Record<string, number>;
  fell: Record<string, number>;
}
export const createBarricades = (map: { fort?: unknown }): BarricadeState | undefined =>
  map.fort ? { built: {}, down: {}, fell: {} } : undefined;
export type BarricadeEvent = { type: "barricade"; actor: number; phase: "up" | "down"; at: V3 };

const prefix = (id: string) => `barricade-${id}-`;
export const isBarricade = (b: Pick<Box, "id">) => !!b.id?.startsWith("barricade-");
const pieces = (g: Pick<Game, "map" | "barricades">, s: BarricadeSpot) =>
  ["low", "top"].map((part) => g.map.destruction?.objects[`${prefix(s.id)}${g.barricades?.built[s.id] ?? 0}-${part}`]);
/** Whether its wall is whole enough to stop a man. */
export const stands = (g: Pick<Game, "map" | "barricades">, s: BarricadeSpot) =>
  !!g.barricades?.built[s.id] && g.barricades.down[s.id] !== g.barricades.built[s.id] && pieces(g, s).every((o) => !!o && o.stage < 2);

/** The garrison: the defender of an attack, or either side in domination. */
export const mayBuild = (g: Pick<Game, "offensive">, team: Team) => !g.offensive || g.offensive.defender === team;

/** Why a man of this side can't shut a gallery now, or nothing when he can. */
export function buildTrouble(g: Game, team: Team, s: BarricadeSpot): string | undefined {
  const b = g.barricades;
  if (!b || !mayBuild(g, team)) return "Not yours to build";
  if (stands(g, s)) return "Standing";
  const group = g.map.fort!.barricades.filter((q) => q.flag === s.flag);
  if (group.filter((q) => stands(g, q)).length >= barricadeRules.most[s.flag]) return "Leave one way open";
  if (g.tick < (b.fell[s.id] ?? -1e9) + barricadeRules.again * 30) return "Too soon";
  const [half, across] = [barricadeRules.thickness / 2 + 0.45, s.width / 2 + 0.3],
    [w, d] = s.axis === "x" ? [half, across] : [across, half];
  if (g.players.some((q) => q.hp > 0 && Math.abs(q.y - s.y) < 1.5 && Math.abs(q.x - s.x) < w && Math.abs(q.z - s.z) < d))
    return "A man is in the way";
  return undefined;
}

export type BarricadeWork = { spot: BarricadeSpot; work: "build" | "clear"; trouble?: string };
/** The barricade a man stands at, and what he can do to it. */
export function barricadeAt(g: Game, p: Pick<Soldier, "x" | "z" | "y" | "team" | "hp" | "downed">): BarricadeWork | undefined {
  if (!g.barricades || p.hp <= 0 || p.downed) return undefined;
  for (const spot of g.map.fort!.barricades) {
    if (Math.abs(p.y - spot.y) > 1) continue;
    const along = Math.abs(spot.axis === "x" ? p.x - spot.x : p.z - spot.z),
      across = Math.abs(spot.axis === "x" ? p.z - spot.z : p.x - spot.x);
    if (along > barricadeRules.reach || across > spot.width / 2) continue;
    if (stands(g, spot)) return { spot, work: "clear" };
    if (mayBuild(g, p.team)) return { spot, work: "build", trouble: buildTrouble(g, p.team, spot) };
  }
  return undefined;
}

function boxesOf(s: BarricadeSpot, n: number): Box[] {
  const r = barricadeRules,
    [w, d] = s.axis === "x" ? [r.thickness, s.width] : [s.width, r.thickness];
  const piece = (part: string, from: number, to: number): Box => ({
    id: `${prefix(s.id)}${n}-${part}`,
    kind: "sandbag",
    x: s.x,
    z: s.z,
    w,
    d,
    h: to - from,
    baseY: s.y + from,
  });
  return [piece("low", 0, r.slitFrom), piece("top", r.slitTo, r.height)];
}
function changed(g: Game, s: BarricadeSpot, kind: string, objects: DestructionChange["objects"], shapes?: CoverShape[]) {
  const state = g.map.destruction!;
  state.revision++;
  return {
    revision: state.revision,
    kind,
    at: { x: s.x, y: s.y, z: s.z },
    crater: null,
    terrain: [],
    objects,
    patches: [],
    ...(shapes ? { shapes } : {}),
  } satisfies DestructionChange;
}
export function raiseBarricade(g: Game, s: BarricadeSpot, actor: number) {
  const b = g.barricades!,
    { hp } = barricadeRules,
    n = (b.built[s.id] = (b.built[s.id] ?? 0) + 1);
  const boxes = boxesOf(s, n);
  for (const original of boxes) {
    addDestructible(g.map.destruction!, { id: original.id!, original, hp, maxHp: hp, stage: 0, lining: false });
    g.map.boxes.push({ ...original });
  }
  const change = changed(
    g,
    s,
    "barricade",
    boxes.map((q) => ({ id: q.id!, hp, stage: 0 })),
    boxes.map((q) => ({ id: q.id!, kind: q.kind, x: q.x, z: q.z, w: q.w, d: q.d, h: q.h, baseY: q.baseY, maxHp: hp })),
  );
  g.applyDestruction(actor, change);
  g.emit({ type: "barricade", actor, phase: "up", at: { x: s.x, y: s.y + 1, z: s.z } });
}
/** Brings down whatever is left of one. */
export function dropBarricade(g: Game, s: BarricadeSpot, actor: number) {
  const objects = pieces(g, s)
    .filter((o) => !!o && o.stage < 2)
    .map((o) => ({ id: o!.id, hp: 0, stage: 2 }));
  if (objects.length) {
    for (const o of objects) setCoverDamage(g.map, g.map.destruction!.objects[o.id], o);
    g.applyDestruction(actor, changed(g, s, "barricade", objects));
  }
  const b = g.barricades!;
  b.fell[s.id] = g.tick;
  b.down[s.id] = b.built[s.id];
  g.emit({ type: "barricade", actor, phase: "down", at: { x: s.x, y: s.y + 1, z: s.z } });
}

/** A man holding Interact at one builds it or pulls it down. Whether that is what he is busy with. */
export function workBarricade(g: Game, p: Soldier, c: Command): boolean {
  if (!g.barricades) return false;
  const at = c.interact && !p.mantle && !p.melee ? barricadeAt(g, p) : undefined;
  if (!at || at.trouble) {
    // A charge is worked with the same hands, and it says itself when he has stopped (src/moments.ts).
    if (!g.moment) p.bagging = undefined;
    return false;
  }
  p.bagging = (p.bagging ?? 0) + 1;
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = false;
  if (p.bagging < barricadeRules[at.work] * 30) return true;
  p.bagging = undefined;
  if (at.work === "build") raiseBarricade(g, at.spot, p.id);
  else dropBarricade(g, at.spot, p.id);
  return true;
}
/** Once a tick: a wall that has lost one of its two pieces comes down. */
export function advanceBarricades(g: Game) {
  if (!g.barricades || g.tick % 3) return;
  // The garrison has had days to get ready: an attack finds these up.
  if (g.tick === 3 && g.offensive) for (const s of g.map.fort!.barricades) if (s.ready) raiseBarricade(g, s, -1);
  for (const s of g.map.fort!.barricades) {
    const n = g.barricades.built[s.id];
    if (n && g.barricades.down[s.id] !== n && !stands(g, s)) dropBarricade(g, s, -1);
  }
}

/** Those worth shutting now: round a flag his side holds and still fights for. */
export function wantedBarricades(g: Game, team: Team): BarricadeSpot[] {
  if (!g.barricades || !mayBuild(g, team)) return [];
  const o = g.offensive;
  return g.map.fort!.barricades.filter((s) => {
    const i = g.sectors.findIndex((q) => q.id === s.flag);
    if (i < 0 || (g.sectors[i].owner !== team && !(o && g.sectors[i].owner === null))) return false;
    if (o && !g.map.offensive!.phases[o.phase]?.flags.includes(s.flag)) return false;
    return !buildTrouble(g, team, s);
  });
}
export const spotEnds = (s: BarricadeSpot): [Vec, Vec] => {
  const off = barricadeRules.reach - 0.5;
  return s.axis === "x"
    ? [
        { x: s.x - off, z: s.z, y: s.y },
        { x: s.x + off, z: s.z, y: s.y },
      ]
    : [
        { x: s.x, z: s.z - off, y: s.y },
        { x: s.x, z: s.z + off, y: s.y },
      ];
};
