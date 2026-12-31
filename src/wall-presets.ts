import type { Box, MapDefinition } from "./map";
import type { DestructionChange, DestructionState } from "./destruction";
import type { WallBreak } from "./wall-holes";

// On trial (`?blender`, alone only): the brick bays of a kit house break in
// ways made ahead instead of a circle cut where the blast was. The hit chooses
// the bay, the side its hole leans to and, by the blast's size, how wide it
// is; which of the bay's three panels are gone makes it a small hole, one to
// walk through, or only the edges. Those edges never break: they stand until
// the house itself comes down. The shapes are modelled in Blender from the
// plan below (art/wall_breaks.py) and drawn by src/preset-walls.ts.

/** What is open under and over a panel's hole, `c` closed and `o` open; `ww` is open both ways and wide. */
export type PresetForm = "cc" | "co" | "oc" | "oo" | "ww";
/** One of the pieces left of a panel. The first draws them all. */
export interface PresetPiece {
  form: PresetForm;
  /** The hole leans to the lower end of the wall. */
  flip: boolean;
  /** From this piece's middle to the panel's, along the wall. */
  u: number;
  lead: boolean;
}
export const presetPlan = {
  bay: 2.5,
  thick: 0.44,
  /** The solid edges either side of a hole that leans to the right: where they end. */
  narrow: [-0.8, 0.92],
  wide: [-1.02, 1.07],
  /**
   * Brick left along the panel's head where the panel over it stands. The brick
   * along its foot is only drawn: a man climbs in over it.
   */
  head: 0.12,
  /** A hole in the lowest panel alone stops this high. */
  low: 0.8,
  /** From this hole radius up (a shell, not a grenade), a blast leaves only the edges of the bay it hits. */
  wideFrom: 1.1,
} as const;

type Change = DestructionChange["objects"][number];
export interface PresetState {
  flip: boolean;
  wide: boolean;
  /** What stands of it now; none once it has fallen. */
  form?: PresetForm;
}
const named = /^(kit-.*-wall-)(\d+)(-[xz]-\d+-\d+-)([012])$/;
const place = (id: string) => {
  const m = named.exec(id);
  return m && { level: Number(m[2]), row: Number(m[4]), at: (level: number, row: number) => m[1] + level + m[3] + row };
};
/** A panel of a whole brick bay of a kit house (src/house-kit.ts): no window, no door, no gable. */
export function presetPanel(b: Box) {
  const a = b.architecture;
  return (
    b.kind === "masonry" &&
    !!a &&
    a.part === "wall" &&
    !a.fragment &&
    !a.opening &&
    !a.mansard &&
    a.gableSlope === undefined &&
    Math.abs(Math.max(b.w, b.d) - presetPlan.bay) < 0.01 &&
    named.test(b.id ?? "")
  );
}
const stands = (state: DestructionState, id: string) => !!state.objects[id] && state.objects[id].stage !== 2;

/**
 * Before a break's changes are made: which brick bays it hit, so which of the
 * ways made ahead they go. A page that replays the change learns here that the
 * walls of this battle break so.
 */
export function notePresets(map: MapDefinition, brk: WallBreak) {
  if (!brk.presets) return;
  map.destruction!.presetWalls = true;
  for (const id of brk.ids) notePreset(map, id, brk, brk.r);
}
/** A brick panel broke, by a hit or because nothing carried it: its edges stay (settlePresets). */
export function notePreset(map: MapDefinition, id: string, at: { x: number; z: number }, r = 0) {
  const state = map.destruction!,
    b = state.objects[id]?.original;
  if (!state.presetWalls || !b || state.presets?.[id] || !presetPanel(b)) return;
  const along = b.w > b.d ? at.x - b.x : at.z - b.z;
  (state.presets ??= {})[id] = { flip: along < 0, wide: r >= presetPlan.wideFrom && Math.abs(along) <= presetPlan.bay / 2 };
}

/**
 * Brings what is left of every broken bay in line with what stands round it: a
 * hole runs on where the panel over or under it has gone, and brick that
 * nothing carries falls. After any change to the map's cover; `lay` stands a
 * new piece in the world.
 */
