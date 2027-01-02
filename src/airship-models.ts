// The Zeppelin fitted out with her models made in Blender (art/airship.py): what
// stands on her decks and hangs from her, and the lengths that her rails, stairs
// and girders are put together from. Each piece stands where the map or the shape
// made in code has it (src/render/zeppelin.ts, src/zeppelin-interior.ts), inside
// the box the rules know; those shapes show when no model came.
import type { Box, MapDefinition } from "./map";
import { emptyPainted, type Painted, type PaintedParts, type PartPlace, stand } from "./painted-parts";
import { bombPlaces, type GirderPlace, keelStringers, ringFrames } from "./zeppelin-interior";
import { underZeppelinSkin } from "./zeppelin-light";
import { hullRadius, type Rect, zeppelinHull, zeppelinLevels, zeppelinStep } from "./zeppelin-map";
import { undersideLevel, undersideStairs } from "./zeppelin-underside";

export { airshipModel } from "./place-models";
const { keel } = zeppelinLevels,
  /** The length and the thickness of the girder in the file, and about how long a bay of it is drawn: longer where it is thin. */
  bay = 0.6,
  bayDrawn = { up: 0.7, across: 0.7, along: 1 },
  girderSize = 0.15;

/** The boxes that a model is drawn in place of. */
export const modelled = (id: string) => /^zep-(bow-)?(rail-|tank-|valve-|vent-)|^zep-under-(stern-)?car-wireless$/.test(id);

/** Her fittings by where they are: under her skin, where no sun reaches, in the open, and on each engine car that can come off. */
export interface Fitted {
  inside: Painted;
  outside: Painted;
  loose: Painted[];
}

