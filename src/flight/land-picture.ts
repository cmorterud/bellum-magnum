// Flanders from the air, painted once at load: strip fields and hedges, roads
// and villages, the river, woods, the railway, and down the middle the brown
// band of the front with its shell holes, wire and zigzag trenches. One picture
// laid over the land mesh (src/flight/view.ts); heights are src/flight/land.ts.
import {
  aerodrome,
  airGuns,
  foeField,
  frontAt,
  landSize,
  railhead,
  railway,
  riverAt,
  riverWidth,
  scatter,
  tunnelAt,
  villages,
  woods,
} from "./land";

export const roads: readonly (readonly [number, number])[][] = [
  [
    [-2500, 610],
    [-1700, 560],
    [-1250, 500],
    [-900, 520],
    [-640, 330],
    [-430, 60],
    [-200, 20],
    [60, 40],
    [300, 130],
    [480, 190],
    [760, 330],
    [980, 470],
    [1280, 700],
    [1500, 900],
    [2000, 960],
    [2500, 900],
  ],
  [
    [-1700, -1900],
    [-1660, -1200],
    [-1700, -760],
    [-1560, -300],
    [-1690, 120],
    [-1500, 520],
  ],
  [
    [-1700, -760],
    [-1200, -640],
    [-780, -520],
    [-560, -250],
    [-430, 60],
  ],
  [
    [-900, 520],
    [-760, 900],
    [-840, 1400],
    [-700, 1900],
  ],
  [
    [480, 190],
    [520, -160],
    [700, -560],
    [900, -1050],
    [1150, -1500],
    [1100, -1900],
  ],
  [
    [1420, -330],
    [1160, -420],
    [900, -470],
    [690, -330],
    [510, -140],
  ],
  [
    [1420, -330],
    [1500, 200],
    [1480, 560],
    [1500, 900],
  ],
  [
    [1420, -330],
    [1800, -560],
    [2500, -640],
  ],
  [
    [980, 470],
    [1120, 100],
    [1420, -330],
  ],
];
/** Whether this lies in the churned country between and behind the lines, 0 to 1. */
export const churned = (x: number, z: number) => Math.max(0, Math.min(1, 1.35 - Math.abs(x - frontAt(z)) / 330));

