// The stone a railway is packed in (src/railhead-yard.ts), drawn by a background worker (src/surface-bake.ts).

export const hash = (n: number) => {
  const s = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
};

/** Broken stone from above: each lump lit from one side, dark in the gaps, sooty and oily in drifts. */
export function ballastPixels(size = 512, across = 22) {
  const out = new Uint8Array(size * size * 4),
    cell = size / across,
    lumps = Array.from({ length: across * across }, (_, i) => ({
      x: (i % across) + 0.5 + (hash(i * 1.1) - 0.5) * 0.7,
      y: Math.floor(i / across) + 0.5 + (hash(i * 2.3) - 0.5) * 0.7,
      size: 0.8 + hash(i * 3.7) * 0.5,
      tone: 0.62 + hash(i * 4.9) * 0.5,
      warm: hash(i * 6.1),
      tilt: (hash(i * 7.7) - 0.5) * 0.5,
      roll: (hash(i * 8.3) - 0.5) * 0.5,
    }));
  for (let y = 0, o = 0; y < size; y++)
    for (let x = 0; x < size; x++, o += 4) {
      const u = x / cell,
        v = y / cell;
      let first = 9,
        second = 9,
        best = lumps[0],
        bx = 0,
        by = 0;
      for (let j = Math.floor(v) - 1; j <= Math.floor(v) + 1; j++)
        for (let i = Math.floor(u) - 1; i <= Math.floor(u) + 1; i++) {
          const lump = lumps[((j + across) % across) * across + ((i + across) % across)],
            dx = u - (lump.x + i - ((i + across) % across)),
            dy = v - (lump.y + j - ((j + across) % across)),
            d = (Math.abs(dx) * 0.55 + Math.hypot(dx, dy) * 0.6) / lump.size;
          if (d < first) {
            second = first;
            first = d;
            best = lump;
            bx = dx;
            by = dy;
          } else if (d < second) second = d;
        }
      const gap = Math.min(1, (second - first) * 5),
        light = 1 + (bx * (0.5 + best.tilt) + by * (0.35 + best.roll)) * 0.8,
        tone = best.tone * light * (0.38 + 0.62 * gap) * 105 + hash(o * 0.37) * 9;
      out[o] = tone * (1.02 + best.warm * 0.1);
      out[o + 1] = tone;
      out[o + 2] = tone * (0.94 - best.warm * 0.1);
      out[o + 3] = 255;
    }
  return out;
}
