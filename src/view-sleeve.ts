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
  const rings = [...wristRings, 0.015, 0.035, 0.06, 0.085];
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
      const lit = 1 - 0.75 * smooth(0.012, 0.05, up);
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

type Cloth = Exclude<SleeveCut, "anzac">;
const fields = new Map<Cloth, ClothField>();
const clothOf = (cut: Cloth, length: number) => {
  const edge = mouth + cuffs[cut].height,
    top = length + 0.012;
  if (!fields.has(cut)) fields.set(cut, sleeveFolds(mouth, edge, top));
  return { field: fields.get(cut)!, edge, top };
};
/** The picture that goes with sleeveGeometry's own places on it. */
export function sleevePicture(cut: Cloth, length: number, size?: number) {
  const { field, edge, top } = clothOf(cut, length);
  return sleevePixels(field, mouth, edge, top, size);
}

export function sleeveGeometry(cut: SleeveCut, length: number, sides = 48): ViewMesh {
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
  const cloth = cut === "anzac" ? undefined : clothOf(cut, length).field;
  const mesh: ViewMesh = { positions: [], normals: [], indices: [], uvs: [], colors: [] },
    first = rings[0].up,
    span = top - Math.min(first, mouth);
  rings.forEach((ring, k) => {
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2,
        c = Math.cos(a),
        n = Math.sin(a);
      const up = ring.up + ring.slant * n,
        fold = ring.fold && cloth ? cloth.height(s / sides, ring.up) * Math.min(1, ring.fold * 2) : 0;
      let r = ring.radius + fold;
      // A bare forearm: broad and flat at the wrist, the muscle fuller on one side.
      let rx = r,
        rz = r * 1.04;
      if (cut === "anzac") {
        r += 0.003 * Math.sin(a + 0.8) * smooth(0.1, 0.22, ring.up);
        [rx, rz] = bareWrist(ring.up, r);
      }
      mesh.positions.push(rx * c, -length + up, rz * n);
      mesh.uvs.push(s / sides, clamp((up - Math.min(first, mouth)) / span));
      // Creased cloth is dim in its folds, so the crowns are lifted to match the figure's sleeve.
      const lit = cut === "anzac" ? 1 : 1.12;
      mesh.colors.push(ring.shade[0] * lit, ring.shade[1] * lit, ring.shade[2] * lit, 1);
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
