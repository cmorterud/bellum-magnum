import type { RevetmentStyle } from "./trench-dressing";

// Polish D3 PR 1: what a shelled trench wall looks like. Presentation only;
// the simulation still stages a lining panel 0 (intact) -> 1 (damaged) ->
// 2 (gone with its backing). Damaged panels splinter and lean out over the
// floor, burst bags spill their sand, and a panel that has gone leaves its
// wreckage on the trench floor. Pieces are boxes placed in world space.

export type RevetmentPiece = {
  name: string;
  tint: string;
  x: number;
  y: number;
  z: number;
  w: number;
  h: number;
  d: number;
  // Euler angles in degrees (PlayCanvas order: x, then y, then z).
  rx: number;
  ry: number;
  rz: number;
};

export type RevetmentPanel = {
  x: number;
  z: number;
  w: number;
  d: number;
  h: number;
  base: number;
  // +1 when the trench floor lies toward +x of the panel, -1 toward -x.
  floorSide: 1 | -1;
  style: RevetmentStyle;
  seed: number;
  // Height of the trench floor at the panel's foot.
  floor: number;
};

const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};
export const revetmentTints: Record<RevetmentStyle, string> = {
  timber: "#6a553b",
  corrugated: "#6f6a60",
  sandbag: "#7d6f52",
  wicker: "#7a5c38",
  concrete: "#8a877f",
};
const sand = "#9a8a66",
  burst = "#5f5541",
  earth = "#5c4c38",
  post = "#493d2f",
  splinter = "#8a7553";

// A seed from a panel id ("lining-3-7").
export function panelSeed(id: string) {
  return [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 100003, 7);
}

