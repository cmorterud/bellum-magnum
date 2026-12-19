// The sniper's steel loophole plate (the sniper class, src/soldier-classes.ts).
// Trench snipers carried or had placed for them a steel plate with a slit to
// shoot through. With the set-up key a sniper props one on the ground in
// front of him, square to the nearest of the four map directions: lying
// behind it he fires through the slit at his eye's height, crouched he fires
// over it, and rifle and machine-gun rounds ring off the steel. Grenades,
// charges and shells knock it over. One a life; laying another takes up his
// last one.
import { addDestructible, setCoverDamage, type CoverShape, type DestructionChange } from "./destruction";
import { bodyBlocked, groundHeight, type Box } from "./map";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { classOf } from "./soldier-classes";
import { proneRules } from "./crouch";

export const plateRules = {
  width: 0.9,
  thickness: 0.07,
  // The slit runs between these heights above the ground, round a prone
  // man's eye (1.65 m - proneRules.drop).
  slitFrom: 0.27,
  slitTo: 0.45,
  height: 0.8,
  // Each side post's width, closing the slit at the ends.
  post: 0.08,
  // How far in front of his feet it stands.
  ahead: 0.75,
  // Hit points of each piece: a grenade within about a metre, a charge or a
  // shell a few metres off knocks it over.
  hp: 70,
  // Bots lay theirs for targets at least this far off.
  botRange: 40,
};

export const isSniper = (p: Pick<Soldier, "loadout">) => classOf(p) === "sniper";
const prefix = (p: Pick<Soldier, "id">) => `loophole-plate-${p.id}-`;
export const isPlate = (b: Pick<Box, "id">) => !!b.id?.startsWith("loophole-plate-");

/** The eye a prone sniper looks through the slit with: the slit's middle must be there. */
export const proneEye = () => 1.65 - proneRules.drop;

/** Where a plate would stand for this soldier now, and whether it can. */
export function platePlacement(g: Pick<Game, "map" | "players">, p: Soldier) {
  // Square to the nearest map direction (cover is axis-aligned).
  const quarter = Math.round(p.yaw / (Math.PI / 2));
  const yaw = quarter * (Math.PI / 2);
  const dx = Math.round(Math.sin(yaw)),
    dz = Math.round(-Math.cos(yaw));
  const x = p.x + dx * plateRules.ahead,
    z = p.z + dz * plateRules.ahead;
  const ground = groundHeight(x, z, g.map);
  // Across the line of fire: wide along the axis he isn't facing.
  const w = dx ? plateRules.thickness : plateRules.width,
    d = dx ? plateRules.width : plateRules.thickness;
  const valid =
    isSniper(p) &&
    p.hp > 0 &&
    !p.downed &&
    p.tank === undefined &&
    p.mountedGun === undefined &&
    !p.mantle &&
    Math.abs(ground - p.y) < 0.5 &&
    !bodyBlocked(x, z, ground, plateRules.width / 2, g.map, plateRules.height) &&
    !g.players.some((q) => q !== p && q.hp > 0 && Math.hypot(q.x - x, q.z - z) < 0.6);
  return { x, z, ground, w, d, valid, alongX: !dx };
}

/** The four steel pieces of a plate: bottom and top leaves with the slit between, and a post at each end. */
export function plateBoxes(at: { x: number; z: number; ground: number; w: number; d: number; alongX: boolean }, id: string): Box[] {
  const r = plateRules,
    kind = "container" as const;
  const across = (r.width - 2 * r.post) / 2 + r.post / 2;
  const post = (side: -1 | 1): Box => ({
    id: `${id}post${side < 0 ? "l" : "r"}`,
    kind,
    x: at.x + (at.alongX ? side * across : 0),
    z: at.z + (at.alongX ? 0 : side * across),
    w: at.alongX ? r.post : at.w,
    d: at.alongX ? at.d : r.post,
    h: r.height,
    baseY: at.ground,
  });
  return [
    { id: `${id}low`, kind, x: at.x, z: at.z, w: at.w, d: at.d, h: r.slitFrom, baseY: at.ground },
    { id: `${id}top`, kind, x: at.x, z: at.z, w: at.w, d: at.d, h: r.height - r.slitTo, baseY: at.ground + r.slitTo },
    post(-1),
    post(1),
  ];
}

// A bot sniper settled on a far target, lying or kneeling still, props his
// plate up between them.
export function botWantsPlate(g: Game, p: Soldier) {
  if (!isSniper(p) || p.plateLaid || p.target < 0 || Math.hypot(p.vx, p.vz) > 0.3 || !(p.prone || p.crouched)) return false;
  const t = g.players[p.target];
  if (!t || t.hp <= 0 || Math.hypot(t.x - p.x, t.z - p.z) < plateRules.botRange) return false;
  // Only when the target lies near one of the four directions a plate can face.
  const toward = Math.atan2(t.x - p.x, -(t.z - p.z));
  const off = Math.abs(((toward / (Math.PI / 2)) % 1) + 1) % 1;
  return Math.min(off, 1 - off) < 0.2 && platePlacement(g, { ...p, yaw: toward } as Soldier).valid;
}

/** A sniper props his plate up in front of him. The change it made, or null. */
export function layPlate(g: Game, p: Soldier): DestructionChange | null {
  const state = g.map.destruction;
  if (!state || p.plateLaid) return null;
  const at = platePlacement(g, p);
  if (!at.valid) return null;
  // His plate from an earlier life comes down.
  const old = g.map.boxes
    .filter((b) => b.id?.startsWith(prefix(p)))
    .map((b) => state.objects[b.id!])
    .filter((o) => !!o);
  const objects: DestructionChange["objects"] = [];
  for (const o of old) {
    const gone = { id: o.id, hp: 0, stage: 2 };
    setCoverDamage(g.map, o, gone);
    objects.push(gone);
  }
  const boxes = plateBoxes(at, `${prefix(p)}${g.tick}-`);
  const shapes: CoverShape[] = [];
  for (const b of boxes) {
    addDestructible(state, { id: b.id!, original: b, hp: plateRules.hp, maxHp: plateRules.hp, stage: 0, lining: false });
    g.map.boxes.push({ ...b });
    objects.push({ id: b.id!, hp: plateRules.hp, stage: 0 });
    shapes.push({ id: b.id!, kind: b.kind, x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, baseY: b.baseY, maxHp: plateRules.hp });
  }
  p.plateLaid = true;
  state.revision++;
  const change: DestructionChange = {
    revision: state.revision,
    kind: "plate",
    at: { x: at.x, y: at.ground, z: at.z },
    crater: null,
    terrain: [],
    objects,
    patches: [],
    shapes,
  };
  g.applyDestruction(p.id, change);
  return change;
}
