// What stands on the country under the Dawn Patrol: trees, houses, hangars, the
// railhead, balloon winches and gun posts, as solid shapes in a grid of blocks.
import {
  aerodrome,
  airGuns,
  balloonSites,
  foeField,
  frontAt,
  landHeight,
  petrol,
  railAt,
  railhead,
  scatter,
  tunnelAt,
  villages,
  woods,
} from "./land";
import { roads } from "./land-picture";
import { Shape, tint, type P3 } from "./shape";

const block = 700;
const onFoeField = (x: number, z: number) => Math.hypot(x - foeField.x, z - foeField.z) < foeField.radius + 12;
/** Everything that never moves, block by block, so that what is out of sight is not drawn. `thick` thins the trees out on slow machines. */
export function* scenery(thick = 1): Generator<Shape, void> {
  const r = scatter(4711),
    blocks = new Map<string, Shape>();
  const at = (x: number, z: number) => {
    const key = `${Math.floor(x / block)},${Math.floor(z / block)}`;
    let s = blocks.get(key);
    if (!s) blocks.set(key, (s = new Shape()));
    return s;
  };
  const near = (n: number, spread: number) => n + (r() - 0.5) * spread;
  const greens = ["#3b4427", "#434b2b", "#343d24", "#4b5030", "#524f35", "#47402d"];
  const tree = (x: number, z: number, tall = near(11, 5), slim = 1) => {
    const s = at(x, z),
      y = landHeight(x, z),
      c = greens[Math.floor(r() * greens.length)];
    s.at(x, y, z, r() * 6, () => {
      s.tube([0, 0, 0], [0, tall * 0.4, 0], 0.35, tint("#3b3022"), 3);
      s.ball(
        [0, tall * 0.62, 0],
        tall * 0.34 * slim,
        tall * 0.4,
        tall * 0.34 * slim,
        (up) => tint(c, 0.62 + 0.42 * Math.max(0, up + 0.3)),
        6,
        4,
      );
    });
  };
  const stump = (x: number, z: number) => {
    const s = at(x, z),
      y = landHeight(x, z),
      h = near(5, 6);
    s.tube([x, y, z], [x + near(0, 1.6), y + h, z + near(0, 1.6)], 0.34, tint("#2f271d"), 4, 0.08);
  };
  for (const w of woods) {
    const n = (w.r * w.r * 0.0115 * thick) | 0;
    for (let i = 0; i < n; i++) {
      const t = r() * 6.28,
        d = Math.sqrt(r()) * w.r,
        x = w.x + Math.cos(t) * d,
        z = w.z + Math.sin(t) * d * 0.8;
      if (Math.hypot(x - aerodrome.x, z - aerodrome.z) < aerodrome.radius + 15 || onFoeField(x, z)) continue;
      if (r() < w.burnt) stump(x, z);
      else tree(x, z, near(12, 5), 1.25);
    }
  }
  // Poplars down the roads, where the shelling has left them.
  for (const road of roads)
    for (let i = 0; i + 1 < road.length; i++) {
      const [x0, z0] = road[i],
        [x1, z1] = road[i + 1],
        l = Math.hypot(x1 - x0, z1 - z0);
      for (let d = 0; d < l; d += 26 / thick) {
        const x = x0 + ((x1 - x0) * d) / l,
          z = z0 + ((z1 - z0) * d) / l,
          off = Math.abs(x - frontAt(z));
        if (Math.hypot(x - aerodrome.x, z - aerodrome.z) < aerodrome.radius + 20 || onFoeField(x, z)) continue;
        for (const side of [-1, 1]) {
          if (r() < 0.35) continue;
          const px = x - ((z1 - z0) / l) * side * 7,
            pz = z + ((x1 - x0) / l) * side * 7;
          if (off < 260) {
            if (r() < 0.4) stump(px, pz);
          } else tree(px, pz, near(15, 5), 0.42);
        }
      }
    }
  for (let i = 0; i < 900 * thick; i++) {
    const x = near(0, 4700),
      z = near(0, 3500);
    if (Math.abs(x - frontAt(z)) > 420 && Math.hypot(x - aerodrome.x, z - aerodrome.z) > aerodrome.radius + 20 && !onFoeField(x, z))
      tree(x, z, near(8, 5));
  }
  // Houses under tiles or thatch; near the front, what is left of them.
  const walls = ["#b8a68a", "#a3644c", "#c2b498", "#96593f"],
    roofs = ["#8a4630", "#7a3f2c", "#6b5a42", "#93523a", "#57504a"];
  const house = (x: number, z: number, ruin: boolean, w = near(8, 3), d = near(12, 5), h = near(4.4, 1.4)) => {
    const s = at(x, z);
    s.at(x, landHeight(x, z) - 0.3, z, Math.round(r() * 4) * (Math.PI / 2) + near(0.15, 0.3), () => {
      const wall = tint(walls[Math.floor(r() * walls.length)]),
        roof = tint(roofs[Math.floor(r() * roofs.length)]);
      if (ruin) {
        s.box(-w / 2, h * 0.3, 0, 0.5, h * near(0.6, 0.5), d, wall);
        s.box(w / 2, h * 0.2, near(0, 3), 0.5, h * near(0.5, 0.5), d * 0.6, wall);
        s.box(0, h * 0.4, -d / 2, w, h * near(0.8, 0.5), 0.5, wall);
        s.ball([near(0, 2), 0, near(0, 3)], w * 0.5, 1.3, d * 0.35, tint("#7d6a56"), 6, 4);
        return;
      }
      s.box(0, h / 2, 0, w, h, d, wall);
      const up = h + w * 0.42,
        a: P3 = [-w / 2 - 0.4, h - 0.2, -d / 2 - 0.4],
        b: P3 = [-w / 2 - 0.4, h - 0.2, d / 2 + 0.4],
        e: P3 = [w / 2 + 0.4, h - 0.2, d / 2 + 0.4],
        f: P3 = [w / 2 + 0.4, h - 0.2, -d / 2 - 0.4],
        g: P3 = [0, up, -d / 2 - 0.4],
        k: P3 = [0, up, d / 2 + 0.4];
      s.quad(a, b, k, g, roof);
      s.quad(e, f, g, k, roof);
      s.tri(b, e, k, wall);
      s.tri(f, a, g, wall);
      s.box(0.6, up + 0.2, d * 0.25, 0.8, 1.6, 0.8, tint("#74493a"));
    });
  };
  for (const v of villages) {
    for (let i = 0; i < v.size; i++) {
      const lane = i % 2;
      const d = (i / v.size - 0.5) * v.size * 6;
      house(
        v.x + (lane ? d : near(0, 14) + 11 * Math.sign(near(0, 1))),
        v.z + (lane ? near(0, 6) + 12 * Math.sign(near(0, 1)) : d * 0.8),
        r() < v.ruin,
      );
    }
    // The church.
    const s = at(v.x, v.z);
    s.at(v.x + 18, landHeight(v.x, v.z) - 0.5, v.z + 20, 0.3, () => {
      const stone = tint("#a89c86"),
        broken = v.ruin > 0.5;
      s.box(0, 4, 8, 9, 8, 18, stone);
      s.box(0, broken ? 6 : 10, -4, 5.5, broken ? 12 : 20, 5.5, stone);
      if (!broken) {
        const t = 20,
          q = [
            [-3, -7],
            [-3, -1],
            [3, -1],
            [3, -7],
          ] as const;
        q.forEach(([x, z], i) => {
          const [x2, z2] = q[(i + 1) % 4];
          s.tri([x, t, z], [x2, t, z2], [0, t + 13, -4], tint("#4f5558"));
        });
        s.quad([-5, 8, -1], [-5, 8, 17], [0, 13, 17], [0, 13, -1], tint("#565b5c"));
        s.quad([5, 8, 17], [5, 8, -1], [0, 13, -1], [0, 13, 17], tint("#565b5c"));
      }
    });
  }
  // The aerodrome: canvas hangars down one side, huts, lorries, a windsock.
  const A = aerodrome,
    canvas = tint("#8d8361"),
    shade = tint("#6b6448");
  const hangar = (x: number, y: number, z: number, yaw: number) => {
    const s = at(x, z);
    s.at(x, y, z, yaw, () => {
      const hoops = [-14, 14].map((along) =>
        Array.from({ length: 9 }, (_, k) => {
          const t = Math.PI * (k / 8);
          return [Math.cos(t) * 13, Math.sin(t) ** 0.7 * 8.6, along] as P3;
        }),
      );
      s.loft(hoops, (_, k) => (k % 3 ? canvas : shade), false);
      for (let k = 0; k < 8; k++) {
        const a = hoops[1][k],
          b = hoops[1][k + 1];
        s.tri([0, 0, 14], b, a, canvas);
        s.tri([0, 0, -14], a, b, canvas);
        if (k > 0 && k < 7) s.tri([0, 0, -14.1], [a[0] * 0.8, a[1] * 0.85, -14.1], [b[0] * 0.8, b[1] * 0.85, -14.1], tint("#1f1c15"));
      }
    });
  };
  for (let i = 0; i < 5; i++) hangar(A.x - 145 + i * 50, A.y, A.z + 192, 0);
  for (let i = 0; i < 9; i++) {
    const s = at(A.x, A.z);
    s.at(A.x + 110 + (i % 5) * 17, A.y, A.z + 200 + Math.floor(i / 5) * 24, 0, () => {
      s.box(0, 1.5, 0, 6, 3, 14, tint("#6d5d3f"));
      s.quad([-3.4, 2.9, -7.3], [-3.4, 2.9, 7.3], [0, 4.6, 7.3], [0, 4.6, -7.3], tint("#4c4a40"));
      s.quad([3.4, 2.9, 7.3], [3.4, 2.9, -7.3], [0, 4.6, -7.3], [0, 4.6, 7.3], tint("#4c4a40"));
    });
  }
  const lorry = (x: number, z: number, yaw: number, c = "#5b5d42") => {
    const s = at(x, z);
    s.at(x, landHeight(x, z), z, yaw, () => {
      s.box(0, 1.9, 1, 2.2, 1.9, 4.2, tint(c));
      s.box(0, 1.4, -2, 2, 1.2, 1.8, tint(c, 0.8));
      for (const a of [-1, 1]) for (const b of [-1.8, 2]) s.tube([a * 0.9, 0.5, b], [a * 1.15, 0.5, b], 0.5, tint("#26231f"), 8, 0.5, true);
    });
  };
  for (let i = 0; i < 5; i++) lorry(A.x + 90 - i * 9, A.z + 176, 0.2 + i * 0.1);
  {
    const s = at(A.x, A.z),
      x = A.x - 190,
      z = A.z + 160;
    s.tube([x, A.y, z], [x, A.y + 9, z], 0.12, tint("#d8d2c0"), 5);
    s.tube([x, A.y + 8.8, z], [x + 3.6, A.y + 8.1, z + 0.6], 0.5, tint("#c9853a"), 8, 0.24);
  }
  // The enemy's airfield: hangars behind the rows, huts, a windsock, and the petrol in drums under a bank.
  {
    const F = foeField,
      s = at(F.x, F.z);
    for (let i = 0; i < 4; i++) hangar(F.x + 132, F.y, F.z - 66 + i * 44, Math.PI / 2);
    for (let i = 0; i < 6; i++)
      s.box(F.x + 40 + i * 15, F.y + 1.4, F.z + 128 + (i % 2) * 5, 11, 2.8, 5.5, tint(i % 2 ? "#6d5d3f" : "#5f5a48"));
    s.tube([F.x - 60, F.y, F.z + 110], [F.x - 60, F.y + 9, F.z + 110], 0.12, tint("#d8d2c0"), 5);
    s.tube([F.x - 60, F.y + 8.8, F.z + 110], [F.x - 56.4, F.y + 8.1, F.z + 110.6], 0.5, tint("#e6e0d0"), 8, 0.24);
    for (let i = 0; i < 24; i++) {
      const x = petrol.x - 5 + (i % 6) * 2,
        z = petrol.z - 3 + Math.floor(i / 6) * 2;
      s.tube([x, petrol.y, z], [x, petrol.y + 1.5, z], 0.7, tint(i % 5 ? "#7a3b2c" : "#8f8a78"), 7, 0.7, true);
    }
    s.ball([petrol.x, petrol.y - 0.6, petrol.z - 8], 12, 3, 3, tint("#6b6a40"), 8, 4);
    for (let i = 0; i < 3; i++) lorry(petrol.x + 14 + i * 6, petrol.z + 2, 0.4, "#62645a");
  }
  // Sheds, dumps and lorries at the railhead.
  for (let i = 0; i < 4; i++) {
    const s = at(railhead.x, railhead.z);
    s.at(railhead.x + 44, railhead.y, railhead.z - 78 + i * 46, 0, () => {
      s.box(0, 2.6, 0, 12, 5.2, 30, tint("#7d6a4c"));
      s.quad([-6.6, 5, -15.5], [-6.6, 5, 15.5], [0, 8, 15.5], [0, 8, -15.5], tint("#5b4d40"));
      s.quad([6.6, 5, 15.5], [6.6, 5, -15.5], [0, 8, -15.5], [0, 8, 15.5], tint("#5b4d40"));
    });
  }
  for (let i = 0; i < 16; i++) {
    const s = at(railhead.x, railhead.z),
      x = railhead.x + 26 + (i % 2) * 6,
      z = railhead.z - 90 + i * 12;
    s.box(x, railhead.y + 0.9, z, 4, 1.8, 6, tint(i % 3 ? "#6f6a4c" : "#7f6844"));
  }
  for (let i = 0; i < 6; i++) lorry(railhead.x - 14 - (i % 2) * 5, railhead.z - 60 + i * 21, 0.3 * i, "#62645a");
  // The mouth of the tunnel: a stone face with a dark way in, and earth banked against it.
  {
    const q = railAt(tunnelAt),
      s = at(q.x, q.z),
      stone = tint("#8b8371"),
      edge = tint("#a59c86");
    s.at(q.x, q.y, q.z, -q.yaw, () => {
      for (const side of [-1, 1]) {
        s.box(side * 5.2, 3.6, -1, 5.4, 9, 2.4, stone);
        s.box(side * 10.4, 1.6, -1, 5.2, 7, 2, stone);
        s.box(side * 2.6, 2.9, -7, 0.3, 6, 14, tint("#1c1a17"));
      }
      s.box(0, 7.2, -1, 6, 2.6, 2.4, stone);
      s.box(0, 8.6, -1, 16.6, 0.6, 3, edge);
      s.box(0, 6, -7, 5.4, 0.3, 14, tint("#1c1a17"));
      s.box(0, 3, -13.6, 5.4, 7, 0.4, tint("#060606"));
    });
  }
  // A winch lorry and a scatter of tents under each balloon.
  for (const b of balloonSites) {
    lorry(b.x, b.z, 0.7, "#5a5c55");
    for (let i = 0; i < 5; i++) {
      const s = at(b.x, b.z),
        x = b.x + 24 + i * 6,
        z = b.z + 18 + (i % 2) * 7,
        y = landHeight(x, z);
      const q = [
        [-2, -2],
        [-2, 2],
        [2, 2],
        [2, -2],
      ] as const;
      q.forEach(([a, c], k) => {
        const [a2, c2] = q[(k + 1) % 4];
        s.tri([x + a, y, z + c], [x + a2, y, z + c2], [x, y + 3, z], tint("#a89d7c"));
      });
    }
  }
  for (const q of airGuns) {
    const s = at(q.x, q.z),
      y = landHeight(q.x, q.z);
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * 6.283;
      s.ball([q.x + Math.cos(t) * 3.1, y + 0.4, q.z + Math.sin(t) * 3.1], 1.1, 0.7, 1.1, tint("#8a7b5a"), 5, 3);
    }
    s.tube([q.x, y, q.z], [q.x, y + 1.4, q.z], 0.1, tint("#2e3133"), 5);
    s.tube([q.x + 0.3, y + 1.3, q.z], [q.x - 0.9, y + 2.1, q.z], 0.09, tint("#23272a"), 6, 0.05);
    for (const a of [0.8, 2.4]) s.ball([q.x + Math.cos(a) * 1.1, y + 0.9, q.z + Math.sin(a) * 1.1], 0.32, 0.8, 0.32, tint("#5c6457"), 5, 4);
  }
  for (const s of blocks.values()) if (s.indices.length) yield s;
}

