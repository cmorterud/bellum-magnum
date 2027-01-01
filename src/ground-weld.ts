// The ground is cut into quads, each with four corners of its own, and where
// four quads of open ground meet the same corner was kept four times. Shelled
// ground is cut down to a quarter of a metre, so a long battle filled the
// page's memory and the graphics card's with copies. Corners that look alike
// are made one here, once they are lit and painted.

export interface GroundCorners {
  positions: Float32Array;
  normals: Float32Array;
  uvs: Float32Array;
  colors: Float32Array;
  indices: Uint16Array | Uint32Array;
}
interface Loose {
  positions: ArrayLike<number>;
  normals: ArrayLike<number>;
  uvs: ArrayLike<number>;
  colors: ArrayLike<number>;
  indices: ArrayLike<number>;
}

/** How far apart two corners in one place may be, too little to see: heights in metres, the rest in their own numbers. */
export const weldRules = { height: 0.001, normal: 0.004, uv: 0.0005, color: 0.004 };

function near(values: ArrayLike<number>, a: number, b: number, size: number, off: number) {
  for (let i = 0; i < size; i++) if (Math.abs(values[a * size + i] - values[b * size + i]) > off) return false;
  return true;
}
function gather(values: ArrayLike<number>, size: number, from: Int32Array, count: number) {
  const out = new Float32Array(count * size);
  for (let v = 0, at = 0; v < count; v++) for (let i = from[v] * size, end = i + size; i < end; i++) out[at++] = values[i];
  return out;
}

/** The same surface with one corner where several alike lay, and without the triangles that had no width. */
export function weldGround({ positions, normals, uvs, colors, indices }: Loose): GroundCorners {
  const corners = positions.length / 3,
    // Corners kept, by where they lie: the last one of each hash, and the one before it.
    slots = 2 << Math.ceil(Math.log2(corners + 1)),
    last = new Int32Array(slots).fill(-1),
    before = new Int32Array(corners),
    from = new Int32Array(corners),
    now = new Int32Array(corners);
  let count = 0;
  for (let v = 0; v < corners; v++) {
    const x = positions[v * 3],
      y = positions[v * 3 + 1],
      z = positions[v * 3 + 2],
      mixed = Math.imul(Math.round(x * 64), 0x9e3779b1) ^ Math.imul(Math.round(z * 64), 0x85ebca6b),
      slot = (mixed ^ (mixed >>> 15)) & (slots - 1);
    let same = last[slot];
    for (; same >= 0; same = before[same]) {
      const c = from[same];
      if (
        positions[c * 3] === x &&
        positions[c * 3 + 2] === z &&
        Math.abs(positions[c * 3 + 1] - y) <= weldRules.height &&
        near(normals, c, v, 3, weldRules.normal) &&
        near(uvs, c, v, 2, weldRules.uv) &&
        near(colors, c, v, 4, weldRules.color)
      )
        break;
    }
    if (same < 0) {
      same = count++;
      from[same] = v;
      before[same] = last[slot];
      last[slot] = same;
    }
    now[v] = same;
  }
  const joined = count > 0xffff ? new Uint32Array(indices.length) : new Uint16Array(indices.length);
  let n = 0;
  for (let i = 0; i < indices.length; i += 3) {
    const a = now[indices[i]],
      b = now[indices[i + 1]],
      c = now[indices[i + 2]];
    if (a === b || b === c || c === a) continue;
    joined[n++] = a;
    joined[n++] = b;
    joined[n++] = c;
  }
  return {
    positions: gather(positions, 3, from, count),
    normals: gather(normals, 3, from, count),
    uvs: gather(uvs, 2, from, count),
    colors: gather(colors, 4, from, count),
    indices: n === joined.length ? joined : joined.slice(0, n),
  };
}
