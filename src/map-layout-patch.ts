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
// Every list (flags, forward deployments, sidecar sheds, MG nests, weapon
// pickups, cover) takes the same three edits: `move` by id, `add` new ones,
// `remove` by id. Sheds and deployments have no ids of their own: they go by
// their place in the map's list ("0", "1"). A name the map no longer has is
// an error, so a stale patch fails the tests instead of silently doing
// nothing.
import { ctfLayout } from "./ctf";
import { fieldGunSites } from "./field-guns";
import { WorldCollision } from "./collision-world";
import { groundHeight, type Box, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import fortVaux from "./layouts/fort-vaux.json";
import zeppelin from "./layouts/zeppelin.json";
import training from "./layouts/training.json";
import trenches from "./layouts/trenches.json";
import stEloi from "./layouts/st-eloi.json";
import village from "./layouts/village.json";
import verdun from "./layouts/verdun.json";
import souville from "./layouts/souville.json";
import lastTrench from "./layouts/last-trench.json";
import springOffensive from "./layouts/spring-offensive.json";
import gallipoli from "./layouts/gallipoli.json";
import sawmill from "./layouts/sawmill.json";
import railhead from "./layouts/railhead.json";

type Team = "blue" | "red";
export type PatchMode = "attack" | "domination" | "ctf";
export interface PointPatch {
  x?: number;
  z?: number;
}
export interface FacingPatch extends PointPatch {
  yaw?: number;
}
export interface Point {
  x: number;
  z: number;
}
// Edits to one of the map's lists.
export interface ListEdits<Move, Add> {
  move?: Record<string, Move>;
  add?: Add[];
  remove?: string[];
}
export interface FlagAdd extends Point {
  id: string;
  name?: string;
  // Capture the flag: whose stand it is. Domination: the side holding it at the start, where the map does that.
  team?: Team;
  // Attack: the phase it opens in (one past the last starts a new phase).
  phase?: number;
}
export interface CoverPatch extends Point {
  id: string;
  kind: CoverKind;
  w: number;
  d: number;
  h: number;
}
export type CoverKind = keyof typeof coverKinds;
export interface ModePatch {
  // Objectives: in capture the flag these are the flag stands.
  flags?: ListEdits<PointPatch & { name?: string }, FlagAdd>;
  // Each side's main spawn (exactly one a side: move only).
  spawns?: Partial<Record<Team, PointPatch>>;
  // Forward deployment points, each opened by holding a flag.
  deployments?: ListEdits<PointPatch, Point & { sector: string }>;
  // Attack only: each phase's flag ids, in order, after the flag edits.
  // Every flag must be in exactly one phase.
  phases?: string[][];
  // Attack only: where a side deploys while a phase is open, by phase index;
  // null goes back to the spawn of the phase before.
  phaseSpawns?: Record<string, Partial<Record<Team, PointPatch | null>>>;
  // Capture the flag only: where each side brings an enemy flag home (one a side).
  drops?: Partial<Record<Team, PointPatch & { name?: string }>>;
  // Where each side's tanks arrive; null puts them back beside the spawn.
  tankDepots?: Partial<Record<Team, PointPatch>> | null;
  motorcycles?: ListEdits<FacingPatch, FacingPatch & Point & { team: Team }>;
  // Anti-tank field guns on a tank map, keyed by place ("0" is the first of
  // the guns the map finds for itself). Any edit fixes every gun where it stands.
  fieldGuns?: ListEdits<FacingPatch, Point & { team: Team; yaw: number }>;
  // onTop: stands on the roof over its spot rather than the ground (src/map-armoury.ts).
  nests?: ListEdits<FacingPatch & OnTop, Point & OnTop & { id: string; yaw: number }>;
  weaponPickups?: ListEdits<FacingPatch & OnTop, Point & OnTop & { id: string; team: Team; yaw: number }>;
  // Cover boxes: add new ones, remove the map's own by id (cover kinds only).
  cover?: { add?: CoverPatch[]; remove?: string[] };
}
type OnTop = { onTop?: boolean };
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
// The map's own boxes a patch may remove: loose cover, never a building's
// structure (kit pieces carry architecture or hold others up).
const removableKinds: ReadonlySet<Box["kind"]> = new Set([
  "sandbag",
  "wood",
  "barrier",
  "wire",
  "log",
  "stump",
  "rubble",
  "brush",
  "masonry",
]);
// A new flag's id: a capital letter, then up to two letters or digits.
const flagId = /^[A-Z][A-Z0-9]{0,2}$/;

// Committed patches, by battlefield id: every battlefield has a file (most
// empty), so the editor's upload only ever replaces one. A new battlefield's
// file is imported here too (map-layout-patch.test.ts checks).
export const layoutPatches: Partial<Record<MapDefinition["id"], LayoutPatch>> = Object.fromEntries(
  [
    fortVaux,
    zeppelin,
    training,
    trenches,
    stEloi,
    village,
    verdun,
    souville,
    lastTrench,
    springOffensive,
    gallipoli,
    sawmill,
    railhead,
  ].map((file) => [file.map, file as LayoutPatch]),
);

// The mode a laid-out map plays, as a patch names it.
export const patchMode = (map: Pick<MapDefinition, "offensive" | "scoring">): PatchMode =>
  map.offensive ? "attack" : map.scoring === "ctf" ? "ctf" : "domination";

/** The battlefield laid out for its mode, with its committed patch on top (or the same map when there is none). */
export function withLayoutPatch(map: MapDefinition, patches = layoutPatches): MapDefinition {
  // Hold the Line is laid out from the patched map (src/hold-line.ts holdMap).
  if (map.hold || map.mission) return map;
  const patch = patches[map.id];
  const mode = patch?.modes[patchMode(map)];
  return mode ? applyModePatch(map, mode) : map;
}

/** The anti-tank guns a tank map finds for itself (src/field-guns.ts), as the editor lists them. */
export function fieldGunsFound(map: MapDefinition): NonNullable<MapDefinition["fieldGuns"]> {
  const world = new WorldCollision(map);
  return fieldGunSites(map, (a, b) => world.ray(a, b)).map(({ team, x, z, yaw }) => ({ team, x, z, yaw }));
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
const need = (map: MapDefinition, value: unknown, what: string): number => number(map, value, what) ?? fail(map, `${what} is missing`);
const team = (map: MapDefinition, value: unknown, what: string): Team =>
  value === "blue" || value === "red" ? value : fail(map, `${what} side must be "blue" or "red"`);
function onTop(map: MapDefinition, value: unknown, what: string): boolean | undefined {
  if (value === undefined) return undefined;
  if (typeof value !== "boolean") fail(map, `${what} onTop must be true or false`);
  return value as boolean;
}
function moved<T extends Vec>(map: MapDefinition, at: T, patch: PointPatch & OnTop & { yaw?: number; name?: string }, what: string): T {
  const x = number(map, patch.x, `${what} x`),
    z = number(map, patch.z, `${what} z`),
    top = onTop(map, patch.onTop, what);
  const yaw = number(map, patch.yaw, `${what} yaw`);
  if (patch.name !== undefined && (typeof patch.name !== "string" || !patch.name.trim())) fail(map, `${what} name is empty`);
  return {
    ...at,
    ...(x !== undefined ? { x } : {}),
    ...(z !== undefined ? { z } : {}),
    ...(yaw !== undefined ? { yaw } : {}),
    ...(patch.name !== undefined ? { name: patch.name } : {}),
    ...(top !== undefined ? { onTop: top } : {}),
  };
}
// One list's move, remove and add edits; `key` names an item ("B", or its place "0").
function edit<T extends Vec, M extends PointPatch, A>(
  map: MapDefinition,
  list: readonly T[] | undefined,
  edits: ListEdits<M, A> | undefined,
  what: string,
  key: (item: T, index: number) => string,
  make: (added: A, index: number) => T,
): T[] | undefined {
  if (!edits) return list as T[] | undefined;
  const items = list ?? [],
    keys = items.map(key);
  for (const id of [...Object.keys(edits.move ?? {}), ...(edits.remove ?? [])]) if (!keys.includes(id)) fail(map, `no ${what} "${id}"`);
  for (const id of edits.remove ?? []) if (edits.move?.[id]) fail(map, `${what} "${id}" is both moved and removed`);
  const kept = items.flatMap((item, i) =>
    edits.remove?.includes(keys[i]) ? [] : [edits.move?.[keys[i]] ? moved(map, item, edits.move[keys[i]], `${what} ${keys[i]}`) : item],
  );
  return [...kept, ...(edits.add ?? []).map(make)];
}
function teams<T extends Vec>(
  map: MapDefinition,
  from: Record<Team, T> | undefined,
  patches: Partial<Record<Team, PointPatch>> | undefined,
  what: string,
): Record<Team, T> | undefined {
  if (!patches) return from;
  for (const side of Object.keys(patches)) team(map, side, what);
  if (!from) {
    // A map without one takes both sides' points whole.
    const whole = (side: Team) =>
      ({ x: need(map, patches[side]?.x, `${what} ${side} x`), z: need(map, patches[side]?.z, `${what} ${side} z`) }) as T;
    return { blue: whole("blue"), red: whole("red") };
  }
  return {
    blue: patches.blue ? moved(map, from.blue, patches.blue, `${what} blue`) : from.blue,
    red: patches.red ? moved(map, from.red, patches.red, `${what} red`) : from.red,
  };
}
const uniqueIds = (map: MapDefinition, ids: string[], what: string) => {
  const seen = new Set<string>();
  for (const id of ids) {
    if (!id) fail(map, `a ${what} has no id`);
    if (seen.has(id)) fail(map, `two ${what}s are called "${id}"`);
    seen.add(id);
  }
};

/** One mode's patch on a laid-out map: a new map object, the original untouched. */
export function applyModePatch(map: MapDefinition, patch: ModePatch): MapDefinition {
  const mode = patchMode(map),
    out: MapDefinition = { ...map };
  if (mode !== "attack" && (patch.phases || patch.phaseSpawns)) fail(map, "phases belong to the attack mode");
  if (mode !== "ctf" && patch.drops) fail(map, "drops belong to capture the flag");

  // Flags first: phases, deployments and stands follow them.
  const layout = mode === "ctf" ? (ctfLayout(map) ?? fail(map, "no capture the flag layout")) : undefined;
  const stand = new Map(layout?.pickups.map((p) => [p.id, p.team]));
  const addedPhase = new Map<string, number>();
  if (patch.flags) {
    out.sectors = edit(
      map,
      map.sectors,
      patch.flags,
      "flag",
      (s) => s.id,
      (f, i) => {
        if (typeof f.id !== "string" || !flagId.test(f.id))
          fail(map, `new flag ${i}: id "${f.id}" must be a capital letter and up to two letters or digits`);
        const x = need(map, f.x, `flag ${f.id} x`),
          z = need(map, f.z, `flag ${f.id} z`);
        if (f.name !== undefined && (typeof f.name !== "string" || !f.name.trim())) fail(map, `flag ${f.id} name is empty`);
        if (mode === "ctf") stand.set(f.id, team(map, f.team, `flag ${f.id}`));
        if (mode === "attack") {
          const phase = need(map, f.phase, `flag ${f.id} phase`);
          if (!Number.isInteger(phase) || phase < 0) fail(map, `flag ${f.id} phase must be a phase number`);
          addedPhase.set(f.id, phase);
        }
        const home = mode === "domination" && f.team ? { home: team(map, f.team, `flag ${f.id}`) } : {};
        return { id: f.id, x, z, ...(f.name ? { name: f.name } : {}), ...home };
      },
    )!;
    uniqueIds(
      map,
      out.sectors.map((s) => s.id),
      "flag",
    );
    if (!out.sectors.length) fail(map, "the map needs a flag");
  }
  const flagIds = new Set(out.sectors.map((s) => s.id));
  if (patch.flags?.remove?.length) {
    if (map.buildings?.some((b) => b.flag && !flagIds.has(b.flag)))
      out.buildings = map.buildings.map((b) => (b.flag && !flagIds.has(b.flag) ? { ...b, flag: undefined } : b));
    // A forward deployment opened by a flag that is gone goes with it.
    if (map.deployments?.some((d) => !flagIds.has(d.sector))) out.deployments = map.deployments.filter((d) => flagIds.has(d.sector));
  }

  if (patch.spawns) out.spawn = teams(map, map.spawn, patch.spawns, "spawn")!;
  if (patch.tankDepots === null) delete out.tankDepot;
  else if (patch.tankDepots) out.tankDepot = teams(map, map.tankDepot, patch.tankDepots, "tank depot");
  if (patch.deployments) {
    out.deployments = edit(
      map,
      map.deployments,
      patch.deployments,
      "deployment",
      (_, i) => String(i),
      (d) => {
        if (!flagIds.has(d.sector)) fail(map, `deployment at flag "${d.sector}": no such flag`);
        return { sector: d.sector, x: need(map, d.x, "deployment x"), z: need(map, d.z, "deployment z") };
      },
    );
    if (map.deployments?.length && patch.flags?.remove?.some((id) => map.deployments!.some((d) => d.sector === id)))
      fail(map, "edit deployments or remove their flag, not both in one patch");
  }

  if (layout && (patch.flags || patch.drops)) {
    const pickups = out.sectors.map((s) => {
      const was = layout.pickups.find((p) => p.id === s.id);
      return { id: s.id, team: stand.get(s.id)!, name: s.name ?? was?.name ?? `Flag ${s.id}`, x: s.x, z: s.z };
    });
    for (const side of ["blue", "red"] as const) if (!pickups.some((p) => p.team === side)) fail(map, `${side} needs a flag stand`);
    out.ctfLayout = { pickups, drops: teams(map, layout.drops, patch.drops, "drop")! };
    out.sectors = pickups.map(({ id, team: home, name, x, z }) => ({ id, name, x, z, home }));
  }

  if (map.offensive && (patch.flags || patch.phases || patch.phaseSpawns)) {
    const plan = map.offensive;
    let phases = plan.phases.map((p) => ({ ...p, flags: p.flags.filter((f) => flagIds.has(f)) }));
    for (const [id, phase] of addedPhase) {
      if (phase > phases.length) fail(map, `flag ${id} phase ${phase}: there are only ${phases.length} phases`);
      if (phase === phases.length) phases.push({ flags: [] });
      phases[phase] = { ...phases[phase], flags: [...phases[phase].flags, id] };
    }
    if (patch.phases) {
      const after = patch.phases.flat().slice().sort(),
        all = [...flagIds].sort();
      if (!patch.phases.length || patch.phases.some((p) => !Array.isArray(p) || !p.length)) fail(map, "every phase needs a flag");
      if (all.join() !== after.join()) fail(map, `phases must hold each flag once (${all.join(" ")})`);
      phases = patch.phases.map((flags, i) => ({ ...(phases[i] ?? {}), flags: [...flags] }));
    }
    const empty = phases.findIndex((p) => !p.flags.length);
    if (empty >= 0) fail(map, `phase ${empty} has no flags left`);
    if (patch.phaseSpawns) {
      for (const key of Object.keys(patch.phaseSpawns))
        if (!(Number.isInteger(Number(key)) && Number(key) >= 0 && Number(key) < phases.length)) fail(map, `no phase ${key}`);
      phases = phases.map((phase, i) => {
        const spawns = patch.phaseSpawns![String(i)];
        if (!spawns) return phase;
        const spawn = { ...phase.spawn };
        for (const side of ["blue", "red"] as const) {
          const at = spawns[side];
          if (at === null) delete spawn[side];
          else if (at) spawn[side] = moved(map, phase.spawn?.[side] ?? plannedFrom(map, phases, i, side), at, `phase ${i} spawn ${side}`);
        }
        return { ...phase, spawn };
      });
    }
    out.offensive = { ...plan, phases, ...(plan.held ? { held: plan.held.filter((f) => flagIds.has(f)) } : {}) };
  }

  if (patch.motorcycles)
    out.motorcycles = edit(
      map,
      map.motorcycles,
      patch.motorcycles,
      "sidecar shed",
      (_, i) => String(i),
      (m) => ({
        team: team(map, m.team, "sidecar shed"),
        x: need(map, m.x, "sidecar shed x"),
        z: need(map, m.z, "sidecar shed z"),
        yaw: number(map, m.yaw, "sidecar shed yaw") ?? 0,
      }),
    );
  if (patch.fieldGuns) {
    const own = map.fieldGuns ?? fieldGunsFound(map);
    out.fieldGuns = edit(
      map,
      own,
      patch.fieldGuns,
      "anti-tank gun",
      (_, i) => String(i),
      (f) => ({
        team: team(map, f.team, "anti-tank gun"),
        x: need(map, f.x, "anti-tank gun x"),
        z: need(map, f.z, "anti-tank gun z"),
        yaw: need(map, f.yaw, "anti-tank gun yaw"),
      }),
    );
  }
  if (patch.nests) {
    out.nests = edit(
      map,
      map.nests,
      patch.nests,
      "MG nest",
      (n) => n.id,
      (n) => ({
        id: n.id,
        x: need(map, n.x, `MG nest ${n.id} x`),
        z: need(map, n.z, `MG nest ${n.id} z`),
        yaw: need(map, n.yaw, `MG nest ${n.id} yaw`),
        ...(onTop(map, n.onTop, `MG nest ${n.id}`) ? { onTop: true } : {}),
      }),
    );
    uniqueIds(
      map,
      out.nests!.map((n) => n.id),
      "MG nest",
    );
  }
  if (patch.weaponPickups) {
    out.weaponPickups = edit(
      map,
      map.weaponPickups,
      patch.weaponPickups,
      "weapon",
      (w) => w.id,
      (w) => ({
        id: w.id,
        team: team(map, w.team, `weapon ${w.id}`),
        kind: "scoped" as const,
        x: need(map, w.x, `weapon ${w.id} x`),
        z: need(map, w.z, `weapon ${w.id} z`),
        yaw: need(map, w.yaw, `weapon ${w.id} yaw`),
        ...(onTop(map, w.onTop, `weapon ${w.id}`) ? { onTop: true } : {}),
      }),
    );
    uniqueIds(
      map,
      out.weaponPickups!.map((w) => w.id),
      "weapon",
    );
  }

  if (patch.cover) {
    const remove = new Set(patch.cover.remove ?? []);
    for (const id of remove) {
      const box = map.boxes.find((b) => b.id === id) ?? fail(map, `no cover "${id}"`);
      if (
        !removableKinds.has(box.kind) ||
        box.architecture ||
        map.boxes.some((b) => b.supports?.includes(id) || b.spanSupports?.includes(id))
      )
        fail(map, `"${id}" is part of a building or holds something up, not loose cover`);
    }
    const ids = new Set(map.boxes.map((b) => b.id).filter(Boolean));
    out.boxes = [
      ...map.boxes.filter((b) => !b.id || !remove.has(b.id)),
      ...(patch.cover.add ?? []).map((c) => {
        const id = `patch-${c.id}`;
        if (!c.id || ids.has(id)) fail(map, `cover id "${c.id}" is missing or used twice`);
        ids.add(id);
        const box = coverKinds[c.kind] ?? fail(map, `cover ${c.id} has unknown kind "${c.kind}"`);
        for (const [key, [lo, hi]] of [
          ["w", coverLimits.side],
          ["d", coverLimits.side],
          ["h", coverLimits.height],
        ] as const) {
          const v = number(map, c[key], `cover ${c.id} ${key}`);
          if (v === undefined || v < lo || v > hi) fail(map, `cover ${c.id} ${key} must be ${lo}-${hi} m`);
        }
        const x = need(map, c.x, `cover ${c.id} x`),
          z = need(map, c.z, `cover ${c.id} z`);
        // Bedded on the lowest ground under it, so no corner floats.
        const baseY = Math.min(
          ...[
            [-1, -1],
            [1, -1],
            [-1, 1],
            [1, 1],
            [0, 0],
          ].map(([sx, sz]) => groundHeight(x + (sx * c.w) / 2, z + (sz * c.d) / 2, map)),
        );
        return { ...box, id, x, z, w: c.w, d: c.d, h: c.h, baseY } as Box;
      }),
    ];
  }
  return out;
}
function plannedFrom(map: MapDefinition, phases: NonNullable<MapDefinition["offensive"]>["phases"], phase: number, side: Team): Vec {
  for (let i = phase; i >= 0; i--) {
    const at = phases[i].spawn?.[side];
    if (at) return at;
  }
  return map.spawn[side];
}
