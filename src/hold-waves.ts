// What makes one wave of Hold the Line unlike the last (src/hold-line.ts): gas
// on the line, storm troops with trench guns and submachine guns, a night
// attack under flares, a bombardment, a tank, and iron troopers at the end.
//
// A battlefield gives what it has: no gas shells there, no gas; no ground for
// tanks, no tank. What it lacks becomes a bayonet charge or a bombardment.
import { launchShell } from "./artillery";
import { foundWeapon } from "./close-quarters";
import { flareRules } from "./flares";
import { gasMap, gasStrikeRules, gasStrikeSpan } from "./gas";
import type { HoldState } from "./hold-line";
import { putOnPlate } from "./iron-trooper";
import { playArea, type MapDefinition } from "./map";
import { activeTank, damageTank, spawnTank, supportsTanks } from "./tanks";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const waveTwists = ["gas", "storm", "charge", "night", "bombard", "tank", "iron"] as const;
export type WaveTwist = (typeof waveTwists)[number];

// From the first wave to the tenth.
const plan: WaveTwist[][] = [[], [], ["gas"], ["storm"], ["night"], ["bombard"], ["tank"], ["night", "gas"], ["tank", "bombard"], ["iron"]];

export const waveRules = {
  // Seconds into the wave the guns stop, a shell this often, over this much
  // ground about the flag.
  bombard: { from: 1, to: 13, everyTicks: 11, along: 46, across: 22 },
  // When each gas shoot is called on the flag, and how far to its side.
  gas: [
    { at: 1, side: 9 },
    { at: 2, side: -11 },
    { at: 48, side: 0 },
  ],
  // The defence sends a flare up over the ground in front this often.
  flares: { every: 11, ahead: [24, 44, 34], side: [-20, 14, 0] },
  // How far a man sees another in the dark, unlit.
  nightSight: 20,
  // Of storm troops, how many in ten carry a submachine gun or a trench gun.
  storm: 5,
  // Storm troops and a charge do not stop to trade shots.
  stormPress: 9 * 30,
  chargePress: 2 * 30,
  // Iron troopers in the last wave: the first men up, one more for each other
  // player, and then one man in this many.
  iron: { first: 2, inEvery: 12 },
  // How far beyond the flag a tank comes up.
  tankFrom: 74,
  // Night comes down over this much of the time before the wave, and lifts
  // over this much of the time after.
  duskTicks: 25 * 30,
  dawnTicks: 14 * 30,
};

export function twistsOf(map: MapDefinition, wave: number): WaveTwist[] {
  const out = new Set<WaveTwist>();
  for (const t of plan[Math.min(wave, plan.length) - 1] ?? []) {
    if (t === "gas" && !gasMap(map)) out.add("charge");
    else if (t === "storm" && map.era === 1914) out.add("charge");
    else if (t === "tank" && !supportsTanks(map)) out.add(map.era === 1914 ? "charge" : "storm").add("bombard");
    else out.add(t);
  }
  return waveTwists.filter((t) => out.has(t));
}
const twisted = (g: Pick<Game, "hold" | "map">, t: WaveTwist, wave = g.hold?.wave) => !!wave && twistsOf(g.map, wave).includes(t);
/** This wave's own, while it is being fought. */
export const underWay = (g: Pick<Game, "hold" | "map">, t: WaveTwist) => g.hold?.phase === "wave" && twisted(g, t);

/** How dark it is, from 0 (day) to 1, worked out from the state alone so that a page and the room agree. */
export function duskAt(g: { hold?: HoldState; map: MapDefinition }, tick: number): number {
  const h = g.hold;
  if (!h) return 0;
  const night = twisted(g, "night");
  if (h.phase === "wave") return night ? 1 : 0;
  if (night) return clamp01(1 - (h.until - tick) / waveRules.duskTicks);
  if (h.wave > 1 && twisted(g, "night", h.wave - 1)) return clamp01(1 - (tick - h.since) / waveRules.dawnTicks);
  return 0;
}
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

