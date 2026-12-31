// The player's own forearm, seen close in first person: a service-dress
// sleeve that narrows to the wrist, bunches above the cuff and creases at the
// elbow, its turned cuff a fold of the same cloth standing a few millimetres
// proud with a real opening the wrist comes out of. ANZAC sleeves are rolled
// above the elbow, so theirs is the bare forearm.
//
// Built in the elbow's frame (y runs up the forearm; the wrist joint is at
// -length), one mesh in the sleeve's tint, the cuff's shade in vertex colours.
import { type ClothField, sleeveFolds, sleevePixels } from "./view-cloth";
import type { ViewMesh } from "./view-hand";

export type SleeveCut = "german" | "french" | "british" | "ottoman" | "anzac";
interface Cuff {
  // Height of the turned part, how far its top edge slants round the arm.
  height: number;
  slant: number;
  shade: readonly [number, number, number];
}
const cuffs: Record<Exclude<SleeveCut, "anzac">, Cuff> = {
  // The Bluse's deep turned-back cuff.
  german: { height: 0.072, slant: 0, shade: [0.88, 0.93, 0.9] },
  french: { height: 0.06, slant: 0.007, shade: [0.95, 0.97, 0.99] },
  british: { height: 0.05, slant: 0, shade: [0.95, 0.94, 0.92] },
  ottoman: { height: 0.045, slant: 0, shade: [0.94, 0.92, 0.89] },
};
// Where the cuff opens, up from the wrist joint, and how far it stands off the sleeve.
const mouth = 0.02,
  proud = 0.0052;
const clamp = (x: number) => Math.max(0, Math.min(1, x));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

/** Half width of the forearm, `up` metres from the wrist: what a badge is sewn to. */
export function sleeveRadius(cut: SleeveCut, up: number) {
  if (cut === "anzac") return 0.0245 + 0.019 * smooth(0.02, 0.24, up);
  const sleeve = 0.0405 + 0.0155 * smooth(0.04, 0.32, up);
  return up < mouth + cuffs[cut].height ? sleeve + proud : sleeve;
}

// Half width and half depth of the bare wrist, `up` metres from its joint: it
// meets the hand's own (src/view-hand.ts), and is closed below the joint with
// a round end the hand turns about.
const bareWrist = (up: number, r: number): [number, number] => {
  const wrist = 1 - smooth(0.02, 0.13, up),
    end = up < 0 ? Math.sqrt(Math.max(0.004, 1 - (up / wristEnd) ** 2)) : 1;
  return [r * (1 + 0.16 * wrist) * end, r * (1 - 0.2 * wrist) * end];
};
const wristEnd = 0.019,
  wristRings = [-wristEnd, -0.0185, -0.017, -0.0135, -0.008, 0];

/** The bare wrist that runs up inside a cuff, in the same frame as the sleeve. */
export function wristGeometry(length: number, sides = 24): ViewMesh {
  // No farther than the cuff hides it, or it would come through the cloth as it leans.
  const rings = [...wristRings, 0.012, 0.026, 0.042];
  return tube(
    rings.map((up) => ({ up, radii: bareWrist(up, 0.0245 + 0.05 * Math.max(0, up)) })),
    length,
    sides,
  );
}
function tube(rings: { up: number; radii: [number, number] }[], length: number, sides: number): ViewMesh {
  const mesh: ViewMesh = { positions: [], normals: [], indices: [], uvs: [], colors: [] };
  rings.forEach(({ up, radii: [rx, rz] }, k) => {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2;
      mesh.positions.push(rx * Math.cos(a), -length + up, rz * Math.sin(a));
      mesh.uvs.push(s / sides, k / (rings.length - 1));
      // In the shade of the cuff's mouth.
      const lit = 1 - 0.8 * smooth(0.012, 0.042, up);
      mesh.colors.push(lit, lit * 0.97, lit * 0.95, 1);
      if (k && s < sides) {
        const p = (k - 1) * (sides + 1) + s,
          q = k * (sides + 1) + s;
        mesh.indices.push(p, q, q + 1, p, q + 1, p + 1);
      }
    }
  });
  smoothNormals(mesh, rings.length, sides);
  return mesh;
}

// One picture serves every army, drawn for a cuff of this height and a forearm
// this long; each cut lays its own cuff and sleeve on those parts of it.
const drawnEdge = mouth + 0.057,
  drawnTop = 0.372;
const onPicture = (up: number, edge: number, top: number) =>
  up < edge
    ? mouth + ((up - mouth) * (drawnEdge - mouth)) / (edge - mouth)
    : drawnEdge + ((up - edge) * (drawnTop - drawnEdge)) / (top - edge);
let folded: ClothField | undefined;
const cloth = () => (folded ??= sleeveFolds(mouth, drawnEdge, drawnTop));
export const sleevePicture = (size?: number) => sleevePixels(cloth(), mouth, drawnEdge, drawnTop, size);

/** What the cloth's colour is multiplied by for this mesh: its own colours stop at 1, and brass is brighter than khaki. */
export const sleeveGain = 1.7;

