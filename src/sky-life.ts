import { groundHeight, type MapDefinition } from "./map";
import { trenchStretches, type TrenchStretch } from "./trench-dressing";
import { raidFighters } from "./zeppelin-raid";

// Life above and below the fighting (polish E7): aircraft passing over the
// line, crows that feed on the field and lift off when shells land or men
// come near, and rats along the trench floors. Presentation only: nothing
// here collides, is seen by bots or touches the simulation. Aircraft and
// crows are pure functions of match time, so every client sees the same
// sky; rats are kept near the viewer only.

type MapId = MapDefinition["id"];
export type V3 = { x: number; y: number; z: number };

const hash = (n: number, salt = 0) => {
  const s = Math.sin(n * 12.9898 + salt * 78.233 + 1.137) * 43758.5453;
  return s - Math.floor(s);
};

// --- Aircraft --------------------------------------------------------------

// Three airframes cover the period: a two-seater biplane (RE8, BE2c,
// Halberstadt), a single-seat scout biplane (Nieuport, Albatros) and the
// Fokker Eindecker monoplane of 1916.
export type AirframeKind = "twoSeater" | "scout" | "monoplane";
// Roundel (British and Anzac), cocarde (French: blue centre), cross (German).
export type Marking = "roundel" | "cocarde" | "cross";
export type AircraftType = {
  name: string;
  kind: AirframeKind;
  marking: Marking;
  // Doped fabric over wings and fuselage, and the cowling/metal colour (sRGB hex).
  fabric: string;
  metal: string;
  // Cruise speed in metres per second and the height band it flies in.
  speed: number;
  low: number;
  high: number;
  // A scout flies with a wingman.
  pair?: boolean;
};

const re8: AircraftType = { name: "R.E.8", kind: "twoSeater", marking: "roundel", fabric: "#5f5b3d", metal: "#8a8778", speed: 44, low: 70, high: 120 };
const be2c: AircraftType = { name: "B.E.2c", kind: "twoSeater", marking: "roundel", fabric: "#cdc3a0", metal: "#9a9a92", speed: 34, low: 80, high: 140 };
const avro: AircraftType = { name: "Avro 504", kind: "twoSeater", marking: "roundel", fabric: "#d2c8a6", metal: "#a09a8a", speed: 30, low: 80, high: 120 };
const halberstadt: AircraftType = { name: "Halberstadt CL.II", kind: "twoSeater", marking: "cross", fabric: "#6f6a52", metal: "#8f8c80", speed: 46, low: 60, high: 110 };
const albatros: AircraftType = { name: "Albatros D.V", kind: "scout", marking: "cross", fabric: "#6e5d4c", metal: "#7b7a74", speed: 52, low: 120, high: 190, pair: true };
const nieuport: AircraftType = { name: "Nieuport 11", kind: "scout", marking: "cocarde", fabric: "#c9c3a9", metal: "#a4a39c", speed: 45, low: 120, high: 180, pair: true };
const eindecker: AircraftType = { name: "Fokker E.III", kind: "monoplane", marking: "cross", fabric: "#c4b896", metal: "#8c8a83", speed: 40, low: 130, high: 190 };

// What flies over each map, from its setting. Night raid, the fort and the
// Zeppelin have none: dark, underground, and already in the sky.
export const mapAircraft: Partial<Record<MapId, { types: AircraftType[]; every: number; first: number }>> = {
  // Ypres, August 1917: corps two-seaters on contact patrol, Albatros scouts above.
  trenches: { types: [re8, re8, albatros], every: 80, first: 25 },
  // 21 March 1918: nothing flies until the fog lifts (first = fog lift), then
  // contact patrols and the German Schlachtstaffeln's Halberstadts over the line.
  "spring-offensive": { types: [re8, halberstadt, halberstadt, albatros], every: 65, first: 150 },
  // Verdun, June 1916: Nieuport scouts and the Fokker monoplane.
  verdun: { types: [nieuport, eindecker, nieuport], every: 85, first: 30 },
  // Anzac, August 1915: the RNAS flew B.E.2c from Imbros.
  gallipoli: { types: [be2c], every: 120, first: 40 },
  village: { types: [re8, albatros], every: 95, first: 35 },
  headland: { types: [nieuport, albatros], every: 100, first: 40 },
  // The Vosges, 1915: Nieuport scouts and the Fokker monoplane up the valley.
  sawmill: { types: [nieuport, eindecker], every: 110, first: 45 },
  // Bapaume, March 1918: contact patrols and Halberstadts over the yard.
  railhead: { types: [re8, halberstadt], every: 90, first: 30 },
  training: { types: [avro], every: 110, first: 20 },
};

