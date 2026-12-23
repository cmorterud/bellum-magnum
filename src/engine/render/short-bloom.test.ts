import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { type BloomPass, bloomSteps, shortBloom, shortenBloom, tentWidth } from "./short-bloom";

// Both chains on plain arrays, to hold the shaders' arithmetic together.
type Picture = { w: number; h: number; at: Float64Array };
const picture = (w: number, h: number, of: (u: number, v: number) => number): Picture => {
  const at = new Float64Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) at[y * w + x] = of((x + 0.5) / w, (y + 0.5) / h);
  return { w, h, at };
};
const read = ({ w, h, at }: Picture, u: number, v: number) => {
  const x = u * w - 0.5,
    y = v * h - 0.5,
    x0 = Math.floor(x),
    y0 = Math.floor(y),
    texel = (i: number, j: number) => at[Math.min(h - 1, Math.max(0, j)) * w + Math.min(w - 1, Math.max(0, i))],
    mix = (a: number, b: number, t: number) => a + (b - a) * t;
  return mix(mix(texel(x0, y0), texel(x0 + 1, y0), x - x0), mix(texel(x0, y0 + 1), texel(x0 + 1, y0 + 1), x - x0), y - y0);
};
// The engine's halving: thirteen readings.
const halve = (p: Picture) =>
  picture(Math.max(1, Math.floor(p.w / 2)), Math.max(1, Math.floor(p.h / 2)), (u, v) => {
    const s = (i: number, j: number) => read(p, u + i / p.w, v + j / p.h);
    return (
      s(0, 0) * 0.125 +
      (s(-2, 2) + s(2, 2) + s(-2, -2) + s(2, -2)) * 0.03125 +
      (s(0, 2) + s(-2, 0) + s(2, 0) + s(0, -2)) * 0.0625 +
      (s(-1, 1) + s(1, 1) + s(-1, -1) + s(1, -1)) * 0.125
    );
  });
const tent = (p: Picture, u: number, v: number, width = 1) => {
  let sum = 0;
  for (const [i, a] of [
    [-1, 0.25],
    [0, 0.5],
    [1, 0.25],
  ] as const)
    for (const [j, b] of [
      [-1, 0.25],
      [0, 0.5],
      [1, 0.25],
    ] as const)
      sum += a * b * read(p, u + (i * width) / p.w, v + (j * width) / p.h);
  return sum;
};
const steps = (first: Picture, count: number) => {
  const all = [first];
  while (all.length < count) all.push(halve(all[all.length - 1]));
  return all;
};
function engineGlow(first: Picture, count: number) {
  const all = steps(first, count);
  return all.slice(0, -1).reduceRight(
    (below, p) => {
      const up = picture(p.w, p.h, (u, v) => tent(below, u, v));
      return { ...p, at: p.at.map((x, i) => x + up.at[i]) };
    },
    all[count - 1],
  );
}
function shortGlow(first: Picture, count: number) {
  const all = steps(first, count),
    last = all[count - 1];
  const wide = picture(last.w, last.h, (u, v) => {
    const x = u * last.w - 0.5,
      y = v * last.h - 0.5;
    let result = read(last, u, v);
    for (const width of shortBloom.widths) {
      let sum = 0,
        weight = 0;
      last.at.forEach((c, i) => {
        const w = Math.exp(-((Math.floor(i / last.w) - y) ** 2 + ((i % last.w) - x) ** 2) / (2 * width * width));
        sum += c * w;
        weight += w;
      });
      result += sum / weight;
    }
    return result;
  });
  const layers = [...all.slice(1, -1), wide],
    up = picture(first.w, first.h, (u, v) => layers.reduce((sum, p, i) => sum + tent(p, u, v, tentWidth(i + 1)), 0));
  return { ...first, at: first.at.map((x, i) => x + up.at[i]) };
}

it("glows as the engine's chain does", () => {
  // Fires and flashes, in a scene halved to 800x406.
  const spots = [
    [0.2, 0.3, 0.01, 6],
    [0.7, 0.55, 0.02, 3],
    [0.5, 0.9, 0.004, 8],
    [0.97, 0.1, 0.03, 2],
  ];
  const first = picture(400, 203, (u, v) => {
    for (const [x, y, size, light] of spots) if (Math.hypot(u - x, (v - y) / 2) < size) return light;
    return 0;
  });
  expect(bloomSteps(800, 406)).toBe(4);
  const engine = engineGlow(first, 8),
    short = shortGlow(first, 4);
  const brightest = Math.max(...engine.at),
    mean = engine.at.reduce((a, b) => a + b) / engine.at.length,
    off = engine.at.map((x, i) => Math.abs(x - short.at[i]));
  expect(short.at.reduce((a, b) => a + b) / short.at.length / mean).toBeCloseTo(1, 1);
  expect(Math.max(...off) / brightest).toBeLessThan(0.03);
  expect(off.reduce((a, b) => a + b) / off.length / mean).toBeLessThan(0.08);
}, 60000);

it("halves until a picture under 32 pixels, and leaves small scenes to the engine", () => {
  expect(bloomSteps(1600, 813)).toBe(5);
  expect(bloomSteps(200, 64)).toBe(2);
  expect(bloomSteps(200, 63)).toBe(0);
});

it("keeps to the engine's hooks", () => {
  const made: number[] = [],
    device = new pc.NullGraphicsDevice(undefined as unknown as HTMLCanvasElement) as pc.GraphicsDevice;
  const pass = {
    frameUpdate() {},
    calcMipLevels: () => 8,
    createRenderPasses: (n: number) => made.push(n),
    destroyRenderPasses() {},
    destroyRenderTargets() {},
  } as unknown as BloomPass;
  // No WebGL2 here: the engine's chain stays.
  expect(shortenBloom(pass, device)).toBe(false);
  expect(shortenBloom({ ...pass, createRenderPasses: undefined } as unknown as BloomPass, device)).toBe(false);
  pass.createRenderPasses(8);
  expect(made).toEqual([8]);
});
