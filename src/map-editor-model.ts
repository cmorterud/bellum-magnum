// The map editor's model: what it shows for a battlefield mode and how each
// edit changes that mode's layout patch (src/map-layout-patch.ts). The page
// (src/map-editor-page.ts) only draws these items and calls these edits.
//
// The base map is the code's own layout (no committed patch); the draft is
// the patch being edited. Every edit returns a new draft and is refused
// with a reason when the game would refuse the result.
import { ctfLayout } from "./ctf";
import type { Box, MapDefinition } from "./map";
import { supportsTanks } from "./tanks";
import {
  applyModePatch,
  coverKinds,
  fieldGunsFound,
  patchMode,
  type CoverKind,
  type LayoutPatch,
  type ModePatch,
  type PatchMode,
} from "./map-layout-patch";

export type Team = "blue" | "red";
export type ItemList =
  | "flags"
  | "drops"
  | "spawns"
  | "phaseSpawns"
  | "tankDepots"
  | "motorcycles"
  | "fieldGuns"
  | "nests"
  | "weaponPickups"
  | "cover"
  | "mapCover";
export interface EditorItem {
  list: ItemList;
  // Which one: a flag or gun id, a side, "<phase>:<side>", "m<i>" for the
  // map's own sidecar shed i, "a<j>" for the patch's added one j.
  key: string;
  label: string;
  x: number;
  z: number;
  team?: Team;
  yaw?: number;
  name?: string;
  phase?: number;
  // MG nests and waiting weapons: standing on the roof over the spot.
  onTop?: boolean;
  // Cover: its kind and size.
  kind?: string;
  w?: number;
  d?: number;
  h?: number;
  // Added by the patch (its own entry changes) rather than the map's code.
  added: boolean;
  removable: boolean;
}
// The tools that place something new.
export type AddTool = "flag" | "stand" | "sidecar" | "atgun" | "nest" | "rifle" | "depot" | CoverKind;
export const coverSizes: Record<CoverKind, { w: number; d: number; h: number }> = {
  sandbag: { w: 2.6, d: 0.9, h: 0.95 },
  crate: { w: 1.1, d: 0.9, h: 0.9 },
  barrier: { w: 3, d: 0.6, h: 1.2 },
  wall: { w: 4, d: 0.5, h: 1.8 },
  timber: { w: 3, d: 0.4, h: 1.1 },
};
// The map's own boxes the editor offers to delete: loose cover with an id.
const looseKinds: ReadonlySet<Box["kind"]> = new Set(["sandbag", "wood", "barrier", "wire", "log", "stump", "rubble", "brush", "masonry"]);
export const looseCover = (map: MapDefinition, box: Box) =>
  !!box.id &&
  looseKinds.has(box.kind) &&
  !box.architecture &&
  !box.id.startsWith("patch-") &&
  !map.boxes.some((b) => b.supports?.includes(box.id!) || b.spanSupports?.includes(box.id!));

export type Edit = { draft: ModePatch } | { error: string };
const clone = <T>(v: T): T => structuredClone(v);
const round = (v: number) => Math.round(v * 2) / 2;

/** The draft laid on the base map, or the game's refusal. */
export function laidOut(base: MapDefinition, draft: ModePatch): { map: MapDefinition } | { error: string } {
  try {
    return { map: applyModePatch(base, draft) };
  } catch (e) {
    return { error: (e as Error).message.replace(/^Layout patch for [^:]+: /, "") };
  }
}

