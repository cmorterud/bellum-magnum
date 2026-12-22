// Training Grounds straw dummies (bayonet plan PR 7): a hessian sack stuffed
// with straw, hung from a timber frame, as in the real bayonet drill. The
// simulation keeps a stand-in soldier where each sack hangs (its hit spheres
// take the thrust); the renderer hides him and draws this instead.

/** A straw dummy's hit points, and a pop-up figure's: enough that no blow ever fells it. */
export const strawDummyHp = 1e6;

export type DummyPart = {
  name: string;
  shape: "box" | "cylinder";
  at: [number, number, number];
  size: [number, number, number];
  tint: string;
  // Parts that hang from the crossbar swing with the sack.
  hangs?: boolean;
};

export const strawDummyRules = {
  // Crossbar height and the point the sack hangs from.
  bar: 2.3,
  postSpread: 0.75,
  sack: { top: 1.85, bottom: 0.95, diameter: 0.44 },
  // A struck sack swings back off the blade and settles.
  swing: { thrust: 0.42, charge: 0.75, butt: 0.55, settle: 22, rate: 0.42, twist: 0.35 },
};

const timber = "#5e4830",
  hessian = "#86714a",
  straw = "#cdb466",
  cord = "#6f6244";

/** The frame and sack, in the dummy's own frame: -z faces the man coming at it. */
export function strawDummyParts(): DummyPart[] {
  const r = strawDummyRules,
    parts: DummyPart[] = [];
  for (const side of [-1, 1]) {
    parts.push({ name: "frame post", shape: "box", at: [side * r.postSpread, r.bar / 2, 0], size: [0.12, r.bar, 0.12], tint: timber });
    parts.push({ name: "frame foot", shape: "box", at: [side * r.postSpread, 0.05, 0], size: [0.14, 0.1, 0.9], tint: timber });
    parts.push({
      name: "frame brace",
      shape: "box",
      at: [side * r.postSpread * 0.82, r.bar - 0.2, 0],
      size: [0.07, 0.4, 0.07],
      tint: timber,
    });
  }
  parts.push({ name: "frame crossbar", shape: "box", at: [0, r.bar, 0], size: [r.postSpread * 2 + 0.2, 0.12, 0.12], tint: timber });
  const { top, bottom, diameter } = r.sack,
    length = top - bottom;
  parts.push({
    name: "sack cord",
    shape: "cylinder",
    at: [0, (r.bar + top) / 2, 0],
    size: [0.03, r.bar - top, 0.03],
    tint: cord,
    hangs: true,
  });
  parts.push({
    name: "straw sack",
    shape: "cylinder",
    at: [0, bottom + length / 2, 0],
    size: [diameter, length, diameter],
    tint: hessian,
    hangs: true,
  });
  parts.push({
    name: "sack tie",
    shape: "cylinder",
    at: [0, top - 0.04, 0],
    size: [diameter * 0.55, 0.08, diameter * 0.55],
    tint: hessian,
    hangs: true,
  });
  parts.push({
    name: "sack waist cord",
    shape: "cylinder",
    at: [0, bottom + length * 0.55, 0],
    size: [diameter + 0.02, 0.03, diameter + 0.02],
    tint: cord,
    hangs: true,
  });
  // Straw poking out of the tie and a split near the bottom.
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    parts.push({
      name: "straw tuft",
      shape: "box",
      at: [Math.cos(a) * 0.07, top + 0.05, Math.sin(a) * 0.07],
      size: [0.025, 0.12, 0.025],
      tint: straw,
      hangs: true,
    });
  }
  parts.push({
    name: "straw spilling from a split",
    shape: "box",
    at: [0.12, bottom + 0.12, -diameter / 2 + 0.02],
    size: [0.14, 0.07, 0.05],
    tint: straw,
    hangs: true,
  });
  return parts;
}

/**
 * How far the sack swings back off the blade (radians about the crossbar,
 * positive toward its back) and twists, `age` ticks after a blow.
 */
export function strawDummySwing(age: number, kind: "bayonet" | "charge" | "butt" | undefined) {
  const s = strawDummyRules.swing;
  if (kind === undefined || age < 0 || age > s.settle * 5) return { swing: 0, twist: 0 };
  const amp = s[kind === "bayonet" ? "thrust" : kind] * Math.exp(-age / s.settle);
  return { swing: amp * Math.sin(age * s.rate + 0.6), twist: amp * s.twist * Math.sin(age * s.rate * 0.6) };
}
