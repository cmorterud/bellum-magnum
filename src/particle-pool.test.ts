import { expect, it } from "vitest";
import { at, lin, ParticlePool, stride } from "./particle-pool";

it("gives a particle everything it was not told", () => {
  const pool = new ParticlePool(4, false);
  pool.add({ x: 2, life: 3, r: 0.5 }, false);
  expect(pool.list()[0]).toMatchObject({
    x: 2,
    y: 0,
    age: 0,
    life: 3,
    r: 0.5,
    g: 1,
    r2: 0.5,
    g2: 1,
    alpha: 1,
    fadeIn: 0.05,
    resting: false,
  });
  // One colour for its whole life is worked out as light once.
  expect(pool.data[at.plain]).toBe(1);
  expect(pool.data[at.linearR]).toBe(lin(0.5));
  pool.add({ life: 1, r: 1, r2: 0.2 }, false);
  expect(pool.data[stride + at.plain]).toBe(0);
});

it("takes the oldest slot when full, but not one kept in the air", () => {
  const pool = new ParticlePool(3, true);
  pool.add({ size: 1, life: 9 }, true);
  pool.add({ size: 2, life: 9 }, false);
  pool.add({ size: 3, life: 9 }, false);
  pool.add({ size: 4, life: 9 }, false);
  expect(pool.list().map((p) => p.size)).toEqual([1, 4, 3]);
  pool.clear();
  pool.add({ size: 5, life: 9 }, false);
  expect(pool.list().map((p) => p.size)).toEqual([5]);
});