/** Buttons sewn on by the seam: how far up, how large, and of what against the cloth's own colour. */
interface Buttons {
  up: readonly number[];
  size: number;
  metal: readonly [number, number, number];
}
const buttons: Record<Exclude<SleeveCut, "anzac">, Buttons> = {
  // Two on the turned cuff, painted field grey.
  german: { up: [0.041, 0.071], size: 0.0088, metal: [1.15, 1.05, 1.05] },
  french: { up: [0.042, 0.06], size: 0.0068, metal: [1.35, 1.05, 0.75] },
  // Small ones of dulled brass.
  british: { up: [0.036, 0.0485, 0.061], size: 0.0062, metal: [1.6, 1.2, 0.62] },
  ottoman: { up: [0.044], size: 0.0085, metal: [1.5, 1.12, 0.6] },
};
/** Where round the left and the right sleeve they sit: on the side of the seam that faces him. */
const buttonsAt = [0.07, 0.2] as const;
/** Out from a button's middle, how high it stands there, and its light: its foot, its edge, a rim, and a face a little hollow. */
const turnedButton = [
  [1, -0.3, 0.3],
  [1.02, 0.18, 0.6],
  [0.9, 0.34, 1.1],
  [0.76, 0.3, 0.72],
  [0.5, 0.36, 1],
  [0.02, 0.42, 1.08],
] as const;
function sewButtons(
  mesh: ViewMesh,
  cut: Exclude<SleeveCut, "anzac">,
  length: number,
  round: number,
  stand: (up: number) => number,
  sides = 14,
) {
  const { up: rows, size, metal } = buttons[cut],
    a = round * Math.PI * 2,
    out = [Math.cos(a), 0, Math.sin(a)],
    side = [-Math.sin(a), 0, Math.cos(a)];
  for (const up of rows) {
    const first = mesh.positions.length / 3,
      foot = stand(up);
    turnedButton.forEach(([far, high, light], k) => {
      const [inner, outer] = [turnedButton[Math.min(k + 1, turnedButton.length - 1)], turnedButton[Math.max(k - 1, 0)]],
        // Across the slope of its section.
        slope = Math.atan2(outer[0] - inner[0], inner[1] - outer[1]);
      for (let s = 0; s <= sides; s++) {
        const t = (s / sides) * Math.PI * 2,
          x = Math.cos(t),
          y = Math.sin(t),
          n = [Math.cos(slope), Math.sin(slope)];
        for (const r of [0, 1, 2]) {
          mesh.positions.push(out[r] * (foot + high * size) + side[r] * x * far * size + (r === 1 ? y * far * size - length + up : 0));
          mesh.normals.push(out[r] * n[1] + side[r] * x * n[0] + (r === 1 ? y * n[0] : 0));
        }
        // A plain spot of the picture, drawn out large: metal has no weave.
        mesh.uvs.push(0.3 + x * far * 0.0006, 0.6 + y * far * 0.0006);
        mesh.colors.push(...metal.map((m) => Math.min(1, (m * light) / sleeveGain)), 1);
        if (k && s < sides) {
          const p = first + (k - 1) * (sides + 1) + s,
            q = p + sides + 1;
          mesh.indices.push(p, q + 1, p + 1, p, q, q + 1);
        }
      }
    });
  }
}

