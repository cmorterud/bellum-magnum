// The ground as the horde runs over it: how high it can stand in every half
// metre of the field, and for every metre of it how far there is still to go
// to the nearest living man. One flood from the living outward answers that
// for hundreds of them at once, where a route for each would cost far too much.
// Both are worked out a few hundred cells a tick.
import { bodyBlocked, groundHeight, type MapDefinition, playArea, topSurface } from "../map";

const fine = 0.5;
/** Too high for any heap of them: a house wall. */
const sheer = 90;
const highest = 4.6;
/** What a metre costs, in the flood's own units. */
const metre = 4;
const unreached = 0xffff;

export const groundRules = {
  // Ground cells measured again each tick after a shell, and flood cells worked out.
  measure: 700,
  flood: 5200,
  // A metre of wire is this much slower to cross than open ground.
  wire: 2.2,
  // A metre with this many of them in it looks this much longer, so that they spread out along the front.
  crowded: 0.5,
};

export interface Living {
  x: number;
  z: number;
  down: boolean;
}

export class HordeGround {
  readonly x0: number;
  readonly z0: number;
  readonly across: number;
  readonly along: number;
  /** Height by half metre, and metres still to go by metre, times `metre`. */
  private readonly height: Float32Array;
  private readonly fineAcross: number;
  private readonly fineAlong: number;
  private measured = 0;
  private dirty: number[] = [];
  private readonly stale: Uint8Array;
  private go: Uint16Array;
  private next: Uint16Array;
  private buckets: number[][] = [];
  private level = 0;
  private flooding = false;
  private readonly wired: Uint8Array;
  private wireKey = "";
  /** How many of them are in each metre, told by the crowd. */
  readonly count: Uint8Array;

  constructor(private readonly map: MapDefinition) {
    const half = { x: map.width / 2 - 1, z: playArea(map).depth / 2 - 1 };
    this.x0 = -Math.floor(half.x);
    this.z0 = -Math.floor(half.z);
    // The far third of the field is theirs: nobody fights there.
    this.across = Math.floor(half.x * 1.42);
    this.along = Math.floor(half.z * 2);
    this.fineAcross = this.across / fine;
    this.fineAlong = this.along / fine;
    this.height = new Float32Array(this.fineAcross * this.fineAlong).fill(Number.NaN);
    this.stale = new Uint8Array(this.height.length);
    const cells = this.across * this.along;
    this.go = new Uint16Array(cells).fill(unreached);
    this.next = new Uint16Array(cells).fill(unreached);
    this.wired = new Uint8Array(cells);
    this.count = new Uint8Array(cells);
  }

  private measure(k: number) {
    const x = this.x0 + ((k % this.fineAcross) + 0.5) * fine,
      z = this.z0 + (Math.floor(k / this.fineAcross) + 0.5) * fine,
      ground = groundHeight(x, z, this.map);
    if (!bodyBlocked(x, z, ground, 0.22, this.map, 1.5)) return ground;
    // Something stands there: over it, or not at all.
    let top = ground;
    for (const a of [0, -0.22, 0.22]) for (const b of [0, -0.22, 0.22]) top = Math.max(top, topSurface(x + a, z + b, this.map));
    return top - ground > highest ? sheer : top;
  }
  private heightOf(k: number) {
    const h = this.height[k];
    return Number.isNaN(h) ? (this.height[k] = this.measure(k)) : h;
  }

  /** How high one of them stands here. */
  at(x: number, z: number) {
    const i = Math.min(this.fineAcross - 1, Math.max(0, Math.floor((x - this.x0) / fine))),
      j = Math.min(this.fineAlong - 1, Math.max(0, Math.floor((z - this.z0) / fine)));
    return this.heightOf(j * this.fineAcross + i);
  }
  cell(x: number, z: number) {
    const i = Math.min(this.across - 1, Math.max(0, Math.floor(x - this.x0))),
      j = Math.min(this.along - 1, Math.max(0, Math.floor(z - this.z0)));
    return j * this.across + i;
  }
  inside(x: number, z: number, margin = 1) {
    return x > this.x0 + margin && z > this.z0 + margin && x < this.x0 + this.across - margin && z < this.z0 + this.along - margin;
  }
  wireAt(cell: number) {
    return this.wired[cell] > 0;
  }