/** `looseCar` says which of the cars that can fall a box or a car belongs to, -1 for none. `racked` false leaves out the bombs. */
export function fitOut(
  parts: PaintedParts,
  map: Pick<MapDefinition, "boxes" | "zeppelin">,
  looseCar: { box(id: string): number; car(c: Rect): number; count: number } = { box: () => -1, car: () => -1, count: 0 },
  racked = true,
): Fitted {
  const out: Fitted = { inside: emptyPainted(), outside: emptyPainted(), loose: Array.from({ length: looseCar.count }, emptyPainted) },
    layout = map.zeppelin!;
  const under = (p: { x: number; y: number; z: number }) => underZeppelinSkin(p, p),
    put = (group: string, place: PartPlace & { x: number; y: number; z: number }, which = -1) =>
      stand(which >= 0 ? out.loose[which] : under(place) ? out.inside : out.outside, parts, group, place);

  const slopes = new Map<string, Box[]>(),
    flights = new Map<string, Box[]>();
  for (const b of map.boxes) {
    const id = b.id ?? "",
      y = b.baseY ?? 0,
      place = { x: b.x, y, z: b.z, yaw: id.includes("-bow-") || id.includes("-stern-") ? Math.PI : 0 };
    if (/^zep-(bow-)?tank-/.test(id)) put("tank", place);
    else if (/^zep-(bow-)?valve-/.test(id)) put("valve", place);
    else if (/^zep-(bow-)?vent-/.test(id)) put("vent", place);
    else if (/^zep-under-(stern-)?car-wireless$/.test(id)) put("wireless", place);
    else if (/^zep-(bow-)?rail-/.test(id)) {
      // Up a stair the map has a bar to every tread: one rail runs up them all.
      const stair = b.w < zeppelinStep.run + 0.01 && /stair/.test(id) && id.match(/^(.*)-\d+$/);
      if (stair) gather(slopes, stair[1], b);
      else level(put, b, looseCar.box(id));
    } else if (b.walkable && b.h < 0.15 && Math.abs(b.w - zeppelinStep.run) < 0.01) {
      const flight = id.match(/^(.*)-\d+$/);
      if (flight) gather(flights, flight[1], b);
    }
  }
  for (const treads of slopes.values()) handrail(put, treads);
  for (const treads of flights.values()) strings(put, treads);

  for (const place of [...ringFrames(), ...keelStringers()]) girder(out.inside, parts, place);
  for (const bow of [false, true]) {
    const s = bow ? -1 : 1,
      yaw = bow ? Math.PI : 0,
      half = (group: string, x: number, y: number, z: number, scale?: PartPlace["scale"]) =>
        stand(out.inside, parts, group, { x: x * s, y, z: z * s, yaw, scale });
    half("rack", -5.5, keel + 3.4, bombPlaces[0].z);
    for (const at of bombPlaces) {
      half("hook", at.x, keel + 3.4, at.z);
      if (racked) half("bomb", at.x, at.y, at.z, bombScale(at));
    }
  }

  for (const c of layout.engineCars) {
    const which = looseCar.car(c),
      z = (c.z0 + c.z1) / 2,
      inner = z > 0 ? c.z0 : c.z1;
    put("engine", { x: c.x0 - 0.75, y: keel, z }, which);
    // Two of the cars have a stair where it would stand.
    if (!undersideStairs.some((x) => Math.abs(x - c.x1) < 0.5 && z > 0)) put("radiator", { x: c.x1 + 0.1, y: 0.75, z }, which);
    for (const x of [c.x0 + 0.5, c.x1 - 0.5]) strut(put, x, 2.55, 4.65, inner + Math.sign(z) * 0.15, which);
  }
  // The cars slung under her: what holds them, and the stern's engine outside its after end.
  const [control, stern] = layout.slungCars,
    floor = undersideLevel;
  for (const c of layout.slungCars)
    for (const x of [c.x0 + 1.4, c.x1 - 0.4])
      for (const z of [-1.6, 1.6]) strut(put, x, floor + 2.55, zeppelinHull.axis - hullRadius(x) + 0.35, z, -1);
  put("engine", { x: stern.x0 - 0.95, y: floor, z: 0 });
  for (const s of [-1, 1])
    put("radiator", {
      x: stern.x0 + 1,
      y: floor + 0.75,
      z: s > 0 ? stern.z1 + 0.25 : stern.z0 - 0.25,
      yaw: (-s * Math.PI) / 2,
      scale: [0.8, 0.82, 0.75],
    });
  put("helm", { x: control.x1 - 0.75, y: floor, z: 0 });
  put("panel", { x: control.x1 - 0.22, y: floor + 0.92, z: 0 });
  return out;
}
/** Rails on the level, handrails up a slope and the sides of a stair, each box where the map has it: a way that opens in the battle (src/render/airship-leap.ts). */
export function fitWay(parts: PaintedParts, rails: Box[], slopes: Box[][], flights: Box[][]): Painted {
  const out = emptyPainted(),
    put: Put = (group, place) => stand(out, parts, group, place);
  for (const b of rails) level(put, b, -1);
  for (const treads of slopes) handrail(put, treads);
  for (const treads of flights) strings(put, treads);
  return out;
}
type Put = (group: string, place: PartPlace & { x: number; y: number; z: number }, which?: number) => void;
const gather = (into: Map<string, Box[]>, key: string, b: Box) => {
  if (!into.has(key)) into.set(key, []);
  into.get(key)!.push(b);
};
/** The bomb in the file is a metre long. */
export const bombScale = ({ heavy }: { heavy: boolean }) => (heavy ? ([1.5, 1.5, 1.5] as const) : ([1.15, 1.15, 1.15] as const));

/** Metres from a rail's bar, as the map has it, up to the tube and down to the deck. */
const tubeUp = 0.08,
  deckDown = 0.95,
  wireDown = 0.5;