// The same scatter every time for a given wave and shell, on every machine.
const scatter = (n: number) => {
  const v = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const flagNow = (g: Game) => g.sectors[g.offensive!.phases[Math.min(g.offensive!.phase, g.offensive!.phases.length - 1)][0]];
/** The way from the defence to the attack, along x. */
const front = (g: Game) => Math.sign(g.map.spawn[g.offensive!.attacker].x - g.map.spawn[g.offensive!.defender].x) || 1;
function inside(g: Game, v: Vec, margin: number): Vec {
  const area = playArea(g.map),
    hold = (n: number, half: number) => Math.max(margin - half, Math.min(half - margin, n));
  return { x: hold(v.x, area.width / 2), z: hold(v.z, area.depth / 2) };
}

/** Keeps the battlefield's own dark in step with the wave: how far men see, and the flares on call. A page does the same with what it is sent. */
export function nightfall(g: Pick<Game, "hold" | "map">): boolean {
  const night = underWay(g, "night");
  if (!!g.map.night !== night) g.map.night = night ? { sight: waveRules.nightSight } : undefined;
  return night;
}

/** Runs once a tick: what the enemy's guns and the night bring to this wave. */
export function advanceWaves(g: Game) {
  const h = g.hold,
    o = g.offensive;
  if (!h || !o) return;
  const night = nightfall(g);
  // A tank whose crew is beaten or gone is left burning.
  if (h.phase === "build") {
    const left = g.tick === h.since + 1 ? activeTank(g, o.attacker) : undefined;
    if (left) damageTank(g, left, left.hp + 1, -1, o.defender);
    return;
  }
  const age = g.tick - h.since,
    flag = flagNow(g),
    on = front(g),
    actor = g.players.find((p) => p.team === o.attacker)!.id;
  // It comes up behind the first men, who crew it.
  if (underWay(g, "tank") && age === 60) spawnTank(g, o.attacker, inside(g, { x: flag.x + on * waveRules.tankFrom, z: flag.z }, 12));
  if (underWay(g, "bombard")) {
    const { from, to, everyTicks, along, across } = waveRules.bombard;
    if (age >= from * 30 && age < to * 30 && age % everyTicks === 0) {
      const n = h.wave * 1000 + age;
      if (age - from * 30 < everyTicks) g.artillery.missionSequence++;
      const at = inside(g, { x: flag.x + (scatter(n) - 0.35) * across * on, z: flag.z + (scatter(n + 0.5) - 0.5) * along }, 4);
      launchShell(g, at, g.artillery.missionSequence, actor, o.attacker);
    }
  }
  if (underWay(g, "gas"))
    for (const { at, side } of waveRules.gas)
      if (age === at * 30) gasOn(g, inside(g, { x: flag.x + on * 4, z: flag.z + side }, gasStrikeRules.edgeMargin), actor);
  if (night && age % (waveRules.flares.every * 30) === 15) {
    const { ahead, side, every } = waveRules.flares,
      n = Math.floor(age / (every * 30)) % ahead.length;
    flareOver(g, inside(g, { x: flag.x + on * ahead[n], z: flag.z + side[n] }, flareRules.edgeMargin));
  }
}
function gasOn(g: Game, at: Vec, actor: number) {
  const id = ++g.gas.sequence,
    landAt = g.tick + gasStrikeRules.flightTicks,
    endsAt = landAt + gasStrikeSpan(),
    team = g.offensive!.attacker;
  g.gas.clouds.push({
    id,
    team,
    actor,
    ...at,
    heading: ((id % 2 ? 1 : -1) * Math.PI) / 2 + 0.3 * Math.sin(id * 1.7),
    landAt,
    endsAt,
    launched: 0,
    bursts: [],
  });
  g.emit({ type: "gasStrike", phase: "call", cloud: id, actor, team, at, landAt, endsAt });
}
function flareOver(g: Game, at: Vec) {
  const team = g.offensive!.defender,
    actor = g.players.find((p) => p.team === team && p.hp > 0)?.id ?? 0,
    id = ++g.flares.sequence,
    burstAt = g.tick + flareRules.flightTicks,
    endsAt = burstAt + flareRules.burnTicks;
  g.flares.flares.push({ id, team, actor, ...at, heading: Math.PI / 2 + 0.35 * Math.sin(id * 1.7), burstAt, endsAt });
  g.emit({ type: "flare", phase: "call", flare: id, actor, team, at, burstAt, endsAt });
}

/** How long a man of this wave takes his time before he goes straight for the flag. */
export const pressAfter = (g: Game, usual: number) =>
  underWay(g, "charge") ? waveRules.chargePress : underWay(g, "storm") ? waveRules.stormPress : usual;

/** What a man of this wave brings, as he comes up. */
export function armAttacker(g: Game, p: Soldier) {
  const h = g.hold,
    o = g.offensive;
  if (!h || !o || p.team !== o.attacker) return;
  if (underWay(g, "iron")) {
    const up = h.men - h.toCome,
      first = waveRules.iron.first + g.humanPlayerIds.length - 1;
    // Counted from the order they come up in.
    if (up <= first || up % waveRules.iron.inEvery === 0) return putOnPlate(g, p);
  }
  if (underWay(g, "storm") && p.inventory && p.teamIndex % 10 < waveRules.storm && p.weapon !== "machineGun") {
    const found = foundWeapon(p.faction === "german" || p.faction === "ottoman" ? "smg" : "shotgun");
    p.inventory.primary = found;
    p.equippedSlot = "primary";
    Object.assign(p, { weapon: found.kind, weaponId: found.id, ammo: found.ammo, reserve: found.reserve });
  }
}
