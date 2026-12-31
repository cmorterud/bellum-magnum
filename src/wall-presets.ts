import type { Box, MapDefinition } from "./map";
import type { DestructionChange, DestructionState } from "./destruction";
import type { WallBreak } from "./wall-holes";
import { piecesOf, presetPlan, type PresetForm } from "./preset-pieces";
import { rowOrder, rowPanel, rowPieces } from "./row-presets";
export { presetPlan, type PresetForm, type PresetPiece, type PresetState } from "./preset-pieces";

// On trial (`?blender`, alone or in a squad's own room): the brick and timber bays of a kit house
// break in ways made ahead instead of a circle cut where the blast was. The hit
// chooses the bay, the side its hole leans to and, by the blast's size, how
// wide it is; which of the bay's three panels are gone makes it a small hole,
// one to walk through, or only the edges. A bay with a window or a door has two
// piers and a sill in place of its lower panels: a pier breaks back to the
// bay's end, a sill to its foot, so that the window becomes a way in. Edges
// never break: they stand until the house itself comes down. The shapes are
// modelled in Blender from the plan below (art/wall_breaks.py,
// art/timber_breaks.py) and drawn by src/preset-walls.ts. The row houses of Mons
// break in the same shapes, stretched to their walls (src/row-presets.ts).

type Change = DestructionChange["objects"][number];
const named = /^(kit-.*-wall-)(\d+)(-[xz]-\d+-\d+-)([012]|pier-[ab]|sill)$/;
type Named = 0 | 1 | 2 | "pier-a" | "pier-b" | "sill";
const place = (id: string) => {
  let known = places.get(id);
  if (known === undefined) places.set(id, (known = placeOf(id)));
  return known;
};
const places = new Map<string, ReturnType<typeof placeOf>>();
const placeOf = (id: string) => {
  const m = named.exec(id);
  if (!m) return null;
  const part = m[4].startsWith("pier") ? ("pier" as const) : m[4] === "sill" ? ("sill" as const) : undefined;
  return {
    level: Number(m[2]),
    // Piers and sills stand on the ground of their storey.
    row: part ? 0 : Number(m[4]),
    part,
    at: (level: number, name: Named) => m[1] + level + m[3] + name,
  };
};
/**
 * A wall that breaks in ways made ahead: a panel of a bay of a kit house
 * (src/house-kit.ts), whole or beside, under or over its window or door, or any
 * wall of a row house (src/row-house.ts). No gable.
 */
export function presetPanel(b: Box) {
  if (rowPanel(b)) return true;
  const a = b.architecture;
  if ((b.kind !== "masonry" && b.kind !== "wood") || a?.part !== "wall" || a.fragment || a.mansard || a.gableSlope !== undefined)
    return false;
  const p = place(b.id ?? "");
  return !!p && Math.abs(Math.max(b.w, b.d) - (p.part ? presetPlan[p.part].length : presetPlan.bay)) < 0.01;
}
const stands = (state: DestructionState, id: string) => !!state.objects[id] && state.objects[id].stage !== 2;

/**
 * Before a break's changes are made: which bays it hit, so which of the
 * ways made ahead they go. A page that replays the change learns here that the
 * walls of this battle break so.
 */
export function notePresets(map: MapDefinition, brk: WallBreak) {
  if (!brk.presets) return;
  map.destruction!.presetWalls = true;
  for (const id of brk.ids) notePreset(map, id, brk, brk.r);
}
/** A panel broke, by a hit or because nothing carried it: its edges stay (settlePresets). */
export function notePreset(map: MapDefinition, id: string, at: { x: number; y?: number; z: number }, r = 0) {
  const state = map.destruction!,
    b = state.objects[id]?.original;
  if (!state.presetWalls || !b || state.presets?.[id] || !presetPanel(b)) return;
  const alongX = b.w > b.d,
    along = alongX ? at.x - b.x : at.z - b.z;
  if (rowPanel(b)) {
    // Its pieces are laid from the hit at once (settlePresets).
    (state.presets ??= {})[id] = { flip: along < 0, wide: r >= presetPlan.wideFrom, hit: [along, (at.y ?? 0) - (b.baseY ?? 0)] };
    return;
  }
  const { level, part, at: named } = place(id)!;
  if (part) {
    // A pier stays at its own end of the bay, wherever it was hit.
    const over = state.objects[named(level, 2)]?.original,
      flip = part === "pier" && (over ? (alongX ? b.x > over.x : b.z > over.z) : id.endsWith("b"));
    (state.presets ??= {})[id] = { flip, wide: false };
    return;
  }
  (state.presets ??= {})[id] = { flip: along < 0, wide: r >= presetPlan.wideFrom && Math.abs(along) <= presetPlan.bay / 2 };
}

/**
 * Brings what is left of every broken bay in line with what stands round it: a
 * hole runs on where the panel over or under it has gone, and what nothing
 * carries falls. After any change to the map's cover; `lay` stands a new piece
 * in the world.
 */