export function wagon(engine = false) {
  const s = new Shape();
  if (engine) {
    const iron = tint("#2c2f30");
    s.box(0, 1.1, 0, 2.6, 0.5, 11, iron);
    s.tube([0, 2.3, 4.8], [0, 2.3, -1.6], 0.95, iron, 14, 0.95, true);
    s.box(0, 2.9, -2.9, 2.7, 2.9, 2.6, tint("#34393a"));
    s.tube([0, 3, 4], [0, 4.4, 4], 0.28, iron, 8, 0.36, true);
    s.tube([0, 3, 1.4], [0, 3.7, 1.4], 0.4, tint("#6b5a34"), 8, 0.3, true);
    for (const side of [-1, 1])
      for (let i = 0; i < 4; i++)
        s.tube([side * 1.05, 0.75, 3.6 - i * 1.9], [side * 1.2, 0.75, 3.6 - i * 1.9], 0.75, tint("#5e2a22"), 12, 0.75, true);
  } else {
    s.box(0, 1, 0, 2.7, 0.35, 10.6, tint("#2e2b26"));
    s.box(0, 2.45, 0, 2.7, 2.6, 10.2, tint("#6b4a35"));
    s.box(0, 3.85, 0, 3, 0.3, 10.6, tint("#77756a"));
    for (const side of [-1, 1]) {
      s.box(side * 1.37, 2.4, 0, 0.06, 2.3, 2.4, tint("#543826"));
      for (const z of [-3.6, 3.6]) s.tube([side * 0.9, 0.5, z], [side * 1.1, 0.5, z], 0.5, tint("#24211d"), 10, 0.5, true);
    }
  }
  return s;
}
/** The last wagon of a train: a flat one with sandbags round two machine guns and the men who serve them. */
export function gunWagon() {
  const s = new Shape(),
    iron = tint("#23272a"),
    grey = tint("#5c6457");
  s.box(0, 1, 0, 2.7, 0.35, 10.6, tint("#2e2b26"));
  s.box(0, 1.35, 0, 2.7, 0.35, 10.2, tint("#5d4a38"));
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++)
      for (const up of [0, 1])
        s.ball([side * 1.25, 1.8 + up * 0.45, -4.4 + i * 1.1], 0.34, 0.27, 0.62, tint(up ? "#9a8a66" : "#87785a"), 6, 4);
    for (const z of [-3.6, 3.6]) s.tube([side * 0.9, 0.5, z], [side * 1.1, 0.5, z], 0.5, tint("#24211d"), 10, 0.5, true);
  }
  for (const end of [-1, 1])
    for (let i = -1; i < 2; i++)
      for (const up of [0, 1]) s.ball([i * 0.85, 1.8 + up * 0.45, end * 4.9], 0.52, 0.27, 0.34, tint("#8f8060"), 6, 4);
  for (const z of [-2.6, 2.4]) {
    s.tube([0, 1.5, z], [0, 2.8, z], 0.09, iron, 5);
    s.tube([0, 2.7, z + 0.4], [0, 3.7, z - 1.3], 0.1, iron, 7, 0.06);
    s.box(0, 2.75, z + 0.35, 0.3, 0.3, 0.6, iron);
    for (const side of [-0.7, 0.7]) {
      s.tube([side, 1.5, z + 0.7], [side * 0.8, 2.75, z + 0.5], 0.24, grey, 7, 0.2, true);
      s.ball([side * 0.8, 3, z + 0.45], 0.19, 0.17, 0.21, tint("#4c5348"), 7, 5);
    }
  }
  return s;
}
/** An aerial bomb, nose toward -z. */
export function bomb() {
  const s = new Shape(),
    c = tint("#c5a03c");
  s.tube([0, 0, 0.3], [0, 0, -0.2], 0.1, c, 8, 0.13);
  s.ball([0, 0, -0.2], 0.13, 0.13, 0.22, c, 8, 6);
  s.tube([0, 0, 0.3], [0, 0, 0.55], 0.09, c, 6, 0.03);
  s.box(0, 0, 0.52, 0.34, 0.02, 0.2, tint("#77704f"));
  s.box(0, 0, 0.52, 0.02, 0.34, 0.2, tint("#77704f"));
  return s;
}
