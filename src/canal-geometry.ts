import type { MapDefinition } from "./map";

// The canal's water surface (src/village-map.ts): one flat strip along its
// course at the water level, a little wider than the cut so it runs in under
// the quays. Under a crossing the ground stands above it and hides it.
export function canalWaterGeometry(map: Pick<MapDefinition, "canal">) {
  const positions: number[] = [],
    normals: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const canal = map.canal;
  if (!canal) return { positions, normals, uvs, indices };
  const half = canal.width / 2 + 0.6,
    y = canal.water;
  // Stations every 2 m along the course, each with a mitred normal.
  const stations: { x: number; z: number; nx: number; nz: number; run: number }[] = [];
  let run = 0;
  for (let i = 1; i < canal.points.length; i++) {
    const a = canal.points[i - 1],
      b = canal.points[i],
      length = Math.hypot(b.x - a.x, b.z - a.z),
      steps = Math.max(1, Math.ceil(length / 2));
    for (let k = i === 1 ? 0 : 1; k <= steps; k++) {
      const t = k / steps;
      stations.push({ x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, nx: 0, nz: 0, run: run + length * t });
    }
    run += length;
  }
  for (let i = 0; i < stations.length; i++) {
    const p = stations[Math.max(0, i - 1)],
      n = stations[Math.min(stations.length - 1, i + 1)];
    const dx = n.x - p.x,
      dz = n.z - p.z,
      l = Math.hypot(dx, dz) || 1;
    stations[i].nx = dz / l;
    stations[i].nz = -dx / l;
  }
  for (const [i, s] of stations.entries()) {
    for (const side of [-1, 1]) {
      positions.push(s.x + s.nx * half * side, y, s.z + s.nz * half * side);
      normals.push(0, 1, 0);
      uvs.push((((side + 1) / 2) * canal.width) / 8, s.run / 8);
    }
    if (i) {
      const a = (i - 1) * 2,
        b = i * 2;
      indices.push(a, a + 1, b + 1, a, b + 1, b);
    }
  }
  // Wound so the face points up whichever way the normals turned.
  for (let t = 0; t < indices.length; t += 3) {
    const [a, b, c] = [indices[t], indices[t + 1], indices[t + 2]].map((v) => v * 3);
    const ux = positions[b] - positions[a],
      uz = positions[b + 2] - positions[a + 2],
      vx = positions[c] - positions[a],
      vz = positions[c + 2] - positions[a + 2];
    if (uz * vx - ux * vz < 0) [indices[t + 1], indices[t + 2]] = [indices[t + 2], indices[t + 1]];
  }
  return { positions, normals, uvs, indices };
}