// The damaged panel: boards or sheets lean out, some missing or snapped;
// sandbag walls lose their top courses and spill burst bags at the foot.
export function damagedRevetment(p: RevetmentPanel): RevetmentPiece[] {
  const out: RevetmentPiece[] = [],
    r = (k: number) => hash(p.seed * 7.13 + k * 3.7);
  const face = p.x + (p.floorSide * p.w) / 2;
  const footX = face + p.floorSide * 0.22;
  // Tilting about z by +a tips the top toward -x; toward the floor is -side.
  const lean = (degrees: number) => -p.floorSide * degrees;
  if (p.style === "sandbag") {
    const rows = Math.max(2, Math.round(p.h / 0.2)),
      keep = Math.max(1, Math.round(rows * 0.55));
    const bagH = p.h / rows,
      perRow = Math.max(1, Math.round(p.d / 0.5)),
      bagD = p.d / perRow;
    for (let row = 0; row < keep; row++)
      for (let i = 0; i < perRow; i++) {
        // The top surviving course is ragged: some bags gone.
        if (row === keep - 1 && r(row * 5 + i) < 0.35) continue;
        const shift = row % 2 ? bagD * 0.25 : -bagD * 0.25;
        out.push({
          name: "sandbag",
          tint: (row + i) % 3 ? revetmentTints.sandbag : "#716449",
          x: p.x + p.floorSide * (row === keep - 1 ? r(i + 40) * 0.06 : 0),
          y: p.base + (row + 0.5) * bagH,
          z: Math.max(p.z - p.d / 2 + bagD / 2, Math.min(p.z + p.d / 2 - bagD / 2, p.z - p.d / 2 + (i + 0.5) * bagD + shift)),
          w: p.w + 0.04,
          h: bagH * 0.94,
          d: bagD * 0.94,
          rx: 0,
          ry: (r(row + i * 9) - 0.5) * 8,
          rz: lean(r(row * 3 + i) * 5),
        });
      }
    // Burst bags slumped at the foot, and the sand they spilled.
    for (let i = 0; i < 2; i++)
      out.push({
        name: "burst sandbag",
        tint: burst,
        x: footX + p.floorSide * r(i + 60) * 0.2,
        y: p.floor + 0.05,
        z: p.z + (r(i + 70) - 0.5) * p.d * 0.7,
        w: 0.42,
        h: 0.1,
        d: 0.3,
        rx: (r(i + 80) - 0.5) * 14,
        ry: r(i + 90) * 90,
        rz: (r(i + 95) - 0.5) * 12,
      });
    out.push({
      name: "spilled sand",
      tint: sand,
      x: footX,
      y: p.floor + 0.03,
      z: p.z + (r(99) - 0.5) * 0.2,
      w: 0.55,
      h: 0.07,
      d: p.d * 0.8,
      rx: 0,
      ry: (r(98) - 0.5) * 20,
      rz: lean(4),
    });
    return out;
  }
  const tint = revetmentTints[p.style];
  const boards = p.style === "corrugated" ? 2 : 4,
    boardH = p.h / boards;
  for (let i = 0; i < boards; i++) {
    const roll = r(i);
    // The top board is the one most often gone.
    if (i === boards - 1 && roll < 0.45) continue;
    const snapped = roll > 0.75,
      tilt = i === 0 ? roll * 4 : 8 + roll * (p.style === "corrugated" ? 22 : 30);
    const length = p.d * (snapped ? 0.5 + r(i + 20) * 0.2 : 0.96),
      along = snapped ? (r(i + 30) - 0.5) * (p.d - length) : 0;
    // Pivot about the board's foot: the centre swings out over the floor.
    const y0 = p.base + i * boardH,
      rad = (tilt * Math.PI) / 180;
    out.push({
      name: p.style === "timber" ? "wood" : `${p.style} revetment`,
      tint,
      x: p.x + p.floorSide * ((Math.sin(rad) * boardH) / 2 + i * 0.015),
      y: y0 + (Math.cos(rad) * boardH) / 2,
      z: p.z + along,
      w: p.w * (p.style === "corrugated" ? 0.5 : 1),
      h: boardH * 0.92,
      d: length,
      rx: 0,
      ry: (r(i + 10) - 0.5) * 10,
      rz: lean(tilt),
    });
  }
  // One post stands; the other leans out with its split tip.
  const tipped = r(50) < 0.5 ? -1 : 1;
  for (const end of [-1, 1]) {
    const tilt = end === tipped ? 12 + r(51) * 14 : r(52) * 3,
      rad = (tilt * Math.PI) / 180,
      ph = p.h * 0.92;
    out.push({
      name: "wood post",
      tint: post,
      x: p.x + (p.floorSide * Math.sin(rad) * ph) / 2,
      y: p.base + (Math.cos(rad) * ph) / 2,
      z: p.z + end * (p.d / 2 - 0.08),
      w: p.w + 0.05,
      h: ph,
      d: 0.12,
      rx: 0,
      ry: 0,
      rz: lean(tilt),
    });
  }
  // Splinters on the floor and the backing earth that came through.
  for (let i = 0; i < 3; i++)
    out.push({
      name: "splinter",
      tint: splinter,
      x: footX + p.floorSide * r(i + 61) * 0.35,
      y: p.floor + 0.02,
      z: p.z + (r(i + 71) - 0.5) * p.d,
      w: 0.05,
      h: 0.03,
      d: 0.25 + r(i + 81) * 0.3,
      rx: 0,
      ry: r(i + 91) * 180,
      rz: 0,
    });
  out.push({
    name: "slumped earth",
    tint: earth,
    x: footX - p.floorSide * 0.05,
    y: p.floor + 0.05,
    z: p.z + (r(97) - 0.5) * 0.3,
    w: 0.45,
    h: 0.12,
    d: p.d * 0.55,
    rx: 0,
    ry: (r(96) - 0.5) * 25,
    rz: lean(10),
  });
  return out;
}

