// Layout patches: small data files that move a battlefield's objectives and
// add cover on top of the map its code builds (the map editor writes them).
//
// The code still builds everything about a map: ground, trenches, rivers,
// buildings. A patch only overrides the numbers the game reads after that:
// where each flag, spawn, CTF stand, vehicle and fixed gun stands, which
// flags open in which attack phase, and extra cover boxes. One file per
// battlefield, src/layouts/<id>.json, with a section for each mode the map
// plays ("attack", "domination", "ctf"), registered in `layoutPatches` below.
//
// A patch names what it moves by id (flag "B", nest "mill-nest", drop
// "blue"); a name the map no longer has is an error, so a stale patch fails
// the tests instead of silently doing nothing.
import { ctfLayout } from "./ctf";
import { groundHeight, type Box, type MapDefinition, type Vec } from "./map";

type Team = "blue" | "red";
export type PatchMode = "attack" | "domination" | "ctf";
export interface PointPatch { x?: number; z?: number }
export interface FacingPatch extends PointPatch { yaw?: number }
export interface CoverPatch {
  id: string;
  kind: CoverKind;
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
}
export type CoverKind = keyof typeof coverKinds;
export interface ModePatch {
  // Objectives by id: in capture the flag these are the flag stands.
  flags?: Record<string, PointPatch & { name?: string }>;
  // Each side's main spawn.
  spawns?: Partial<Record<Team, PointPatch>>;
  // Attack only: each phase's flag ids, in order. Every flag the plan had
  // must still be in exactly one phase.
  phases?: string[][];
  // Attack only: where a side deploys while a phase is open, by phase index.
  phaseSpawns?: Record<string, Partial<Record<Team, PointPatch>>>;
  // Capture the flag only: where each side brings an enemy flag home.
  drops?: Partial<Record<Team, PointPatch & { name?: string }>>;
  tankDepots?: Partial<Record<Team, PointPatch>>;
  // Sidecar sheds by their place in the map's list ("0", "1").
  motorcycles?: Record<string, FacingPatch>;
  nests?: Record<string, FacingPatch>;
  weaponPickups?: Record<string, FacingPatch>;
  cover?: CoverPatch[];
}
export interface LayoutPatch {
  version: 1;
  map: MapDefinition["id"];
  modes: Partial<Record<PatchMode, ModePatch>>;
}

// What the editor's cover tools place, and the box each becomes.
export const coverKinds = {
  sandbag: { kind: "sandbag" },
  crate: { kind: "wood", farmProp: "crate" },
  barrier: { kind: "barrier" },
  wall: { kind: "masonry" },
  timber: { kind: "wood" },
} as const satisfies Record<string, Pick<Box, "kind" | "farmProp">>;
// The sizes a cover box may take, in metres.
export const coverLimits = { side: [0.3, 12], height: [0.3, 3] } as const;

// Committed patches, by battlefield id. A file in src/layouts/ must be
// imported here too (map-layout-patch.test.ts checks).
export const layoutPatches: Partial<Record<MapDefinition["id"], LayoutPatch>> = {};

// The mode a laid-out map plays, as a patch names it.
export const patchMode = (map: Pick<MapDefinition, "offensive" | "scoring">): PatchMode =>
  map.offensive ? "attack" : map.scoring === "ctf" ? "ctf" : "domination";

/** The battlefield laid out for its mode, with its committed patch on top (or the same map when there is none). */
export function withLayoutPatch(map: MapDefinition, patches = layoutPatches): MapDefinition {
  const patch = patches[map.id];
  const mode = patch?.modes[patchMode(map)];
  return mode ? applyModePatch(map, mode) : map;
}

class PatchError extends Error {}
const fail = (map: MapDefinition, what: string): never => {
  throw new PatchError(`Layout patch for ${map.id} (${patchMode(map)}): ${what}`);
};
function number(map: MapDefinition, value: unknown, what: string): number | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "number" || !Number.isFinite(value)) fail(map, `${what} is not a number`);
  return value as number;
}
function moved<T extends Vec>(map: MapDefinition, at: T, patch: PointPatch & { yaw?: number; name?: string }, what: string): T {
  const x = number(map, patch.x, `${what} x`), z = number(map, patch.z, `${what} z`);
  const yaw = number(map, patch.yaw, `${what} yaw`);
  if (patch.name !== undefined && (typeof patch.name !== "string" || !patch.name.trim())) fail(map, `${what} name is empty`);
  return {
    ...at,
    ...(x !== undefined ? { x } : {}),
    ...(z !== undefined ? { z } : {}),
    ...(yaw !== undefined ? { yaw } : {}),
    ...(patch.name !== undefined ? { name: patch.name } : {}),
  };
}
function byId<T extends { id: string } & Vec>(map: MapDefinition, list: readonly T[] | undefined, patches: Record<string, FacingPatch> | undefined, what: string): T[] | undefined {
  if (!patches) return list as T[] | undefined;
  for (const id of Object.keys(patches)) if (!list?.some((item) => item.id === id)) fail(map, `no ${what} "${id}"`);
  return list!.map((item) => (patches[item.id] ? moved(map, item, patches[item.id], `${what} ${item.id}`) : item));
}
function teams<T extends Vec>(map: MapDefinition, from: Record<Team, T> | undefined, patches: Partial<Record<Team, PointPatch>> | undefined, what: string): Record<Team, T> | undefined {
  if (!patches) return from;
  for (const team of Object.keys(patches)) if (team !== "blue" && team !== "red") fail(map, `${what} "${team}" is not a side`);
  if (!from) return fail(map, `this map has no ${what}`);
  return {
    blue: patches.blue ? moved(map, from.blue, patches.blue, `${what} blue`) : from.blue,
    red: patches.red ? moved(map, from.red, patches.red, `${what} red`) : from.red,
  };
}

