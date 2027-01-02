// The horde itself: hundreds of the dead as rows in plain arrays. Each tick one
// of them runs the way the ground says (src/horde/ground.ts), is pushed apart
// from those round him, climbs what he can, and claws at whoever he reaches.
// What he can't climb he presses against, and the next climbs over him: a heap
// of them is how they get over a wall or out of a deep trench.
import { HordeGround } from "./ground";
import type { MapDefinition } from "../map";

export const dead = { none: 0, run: 1, climb: 2, claw: 3, crawl: 4 } as const;
export type DeadState = (typeof dead)[keyof typeof dead];

export const crowdRules = {
  most: 400,
  hp: 100,
  // Metres a second: each has his own pace between these. A man sprints at 7.
  pace: [4.5, 6.3],
  crawl: 1.3,
  // What is left of his pace in wire.
  wire: 0.3,
  // Up to this he steps; up to this he climbs by himself, at this pace.
  step: 0.5,
  climbs: 1.55,
  climbing: 2.1,
  // Bodies keep this far apart, and push with this much.
  room: 0.72,
  push: 5.2,
  // How many stand in a metre before the next are on top of them, how much higher each layer is, and the most layers.
  layer: 3,
  layerUp: 0.5,
  layers: 6,
  falls: 18,
  // Within this he makes straight for a man; within this he claws.
  sees: 9,
  reach: 1.15,
  tall: 1.5,
  // A blow lands this long after he begins it, and he begins one this often.
  strikes: 9,
  every: 26,
  // Hit and not killed, he reels for so long.
  reels: 9,
  // Shot in the legs below this, he goes on without them.
  legs: 62,
};

/** A man they are after, as the crowd sees him. */
export interface Prey {
  id: number;
  x: number;
  y: number;
  z: number;
  down: boolean;
}