/** Everything the editor draws and lets the person pick, from the draft laid on the base map. */
export function editorItems(base: MapDefinition, draft: ModePatch, map = applyModePatch(base, draft)): EditorItem[] {
  const out: EditorItem[] = [],
    mode = patchMode(base);
  const addedFlag = new Set(draft.flags?.add?.map((f) => f.id));
  const stands = mode === "ctf" ? ctfLayout(map) : undefined;
  const phaseOf = (id: string) => map.offensive?.phases.findIndex((p) => p.flags.includes(id));
  for (const s of map.sectors) {
    // Attack: every flag is the defender's, but those behind the attacker's start line.
    const plan = map.offensive,
      defender: Team = plan?.attacker === "blue" ? "red" : "blue";
    const team =
      stands?.pickups.find((p) => p.id === s.id)?.team ?? (plan ? (plan.held?.includes(s.id) ? plan.attacker : defender) : s.home);
    const phase = phaseOf(s.id);
    out.push({
      list: "flags",
      key: s.id,
      label: `${mode === "ctf" ? "Flag stand" : "Flag"} ${s.id}`,
      x: s.x,
      z: s.z,
      name: s.name,
      team,
      ...(phase !== undefined && phase >= 0 ? { phase } : {}),
      added: addedFlag.has(s.id),
      removable: true,
    });
  }
  if (stands)
    for (const team of ["blue", "red"] as const) {
      const d = stands.drops[team];
      out.push({ list: "drops", key: team, label: `Drop (${team})`, x: d.x, z: d.z, name: d.name, team, added: false, removable: false });
    }
  for (const team of ["blue", "red"] as const)
    out.push({
      list: "spawns",
      key: team,
      label: `Spawn (${team})`,
      x: map.spawn[team].x,
      z: map.spawn[team].z,
      team,
      added: false,
      removable: false,
    });
  map.offensive?.phases.forEach((p, i) => {
    for (const team of ["blue", "red"] as const) {
      const at = p.spawn?.[team];
      if (at)
        out.push({
          list: "phaseSpawns",
          key: `${i}:${team}`,
          label: `P${i + 1} spawn (${team})`,
          x: at.x,
          z: at.z,
          team,
          phase: i,
          added: false,
          removable: true,
        });
    }
  });
  if (map.tankDepot)
    for (const team of ["blue", "red"] as const)
      out.push({
        list: "tankDepots",
        key: team,
        label: `Tank depot (${team})`,
        x: map.tankDepot[team].x,
        z: map.tankDepot[team].z,
        team,
        added: !base.tankDepot,
        removable: true,
      });
  const removed = new Set(draft.motorcycles?.remove ?? []);
  const kept = (base.motorcycles ?? []).map((_, i) => i).filter((i) => !removed.has(String(i)));
  (map.motorcycles ?? []).forEach((m, i) => {
    const key = i < kept.length ? `m${kept[i]}` : `a${i - kept.length}`;
    out.push({
      list: "motorcycles",
      key,
      label: `Patrol car (${m.team})`,
      x: m.x,
      z: m.z,
      team: m.team,
      yaw: m.yaw,
      added: key.startsWith("a"),
      removable: true,
    });
  });
  // Anti-tank field guns, on a map with tanks: the ones it finds for itself until an edit fixes them.
  if (supportsTanks(base)) {
    const gone = new Set(draft.fieldGuns?.remove ?? []);
    const own = (base.fieldGuns ?? fieldGunsFound(base)).map((_, i) => i).filter((i) => !gone.has(String(i)));
    (map.fieldGuns ?? fieldGunsFound(map)).forEach((f, i) => {
      const key = i < own.length ? `m${own[i]}` : `a${i - own.length}`;
      out.push({
        list: "fieldGuns",
        key,
        label: `Anti-tank gun (${f.team})`,
        x: f.x,
        z: f.z,
        team: f.team,
        yaw: f.yaw,
        added: key.startsWith("a"),
        removable: true,
      });
    });
  }
  const addedNest = new Set(draft.nests?.add?.map((n) => n.id)),
    addedGun = new Set(draft.weaponPickups?.add?.map((w) => w.id));
  for (const n of map.nests ?? [])
    out.push({
      list: "nests",
      key: n.id,
      label: "MG nest",
      x: n.x,
      z: n.z,
      yaw: n.yaw,
      onTop: !!n.onTop,
      added: addedNest.has(n.id),
      removable: true,
    });
  for (const w of map.weaponPickups ?? [])
    out.push({
      list: "weaponPickups",
      key: w.id,
      label: `Scoped rifle (${w.team})`,
      x: w.x,
      z: w.z,
      team: w.team,
      yaw: w.yaw,
      onTop: !!w.onTop,
      added: addedGun.has(w.id),
      removable: true,
    });
  for (const c of draft.cover?.add ?? [])
    out.push({
      list: "cover",
      key: c.id,
      label: coverLabel(c.kind),
      x: c.x,
      z: c.z,
      kind: c.kind,
      w: c.w,
      d: c.d,
      h: c.h,
      added: true,
      removable: true,
    });
  for (const b of map.boxes)
    if (looseCover(base, b))
      out.push({
        list: "mapCover",
        key: b.id!,
        label: `Map's ${b.farmProp ?? b.kind}`,
        x: b.x,
        z: b.z,
        kind: b.kind,
        w: b.w,
        d: b.d,
        h: b.h,
        added: false,
        removable: true,
      });
  return out;
}
const coverLabel = (kind: string) =>
  (({ sandbag: "Sandbags", crate: "Crates", barrier: "Barrier", wall: "Wall", timber: "Timber" }) as Record<string, string>)[kind] ?? kind;

