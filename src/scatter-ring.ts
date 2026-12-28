import { chunkDistance, lipReach, scatterRules, type ScatterChunk, type ScatterField } from "./ground-scatter";

// No piece of this kind in the chunk is farther from the eye than this. Turf hangs up to a
// step outside its chunk (`lipReach`).
function farthest(ix: number, iz: number, chunk: ScatterChunk, k: number, x: number, y: number, z: number) {
  const half = scatterRules.chunk / 2,
    dx = Math.abs((ix + 0.5) * scatterRules.chunk - x) + half + lipReach,
    dz = Math.abs((iz + 0.5) * scatterRules.chunk - z) + half + lipReach,
    dy = Math.max(Math.abs(chunk.lows[k] - y), Math.abs(chunk.highs[k] - y));
  return Math.hypot(dx, dy, dz);
}

// The ring the renderer draws: per kind, the instance matrices of every piece
// within the radius of the eye, faded toward the edge.
export class ScatterRing {
  readonly data: Float32Array[];
  readonly counts: number[];
  // Where the eye was when the ring was last rebuilt, and when the chunks round it were last looked over.
  private last = { x: Infinity, y: Infinity, z: Infinity };
  private looked = { x: Infinity, z: Infinity };
  // Chunks still to lay out, the nearest last, and the one in hand.
  private missing: { ix: number; iz: number; d: number }[] = [];
  private work?: { ix: number; iz: number; steps: Generator<void, ScatterChunk, void> };
  // A chunk in reach was laid out and is not in the ring yet, for so many frames.
  private fresh = false;
  private waited = 0;
  readonly capacity: number[];
  constructor(readonly field: ScatterField) {
    this.capacity = field.kinds.map((k) => (k.shape === "tuft" ? scatterRules.grassCapacity : scatterRules.capacity));
    this.data = this.capacity.map((n) => new Float32Array(n * 16));
    this.counts = field.kinds.map(() => 0);
  }
  invalidate(keys: Iterable<string>) {
    const changed = [...keys];
    // The one in hand was begun on the old ground.
    const inHand = !!this.work && changed.includes(`${this.work.ix},${this.work.iz}`);
    if (inHand) this.work = undefined;
    if (this.field.invalidate(changed) || inHand) this.looked.x = Infinity;
  }
  // Lays out missing chunks nearest first while the budget lasts, at least a
  // step of one a call, then rebuilds the instance data if the eye moved or
  // chunks in reach came in. Returns true when `data`/`counts` changed.
  update(eyeX: number, eyeY: number, eyeZ: number, budgetMs = 1.5, now: () => number = () => performance.now()) {
    if (!this.field.kinds.length) return false;
    const { radius, step, gather } = scatterRules;
    if (Math.hypot(eyeX - this.looked.x, eyeZ - this.looked.z) >= step) this.look(eyeX, eyeZ);
    if (this.work || this.missing.length) this.layOut(eyeX, eyeZ, budgetMs, now);
    const moved = Math.hypot(eyeX - this.last.x, eyeY - this.last.y, eyeZ - this.last.z);
    if (moved < step) {
      if (!this.fresh) return false;
      const more = this.missing.length > 0 && this.missing[this.missing.length - 1].d <= radius;
      if (more && ++this.waited < gather) return false;
    }
    this.field.evict(eyeX, eyeZ, radius + scatterRules.chunk * 2);
    this.last = { x: eyeX, y: eyeY, z: eyeZ };
    this.fresh = false;
    this.waited = 0;
    this.rebuild(eyeX, eyeY, eyeZ);
    return true;
  }
  // Which chunks in reach, and a little past it, are not laid out.
  private look(eyeX: number, eyeZ: number) {
    const { radius, chunk: size, ahead } = scatterRules,
      reach = radius + ahead;
    this.looked = { x: eyeX, z: eyeZ };
    this.missing = [];
    for (let ix = Math.floor((eyeX - reach) / size); ix <= Math.floor((eyeX + reach) / size); ix++)
      for (let iz = Math.floor((eyeZ - reach) / size); iz <= Math.floor((eyeZ + reach) / size); iz++) {
        const d = chunkDistance(ix, iz, eyeX, eyeZ, size);
        if (d > reach || (this.work?.ix === ix && this.work.iz === iz) || this.field.has(`${ix},${iz}`)) continue;
        this.missing.push({ ix, iz, d });
      }
    this.missing.sort((a, b) => b.d - a.d);
  }
  private layOut(eyeX: number, eyeZ: number, budgetMs: number, now: () => number) {
    const start = now();
    do {
      if (!this.work) {
        const next = this.missing.pop();
        if (!next) return;
        this.work = { ix: next.ix, iz: next.iz, steps: this.field.building(next.ix, next.iz) };
      }
      const { ix, iz, steps } = this.work;
      if (!steps.next().done) continue;
      this.work = undefined;
      if (chunkDistance(ix, iz, eyeX, eyeZ) <= scatterRules.radius) this.fresh = true;
    } while (now() - start < budgetMs);
  }
  private rebuild(eyeX: number, eyeY: number, eyeZ: number) {
    const { radius, chunk: size, fade } = scatterRules;
    this.counts.fill(0);
    for (let ix = Math.floor((eyeX - radius) / size); ix <= Math.floor((eyeX + radius) / size); ix++)
      for (let iz = Math.floor((eyeZ - radius) / size); iz <= Math.floor((eyeZ + radius) / size); iz++) {
        if (chunkDistance(ix, iz, eyeX, eyeZ, size) > radius) continue;
        const chunk = this.field.get(`${ix},${iz}`);
        if (!chunk) continue;
        for (let k = 0; k < chunk.counts.length; k++) {
          const src = chunk.matrices[k],
            centres = chunk.centres[k],
            out = this.data[k],
            // Small things are lost in the ground long before the ring's edge.
            reach = Math.min(radius, this.field.kinds[k].reach ?? radius),
            inner = reach - fade;
          let count = this.counts[k];
          const pieces = chunk.counts[k];
          // Most chunks lie wholly inside the edge, where every piece is full size.
          if (pieces && count + pieces <= this.capacity[k] && farthest(ix, iz, chunk, k, eyeX, eyeY, eyeZ) <= inner) {
            out.set(chunk.matrices[k], count * 16);
            this.counts[k] = count + pieces;
            continue;
          }
          for (let i = 0; i < chunk.counts[k] && count < this.capacity[k]; i++) {
            const dx = centres[i * 3] - eyeX,
              dy = centres[i * 3 + 1] - eyeY,
              dz = centres[i * 3 + 2] - eyeZ;
            const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
            if (d >= reach) continue;
            const f = d <= inner ? 1 : 1 - (d - inner) / fade,
              o = count * 16,
              s = i * 16;
            for (let j = 0; j < 12; j++) out[o + j] = src[s + j] * f;
            out[o + 12] = src[s + 12];
            out[o + 13] = src[s + 13];
            out[o + 14] = src[s + 14];
            out[o + 15] = 1;
            count++;
          }
          this.counts[k] = count;
        }
      }
  }
  total() {
    return this.counts.reduce((a, b) => a + b, 0);
  }
}