// The crowd's own chances, apart from the battle's, so that it never changes what a soldier's round does.
function chance(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export class Crowd {
  readonly most = crowdRules.most;
  /** dead.none where the row is free. */
  readonly state = new Uint8Array(this.most);
  /** Goes up each time the row is somebody new, so that a page never draws one turning into another. */
  readonly who = new Uint16Array(this.most);
  readonly x = new Float32Array(this.most);
  readonly y = new Float32Array(this.most);
  readonly z = new Float32Array(this.most);
  readonly yaw = new Float32Array(this.most);
  readonly hp = new Float32Array(this.most);
  readonly pace = new Float32Array(this.most);
  private readonly fall = new Float32Array(this.most);
  private readonly lift = new Float32Array(this.most);
  private readonly wayX = new Float32Array(this.most);
  private readonly wayZ = new Float32Array(this.most);
  private readonly reelUntil = new Int32Array(this.most);
  private readonly blowAt = new Int32Array(this.most);
  private readonly prey = new Int16Array(this.most);
  /** Who stands in which metre: the rows sorted by cell, and where each cell's begin. */
  private readonly first: Uint16Array;
  private readonly row = new Uint16Array(this.most);
  private readonly cellOf = new Int32Array(this.most);
  private readonly used: number[] = [];
  /** How many are on their feet, and the rows up to which any are. */
  up = 0;
  /** How much of their pace they run at now. */
  haste = 1;
  top = 0;
  private born = 0;
  readonly random: () => number;
  private readonly way = { x: 0, z: 0 };

  constructor(
    readonly ground: HordeGround,
    seed: number,
  ) {
    this.first = new Uint16Array(ground.across * ground.along + 1);
    this.random = chance(seed ^ 0x5eed);
  }
  static on(map: MapDefinition, seed: number) {
    return new Crowd(new HordeGround(map), seed);
  }

  /** One more gets up here; -1 when there is no room for him. */
  rise(x: number, z: number, haste = 1): number {
    let i = 0;
    while (i < this.most && this.state[i]) i++;
    if (i === this.most) return -1;
    const [slow, quick] = crowdRules.pace;
    this.state[i] = dead.run;
    this.who[i] = ++this.born & 0xffff;
    this.x[i] = x;
    this.z[i] = z;
    this.y[i] = this.ground.at(x, z);
    this.yaw[i] = -Math.PI / 2;
    this.hp[i] = crowdRules.hp;
    this.pace[i] = (slow + (quick - slow) * this.random() ** 1.3) * haste;
    this.fall[i] = this.lift[i] = this.wayX[i] = this.wayZ[i] = 0;
    this.reelUntil[i] = this.blowAt[i] = 0;
    this.prey[i] = -1;
    this.up++;
    this.top = Math.max(this.top, i + 1);
    return i;
  }
  /** Takes one off the field. */
  drop(i: number) {
    if (!this.state[i]) return;
    this.state[i] = dead.none;
    this.up--;
    while (this.top && !this.state[this.top - 1]) this.top--;
  }
  reel(i: number, tick: number, ticks = crowdRules.reels) {
    this.reelUntil[i] = Math.max(this.reelUntil[i], Math.ceil(tick) + ticks);
  }

  // Sorts everybody by the metre he stands in, and tells the ground how full each is.
  private sort() {
    const { first, row, cellOf, ground, used } = this,
      { count } = ground;
    for (const c of used) count[c] = 0;
    used.length = 0;
    for (let i = 0; i < this.top; i++) {
      if (!this.state[i]) continue;
      const c = (cellOf[i] = ground.cell(this.x[i], this.z[i]));
      if (!count[c]++) used.push(c);
    }
    let at = 0;
    for (const c of used) {
      first[c] = at;
      at += count[c];
    }
    for (let i = this.top - 1; i >= 0; i--) if (this.state[i]) row[first[cellOf[i]]++] = i;
    for (const c of used) first[c] -= count[c];
  }

  /** One tick for all of them. `strike` is a blow that has landed on a man. */
  step(tick: number, prey: readonly Prey[], strike: (prey: number, by: number) => void) {
    const R = crowdRules,
      { ground, x, y, z, state, way } = this,
      { count, across } = ground,
      dt = 1 / 30;
    this.sort();
    for (let i = 0; i < this.top; i++) {
      if (!state[i]) continue;
      const crawling = state[i] === dead.crawl,
        reeling = tick < this.reelUntil[i],
        cell = this.cellOf[i];
      // Whom he is after: looked for a few times a second.
      if ((tick + i) % 6 === 0) this.prey[i] = this.nearest(i, prey);
      const man = prey.find((p) => p.id === this.prey[i]);
      let toX = 0,
        toZ = 0,
        gap = Infinity;
      if (man) {
        toX = man.x - x[i];
        toZ = man.z - z[i];
        gap = Math.hypot(toX, toZ);
      }
      const level = man ? Math.abs(man.y - y[i]) : 0;
      if (man && gap < R.reach && level < R.tall && !reeling) {
        // At him.
        this.yaw[i] = Math.atan2(toX, -toZ);
        if (!crawling) state[i] = dead.claw;
        if (!this.blowAt[i]) this.blowAt[i] = tick + R.strikes + Math.floor(this.random() * 6);
        else if (tick >= this.blowAt[i]) {
          this.blowAt[i] = tick + R.every;
          strike(man.id, i);
        }
      } else {
        if (this.blowAt[i] && tick > this.blowAt[i] + 6) this.blowAt[i] = 0;
        if (state[i] === dead.claw) state[i] = dead.run;
      }
      // Which way, looked at again every third tick.
      if (man && gap < R.sees && level < 1.9) {
        this.wayX[i] = toX / (gap || 1);
        this.wayZ[i] = toZ / (gap || 1);
      } else if ((tick + i) % 3 === 0 && ground.way(x[i], z[i], way)) {
        // No two take quite the same line.
        const drift = Math.sin(i * 2.4 + tick / 40) * 0.28;
        this.wayX[i] = way.x - way.z * drift;
        this.wayZ[i] = way.z + way.x * drift;
      }
      let speed = crawling ? R.crawl : this.pace[i] * this.haste;
      if (state[i] === dead.claw || gap < R.reach * 0.8) speed = 0;
      if (reeling) speed *= 0.15;
      if (ground.wireAt(cell)) speed *= R.wire;
      let vx = this.wayX[i] * speed,
        vz = this.wayZ[i] * speed;
      // Apart from those round him, and how many lie under him here.
      let under = 0;
      for (let dj = -across; dj <= across; dj += across)
        for (let c = cell + dj - 1; c <= cell + dj + 1; c++) {
          const n = c >= 0 && c < count.length ? count[c] : 0;
          for (let k = this.first[c], e = k + n; k < e; k++) {
            const j = this.row[k];
            if (j === i) continue;
            const dx = x[i] - x[j],
              dz = z[i] - z[j],
              d2 = dx * dx + dz * dz;
            if (d2 > R.room * R.room || Math.abs(y[i] - y[j]) > 1.3) continue;
            const d = Math.sqrt(d2) || 0.01,
              // Two in the very same place part by their rows.
              ux = d2 > 1e-5 ? dx / d : i > j ? 1 : -1,
              uz = d2 > 1e-5 ? dz / d : 0,
              f = (1 - d / R.room) * R.push;
            vx += ux * f * 0.5;
            vz += uz * f * 0.5;
            if (j < i && d < 0.62) under++;
          }
        }
      const fast = Math.hypot(vx, vz),
        cap = Math.max(speed, 1.6) * 1.25;
      if (fast > cap) {
        vx *= cap / fast;
        vz *= cap / fast;
      }
      // Up the heap, or down off it again.
      const layer =
        Math.min(R.layers, Math.floor(Math.max(0, under + (count[cell] > R.layer ? count[cell] - R.layer : 0) * 0.5) / 2)) * R.layerUp;
      this.lift[i] += Math.max(-0.07, Math.min(0.055, layer - this.lift[i]));
      let nx = x[i] + vx * dt,
        nz = z[i] + vz * dt;
      if (!ground.inside(nx, nz)) {
        nx = x[i];
        nz = z[i];
      }
      const here = ground.at(x[i], z[i]);
      let there = ground.at(nx, nz);
      let climbing = false;
      const rise = there - y[i];
      if (rise > R.step) {
        // Along it if he can, while he is under it.
        const sideX = ground.at(nx, z[i]) - y[i] <= R.step,
          sideZ = ground.at(x[i], nz) - y[i] <= R.step;
        if (rise <= R.climbs && !crawling && !reeling) {
          climbing = true;
          y[i] += R.climbing * dt;
        } else if (rise <= R.climbs && crawling) {
          climbing = true;
          y[i] += R.climbing * 0.35 * dt;
        }
        this.fall[i] = 0;
        if (sideX && Math.abs(vx) > 0.2 && !climbing) nz = z[i];
        else if (sideZ && Math.abs(vz) > 0.2 && !climbing) nx = x[i];
        else {
          nx = x[i];
          nz = z[i];
        }
        there = ground.at(nx, nz);
      }
      x[i] = nx;
      z[i] = nz;
      if (!climbing) {
        const stand = Math.max(there, here > y[i] + R.step ? y[i] : there) + this.lift[i];
        if (y[i] > stand + 0.12) {
          this.fall[i] += R.falls * dt;
          y[i] = Math.max(stand, y[i] - this.fall[i] * dt);
        } else {
          this.fall[i] = 0;
          y[i] += Math.max(-0.2, Math.min(0.16, stand - y[i]));
        }
      }
      if (!crawling && state[i] !== dead.claw) state[i] = climbing ? dead.climb : dead.run;
      if (state[i] !== dead.claw && (vx || vz)) {
        const want = Math.atan2(this.wayX[i], -this.wayZ[i]),
          turn = Math.atan2(Math.sin(want - this.yaw[i]), Math.cos(want - this.yaw[i]));
        this.yaw[i] += Math.max(-0.22, Math.min(0.22, turn));
      }
    }
  }

  // The nearest man on his feet; one who lies wounded only where nobody else is near.
  private nearest(i: number, prey: readonly Prey[]) {
    let best = -1,
      near = 16;
    for (const p of prey) {
      const d = Math.hypot(p.x - this.x[i], p.z - this.z[i]) + Math.abs(p.y - this.y[i]) * 1.2 + (p.down ? 14 : 0);
      if (d < near) {
        near = d;
        best = p.id;
      }
    }
    return best;
  }

  /** How many are within this of a place. */
  near(px: number, pz: number, reach: number) {
    let n = 0;
    for (let i = 0; i < this.top; i++) if (this.state[i] && (this.x[i] - px) ** 2 + (this.z[i] - pz) ** 2 < reach * reach) n++;
    return n;
  }
}