export function sleeveGeometry(cut: SleeveCut, length: number, side: "left" | "right" = "left", sides = 48): ViewMesh {
  type Ring = { up: number; radius: number; shade: readonly [number, number, number]; fold: number; slant: number };
  const rings: Ring[] = [],
    white = [1, 1, 1] as const,
    dim = (s: readonly number[], k: number) => s.map((v) => v * k) as unknown as readonly [number, number, number];
  const top = length + 0.012;
  if (cut === "anzac") {
    for (let i = 1 - wristRings.length; i <= 28; i++) {
      const up = i < 0 ? wristRings[i + wristRings.length - 1] : (top * i) / 28;
      rings.push({ up, radius: sleeveRadius(cut, up), shade: white, fold: 0, slant: 0 });
    }
  } else {
    const { height, slant, shade } = cuffs[cut],
      edge = mouth + height,
      at = (up: number) => 0.0405 + 0.0155 * smooth(0.04, 0.32, up);
    const cuff = at(mouth) + proud;
    // Up inside the opening, then round its lip and up the outside.
    rings.push(
      { up: mouth + 0.05, radius: cuff - 0.013, shade: dim(shade, 0.12), fold: 0, slant: 0 },
      { up: mouth + 0.02, radius: cuff - 0.0085, shade: dim(shade, 0.25), fold: 0, slant: 0 },
      { up: mouth + 0.004, radius: cuff - 0.006, shade: dim(shade, 0.5), fold: 0.2, slant: 0 },
      { up: mouth, radius: cuff - 0.003, shade: dim(shade, 0.9), fold: 0.3, slant: 0 },
      { up: mouth + 0.0012, radius: cuff - 0.0004, shade: dim(shade, 1.08), fold: 0.3, slant: 0 },
      { up: mouth + 0.004, radius: cuff, shade, fold: 0.3, slant: 0 },
      // A row of stitching a finger's breadth from the edge.
      { up: mouth + 0.0075, radius: cuff, shade, fold: 0.3, slant: 0 },
      { up: mouth + 0.009, radius: cuff - 0.0008, shade: dim(shade, 0.72), fold: 0.3, slant: 0 },
      { up: mouth + 0.0105, radius: cuff, shade, fold: 0.3, slant: 0 },
    );
    for (let i = 1; i <= 6; i++) {
      const up = mouth + 0.0105 + ((height - 0.014) * i) / 6;
      rings.push({ up, radius: at(up) + proud, shade, fold: 0.35, slant: (slant * i) / 6 });
    }
    // The fold's top edge, and the shadow it throws on the sleeve behind.
    rings.push(
      { up: edge - 0.001, radius: at(edge) + proud * 0.95, shade: dim(shade, 1.08), fold: 0.35, slant },
      { up: edge, radius: at(edge) + proud * 0.55, shade: dim(shade, 0.8), fold: 0.35, slant },
      { up: edge - 0.0004, radius: at(edge) - 0.0012, shade: dim(white, 0.42), fold: 0.35, slant },
      { up: edge + 0.004, radius: at(edge) - 0.0004, shade: dim(white, 0.7), fold: 0.6, slant },
    );
    const from = edge + 0.009;
    for (let i = 0; i <= 44; i++) {
      const up = from + ((top - from) * i) / 44;
      rings.push({ up, radius: at(up), shade: white, fold: 1, slant: slant * (1 - smooth(0, 8, i)) });
    }
  }
  const edge = cut === "anzac" ? 0 : mouth + cuffs[cut].height,
    /** How far the cloth stands off, and where on the picture it lies. */
    folds = (u: number, up: number) => cloth().height(u, onPicture(up, edge, top));
  const mesh: ViewMesh = { positions: [], normals: [], indices: [], uvs: [], colors: [] },
    first = rings[0].up;
  rings.forEach((ring, k) => {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2,
        c = Math.cos(a),
        n = Math.sin(a);
      const up = ring.up + ring.slant * n,
        fold = ring.fold ? folds(s / sides, ring.up) * Math.min(1, ring.fold * 2) : 0;
      let r = ring.radius + fold;
      // A bare forearm: broad and flat at the wrist, the muscle fuller on one side.
      let rx = r,
        rz = r * 1.04;
      if (cut === "anzac") {
        r += 0.003 * Math.sin(a + 0.8) * smooth(0.1, 0.22, ring.up);
        [rx, rz] = bareWrist(ring.up, r);
      }
      mesh.positions.push(rx * c, -length + up, rz * n);
      mesh.uvs.push(
        s / sides,
        cut === "anzac"
          ? clamp((up - first) / (top - first))
          : clamp((onPicture(up - ring.slant * n, edge, top) - mouth) / (drawnTop - mouth)),
      );
      // Creased cloth is dim in its folds, so the crowns are lifted to match the figure's sleeve.
      const lit = cut === "anzac" ? 1 : 0.86 / sleeveGain;
      mesh.colors.push(ring.shade[0] * lit, ring.shade[1] * lit, ring.shade[2] * lit, 1);
      if (k && s < sides) {
        const p = (k - 1) * (sides + 1) + s,
          q = k * (sides + 1) + s;
        mesh.indices.push(p, q, q + 1, p, q + 1, p + 1);
      }
    }
  });
  smoothNormals(mesh, rings.length, sides);
  if (cut !== "anzac") {
    const round = buttonsAt[side === "left" ? 0 : 1];
    sewButtons(mesh, cut, length, round, (up) => sleeveRadius(cut, up) + 0.7 * folds(round, up));
  }
  return mesh;
}

function smoothNormals(mesh: ViewMesh, rings: number, sides: number) {
  const sums = new Float64Array(mesh.positions.length),
    P = mesh.positions;
  for (let i = 0; i < mesh.indices.length; i += 3) {
    const [a, b, c] = [mesh.indices[i] * 3, mesh.indices[i + 1] * 3, mesh.indices[i + 2] * 3];
    const ux = P[b] - P[a],
      uy = P[b + 1] - P[a + 1],
      uz = P[b + 2] - P[a + 2],
      vx = P[c] - P[a],
      vy = P[c + 1] - P[a + 1],
      vz = P[c + 2] - P[a + 2];
    for (const v of [a, b, c]) {
      sums[v] += uy * vz - uz * vy;
      sums[v + 1] += uz * vx - ux * vz;
      sums[v + 2] += ux * vy - uy * vx;
    }
  }
  // The seam's two edges share one normal.
  for (let k = 0; k < rings; k++)
    for (let axis = 0; axis < 3; axis++) {
      const a = k * (sides + 1) * 3 + axis,
        b = a + sides * 3;
      sums[a] = sums[b] = sums[a] + sums[b];
    }
  for (let i = 0; i < sums.length; i += 3) {
    const l = Math.hypot(sums[i], sums[i + 1], sums[i + 2]) || 1;
    mesh.normals.push(sums[i] / l, sums[i + 1] / l, sums[i + 2] / l);
  }
}