export function settlePresets(map: MapDefinition, changes: Change[], lay: (piece: Box) => void) {
  const state = map.destruction!,
    presets = state.presets;
  if (!presets) return;
  // Only in the houses the change touched: late in a battle hundreds of panels are broken.
  const houseOf = (id: string) => state.objects[id]?.original.architecture?.building,
    houses = new Set(changes.map((c) => houseOf(c.id)));
  houses.delete(undefined);
  if (!houses.size) return;
  // From the ground up, since each stands on the one below.
  const touched = Object.keys(presets).filter((id) => houses.has(houseOf(id)));
  const ids = touched.sort((a, b) => {
    const p = place(a) ?? rowOrder(state.objects[a].original),
      q = place(b) ?? rowOrder(state.objects[b].original);
    return p.level - q.level || p.row - q.row || (a < b ? -1 : 1);
  });
  for (const id of ids) {
    const preset = presets[id],
      made = !!state.objects[id + "~0"];
    if (made && !preset.form) continue;
    if (rowPanel(state.objects[id].original)) {
      settleRow(map, id, made, changes, lay);
      continue;
    }
    const { level, row, part, at } = place(id)!,
      b = state.objects[id].original,
      // Over a window or a door there is no middle panel: the wall there stands on the piers.
      open = row === 2 && !state.objects[at(level, 1)],
      under = open ? undefined : row ? at(level, (row - 1) as Named) : level ? at(level - 1, 2) : undefined,
      over = part === "pier" ? at(level, 2) : !part && row < 2 ? at(level, (row + 1) as Named) : undefined,
      // Of a panel that broke, what is left of it carries too.
      holds = (s: string) => stands(state, s) || !!presets[s]?.form;
    const carried = open
      ? !!b.supports?.some(holds)
      : under
        ? holds(under) || (!row && !!b.supports?.some((s) => stands(state, s)))
        : !houseDown(map, b, id);
    if (!carried) {
      if (made) for (const n of [0, 1, 2]) fell(map, `${id}~${n}`, changes);
      preset.form = undefined;
      continue;
    }
    const closedUnder = row > 0 && !open && stands(state, under!),
      // The head of a storey carries the floor above, unless there never was one.
      closedOver = part === "sill" ? false : over ? stands(state, over) : !b.architecture!.brokenTop;
    if (!made && (closedUnder || closedOver)) preset.wide = false;
    const form: PresetForm = preset.wide ? "ww" : `${closedUnder ? "c" : "o"}${closedOver ? "c" : "o"}`;
    if (form !== preset.form) {
      preset.form = form;
      if (!made) for (const piece of piecesOf(b, preset, part)) lay(piece);
      else {
        if (!closedOver) fell(map, `${id}~2`, changes);
        for (const n of [0, 1, 2]) reshape(map, `${id}~${n}`, form, changes);
      }
    }
  }
  for (const id of ids) if (place(id)) noteWayIn(state, id);
}

/** A row house's wall breaks once, and what is left stands while what is under it does. */
function settleRow(map: MapDefinition, id: string, made: boolean, changes: Change[], lay: (piece: Box) => void) {
  const state = map.destruction!,
    presets = state.presets!,
    preset = presets[id],
    b = state.objects[id].original,
    carried = b.supports?.length ? b.supports.some((s) => stands(state, s) || !!presets[s]?.form) : !houseDown(map, b, id);
  if (!carried) {
    for (let n = 0; made && n < preset.pieces!; n++) fell(map, `${id}~${n}`, changes);
    preset.form = undefined;
    return;
  }
  if (made) return;
  const { pieces, way } = rowPieces(b, preset, (s) => state.objects[s]?.original);
  pieces.forEach(lay);
  preset.form = "oo";
  preset.pieces = pieces.length;
  if (way) breach(state, way);
}

function fell(map: MapDefinition, id: string, changes: Change[]) {
  const o = map.destruction!.objects[id];
  if (!o || o.stage === 2) return;
  o.hp = 0;
  o.stage = 2;
  map.boxes = map.boxes.filter((b) => b.id !== id);
  changes.push({ id, hp: 0, stage: 2 });
}
function reshape(map: MapDefinition, id: string, form: PresetForm, changes: Change[]) {
  const o = map.destruction!.objects[id];
  if (!o || o.stage === 2) return;
  // Copies of the map share a box's architecture: replace it, never write to it.
  const architecture = { ...o.original.architecture!, preset: { ...o.original.architecture!.preset!, form } };
  o.original.architecture = architecture;
  const box = map.boxes.find((b) => b.id === id);
  if (box) box.architecture = architecture;
  if (!changes.some((c) => c.id === id)) changes.push({ id, hp: o.hp, stage: o.stage });
}
/** The part of the house a panel belongs to has come down: none of its bearing walls stands. */
function houseDown(map: MapDefinition, b: Box, id: string) {
  const kit = map.buildings?.find((q) => q.id === b.architecture!.building)?.kit,
    wings = kit?.wings.filter((w) => w.parts.includes(id) && w.bearing.length);
  return !!wings?.length && wings.every((w) => !w.bearing.some((q) => stands(map.destruction!, q) && !kit!.survivors.includes(q)));
}

/** A ground-floor hole a soldier fits through, for bots to route by (map.ts breachVault). */
function noteWayIn(state: DestructionState, id: string) {
  const { level, row, part } = place(id)!,
    presets = state.presets!;
  if (level || (row !== 1 && part !== "sill") || !presets[id].form) return;
  const b = state.objects[id].original,
    { flip, form } = presets[id],
    alongX = b.w > b.d,
    [l, r] = form === "ww" ? presetPlan.wide : presetPlan.narrow,
    u = part ? 0 : ((flip ? -1 : 1) * (l + r)) / 2,
    way = alongX ? { x: b.x + u, z: b.z, nx: 0, nz: 1 } : { x: b.x, z: b.z + u, nx: 1, nz: 0 };
  breach(state, way);
}
function breach(state: DestructionState, way: NonNullable<DestructionState["breaches"]>[number]) {
  if (!state.breaches?.some((q) => q.x === way.x && q.z === way.z)) (state.breaches ??= []).push(way);
}