const rgb = (r: number, g: number, b: number, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;

export function* paintLand(c: CanvasRenderingContext2D, wide: number, high: number): Generator<string, void> {
  const kx = wide / landSize.width,
    kz = high / landSize.depth,
    r = scatter(1918);
  const near = (n: number, spread: number) => n + (r() - 0.5) * spread;
  c.setTransform(kx, 0, 0, kz, wide / 2, high / 2);
  c.lineCap = c.lineJoin = "round";
  c.fillStyle = "#6f7048";
  c.fillRect(-2600, -2000, 5200, 4000);
  const line = (pts: readonly (readonly [number, number])[], width: number, style: string, dash: number[] = []) => {
    c.strokeStyle = style;
    c.lineWidth = width;
    c.setLineDash(dash);
    c.beginPath();
    pts.forEach(([x, z], i) => (i ? c.lineTo(x, z) : c.moveTo(x, z)));
    c.stroke();
    c.setLineDash([]);
  };
  const blob = (x: number, z: number, size: number, style: string, sides = 9, rough = 0.35) => {
    c.fillStyle = style;
    c.beginPath();
    for (let i = 0; i < sides; i++) {
      const t = (i / sides) * Math.PI * 2,
        k = size * (1 - rough * r());
      if (i) c.lineTo(x + Math.cos(t) * k, z + Math.sin(t) * k);
      else c.moveTo(x + Math.cos(t) * k, z + Math.sin(t) * k);
    }
    c.fill();
  };
  // Fields: blocks of narrow strips, each block lying its own way.
  const crops = [
    [112, 122, 62],
    [92, 112, 52],
    [128, 126, 74],
    [122, 100, 68],
    [104, 82, 56],
    [138, 130, 86],
    [84, 100, 50],
    [146, 128, 88],
    [116, 108, 62],
    [98, 92, 54],
  ];
  const step = 215;
  for (let gx = -2700; gx < 2700; gx += step) {
    for (let gz = -2100; gz < 2100; gz += step * 0.8) {
      const x = near(gx + step / 2 + (Math.round(gz / 172) % 2) * 90, 50),
        z = near(gz + step * 0.4, 40),
        turn = near(0.12 * Math.sin(x / 700) + (r() < 0.45 ? Math.PI / 2 : 0), 0.5),
        w = step * near(1.18, 0.2),
        h = step * near(0.98, 0.2),
        n = 2 + Math.floor(r() * 5);
      c.save();
      c.translate(x, z);
      c.rotate(turn);
      for (let i = 0; i < n; i++) {
        const [a, b, d] = crops[Math.floor(r() * crops.length)],
          y0 = -h / 2 + (h * i) / n,
          deep = h / n + 0.8,
          k = near(1, 0.16);
        c.fillStyle = rgb(a * k, b * k, d * k);
        c.fillRect(-w / 2, y0, w, deep);
        // Drills and furrows, and a wet corner now and then.
        c.strokeStyle = rgb(a * k * 0.8, b * k * 0.8, d * k * 0.8, 0.5);
        c.lineWidth = 1.1;
        c.beginPath();
        const lie = r() < 0.75,
          gap = near(4.6, 2);
        if (lie)
          for (let q = y0 + 2; q < y0 + deep - 1; q += gap) {
            c.moveTo(-w / 2 + 2, q);
            c.lineTo(w / 2 - 2, q);
          }
        c.stroke();
        c.strokeStyle = rgb(58, 62, 34, 0.75);
        c.lineWidth = near(1.8, 1);
        if (r() < 0.8) c.strokeRect(-w / 2, y0, w, deep);
      }
      // Hedgerow trees along the block's edge.
      for (let q = -w / 2; q < w / 2; q += near(17, 14)) if (r() < 0.55) blob(q, -h / 2, near(3.6, 3), rgb(46, 56, 28, 0.9), 7);
      for (let q = -h / 2; q < h / 2; q += near(20, 16)) if (r() < 0.45) blob(-w / 2, q, near(3.6, 3), rgb(50, 58, 30, 0.9), 7);
      c.restore();
    }
    yield "fields";
  }
  // The river, with its reeds.
  const river: [number, number][] = [];
  for (let z = -2000; z <= 2000; z += 14) river.push([riverAt(z), z]);
  line(river, riverWidth * 3.6, rgb(78, 88, 48, 0.75));
  line(river, riverWidth * 1.7, "#5b5a3c");
  line(river, riverWidth, "#54666b");
  line(river, riverWidth * 0.5, "#6a7d82");
  // Roads, pale and straight, with a worn verge.
  for (const road of roads) {
    line(road, 13, rgb(96, 92, 58, 0.7));
    line(road, 5.4, "#a99c7c");
    line(road, 1, rgb(120, 110, 84, 0.6));
  }
  yield "roads";
  // The battle zone: field after field going to brown, thickest along the line.
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < 2600; i++) {
      const z = near(0, 4000),
        off = (r() + r() + r() - 1.5) * (pass === 0 ? 560 : pass === 1 ? 380 : 240),
        k = near(1, 0.3);
      blob(frontAt(z) + off, z, near(44, 50), rgb(92 * k, 76 * k, 52 * k, [0.16, 0.2, 0.26][pass]), 8, 0.6);
    }
    yield "battle zone";
  }
  const hole = (x: number, z: number, s: number) => {
    blob(x - s * 0.25, z + s * 0.1, s * 1.45, rgb(128, 110, 80, 0.5), 8, 0.3);
    blob(x, z, s, rgb(56, 46, 33, 0.85), 8, 0.2);
    if (r() < 0.4) blob(x + s * 0.1, z, s * 0.6, rgb(112, 122, 118, 0.85), 7, 0.2);
  };
  for (let i = 0; i < 15000; i++) {
    const z = near(0, 4000),
      off = (r() + r() + r() + r() - 2) * 330;
    hole(frontAt(z) + off, z, 1.2 + r() ** 3 * 5.5);
    if (i % 3000 === 2999) yield "shell holes";
  }
  // Stray salvos well behind.
  for (let i = 0; i < 70; i++) {
    const x = near(0, 3000),
      z = near(0, 3600);
    for (let k = 0; k < 9; k++) hole(x + near(0, 90), z + near(0, 90), near(3, 2));
  }
  // Trenches: a fire trench in short bays, a support line, a reserve line, and the ways up.
  const trench = (at: (z: number) => number, width: number, bay: number) => {
    const pts: [number, number][] = [];
    for (let z = -2000, i = 0; z < 2000; z += bay, i++) {
      const x = at(z);
      pts.push([x + (i % 2 ? 4 : -4), z], [x + (i % 2 ? 4 : -4), z + bay * 0.8]);
    }
    line(pts, width * 3, rgb(150, 132, 98, 0.62));
    line(pts, width, "#2c241b");
  };
  for (const side of [-1, 1]) {
    const wire = (d: number, w: number) => {
      const pts: [number, number][] = [];
      for (let z = -2000; z < 2000; z += 24) pts.push([frontAt(z) + side * d + near(0, 5), z]);
      line(pts, w, rgb(66, 54, 42, 0.5));
      line(pts, w * 0.5, rgb(58, 45, 36, 0.4), [3, 2]);
    };
    wire(48, 9);
    wire(150, 7);
    trench((z) => frontAt(z) + side * 72, 2.4, 15);
    trench((z) => frontAt(z + 40) + side * (132 + 14 * Math.sin(z / 90)), 2.1, 19);
    trench((z) => frontAt(z - 60) + side * (246 + 24 * Math.sin(z / 160)), 1.9, 23);
    for (let z = -1960; z < 2000; z += near(150, 60)) {
      const pts: [number, number][] = [];
      let q = z;
      for (let d = 72; d < 330; d += 13) pts.push([frontAt(q) + side * d, (q += near(0, 22))]);
      line(pts, 5, rgb(140, 122, 90, 0.45));
      line(pts, 1.6, "#33291f");
    }
    yield "trenches";
  }
  // Saps and listening posts out in front, and the tracks of men and mules behind.
  for (let i = 0; i < 90; i++) {
    const z = near(0, 3900),
      side = r() < 0.5 ? -1 : 1;
    line(
      [
        [frontAt(z) + side * 72, z],
        [frontAt(z) + side * 50, z + near(0, 14)],
      ],
      1.6,
      "#33291f",
    );
    const x = frontAt(z) + side * near(420, 200);
    line(
      [
        [x, z],
        [x + side * near(90, 80), z + near(0, 160)],
        [x + side * near(210, 60), z + near(0, 240)],
      ],
      2.2,
      rgb(150, 136, 104, 0.4),
    );
  }
  // Gun pits behind both fronts.
  for (let i = 0; i < 46; i++) {
    const side = i % 2 ? 1 : -1,
      x = frontAt(0) + side * near(520, 200),
      z = near(0, 3600);
    for (let k = 0; k < 4; k++) {
      blob(x, z + k * 15, 5.5, rgb(150, 134, 100, 0.8), 10, 0.15);
      blob(x, z + k * 15, 3, "#3a3024", 8, 0.1);
    }
  }
  // Woods: dark floors under the trees, bare where the shells have been.
  for (const w of woods) {
    const n = Math.round(w.r * 1.6);
    for (let i = 0; i < n; i++) {
      const t = r() * 6.28,
        d = Math.sqrt(r()) * w.r,
        k = near(1, 0.3),
        burnt = r() < w.burnt;
      blob(
        w.x + Math.cos(t) * d,
        w.z + Math.sin(t) * d * 0.8,
        near(14, 9),
        burnt ? rgb(74 * k, 62 * k, 44 * k, 0.55) : rgb(50 * k, 60 * k, 32 * k, 0.7),
        8,
        0.4,
      );
    }
  }
  // Villages: gardens, yards and lanes; the houses stand on them.
  for (const v of villages) {
    const wide = v.size * 5;
    for (let i = 0; i < v.size * 3; i++) {
      const x = v.x + near(0, wide * 1.7),
        z = v.z + near(0, wide * 1.4);
      c.save();
      c.translate(x, z);
      c.rotate(near(0.2, 0.5));
      c.fillStyle = v.ruin > 0.5 ? rgb(118, 98, 78, 0.5) : r() < 0.5 ? rgb(78, 88, 46, 0.6) : rgb(132, 118, 88, 0.5);
      c.fillRect(-11, -8, near(22, 12), near(16, 10));
      c.restore();
    }
    line(
      [
        [v.x - wide * 0.7, v.z + 8],
        [v.x + wide * 0.7, v.z - 8],
      ],
      5,
      "#a2967a",
    );
    line(
      [
        [v.x + 6, v.z - wide * 0.6],
        [v.x - 4, v.z + wide * 0.6],
      ],
      4.5,
      "#a2967a",
    );
  }
  yield "villages";
  // The railway and the railhead's sidings.
  const R = railhead;
  c.fillStyle = "#6a6252";
  c.beginPath();
  c.ellipse(R.x + 14, R.z, 58, 150, 0, 0, 7);
  c.fill();
  const rail = (pts: [number, number][]) => {
    line(pts, 5.4, "#5b5346");
    line(pts, 3.4, "#3f3930", [0.9, 1.1]);
    line(
      pts.map(([x, z]) => [x - 0.8, z] as const),
      0.5,
      "#a5a29a",
    );
    line(
      pts.map(([x, z]) => [x + 0.8, z] as const),
      0.5,
      "#a5a29a",
    );
  };
  const run = (part: typeof railway) => rail(part.map((q) => [q.x, q.z]));
  run(railway.filter((q) => q.s <= tunnelAt + 4));
  // Out again on the far side of the hill.
  run(railway.filter((q) => q.z < -1228));
  rail([
    [R.x + 1, R.z + 190],
    [R.x + 9, R.z + 120],
    [R.x + 9, R.z - 110],
    [R.x + 9, R.z - 190],
    [R.x + 2, R.z - 270],
  ]);
  rail([
    [R.x + 18, R.z + 100],
    [R.x + 18, R.z - 100],
    [R.x + 10, R.z - 190],
  ]);
  for (let i = 0; i < 30; i++) {
    c.fillStyle = rgb(near(96, 30), near(84, 20), 62);
    c.fillRect(R.x + 26 + r() * 34, R.z - 100 + r() * 200, near(7, 4), near(9, 5));
  }
  // Rings of earth round each machine gun and searchlight.
  for (const q of airGuns) {
    blob(q.x, q.z, 7, rgb(150, 132, 98, 0.9), 12, 0.1);
    blob(q.x, q.z, 3.6, "#43382a", 10, 0.1);
  }
  // The enemy's: smaller, rougher, with bare earth where the rows stand.
  const F = foeField;
  c.fillStyle = "#7c8046";
  c.beginPath();
  c.ellipse(F.x, F.z, 178, 150, 0, 0, 7);
  c.fill();
  c.strokeStyle = rgb(60, 62, 36, 0.8);
  c.lineWidth = 3;
  c.stroke();
  for (let i = 0; i < 34; i++) {
    const z = F.z + (r() + r() - 1) * 50,
      x = F.x - 30 + near(0, 110);
    line(
      [
        [x - 70, z],
        [x + 70, z + near(0, 9)],
      ],
      near(1.4, 0.8),
      rgb(142, 124, 84, 0.34),
    );
  }
  c.fillStyle = rgb(148, 132, 96, 0.75);
  c.fillRect(F.x + 34, F.z - 56, 24, 112);
  c.fillRect(F.x + 58, F.z - 56, 24, 112);
  c.fillRect(F.x + 58, F.z - 88, 60, 30);
  // Our own aerodrome: one great mown field, worn where they take off and land.
  const A = aerodrome;
  c.fillStyle = "#828a4c";
  c.beginPath();
  c.ellipse(A.x, A.z, 292, 236, 0, 0, 7);
  c.fill();
  c.strokeStyle = rgb(60, 66, 36, 0.8);
  c.lineWidth = 3;
  c.stroke();
  for (let i = -9; i < 10; i++) {
    c.fillStyle = i % 2 ? rgb(142, 150, 84, 0.22) : rgb(96, 106, 54, 0.22);
    const half = 280 * Math.sqrt(Math.max(0, 1 - ((i * 23) / 236) ** 2));
    c.fillRect(A.x - half, A.z + i * 23 - 11, half * 2, 23);
  }
  for (let i = 0; i < 60; i++) {
    const z = A.z + (r() + r() - 1) * 46,
      x = A.x + near(0, 260);
    line(
      [
        [x - 90, z],
        [x + 90, z + near(0, 12)],
      ],
      near(1.4, 0.8),
      rgb(146, 130, 88, 0.3),
    );
  }
  c.fillStyle = rgb(150, 136, 100, 0.8);
  c.fillRect(A.x - 170, A.z + 150, 250, 34);
  c.strokeStyle = "#e8e4d4";
  c.lineWidth = 2.2;
  c.beginPath();
  c.arc(A.x + 40, A.z - 74, 15, 0, 7);
  c.stroke();
  yield "aerodrome";
}

/** A tile of grass and clods laid over the picture so the ground has grain when she is near it. Mid grey changes nothing. */
export function grainPixels(size = 256) {
  const data = new Uint8Array(size * size * 4),
    r = scatter(77),
    cells = [8, 24, 64].map((n) => ({ n, v: Array.from({ length: n * n }, () => r()) }));
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let k = 0;
      cells.forEach(({ n, v }, i) => {
        const u = (x / size) * n,
          w = (y / size) * n,
          a = Math.floor(u),
          b = Math.floor(w),
          fu = u - a,
          fw = w - b,
          at = (p: number, q: number) => v[(p % n) + (q % n) * n];
        k +=
          ((at(a, b) * (1 - fu) + at(a + 1, b) * fu) * (1 - fw) + (at(a, b + 1) * (1 - fu) + at(a + 1, b + 1) * fu) * fw - 0.5) *
          [0.3, 0.3, 0.34][i];
      });
      const o = (y * size + x) * 4,
        c = Math.max(0, Math.min(255, 127.5 + (k + (r() - 0.5) * 0.12) * 200));
      data[o] = data[o + 1] = data[o + 2] = c;
      data[o + 3] = 255;
    }
  return data;
}