/** One mode's patch on a laid-out map: a new map object, the original untouched. */
export function applyModePatch(map: MapDefinition, patch: ModePatch): MapDefinition {
  const mode = patchMode(map), out: MapDefinition = { ...map };
  if (mode !== "attack" && (patch.phases || patch.phaseSpawns)) fail(map, "phases belong to the attack mode");
  if (mode !== "ctf" && patch.drops) fail(map, "drops belong to capture the flag");

  if (patch.flags) {
    for (const id of Object.keys(patch.flags)) if (!map.sectors.some((s) => s.id === id)) fail(map, `no flag "${id}"`);
    out.sectors = map.sectors.map((s) => (patch.flags![s.id] ? moved(map, s, patch.flags![s.id], `flag ${s.id}`) : s));
  }
  if (patch.spawns) out.spawn = teams(map, map.spawn, patch.spawns, "spawn")!;
  if (patch.tankDepots) out.tankDepot = teams(map, map.tankDepot, patch.tankDepots, "tank depot");

  if (mode === "ctf" && (patch.flags || patch.drops)) {
    const layout = ctfLayout(map) ?? fail(map, "no capture the flag layout");
    const pickups = layout.pickups.map((p) => {
      const s = out.sectors.find((sector) => sector.id === p.id)!;
      return { ...p, x: s.x, z: s.z, name: s.name ?? p.name };
    });
    out.ctfLayout = { pickups, drops: teams(map, layout.drops, patch.drops, "drop")! };
  }

  if (map.offensive && (patch.phases || patch.phaseSpawns)) {
    const plan = map.offensive;
    let phases = plan.phases;
    if (patch.phases) {
      const before = plan.phases.flatMap((p) => p.flags).sort(), after = patch.phases.flat().slice().sort();
      if (!patch.phases.length || patch.phases.some((p) => !Array.isArray(p) || !p.length)) fail(map, "every phase needs a flag");
      if (before.join() !== after.join()) fail(map, `phases must hold each flag once (${before.join(" ")})`);
      phases = patch.phases.map((flags, i) => ({ ...(plan.phases[i] ?? {}), flags: [...flags] }));
    }
    if (patch.phaseSpawns) {
      phases = phases.map((phase, i) => {
        const spawns = patch.phaseSpawns![String(i)];
        if (!spawns) return phase;
        const spawn = { ...phase.spawn };
        for (const team of ["blue", "red"] as const) {
          const at = spawns[team];
          if (!at) continue;
          spawn[team] = moved(map, phase.spawn?.[team] ?? plannedFrom(map, phases, i, team), at, `phase ${i} spawn ${team}`);
        }
        return { ...phase, spawn };
      });
      for (const key of Object.keys(patch.phaseSpawns)) if (!(Number(key) >= 0 && Number(key) < phases.length && Number.isInteger(Number(key)))) fail(map, `no phase ${key}`);
    }
    out.offensive = { ...plan, phases };
  }

  if (patch.motorcycles) {
    const sheds = map.motorcycles ?? [];
    for (const key of Object.keys(patch.motorcycles)) if (!sheds[Number(key)] || !Number.isInteger(Number(key))) fail(map, `no sidecar shed ${key}`);
    out.motorcycles = sheds.map((shed, i) => (patch.motorcycles![String(i)] ? moved(map, shed, patch.motorcycles![String(i)], `sidecar ${i}`) : shed));
  }
  if (patch.nests) out.nests = byId(map, map.nests, patch.nests, "MG nest");
  if (patch.weaponPickups) out.weaponPickups = byId(map, map.weaponPickups, patch.weaponPickups, "weapon");

  if (patch.cover?.length) {
    const ids = new Set(map.boxes.map((b) => b.id).filter(Boolean));
    out.boxes = [...map.boxes, ...patch.cover.map((c) => {
      const id = `patch-${c.id}`;
      if (!c.id || ids.has(id)) fail(map, `cover id "${c.id}" is missing or used twice`);
      ids.add(id);
      const box = coverKinds[c.kind] ?? fail(map, `cover ${c.id} has unknown kind "${c.kind}"`);
      for (const [key, [lo, hi]] of [["w", coverLimits.side], ["d", coverLimits.side], ["h", coverLimits.height]] as const) {
        const v = number(map, c[key], `cover ${c.id} ${key}`);
        if (v === undefined || v < lo || v > hi) fail(map, `cover ${c.id} ${key} must be ${lo}-${hi} m`);
      }
      const x = number(map, c.x, `cover ${c.id} x`) ?? fail(map, `cover ${c.id} has no x`);
      const z = number(map, c.z, `cover ${c.id} z`) ?? fail(map, `cover ${c.id} has no z`);
      // Bedded on the lowest ground under it, so no corner floats.
      const baseY = Math.min(...[[-1, -1], [1, -1], [-1, 1], [1, 1], [0, 0]].map(([sx, sz]) => groundHeight(x + sx * c.w / 2, z + sz * c.d / 2, map)));
      return { ...box, id, x, z, w: c.w, d: c.d, h: c.h, baseY } as Box;
    })];
  }
  return out;
}
function plannedFrom(map: MapDefinition, phases: NonNullable<MapDefinition["offensive"]>["phases"], phase: number, team: Team): Vec {
  for (let i = phase; i >= 0; i--) {
    const at = phases[i].spawn?.[team];
    if (at) return at;
  }
  return map.spawn[team];
}
