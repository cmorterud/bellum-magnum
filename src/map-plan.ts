// A plan of a battlefield drawn from its map data (ground height shaded,
// water, solid boxes by kind, trees), in the overhead frame the rendered
// pictures use (src/map-overhead.ts). The map guide shows it
// when no current picture exists; the map editor draws it under its edits.
import { floodDepth } from "./standing-water";
import { groundHeight, type MapDefinition } from "./map";
import { overheadFrame } from "./map-overhead";
import { yieldToBrowser } from "./engine/sliced-work";

// A plan from the map data: ground height shaded, water, solid boxes by kind, trees.
export async function drawPlan(map: MapDefinition): Promise<HTMLCanvasElement> {
  const f = overheadFrame(map),
    scale = Math.min(4, 1400 / f.width),
    w = Math.round(f.width * scale),
    h = Math.round(f.height * scale);
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const g = c.getContext("2d")!;
  const px = (x: number) => (x - f.x0) * scale,
    pz = (z: number) => (z - f.z0) * scale;
  if (map.sky) {
    g.fillStyle = "#6f7e93";
    g.fillRect(0, 0, w, h);
  } else {
    const step = Math.max(2, Math.round(scale * Math.max(0.5, f.width / 500))),
      cols = Math.ceil(w / step),
      rows = Math.ceil(h / step);
    const hs = new Float32Array(cols * rows);
    for (let r = 0; r < rows; r++) {
      for (let q = 0; q < cols; q++)
        hs[r * cols + q] = groundHeight(f.x0 + ((q + 0.5) * step) / scale, f.z0 + ((r + 0.5) * step) / scale, map);
      if (r % 24 === 23) await yieldToBrowser();
    }
    const sorted = Float32Array.from(hs).sort(),
      lo = sorted[Math.floor(sorted.length * 0.02)],
      hi = sorted[Math.floor(sorted.length * 0.98)] || lo + 1;
    const metres = step / scale;
    for (let r = 0; r < rows; r++)
      for (let q = 0; q < cols; q++) {
        const v = hs[r * cols + q],
          t = Math.max(0, Math.min(1, (v - lo) / Math.max(0.5, hi - lo)));
        const dx = (hs[r * cols + Math.min(cols - 1, q + 1)] - hs[r * cols + Math.max(0, q - 1)]) / (2 * metres);
        const dz = (hs[Math.min(rows - 1, r + 1) * cols + q] - hs[Math.max(0, r - 1) * cols + q]) / (2 * metres);
        const shade = Math.max(0.45, Math.min(1.35, 1 + (-dx - dz) * 0.6));
        const wet =
          v < -0.5 || (!!map.flood && floodDepth(f.x0 + ((q + 0.5) * step) / scale, f.z0 + ((r + 0.5) * step) / scale, map, v) > 0);
        const [R, G, B] = wet ? [70, 92, 104] : [96 + 70 * t, 92 + 62 * t, 64 + 44 * t];
        g.fillStyle = `rgb(${(R * shade) | 0},${(G * shade) | 0},${(B * shade) | 0})`;
        g.fillRect(q * step, r * step, step, step);
      }
    if (map.coast) {
      g.save();
      g.beginPath();
      g.rect(0, 0, w, h);
      map.coast.forEach((p, i) => (i ? g.lineTo(px(p.x), pz(p.z)) : g.moveTo(px(p.x), pz(p.z))));
      g.closePath();
      g.fillStyle = "#3d6680";
      g.fill("evenodd");
      g.restore();
    }
    const line = (points: { x: number; z: number }[], width: number) => {
      g.beginPath();
      points.forEach((p, i) => (i ? g.lineTo(px(p.x), pz(p.z)) : g.moveTo(px(p.x), pz(p.z))));
      g.lineWidth = width * scale;
      g.lineCap = "round";
      g.lineJoin = "round";
      g.strokeStyle = "#4b7c96";
      g.stroke();
    };
    for (const s of map.streams ?? []) line(s.points, 3);
    if (map.canal) line(map.canal.points, map.canal.width);
  }
  const fills: Record<string, string> = {
    building: "#8a8479",
    masonry: "#9b9284",
    concrete: "#a7a49c",
    bunker: "#7b786f",
    container: "#4c4a45",
    barrier: "#6c6a62",
    sandbag: "#c4b07c",
    wood: "#8b6a43",
    log: "#7a5a37",
    stump: "#6b5236",
    rubble: "#7c7466",
    gun: "#333",
    wire: "#2b2b2b",
    tree: "#3f5f32",
    brush: "#56703f",
  };
  for (const b of map.boxes) {
    if (b.h < 0.4) continue;
    g.fillStyle = fills[b.kind] ?? "#777";
    g.globalAlpha = b.kind === "tree" || b.kind === "brush" ? 0.8 : 0.95;
    g.fillRect(px(b.x - b.w / 2), pz(b.z - b.d / 2), Math.max(1, b.w * scale), Math.max(1, b.d * scale));
  }
  g.globalAlpha = 0.85;
  g.fillStyle = "#3f5f32";
  for (const v of map.vegetation ?? []) {
    g.beginPath();
    g.arc(px(v.x), pz(v.z), Math.max(1.5, Math.min(v.w, 4) * scale * 0.5), 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  return c;
}
