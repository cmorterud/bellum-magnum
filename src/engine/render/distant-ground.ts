// The triangles of a patch of ground as it is seen from far off.
//
// Dug ground is cut into quads of a quarter of a metre: 128 triangles to a
// cell of two metres. Past some fifty metres they are thinner than a pixel,
// and a graphics chip colours four pixels for each such sliver. From there the
// ground is laid in squares of two metres, one or a half, as large as its
// shape allows, each a fan of four triangles or more round its middle.
//
// The fans use corners the patch already has, so nothing but the list of
// triangles is new. A fan takes every corner on its sides that something
// beside it uses, and all of them along the patch's edge and at the foot and
// top of a wall: no gap opens anywhere.

export const distantGroundRules = {
  /** Metres the ground may lie above or below what is drawn. */
  off: 0.4,
};

const cell = 2,
  // Quads across a cell where the ground is cut finest.
  fine = 8,
  across = fine + 1,
  flatEnough = 1e-6,
  level = 1e-3;

type Cell = {
  x: number;
  z: number;
  /** Its corners by place, row by row along x; -1 for none. */
  corners: Int32Array;
  triangles: number[];
  /** Where each of the finest quads has its triangles. */
  quads: Int32Array;
  /** Places with two heights: a wall stands there. */
  split: Uint8Array;
  /** Squares it is laid in: place of the middle, and half their width in quads. */
  squares: number[];
};

export function distantTriangles(positions: ArrayLike<number>, indices: ArrayLike<number>): Uint16Array | Uint32Array {
  let minX = Infinity,
    minZ = Infinity,
    maxX = -Infinity,
    maxZ = -Infinity;
  for (let i = 0; i < positions.length; i += 3) {
    minX = Math.min(minX, positions[i]);
    maxX = Math.max(maxX, positions[i]);
    minZ = Math.min(minZ, positions[i + 2]);
    maxZ = Math.max(maxZ, positions[i + 2]);
  }
  const step = cell / fine,
    x = (v: number) => (positions[v * 3] - minX) / step,
    y = (v: number) => positions[v * 3 + 1],
    z = (v: number) => (positions[v * 3 + 2] - minZ) / step,
    wide = Math.round((maxX - minX) / step),
    deep = Math.round((maxZ - minZ) / step),
    // Corners that something uses, so that what lies beside it must too.
    used = new Uint8Array((wide + 1) * (deep + 1)),
    use = (px: number, pz: number) => (used[pz * (wide + 1) + px] = 1),
    cells = new Map<number, Cell>(),
    list: number[] = [];
  for (let px = 0; px <= wide; px++) use(px, 0), use(px, deep);
  for (let pz = 0; pz <= deep; pz++) use(0, pz), use(wide, pz);

  for (let i = 0; i < indices.length; i += 3) {
    const a = indices[i],
      b = indices[i + 1],
      c = indices[i + 2];
    const area = Math.abs((x(b) - x(a)) * (z(c) - z(a)) - (x(c) - x(a)) * (z(b) - z(a)));
    if (area < flatEnough) {
      list.push(a, b, c);
      for (const v of [a, b, c]) use(Math.round(x(v)), Math.round(z(v)));
      continue;
    }
    const cx = Math.floor((x(a) + x(b) + x(c)) / 3 / fine),
      cz = Math.floor((z(a) + z(b) + z(c)) / 3 / fine),
      key = cz * 4096 + cx;
    let at = cells.get(key);
    if (!at)
      cells.set(
        key,
        (at = {
          x: cx * fine,
          z: cz * fine,
          corners: new Int32Array(across * across).fill(-1),
          triangles: [],
          quads: new Int32Array(fine * fine),
          split: new Uint8Array(across * across),
          squares: [],
        }),
      );
    const quad = Math.floor((z(a) + z(b) + z(c)) / 3 - at.z) * fine + Math.floor((x(a) + x(b) + x(c)) / 3 - at.x);
    at.quads[quad] = at.triangles.length;
    at.triangles.push(a, b, c);
    for (const v of [a, b, c]) {
      const place = Math.round(z(v) - at.z) * across + Math.round(x(v) - at.x),
        known = at.corners[place];
      if (known < 0) at.corners[place] = v;
      else if (Math.abs(y(known) - y(v)) > level) at.split[place] = 1;
    }
  }

  for (const at of cells.values()) {
    // Ground not cut that fine is few triangles as it is.
    if (at.triangles.length === fine * fine * 6) divide(at, fine / 2, fine / 2, fine / 2);
    else keep(at.triangles, 0, at.triangles.length);
  }
  for (const at of cells.values())
    for (let i = 0; i < at.squares.length; i += 3) fan(at, at.squares[i], at.squares[i + 1], at.squares[i + 2]);
  return positions.length / 3 > 0xffff ? Uint32Array.from(list) : Uint16Array.from(list);

  function keep(triangles: number[], from: number, count: number) {
    for (let i = from; i < from + count; i++) {
      const v = triangles[i];
      list.push(v);
      use(Math.round(x(v)), Math.round(z(v)));
    }
  }
  // As one square, or in four, down to the smallest with a corner in the middle.
  function divide(at: Cell, mx: number, mz: number, half: number) {
    if (!fits(at, mx, mz, half)) {
      const quarter = half / 2;
      for (const dz of [-quarter, quarter])
        for (const dx of [-quarter, quarter])
          if (half > 1) divide(at, mx + dx, mz + dz, quarter);
          // The second of the quad's two triangles was written last.
          else keep(at.triangles, at.quads[(mz + dz - 0.5) * fine + mx + dx - 0.5] - 3, 6);
      return;
    }
    at.squares.push(mx, mz, half);
    for (const dz of [-half, half]) for (const dx of [-half, half]) use(at.x + mx + dx, at.z + mz + dz);
  }
  function fits(at: Cell, mx: number, mz: number, half: number) {
    const height = (px: number, pz: number) => y(at.corners[pz * across + px]),
      middle = height(mx, mz);
    for (let dz = -half; dz <= half; dz++)
      for (let dx = -half; dx <= half; dx++) {
        if (at.split[(mz + dz) * across + mx + dx]) return false;
        const out = Math.max(Math.abs(dx), Math.abs(dz)) / half;
        // The smallest square is small enough whatever its shape.
        if (!out || half === 1) continue;
        // Straight out from the middle to the side, between that side's two ends.
        const onX = Math.abs(dx) >= Math.abs(dz),
          along = ((onX ? dz : dx) / out / half + 1) / 2,
          side = half * Math.sign(onX ? dx : dz),
          near = onX ? height(mx + side, mz - half) : height(mx - half, mz + side),
          far = onX ? height(mx + side, mz + half) : height(mx + half, mz + side),
          edge = near * (1 - along) + far * along;
        if (Math.abs(middle + (edge - middle) * out - height(mx + dx, mz + dz)) > distantGroundRules.off) return false;
      }
    return true;
  }
  // Round the square the way the ground's own triangles turn.
  function fan(at: Cell, mx: number, mz: number, half: number) {
    const middle = at.corners[mz * across + mx];
    let px = mx - half,
      pz = mz - half,
      last = at.corners[pz * across + px];
    for (const [dx, dz] of turns)
      for (let i = 1; i <= half * 2; i++) {
        px += dx;
        pz += dz;
        if (!used[(at.z + pz) * (wide + 1) + at.x + px]) continue;
        const next = at.corners[pz * across + px];
        list.push(middle, last, next);
        last = next;
      }
  }
}
const turns = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