export type Aircraft = V3 & {
  type: AircraftType;
  // Heading about y (0 = toward -z, as the camera), bank and nose pitch in radians.
  yaw: number;
  roll: number;
  pitch: number;
  // Velocity, for the engine's Doppler shift.
  vx: number;
  vy: number;
  vz: number;
  // Propeller angle.
  prop: number;
  // Identifies the pass, for stable per-aircraft variation.
  id: number;
};

// One pass across the field: where it starts, which way it flies and how far.
export function aircraftPass(map: Pick<MapDefinition, "id" | "width" | "depth">, n: number) {
  const plan = mapAircraft[map.id];
  if (!plan || n < 0) return undefined;
  const r = (salt: number) => hash(n * 7.13 + map.width * 0.31, salt);
  const type = plan.types[Math.floor(r(1) * plan.types.length) % plan.types.length];
  const start = plan.first + n * plan.every + (r(2) - 0.5) * plan.every * 0.5;
  // Mostly along the front (z), as a contact patrol or a line patrol flies;
  // now and then straight across it.
  const along = r(3) < 0.7;
  const heading = along ? (r(4) < 0.5 ? 0 : Math.PI) + (r(5) - 0.5) * 0.7 : (r(4) < 0.5 ? 1 : -1) * Math.PI / 2 + (r(5) - 0.5) * 0.9;
  // Which side of the line it keeps to: a two-seater spots over the enemy line.
  const offset = (r(6) - 0.5) * map.width * 0.5;
  const reach = Math.max(map.width, map.depth) / 2 + 380;
  const dx = Math.sin(heading), dz = -Math.cos(heading);
  const altitude = type.low + (type.high - type.low) * r(7);
  const duration = (reach * 2) / type.speed;
  return {
    n, type, start, duration, altitude, dx, dz,
    from: { x: -dx * reach + (along ? offset : 0), z: -dz * reach + (along ? 0 : offset * 0.6) },
    weave: 18 + r(8) * 30, weaveRate: 0.05 + r(9) * 0.06, phase: r(10) * 6.28,
  };
}

// Every aircraft in the sky at `seconds` of match time.
export function aircraftAt(map: Pick<MapDefinition, "id" | "width" | "depth">, seconds: number, out: Aircraft[] = []) {
  out.length = 0;
  // Round the Zeppelin, French scouts make firing passes at the airship.
  if (map.id === "zeppelin") return raidFighters(seconds, out);
  const plan = mapAircraft[map.id];
  if (!plan) return out;
  const latest = Math.floor((seconds - plan.first) / plan.every) + 1;
  for (let n = Math.max(0, latest - 6); n <= latest; n++) {
    const pass = aircraftPass(map, n);
    if (!pass) continue;
    const t = seconds - pass.start;
    if (t < 0 || t > pass.duration) continue;
    const wings = pass.type.pair ? 2 : 1;
    for (let w = 0; w < wings; w++) {
      // The wingman sits back and to one side, a little higher.
      const lag = w * 1.2, tt = t - lag, speed = pass.type.speed;
      const side = Math.sin(tt * pass.weaveRate + pass.phase) * pass.weave;
      const sideRate = Math.cos(tt * pass.weaveRate + pass.phase) * pass.weave * pass.weaveRate;
      const sideAccel = -Math.sin(tt * pass.weaveRate + pass.phase) * pass.weave * pass.weaveRate ** 2;
      // Across the heading: (-dz, dx) is the right-hand side.
      const rx = -pass.dz, rz = pass.dx;
      const wx = w * 14, x = pass.from.x + pass.dx * speed * tt + rx * (side + wx), z = pass.from.z + pass.dz * speed * tt + rz * (side + wx);
      const bob = Math.sin(tt * 0.31 + pass.phase) * 3;
      const vx = pass.dx * speed + rx * sideRate, vz = pass.dz * speed + rz * sideRate, vy = Math.cos(tt * 0.31 + pass.phase) * 0.93;
      const yaw = Math.atan2(vx, -vz);
      // Bank into the turn: tan(bank) = lateral acceleration / g.
      const roll = Math.atan2(sideAccel, 9.8) * 4;
      out.push({
        x, y: pass.altitude + bob + w * 6, z, vx, vy, vz, yaw, roll, pitch: vy / speed,
        prop: seconds * 120 + w, type: pass.type, id: pass.n * 2 + w,
      });
    }
  }
  return out;
}

