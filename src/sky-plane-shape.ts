// The aeroplanes that pass over a battlefield (src/sky-life.ts) as solid
// shapes, nose toward -z: seen from the ground, so mostly from below. The ones
// a mission is flown in have far more to them: src/flight/aircraft.ts.
import { Shape, tint, type P3 } from "./flight/shape";
import { crossOn, roundelOn, wing, type Wing } from "./flight/wing";
import type { AircraftType } from "./sky-life";

const aircraftLength = (type: AircraftType) => (type.kind === "twoSeater" ? 7.2 : 6.6);
/** Where its nose is, in front of the middle. */
export const aircraftNose = (type: AircraftType) => -aircraftLength(type) / 2;

/** Made a piece at a time: a frame between pieces, and none of them is held up. */
export function* airframe(type: AircraftType): Generator<void, Shape> {
  const s = new Shape(),
    cloth = tint(type.fabric),
    under = tint(type.fabric, 0.82),
    wood = tint("#3b2e22"),
    dark = tint("#1d1c1a"),
    nose = aircraftNose(type),
    two = type.kind === "twoSeater",
    german = type.marking === "cross",
    // Outside in: British blue, white and red; French the other way about.
    rings = type.marking === "cocarde" ? ["#b3261e", "#ece9df", "#25346b"] : ["#25346b", "#ece9df", "#b3261e"];
  // Body: cowling, then cloth running down to the tail.
  const body = (
    [
      [0, 0, 0.36, 0.38],
      [0.12, 0, 0.47, 0.49],
      [0.6, 0, 0.5, 0.52],
      [2.6, 0.02, 0.46, 0.5],
      [4.6, 0.08, 0.3, 0.34],
      [aircraftLength(type) - 0.1, 0.14, 0.05, 0.14],
    ] as const
  ).map(([z, y, w, h]) =>
    Array.from({ length: 12 }, (_, i): P3 => {
      const t = (-i / 12) * Math.PI * 2,
        c = Math.cos(t),
        n = Math.sin(t);
      return [Math.sign(c) * Math.abs(c) ** 0.7 * w, y + Math.sign(n) * Math.abs(n) ** 0.7 * h, nose + z];
    }),
  );
  s.loft(body.slice(0, 3), tint(type.metal));
  s.loft(body.slice(2), cloth);
  s.disc([0, 0, nose], [0, 0, -1], 0.37, dark, 12);
  for (const z of two ? [2.5, 3.7] : [2.5]) {
    s.box(0, 0.5, nose + z, 0.52, 0.08, 0.66, dark);
    s.ball([0, 0.68, nose + z], 0.13, 0.16, 0.14, tint("#4a2f1c"), 8, 5);
  }
  yield;
  // Wings, ribs showing through the cloth.
  const span = two ? 12.6 : type.kind === "scout" ? 9 : 9.5,
    chord = type.kind === "monoplane" ? 1.85 : two ? 1.75 : 1.5,
    made = { rib: 0.6, tip: 0.8, top: cloth, under, wired: german } as const;
  const marked = (w: Wing, over: boolean, r: number) => {
    for (const side of [-1, 1]) {
      const x = side * Math.abs(w.x1) * 0.72,
        z = w.z + w.chord * 0.45;
      if (german) crossOn(s, w, x, z, r, over);
      else roundelOn(s, w, x, z, r, rings, over, false);
    }
  };
  if (type.kind === "monoplane") {
    const w: Wing = { ...made, x0: -span / 2, x1: span / 2, y: -0.15, z: nose + 1, chord };
    wing(s, w);
    yield;
    marked(w, true, 0.55);
    marked(w, false, 0.55);
    // The post above him that the wires go to.
    s.tube([0, 0.4, nose + 1.6], [0, 0.95, nose + 1.6], 0.035, wood, 5);
    for (const side of [-1, 1])
      for (const x of [1.8, 3.4]) s.tube([0, 0.93, nose + 1.6], [side * x, 0, nose + 1.6], 0.012, tint("#8d8f8c"), 3);
  } else {
    // A Nieuport's lower wing is a narrow one.
    const half = (span / 2) * (two ? 0.92 : 0.88),
      deep = type.marking === "cocarde" ? chord * 0.55 : chord,
      out = span / 2,
      upper: Wing = { ...made, x0: -out, x1: out, y: 1.05, z: nose + 1.9 - chord / 2, chord, aileron: [out * 0.55, out - 0.6] },
      lower: Wing = { ...made, x0: -half, x1: half, y: -0.5, z: nose + 2.05 - deep / 2, chord: deep, rise: 0.02 };
    wing(s, upper);
    yield;
    wing(s, lower);
    yield;
    marked(upper, true, chord * 0.4);
    marked(lower, false, deep * 0.4);
    for (const side of [-1, 1]) {
      const bays = two ? [2.2, 4.6] : [3.1];
      bays.forEach((x, i) => {
        for (const k of [0.14, 0.68])
          s.tube([side * x, -0.44 + x * 0.02, lower.z + k * deep], [side * x, 1.06, upper.z + k * chord], 0.035, wood, 5);
        const inner = i ? bays[i - 1] : 0.45;
        s.tube([side * inner, -0.42, nose + 1.8], [side * x, 1.06, nose + 1.8], 0.012, tint("#8d8f8c"), 3);
        s.tube([side * inner, 1.06, nose + 1.8], [side * x, -0.42, nose + 1.8], 0.012, tint("#8d8f8c"), 3);
      });
      for (const z of [1.45, 2.3]) s.tube([side * 0.36, 0.38, nose + z], [side * 0.5, 1.06, nose + z], 0.03, wood, 5);
    }
  }
  yield;
  // Tailplane, fin and the rudder in its country's colours.
  const tail = two ? 1.8 : 1.5;
  wing(s, { ...made, x0: -tail, x1: tail, y: 0.14, z: nose + 6, chord: 1.05, tip: 0.7 }, false);
  s.box(0, 0.6, nose + 6.55, 0.06, 0.8, 0.7, cloth);
  if (german) {
    s.box(0, 0.62, nose + 7.1, 0.06, 1, 0.42, tint("#e8e6dc"));
    s.box(0, 0.62, nose + 7.1, 0.08, 0.7, 0.12, dark);
    s.box(0, 0.62, nose + 7.1, 0.08, 0.12, 0.36, dark);
  } else ["#25346b", "#ece9df", "#b3261e"].forEach((c, i) => s.box(0, 0.62, nose + 6.97 + i * 0.15, 0.06, 1, 0.15, tint(c)));
  // Two wheels on their legs.
  for (const side of [-1, 1]) {
    s.tube([side * 0.7, -1.15, nose + 1.4], [side * 0.82, -1.15, nose + 1.4], 0.33, dark, 14, 0.33, true);
    for (const z of [1.1, 1.9]) s.tube([side * 0.36, -0.4, nose + z], [side * 0.7, -1.15, nose + 1.4], 0.032, wood, 5);
  }
  s.tube([-0.7, -1.15, nose + 1.4], [0.7, -1.15, nose + 1.4], 0.03, wood, 5);
  return s;
}