// Drops sections left empty, so an untouched mode writes nothing.
export function tidy(draft: ModePatch): ModePatch {
  const out = clone(draft) as Record<string, unknown>;
  const empty = (v: unknown): boolean =>
    v === undefined || (Array.isArray(v) ? !v.length : typeof v === "object" && v !== null && Object.values(v).every(empty));
  for (const [k, v] of Object.entries(out)) {
    if (v === null) continue;
    if (v && typeof v === "object" && !Array.isArray(v))
      for (const [k2, v2] of Object.entries(v)) if (empty(v2)) delete (v as Record<string, unknown>)[k2];
    if (empty(v)) delete out[k];
  }
  return out as ModePatch;
}
function checked(base: MapDefinition, draft: ModePatch): Edit {
  const next = tidy(draft),
    result = laidOut(base, next);
  return "error" in result ? result : { draft: next };
}

/** Moves an item to a spot (snapped to half a metre). */
export function moveItem(base: MapDefinition, draft: ModePatch, item: EditorItem, x: number, z: number): Edit {
  return setItem(base, draft, item, { x: round(x), z: round(z) });
}
/** Changes an item's position, name, facing, side, phase or size. */
export function setItem(
  base: MapDefinition,
  draft: ModePatch,
  item: EditorItem,
  props: Partial<Pick<EditorItem, "x" | "z" | "name" | "yaw" | "team" | "phase" | "w" | "d" | "h" | "onTop">>,
): Edit {
  const d = clone(draft),
    k = item.key;
  const point = (o: object) =>
    Object.fromEntries(Object.entries({ ...o, ...props }).filter(([key]) => ["x", "z", "yaw", "name", "onTop"].includes(key)));
  switch (item.list) {
    case "flags": {
      const add = d.flags?.add?.find((f) => f.id === k);
      if (add) Object.assign(add, props);
      else {
        if (props.team !== undefined || props.phase !== undefined)
          return { error: "The map's own flags keep their side and phase; reorder phases in the phase list" };
        (d.flags ??= {}).move = { ...d.flags.move, [k]: point(d.flags.move?.[k] ?? {}) };
      }
      break;
    }
    case "drops":
      d.drops = { ...d.drops, [k]: point(d.drops?.[k as Team] ?? {}) };
      break;
    case "spawns":
      d.spawns = { ...d.spawns, [k]: point(d.spawns?.[k as Team] ?? {}) };
      break;
    case "tankDepots": {
      const now = { ...(d.tankDepots ?? {}) };
      now[k as Team] = point(now[k as Team] ?? {});
      if (!base.tankDepot) for (const t of ["blue", "red"] as const) now[t] ??= { x: item.x, z: item.z };
      d.tankDepots = now;
      break;
    }
    case "phaseSpawns": {
      const [phase, team] = k.split(":");
      d.phaseSpawns = {
        ...d.phaseSpawns,
        [phase]: { ...d.phaseSpawns?.[phase], [team]: point(d.phaseSpawns?.[phase]?.[team as Team] ?? {}) },
      };
      break;
    }
    case "motorcycles": {
      if (k.startsWith("a")) Object.assign(d.motorcycles!.add![Number(k.slice(1))], point({}), props.team ? { team: props.team } : {});
      else (d.motorcycles ??= {}).move = { ...d.motorcycles.move, [k.slice(1)]: point(d.motorcycles.move?.[k.slice(1)] ?? {}) };
      break;
    }
    case "fieldGuns": {
      if (k.startsWith("a")) Object.assign(d.fieldGuns!.add![Number(k.slice(1))], point({}), props.team ? { team: props.team } : {});
      else (d.fieldGuns ??= {}).move = { ...d.fieldGuns.move, [k.slice(1)]: point(d.fieldGuns.move?.[k.slice(1)] ?? {}) };
      break;
    }
    case "nests":
    case "weaponPickups": {
      const list = (d[item.list] ??= {});
      const add = (list.add as { id: string; onTop?: boolean }[] | undefined)?.find((a) => a.id === k);
      // onTop is written only while true: unticked, the item stands on the ground.
      const top = <T extends { onTop?: boolean }>(o: T): T => {
        if (!o.onTop) delete o.onTop;
        return o;
      };
      if (add) top(Object.assign(add, point({}), props.team ? { team: props.team } : {}));
      else list.move = { ...list.move, [k]: top(point(list.move?.[k] ?? {})) };
      break;
    }
    case "cover":
      Object.assign(
        d.cover!.add!.find((c) => c.id === k)!,
        Object.fromEntries(Object.entries(props).filter(([key]) => ["x", "z", "w", "d", "h"].includes(key))),
      );
      break;
    case "mapCover":
      return { error: "The map's own cover can only be deleted; place new cover instead" };
  }
  return checked(base, d);
}