// How loud the nearest engines are at the ear (0 to about 1) and their
// pitch, raised as an aircraft comes on and lowered as it goes away.
export function aircraftDrone(planes: readonly Aircraft[], ear: V3) {
  let level = 0, pitch = 1, loudest = 0;
  for (const p of planes) {
    const dx = p.x - ear.x, dy = p.y - ear.y, dz = p.z - ear.z, d = Math.hypot(dx, dy, dz) || 1;
    const l = 1 / (1 + (d / 140) ** 2);
    level += l;
    if (l > loudest) {
      loudest = l;
      // Closing speed along the line of sight (positive = coming on).
      const closing = -(p.vx * dx + p.vy * dy + p.vz * dz) / d;
      pitch = 343 / (343 - closing);
    }
  }
  return { level: Math.min(1, level), pitch };
}

// --- Crows -----------------------------------------------------------------

export const crowRules = {
  roosts: 6,
  flock: 6,
  // A shell landing this close, or a man walking this close, puts them up.
  flushBlast: 75,
  flushSoldier: 9,
  // They circle off and come back after this many seconds (plus up to half again).
  away: 55,
  // Seconds spent climbing away, and gliding back in.
  climb: 22,
  landing: 7,
};

// Maps where crows feed: daylight fields. Not at night, not in the fort or the sky.
export const hasCrows = (map: Pick<MapDefinition, "id" | "night" | "fort" | "sky">) => !map.night && !map.fort && !map.sky && map.id !== "industrial" && map.id !== "railhead";

export type Roost = { x: number; z: number; seed: number };
export type RoostState = { flushedAt: number; landsAt: number; from: { x: number; z: number } };

// Feeding spots spread over the open ground, mostly toward no man's land,
// away from boxes (buildings, walls, wire) a crow would not land in.
export function crowRoosts(map: MapDefinition): Roost[] {
  if (!hasCrows(map)) return [];
  const area = map.playArea ?? { width: map.width, depth: map.depth };
  const out: Roost[] = [];
  for (let i = 0; out.length < crowRules.roosts && i < 200; i++) {
    const x = (hash(i, 31) - 0.5) * area.width * 0.6, z = (hash(i, 37) - 0.5) * area.depth * 0.85;
    const clear = !map.boxes.some((b) => Math.abs(b.x - x) < b.w / 2 + 3 && Math.abs(b.z - z) < b.d / 2 + 3);
    const apart = out.every((r) => Math.hypot(r.x - x, r.z - z) > 30);
    if (clear && apart) out.push({ x, z, seed: i });
  }
  return out;
}

export type Crow = V3 & { yaw: number; flap: number; flying: boolean; pitch: number };