// A panel blown out with its backing leaves wreckage on the trench floor.
export function wreckedRevetment(p: RevetmentPanel): RevetmentPiece[] {
  const out: RevetmentPiece[] = [],
    r = (k: number) => hash(p.seed * 5.31 + k * 2.9);
  const footX = p.x + p.floorSide * (p.w / 2 + 0.3);
  if (p.style === "sandbag") {
    for (let i = 0; i < 3; i++)
      out.push({
        name: "burst sandbag",
        tint: i ? burst : revetmentTints.sandbag,
        x: footX + p.floorSide * r(i) * 0.3,
        y: p.floor + 0.05,
        z: p.z + (r(i + 5) - 0.5) * p.d * 0.8,
        w: 0.45,
        h: 0.1,
        d: 0.3,
        rx: (r(i + 9) - 0.5) * 16,
        ry: r(i + 13) * 180,
        rz: (r(i + 17) - 0.5) * 16,
      });
    out.push({
      name: "spilled sand",
      tint: sand,
      x: footX,
      y: p.floor + 0.03,
      z: p.z,
      w: 0.6,
      h: 0.06,
      d: p.d * 0.9,
      rx: 0,
      ry: (r(21) - 0.5) * 30,
      rz: 0,
    });
    return out;
  }
  const tint = revetmentTints[p.style];
  for (let i = 0; i < 2; i++)
    out.push({
      name: p.style === "timber" ? "wood" : `${p.style} revetment`,
      tint,
      x: footX + p.floorSide * i * 0.25,
      y: p.floor + 0.03 + i * 0.04,
      z: p.z + (r(i) - 0.5) * 0.3,
      w: p.h / 4,
      h: 0.04,
      d: p.d * (0.6 + r(i + 3) * 0.35),
      rx: (r(i + 6) - 0.5) * 10,
      ry: (r(i + 8) - 0.5) * 40,
      rz: 0,
    });
  out.push({
    name: "wood post",
    tint: post,
    x: footX + p.floorSide * 0.15,
    y: p.floor + 0.06,
    z: p.z + (r(11) - 0.5) * p.d * 0.6,
    w: 0.12,
    h: 0.12,
    d: p.h * 0.8,
    rx: 0,
    ry: (r(12) - 0.5) * 60,
    rz: 0,
  });
  return out;
}

// A duckboard whose bed was blown: two halves, each missing a plank, laid on
// the cratered ground they now rest on. `ground` gives the height there.
export function brokenDuckboard(b: { x: number; z: number }, ground: (x: number, z: number) => number): RevetmentPiece[] {
  const out: RevetmentPiece[] = [],
    seed = Math.round(b.x * 13 + b.z * 7);
  for (const half of [-1, 1]) {
    const cz = b.z + half * 0.45,
      cx = b.x + (hash(seed + half) - 0.5) * 0.3;
    const pitch = (Math.atan2(ground(cx, cz + 0.35) - ground(cx, cz - 0.35), 0.7) * 180) / Math.PI;
    const roll = (Math.atan2(ground(cx + 0.5, cz) - ground(cx - 0.5, cz), 1) * 180) / Math.PI;
    const yaw = (hash(seed * 3 + half) - 0.5) * 30;
    const missing = Math.floor(hash(seed * 5 + half) * 4);
    for (let i = 0; i < 4; i++) {
      if (i === missing) continue;
      const along = (i - 1.5) * 0.2,
        wear = Math.sin(b.x * 19 + b.z * 31 + i * 13 + half);
      const z = cz + along * Math.cos((yaw * Math.PI) / 180),
        x = cx + along * Math.sin((yaw * Math.PI) / 180);
      out.push({
        name: "duckboard",
        tint: i % 3 ? "#74644e" : "#625542",
        x,
        y: ground(x, z) + 0.03,
        z,
        w: 1.15 + wear * 0.08,
        h: 0.045,
        d: 0.17,
        rx: -pitch,
        ry: yaw + wear * 3,
        rz: roll,
      });
    }
  }
  return out;
}