/** Deletes an item: an added one leaves the patch, the map's own is removed by the patch. */
export function removeItem(base: MapDefinition, draft: ModePatch, item: EditorItem): Edit {
  const d = clone(draft),
    k = item.key;
  const drop = <T extends { id: string }>(list: { add?: T[]; remove?: string[]; move?: Record<string, unknown> }) => {
    if (list.add?.some((a) => a.id === k)) list.add = list.add.filter((a) => a.id !== k);
    else {
      list.remove = [...(list.remove ?? []), k];
      if (list.move) delete list.move[k];
    }
  };
  switch (item.list) {
    case "flags":
      drop((d.flags ??= {}));
      if (d.phases) d.phases = d.phases.map((p) => p.filter((f) => f !== k)).filter((p) => p.length);
      break;
    case "nests":
      drop((d.nests ??= {}));
      break;
    case "weaponPickups":
      drop((d.weaponPickups ??= {}));
      break;
    case "fieldGuns": {
      const f = (d.fieldGuns ??= {});
      if (k.startsWith("a")) f.add = f.add!.filter((_, j) => j !== Number(k.slice(1)));
      else {
        f.remove = [...(f.remove ?? []), k.slice(1)];
        if (f.move) delete f.move[k.slice(1)];
      }
      break;
    }
    case "motorcycles": {
      const m = (d.motorcycles ??= {});
      if (k.startsWith("a")) m.add = m.add!.filter((_, j) => j !== Number(k.slice(1)));
      else {
        m.remove = [...(m.remove ?? []), k.slice(1)];
        if (m.move) delete m.move[k.slice(1)];
      }
      break;
    }
    case "cover":
      d.cover!.add = d.cover!.add!.filter((c) => c.id !== k);
      break;
    case "mapCover":
      (d.cover ??= {}).remove = [...(d.cover.remove ?? []), k];
      break;
    case "tankDepots":
      if (base.tankDepot) d.tankDepots = null;
      else delete d.tankDepots;
      break;
    case "phaseSpawns": {
      const [phase, team] = k.split(":");
      d.phaseSpawns = { ...d.phaseSpawns, [phase]: { ...d.phaseSpawns?.[phase], [team]: null } };
      break;
    }
    default:
      return { error: `${item.label} can be moved but not deleted: every map needs one a side` };
  }
  return checked(base, d);
}