// Where crow `i` of a roost is at `seconds`, given when the flock was last put up.
export function crowAt(roost: Roost, state: RoostState, i: number, seconds: number, ground: (x: number, z: number) => number, out: Crow) {
  const r = (salt: number) => hash(roost.seed * 13 + i, salt);
  const home = { x: roost.x + (r(1) - 0.5) * 6, z: roost.z + (r(2) - 0.5) * 6 };
  const sinceFlush = seconds - state.flushedAt;
  const toLand = state.landsAt - seconds;
  if (sinceFlush >= 0 && sinceFlush < crowRules.climb) {
    // Burst up, then wheel away downwind in a loose spiral.
    const t = sinceFlush - r(3) * 0.4;
    if (t < 0) return feeding(home, i, seconds, r, ground, out);
    const away = Math.atan2(home.z - state.from.z, home.x - state.from.x) + (r(4) - 0.5) * 1.2;
    const dist = 6 * t + 0.35 * t * t, climb = Math.min(28, 7 * t - 0.12 * t * t) + r(5) * 4;
    const swirl = Math.sin(t * 0.9 + r(6) * 6) * 5;
    out.x = home.x + Math.cos(away) * dist - Math.sin(away) * swirl;
    out.z = home.z + Math.sin(away) * dist + Math.cos(away) * swirl;
    out.y = ground(home.x, home.z) + 0.15 + Math.max(0, climb);
    out.yaw = Math.atan2(Math.cos(away), -Math.sin(away)) + Math.cos(t * 0.9 + r(6) * 6) * 0.4;
    out.flap = t * (t < 2 ? 14 : 9) + r(7) * 6;
    out.pitch = t < 2 ? 0.5 : 0.1;
    out.flying = true;
    return out;
  }
  if (toLand > 0 && toLand < crowRules.landing) {
    // Glide in from upwind of the roost, settling with a last few beats.
    const k = toLand / crowRules.landing, from = Math.atan2(state.from.z - home.z, state.from.x - home.x) + (r(8) - 0.5) * 0.8;
    const dist = 55 * k * k + 1;
    out.x = home.x + Math.cos(from) * dist;
    out.z = home.z + Math.sin(from) * dist;
    out.y = ground(out.x, out.z) + 0.15 + 22 * k * k;
    out.yaw = Math.atan2(-Math.cos(from), Math.sin(from));
    out.flap = k > 0.15 ? seconds * 2 : seconds * 13;
    out.pitch = -0.15;
    out.flying = true;
    return out;
  }
  if (sinceFlush >= 0 && toLand >= crowRules.landing) {
    // Away: nothing to draw.
    out.y = -1e4;
    out.flying = false;
    return out;
  }
  return feeding(home, i, seconds, r, ground, out);
}

function feeding(home: { x: number; z: number }, i: number, seconds: number, r: (salt: number) => number, ground: (x: number, z: number) => number, out: Crow) {
  // Hop about the spot in short steps, turning, pecking.
  const step = Math.floor(seconds / (1.6 + r(9))), into = seconds / (1.6 + r(9)) - step;
  const a = hash(step + i * 31, r(10) * 9) * 6.28, wander = 1.2;
  const hop = into < 0.12 ? Math.sin((into / 0.12) * Math.PI) * 0.12 : 0;
  out.x = home.x + Math.cos(a) * wander * hash(step, i);
  out.z = home.z + Math.sin(a) * wander * hash(step, i + 5);
  out.y = ground(out.x, out.z) + 0.02 + hop;
  out.yaw = a;
  out.flap = 0;
  out.pitch = into > 0.5 && into < 0.6 ? 0.6 : 0;
  out.flying = false;
  return out;
}

// --- Birds put up from a falling tree's crown ---------------------------------
// When a tree with a crown goes over, the birds in it break out of the
// canopy, scatter and fly off away from the fall (proposal item 7).
export const canopyBirdRules = { flock: 5, seconds: 7 };
export type CanopyFlush = V3 & { seconds: number; seed: number; away: number };
// Where bird `i` of a flush is at `seconds`, or null once it has flown off.
export function canopyBirdAt(f: CanopyFlush, i: number, seconds: number, out: Crow): Crow | null {
  const t = seconds - f.seconds - hash(f.seed + i, 3) * 0.25;
  if (t < 0 || t > canopyBirdRules.seconds) return null;
  const a = f.away + (hash(f.seed + i, 1) - 0.5) * 1.6, speed = 7 + hash(f.seed + i, 2) * 4;
  const along = speed * t + 1.5 * t * t, climb = Math.min(14, 4 * t) + hash(f.seed + i, 4) * 2;
  const wobble = Math.sin(t * 5 + i) * 0.6;
  out.x = f.x + Math.cos(a) * along - Math.sin(a) * wobble;
  out.z = f.z + Math.sin(a) * along + Math.cos(a) * wobble;
  out.y = f.y + climb;
  out.yaw = Math.atan2(Math.cos(a), -Math.sin(a));
  out.flap = t * 22 + i;
  out.pitch = t < 1 ? 0.45 : 0.15;
  out.flying = true;
  return out;
}

// --- Rats ------------------------------------------------------------------

export const ratRules = { count: { low: 3, medium: 6, high: 8 } as Record<string, number>, near: 7, far: 26, gone: 34, scatter: 3.5, dash: 2.2, flee: 4 };

