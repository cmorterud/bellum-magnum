import {
  adrianShell,
  ankleBoot,
  brodieShell,
  noseShape,
  putteeWrap,
  sculptedHead,
  stahlhelmShell,
  strapBand,
  type FigureMesh,
} from "./figure-geometry";
export type CharacterShape =
  | "sculptHead"
  | "nose"
  | "puttee"
  | "strap"
  | "ankleBoot"
  | "soft"
  | "limb"
  | "tunic"
  | "head"
  | "helmet"
  | "disc"
  | "stock"
  | "coat"
  | "coatHem"
  | "sleeve"
  | "trouser"
  | "foresleeve"
  | "breech"
  | "boot"
  | "palm"
  | "face"
  | "adrian"
  | "stahlhelm"
  | "brodie"
  | "pouch"
  | "slouchCrown"
  | "lemonSqueezer"
  | "kabalak"
  | "serviceCap"
  | "pickelhaube";
type Ring = [number, number, number];
const profiles: Record<Exclude<CharacterShape, "sculptHead" | "nose" | "puttee" | "strap" | "ankleBoot">, Ring[]> = {
  coat: [
    [-0.5, 0.43, 0.43],
    [-0.42, 0.46, 0.44],
    [-0.18, 0.37, 0.37],
    [0.08, 0.45, 0.44],
    [0.3, 0.5, 0.44],
    [0.43, 0.39, 0.34],
    [0.5, 0.24, 0.25],
  ],
  coatHem: [
    [-0.5, 0.5, 0.5],
    [-0.42, 0.5, 0.5],
    [0.05, 0.45, 0.43],
    [0.34, 0.4, 0.38],
    [0.5, 0.39, 0.37],
  ],
  sleeve: [
    [-0.5, 0.32, 0.34],
    [-0.39, 0.36, 0.37],
    [-0.16, 0.4, 0.41],
    [0.1, 0.45, 0.46],
    [0.34, 0.5, 0.5],
    [0.5, 0.42, 0.42],
  ],
  trouser: [
    [-0.5, 0.32, 0.34],
    [-0.34, 0.37, 0.38],
    [-0.03, 0.43, 0.45],
    [0.28, 0.5, 0.5],
    [0.5, 0.43, 0.43],
  ],
  // A forearm's sleeve: tight at the elbow's crease, full below it, bloused over the cuff.
  foresleeve: [
    [-0.5, 0.33, 0.34],
    [-0.4, 0.42, 0.43],
    [-0.27, 0.4, 0.4],
    [0.08, 0.47, 0.47],
    [0.32, 0.5, 0.5],
    [0.5, 0.42, 0.43],
  ],
  // Breeches: full through the thigh, hanging over the band below the knee.
  breech: [
    [-0.5, 0.31, 0.33],
    [-0.36, 0.42, 0.43],
    [-0.02, 0.48, 0.49],
    [0.27, 0.5, 0.5],
    [0.5, 0.42, 0.42],
  ],
  boot: [
    [-0.5, 0.41, 0.44],
    [-0.38, 0.5, 0.5],
    [-0.12, 0.48, 0.48],
    [0.02, 0.39, 0.38],
    [0.18, 0.3, 0.26],
    [0.5, 0.29, 0.24],
  ],
  palm: [
    [-0.5, 0.33, 0.23],
    [-0.28, 0.45, 0.32],
    [0.1, 0.5, 0.34],
    [0.35, 0.45, 0.3],
    [0.5, 0.3, 0.24],
  ],
  face: [
    [-0.5, 0.23, 0.22],
    [-0.35, 0.34, 0.34],
    [-0.16, 0.43, 0.39],
    [0.02, 0.5, 0.44],
    [0.26, 0.46, 0.42],
    [0.46, 0.33, 0.3],
    [0.5, 0.1, 0.12],
  ],
  adrian: [
    [-0.5, 0.48, 0.5],
    [-0.32, 0.5, 0.5],
    [-0.21, 0.43, 0.44],
    [0.02, 0.39, 0.4],
    [0.3, 0.3, 0.33],
    [0.48, 0.13, 0.15],
    [0.5, 0, 0],
  ],
  stahlhelm: [
    [-0.5, 0.48, 0.47],
    [-0.27, 0.5, 0.5],
    [-0.08, 0.44, 0.46],
    [0.13, 0.4, 0.42],
    [0.36, 0.29, 0.32],
    [0.5, 0, 0],
  ],
  // The Brodie bowl: shallow and wide, sitting on its separate flat brim.
  brodie: [
    [-0.5, 0.5, 0.5],
    [-0.3, 0.49, 0.49],
    [-0.02, 0.44, 0.45],
    [0.28, 0.33, 0.34],
    [0.46, 0.14, 0.15],
    [0.5, 0, 0],
  ],
  // Felt hats and the cloth kabalak (Gallipoli, 1915).
  slouchCrown: [
    [-0.5, 0.5, 0.5],
    [-0.25, 0.5, 0.5],
    [0.1, 0.47, 0.48],
    [0.34, 0.42, 0.42],
    [0.48, 0.3, 0.33],
    [0.5, 0.18, 0.24],
  ],
  lemonSqueezer: [
    [-0.5, 0.5, 0.5],
    [-0.25, 0.45, 0.45],
    [0, 0.37, 0.37],
    [0.25, 0.25, 0.25],
    [0.42, 0.11, 0.11],
    [0.5, 0, 0],
  ],
  kabalak: [
    [-0.5, 0.5, 0.49],
    [-0.3, 0.52, 0.51],
    [-0.02, 0.5, 0.49],
    [0.24, 0.46, 0.45],
    [0.4, 0.36, 0.36],
    [0.5, 0.12, 0.12],
  ],
  // August 1914: the British stiff service-dress cap, its crown wider than
  // its band and nearly flat on top; the German leather Pickelhaube under its
  // cloth cover, a tall dome.
  serviceCap: [
    [-0.5, 0.4, 0.42],
    [-0.15, 0.41, 0.43],
    [0.22, 0.47, 0.5],
    [0.4, 0.5, 0.5],
    [0.47, 0.45, 0.46],
    [0.5, 0, 0],
  ],
  pickelhaube: [
    [-0.5, 0.47, 0.5],
    [-0.25, 0.5, 0.5],
    [0, 0.47, 0.48],
    [0.25, 0.38, 0.39],
    [0.42, 0.24, 0.25],
    [0.5, 0, 0],
  ],
  pouch: [
    [-0.5, 0.39, 0.4],
    [-0.4, 0.48, 0.46],
    [-0.1, 0.5, 0.5],
    [0.3, 0.48, 0.48],
    [0.45, 0.43, 0.45],
    [0.5, 0.38, 0.4],
  ],
  soft: [
    [-0.5, 0, 0],
    [-0.43, 0.3, 0.3],
    [-0.25, 0.44, 0.44],
    [0, 0.5, 0.5],
    [0.25, 0.44, 0.44],
    [0.43, 0.3, 0.3],
    [0.5, 0, 0],
  ],
  limb: [
    [-0.5, 0.34, 0.36],
    [-0.35, 0.38, 0.4],
    [0.18, 0.5, 0.5],
    [0.42, 0.48, 0.48],
    [0.5, 0.43, 0.43],
  ],
  tunic: [
    [-0.5, 0.42, 0.44],
    [-0.41, 0.5, 0.49],
    [-0.16, 0.4, 0.42],
    [0.18, 0.48, 0.49],
    [0.35, 0.5, 0.45],
    [0.48, 0.32, 0.33],
    [0.5, 0.25, 0.28],
  ],
  head: [
    [-0.5, 0.23, 0.28],
    [-0.34, 0.37, 0.41],
    [0, 0.5, 0.5],
    [0.29, 0.47, 0.47],
    [0.46, 0.3, 0.32],
    [0.5, 0, 0],
  ],
  helmet: [
    [-0.5, 0.47, 0.47],
    [-0.3, 0.5, 0.5],
    [0, 0.44, 0.44],
    [0.3, 0.32, 0.32],
    [0.5, 0, 0],
  ],
  disc: [
    [-0.5, 0, 0],
    [-0.5, 0.45, 0.45],
    [-0.3, 0.5, 0.5],
    [0.3, 0.5, 0.5],
    [0.5, 0.45, 0.45],
    [0.5, 0, 0],
  ],
  stock: [
    [-0.5, 0.2, 0.22],
    [-0.43, 0.25, 0.27],
    [0.06, 0.31, 0.3],
    [0.2, 0.26, 0.32],
    [0.35, 0.46, 0.49],
    [0.5, 0.46, 0.49],
  ],
};
// Shared low-resolution elliptical rings give cloth and limbs curved silhouettes
// and smooth normals without expensive default sphere meshes on every soldier.
const figures: Partial<Record<CharacterShape, (detail: "near" | "far") => FigureMesh>> = {
  sculptHead: sculptedHead,
  nose: noseShape,
  puttee: putteeWrap,
  strap: strapBand,
  ankleBoot: ankleBoot,
  stahlhelm: stahlhelmShell,
  adrian: adrianShell,
  brodie: brodieShell,
};
const clothShapes = new Set<CharacterShape>(["coat", "sleeve", "foresleeve", "trouser", "breech"]);
export function characterGeometry(shape: CharacterShape, sides = 10): FigureMesh {
  const figure = figures[shape];
  if (figure) return figure(sides >= 12 ? "near" : "far");
  const profile = profiles[shape as keyof typeof profiles],
    positions: number[] = [],
    normals: number[] = [],
    indices: number[] = [],
    uvs: number[] = [];
  for (let ring = 0; ring < profile.length; ring++) {
    const [y, rx, rz] = profile[ring],
      before = profile[Math.max(0, ring - 1)],
      after = profile[Math.min(profile.length - 1, ring + 1)];
    const dy = after[0] - before[0] || 1,
      dx = (after[1] - before[1]) / dy,
      dz = (after[2] - before[2]) / dy;
    for (let s = 0; s <= sides; s++) {
      const a = (s / sides) * Math.PI * 2,
        c = Math.cos(a),
        sn = Math.sin(a);
      let x = rx * c,
        z = rz * sn;
      if (shape === "face") z -= Math.max(0, -sn) ** 16 * Math.exp(-(((y + 0.015) / 0.16) ** 2)) * 0.12;
      if (shape === "boot") z -= Math.max(0, -sn) * Math.max(0, 0.15 - y) * 0.12;
      if (clothShapes.has(shape)) {
        // Loose cloth drags in folds round the limb; the tunic's are shallow.
        const fold =
          shape === "coat"
            ? Math.sin(y * 24 + Math.sin(a * 3)) * Math.sin(a * 5) * 0.012
            : Math.sin(y * 17 + a * 2) * Math.sin(a * 3 + y * 5) * (shape === "breech" ? 0.034 : 0.026);
        x += c * fold;
        z += sn * fold;
      }
      let py = y;
      if (shape === "coatHem") {
        // The skirt of the tunic falls in pleats.
        const pleat = 1 + 0.035 * Math.sin(a * 6) * Math.max(0, 0.2 - y);
        x *= pleat;
        z *= pleat;
      }
      if (shape === "coat") {
        // A man under the tunic: squarer chest, fuller in front, flatter
        // back, shoulders sloping down from the collar.
        x = rx * Math.sign(c) * Math.abs(c) ** 0.82;
        if (sn < 0) z *= 1 + 0.1 * Math.exp(-(((y - 0.18) / 0.2) ** 2));
        else z *= 0.93;
        py = y - 0.11 * Math.max(0, (y - 0.28) / 0.22) * c * c;
      }
      positions.push(x, py, z);
      uvs.push(s / sides, y + 0.5);
      const nx = rz * c,
        ny = -(dx * rz * c * c + dz * rx * sn * sn),
        nz = rx * sn,
        n = Math.hypot(nx, ny, nz);
      normals.push(n ? nx / n : 0, n ? ny / n : ring ? 1 : -1, n ? nz / n : 0);
      if (ring && s < sides) {
        const a = (ring - 1) * (sides + 1) + s,
          b = a + 1,
          d = ring * (sides + 1) + s,
          c = d + 1;
        indices.push(a, d, c, a, c, b);
      }
    }
  }
  for (const end of [0, profile.length - 1]) {
    const [y, rx, rz] = profile[end];
    if (!rx || !rz) continue;
    const center = positions.length / 3,
      sign = end ? 1 : -1;
    positions.push(0, y, 0);
    uvs.push(0.5, 0.5);
    normals.push(0, sign, 0);
    for (let side = 0; side <= sides; side++) {
      const a = (side / sides) * Math.PI * 2;
      positions.push(rx * Math.cos(a), y, rz * Math.sin(a));
      uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
      normals.push(0, sign, 0);
      if (side < sides) indices.push(center, center + 1 + side + (end ? 1 : 0), center + 1 + side + (end ? 0 : 1));
    }
  }
  if (clothShapes.has(shape) || shape === "face" || shape === "boot") {
    const sums = new Array<number>(normals.length).fill(0);
    for (let i = 0; i < indices.length; i += 3) {
      const [a, b, c] = indices.slice(i, i + 3).map((v) => v * 3);
      const ux = positions[b] - positions[a],
        uy = positions[b + 1] - positions[a + 1],
        uz = positions[b + 2] - positions[a + 2];
      const vx = positions[c] - positions[a],
        vy = positions[c + 1] - positions[a + 1],
        vz = positions[c + 2] - positions[a + 2];
      for (const at of [a, b, c]) {
        sums[at] += uy * vz - uz * vy;
        sums[at + 1] += uz * vx - ux * vz;
        sums[at + 2] += ux * vy - uy * vx;
      }
    }
    for (let ring = 0; ring < profile.length; ring++)
      for (let axis = 0; axis < 3; axis++) {
        const a = ring * (sides + 1) * 3 + axis,
          b = a + sides * 3;
        sums[a] = sums[b] = sums[a] + sums[b];
      }
    for (let i = 0; i < sums.length; i += 3) {
      const length = Math.hypot(sums[i], sums[i + 1], sums[i + 2]);
      if (length > 1e-8) for (let axis = 0; axis < 3; axis++) normals[i + axis] = sums[i + axis] / length;
    }
  }
  return { positions, normals, indices, uvs };
}