/** Places something new at a spot. `team` picks the side where it has one. */
export function addItem(base: MapDefinition, draft: ModePatch, tool: AddTool, x: number, z: number, team: Team = "blue"): Edit {
  const d = clone(draft),
    mode: PatchMode = patchMode(base);
  const map = laidOut(base, draft);
  if ("error" in map) return map;
  x = round(x);
  z = round(z);
  const taken = (ids: string[], prefix: string) => {
    let n = 1;
    while (ids.includes(`${prefix}-${n}`)) n++;
    return `${prefix}-${n}`;
  };
  switch (tool) {
    case "flag":
    case "stand": {
      if (tool === "stand" && mode !== "ctf") return { error: "Flag stands belong to capture the flag" };
      if (tool === "flag" && mode === "ctf") return { error: "In capture the flag, place a flag stand" };
      const used = new Set(map.map.sectors.map((s) => s.id));
      const id = [..."ABCDEFGHIJKLMNOPQRSTUVWXYZ"].find((c) => !used.has(c)) ?? `F${used.size}`;
      const phases = map.map.offensive?.phases.length ?? 0;
      const phase = Math.max(0, phases - 1);
      (d.flags ??= {}).add = [
        ...(d.flags.add ?? []),
        { id, name: `Flag ${id}`, x, z, ...(mode === "ctf" ? { team } : {}), ...(mode === "attack" ? { phase } : {}) },
      ];
      // A reordered phase list names every flag, the new one too.
      if (d.phases) d.phases = d.phases.map((p, i) => (i === phase ? [...p, id] : p));
      break;
    }
    case "sidecar":
      (d.motorcycles ??= {}).add = [...(d.motorcycles.add ?? []), { team, x, z, yaw: team === "blue" ? Math.PI / 2 : -Math.PI / 2 }];
      break;
    case "atgun": {
      if (!supportsTanks(base)) return { error: "Anti-tank guns only stand on maps with tanks (Trench front and Spring Offensive)" };
      // Laid toward the enemy's spawn.
      const enemy = map.map.spawn[team === "blue" ? "red" : "blue"];
      (d.fieldGuns ??= {}).add = [...(d.fieldGuns.add ?? []), { team, x, z, yaw: Math.atan2(enemy.x - x, -(enemy.z - z)) }];
      break;
    }
    case "nest":
      (d.nests ??= {}).add = [
        ...(d.nests.add ?? []),
        {
          id: taken(
            (map.map.nests ?? []).map((n) => n.id),
            "nest",
          ),
          x,
          z,
          yaw: 0,
        },
      ];
      break;
    case "rifle":
      (d.weaponPickups ??= {}).add = [
        ...(d.weaponPickups.add ?? []),
        {
          id: taken(
            (map.map.weaponPickups ?? []).map((w) => w.id),
            "rifle",
          ),
          team,
          x,
          z,
          yaw: 0,
        },
      ];
      break;
    case "depot": {
      if (map.map.tankDepot) return { error: "This layout already has tank depots: move them" };
      d.tankDepots = { [team]: { x, z }, [team === "blue" ? "red" : "blue"]: { x: -x, z: -z } };
      break;
    }
    default: {
      if (!(tool in coverKinds)) return { error: `Unknown tool ${tool}` };
      const ids = (d.cover?.add ?? []).map((c) => c.id);
      (d.cover ??= {}).add = [...(d.cover.add ?? []), { id: taken(ids, tool), kind: tool, x, z, ...coverSizes[tool] }];
    }
  }
  return checked(base, d);
}

/** The file the editor saves: every mode's draft, untouched modes left out. */
export function layoutFile(map: MapDefinition["id"], drafts: Partial<Record<PatchMode, ModePatch>>): LayoutPatch {
  const modes: Partial<Record<PatchMode, ModePatch>> = {};
  for (const [mode, draft] of Object.entries(drafts) as [PatchMode, ModePatch][]) {
    const t = tidy(draft);
    if (Object.keys(t).length) modes[mode] = t;
  }
  return { version: 1, map, modes };
}
/** The file as text, the way the repository keeps it. */
export const layoutText = (file: LayoutPatch) => `${JSON.stringify(file, null, 2)}\n`;

/** Attack: moves a flag into another phase (one past the last opens a new phase). */
export function setPhase(base: MapDefinition, draft: ModePatch, flag: string, phase: number): Edit {
  const map = laidOut(base, draft);
  if ("error" in map) return map;
  const plan = map.map.offensive;
  if (!plan) return { error: "Only attack layouts have phases" };
  const d = clone(draft),
    added = d.flags?.add?.find((f) => f.id === flag);
  if (added) {
    added.phase = phase;
    if (!d.phases) return checked(base, d);
  }
  const phases = plan.phases.map((p) => p.flags.filter((f) => f !== flag));
  if (phase === phases.length) phases.push([]);
  if (!phases[phase]) return { error: `There is no phase ${phase + 1}` };
  phases[phase].push(flag);
  // Added flags follow from their own phase field, so the list holds them as laid out.
  d.phases = phases;
  return checked(base, d);
}

// Where the editor keeps a map's drafts in this browser, and the game reads
// them for a playtest (src/app/page-map.ts ?draft).
export const editorDraftKey = (id: string) => `map-editor:${id}`;
/** This browser's editor drafts for a battlefield, as patches the game lays on (undefined when there are none). */
export function editorDraft(
  id: MapDefinition["id"],
  storage: Pick<Storage, "getItem"> | undefined,
): Partial<Record<MapDefinition["id"], LayoutPatch>> | undefined {
  try {
    const modes = JSON.parse(storage?.getItem(editorDraftKey(id)) ?? "null")?.modes as Partial<Record<PatchMode, ModePatch>> | undefined;
    return modes ? { [id]: layoutFile(id, modes) } : undefined;
  } catch {
    return undefined;
  }
}