export type Rat = { x: number; z: number; dir: number; speed: number; until: number; running: boolean; stretch: number; wall: number; seed: number };

// Rats keep to trench floors near the viewer: they scurry along a wall in
// short dashes, sit, and bolt away from anyone who comes close.
export class RatPack {
  readonly rats: Rat[] = [];
  readonly stretches: TrenchStretch[];
  private spawned = 0;
  constructor(private map: MapDefinition, readonly cap: number) {
    this.stretches = map.fort || map.sky ? [] : trenchStretches(map).filter((s) => s.z1 - s.z0 > 3);
  }
  update(dt: number, seconds: number, eye: V3, soldiers: readonly V3[]) {
    if (!this.stretches.length) return;
    dt = Math.min(0.1, Math.max(0, dt));
    for (let i = this.rats.length - 1; i >= 0; i--) {
      const rat = this.rats[i], s = this.stretches[rat.stretch];
      if (Math.hypot(rat.x - eye.x, rat.z - eye.z) > ratRules.gone) { this.rats.splice(i, 1); continue; }
      // Someone close: bolt along the trench away from them.
      let threat: V3 | undefined;
      for (const p of soldiers) if (Math.abs(p.x - rat.x) < ratRules.scatter && Math.abs(p.z - rat.z) < ratRules.scatter && Math.hypot(p.x - rat.x, p.z - rat.z) < ratRules.scatter) { threat = p; break; }
      if (threat) {
        rat.dir = threat.z > rat.z ? -1 : 1;
        rat.speed = ratRules.flee;
        rat.running = true;
        rat.until = seconds + 0.6;
      } else if (seconds >= rat.until) {
        const r = hash(rat.seed, seconds);
        rat.running = !rat.running;
        if (rat.running) {
          if (r < 0.35) rat.dir = -rat.dir;
          rat.speed = ratRules.dash * (0.6 + r * 0.6);
          rat.until = seconds + 0.4 + r * 0.9;
        } else rat.until = seconds + 0.6 + hash(rat.seed + 1, seconds) * 2.6;
      }
      if (rat.running) {
        const z = rat.z + rat.dir * rat.speed * dt;
        // A traverse or a step ahead: turn back along the wall.
        if (groundHeight(rat.x, z, this.map) > groundHeight(s.floorX, z, this.map) + 0.06) rat.dir = -rat.dir;
        else rat.z = z;
      }
      // At the end of the stretch: turn back.
      if (rat.z < s.z0 + 0.3) { rat.z = s.z0 + 0.3; rat.dir = 1; }
      if (rat.z > s.z1 - 0.3) { rat.z = s.z1 - 0.3; rat.dir = -1; }
    }
    while (this.rats.length < this.cap) {
      const seed = ++this.spawned, k = this.pickSpawn(eye, seed);
      if (!k) break;
      this.rats.push(k);
    }
  }
  private pickSpawn(eye: V3, seed: number): Rat | undefined {
    // Only the stretches that pass within reach of the eye.
    const near: number[] = [];
    this.stretches.forEach((s, i) => {
      const dz = eye.z < s.z0 ? s.z0 - eye.z : eye.z > s.z1 ? eye.z - s.z1 : 0;
      if (Math.hypot(s.floorX - eye.x, dz) < ratRules.far) near.push(i);
    });
    if (!near.length) return undefined;
    for (let attempt = 0; attempt < 12; attempt++) {
      const stretch = near[Math.floor(hash(seed, attempt) * near.length)], s = this.stretches[stretch];
      const z = s.z0 + 0.4 + hash(seed, attempt + 9) * (s.z1 - s.z0 - 0.8), wall = hash(seed, attempt + 17) < 0.5 ? -1 : 1;
      const x = s.floorX + wall * (s.half - 0.6), d = Math.hypot(x - eye.x, z - eye.z);
      if (d < ratRules.near || d > ratRules.far) continue;
      // Along the foot of a wall, on the floor itself (not a fire step or a slope).
      if (groundHeight(x, z, this.map) > groundHeight(s.floorX, z, this.map) + 0.06) continue;
      return { x, z, dir: hash(seed, 3) < 0.5 ? -1 : 1, speed: 0, until: 0, running: false, stretch, wall, seed };
    }
    return undefined;
  }
}