function level(put: Put, b: Box, which: number) {
  const alongX = b.w >= b.d,
    long = alongX ? b.w : b.d,
    yaw = alongX ? 0 : Math.PI / 2,
    y = b.baseY ?? 0,
    // The tube runs on through its last posts.
    run = Math.max(0.1, long - 0.08);
  put("tube", { x: b.x, y: y + tubeUp, z: b.z, yaw, scale: [run + 0.04, 1, 1] }, which);
  put("wire", { x: b.x, y: y + tubeUp - wireDown, z: b.z, yaw, scale: [run, 1, 1] }, which);
  const gaps = Math.max(1, Math.ceil(run / 2.3));
  for (let i = 0; i <= gaps; i++) {
    const at = -run / 2 + (run * i) / gaps;
    put("post", { x: b.x + (alongX ? at : 0), y: y - deckDown, z: b.z + (alongX ? 0 : at), yaw }, which);
  }
}
/** From the first tread of a stair to its last, at half a tread past each. */
function slope(treads: Box[]) {
  const sorted = [...treads].sort((a, b) => a.x - b.x),
    [a, b] = [sorted[0], sorted[sorted.length - 1]],
    dx = b.x - a.x || 1e-6,
    dy = (b.baseY ?? 0) - (a.baseY ?? 0),
    long = Math.hypot(dx, dy) * ((sorted.length - 0.1) / Math.max(1, sorted.length - 1));
  return { sorted, long, pitch: Math.atan2(dy, dx), x: (a.x + b.x) / 2, y: ((a.baseY ?? 0) + (b.baseY ?? 0)) / 2, z: a.z };
}
function handrail(put: Put, treads: Box[]) {
  const { sorted, long, pitch, x, y, z } = slope(treads);
  put("tube", { x, y: y + tubeUp, z, pitch, scale: [long, 1, 1] });
  put("wire", { x, y: y + tubeUp - wireDown, z, pitch, scale: [long, 1, 1] });
  const last = sorted.length - 1,
    gaps = Math.max(1, Math.round(last / 4));
  for (let i = 0; i <= gaps; i++) {
    const b = sorted[Math.round((last * i) / gaps)];
    put("post", { x: b.x, y: (b.baseY ?? 0) - deckDown, z: b.z });
  }
}
function strings(put: Put, treads: Box[]) {
  const { long, pitch, x, y, z } = slope(treads),
    { h, d } = treads[0];
  // Its lips turn in towards the treads that it carries.
  for (const side of [-1, 1])
    put("string", {
      x,
      y: y + h,
      z: z + side * (d / 2 - 0.012),
      yaw: side > 0 ? 0 : Math.PI,
      pitch: side > 0 ? pitch : -pitch,
      scale: [long, 1, 1],
    });
}
function strut(put: Put, x: number, y0: number, y1: number, z: number, which: number) {
  put("strut", { x, y: y0, z, scale: [1, y1 - y0, 1] }, which);
  put("shoe", { x, y: y0, z }, which);
}
/** A girder of the stern half, and the bow's turned about the bomb bay. */
function girder(out: Painted, parts: PaintedParts, { x, y, z, long, run, size }: GirderPlace) {
  const n = Math.max(1, Math.round(long / bayDrawn[run])),
    step = long / n,
    k = size / 0.13,
    scale = [step / bay, k, k] as const,
    // Clear of the gas cells that swell between them.
    off = run === "across" ? z : z - Math.sign(z) * (size / 0.13) * (girderSize / 2 - 0.02);
  for (let i = 0; i < n; i++) {
    const at = (i + 0.5) * step,
      here =
        run === "up"
          ? { x, y: y + at, z: off, pitch: Math.PI / 2, yaw: 0 }
          : run === "along"
            ? { x: x - long / 2 + at, y, z: off, pitch: 0, yaw: 0 }
            : { x, y, z: z - long / 2 + at, pitch: 0, yaw: Math.PI / 2 };
    stand(out, parts, "girder", { ...here, scale });
    stand(out, parts, "girder", { ...here, x: -here.x, z: -here.z, yaw: here.yaw + Math.PI, scale });
  }
}

/** A piece by itself, about its own middle. */
export function single(parts: PaintedParts, group: string, place: PartPlace = {}): Painted {
  const out = emptyPainted();
  stand(out, parts, group, place);
  return out;
}
