import { modelUV } from "./model-surfaces";
import { gripFrame, skeleton, type HandSide, type ViewGrip, type ViewHandPose } from "./view-hand";

// The hands of figures seen from outside, in a few hundred triangles: the
// same bones as the player's own close-up hands (src/view-hand.ts), so the
// palm, fingers and thumb keep a man's proportions. Built in the weapon's
// frame about the grip, where the two-bone arm solver ends the forearm.
type V = readonly [number, number, number];

// The left hand comes up under the fore-end from the near side, the right
// closes on the small of the stock. Both also close on a flag staff or a
// steering wheel lying along -z, so the fingers run well across that line.
const holds: Record<HandSide, { pose: ViewHandPose; grip: ViewGrip }> = {
  left: { pose: "cradle", grip: { along: [0.84, 0.12, -0.52], palm: [0, 1, 0], hold: [0, -0.02, -0.062], at: [0.026, -0.018, 0] } },
  right: { pose: "grip", grip: { along: [-0.1, -0.74, -0.66], palm: [-1, 0, 0], hold: [0, -0.02, -0.062], at: [0.036, -0.008, 0.006] } },
};

export function gripHandGeometry(side: HandSide, detail: "world" | "far" = "world") {
  const mesh = { positions: [] as number[], normals: [] as number[], indices: [] as number[], uvs: [] as number[] },
    { pose, grip } = holds[side],
    { digits, backs } = skeleton(pose),
    frame = gripFrame(side, grip),
    // Bones are a right hand's; the left is its mirror image.
    sign = side === "left" ? -1 : 1,
    far = detail === "far";
  const turned = ([a, b, c]: V): V => [0, 1, 2].map((k) => frame.x[k] * a * sign + frame.y[k] * b + frame.z[k] * c) as unknown as V;
  // A tube through rings, each an ellipse of half width `wide` along `x` and
  // half depth `deep` along `y`, closed by a low dome at the far end.
  function tube(rings: { at: V; x: V; y: V; wide: number; deep: number }[], sides: number) {
    const base = mesh.positions.length / 3,
      last = rings[rings.length - 1];
    rings.forEach(({ at, x, y, wide, deep }, ring) => {
      for (let j = 0; j <= sides; j++) {
        const angle = (j / sides) * Math.PI * 2,
          c = Math.cos(angle),
          s = Math.sin(angle);
        const p = turned([0, 1, 2].map((k) => at[k] + x[k] * c * wide + y[k] * s * deep) as unknown as V),
          n = turned([0, 1, 2].map((k) => (x[k] * c) / wide + (y[k] * s) / deep) as unknown as V),
          length = Math.hypot(...n);
        mesh.positions.push(...p.map((v, k) => v + frame.wrist[k]));
        mesh.normals.push(...n.map((v) => v / length));
        mesh.uvs.push(...modelUV(j / sides, ring / rings.length, "skin"));
        if (ring && j < sides) {
          const a = base + (ring - 1) * (sides + 1) + j,
            b = a + sides + 1;
          face(a, b, b + 1);
          face(a, b + 1, a + 1);
        }
      }
    });
    const out: V = [
      last.x[1] * last.y[2] - last.x[2] * last.y[1],
      last.x[2] * last.y[0] - last.x[0] * last.y[2],
      last.x[0] * last.y[1] - last.x[1] * last.y[0],
    ];
    const tip = mesh.positions.length / 3,
      dome = last.deep * 0.45;
    mesh.positions.push(...turned(last.at.map((v, k) => v + out[k] * dome) as unknown as V).map((v, k) => v + frame.wrist[k]));
    mesh.normals.push(...turned(out));
    mesh.uvs.push(...modelUV(0.5, 1, "skin"));
    for (let j = 0; j < sides; j++) face(tip - sides - 1 + j, tip, tip - sides + j);
  }
  const face = (a: number, b: number, c: number) => mesh.indices.push(...(sign > 0 ? [a, c, b] : [a, b, c]));

  const x: V = [1, 0, 0];
  // The palm, from the wrist to the knuckles: rings across the hand, their
  // y turned over so the tube runs toward the fingers.
  const down: V = [0, -1, 0];
  const rings = [
    // Rounded off, so no corner stands out of the cuff however the wrist is turned.
    { at: [0, 0, 0.012] as V, wide: 0.01, deep: 0.007 },
    { at: [-0.001, 0, -0.001] as V, wide: 0.0275, deep: 0.018 },
    { at: [-0.002, -0.003, -0.022] as V, wide: 0.034, deep: 0.0195 },
    { at: [-0.002, -0.004, -0.06] as V, wide: 0.042, deep: 0.0175 },
    { at: [-0.0005, -0.002, -0.084] as V, wide: 0.0425, deep: 0.0145 },
    { at: [-0.001, -0.004, -0.0955] as V, wide: 0.036, deep: 0.008 },
  ];
  tube(
    (far ? [rings[0], rings[1], rings[4]] : rings).map((ring) => ({ ...ring, x, y: down })),
    far ? 6 : 10,
  );
  digits.forEach((chain, d) => {
    const thumb = d === 4;
    // A finger is rooted a little inside the palm and slighter there, so no gap
    // opens as it bends and no edge stands out of the knuckles.
    const root = chain[0].a.map((v, k) => v - (chain[0].b[k] - v) * (thumb ? 0 : 0.15)) as unknown as V;
    const joints = chain.map((bone, i) => ({ at: i ? bone.a : root, wide: bone.ra, deep: bone.ra / (bone.flat ?? 1), i }));
    const end = chain[2];
    joints.push({ at: end.b, wide: end.rb * 0.92, deep: (end.rb * 0.92) / (end.flat ?? 1), i: 2 });
    const shown = far ? joints.filter((_, i) => i !== 2) : joints;
    tube(
      shown.map(({ at, wide, deep, i }, n) => {
        // Across a joint the ring lies halfway between the two bones.
        const back = backs[d][i],
          before = n && i ? backs[d][i - 1] : back,
          middle = back.map((v, k) => v + (n < shown.length - 1 ? before[k] : v)),
          length = Math.hypot(...middle);
        const up = middle.map((v) => v / length) as unknown as V,
          along = [0, 1, 2].map((k) => chain[i].b[k] - chain[i].a[k]),
          side = [up[1] * along[2] - up[2] * along[1], up[2] * along[0] - up[0] * along[2], up[0] * along[1] - up[1] * along[0]],
          size = Math.hypot(...side);
        return {
          at,
          x: side.map((v) => v / size) as unknown as V,
          y: up,
          wide: wide * (n ? 1 : thumb ? 1.15 : 0.9),
          deep: deep * (n || thumb ? 1 : 0.65),
        };
      }),
      far ? 4 : 6,
    );
  });
  // The web of skin and muscle from the thumb to the first finger.
  if (!far) {
    const { a, b } = digits[4][0];
    const from = a.map((v, k) => v + (b[k] - v) * 0.62) as unknown as V,
      to: V = [-0.012, 0, -0.056];
    const way = Math.hypot(to[0] - from[0], to[1] - from[1]),
      y: V = [-(to[1] - from[1]) / way, (to[0] - from[0]) / way, 0];
    tube(
      [
        { at: from, x: [0, 0, -1], y, wide: 0.015, deep: 0.0095 },
        { at: to, x: [0, 0, -1], y, wide: 0.021, deep: 0.0125 },
      ],
      6,
    );
  }
  return mesh;
}
