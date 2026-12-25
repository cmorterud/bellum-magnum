// The battle's big effects: shell, mortar, grenade and tank-shell bursts,
// rounds and shells in flight, bullet strikes, ricochets, burning tank wrecks
// and the camera shake of a near blast. Everything is drawn from two fixed
// particle pools written into two dynamic meshes, one additive (fire, sparks,
// tracers) and one blended (earth, smoke, spray), so a whole barrage costs two
// draw calls and creates nothing per event. Presentation only: nothing here
// reads back into the simulation, and it never draws from the game's RNG.
import { BurstLights } from "./burst-light";
import * as pc from "playcanvas";
import { drawQuads, FxQuads } from "./engine/render/fx-quads";
import { drawFlashAtlas, drawSmokeAtlas, flashFrames, hash, smokeFrames } from "./muzzle-blast";
import type { ImpactMaterial } from "./impact-surface";
import type { V3 } from "./engine/vec";
import { RoundWakes, trailRoom, wakeCap, writeStreaks, type Streak } from "./round-wakes";
import { sceneGlowOf } from "./engine/render/scene-glow";
import { solidGlow } from "./engine/render/solid-glow";
import { shellDustRules } from "./shell-dust";
import { earthFallSeconds, earthRainRules } from "./earth-rain";

export type BlastKind = "grenade" | "mortar" | "tankShell" | "field" | "heavy";

// What one burst throws, in metres, seconds and counts at "high" quality.
// High explosive of the period (TNT, amatol, lyddite) gave a brief orange
// flash and then mostly dark smoke and earth, so the fireball is short and
// the column of earth and black smoke is the main event.
export interface BlastLook {
  flash: number; // width of the white-hot flash
  fireball: number; // width a fireball puff grows to
  fireballs: number;
  column: number; // how high the earth and smoke column climbs
  columnPuffs: number;
  columnWidth: number;
  ejecta: number; // streaking clods that trail dirt as they fly
  ejectaSpeed: number;
  clods: number;
  surge: number; // radius of the ground-hugging dust ring
  surgePuffs: number;
  linger: number; // seconds the smoke hangs and drifts
  lingerPuffs: number;
  sparks: number;
  // 0 = the ground's own colour, 1 = black smoke.
  soot: number;
  shake: number;
}

export const blastLooks: Record<BlastKind, BlastLook> = {
  grenade: {
    flash: 3.2,
    fireball: 1.6,
    fireballs: 4,
    column: 4.5,
    columnPuffs: 7,
    columnWidth: 0.9,
    ejecta: 6,
    ejectaSpeed: 9,
    clods: 8,
    surge: 3.2,
    surgePuffs: 8,
    linger: 9,
    lingerPuffs: 2,
    sparks: 8,
    soot: 0.65,
    shake: 0.35,
  },
  mortar: {
    flash: 5,
    fireball: 2.4,
    fireballs: 6,
    column: 9,
    columnPuffs: 12,
    columnWidth: 1.4,
    ejecta: 10,
    ejectaSpeed: 13,
    clods: 14,
    surge: 5,
    surgePuffs: 11,
    linger: 16,
    lingerPuffs: 4,
    sparks: 10,
    soot: 0.55,
    shake: 0.55,
  },
  tankShell: {
    flash: 4.2,
    fireball: 2,
    fireballs: 5,
    column: 7,
    columnPuffs: 10,
    columnWidth: 1.2,
    ejecta: 8,
    ejectaSpeed: 12,
    clods: 10,
    surge: 4.2,
    surgePuffs: 10,
    linger: 12,
    lingerPuffs: 3,
    sparks: 10,
    soot: 0.6,
    shake: 0.5,
  },
  field: {
    flash: 8,
    fireball: 3.6,
    fireballs: 8,
    column: 15,
    columnPuffs: 18,
    columnWidth: 2.2,
    ejecta: 16,
    ejectaSpeed: 19,
    clods: 22,
    surge: 8,
    surgePuffs: 14,
    linger: 26,
    lingerPuffs: 6,
    sparks: 14,
    soot: 0.5,
    shake: 0.8,
  },
  // The 15 cm and heavier: a towering black column, the "Jack Johnson".
  heavy: {
    flash: 12,
    fireball: 5.5,
    fireballs: 10,
    column: 24,
    columnPuffs: 24,
    columnWidth: 3.4,
    ejecta: 22,
    ejectaSpeed: 25,
    clods: 28,
    surge: 12,
    surgePuffs: 18,
    linger: 40,
    lingerPuffs: 8,
    sparks: 18,
    soot: 0.85,
    shake: 1,
  },
};

// Which look a burst event gets. Mortar bombs and tank shells arrive as
// grenade explosions with their own markers (src/mortar.ts, src/tanks.ts);
// ambient strays and boundary fire are the heavy guns.
export function blastKind(e: {
  type: "grenadeExplosion" | "artilleryImpact";
  grenade?: number;
  mortar?: boolean;
  ambient?: boolean;
  radius: number;
}): BlastKind {
  if (e.type === "artilleryImpact") return e.ambient || e.radius >= 10 ? "heavy" : "field";
  if (e.mortar) return "mortar";
  if ((e.grenade ?? 0) < 0) return "tankShell";
  return "grenade";
}

// The earth a burst throws up, by the map's ground: Picardy chalk goes up
// white, Flanders mud nearly black, Gallipoli's sandy clay tan.
export function earthTint(material: ImpactMaterial): [number, number, number] {
  switch (material) {
    case "chalk":
      return [0.8, 0.78, 0.72];
    case "mud":
      return [0.2, 0.17, 0.13];
    case "sand":
      return [0.62, 0.53, 0.38];
    case "stone":
    case "concrete":
      return [0.55, 0.53, 0.5];
    case "brick":
      return [0.5, 0.36, 0.3];
    case "metal":
      return [0.3, 0.29, 0.28];
    default:
      return [0.33, 0.27, 0.2];
  }
}

// Wakes are seen by the day's light; the smoke material dims them after dark.
const wakeLight = { x: 1, y: 0.985, z: 0.95 };
const lin = (c: number) => Math.max(0, c) ** 2.2;

export const battleFxLimits = {
  fire: 1100,
  smoke: 3000,
  burners: 6,
  shakes: 8,
  holes: 320,
  hazePuffs: 48,
  marks: 256,
  lowMarks: 64,
  ruts: 480,
  lowRuts: 160,
};
// Track marks: how long a rut lasts and how fast it fades at the end.
export const rutRules = { life: 150, fade: 30 };
// Player options the renderer reads (Controls: camera shake).
export const battleFxSettings = { shake: true };
// Battle haze: smoke from guns and shells pools over a busy stretch of front.
export const hazeRules = { cell: 16, decay: 70, threshold: 0.6, perShot: 0.015, rate: 0.5, holeLife: 90 };

