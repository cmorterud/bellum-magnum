// The battle's puffs, sparks and clods, laid out side by side in one block of
// numbers. There are up to 4,100 of them and each is moved and drawn every
// frame. As one object each, with every number a trip to memory of its own,
// that was a tenth of the page's work on Spring Offensive.

export type Particle = {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  age: number;
  life: number;
  size: number;
  grow: number;
  frame: number;
  roll: number;
  spin: number;
  r: number;
  g: number;
  b: number;
  // Colour it cools or settles to over its life.
  r2: number;
  g2: number;
  b2: number;
  // Exponent on the colour change: > 1 holds the first colour longer.
  cool: number;
  alpha: number;
  fadeIn: number;
  // Share of its life it stays at full strength before it thins; 0 thins from the start.
  hold: number;
  drag: number;
  gravity: number;
  wind: number;
  // > 0: drawn along its velocity, this many seconds of travel long.
  stretch: number;
  width: number;
  // Stops on the ground and lies there (clods), or dies on it (spray).
  floor: 0 | 1 | 2;
  resting: boolean;
  // Seconds between dirt puffs left behind while it flies; 0 for none.
  // trail: puff spacing in widths of flight; trailAt: distance flown since the last puff.
  trail: number;
  trailAt: number;
  trailR: number;
  trailG: number;
  trailB: number;
  // Fire only: how much of what is behind it a flame hides, 1 for a solid core, 0 for light alone.
  solid: number;
  kept: boolean; // still in the air when the pool is full: not given to a newer puff
};

/** Where each number of a particle stands in its stretch of the block: first what moving it needs, then what drawing it does. */
export const at = {
  age: 0,
  life: 1,
  resting: 2,
  drag: 3,
  wind: 4,
  gravity: 5,
  vx: 6,
  vy: 7,
  vz: 8,
  x: 9,
  y: 10,
  z: 11,
  roll: 12,
  spin: 13,
  trail: 14,
  floor: 15,
  width: 16,
  size: 17,
  grow: 18,
  stretch: 19,
  hold: 20,
  fadeIn: 21,
  alpha: 22,
  solid: 23,
  frame: 24,
  /** 1: it keeps its first colour, and `linear*` is that colour as light. */
  plain: 25,
  linearR: 26,
  linearG: 27,
  linearB: 28,
  cool: 29,
  r: 30,
  g: 31,
  b: 32,
  r2: 33,
  g2: 34,
  b2: 35,
  trailAt: 36,
  trailR: 37,
  trailG: 38,
  trailB: 39,
  kept: 40,
} as const satisfies Record<keyof Particle | "plain" | "linearR" | "linearG" | "linearB", number>;
export const stride = 41;

/** A colour as it should look on screen, as light: the output is gamma-corrected. */
export const lin = (c: number) => Math.max(0, c) ** 2.2;

export class ParticlePool {
  readonly data: Float64Array;
  /** Slots used so far; those past their life stay until something newer takes them. */
  count = 0;
  private next = 0;
  /** `keeps`: whether a slot marked `kept` and still in the air is passed over when the pool is full. */
  constructor(
    readonly cap: number,
    private keeps: boolean,
  ) {
    this.data = new Float64Array(cap * stride);
  }
  add(p: Partial<Particle>, kept: boolean) {
    const d = this.data;
    let slot = this.count;
    if (slot < this.cap) this.count++;
    else {
      if (this.keeps)
        for (let i = 0; i < this.cap; i++) {
          const o = this.next * stride;
          if (!d[o + at.kept] || d[o + at.age] >= d[o + at.life]) break;
          this.next = (this.next + 1) % this.cap;
        }
      slot = this.next;
      this.next = (this.next + 1) % this.cap;
    }
    const o = slot * stride,
      r = p.r ?? 1,
      g = p.g ?? 1,
      b = p.b ?? 1,
      // Given a second red, it has a whole second colour.
      two = p.r2 !== undefined,
      r2 = p.r2 ?? r,
      g2 = two ? (p.g2 ?? 1) : g,
      b2 = two ? (p.b2 ?? 1) : b,
      plain = r2 === r && g2 === g && b2 === b;
    d[o + at.age] = p.age ?? 0;
    d[o + at.life] = p.life ?? 0;
    d[o + at.resting] = p.resting ? 1 : 0;
    d[o + at.drag] = p.drag ?? 0;
    d[o + at.wind] = p.wind ?? 0;
    d[o + at.gravity] = p.gravity ?? 0;
    d[o + at.vx] = p.vx ?? 0;
    d[o + at.vy] = p.vy ?? 0;
    d[o + at.vz] = p.vz ?? 0;
    d[o + at.x] = p.x ?? 0;
    d[o + at.y] = p.y ?? 0;
    d[o + at.z] = p.z ?? 0;
    d[o + at.roll] = p.roll ?? 0;
    d[o + at.spin] = p.spin ?? 0;
    d[o + at.trail] = p.trail ?? 0;
    d[o + at.floor] = p.floor ?? 0;
    d[o + at.width] = p.width ?? 0;
    d[o + at.size] = p.size ?? 0;
    d[o + at.grow] = p.grow ?? 0;
    d[o + at.stretch] = p.stretch ?? 0;
    d[o + at.hold] = p.hold ?? 0;
    d[o + at.fadeIn] = p.fadeIn ?? 0.05;
    d[o + at.alpha] = p.alpha ?? 1;
    d[o + at.solid] = p.solid ?? 0.85;
    d[o + at.frame] = p.frame ?? 0;
    d[o + at.plain] = plain ? 1 : 0;
    d[o + at.linearR] = plain ? lin(r) : 0;
    d[o + at.linearG] = plain ? lin(g) : 0;
    d[o + at.linearB] = plain ? lin(b) : 0;
    d[o + at.cool] = p.cool ?? 1;
    d[o + at.r] = r;
    d[o + at.g] = g;
    d[o + at.b] = b;
    d[o + at.r2] = r2;
    d[o + at.g2] = g2;
    d[o + at.b2] = b2;
    d[o + at.trailAt] = p.trailAt ?? 0;
    d[o + at.trailR] = p.trailR ?? 0;
    d[o + at.trailG] = p.trailG ?? 0;
    d[o + at.trailB] = p.trailB ?? 0;
    d[o + at.kept] = kept ? 1 : 0;
  }
  clear() {
    this.count = this.next = 0;
  }
  /** A copy as one object each, to look at in a test. */
  list(): Particle[] {
    return Array.from({ length: this.count }, (_, i) => {
      const q = Object.fromEntries(Object.entries(at).map(([name, k]) => [name, this.data[i * stride + k]]));
      return { ...q, resting: !!q.resting, kept: !!q.kept } as unknown as Particle;
    });
  }
}
