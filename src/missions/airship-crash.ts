// Burn the Airship's one great moment. With the jobs done and the way to the
// wheel open, one of the party's own aeroplanes comes down burning and flies
// into her side forward of the bomb bay. It tears out the middle deck and the
// deck above it, and for the rest of the run she is open to the sky there: the
// way forward is a drop through the hole to the catwalk under her, a walk
// along the one girder left, or up and over her back.
// src/render/airship-crash.ts draws the aeroplane and the hole.
import { shipsOwn } from "../airship-wreck";
import { addDestructible, type CoverShape } from "../destruction";
import type { V3 } from "../engine/vec";
import type { Box, MapDefinition } from "../map";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { subtract, zeppelinLevels, type Volume } from "../zeppelin-map";
import { undersideLevel } from "../zeppelin-underside";
import { blast, change, dropAway, kill } from "./airship-fire";
import type { Flown } from "./airship-ride";
import { isPlayer, players } from "./crew";
import { reached } from "./flow";
import type { MissionState } from "./types";

const { keel, gallery } = zeppelinLevels;
/** What it takes out of her: both decks between the bomb bay and the forward station, and her side outboard of them. */
export const torn: Volume = { x0: 13.3, x1: 19.6, z0: -8, z1: 2, y0: -3, y1: gallery + 3.5 };
/** The girder that is left across the hole on the middle deck. */
export const girder = { x0: torn.x0 - 0.3, x1: torn.x1 + 0.3, z: -0.55, wide: 0.62, thick: 0.22 };

export const crashRules = {
  // Seconds from the wheel lying open until it is seen coming, and until it strikes.
  after: 1.2,
  flight: 6.2,
  // It waits this long for the party to be clear of the place.
  waits: 14,
  // What it does to a player who is there all the same.
  hurt: 45,
};
const id = (b: { id?: string }) => b.id ?? "";
/** Of her own, only what can go: neither the stair towers nor anything on her back. */
const goes = (b: Box) => /^zep-bow-(hull|keel|gallery|tank|valve)-/.test(id(b));
const pieces = /^zep-torn-/;

/** Her decks for the mission, with what the aeroplane tears out in pieces of its own. */
export function tearable(map: MapDefinition): MapDefinition {
  const boxes: Box[] = [];
  let n = 0;
  for (const b of map.boxes) {
    const y0 = b.baseY ?? 0,
      v: Volume = { x0: b.x - b.w / 2, x1: b.x + b.w / 2, z0: b.z - b.d / 2, z1: b.z + b.d / 2, y0, y1: y0 + b.h },
      rest = goes(b) ? subtract(v, torn) : [v];
    if (
      rest.length === 1 &&
      rest[0].x0 === v.x0 &&
      rest[0].x1 === v.x1 &&
      rest[0].z0 === v.z0 &&
      rest[0].z1 === v.z1 &&
      rest[0].y0 === v.y0 &&
      rest[0].y1 === v.y1
    ) {
      boxes.push(b);
      continue;
    }
    const shaped = (p: Volume): Box => ({
      ...b,
      x: (p.x0 + p.x1) / 2,
      z: (p.z0 + p.z1) / 2,
      w: p.x1 - p.x0,
      d: p.z1 - p.z0,
      h: p.y1 - p.y0,
      baseY: p.y0,
    });
    rest.forEach((p, i) => boxes.push({ ...shaped(p), id: `${id(b)}-${i}` }));
    boxes.push({
      ...shaped({
        x0: Math.max(v.x0, torn.x0),
        x1: Math.min(v.x1, torn.x1),
        z0: Math.max(v.z0, torn.z0),
        z1: Math.min(v.z1, torn.z1),
        y0: Math.max(v.y0, torn.y0),
        y1: Math.min(v.y1, torn.y1),
      }),
      // Its look goes by its name (src/render/zeppelin.ts).
      id: `zep-torn-${n++}-${id(b).replace("zep-bow-", "")}`,
      kind: "wood",
      maxHp: shipsOwn,
    });
  }
  return { ...map, boxes };
}

const inside = (p: V3, margin = 0) =>
  p.x > torn.x0 - margin && p.x < torn.x1 + margin && p.z < torn.z1 + margin && p.y > torn.y0 - 0.5 && p.y < torn.y1;