type Particle = {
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
type Burner = { at: V3; age: number; fire: number; smoke: number; carry: number; heavy: boolean; seed: number };
type Shake = { at: V3; strength: number; age: number; fade: number; reach: number };
type Hole = {
  x: number;
  y: number;
  z: number;
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  age: number;
  r: number;
  g: number;
  b: number;
  roll: number;
};
// Where blasts leave marks (src/rendering.ts blastMarks): how far a burst
// reaches walls, how big its splash is, out to what distance from the eye
// marks are made, and ground that takes scorch because it takes no crater.
export const blastMarkRules = {
  reach: { grenade: 2.2, mortar: 2.8, tankShell: 3, field: 4, heavy: 6 } as Record<BlastKind, number>,
  size: { grenade: 1.2, mortar: 1.5, tankShell: 1.6, field: 2.2, heavy: 3 } as Record<BlastKind, number>,
  view: 160,
  hardGround: new Set<ImpactMaterial>(["stone", "concrete", "metal"]),
};
// Polish E1 PR 2: marks that last the match (scorch, splashed earth, flame
// char) on walls and hard ground; the oldest is reused past the cap.
export type MarkKind = "scorch" | "splash" | "char";
type Mark = Omit<Hole, "roll"> & { kind: MarkKind; frame: number; alpha: number };
// A pressed track-shoe print: a dark flat quad on the ground.
type Rut = {
  x: number;
  y: number;
  z: number;
  ax: number;
  az: number;
  bx: number;
  bz: number;
  ay: number;
  by: number;
  age: number;
  shade: number;
  wet: boolean;
};
type HazeCell = { x: number; z: number; y: number; level: number; carry: number };
const blank = (): Particle => ({
  x: 0,
  y: 0,
  z: 0,
  vx: 0,
  vy: 0,
  vz: 0,
  age: 0,
  life: 0,
  size: 0,
  grow: 0,
  frame: 0,
  roll: 0,
  spin: 0,
  r: 1,
  g: 1,
  b: 1,
  r2: 1,
  g2: 1,
  b2: 1,
  cool: 1,
  alpha: 1,
  fadeIn: 0.05,
  hold: 0,
  drag: 0,
  gravity: 0,
  wind: 0,
  stretch: 0,
  width: 0,
  floor: 0,
  resting: false,
  trail: 0,
  trailAt: 0,
  trailR: 0,
  trailG: 0,
  trailB: 0,
  solid: 0.85,
  kept: false,
});

// Particle physics and emitters, with no GPU: writes quads into the two
// FxQuads buffers it is handed. BattleFx wraps it in meshes.
export class BattleFxCore {
  readonly fire: Particle[] = [];
  readonly smoke: Particle[] = [];
  private nextFire = 0;
  private nextSmoke = 0;
  // While a mine is being thrown up: a barrage goes through the whole smoke
  // pool in three seconds, which would wipe its column out of the sky.
  private keeping = false;
  readonly burners: Burner[] = [];
  private shakes: Shake[] = [];
  streaks: Streak[] = [];
  /** What rounds and shells leave hanging in the air behind them. */
  readonly wakes = new RoundWakes();
  /** This frame's scope glints (src/render/effects.ts drawScopeGlints): lens, size in metres, strength. */
  glints: { x: number; y: number; z: number; size: number; k: number }[] = [];
  readonly holes: Hole[] = [];
  private nextHole = 0;
  readonly marks: Mark[] = [];
  private nextMark = 0;
  /** The light bursts throw on what is round them. */
  readonly lights: BurstLights;
  readonly haze = new Map<number, HazeCell>();
  readonly ruts: Rut[] = [];
  private nextRut = 0;
  private hazeSeed = 0;
  stats = {
    blasts: 0,
    strikes: 0,
    ricochets: 0,
    wrecks: 0,
    holes: 0,
    marks: 0,
    gunBlasts: 0,
    hazePuffs: 0,
    peakFire: 0,
    peakSmoke: 0,
    ruts: 0,
    exhaust: 0,
    trackDust: 0,
  };
  get markCap() {
    return this.sparse ? battleFxLimits.lowMarks : battleFxLimits.marks;
  }
  constructor(
    private ground: (x: number, z: number) => number,
    readonly options: { quality: string; night: boolean; earth: [number, number, number] },
  ) {
    this.lights = new BurstLights(options.night);
  }
  get sparse() {
    return this.options.quality === "low";
  }
  private get density() {
    return this.options.quality === "low" ? 0.5 : this.options.quality === "medium" ? 0.75 : 1;
  }
  private add(pool: "fire" | "smoke", p: Partial<Particle>) {
    const list = pool === "fire" ? this.fire : this.smoke,
      cap = pool === "fire" ? battleFxLimits.fire : battleFxLimits.smoke;
    let slot: Particle;
    if (list.length < cap) list.push((slot = blank()));
    else if (pool === "fire") {
      slot = list[this.nextFire];
      this.nextFire = (this.nextFire + 1) % cap;
    } else {
      for (let i = 0; i < cap && list[this.nextSmoke].kept && list[this.nextSmoke].age < list[this.nextSmoke].life; i++)
        this.nextSmoke = (this.nextSmoke + 1) % cap;
      slot = list[this.nextSmoke];
      this.nextSmoke = (this.nextSmoke + 1) % cap;
    }
    Object.assign(slot, blank(), p);
    slot.kept = this.keeping;
    if (p.r2 === undefined) {
      slot.r2 = slot.r;
      slot.g2 = slot.g;
      slot.b2 = slot.b;
    }
    return slot;
  }
  private count(n: number) {
    return Math.max(1, Math.round(n * this.density));
  }

  // A shell, bomb, grenade or tank shell bursting on the ground.
  blast(at: V3, kind: BlastKind, seed: number, scale = 1) {
    const L = blastLooks[kind],
      r = (salt: number) => hash(seed, salt),
      s = scale;
    const [er, eg, eb] = this.options.earth;
    const sooty = (k: number) => [er + (0.07 - er) * k, eg + (0.065 - eg) * k, eb + (0.06 - eb) * k] as const;
    this.stats.blasts++;
    const x = at.x,
      y = at.y,
      z = at.z;
    this.lights.add(at, L.flash * s);
    // The flash: one white-hot core, a wide glow, and a ragged blast shape.
    this.add("fire", {
      x,
      y: y + 0.6 * s,
      z,
      size: L.flash * 0.35 * s,
      grow: L.flash * 0.65 * s,
      life: 0.12,
      frame: flashFrames.glow,
      r: 1,
      g: 0.95,
      b: 0.82,
      r2: 1,
      g2: 0.55,
      b2: 0.18,
      fadeIn: 0.001,
    });
    for (let i = 0; i < 2; i++)
      this.add("fire", {
        x,
        y: y + 0.5 * s,
        z,
        size: L.flash * (0.4 + r(i + 1) * 0.3) * s,
        grow: L.flash * 0.25 * s,
        life: 0.07 + r(i + 3) * 0.04,
        frame: flashFrames.blast[Math.floor(r(i + 5) * flashFrames.blast.length)],
        roll: r(i + 7) * 6.28,
        r: 1,
        g: 0.85,
        b: 0.55,
        r2: 1,
        g2: 0.42,
        b2: 0.1,
        fadeIn: 0.001,
      });
    // A short fireball that cools to dull red as it climbs and dies.
    for (let i = 0, n = this.count(L.fireballs); i < n; i++) {
      const a = r(20 + i) * 6.28,
        out = (3 + r(40 + i) * 6) * Math.sqrt(s);
      this.add("fire", {
        x: x + Math.cos(a) * 0.3 * s,
        y: y + (0.3 + r(60 + i) * 0.8) * s,
        z: z + Math.sin(a) * 0.3 * s,
        vx: Math.cos(a) * out,
        vy: (3 + r(80 + i) * 7) * Math.sqrt(s),
        vz: Math.sin(a) * out,
        size: L.fireball * 0.45 * s,
        grow: L.fireball * 1.2 * s,
        life: 0.4 + r(100 + i) * 0.4,
        drag: 4,
        cool: 1.6,
        frame: r(120 + i) < 0.5 ? flashFrames.glow : flashFrames.blast[Math.floor(r(140 + i) * flashFrames.blast.length)],
        roll: r(160 + i) * 6.28,
        spin: (r(180 + i) - 0.5) * 3,
        r: 1,
        g: 0.72,
        b: 0.32,
        r2: 0.5,
        g2: 0.12,
        b2: 0.02,
        fadeIn: 0.02,
      });
    }
    // The column: earth and black smoke punched straight up, slowing as it
    // climbs, then hanging and spreading.
    for (let i = 0, n = this.count(L.columnPuffs); i < n; i++) {
      const a = r(200 + i) * 6.28,
        spread = (r(220 + i) - 0.2) * L.columnWidth * s * 1.6;
      // Puffs launched hardest climb highest and are the blackest; the low
      // ones carry the colour of the ground.
      // Spread evenly up the column, or it shows as a string of separate balls.
      const h = 0.1 + (0.9 * (i + r(240 + i))) / n,
        up = L.column * s * h * 2.4,
        [cr, cg, cb] = sooty(Math.min(1, L.soot * (0.5 + h * 0.8)));
      this.add("smoke", {
        x: x + Math.cos(a) * 0.3 * s,
        y: y + 0.2,
        z: z + Math.sin(a) * 0.3 * s,
        vx: Math.cos(a) * spread,
        vy: up,
        vz: Math.sin(a) * spread,
        size: L.columnWidth * (1.15 - h * 0.35) * s,
        grow: L.columnWidth * (2.2 + r(280 + i) * 1.4) * s,
        life: 4 + r(300 + i) * 4,
        drag: 2.2,
        gravity: 1.5,
        wind: 0.5,
        frame: smokeFrames.dense,
        // The billows are lit from above: tilted, never turned over.
        roll: (r(340 + i) - 0.5) * 1.5,
        spin: (r(360 + i) - 0.5) * 0.3,
        r: cr,
        g: cg,
        b: cb,
        alpha: 1,
        fadeIn: 0.035,
      });
    }
    // In daylight additive fire washes out, so the heart of the burst is also
    // drawn solid: orange billows that blacken into smoke within a second.
    for (let i = 0, n = this.count(Math.ceil(L.fireballs * 0.6)); i < n; i++) {
      const a = r(1500 + i) * 6.28,
        out = (2 + r(1520 + i) * 4) * Math.sqrt(s);
      this.add("smoke", {
        x,
        y: y + (0.4 + r(1540 + i) * 0.6) * s,
        z,
        vx: Math.cos(a) * out,
        vy: (2.5 + r(1560 + i) * 5) * Math.sqrt(s),
        vz: Math.sin(a) * out,
        size: L.fireball * 0.5 * s,
        grow: L.fireball * (1 + r(1580 + i) * 0.6) * s,
        life: 1.4 + r(1600 + i) * 0.9,
        drag: 3,
        frame: smokeFrames.dense,
        roll: (r(1620 + i) - 0.5) * 1.8,
        spin: (r(1640 + i) - 0.5) * 0.8,
        r: 1,
        g: 0.62,
        b: 0.2,
        r2: 0.09,
        g2: 0.08,
        b2: 0.07,
        cool: 1.6,
        alpha: 1,
        fadeIn: 0.01,
      });
    }
    // Ejecta: clods flung out on steep arcs, each trailing a streak of dirt.
    for (let i = 0, n = this.count(L.ejecta); i < n; i++) {
      const a = r(400 + i) * 6.28,
        lift = 0.75 + r(420 + i) * 0.6,
        speed = L.ejectaSpeed * (0.55 + r(440 + i) * 0.6) * Math.sqrt(s);
      const [cr, cg, cb] = sooty(L.soot * 0.4);
      this.add("smoke", {
        x,
        y: y + 0.3,
        z,
        vx: Math.cos(a) * Math.cos(lift) * speed,
        vy: Math.sin(lift) * speed,
        vz: Math.sin(a) * Math.cos(lift) * speed,
        size: 0.25 * s,
        grow: 0.1,
        life: 1.2 + r(460 + i) * 1.1,
        gravity: 9.8,
        drag: 0.25,
        floor: 2,
        frame: smokeFrames.streak,
        stretch: 0.09,
        width: (0.5 + r(480 + i) * 0.45) * s,
        r: cr,
        g: cg,
        b: cb,
        alpha: 1,
        fadeIn: 0.001,
        trail: this.sparse ? 1.1 : 0.55,
        trailR: er,
        trailG: eg,
        trailB: eb,
      });
    }
    // Clods that rain down and lie for a while.
    for (let i = 0, n = this.count(L.clods); i < n; i++) {
      const a = r(500 + i) * 6.28,
        speed = (3 + r(520 + i) * 9) * Math.sqrt(s);
      this.add("smoke", {
        x,
        y: y + 0.3,
        z,
        vx: Math.cos(a) * speed * 0.6,
        vy: 4 + r(540 + i) * 10 * Math.sqrt(s),
        vz: Math.sin(a) * speed * 0.6,
        size: (0.18 + r(560 + i) * 0.3) * Math.sqrt(s),
        life: 5 + r(580 + i) * 3,
        gravity: 9.8,
        drag: 0.15,
        floor: 1,
        frame: smokeFrames.clod,
        roll: r(600 + i) * 6.28,
        spin: (r(620 + i) - 0.5) * 14,
        r: er * 0.7,
        g: eg * 0.7,
        b: eb * 0.7,
        alpha: 1,
        fadeIn: 0.001,
      });
    }
    // The base surge: a ring of dust racing out along the ground.
    for (let i = 0, n = this.count(L.surgePuffs); i < n; i++) {
      const a = (i / n) * 6.28 + r(700 + i) * 0.5,
        speed = L.surge * (1.9 + r(720 + i) * 0.9);
      const [cr, cg, cb] = sooty(L.soot * 0.25);
      this.add("smoke", {
        x: x + Math.cos(a) * 0.5,
        y: y + 0.35 * s,
        z: z + Math.sin(a) * 0.5,
        vx: Math.cos(a) * speed,
        vy: 0.4 + r(740 + i) * 0.6,
        vz: Math.sin(a) * speed,
        size: L.surge * 0.12,
        grow: L.surge * (0.35 + r(760 + i) * 0.25),
        life: 2 + r(780 + i) * 2,
        drag: 2.4,
        wind: 0.8,
        frame: smokeFrames.puff[(i + 2) % smokeFrames.puff.length],
        roll: r(800 + i) * 6.28,
        spin: (r(820 + i) - 0.5) * 0.8,
        r: cr * 1.08,
        g: cg * 1.08,
        b: cb * 1.08,
        alpha: 0.85,
        fadeIn: 0.04,
      });
    }
    // Smoke that hangs over the crater and drifts off on the wind.
    for (let i = 0, n = this.count(L.lingerPuffs); i < n; i++) {
      const a = r(900 + i) * 6.28,
        d = r(920 + i) * L.columnWidth * s,
        [cr, cg, cb] = sooty(L.soot * 0.7);
      this.add("smoke", {
        x: x + Math.cos(a) * d,
        y: y + L.column * s * (0.15 + r(940 + i) * 0.35),
        z: z + Math.sin(a) * d,
        vx: 0,
        vy: 0.35 + r(960 + i) * 0.3,
        vz: 0,
        size: L.columnWidth * 1.2 * s,
        grow: L.columnWidth * (2.5 + r(980 + i) * 1.5) * s,
        life: L.linger * (0.7 + r(1000 + i) * 0.5),
        drag: 0.6,
        wind: 1,
        frame: i % 2 ? smokeFrames.dense : smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(1020 + i) * 6.28,
        spin: (r(1040 + i) - 0.5) * 0.08,
        r: cr,
        g: cg,
        b: cb,
        alpha: 0.55,
        fadeIn: 0.1,
      });
    }
    this.sparks(at, this.count(L.sparks), L.ejectaSpeed * 1.4, seed, 0.9);
    this.splinters(at, L, s, seed);
    this.shockRing(at, L.flash * 1.2 * s);
    this.shake(at, L.shake * Math.min(1.4, s));
    this.feedHaze(at, L.linger / 20);
  }

  // The low cloud of dirt a shell leaves for about three seconds, filling the
  // shape that hides men in the rules (src/shell-dust.ts). `share` is how much
  // of it the ground gives up: wet earth makes little.
  shellDust(at: V3, share: number, seed: number) {
    const r = (salt: number) => hash(seed, salt),
      { radius, height, lifetime, fade } = shellDustRules,
      [er, eg, eb] = this.options.earth;
    for (let i = 0, n = this.count(12 * share); i < n; i++) {
      const a = i * 2.4 + r(i) * 0.6,
        d = Math.sqrt((i + 0.4) / n) * radius * 0.6,
        light = 1 + r(20 + i) * 0.2;
      this.add("smoke", {
        x: at.x + Math.cos(a) * d * 0.5,
        y: at.y + height * (0.15 + r(40 + i) * 0.4),
        z: at.z + Math.sin(a) * d * 0.5,
        vx: Math.cos(a) * d * 1.6,
        vy: 0.3,
        vz: Math.sin(a) * d * 1.6,
        size: radius * 0.6,
        grow: radius * 0.3,
        life: (lifetime / 30) * (0.92 + r(60 + i) * 0.1),
        drag: 3,
        wind: 0.25,
        frame: i % 2 ? smokeFrames.dense : smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(80 + i) * 6.28,
        spin: (r(100 + i) - 0.5) * 0.3,
        r: er * light,
        g: eg * light,
        b: eb * light,
        alpha: share < 1 ? 0.75 : 1,
        fadeIn: 0.08,
        hold: 1 - fade / lifetime,
      });
    }
  }

  // Masonry coming down (src/render/landmark-fall.ts): pale dust that billows
  // out along the ground, climbs and hangs in the street.
  stoneDust(at: V3, size: number, seed: number) {
    const r = (salt: number) => hash(seed, salt);
    for (let i = 0, n = this.count(14); i < n; i++) {
      const a = i * 2.4 + r(i) * 0.6,
        out = 1 + r(20 + i) * 2.6,
        shade = 0.88 + r(40 + i) * 0.18;
      this.add("smoke", {
        x: at.x + Math.cos(a) * size * 0.35,
        y: at.y + size * (0.15 + r(60 + i) * 0.45),
        z: at.z + Math.sin(a) * size * 0.35,
        vx: Math.cos(a) * out * size,
        vy: 0.6 + r(80 + i) * 1.5,
        vz: Math.sin(a) * out * size,
        size: size * (0.55 + r(100 + i) * 0.3),
        grow: size * 0.35,
        life: 3.6 + r(120 + i) * 2.4,
        drag: 2.6,
        wind: 0.5,
        frame: i % 2 ? smokeFrames.dense : smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(140 + i) * 6.28,
        spin: (r(160 + i) - 0.5) * 0.3,
        r: 0.84 * shade,
        g: 0.8 * shade,
        b: 0.72 * shade,
        alpha: 0.85,
        fadeIn: 0.1,
        hold: 0.35,
      });
    }
  }

  // A mine going up (src/mine.ts): the ground swells and splits over the whole
  // crater, fire showing through it, then thousands of tons of earth climb in
  // a slow, spreading column and rain back for ten seconds.
  mine(at: V3, radius: number, seed: number) {
    const r = (salt: number) => hash(seed, salt),
      [er, eg, eb] = this.options.earth,
      dark = (k: number) => ({ r: er + (0.06 - er) * k, g: eg + (0.055 - eg) * k, b: eb + (0.05 - eb) * k });
    this.stats.blasts++;
    this.keeping = true;
    // Fire from below, wide and low, seen through the breaking ground.
    for (let i = 0, n = this.count(16); i < n; i++) {
      const a = r(i) * 6.28,
        d = Math.sqrt(r(20 + i)) * radius * 0.55;
      this.add("fire", {
        x: at.x + Math.cos(a) * d,
        y: at.y + 0.5 + r(40 + i) * 2,
        z: at.z + Math.sin(a) * d,
        vx: Math.cos(a) * 5,
        vy: 9 + r(60 + i) * 12,
        vz: Math.sin(a) * 5,
        age: -r(80 + i) * 0.25,
        size: radius * 0.35,
        grow: radius * 0.6,
        life: 0.55 + r(100 + i) * 0.6,
        drag: 2.5,
        cool: 1.4,
        frame: i % 3 ? flashFrames.blast[i % flashFrames.blast.length] : flashFrames.glow,
        roll: r(120 + i) * 6.28,
        spin: (r(140 + i) - 0.5) * 2,
        r: 1,
        g: 0.68,
        b: 0.3,
        r2: 0.5,
        g2: 0.12,
        b2: 0.02,
        fadeIn: 0.05,
      });
    }
    // One flash over the field.
    this.lights.add(at, radius * 1.6);
    this.add("fire", {
      ...{ x: at.x, y: at.y + 3, z: at.z, size: radius * 1.6, grow: radius * 2.4, life: 0.3, frame: flashFrames.glow },
      ...{ r: 1, g: 0.85, b: 0.6, r2: 1, g2: 0.4, b2: 0.1, fadeIn: 0.001 },
    });
    // The swell: the whole of the ground over the charge heaving up as one dome.
    for (let i = 0, n = this.count(30); i < n; i++) {
      const a = i * 2.4,
        d = Math.sqrt((i + 0.5) / n) * radius * 0.95;
      this.add("smoke", {
        x: at.x + Math.cos(a) * d,
        y: at.y - 0.5,
        z: at.z + Math.sin(a) * d,
        vx: Math.cos(a) * 1.5,
        vy: 15 * (1.15 - d / radius) + 3,
        vz: Math.sin(a) * 1.5,
        size: radius * 0.4,
        grow: radius * 0.45,
        life: 3.5 + r(200 + i) * 2,
        drag: 1.1,
        gravity: 5,
        frame: smokeFrames.dense,
        roll: r(220 + i) * 6.28,
        spin: (r(240 + i) - 0.5) * 0.3,
        ...dark(0.15 + r(260 + i) * 0.35),
        alpha: 1,
        fadeIn: 0.03,
      });
    }
    // The column: narrow and black at its heart, climbing sixty metres, its
    // head opening and curling over as it slows.
    for (let i = 0, n = this.count(84); i < n; i++) {
      const h = (i + r(300 + i)) / n,
        a = r(400 + i) * 6.28,
        lean = (0.25 + h * 0.9) * (0.3 + r(500 + i) * 0.7);
      this.add("smoke", {
        x: at.x + Math.cos(a) * radius * 0.4 * r(600 + i),
        y: at.y,
        z: at.z + Math.sin(a) * radius * 0.4 * r(600 + i),
        vx: Math.cos(a) * lean * 15,
        vy: 12 + h * 62,
        vz: Math.sin(a) * lean * 15,
        age: -(1 - h) * 0.7 - r(700 + i) * 0.15,
        size: radius * 0.45,
        grow: radius * (0.8 + h * 0.9),
        life: 9 + r(800 + i) * 6,
        drag: 0.95,
        gravity: 3.2,
        wind: 0.45,
        frame: smokeFrames.dense,
        roll: r(900 + i) * 6.28,
        spin: (r(1000 + i) - 0.5) * 0.35,
        ...dark(0.1 + r(1100 + i) * 0.6),
        alpha: 1,
        fadeIn: 0.03,
      });
    }
    // Soft dust filling the column between its lumps, so no sky shows through.
    for (let i = 0, n = this.count(44); i < n; i++) {
      const h = (i + 0.5) / n,
        a = r(5000 + i) * 6.28,
        out = 2 + h * 7 * r(5100 + i);
      this.add("smoke", {
        x: at.x + Math.cos(a) * radius * 0.3,
        y: at.y,
        z: at.z + Math.sin(a) * radius * 0.3,
        vx: Math.cos(a) * out,
        vy: 8 + h * 58,
        vz: Math.sin(a) * out,
        age: -(1 - h) * 0.7,
        size: radius * 0.6,
        grow: radius * (1 + h * 0.8),
        life: 10 + r(5200 + i) * 7,
        drag: 0.95,
        gravity: 2.2,
        wind: 0.45,
        frame: smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(5300 + i) * 6.28,
        spin: (r(5400 + i) - 0.5) * 0.2,
        ...dark(0.35 + r(5500 + i) * 0.3),
        alpha: 0.9,
        fadeIn: 0.03,
      });
    }
    // Great clods and timbers thrown out on arcs, each trailing earth.
    for (let i = 0, n = this.count(44); i < n; i++) {
      const a = (i / n) * 6.28 + r(1200 + i) * 0.4,
        lift = 0.75 + r(1300 + i) * 0.7,
        speed = 20 + r(1400 + i) * 19;
      this.add("smoke", {
        x: at.x + Math.cos(a) * radius * 0.4,
        y: at.y + 1,
        z: at.z + Math.sin(a) * radius * 0.4,
        vx: Math.cos(a) * Math.cos(lift) * speed,
        vy: Math.sin(lift) * speed,
        vz: Math.sin(a) * Math.cos(lift) * speed,
        age: -r(1500 + i) * 0.35,
        size: 0.8,
        grow: 0.4,
        life: 7,
        gravity: 9.8,
        drag: 0.12,
        floor: 2,
        frame: smokeFrames.streak,
        stretch: 0.1,
        width: 1 + r(1600 + i) * 1.4,
        ...dark(0.45),
        alpha: 1,
        fadeIn: 0.001,
        trail: this.sparse ? 3 : 1.7,
        trailR: er,
        trailG: eg,
        trailB: eb,
      });
    }
    // Lumps that go up with the column and come down for the next ten seconds.
    for (let i = 0, n = this.count(170); i < n; i++) {
      const a = r(2000 + i) * 6.28,
        out = 2 + r(2200 + i) * 15;
      this.add("smoke", {
        x: at.x + Math.cos(a) * radius * 0.5 * r(2400 + i),
        y: at.y + 1,
        z: at.z + Math.sin(a) * radius * 0.5 * r(2400 + i),
        vx: Math.cos(a) * out,
        vy: 14 + r(2600 + i) * 38,
        vz: Math.sin(a) * out,
        age: -r(2800 + i) * 0.5,
        size: 0.35 + r(3000 + i) ** 2 * 1.3,
        life: 14,
        gravity: 9.8,
        drag: 0.14,
        floor: 1,
        frame: smokeFrames.clod,
        roll: r(3200 + i) * 6.28,
        spin: (r(3400 + i) - 0.5) * 8,
        ...dark(0.5),
        alpha: 1,
        fadeIn: 0.001,
      });
    }
    // The wall of dust that rolls out over both front lines.
    for (let i = 0, n = this.count(48); i < n; i++) {
      const a = (i / n) * 6.28 + r(3600 + i) * 0.3,
        speed = 24 + r(3700 + i) * 22;
      this.add("smoke", {
        x: at.x + Math.cos(a) * radius * 0.8,
        y: at.y + 1,
        z: at.z + Math.sin(a) * radius * 0.8,
        vx: Math.cos(a) * speed,
        vy: 0.8 + r(3800 + i) * 1.6,
        vz: Math.sin(a) * speed,
        age: -0.25,
        size: 3,
        grow: 9 + r(3900 + i) * 6,
        life: 5 + r(4000 + i) * 4,
        drag: 1.15,
        wind: 0.8,
        frame: smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(4100 + i) * 6.28,
        spin: (r(4200 + i) - 0.5) * 0.5,
        ...dark(0.05),
        alpha: 0.7,
        fadeIn: 0.05,
      });
    }
    // And the pall that hangs over the crater for the next half minute.
    for (let i = 0, n = this.count(16); i < n; i++) {
      const a = r(4300 + i) * 6.28,
        d = r(4400 + i) * radius;
      this.add("smoke", {
        x: at.x + Math.cos(a) * d,
        y: at.y + 4 + r(4500 + i) * 26,
        z: at.z + Math.sin(a) * d,
        vy: 0.4,
        age: -1.6,
        size: radius * 0.8,
        grow: radius * 1.3,
        life: 22 + r(4600 + i) * 14,
        drag: 0.6,
        wind: 0.8,
        frame: i % 2 ? smokeFrames.dense : smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(4700 + i) * 6.28,
        spin: (r(4800 + i) - 0.5) * 0.06,
        ...dark(0.4),
        alpha: 0.34,
        fadeIn: 0.12,
      });
    }
    this.keeping = false;
    this.sparks(at, this.count(40), 38, seed, 1.4);
    this.shake(at, 22, 0.9, 420);
    this.feedHaze(at, 3);
  }

  // The shell's own case, torn into red-hot splinters that arc out of the
  // smoke well past the fire and cool as they go.
  private splinters(at: V3, L: BlastLook, s: number, seed: number) {
    const r = (salt: number) => hash(seed, salt);
    for (let i = 0, n = this.count(L.sparks * 0.8); i < n; i++) {
      const a = r(1700 + i) * 6.28,
        lift = 0.15 + r(1720 + i) * 1.1,
        v = L.ejectaSpeed * (1.1 + r(1740 + i) * 1.3) * Math.sqrt(s);
      this.add("fire", {
        x: at.x,
        y: at.y + 0.4 * s,
        z: at.z,
        vx: Math.cos(a) * Math.cos(lift) * v,
        vy: Math.sin(lift) * v,
        vz: Math.sin(a) * Math.cos(lift) * v,
        size: 0.2,
        life: 0.55 + r(1760 + i) * 0.75,
        gravity: 9.8,
        drag: 0.9,
        floor: 2,
        frame: flashFrames.glow,
        stretch: 0.055,
        width: (0.09 + r(1780 + i) * 0.09) * (0.7 + L.flash * 0.07),
        r: 1,
        g: 0.78,
        b: 0.4,
        r2: 0.95,
        g2: 0.2,
        b2: 0.03,
        cool: 0.7,
        solid: 1,
        fadeIn: 0.001,
      });
    }
  }
  // The pressure wave, a pale ring seen for an instant as it opens.
  private shockRing(at: V3, width: number) {
    this.add("fire", {
      x: at.x,
      y: at.y + width * 0.08,
      z: at.z,
      size: width * 0.3,
      grow: width * 1.2,
      life: 0.16,
      frame: flashFrames.ring,
      r: 0.3,
      g: 0.28,
      b: 0.25,
      r2: 0.15,
      g2: 0.14,
      b2: 0.12,
      solid: 0.1,
      fadeIn: 0.001,
    });
  }

  private sparks(at: V3, n: number, speed: number, seed: number, life = 0.6, up = 0.5, toward?: V3) {
    const r = (salt: number) => hash(seed, salt);
    for (let i = 0; i < n; i++) {
      const a = r(1100 + i) * 6.28,
        e = (r(1120 + i) - 0.2) * 1.4,
        v = speed * (0.4 + r(1140 + i) * 0.8);
      let vx = Math.cos(a) * Math.cos(e) * v,
        vy = Math.sin(e) * v + up * v * 0.4,
        vz = Math.sin(a) * Math.cos(e) * v;
      if (toward) {
        vx += toward.x * v * 0.6;
        vy += toward.y * v * 0.6;
        vz += toward.z * v * 0.6;
      }
      this.add("fire", {
        x: at.x,
        y: at.y,
        z: at.z,
        vx,
        vy,
        vz,
        size: 0.06,
        life: life * (0.4 + r(1160 + i) * 0.8),
        gravity: 9.8,
        drag: 0.8,
        frame: flashFrames.spark,
        stretch: 0.035,
        width: 0.06,
        solid: 1,
        r: 1,
        g: 0.8,
        b: 0.45,
        r2: 1,
        g2: 0.3,
        b2: 0.05,
        fadeIn: 0.001,
        floor: 2,
      });
    }
  }

  // A round striking something, sized so a burst walking across a field reads
  // at a hundred metres: dirt fountains, chalk clouds, water columns, spark
  // showers off metal, splinters off timber. Farther strikes draw larger.
  strike(at: V3, material: ImpactMaterial, toward: V3, seed: number, distance: number, opts: { tracer?: boolean; tank?: boolean } = {}) {
    const r = (salt: number) => hash(seed, salt),
      n = Math.hypot(toward.x, toward.y, toward.z) || 1;
    const back = { x: toward.x / n, y: toward.y / n, z: toward.z / n };
    // Sized for readability over realism: a strike is a splash you can follow.
    const reach = 2.2 + Math.max(0, distance - 20) / 35;
    this.stats.strikes++;
    const x = at.x + back.x * 0.05,
      y = at.y + back.y * 0.05,
      z = at.z + back.z * 0.05;
    const tint = this.materialTint(material);
    const ground = material === "earth" || material === "mud" || material === "chalk" || material === "sand";
    if (material === "water") {
      // A white column with a crown of spray, falling back.
      this.add("smoke", {
        x,
        y,
        z,
        vy: 8 + r(1) * 3,
        size: 0.4 * reach,
        grow: 0.25 * reach,
        life: 0.55,
        gravity: 14,
        drag: 0.4,
        frame: smokeFrames.splash,
        r: 0.88,
        g: 0.92,
        b: 0.95,
        alpha: 0.85,
        fadeIn: 0.01,
        floor: 2,
      });
      for (let i = 0; i < this.count(7); i++) {
        const a = r(10 + i) * 6.28,
          v = 1.2 + r(20 + i) * 2.2;
        this.add("smoke", {
          x,
          y: y + 0.05,
          z,
          vx: Math.cos(a) * v,
          vy: 3 + r(30 + i) * 4,
          vz: Math.sin(a) * v,
          size: 0.12 * reach,
          grow: 0.15 * reach,
          life: 0.7,
          gravity: 9.8,
          frame: smokeFrames.steam[i % 3],
          r: 0.9,
          g: 0.93,
          b: 0.96,
          alpha: 0.6,
          fadeIn: 0.01,
          floor: 2,
        });
      }
      this.add("smoke", {
        x,
        y: y + 0.02,
        z,
        size: 0.2 * reach,
        grow: 1.1 * reach,
        life: 0.9,
        frame: smokeFrames.puff[seed % 6],
        r: 0.85,
        g: 0.9,
        b: 0.93,
        alpha: 0.35,
        fadeIn: 0.02,
      });
      return;
    }
    if (ground) {
      // A fountain of earth thrown up and back toward the gun, then falling.
      const mud = material === "mud";
      this.add("smoke", {
        x,
        y,
        z,
        vx: back.x * 1.8,
        vy: ((mud ? 3.2 : 4.2) + r(1) * 2) * 1.5,
        vz: back.z * 1.8,
        size: 0.3 * reach,
        grow: 0.25 * reach,
        life: mud ? 0.45 : 0.6,
        gravity: 12,
        drag: 0.5,
        frame: smokeFrames.streak,
        stretch: 0.14,
        width: 0.22 * reach,
        r: tint[0] * 0.85,
        g: tint[1] * 0.85,
        b: tint[2] * 0.85,
        alpha: 0.9,
        fadeIn: 0.001,
        floor: 2,
      });
      for (let i = 0; i < this.count(mud ? 3 : 4); i++) {
        const v = 0.8 + r(10 + i) * 1.6,
          side = (r(20 + i) - 0.5) * 1.6;
        this.add("smoke", {
          x,
          y: y + 0.05,
          z,
          vx: back.x * v - back.z * side,
          vy: 1.2 + r(30 + i) * 1.8,
          vz: back.z * v + back.x * side,
          size: 0.18 * reach,
          grow: (material === "chalk" ? 1.1 : mud ? 0.45 : 0.8) * reach,
          life: (material === "chalk" ? 1.8 : 1.1) + r(40 + i) * 0.6,
          drag: 2.4,
          gravity: mud ? 2 : 0.3,
          wind: 0.6,
          frame: smokeFrames.puff[(seed + i) % 6],
          roll: r(50 + i) * 6.28,
          spin: r(60 + i) - 0.5,
          r: tint[0],
          g: tint[1],
          b: tint[2],
          alpha: mud ? 0.75 : 0.62,
          fadeIn: 0.03,
        });
      }
      for (let i = 0; i < this.count(4); i++) {
        const a = r(70 + i) * 6.28,
          v = 1 + r(80 + i) * 2.5;
        this.add("smoke", {
          x,
          y: y + 0.03,
          z,
          vx: Math.cos(a) * v + back.x,
          vy: 2 + r(90 + i) * 3,
          vz: Math.sin(a) * v + back.z,
          size: (0.05 + r(100 + i) * 0.05) * reach,
          life: 1.6,
          gravity: 9.8,
          floor: 1,
          frame: smokeFrames.clod,
          roll: r(110 + i) * 6.28,
          spin: 10,
          r: tint[0] * 0.65,
          g: tint[1] * 0.65,
          b: tint[2] * 0.65,
          alpha: 1,
          fadeIn: 0.001,
        });
      }
      return;
    }
    // Hard and built surfaces: a cone of dust off the face, and sparks or
    // splinters by material.
    const dust = material === "metal" ? 1 : material === "wood" || material === "leaf" ? 2 : 3;
    for (let i = 0; i < this.count(dust); i++) {
      const v = 1.5 + r(120 + i) * 2.2,
        side = (r(130 + i) - 0.5) * 1.2;
      this.add("smoke", {
        x,
        y,
        z,
        vx: back.x * v - back.z * side,
        vy: back.y * v + 0.5 + r(140 + i),
        vz: back.z * v + back.x * side,
        size: 0.14 * reach,
        grow: (material === "metal" ? 0.3 : 0.75) * reach,
        life: 0.9 + r(150 + i) * 0.7,
        drag: 2.8,
        wind: 0.5,
        frame: smokeFrames.puff[(seed + i) % 6],
        roll: r(160 + i) * 6.28,
        spin: r(170 + i) - 0.5,
        r: tint[0],
        g: tint[1],
        b: tint[2],
        alpha: 0.6,
        fadeIn: 0.03,
      });
    }
    if (material === "wood" || material === "leaf") {
      for (let i = 0; i < this.count(4); i++) {
        const a = r(180 + i) * 6.28,
          v = 2 + r(190 + i) * 3;
        this.add("smoke", {
          x,
          y,
          z,
          vx: back.x * v + Math.cos(a) * 1.2,
          vy: 1.5 + r(200 + i) * 2.5,
          vz: back.z * v + Math.sin(a) * 1.2,
          size: 0.05,
          life: 1.4,
          gravity: 9.8,
          floor: 1,
          frame: smokeFrames.streak,
          stretch: 0.03,
          width: 0.03,
          r: material === "leaf" ? 0.4 : 0.72,
          g: material === "leaf" ? 0.45 : 0.6,
          b: material === "leaf" ? 0.28 : 0.42,
          alpha: 1,
          fadeIn: 0.001,
        });
      }
    }
    const hard = material === "metal" || material === "stone" || material === "concrete" || material === "brick";
    if (material === "metal") {
      this.sparks({ x, y, z }, this.count(opts.tank ? 16 : 9), opts.tank ? 9 : 6, seed, 0.45, 0.3, back);
      this.add("fire", {
        x,
        y,
        z,
        size: opts.tank ? 0.9 : 0.45,
        grow: 0.3,
        life: 0.06,
        frame: flashFrames.glow,
        r: 1,
        g: 0.92,
        b: 0.75,
        r2: 1,
        g2: 0.6,
        b2: 0.25,
        fadeIn: 0.001,
      });
    } else if (hard && r(5) < 0.3) this.sparks({ x, y, z }, this.count(3), 5, seed, 0.3, 0.3, back);
    // Some rounds skip off hard faces and go on, sparking.
    if (hard && r(6) < (opts.tracer ? 0.6 : material === "metal" ? 0.45 : 0.2)) this.ricochet({ x, y, z }, back, seed, !!opts.tracer);
  }

  private ricochet(at: V3, back: V3, seed: number, tracer: boolean) {
    const r = (salt: number) => hash(seed, salt),
      a = r(300) * 6.28;
    // Off at a shallow angle, mostly up and away to one side of the gun.
    const dir = { x: -back.x * 0.3 + Math.cos(a) * 0.8, y: 0.25 + r(301) * 0.7, z: -back.z * 0.3 + Math.sin(a) * 0.8 };
    const n = Math.hypot(dir.x, dir.y, dir.z),
      v = tracer ? 70 + r(302) * 40 : 90 + r(303) * 60;
    this.stats.ricochets++;
    this.add("fire", {
      x: at.x,
      y: at.y,
      z: at.z,
      vx: (dir.x / n) * v,
      vy: (dir.y / n) * v,
      vz: (dir.z / n) * v,
      size: 0.1,
      life: tracer ? 0.55 : 0.12,
      gravity: 9.8,
      frame: flashFrames.glow,
      stretch: 0.03,
      width: tracer ? 0.12 : 0.05,
      r: 1,
      g: tracer ? 0.5 : 0.82,
      b: tracer ? 0.22 : 0.5,
      r2: 1,
      g2: 0.3,
      b2: 0.05,
      fadeIn: 0.001,
    });
  }

  // Strikes on plate: a round that went through flashes inside the hull.
  pierce(at: V3, hull: V3, seed: number) {
    this.add("fire", {
      ...at,
      size: 1.2,
      grow: 0.8,
      life: 0.09,
      frame: flashFrames.glow,
      r: 1,
      g: 0.9,
      b: 0.65,
      r2: 1,
      g2: 0.45,
      b2: 0.1,
      fadeIn: 0.001,
    });
    this.add("fire", {
      x: hull.x,
      y: hull.y + 1.2,
      z: hull.z,
      size: 1.8,
      grow: 1,
      life: 0.16,
      frame: flashFrames.glow,
      r: 1,
      g: 0.6,
      b: 0.22,
      r2: 0.6,
      g2: 0.15,
      b2: 0.02,
      fadeIn: 0.001,
    });
    this.sparks(at, this.count(14), 8, seed, 0.6);
    for (let i = 0; i < this.count(3); i++)
      this.add("smoke", {
        x: hull.x + (hash(seed, 50 + i) - 0.5) * 2,
        y: hull.y + 1.6,
        z: hull.z + (hash(seed, 60 + i) - 0.5) * 2,
        vy: 1.5 + hash(seed, 70 + i),
        size: 0.5,
        grow: 2.2,
        life: 3,
        drag: 0.8,
        wind: 1,
        frame: smokeFrames.puff[i],
        r: 0.2,
        g: 0.19,
        b: 0.18,
        alpha: 0.55,
        fadeIn: 0.05,
      });
  }

  // A tank knocked out: an internal blast, then it burns.
  wreck(at: V3, seed: number) {
    this.stats.wrecks++;
    this.blast({ x: at.x, y: at.y + 1.2, z: at.z }, "tankShell", seed, 1.1);
    for (let i = 0; i < this.count(6); i++) {
      const a = hash(seed, 1300 + i) * 6.28;
      this.add("fire", {
        x: at.x,
        y: at.y + 2,
        z: at.z,
        vx: Math.cos(a) * 2,
        vy: 6 + hash(seed, 1310 + i) * 5,
        vz: Math.sin(a) * 2,
        size: 1,
        grow: 2.6,
        life: 0.6,
        drag: 2.5,
        frame: flashFrames.blast[i % flashFrames.blast.length],
        roll: a,
        r: 1,
        g: 0.65,
        b: 0.28,
        r2: 0.6,
        g2: 0.15,
        b2: 0.02,
        fadeIn: 0.01,
      });
    }
    this.addBurner(at, seed, true);
  }
  // Burning timber (src/timber-fire.ts): small licking flames, a low glow
  // and embers (bright at night), and a thin column of grey smoke drifting
  // downwind; only smoke once it smoulders. `flame`, `smoke`, `embers` 0..1.
  private timberCarry = new Map<number, { fire: number; smoke: number; glow: number; ember: number; n: number }>();
  timber(
    sites: readonly { id: number; x: number; y: number; z: number; flame: number; smoke: number; embers: number }[],
    dt: number,
    drift: { x: number; z: number },
  ) {
    dt = Math.min(0.1, Math.max(0, dt));
    const live = new Set<number>();
    for (const f of sites) {
      live.add(f.id);
      let c = this.timberCarry.get(f.id);
      if (!c) this.timberCarry.set(f.id, (c = { fire: 0, smoke: 0, glow: 0, ember: 0, n: 0 }));
      const r = () => hash(f.id * 31.7, (c!.n += 1));
      const night = this.options.night;
      c.fire += 16 * f.flame * dt * this.density;
      c.smoke += (f.flame > 0 ? 2.2 : 1.2) * f.smoke * dt * this.density;
      c.glow += 6 * dt;
      c.ember += (night ? 7 : 2.5) * f.embers * dt * this.density;
      while (c.fire >= 1) {
        c.fire--;
        const a = r() * 6.28,
          d = r() * 0.6;
        this.add("fire", {
          x: f.x + Math.cos(a) * d,
          y: f.y + r() * 0.2,
          z: f.z + Math.sin(a) * d,
          vx: drift.x * 0.25,
          vy: 0.9 + r() * 1.1,
          vz: drift.z * 0.25,
          size: 0.28 + r() * 0.35 * f.flame,
          grow: 0.5,
          life: 0.35 + r() * 0.35,
          drag: 1.2,
          frame: flashFrames.blast[Math.floor(r() * flashFrames.blast.length)],
          roll: r() * 6.28,
          spin: (r() - 0.5) * 3,
          r: 1,
          g: 0.62,
          b: 0.26,
          r2: 0.65,
          g2: 0.17,
          b2: 0.03,
          fadeIn: 0.08,
        });
      }
      while (c.glow >= 1) {
        c.glow--;
        const strength = Math.max(f.flame, f.embers * 0.5);
        if (strength <= 0.02) continue;
        // A low glow on the ground under the fire, much stronger in the dark.
        this.add("fire", {
          x: f.x,
          y: f.y + 0.1,
          z: f.z,
          size: 1.6 + strength,
          grow: 0.2,
          life: 0.4,
          frame: flashFrames.glow,
          r: (night ? 0.75 : 0.35) * strength,
          g: (night ? 0.3 : 0.14) * strength,
          b: 0.03 * strength,
          fadeIn: 0.3,
        });
      }
      while (c.ember >= 1) {
        c.ember--;
        this.add("fire", {
          x: f.x + (r() - 0.5) * 0.8,
          y: f.y + 0.1,
          z: f.z + (r() - 0.5) * 0.8,
          vx: drift.x * 0.6 + (r() - 0.5),
          vy: 1.5 + r() * 2,
          vz: drift.z * 0.6 + (r() - 0.5),
          size: 0.05,
          grow: 0,
          life: 1 + r() * 1.2,
          drag: 0.6,
          wind: 0.6,
          frame: flashFrames.glow,
          r: 1,
          g: 0.55,
          b: 0.2,
          r2: 0.6,
          g2: 0.1,
          b2: 0,
          fadeIn: 0.02,
        });
      }
      while (c.smoke >= 1) {
        c.smoke--;
        const grey = 0.32 + r() * 0.12;
        this.add("smoke", {
          x: f.x + (r() - 0.5) * 0.5,
          y: f.y + 0.6,
          z: f.z + (r() - 0.5) * 0.5,
          vy: 1 + r() * 0.6,
          size: 0.5,
          grow: 3 + r() * 2,
          life: 8 + r() * 4,
          drag: 0.35,
          wind: 1,
          frame: smokeFrames.puff[Math.floor(r() * 6)],
          roll: r() * 6.28,
          spin: (r() - 0.5) * 0.2,
          r: grey,
          g: grey * 0.97,
          b: grey * 0.94,
          alpha: 0.32,
          fadeIn: 0.08,
        });
      }
    }
    for (const id of this.timberCarry.keys()) if (!live.has(id)) this.timberCarry.delete(id);
  }
  // A tank crippled but not knocked out: thin grey smoke from the engine.
  smoulder(at: V3, seed: number) {
    this.addBurner(at, seed, false);
  }
  private addBurner(at: V3, seed: number, heavy: boolean) {
    const near = this.burners.find((b) => Math.hypot(b.at.x - at.x, b.at.z - at.z) < 2);
    if (near) {
      near.heavy ||= heavy;
      near.age = Math.min(near.age, 1);
      return;
    }
    if (this.burners.length >= battleFxLimits.burners) this.burners.shift();
    this.burners.push({ at: { ...at }, age: 0, fire: 0, smoke: 0, carry: 0, heavy, seed });
  }

  // A tank gun blowing the dust off the ground in front of it.
  groundBlast(at: V3, dir: V3, strength: number, seed: number) {
    const floor = this.ground(at.x, at.z),
      clearance = at.y - floor;
    if (clearance > 3) return;
    const [er, eg, eb] = this.options.earth,
      k = strength * (1 - Math.max(0, clearance) / 3);
    for (let i = 0; i < this.count(10 * k); i++) {
      const a = hash(seed, 1400 + i) * 6.28,
        v = 3 + hash(seed, 1410 + i) * 5;
      this.add("smoke", {
        x: at.x + dir.x * 1.5,
        y: floor + 0.3,
        z: at.z + dir.z * 1.5,
        vx: Math.cos(a) * v + dir.x * 6,
        vy: 0.5 + hash(seed, 1420 + i),
        vz: Math.sin(a) * v + dir.z * 6,
        size: 0.6,
        grow: 2.6 + hash(seed, 1430 + i) * 1.5,
        life: 2 + hash(seed, 1440 + i) * 1.5,
        drag: 2.2,
        wind: 0.8,
        frame: smokeFrames.puff[i % 6],
        roll: a,
        spin: 0.3,
        r: er * 1.1,
        g: eg * 1.1,
        b: eb * 1.1,
        alpha: 0.55,
        fadeIn: 0.03,
      });
    }
    this.shake(at, 0.3 * strength);
  }

  // Engine exhaust from a tank's stack: grey-blue wisps at idle, thick dark
  // puffs under load, a black cough when the throttle opens. `load` 0..1,
  // `vel` the hull's velocity so the smoke trails behind it.
  exhaust(at: V3, vel: V3, load: number, seed: number, cough = false) {
    this.stats.exhaust++;
    const dark = cough ? 0.08 : 0.42 - load * 0.26,
      n = cough ? this.count(5) : 1;
    for (let i = 0; i < n; i++) {
      const j = (k: number) => hash(seed, k + i * 7) - 0.5;
      this.add("smoke", {
        x: at.x + j(1) * 0.15,
        y: at.y,
        z: at.z + j(2) * 0.15,
        vx: vel.x * 0.6 + j(3) * 0.6,
        vy: 1.4 + load * 1.8 + hash(seed, 4 + i) * 0.8 + (cough ? 1.5 : 0),
        vz: vel.z * 0.6 + j(5) * 0.6,
        size: cough ? 0.45 : 0.22 + load * 0.2,
        grow: cough ? 3.2 : 1.4 + load * 2.2,
        life: cough ? 4 : 2.2 + load * 2,
        drag: 1.4,
        wind: 1,
        frame: smokeFrames.puff[Math.floor(hash(seed, 9 + i) * 6)],
        roll: hash(seed, 11 + i) * 6.28,
        spin: j(13) * 0.6,
        r: dark,
        g: dark * 0.98,
        b: dark * 1.04,
        r2: dark + 0.18,
        g2: dark + 0.17,
        b2: dark + 0.16,
        alpha: cough ? 0.75 : 0.32 + load * 0.3,
        fadeIn: 0.04,
      });
    }
  }

  // White steam from a whistle: quick, thin and gone in a second or two.
  steam(at: V3, seed: number, big = 1) {
    const j = (k: number) => hash(seed, k) - 0.5;
    this.add("smoke", {
      x: at.x + j(1) * 0.08,
      y: at.y,
      z: at.z + j(2) * 0.08,
      vx: j(3) * 0.8,
      vy: 4 + hash(seed, 4) * 1.6,
      vz: j(5) * 0.8,
      size: 0.14 * big,
      grow: 1.9 * big ** 0.5,
      life: (1.3 + hash(seed, 6) * 0.7) * big ** 0.6,
      drag: 2.2,
      wind: 1,
      frame: smokeFrames.puff[Math.floor(hash(seed, 9) * 6)],
      roll: hash(seed, 11) * 6.28,
      spin: j(13),
      r: 0.86,
      g: 0.86,
      b: 0.84,
      alpha: 0.6,
      fadeIn: 0.03,
    });
  }

  // What a galloping horse kicks up: a low, wide sheet that hangs, drifts and thins.
  hoofDust(at: V3, dir: V3, strength: number, seed: number) {
    this.stats.trackDust++;
    const [er, eg, eb] = this.options.earth,
      j = (k: number) => hash(seed, k) - 0.5;
    this.add("smoke", {
      x: at.x + j(1) * 1.6,
      y: at.y + 0.9,
      z: at.z + j(2) * 1.6,
      vx: dir.x * 2 + j(3) * 1.6,
      vy: 0.8 + hash(seed, 4) * 0.7,
      vz: dir.z * 2 + j(5) * 1.6,
      size: 1.2 + hash(seed, 6) * 0.9,
      grow: 1.2 + strength * 1.7,
      hold: 0.25,
      life: 3 + strength * 2,
      drag: 1,
      wind: 0.7,
      floor: 1,
      frame: smokeFrames.puff[Math.floor(hash(seed, 7) * 6)],
      roll: hash(seed, 8) * 6.28,
      spin: j(9) * 0.3,
      // Dry dust is far paler than the ground it comes off.
      r: 0.45 + er * 0.55,
      g: 0.36 + eg * 0.55,
      b: 0.22 + eb * 0.55,
      alpha: 0.18 + strength * 0.22,
      fadeIn: 0.1,
    });
  }

  // Earth thrown off the tracks where they leave the ground: a rolling dust
  // cloud on dry ground, flung clods and spray on wet. `dir` points back
  // along the track, `strength` grows with speed.
  trackDust(at: V3, dir: V3, strength: number, seed: number, wet: boolean) {
    this.stats.trackDust++;
    const [er, eg, eb] = this.options.earth;
    const j = (k: number) => hash(seed, k) - 0.5;
    if (wet) {
      for (let i = 0; i < this.count(2); i++)
        this.add("smoke", {
          x: at.x,
          y: at.y + 0.5,
          z: at.z,
          vx: dir.x * 2.5 + j(1 + i) * 1.5,
          vy: 2.5 + hash(seed, 3 + i) * 2.5,
          vz: dir.z * 2.5 + j(5 + i) * 1.5,
          size: 0.09 + hash(seed, 7 + i) * 0.07,
          grow: 0,
          life: 1.6,
          gravity: 9.8,
          drag: 0.2,
          floor: 1,
          frame: smokeFrames.clod,
          roll: hash(seed, 9) * 6.28,
          spin: j(11) * 8,
          r: er * 0.55,
          g: eg * 0.5,
          b: eb * 0.45,
          alpha: 1,
          fadeIn: 0.01,
        });
      if (hash(seed, 21) < 0.5)
        this.add("smoke", {
          x: at.x,
          y: at.y + 0.2,
          z: at.z,
          vx: dir.x * 1.2,
          vy: 0.6,
          vz: dir.z * 1.2,
          size: 0.35,
          grow: 0.9,
          life: 0.9,
          drag: 2,
          frame: smokeFrames.splash,
          roll: hash(seed, 23) * 6.28,
          r: er * 0.7,
          g: eg * 0.68,
          b: eb * 0.62,
          alpha: 0.5,
          fadeIn: 0.03,
        });
      return;
    }
    this.add("smoke", {
      x: at.x + j(31) * 0.4,
      y: at.y + 0.25,
      z: at.z + j(33) * 0.4,
      vx: dir.x * 1.5 + j(35),
      vy: 0.5 + hash(seed, 37) * 0.7,
      vz: dir.z * 1.5 + j(39),
      size: 0.4,
      grow: 1.4 + strength * 1.6,
      life: 2.2 + strength * 1.8,
      drag: 1.1,
      wind: 1,
      frame: smokeFrames.puff[Math.floor(hash(seed, 41) * 6)],
      roll: hash(seed, 43) * 6.28,
      spin: j(45) * 0.3,
      r: er * 0.92,
      g: eg * 0.88,
      b: eb * 0.84,
      alpha: 0.1 + strength * 0.16,
      fadeIn: 0.08,
    });
    if (hash(seed, 47) < 0.4)
      this.add("smoke", {
        x: at.x,
        y: at.y + 0.4,
        z: at.z,
        vx: dir.x * 2 + j(49),
        vy: 2 + hash(seed, 51) * 2,
        vz: dir.z * 2 + j(53),
        size: 0.06,
        grow: 0,
        life: 1.2,
        gravity: 9.8,
        floor: 1,
        frame: smokeFrames.clod,
        roll: hash(seed, 55) * 6.28,
        spin: j(57) * 6,
        r: er * 0.7,
        g: eg * 0.66,
        b: eb * 0.6,
        alpha: 1,
        fadeIn: 0.01,
      });
  }

  // One track-shoe print pressed into the ground, `forward` along the track.
  rut(at: V3, forward: { x: number; z: number }, width: number, length: number, seed: number, wet: boolean, slope = { pitch: 0, roll: 0 }) {
    this.stats.ruts++;
    const l = Math.hypot(forward.x, forward.z) || 1,
      fx = forward.x / l,
      fz = forward.z / l;
    const rut: Rut = {
      x: at.x,
      y: at.y + 0.03,
      z: at.z,
      ax: (fx * length) / 2,
      az: (fz * length) / 2,
      ay: (Math.sin(slope.pitch) * length) / 2,
      bx: (-fz * width) / 2,
      bz: (fx * width) / 2,
      by: (-Math.sin(slope.roll) * width) / 2,
      age: 0,
      shade: 0.55 + hash(seed, 1) * 0.15,
      wet,
    };
    const cap = this.sparse ? battleFxLimits.lowRuts : battleFxLimits.ruts;
    if (this.ruts.length < cap) this.ruts.push(rut);
    else {
      this.ruts[this.nextRut % cap] = rut;
      this.nextRut = (this.nextRut + 1) % cap;
    }
  }

  // A gun's shell going by low: the air it drags lifts a line of dust behind it.
  skim(at: V3, dir: V3, strength: number, seed: number, wet: boolean) {
    const [r, g, b] = this.options.earth;
    for (let i = 0, n = this.count(2); i < n; i++) {
      const side = (hash(seed, 1 + i) - 0.5) * 3;
      this.add("smoke", {
        x: at.x + (hash(seed, 10 + i) - 0.5) * 0.8,
        y: at.y + 0.1,
        z: at.z + (hash(seed, 20 + i) - 0.5) * 0.8,
        vx: dir.x * 5 - dir.z * side,
        vy: 0.8 + hash(seed, 30 + i) * 1.6,
        vz: dir.z * 5 + dir.x * side,
        size: 0.35,
        grow: 1 + hash(seed, 40 + i) * 0.9,
        life: 0.9 + hash(seed, 50 + i) * 0.8,
        drag: 2.6,
        wind: 0.7,
        frame: smokeFrames.puff[Math.floor(hash(seed, 60 + i) * 6)],
        roll: hash(seed, 70 + i) * 6.28,
        spin: hash(seed, 80 + i) - 0.5,
        r: Math.min(1, r * 1.25),
        g: Math.min(1, g * 1.25),
        b: Math.min(1, b * 1.25),
        alpha: (wet ? 0.3 : 0.55) * (0.4 + 0.6 * strength),
        fadeIn: 0.05,
      });
    }
  }

  // Sparks spat by the burning fuse of a bomb in flight; its smoke is a trail
  // (round-wakes.ts).
  fuseSpark(at: V3, seed: number) {
    this.add("fire", {
      ...at,
      vx: (hash(seed, 1) - 0.5) * 2.4,
      vy: hash(seed, 2) * 2,
      vz: (hash(seed, 3) - 0.5) * 2.4,
      size: 0.1,
      life: 0.28,
      gravity: 5,
      frame: flashFrames.spark,
      r: 1,
      g: 0.75,
      b: 0.35,
      r2: 0.95,
      g2: 0.3,
      b2: 0.05,
      solid: 1,
      fadeIn: 0.001,
    });
  }

  // The propellant smoke a shell drags out of the muzzle for its first few
  // tens of metres: soft grey puffs left hanging along its line, which mark
  // the climb out of the battery and drift off on the wind.
  shellWake(at: V3, seed: number, strength = 1) {
    if (this.options.night) return;
    this.add("smoke", {
      ...at,
      vx: 0,
      vy: 0.4,
      vz: 0,
      size: 0.7 + hash(seed, 1) * 0.5,
      grow: 2.2 + hash(seed, 2),
      life: 2.2 + hash(seed, 3) * 1.2,
      drag: 1.2,
      wind: 0.9,
      frame: smokeFrames.wisp,
      roll: hash(seed, 4) * 6.28,
      spin: 0.15,
      r: 0.7,
      g: 0.69,
      b: 0.66,
      alpha: 0.32 * strength,
      fadeIn: 0.03,
    });
  }

  // An anti-aircraft shrapnel shell bursting in the open sky (src/flak.ts):
  // a pinprick flash, then a tight ball of black smoke that spreads, hangs and
  // drifts for a long while, and a spray of balls falling away.
  flak(at: V3, seed: number) {
    const r = (salt: number) => hash(seed, salt);
    this.add("fire", {
      x: at.x,
      y: at.y,
      z: at.z,
      size: 2.2,
      grow: 3,
      life: 0.1,
      frame: flashFrames.glow,
      r: 1,
      g: 0.92,
      b: 0.75,
      r2: 1,
      g2: 0.5,
      b2: 0.15,
      fadeIn: 0.001,
    });
    for (let i = 0, n = this.count(7); i < n; i++) {
      const a = r(i) * 6.28,
        e = (r(20 + i) - 0.5) * 2.2,
        v = 1.5 + r(40 + i) * 2.5;
      this.add("smoke", {
        x: at.x,
        y: at.y,
        z: at.z,
        vx: Math.cos(a) * Math.cos(e) * v,
        vy: Math.sin(e) * v,
        vz: Math.sin(a) * Math.cos(e) * v,
        size: 1.4,
        grow: 4.5 + r(60 + i) * 3,
        life: 14 + r(80 + i) * 8,
        drag: 1.6,
        wind: 1,
        frame: i % 2 ? smokeFrames.dense : smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(100 + i) * 6.28,
        spin: (r(120 + i) - 0.5) * 0.1,
        r: 0.07,
        g: 0.065,
        b: 0.06,
        alpha: 0.9,
        fadeIn: 0.01,
      });
    }
    this.sparks(at, this.count(10), 14, seed, 0.7, -0.6);
  }

  // Earth thrown up by a close burst coming down round the man at `eye`
  // (src/earth-rain.ts): after the column has gone up, streaks of grit and
  // tumbling clods drop all round him, thickest on the burst's side, each
  // kicking up a little dust where it lands, and a few slow curtains of fine
  // earth sift down after. Pieces wait out their delay unseen (negative age).
  earthRain(at: V3, eye: V3, strength: number, seed: number) {
    const R = earthRainRules,
      r = (salt: number) => hash(seed, salt);
    const [er, eg, eb] = this.options.earth;
    const toward = Math.atan2(at.z - eye.z, at.x - eye.x);
    // Thrown outward from the burst: a little drift away from it as it falls.
    const out = { x: -Math.cos(toward), z: -Math.sin(toward) };
    const drop = (i: number, drag: number) => {
      // Most of it lands on the burst's side of him, the rest all round.
      const a = r(i) < R.burstSide ? toward + (r(i + 1) - 0.5) * 2.2 : r(i + 2) * 6.28,
        d = R.near + (R.far - R.near) * Math.sqrt(r(i + 3));
      const x = eye.x + Math.cos(a) * d,
        z = eye.z + Math.sin(a) * d,
        ground = this.ground(x, z),
        height = R.lowest + (R.highest - R.lowest) * r(i + 4) * (0.5 + 0.5 * strength),
        vy = -(0.5 + r(i + 5) * 1.5),
        delay = R.delay + r(i + 6) * R.spread * (0.6 + 0.4 * strength);
      return { x, z, ground, y: ground + height, vy, delay, fall: earthFallSeconds(height, -vy, drag) };
    };
    const landPuff = (p: ReturnType<typeof drop>, i: number) =>
      this.add("smoke", {
        x: p.x - out.x * 0.3,
        y: p.ground + 0.15,
        z: p.z - out.z * 0.3,
        vy: 0.5,
        size: 0.45,
        grow: 1.4,
        life: 1.1 + r(i) * 0.6,
        age: -(p.delay + p.fall),
        drag: 2,
        wind: 0.5,
        frame: smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(i + 1) * 6.28,
        r: er * 1.1,
        g: eg * 1.1,
        b: eb * 1.1,
        alpha: 0.7,
        fadeIn: 0.04,
      });
    for (let i = 0, n = this.count(R.grit * strength); i < n; i++) {
      const p = drop(1000 + i * 8, 0.6),
        drift = 0.3 + r(2000 + i) * 1;
      this.add("smoke", {
        x: p.x + out.x * drift * p.fall * 0.5,
        y: p.y,
        z: p.z + out.z * drift * p.fall * 0.5,
        vx: -out.x * drift * 0.5,
        vy: p.vy,
        vz: -out.z * drift * 0.5,
        size: 0.05,
        life: 3,
        age: -p.delay,
        gravity: 9.8,
        drag: 0.6,
        floor: 2,
        frame: smokeFrames.streak,
        stretch: 0.1,
        width: 0.12 + r(2200 + i) * 0.18,
        r: er * 0.5,
        g: eg * 0.5,
        b: eb * 0.5,
        alpha: 0.95,
        fadeIn: 0.001,
      });
      if (i % 3 === 0) landPuff(p, 2400 + i);
    }
    for (let i = 0, n = this.count(R.clods * strength); i < n; i++) {
      const p = drop(3000 + i * 8, 0.6);
      this.add("smoke", {
        x: p.x,
        y: p.y,
        z: p.z,
        vy: p.vy,
        size: 0.18 + r(4200 + i) * 0.27,
        life: 6 + r(4300 + i) * 3,
        age: -p.delay,
        gravity: 9.8,
        drag: 0.6,
        floor: 1,
        frame: smokeFrames.clod,
        roll: r(4400 + i) * 6.28,
        spin: (r(4500 + i) - 0.5) * 12,
        r: er * 0.7,
        g: eg * 0.7,
        b: eb * 0.7,
        alpha: 1,
        fadeIn: 0.001,
      });
      landPuff(p, 4600 + i);
    }
    // Fine earth that comes down slowly after and hangs: a brown veil over him.
    for (let i = 0, n = this.count(R.dust * strength); i < n; i++) {
      const p = drop(5000 + i * 8, 0.8);
      this.add("smoke", {
        x: p.x,
        y: eye.y + 2 + r(5100 + i) * 4,
        z: p.z,
        vx: out.x * 0.4,
        vy: -(0.5 + r(5200 + i) * 0.6),
        vz: out.z * 0.4,
        size: 2 + r(5300 + i) * 1.5,
        grow: 2.5,
        life: 3.5 + r(5400 + i) * 2,
        age: -p.delay - 0.4,
        drag: 0.8,
        wind: 0.6,
        frame: smokeFrames.puff[i % smokeFrames.puff.length],
        roll: r(5500 + i) * 6.28,
        r: er,
        g: eg,
        b: eb,
        alpha: 0.22 + 0.2 * strength,
        fadeIn: 0.25,
      });
    }
  }

  // A burning airship far off (src/zeppelin-raid.ts): great sheets of flame
  // licking up off the hull and a pall of black smoke left hanging behind it
  // as it falls. Call every frame per burning point; `heat` 0..1. `scale` makes
  // the same fire one inside her.
  private skyCarry = new Map<number, { fire: number; smoke: number; n: number }>();
  skyFire(id: number, at: V3, heat: number, dt: number, scale = 1, by: V3 = { x: 0, y: 0, z: 0 }) {
    dt = Math.min(0.1, Math.max(0, dt));
    let c = this.skyCarry.get(id);
    if (!c) this.skyCarry.set(id, (c = { fire: 0, smoke: 0, n: 0 }));
    const r = () => hash(id * 17.3, (c!.n += 1));
    c.fire += 14 * heat * dt * this.density;
    c.smoke += 1.6 * Math.max(0.4, heat) * dt * this.density;
    while (c.fire >= 1) {
      c.fire--;
      this.add("fire", {
        x: at.x + (r() - 0.5) * 6 * scale,
        y: at.y + (r() - 0.5) * 3 * scale,
        z: at.z + (r() - 0.5) * 6 * scale,
        vx: by.x + (r() - 0.5) * 3 * scale,
        vy: by.y + (5 + r() * 6) * scale,
        vz: by.z + (r() - 0.5) * 3 * scale,
        size: (10 + r() * 12 * heat) * scale,
        grow: 8 * scale,
        life: 0.7 + r() * 0.6,
        drag: 0.8,
        frame: flashFrames.blast[Math.floor(r() * flashFrames.blast.length)],
        roll: r() * 6.28,
        spin: (r() - 0.5) * 1.5,
        r: 1,
        g: 0.66,
        b: 0.3,
        r2: 0.7,
        g2: 0.18,
        b2: 0.03,
        fadeIn: 0.05,
      });
      // Against a bright sky additive flame washes out: every other tongue is
      // also laid down opaque, so the fire reads at dusk from 200 m.
      if (c.n % 2)
        this.add("smoke", {
          x: at.x + (r() - 0.5) * 5 * scale,
          y: at.y + r() * 2 * scale,
          z: at.z + (r() - 0.5) * 5 * scale,
          vx: by.x + (r() - 0.5) * 2 * scale,
          vy: by.y + (4 + r() * 5) * scale,
          vz: by.z + (r() - 0.5) * 2 * scale,
          size: (9 + r() * 10 * heat) * scale,
          grow: 7 * scale,
          life: 0.8 + r() * 0.5,
          drag: 0.8,
          frame: smokeFrames.puff[Math.floor(r() * 6)],
          roll: r() * 6.28,
          spin: (r() - 0.5) * 1.2,
          r: 1,
          g: 0.62 + r() * 0.25,
          b: 0.18,
          r2: 0.55,
          g2: 0.12,
          b2: 0.02,
          alpha: 0.95,
          fadeIn: 0.04,
        });
    }
    while (c.smoke >= 1) {
      c.smoke--;
      const grey = 0.05 + r() * 0.06;
      this.add("smoke", {
        x: at.x + (r() - 0.5) * 5 * scale,
        y: at.y + 3 * scale,
        z: at.z + (r() - 0.5) * 5 * scale,
        vx: by.x + (r() - 0.5) * 2 * scale,
        vy: by.y + (3 + r() * 2) * scale,
        vz: by.z + (r() - 0.5) * 2 * scale,
        size: 15 * scale,
        grow: (12 + r() * 8) * scale,
        life: 24 + r() * 12,
        drag: 0.5,
        wind: 0.6,
        frame: r() < 0.5 ? smokeFrames.dense : smokeFrames.puff[Math.floor(r() * 6)],
        roll: r() * 6.28,
        spin: (r() - 0.5) * 0.1,
        r: grey,
        g: grey * 0.95,
        b: grey * 0.9,
        alpha: 0.85,
        fadeIn: 0.04,
      });
    }
  }
  // The moment the hydrogen goes up: a vast soft flash and a rolling fireball.
  skyBurst(at: V3, seed: number) {
    const r = (salt: number) => hash(seed, salt);
    this.add("fire", {
      ...at,
      size: 60,
      grow: 40,
      life: 0.5,
      frame: flashFrames.glow,
      r: 1,
      g: 0.85,
      b: 0.55,
      r2: 1,
      g2: 0.4,
      b2: 0.1,
      fadeIn: 0.01,
    });
    for (let i = 0, n = this.count(14); i < n; i++) {
      const a = r(i) * 6.28,
        v = 6 + r(30 + i) * 10;
      this.add("fire", {
        x: at.x + Math.cos(a) * 8,
        y: at.y + (r(60 + i) - 0.3) * 6,
        z: at.z + Math.sin(a) * 8,
        vx: Math.cos(a) * v,
        vy: 4 + r(90 + i) * 8,
        vz: Math.sin(a) * v,
        size: 14,
        grow: 18,
        life: 1.4 + r(120 + i) * 0.8,
        drag: 1.2,
        frame: flashFrames.blast[i % flashFrames.blast.length],
        roll: a,
        r: 1,
        g: 0.7,
        b: 0.32,
        r2: 0.6,
        g2: 0.15,
        b2: 0.02,
        fadeIn: 0.02,
      });
    }
  }

  // A field gun firing behind the lines (`scale` up for a warship's big gun):
  // a fireball blown out of the muzzle,
  // a ring of dust ripped off the ground round the gun, and a cloud of smoke
  // that hangs over the battery and drifts off.
  gunBlast(at: V3, dir: V3, seed: number, scale = 1) {
    const r = (salt: number) => hash(seed, salt),
      [er, eg, eb] = this.options.earth,
      floor = this.ground(at.x, at.z);
    this.stats.gunBlasts++;
    // The flash itself: a short, wide burst of light at the muzzle that reads
    // from across the field, then the fireball blown out along the bore.
    this.add("fire", {
      x: at.x + dir.x * 2,
      y: at.y + dir.y * 2,
      z: at.z + dir.z * 2,
      vx: dir.x * 6,
      vy: dir.y * 6,
      vz: dir.z * 6,
      size: 9 * scale,
      grow: 10 * scale,
      life: 0.12,
      drag: 4,
      frame: flashFrames.glow,
      roll: r(9) * 6.28,
      r: 1,
      g: 0.9,
      b: 0.62,
      r2: 1,
      g2: 0.5,
      b2: 0.15,
      fadeIn: 0.001,
    });
    for (let i = 0; i < this.count(7); i++) {
      const v = (18 + r(i) * 22) * scale,
        side = (r(10 + i) - 0.5) * 8;
      this.add("fire", {
        x: at.x + dir.x,
        y: at.y + dir.y,
        z: at.z + dir.z,
        vx: dir.x * v - dir.z * side,
        vy: dir.y * v + r(20 + i) * 4,
        vz: dir.z * v + dir.x * side,
        size: 3.5 * scale,
        grow: (7 + r(30 + i) * 4) * scale,
        life: 0.2 + r(40 + i) * 0.2,
        drag: 6,
        frame: i % 2 ? flashFrames.glow : flashFrames.blast[i % flashFrames.blast.length],
        roll: r(50 + i) * 6.28,
        r: 1,
        g: 0.8,
        b: 0.45,
        r2: 1,
        g2: 0.35,
        b2: 0.08,
        fadeIn: 0.001,
      });
    }
    for (let i = 0, n = this.count(16); i < n; i++) {
      const a = (i / n) * 6.28 + r(60 + i) * 0.4,
        v = 12 + r(70 + i) * 9,
        bias = 0.6 + 0.4 * Math.max(0, Math.cos(a) * dir.x + Math.sin(a) * dir.z);
      this.add("smoke", {
        x: at.x + Math.cos(a) * 1.5,
        y: floor + 0.6,
        z: at.z + Math.sin(a) * 1.5,
        vx: Math.cos(a) * v * bias,
        vy: 0.6 + r(80 + i),
        vz: Math.sin(a) * v * bias,
        size: 2.2,
        grow: 7 + r(90 + i) * 4,
        life: 4.5 + r(100 + i) * 3,
        drag: 2,
        wind: 0.8,
        frame: smokeFrames.puff[i % 6],
        roll: a,
        spin: 0.2,
        r: er * 1.15,
        g: eg * 1.15,
        b: eb * 1.15,
        alpha: 0.85,
        fadeIn: 0.03,
      });
    }
    for (let i = 0; i < this.count(10); i++) {
      const v = 6 + r(110 + i) * 12;
      this.add("smoke", {
        x: at.x + dir.x * 2,
        y: at.y + dir.y * 2,
        z: at.z + dir.z * 2,
        vx: dir.x * v,
        vy: dir.y * v + 2 + r(150 + i) * 1.5,
        vz: dir.z * v,
        size: 4 * scale,
        grow: (13 + r(120 + i) * 8) * scale,
        life: 16 + r(130 + i) * 10,
        drag: 1.4,
        wind: 1,
        frame: i % 2 ? smokeFrames.dense : smokeFrames.puff[i],
        roll: r(140 + i) * 6.28,
        spin: 0.05,
        r: 0.5,
        g: 0.49,
        b: 0.46,
        alpha: 0.7,
        fadeIn: 0.02,
      });
    }
    this.shake(at, 0.5);
    this.feedHaze(at, 0.4);
  }

  // A machine gun or a prone rifle near the ground: the blast scours the
  // dirt and grass just ahead of the muzzle.
  muzzleDust(at: V3, dir: V3, seed: number, strength = 1) {
    const ahead = 0.7,
      x = at.x + dir.x * ahead,
      z = at.z + dir.z * ahead,
      floor = this.ground(x, z),
      clearance = at.y - floor;
    if (clearance > 1.3 || clearance < -0.3) return;
    const k = strength * (1 - Math.max(0, clearance) / 1.3),
      [er, eg, eb] = this.options.earth,
      r = (salt: number) => hash(seed, salt);
    for (let i = 0; i < this.count(3 * k); i++) {
      const side = (r(i) - 0.5) * 3;
      this.add("smoke", {
        x,
        y: floor + 0.1,
        z,
        vx: dir.x * 2.5 - dir.z * side,
        vy: 0.6 + r(10 + i),
        vz: dir.z * 2.5 + dir.x * side,
        size: 0.3,
        grow: 1.3 + r(20 + i),
        life: 1 + r(30 + i) * 0.8,
        drag: 2.6,
        wind: 0.7,
        frame: smokeFrames.puff[(seed + i) % 6],
        roll: r(40 + i) * 6.28,
        spin: 0.5,
        r: er * 1.2,
        g: eg * 1.2,
        b: eb * 1.2,
        alpha: 0.5 * k,
        fadeIn: 0.04,
      });
    }
    this.feedHaze(at, hazeRules.perShot);
  }

  // A chip and a dark hole left in a wall face (normal = out of the face).
  hole(at: V3, normal: V3, material: ImpactMaterial, seed: number) {
    const n = Math.hypot(normal.x, normal.y, normal.z) || 1,
      nx = normal.x / n,
      ny = normal.y / n,
      nz = normal.z / n;
    // Two axes in the face: one level, one up the wall (or along it on a top).
    let ax = -nz,
      ay = 0,
      az = nx;
    if (Math.hypot(ax, az) < 0.1) {
      ax = 1;
      ay = 0;
      az = 0;
    }
    const al = Math.hypot(ax, ay, az);
    ax /= al;
    az /= al;
    const bx = ny * az - nz * ay,
      by = nz * ax - nx * az,
      bz = nx * ay - ny * ax;
    const roll = hash(seed, 1) * 6.28,
      c = Math.cos(roll),
      s2 = Math.sin(roll);
    const tint = this.materialTint(material),
      size = 0.035 + hash(seed, 2) * 0.025;
    const hole: Hole = {
      x: at.x + nx * 0.012,
      y: at.y + ny * 0.012,
      z: at.z + nz * 0.012,
      ax: (ax * c + bx * s2) * size,
      ay: (ay * c + by * s2) * size,
      az: (az * c + bz * s2) * size,
      bx: (bx * c - ax * s2) * size,
      by: (by * c - ay * s2) * size,
      bz: (bz * c - az * s2) * size,
      age: 0,
      r: tint[0],
      g: tint[1],
      b: tint[2],
      roll,
    };
    this.stats.holes++;
    if (this.holes.length < battleFxLimits.holes) this.holes.push(hole);
    else {
      this.holes[this.nextHole] = hole;
      this.nextHole = (this.nextHole + 1) % battleFxLimits.holes;
    }
  }
  // A wall that came down takes its holes and marks with it.
  clearHoles(at: V3, radius: number) {
    for (let i = this.holes.length - 1; i >= 0; i--)
      if (Math.hypot(this.holes[i].x - at.x, this.holes[i].z - at.z) < radius) this.holes[i].age = hazeRules.holeLife;
    for (const m of this.marks) if (Math.hypot(m.x - at.x, m.z - at.z) < radius) m.alpha = 0;
  }
  // A lasting mark `size` metres across on a face (normal = out of it).
  // `tint` is linear-ish 0-1 colour before the shade each kind applies.
  mark(at: V3, normal: V3, kind: MarkKind, size: number, seed: number, tint: [number, number, number] = [0, 0, 0]) {
    const n = Math.hypot(normal.x, normal.y, normal.z) || 1,
      nx = normal.x / n,
      ny = normal.y / n,
      nz = normal.z / n;
    let ax = -nz,
      ay = 0,
      az = nx;
    if (Math.hypot(ax, az) < 0.1) {
      ax = 1;
      ay = 0;
      az = 0;
    }
    const al = Math.hypot(ax, ay, az);
    ax /= al;
    az /= al;
    const bx = ny * az - nz * ay,
      by = nz * ax - nx * az,
      bz = nx * ay - ny * ax;
    const roll = hash(seed, 3) * 6.28,
      c = Math.cos(roll),
      s2 = Math.sin(roll),
      half = size / 2;
    // Splash is thrown up the wall: taller than wide, from below the centre.
    const stretch = kind === "splash" && Math.abs(ny) < 0.5 ? 1.35 : 1;
    const lift = kind === "splash" && Math.abs(ny) < 0.5 ? half * 0.2 : 0;
    const shade = kind === "splash" ? 0.72 : kind === "char" ? 0.12 : 0.05;
    const mark: Mark = {
      kind,
      x: at.x + nx * 0.015 + bx * lift,
      y: at.y + ny * 0.015 + by * lift,
      z: at.z + nz * 0.015 + bz * lift,
      ax: (ax * c + bx * s2) * half,
      ay: (ay * c + by * s2) * half,
      az: (az * c + bz * s2) * half,
      bx: (bx * c - ax * s2) * half * stretch,
      by: (by * c - ay * s2) * half * stretch,
      bz: (bz * c - az * s2) * half * stretch,
      age: 0,
      r: Math.max(shade * 0.5, tint[0] * shade),
      g: Math.max(shade * 0.45, tint[1] * shade),
      b: Math.max(shade * 0.4, tint[2] * shade),
      frame: Math.floor(hash(seed, 4) * 6),
      alpha: kind === "splash" ? 0.85 : kind === "char" ? 0.8 : 0.75,
    };
    this.stats.marks++;
    const cap = this.markCap;
    if (this.marks.length < cap) this.marks.push(mark);
    else {
      this.marks[this.nextMark % cap] = mark;
      this.nextMark = (this.nextMark + 1) % cap;
    }
  }

  // Firing and shelling add to the haze over a stretch of ground.
  feedHaze(at: V3, amount: number) {
    if (this.sparse) return;
    const ix = Math.floor(at.x / hazeRules.cell),
      iz = Math.floor(at.z / hazeRules.cell),
      key = (ix + 512) * 1024 + iz + 512;
    let cell = this.haze.get(key);
    if (!cell) {
      if (this.haze.size >= 256) return;
      this.haze.set(
        key,
        (cell = {
          x: (ix + 0.5) * hazeRules.cell,
          z: (iz + 0.5) * hazeRules.cell,
          y: this.ground((ix + 0.5) * hazeRules.cell, (iz + 0.5) * hazeRules.cell),
          level: 0,
          carry: 0,
        }),
      );
    }
    cell.level = Math.min(4, cell.level + amount);
  }
  private hazeLive() {
    let n = 0;
    for (const p of this.smoke) if (p.wind === 0.95 && p.age < p.life) n++;
    return n;
  }
  private advanceHaze(dt: number) {
    if (!this.haze.size) return;
    const decay = Math.exp(-dt / hazeRules.decay);
    let live = -1;
    for (const [key, cell] of this.haze) {
      cell.level *= decay;
      if (cell.level < 0.05) {
        this.haze.delete(key);
        continue;
      }
      if (cell.level < hazeRules.threshold) continue;
      cell.carry += hazeRules.rate * Math.min(2, cell.level) * dt * this.density;
      if (cell.carry < 1) continue;
      cell.carry--;
      if (live < 0) live = this.hazeLive();
      if (live >= battleFxLimits.hazePuffs) continue;
      live++;
      const r = () => hash(key, ++this.hazeSeed);
      const x = cell.x + (r() - 0.5) * hazeRules.cell,
        z = cell.z + (r() - 0.5) * hazeRules.cell,
        grey = 0.58 + r() * 0.1;
      this.stats.hazePuffs++;
      // wind 0.95 marks a haze bank for the live count.
      this.add("smoke", {
        x,
        y: this.ground(x, z) + 1.2 + r() * 1.5,
        z,
        vy: 0.05,
        size: 10,
        grow: 14 + r() * 8,
        life: 26 + r() * 12,
        drag: 0.5,
        wind: 0.95,
        frame: smokeFrames.puff[Math.floor(r() * 6)],
        roll: r() * 6.28,
        spin: (r() - 0.5) * 0.03,
        r: grey,
        g: grey * 0.97,
        b: grey * 0.92,
        alpha: 0.26 + Math.min(0.16, cell.level * 0.05),
        fadeIn: 0.25,
      });
    }
  }

  // `fade`: how fast it dies away (a mine's goes on for seconds); `reach`: how far off it is felt.
  shake(at: V3, strength: number, fade = 5, reach = 90) {
    if (strength <= 0) return;
    if (this.shakes.length >= battleFxLimits.shakes) this.shakes.shift();
    this.shakes.push({ at: { ...at }, strength, age: 0, fade, reach });
  }
  // How hard near blasts are shaking a point now, 0 to about 1.
  tremor(eye: V3) {
    let total = 0;
    for (const s of this.shakes) {
      const d = length3(s.at.x - eye.x, s.at.y - eye.y, s.at.z - eye.z);
      // Sound and ground shock arrive a little after the flash from far off.
      const arrive = d / 340,
        t = s.age - arrive;
      if (t < 0 || d > s.reach) continue;
      total += (s.strength / (1 + (d / 14) ** 2)) * Math.exp(-t * s.fade);
    }
    return Math.min(1.2, total);
  }

  advance(dt: number, drift: { x: number; z: number }) {
    dt = Math.min(0.1, Math.max(0, dt));
    for (const s of this.shakes) s.age += dt;
    for (const h of this.holes) h.age += dt;
    for (const m of this.marks) m.age += dt;
    for (const r of this.ruts) r.age += dt;
    this.advanceHaze(dt);
    this.wakes.advance(dt, this.streaks, drift);
    this.shakes = this.shakes.filter((s) => s.age < 10 / s.fade);
    for (const list of [this.fire, this.smoke])
      for (const p of list) {
        if (p.age >= p.life) continue;
        p.age += dt;
        // Still waiting out its delay (earthRain): unseen and held where it starts.
        if (p.resting || p.age < 0) continue;
        const slow = Math.exp(-p.drag * dt);
        p.vx = p.vx * slow + drift.x * p.wind * (1 - slow);
        p.vz = p.vz * slow + drift.z * p.wind * (1 - slow);
        p.vy = p.vy * slow - p.gravity * dt;
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.z += p.vz * dt;
        p.roll += p.spin * dt;
        // A trail drops a puff each time its streak has flown `trail` widths,
        // so fast and slow clods both leave an unbroken streak (puffs dropped
        // on a clock left gaps at speed, a string of beads).
        if (p.trail) {
          p.trailAt += length3(p.vx, p.vy, p.vz) * dt;
          if (p.trailAt >= p.trail * p.width) {
            p.trailAt = 0;
            this.add("smoke", {
              x: p.x,
              y: p.y,
              z: p.z,
              vx: p.vx * 0.1,
              vy: p.vy * 0.1,
              vz: p.vz * 0.1,
              size: p.width * 1.25,
              grow: p.width * 2.6,
              life: 1.1 + (p.age % 0.6),
              drag: 2,
              wind: 0.6,
              frame: smokeFrames.puff[Math.floor(p.age * 37) % 6],
              roll: p.age * 9,
              spin: 0.4,
              r: p.trailR,
              g: p.trailG,
              b: p.trailB,
              alpha: 0.6,
              fadeIn: 0.05,
            });
          }
        }
        if (p.floor && p.vy < 0) {
          const floor = this.ground(p.x, p.z);
          if (p.y <= floor + p.size * 0.3) {
            if (p.floor === 2) {
              p.life = p.age;
              continue;
            }
            p.y = floor + p.size * 0.3;
            p.resting = true;
            p.spin = 0;
            // Lie a few seconds, then go.
            p.life = Math.min(p.life, p.age + 3.5);
          }
        }
      }
    for (const b of this.burners) {
      b.age += dt;
      // Flames for a minute and a half, dying down; smoke for the match,
      // thinning after two minutes.
      const flames = b.heavy ? 22 * Math.max(0, 1 - b.age / 90) : 0,
        smoke = b.heavy ? (b.age < 120 ? 6 : 2.5) : b.age < 60 ? 2.5 : 0;
      b.fire += flames * dt * this.density;
      b.smoke += smoke * dt * this.density;
      const r = () => hash(b.seed, (b.carry += 1));
      while (b.fire >= 1) {
        b.fire--;
        this.add("fire", {
          x: b.at.x + (r() - 0.5) * 1.6,
          y: b.at.y + 1.6 + r() * 0.6,
          z: b.at.z + (r() - 0.5) * 1.6,
          vx: drift.x * 0.3,
          vy: 1.2 + r() * 1.5,
          vz: drift.z * 0.3,
          size: 0.5 + r() * 0.5,
          grow: 0.9,
          life: 0.45 + r() * 0.4,
          drag: 1,
          frame: flashFrames.blast[Math.floor(r() * flashFrames.blast.length)],
          roll: r() * 6.28,
          spin: (r() - 0.5) * 2,
          r: 1,
          g: 0.6,
          b: 0.25,
          r2: 0.6,
          g2: 0.15,
          b2: 0.02,
          fadeIn: 0.05,
        });
      }
      while (b.smoke >= 1) {
        b.smoke--;
        const grey = b.heavy ? 0.07 + r() * 0.05 : 0.45 + r() * 0.15;
        this.add("smoke", {
          x: b.at.x + (r() - 0.5),
          y: b.at.y + 2,
          z: b.at.z + (r() - 0.5),
          vy: 2 + r() * 1.5,
          size: 0.8,
          grow: b.heavy ? 5 + r() * 3 : 2.5,
          life: b.heavy ? 11 + r() * 5 : 6,
          drag: 0.3,
          wind: 1,
          frame: smokeFrames.puff[Math.floor(r() * 6)],
          roll: r() * 6.28,
          spin: (r() - 0.5) * 0.2,
          r: grey,
          g: grey * 0.97,
          b: grey * 0.95,
          alpha: b.heavy ? 0.7 : 0.4,
          fadeIn: 0.06,
        });
      }
    }
  }

  // Writes every live particle and this frame's streaks into the two buffers.
  write(fire: FxQuads, smoke: FxQuads, eye: V3) {
    const put = (q: FxQuads, p: Particle, additive: boolean) => {
      if (p.age >= p.life || p.age < 0) return;
      const t = p.age / p.life,
        size = p.size + p.grow * Math.sqrt(t),
        speed = p.stretch > 0 && !p.resting ? length3(p.vx, p.vy, p.vz) || 1 : 0;
      if (!q.inView(p.x, p.y, p.z, speed ? Math.max(size, speed * p.stretch) + p.width : size)) return;
      const thin = p.hold ? Math.min(1, (1 - t) / (1 - p.hold)) : (1 - t) * (1 - t * 0.3);
      const fade = Math.min(1, t / Math.max(1e-3, p.fadeIn)) * thin;
      const k = additive ? fade : 1,
        a = additive ? Math.max(0.003, p.solid * fade) : p.alpha * fade;
      // Colours are authored as they should look on screen; the output is
      // gamma-corrected, so they go in linear.
      const c = p.cool === 1 ? t : t ** p.cool;
      const r = lin(p.r + (p.r2 - p.r) * c) * k,
        g = lin(p.g + (p.g2 - p.g) * c) * k,
        b = lin(p.b + (p.b2 - p.b) * c) * k;
      if (speed) {
        const length = Math.max(size, speed * p.stretch);
        q.axial(
          p.x - (p.vx / speed) * length,
          p.y - (p.vy / speed) * length,
          p.z - (p.vz / speed) * length,
          p.vx,
          p.vy,
          p.vz,
          length,
          p.width,
          p.frame,
          r,
          g,
          b,
          a,
        );
      } else {
        // Smoke right at the eye would fill the screen; thin it there.
        const d = length3(p.x - eye.x, p.y - eye.y, p.z - eye.z),
          near = additive ? 1 : Math.min(1, Math.max(0, (d - size * 0.4) / (size * 0.8 + 0.5)), 1 - Math.max(0, d - 140) / 260);
        q.sprite(p.x, p.y, p.z, size, size, p.roll, p.frame, r, g, b, a * near);
      }
    };
    for (const p of this.fire) put(fire, p, true);
    for (const m of this.marks) {
      if (m.alpha <= 0 || !smoke.inView(m.x, m.y, m.z, reach(m) * 2)) continue;
      // Scorch and char darken in over a second as the smoke clears.
      const a = m.alpha * Math.min(1, m.age / (m.kind === "splash" ? 0.25 : 1.2));
      const frame = smokeFrames.puff[m.frame % 6];
      // A soft wide stain round a denser core.
      // (The puff frames fade well inside their quad, so quads are drawn
      // larger than the mark's nominal size.)
      smoke.oriented(
        m.x,
        m.y,
        m.z,
        m.ax * 2,
        m.ay * 2,
        m.az * 2,
        m.bx * 2,
        m.by * 2,
        m.bz * 2,
        frame,
        lin(m.r),
        lin(m.g),
        lin(m.b),
        Math.min(1, a * 0.8),
      );
      smoke.oriented(
        m.x,
        m.y,
        m.z,
        m.ax * 1.1,
        m.ay * 1.1,
        m.az * 1.1,
        m.bx * 1.1,
        m.by * 1.1,
        m.bz * 1.1,
        m.kind === "splash" ? smokeFrames.dense : frame,
        lin(m.r * 0.8),
        lin(m.g * 0.8),
        lin(m.b * 0.8),
        a,
      );
    }
    // Ruts: pressed earth darker than the ground, wet ones glinting a little.
    const [er, eg, eb] = this.options.earth;
    for (const r of this.ruts) {
      if (r.age >= rutRules.life || !smoke.inView(r.x, r.y, r.z, reach(r))) continue;
      const a = Math.min(1, (rutRules.life - r.age) / rutRules.fade) * (r.wet ? 0.8 : 0.6);
      const k = r.shade * (r.wet ? 0.55 : 0.7);
      smoke.oriented(r.x, r.y, r.z, r.ax, r.ay, r.az, r.bx, r.by, r.bz, smokeFrames.dense, lin(er * k), lin(eg * k), lin(eb * k), a);
    }
    for (const h of this.holes) {
      if (h.age >= hazeRules.holeLife || !smoke.inView(h.x, h.y, h.z, reach(h) * 2.4)) continue;
      const fade = Math.min(1, (hazeRules.holeLife - h.age) / 10);
      // A pale chipped scar round a dark hole.
      smoke.oriented(
        h.x,
        h.y,
        h.z,
        h.ax * 2.4,
        h.ay * 2.4,
        h.az * 2.4,
        h.bx * 2.4,
        h.by * 2.4,
        h.bz * 2.4,
        smokeFrames.puff[Math.floor(h.roll) % 6],
        lin(Math.min(1, h.r * 1.15)),
        lin(Math.min(1, h.g * 1.15)),
        lin(Math.min(1, h.b * 1.15)),
        0.55 * fade,
      );
      smoke.oriented(
        h.x,
        h.y,
        h.z,
        h.ax,
        h.ay,
        h.az,
        h.bx,
        h.by,
        h.bz,
        smokeFrames.clod,
        lin(h.r * 0.18),
        lin(h.g * 0.18),
        lin(h.b * 0.18),
        fade,
      );
    }
    this.wakes.write(smoke, eye, wakeLight);
    writeStreaks(this.streaks, fire, smoke, eye);
    // A telescope's objective catching the light: a hot point and a thin
    // horizontal flare, the way a lens throws it.
    for (const s of this.glints) {
      fire.sprite(s.x, s.y, s.z, s.size, s.size, 0, flashFrames.glow, s.k, s.k * 0.97, s.k * 0.9, 0.01);
      fire.sprite(s.x, s.y, s.z, s.size * 3.4, s.size * 0.28, 0, flashFrames.glow, s.k * 0.5, s.k * 0.48, s.k * 0.44, 0.01);
    }
    for (const p of this.smoke) put(smoke, p, false);
    this.stats.peakFire = Math.max(this.stats.peakFire, fire.count);
    this.stats.peakSmoke = Math.max(this.stats.peakSmoke, smoke.count);
  }

  private materialTint(material: ImpactMaterial): [number, number, number] {
    switch (material) {
      case "earth":
      case "mud":
      case "chalk":
      case "sand":
        return earthTint(material);
      case "wood":
        return [0.62, 0.52, 0.38];
      case "leaf":
        return [0.45, 0.48, 0.32];
      case "sandbag":
        return [0.7, 0.62, 0.47];
      case "cloth":
        return [0.42, 0.4, 0.34];
      case "stone":
        return [0.68, 0.65, 0.6];
      case "concrete":
        return [0.74, 0.73, 0.7];
      case "brick":
        return [0.64, 0.44, 0.36];
      default:
        return [0.45, 0.44, 0.42];
    }
  }
  clear() {
    this.fire.length = this.smoke.length = 0;
    this.burners.length = 0;
    this.timberCarry.clear();
    this.holes.length = 0;
    this.nextHole = 0;
    this.marks.length = 0;
    this.nextMark = 0;
    this.ruts.length = 0;
    this.nextRut = 0;
    this.haze.clear();
    this.shakes = [];
    this.streaks = [];
    this.wakes.clear();
    this.glints = [];
    this.lights.clear();
    this.nextFire = this.nextSmoke = 0;
  }
}

// The meshes: one additive (flash atlas), one blended (smoke atlas).
export class BattleFx {
  readonly core: BattleFxCore;
  private fireQuads = new FxQuads(battleFxLimits.fire + 600);
  private smokeQuads = new FxQuads(
    battleFxLimits.smoke + 300 + wakeCap + trailRoom + battleFxLimits.holes * 2 + battleFxLimits.marks * 2 + battleFxLimits.ruts,
  );
  private fireMesh: pc.Mesh;
  private smokeMesh: pc.Mesh;
  private materials: pc.StandardMaterial[] = [];
  private textures: pc.Texture[] = [];
  private wasDrawing = true;
  readonly root: pc.Entity;
  constructor(
    private app: pc.AppBase,
    ground: (x: number, z: number) => number,
    options: { quality: string; night: boolean; earth: [number, number, number] },
  ) {
    this.core = new BattleFxCore(ground, options);
    this.root = new pc.Entity("battle effects");
    app.root.addChild(this.root);
    const device = app.graphicsDevice;
    const atlas = (draw: (ctx: CanvasRenderingContext2D, size: number) => void) => {
      const size = 512;
      const texture = new pc.Texture(device, {
        name: "battle effects atlas",
        width: size,
        height: size,
        format: pc.PIXELFORMAT_RGBA8,
        mipmaps: true,
        minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
        magFilter: pc.FILTER_LINEAR,
        addressU: pc.ADDRESS_CLAMP_TO_EDGE,
        addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      });
      const ctx =
        typeof document === "undefined"
          ? null
          : Object.assign(document.createElement("canvas"), { width: size, height: size }).getContext("2d");
      // Upload the canvas itself: reading its pixels back (getImageData)
      // waits on the GPU and froze the first shot for ~400 ms on an M3.
      if (ctx) {
        draw(ctx, size);
        texture.setSource(ctx.canvas);
      }
      this.textures.push(texture);
      return texture;
    };
    const fireTexture = atlas(drawFlashAtlas),
      smokeTexture = atlas(drawSmokeAtlas);
    const fire = new pc.StandardMaterial();
    fire.diffuse = new pc.Color(0, 0, 0);
    fire.emissive = new pc.Color(1, 1, 1);
    fire.emissiveMap = fireTexture;
    fire.emissiveVertexColor = true;
    fire.emissiveVertexColorChannel = "rgb";
    // A white-hot core that clips and blooms well past the threshold
    // (post-finish.ts); the fire's colour ramps keep its edges orange.
    fire.emissiveIntensity = options.night ? 4.5 : 6;
    solidGlow(fire, fireTexture, device);
    fire.depthWrite = false;
    fire.cull = pc.CULLFACE_NONE;
    fire.useLighting = false;
    fire.useFog = false;
    fire.update();
    const smoke = new pc.StandardMaterial();
    smoke.diffuse = new pc.Color(0, 0, 0);
    smoke.emissive = new pc.Color(1, 1, 1);
    smoke.emissiveMap = smokeTexture;
    smoke.emissiveVertexColor = true;
    smoke.emissiveVertexColorChannel = "rgb";
    smoke.emissiveIntensity = options.night ? 0.25 : 1;
    smoke.opacityMap = smokeTexture;
    smoke.opacityMapChannel = "a";
    smoke.opacityVertexColor = true;
    smoke.opacityVertexColorChannel = "a";
    smoke.blendType = pc.BLEND_NORMAL;
    smoke.depthWrite = false;
    smoke.cull = pc.CULLFACE_NONE;
    smoke.useLighting = false;
    // Faded by distance in write() instead: fog would wash a near column out.
    smoke.useFog = false;
    smoke.update();
    this.materials.push(fire, smoke);
    // Smoke first, fire over it.
    this.smokeMesh = this.mesh("battle smoke and earth", this.smokeQuads, smoke, 0);
    this.fireMesh = this.mesh("battle fire and tracers", this.fireQuads, fire, 1);
  }
  private mesh(name: string, quads: FxQuads, material: pc.StandardMaterial, order: number) {
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(quads.positions);
    const normals = new Float32Array(quads.capacity * 12);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    mesh.setNormals(normals);
    mesh.setUvs(0, quads.uvs);
    mesh.setColors32(quads.colors);
    mesh.setIndices(quads.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const entity = new pc.Entity(name),
      instance = new pc.MeshInstance(mesh, material, entity);
    instance.castShadow = false;
    instance.cull = false;
    instance.drawOrder = order;
    entity.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    this.root.addChild(entity);
    return mesh;
  }
  draw(dt: number, eye: pc.Vec3, right: pc.Vec3, up: pc.Vec3, drift: { x: number; z: number }, half?: { x: number; y: number }) {
    this.core.advance(dt, drift);
    this.core.lights.advance(dt);
    sceneGlowOf(this.app.graphicsDevice).set(this.core.lights.lights(eye));
    const e = [eye.x, eye.y, eye.z],
      R = [right.x, right.y, right.z],
      U = [up.x, up.y, up.z];
    this.fireQuads.begin(e, R, U, half);
    this.smokeQuads.begin(e, R, U, half);
    this.core.write(this.fireQuads, this.smokeQuads, { x: eye.x, y: eye.y, z: eye.z });
    this.core.streaks = [];
    this.core.glints = [];
    const fireCount = this.fireQuads.end(),
      smokeCount = this.smokeQuads.end(),
      drawing = fireCount + smokeCount > 0;
    if (drawing || this.wasDrawing)
      for (const [mesh, quads] of [
        [this.fireMesh, this.fireQuads],
        [this.smokeMesh, this.smokeQuads],
      ] as const) {
        drawQuads(mesh, quads);
      }
    this.wasDrawing = drawing;
  }
  destroy() {
    sceneGlowOf(this.app.graphicsDevice).set([]);
    this.root.destroy();
    for (const m of this.materials) m.destroy();
    for (const t of this.textures) t.destroy();
  }
}
// Per-particle lengths: Math.hypot allocates in V8, and this runs for every
// particle every frame.
const length3 = (x: number, y: number, z: number) => Math.sqrt(x * x + y * y + z * z);
// No corner of a quad with these half-axes is further from its centre.
type Axes = { ax: number; ay: number; az: number; bx: number; by: number; bz: number };
const reach = (q: Axes) => length3(q.ax, q.ay, q.az) + length3(q.bx, q.by, q.bz);