  /** The ground has changed round here: a shell, a wall put up or brought down. */
  changed(x: number, z: number, reach: number) {
    const i0 = Math.max(0, Math.floor((x - reach - this.x0) / fine)),
      i1 = Math.min(this.fineAcross - 1, Math.ceil((x + reach - this.x0) / fine)),
      j0 = Math.max(0, Math.floor((z - reach - this.z0) / fine)),
      j1 = Math.min(this.fineAlong - 1, Math.ceil((z + reach - this.z0) / fine));
    for (let j = j0; j <= j1; j++)
      for (let i = i0; i <= i1; i++) {
        const k = j * this.fineAcross + i;
        if (this.stale[k]) continue;
        this.stale[k] = 1;
        this.dirty.push(k);
      }
  }
  /** The wire that still stands. */
  lay(belts: NonNullable<MapDefinition["wireBelts"]>, cut: Record<string, boolean> | undefined) {
    const key = `${belts.length}:${cut ? Object.keys(cut).length : 0}`;
    if (key === this.wireKey) return;
    this.wireKey = key;
    this.wired.fill(0);
    for (const b of belts) {
      if (b.broken || cut?.[b.id]) continue;
      for (let x = b.x - b.w / 2 + 0.5; x < b.x + b.w / 2; x++)
        for (let z = b.z - b.d / 2 + 0.5; z < b.z + b.d / 2; z++) if (this.inside(x, z, 0)) this.wired[this.cell(x, z)] = 1;
    }
  }

  /** What is left of the field to measure before anybody runs over it: a slice of it, and whether it is done. */
  prepare(budget: number) {
    const end = Math.min(this.height.length, this.measured + budget);
    for (; this.measured < end; this.measured++) this.heightOf(this.measured);
    return this.measured >= this.height.length;
  }

  /** Once a tick: what shells have moved, and the flood from the living. */
  advance(living: () => readonly Living[]) {
    for (let n = 0; n < groundRules.measure && this.dirty.length; n++) {
      const k = this.dirty.pop()!;
      this.stale[k] = 0;
      this.height[k] = this.measure(k);
    }
    if (!this.flooding) this.begin(living());
    this.flood(groundRules.flood);
  }
  /** Runs the flood to its end: for the first rush, and for tests. */
  settle(living: readonly Living[]) {
    this.begin(living);
    this.flood(Infinity);
  }
  private begin(living: readonly Living[]) {
    this.next.fill(unreached);
    this.buckets = [];
    this.level = 0;
    this.flooding = true;
    for (const p of living) this.push(this.cell(p.x, p.z), p.down ? 14 * metre : 0);
  }
  private push(cell: number, cost: number) {
    if (cost >= this.next[cell] || cost >= unreached) return;
    this.next[cell] = cost;
    (this.buckets[cost] ??= []).push(cell);
  }
  private centre(cell: number) {
    const i = cell % this.across,
      j = (cell - i) / this.across;
    return this.heightOf((j * 2 + 1) * this.fineAcross + i * 2 + 1);
  }
  private flood(budget: number) {
    const { across, along, next, count, wired } = this;
    let left = budget;
    while (this.level < this.buckets.length) {
      const bucket = this.buckets[this.level];
      if (bucket)
        while (bucket.length) {
          if (left-- <= 0) return;
          const cell = bucket.pop()!;
          if (next[cell] !== this.level) continue;
          const i = cell % across,
            j = (cell - i) / across,
            here = this.centre(cell),
            slow = 1 + (wired[cell] ? groundRules.wire : 0) + Math.min(4, count[cell] * groundRules.crowded * 0.5);
          for (let dj = -1; dj <= 1; dj++)
            for (let di = -1; di <= 1; di++) {
              if ((!di && !dj) || i + di < 0 || j + dj < 0 || i + di >= across || j + dj >= along) continue;
              const from = cell + dj * across + di;
              if (next[from] <= this.level) continue;
              // They come from there to here.
              const rise = here - this.centre(from);
              if (rise > highest) continue;
              const climb = rise > 0.5 ? 1 + rise * 3.2 : rise < -1 ? 1 : 0;
              this.push(from, this.level + Math.round(metre * (di && dj ? 1.414 : 1) * slow + metre * climb));
            }
        }
      this.level++;
    }
    [this.go, this.next] = [this.next, this.go];
    this.flooding = false;
  }

  /** Metres, or as good as, still to go from here; Infinity where nobody can be reached. */
  left(cell: number) {
    const d = this.go[cell];
    return d === unreached ? Infinity : d / metre;
  }
  /** The way on from here. */
  way(x: number, z: number, out: { x: number; z: number }) {
    const cell = this.cell(x, z),
      i = cell % this.across,
      j = (cell - i) / this.across;
    let best = this.go[cell],
      bx = 0,
      bz = 0;
    for (let dj = -1; dj <= 1; dj++)
      for (let di = -1; di <= 1; di++) {
        if ((!di && !dj) || i + di < 0 || j + dj < 0 || i + di >= this.across || j + dj >= this.along) continue;
        const d = this.go[cell + dj * this.across + di];
        if (d < best) {
          best = d;
          bx = this.x0 + i + di + 0.5 - x;
          bz = this.z0 + j + dj + 0.5 - z;
        }
      }
    const l = Math.hypot(bx, bz);
    out.x = l ? bx / l : 0;
    out.z = l ? bz / l : 0;
    return l > 0;
  }
}