/** Once a tick while the wheel lies open, tied or not. */
export function crash(g: Game, m: MissionState) {
  if (m.tally.torn !== undefined) {
    for (const p of g.players) if (p.hp > 0) guide(p);
    return;
  }
  if (m.tally.dive === undefined) {
    const wheel = m.goals.find((q) => q.id === "wheel");
    if (!wheel?.open) return;
    m.tally.opened ??= g.tick;
    const waited = (g.tick - m.tally.opened) / 30;
    if (waited < crashRules.after) return;
    if (waited < crashRules.waits && players(g).some((p) => p.hp > 0 && inside(p, 2))) return;
    m.tally.dive = g.tick;
    g.emit({ type: "mission", phase: "stage", stage: "dive" });
    return;
  }
  if (g.tick - m.tally.dive >= crashRules.flight * 30) strike(g, m);
}

/**
 * A man who drops through the hole comes down on the catwalk, wherever in it he
 * stepped off: the wind under her carries him over it, clear of its rails, and
 * not past it into the sky.
 */
function guide(p: Soldier) {
  if (p.y > keel - 0.3 || p.y < undersideLevel - 0.1 || p.x < torn.x0 - 0.5 || p.x > torn.x1 + 0.5) return;
  const { from, to, step } = landing;
  if (p.z < from) p.z = Math.min(from, p.z + step);
  else if (p.z > to) p.z = Math.max(to, p.z - step);
}
/** Where on the catwalk he may land, across it, and how far he is carried in a tick. */
const landing = { from: 0.35, to: 1.35, step: 0.17 };

function strike(g: Game, m: MissionState) {
  m.tally.torn = g.tick;
  g.emit({ type: "mission", phase: "stage", stage: "torn" });
  blast(g, (torn.x0 + torn.x1) / 2, 3, -3.5, 8);
  for (const p of g.players)
    if (p.hp > 0 && inside(p)) {
      if (isPlayer(g, p)) g.damage(p, crashRules.hurt, -1, null, { kind: "burn", weapon: "The aeroplane" });
      else kill(g, p, "fall", "The aeroplane");
    }
  tearOpen(g, m);
  reached(g, m, "wheel");
}
/** It struck in the go before this one. */
export function tornBefore(g: Game, m: MissionState, then: number) {
  Object.assign(m.tally, { dive: then - crashRules.flight * 30, torn: then });
  tearOpen(g, m);
}
function tearOpen(g: Game, m: MissionState) {
  if (!m.goals.some((q) => q.id === "wheel" && q.done))
    m.orders = "The deck is gone. Drop to the catwalk, or cross the girder, and take the wheel";
  dropAway(g, (name) => pieces.test(name));
  const original: Box = {
    id: "zep-bow-girder",
    kind: "wood",
    x: (girder.x0 + girder.x1) / 2,
    z: girder.z,
    w: girder.x1 - girder.x0,
    d: girder.wide,
    h: girder.thick,
    baseY: keel - girder.thick,
    walkable: true,
    maxHp: shipsOwn,
  };
  addDestructible(g.map.destruction!, { id: original.id!, original, hp: shipsOwn, maxHp: shipsOwn, stage: 0, lining: false });
  g.map.boxes.push({ ...original });
  change(g, { x: original.x, y: keel, z: original.z }, [{ id: original.id!, hp: shipsOwn, stage: 0 }], [original as CoverShape]);
}

/** The way forward for a man on the bomb bay's side of the hole: down through it to the catwalk. */
export function pastTheHole(m: Pick<MissionState, "tally">, p: V3): V3 | undefined {
  if (m.tally.torn === undefined || p.y < keel - 0.6 || p.y > gallery + 1 || p.x > torn.x1) return undefined;
  return { x: torn.x0 + 1.6, y: undersideLevel, z: 0.85 };
}

/** Where it lies in her side once it has struck, its tail out in the open. */
const lodged = { x: 16.4, y: 3.7, z: -8.4 };
const from: V3 = { x: -78, y: 66, z: -230 },
  by: V3 = { x: 6, y: 17, z: -92 };
/** The aeroplane `t` seconds after it was seen; it stays where it struck. */
export function diver(t: number): Flown {
  const k = Math.max(0, Math.min(1, t / crashRules.flight)),
    a = (1 - k) ** 2,
    b = 2 * k * (1 - k),
    c = k * k,
    // The way it goes: the curve's own slope.
    slope = (p: number, q: number, r: number) => 2 * (1 - k) * (q - p) + 2 * k * (r - q),
    dx = slope(from.x, by.x, lodged.x),
    dy = slope(from.y, by.y, lodged.y),
    dz = slope(from.z, by.z, lodged.z);
  return {
    x: from.x * a + by.x * b + lodged.x * c,
    y: from.y * a + by.y * b + lodged.y * c,
    z: from.z * a + by.z * b + lodged.z * c,
    yaw: Math.atan2(dx, -dz),
    pitch: Math.atan2(dy, Math.hypot(dx, dz)),
    roll: 0.75 * Math.sin(k * 7) * (1 - k * 0.6),
  };
}
