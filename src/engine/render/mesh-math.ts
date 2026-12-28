// Vertex normals and tangents for an indexed triangle mesh: the same numbers
// as PlayCanvas's calculateNormals and calculateTangents, to the last bit
// (mesh-math.test.ts compares them), without its vector objects and without
// the engine, so a worker can use them without loading it.

export function vertexNormals(positions: ArrayLike<number>, indices: ArrayLike<number>): number[] {
  const count = positions.length,
    normals: number[] = new Array(count);
  for (let i = 0; i < count; i++) normals[i] = 0;
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const a = indices[i] * 3,
      b = indices[i + 1] * 3,
      c = indices[i + 2] * 3,
      ax = positions[a],
      ay = positions[a + 1],
      az = positions[a + 2],
      ux = positions[b] - ax,
      uy = positions[b + 1] - ay,
      uz = positions[b + 2] - az,
      vx = positions[c] - ax,
      vy = positions[c + 1] - ay,
      vz = positions[c + 2] - az;
    let nx = uy * vz - vy * uz,
      ny = uz * vx - vz * ux,
      nz = ux * vy - vx * uy;
    const square = nx * nx + ny * ny + nz * nz;
    if (square > 0) {
      const inverse = 1 / Math.sqrt(square);
      nx *= inverse;
      ny *= inverse;
      nz *= inverse;
    }
    normals[a] += nx;
    normals[a + 1] += ny;
    normals[a + 2] += nz;
    normals[b] += nx;
    normals[b + 1] += ny;
    normals[b + 2] += nz;
    normals[c] += nx;
    normals[c + 1] += ny;
    normals[c + 2] += nz;
  }
  for (let i = 0; i < count; i += 3) {
    const x = normals[i],
      y = normals[i + 1],
      z = normals[i + 2],
      square = x * x + y * y + z * z,
      inverse = square > 0 ? 1 / Math.sqrt(square) : 0;
    normals[i] *= inverse;
    normals[i + 1] *= inverse;
    normals[i + 2] *= inverse;
  }
  return normals;
}

export function vertexTangents(
  positions: ArrayLike<number>,
  normals: ArrayLike<number>,
  uvs: ArrayLike<number>,
  indices: ArrayLike<number>,
): Float32Array {
  const vertices = positions.length / 3,
    along = new Float32Array(vertices * 3),
    across = new Float32Array(vertices * 3),
    tangents = new Float32Array(vertices * 4);
  for (let i = 0; i + 2 < indices.length; i += 3) {
    const i1 = indices[i],
      i2 = indices[i + 1],
      i3 = indices[i + 2],
      a = i1 * 3,
      b = i2 * 3,
      c = i3 * 3,
      x1 = positions[b] - positions[a],
      x2 = positions[c] - positions[a],
      y1 = positions[b + 1] - positions[a + 1],
      y2 = positions[c + 1] - positions[a + 1],
      z1 = positions[b + 2] - positions[a + 2],
      z2 = positions[c + 2] - positions[a + 2],
      s1 = uvs[i2 * 2] - uvs[i1 * 2],
      s2 = uvs[i3 * 2] - uvs[i1 * 2],
      t1 = uvs[i2 * 2 + 1] - uvs[i1 * 2 + 1],
      t2 = uvs[i3 * 2 + 1] - uvs[i1 * 2 + 1],
      area = s1 * t2 - s2 * t1;
    let sx = 0,
      sy = 1,
      sz = 0,
      tx = 1,
      ty = 0,
      tz = 0;
    if (area !== 0) {
      const r = 1 / area;
      sx = (t2 * x1 - t1 * x2) * r;
      sy = (t2 * y1 - t1 * y2) * r;
      sz = (t2 * z1 - t1 * z2) * r;
      tx = (s1 * x2 - s2 * x1) * r;
      ty = (s1 * y2 - s2 * y1) * r;
      tz = (s1 * z2 - s2 * z1) * r;
    }
    for (let k = 0; k < 3; k++) {
      const at = k === 0 ? a : k === 1 ? b : c;
      along[at] += sx;
      along[at + 1] += sy;
      along[at + 2] += sz;
      across[at] += tx;
      across[at + 1] += ty;
      across[at + 2] += tz;
    }
  }
  for (let v = 0; v < vertices; v++) {
    const i = v * 3,
      nx = normals[i],
      ny = normals[i + 1],
      nz = normals[i + 2],
      ax = along[i],
      ay = along[i + 1],
      az = along[i + 2],
      dot = nx * ax + ny * ay + nz * az;
    let x = ax - nx * dot,
      y = ay - ny * dot,
      z = az - nz * dot;
    const square = x * x + y * y + z * z;
    if (square > 0) {
      const inverse = 1 / Math.sqrt(square);
      x *= inverse;
      y *= inverse;
      z *= inverse;
    }
    const side = (ny * az - ay * nz) * across[i] + (nz * ax - az * nx) * across[i + 1] + (nx * ay - ax * ny) * across[i + 2];
    tangents[v * 4] = x;
    tangents[v * 4 + 1] = y;
    tangents[v * 4 + 2] = z;
    tangents[v * 4 + 3] = side < 0 ? -1 : 1;
  }
  return tangents;
}

/** The same, with nothing in place of what a face without an area or a direction gives: such numbers break a draw. */
export function finiteTangents(...mesh: Parameters<typeof vertexTangents>): Float32Array {
  const tangents = vertexTangents(...mesh);
  for (let i = 0; i < tangents.length; i++) if (!Number.isFinite(tangents[i])) tangents[i] = 0;
  return tangents;
}

/** A number for what some arrays hold. Worked out where they are made, off the page. */
export function patchStamp(...arrays: (Float32Array | Uint16Array | Uint32Array | undefined)[]) {
  let h = 0x811c9dc5;
  for (const a of arrays) {
    if (!a) continue;
    const words = a.BYTES_PER_ELEMENT === 2 ? a : new Uint32Array(a.buffer, a.byteOffset, a.length);
    for (let i = 0; i < words.length; i++) h = Math.imul(h ^ words[i], 0x01000193) ^ (h >>> 15);
    h = Math.imul(h ^ a.length, 0x01000193);
  }
  return h >>> 0;
}
