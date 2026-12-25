import type { DestructionChange } from "./destruction";
import type { Box, MapDefinition } from "./map";

// Fire in timber (polish D6). Wood that a flamethrower sets alight, or that a
// shell or grenade smashes (sometimes), burns: flames for a minute or so,
// then a smoulder and a thin smoke column. While it flames it slowly eats
// the timber it sits on and touches (revetments, carts, kit partitions and
// furniture), and can catch the next piece. It hurts nobody; it changes
// cover, which is why it lives in the simulation and is deterministic.

export const fireRules = {
  // Burning sites at once; a new one puts out the oldest.
  max: 8,
  // Ticks of open flame, then of smouldering smoke.
  flameTicks: 30 * 70,
  smoulderTicks: 30 * 80,
  // How often a flaming site bites the timber round it, how far, how hard.
  // About 1.2 hp a second to everything in reach: a 40 hp revetment board
  // goes in half a minute, a 60 hp kit wall in fifty seconds.
  biteTicks: 75,
  reach: 0.8,
  bite: 3,
  // Chance that smashed timber catches: from a shell or grenade, and from a
  // neighbouring fire. A flamethrower always lights what it burns.
  shellCatch: 0.2,
  spreadCatch: 0.3,
};

// A flaming site biting the timber it sits on and touches.
export const timberFireBite = {
  kind: "flame",
  radius: 0,
  damage: 0,
  structuralRadius: fireRules.reach,
  structuralDamage: fireRules.bite,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};

export type TimberFire = {
  id: number;
  x: number;
  y: number;
  z: number;
  object: string;
  bornAt: number;
  flamesUntil: number;
  outAt: number;
};
export type FireState = { list: TimberFire[]; sequence: number; lit: number };
export const createFires = (): FireState => ({ list: [], sequence: 0, lit: 0 });

// Timber that burns (not trees: their crowns only scorch).
export const burnable = (b: Box) => b.kind === "wood" || b.kind === "log";

const hashString = (s: string) => {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0) / 4294967295;
};
const chance = (tick: number, id: string) => {
  const s = Math.sin(tick * 12.9898 + hashString(id) * 78.233) * 43758.5453;
  return s - Math.floor(s);
};

const catchChance = (kind: string) =>
  kind === "flame"
    ? 1
    : kind === "fire"
      ? fireRules.spreadCatch
      : kind.startsWith("artillery") || kind === "grenade" || kind === "tank-shell" || kind === "mortar"
        ? fireRules.shellCatch
        : 0;

// Light the timber a change struck: smashed wood from a shell may catch;
// anything a flamethrower or a fire damaged does catch (flame) or may (fire).
export function igniteFromChange(state: FireState, map: MapDefinition, change: DestructionChange, tick: number) {
  const p = catchChance(change.kind),
    objects = map.destruction?.objects;
  if (!p || !objects) return [];
  const lit: TimberFire[] = [];
  for (const o of change.objects) {
    const object = objects[o.id];
    if (!object || !burnable(object.original)) continue;
    // Shells light only what they smash; a fire spreads to what it has
    // charred; a flamethrower lights whatever it scorches.
    if (o.stage < (change.kind === "flame" ? 0 : change.kind === "fire" ? 1 : 2)) continue;
    if (state.list.some((f) => f.object === o.id)) continue;
    if (p < 1 && chance(tick, o.id) >= p) continue;
    const b = object.original,
      base = b.baseY ?? 0;
    const fire: TimberFire = {
      id: ++state.sequence,
      object: o.id,
      bornAt: tick,
      x: b.x,
      y: base + Math.min(b.h, 1.2) * (o.stage === 2 ? 0.15 : 0.5),
      z: b.z,
      flamesUntil: tick + fireRules.flameTicks,
      outAt: tick + fireRules.flameTicks + fireRules.smoulderTicks,
    };
    if (state.list.length >= fireRules.max) state.list.shift();
    state.list.push(fire);
    state.lit++;
    lit.push(fire);
  }
  return lit;
}

// One tick: each flaming site bites the timber round it every `biteTicks`
// (staggered by id), through `bite` (a flame-kind deform near the site);
// sites burn out on time.
export function advanceFires(state: FireState, tick: number, bite: (fire: TimberFire) => void) {
  if (!state.list.length) return;
  state.list = state.list.filter((f) => tick < f.outAt);
  for (const f of state.list) if (tick < f.flamesUntil && (tick + f.id * 7) % fireRules.biteTicks === 0) bite(f);
}

// What a site looks like now: 0..1 flame (it builds, then dies down) and 0..1 smoke.
export function fireLook(f: TimberFire, tick: number) {
  const age = tick - f.bornAt,
    flameLife = f.flamesUntil - f.bornAt;
  const flame = tick >= f.flamesUntil ? 0 : Math.min(1, age / 60) * (1 - Math.max(0, (age - flameLife * 0.6) / (flameLife * 0.4)) * 0.8);
  const smoke =
    tick >= f.outAt
      ? 0
      : tick < f.flamesUntil
        ? 0.6 + 0.4 * flame
        : Math.max(0, 1 - (tick - f.flamesUntil) / (f.outAt - f.flamesUntil)) * 0.7;
  return { flame, smoke, embers: tick < f.outAt ? Math.max(flame, smoke * 0.5) : 0 };
}