export function settlePresets(map: MapDefinition, changes: Change[], lay: (piece: Box) => void) {
  const state = map.destruction!,
    presets = state.presets;
  if (!presets) return;
  // From the ground up, since each stands on the one below.
  const ids = Object.keys(presets).sort((a, b) => {
    const p = place(a)!,
      q = place(b)!;
    return p.level - q.level || p.row - q.row || (a < b ? -1 : 1);
  });
  for (const id of ids) {
    const preset = presets[id],
      made = !!state.objects[id + "~0"];
    if (made && !preset.form) continue;
    const { level, row, at } = place(id)!,
      b = state.objects[id].original,
      under = row ? at(level, row - 1) : level ? at(level - 1, 2) : undefined,
      over = row < 2 ? at(level, row + 1) : undefined;
    const carried = under
      ? stands(state, under) || !!presets[under]?.form || (!row && !!b.supports?.some((s) => stands(state, s)))
      : !houseDown(map, b, id);
    if (!carried) {
      if (made) for (const n of [0, 1, 2]) fell(map, `${id}~${n}`, changes);
      preset.form = undefined;
      continue;
    }
    const closedUnder = row > 0 && stands(state, under!),
      // The head of a storey carries the floor above, unless there never was one.
      closedOver = over ? stands(state, over) : !b.architecture!.brokenTop;
    if (!made && (closedUnder || closedOver)) preset.wide = false;
    const form: PresetForm = preset.wide ? "ww" : `${closedUnder ? "c" : "o"}${closedOver ? "c" : "o"}`;
    if (form !== preset.form) {
      preset.form = form;
      if (!made) for (const piece of piecesOf(b, preset)) lay(piece);
      else {
        if (!closedOver) fell(map, `${id}~2`, changes);
        for (const n of [0, 1, 2]) reshape(map, `${id}~${n}`, form, changes);
      }
    }
  }
  for (const id of ids) noteWayIn(state, id);
}

/** The boxes left of a panel: its two edges, and the brick along its head where the hole stops short of it. */
function piecesOf(b: Box, { flip, form }: PresetState): Box[] {
  const plan = presetPlan,
    alongX = b.w > b.d,
    row = b.architecture!.wallRow!,
    half = plan.bay / 2,
    [l, r] = form === "ww" ? plan.wide : plan.narrow,
    head = form![1] === "c" ? (row ? b.h - plan.head : plan.low) : b.h;
  const spans: [n: number, u0: number, u1: number, y0: number, y1: number][] = [
    [0, -half, l, 0, b.h],
    [1, r, half, 0, b.h],
  ];
  if (head < b.h) spans.push([2, l, r, head, b.h]);
  const { supports: _s, spanSupports: _p, ...rest } = b;
  const a = { ...b.architecture! };
  for (const key of ["sign", "signBothSides", "facade", "feature", "corner", "bearing", "openingWidth", "holes"] as const) delete a[key];
  return spans.map(([n, u0, u1, y0, y1]) => {
    const u = ((flip ? -1 : 1) * (u0 + u1)) / 2,
      piece: PresetPiece = { form: form!, flip, u: -u, lead: n === 0 };
    return {
      ...rest,
      id: `${b.id}~${n}`,
      x: alongX ? b.x + u : b.x,
      z: alongX ? b.z : b.z + u,
      w: alongX ? u1 - u0 : b.w,
      d: alongX ? b.d : u1 - u0,
      baseY: (b.baseY ?? 0) + y0,
      h: y1 - y0,
      architecture: { ...a, brokenTop: n < 2 ? a.brokenTop : undefined, fragment: true, preset: piece },
    };
  });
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
  const { level, row } = place(id)!,
    presets = state.presets!;
  if (level || row !== 1 || !presets[id].form) return;
  const b = state.objects[id].original,
    { flip, form } = presets[id],
    alongX = b.w > b.d,
    [l, r] = form === "ww" ? presetPlan.wide : presetPlan.narrow,
    u = ((flip ? -1 : 1) * (l + r)) / 2,
    way = alongX ? { x: b.x + u, z: b.z, nx: 0, nz: 1 } : { x: b.x, z: b.z + u, nx: 1, nz: 0 };
  if (!state.breaches?.some((q) => q.x === way.x && q.z === way.z)) (state.breaches ??= []).push(way);
}
