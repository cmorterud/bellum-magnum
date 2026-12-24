// Hold the Line: players and a few bots hold a position against ten growing
// waves, with a pause between them to build (src/hold-works.ts).
//
// It is attack and defend with other rules for time and men. The map's phases
// become lines, one flag each, front to back (holdMap): when the enemy takes
// a line's flag the fight moves to the next one, and losing the last ends the
// run (src/offensive.ts moves the flags and the spawns). There is no clock.
// Each wave brings a counted number of men: those the field has room for come
// up together and the rest in groups as they fall. Once all are down the wave
// is beaten, the dead come back, and the pause begins. Beating the last wave
// wins.
//
// The player's side always defends, whichever army that is.
import { groundHeight, playArea, type MapDefinition, type OffensivePlan } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import { abandonGuns, advanceWorks, aidPostStands, bringStores, refitWorks, storesShare, workRules, type Work } from "./hold-works";
import { holdOffered } from "./hold-offered";
import { advanceWaves } from "./hold-waves";
import { clearSpawnSpot } from "./spawn-front";

export interface HoldPlan {
  // Soldiers on each side: the defence, players included, and the most of the
  // attack on the field at once.
  defenders: number;
  attackers: number;
  waves: number;
}

export const holdRules = {
  defenders: 10,
  attackers: 24,
  waves: 10,
  // Time to build before the first wave and between waves.
  firstBuildTicks: 45 * 30,
  buildTicks: 40 * 30,
  // Men in the first wave, and more in each after it, for one player.
  men: 9,
  perWave: 4.5,
  // Each player after the first brings this much more of a wave.
  perPlayer: 0.12,
  // They come up one after another, this far apart: finding each his ground
  // takes long enough that two dozen in one tick was a hitch of up to 0.3 s.
  stepTicks: 2,
  // Men still to come arrive together, this often.
  groupTicks: 14 * 30,
  // How long the enemy must have a line to himself to take it.
  captureTicks: 18 * 30,
  // A dead defender's wait, before an aid post shortens it (src/offensive.ts redeployTicks).
  respawnSeconds: 5,
  // Where each side comes up: the defence behind its flag, the attack beyond
  // it, across this much of the front.
  behind: 20,
  beyond: 72,
  defenceWidth: 24,
  attackWidth: 64,
  // A man of the wave comes up at his own place in that line, or at the nearest
  // to it that the fewest defenders can see: so far to each side and so far
  // back are tried, and never this close to one of them.
  hide: { aside: [0, 6, -6, 12, -12, 19, -19, 27, -27], back: [0, 9, 18], clear: 40 },
  // The last few of a wave are marked for both sides after this long, and after
  // this long again they have run.
  stragglers: 4,
  markTicks: 15 * 30,
  fleeTicks: 50 * 30,
};

export interface HoldState {
  // The wave being fought or built against, from 1.
  wave: number;
  waves: number;
  phase: "build" | "wave";
  // When the building stops, and when this wave, or the building, began.
  until: number;
  since: number;
  // Men this wave brings in all, and those not yet on the field.
  men: number;
  toCome: number;
  // The next group of them comes up at this tick.
  groupAt: number;
  // Players who have called for the wave early.
  ready: number[];
  // What each player has to build with, the works standing (src/hold-works.ts)
  // and how many have been built in all, for their ids.
  stores: Record<number, number>;
  works: Work[];
  built: number;
  // Down to the last few since this tick.
  fewSince?: number;
}
export type HoldEvent =
  | { type: "hold"; phase: "build"; wave: number; until: number }
  | { type: "hold"; phase: "wave"; wave: number; men: number }
  | { type: "hold"; phase: "beaten"; wave: number };

const other = (t: Team): Team => (t === "blue" ? "red" : "blue");
const flagOf = (map: MapDefinition, id: string) => map.sectors.find((s) => s.id === id)!;

/**
 * Whether players can pick this mode here (src/hold-offered.ts); holdMap lays it out either way.
 * Never in a fort: the waves come over open ground at a line, not down stairs.
 */
export const supportsHold = (map: Pick<MapDefinition, "offensive" | "fort">) => holdOffered && !!map.offensive && !map.fort;

/** The battlefield laid out for Hold the Line: one flag for each of its lines, the nearest across the front to the last. */
export function holdMap(map: MapDefinition): MapDefinition {
  const plan = map.offensive;
  if (!plan) return map;
  let z = 0;
  const phases: OffensivePlan["phases"] = plan.phases.map((p) => {
    const flag = p.flags.map((id) => flagOf(map, id)).sort((a, b) => Math.abs(a.z - z) - Math.abs(b.z - z))[0];
    z = flag.z;
    return { ...p, flags: [flag.id] };
  });
  const ids = new Set(phases.flatMap((p) => p.flags));
  return {
    ...map,
    sectors: map.sectors.filter((s) => ids.has(s.id)),
    offensive: {
      attacker: plan.attacker,
      phases,
      // Neither is counted here: waves bring the men and nothing runs out.
      pool: { perSoldier: 0, perPhase: 0 },
      clock: { start: 24 * 3600, perPhase: 0 },
    },
    hold: { defenders: holdRules.defenders, attackers: holdRules.attackers, waves: holdRules.waves },
  };
}
/** The side players fight on in this mode. */
export const holdSide = (map: MapDefinition): Team | undefined => (map.hold && map.offensive ? other(map.offensive.attacker) : undefined);

/** How many soldiers each side brings: the same, but for this mode and where an attack says otherwise. */
export function sideSizes(map: MapDefinition, teamSize: number): Record<Team, number> {
  const m = map.mission;
  if (m) return m.team === "blue" ? { blue: m.seats, red: m.crew } : { blue: m.crew, red: m.seats };
  const defends = holdSide(map);
  if (defends) return { blue: teamSize, red: teamSize, [defends]: map.hold!.defenders } as Record<Team, number>;
  // An attack on strong works is made by more men than hold them.
  const plan = map.offensive,
    fewer = plan?.defenders;
  return plan && fewer
    ? ({ blue: teamSize, red: teamSize, [other(plan.attacker)]: Math.max(1, Math.round(teamSize * fewer)) } as Record<Team, number>)
    : { blue: teamSize, red: teamSize };
}

export function createHold(map: MapDefinition): HoldState | undefined {
  const plan = map.hold;
  if (!plan) return undefined;
  return {
    wave: 1,
    waves: plan.waves,
    phase: "build",
    until: holdRules.firstBuildTicks,
    since: 0,
    men: 0,
    toCome: 0,
    groupAt: 0,
    ready: [],
    stores: {},
    works: [],
    built: 0,
  };
}

export const waveMen = (wave: number, players: number) =>
  Math.round((holdRules.men + holdRules.perWave * (wave - 1)) * (1 + holdRules.perPlayer * (Math.max(1, players) - 1)));

const attackers = (g: Game) => g.players.filter((p) => p.team === g.offensive!.attacker);
const standing = (p: Soldier) => p.hp > 0 && !p.downed;
/** Men of this wave still to be beaten: on their feet, or yet to come up. */
export const holdLeft = (g: Game) => (g.hold?.phase === "wave" ? g.hold.toCome + attackers(g).filter(standing).length : 0);
/** Waves beaten so far, the run's score. */
export const wavesBeaten = (h: HoldState, won = false) => (won ? h.waves : h.wave - 1);

/** Whether a dead man of either side may come back now (src/reinforcements.ts asks). */
export function holdReturn(g: Game, p: Soldier): boolean {
  const h = g.hold!;
  if (p.team !== g.offensive!.attacker) return true;
  if (h.phase !== "wave" || h.toCome <= 0 || g.tick !== h.groupAt + 1 + p.teamIndex * holdRules.stepTicks) return false;
  h.toCome--;
  p.upAt = g.tick;
  return true;
}

/** Where a soldier comes up in this mode, or null for the map's usual place. */
export function holdSpawn(g: Game, p: Soldier): Vec | null {
  const o = g.offensive;
  if (!g.hold || !o) return null;
  const flag = g.sectors[o.phases[Math.min(o.phase, o.phases.length - 1)][0]];
  // The way the attack goes.
  const on = Math.sign(g.map.spawn[o.defender].x - g.map.spawn[o.attacker].x) || 1;
  const attacking = p.team === o.attacker;
  const size = attacking ? g.map.hold!.attackers : g.map.hold!.defenders,
    width = attacking ? holdRules.attackWidth : holdRules.defenceWidth;
  // Side by side in order, two ranks deep.
  const column = (Math.floor(p.teamIndex / 2) + 0.5) / Math.ceil(size / 2) - 0.5,
    rank = p.teamIndex % 2;
  // Inside the wire, where men may stand (clearSpawnSpot).
  const area = playArea(g.map),
    half = Math.min(g.map.width / 2 - 14, area.width / 2 - 4),
    deep = Math.min(g.map.depth / 2 - 8, area.depth / 2 - 4);
  const x = attacking ? flag.x - on * (holdRules.beyond + rank * 3) : flag.x + on * (holdRules.behind + rank * 2.5);
  const at = { x: Math.max(-half, Math.min(half, x)), z: Math.max(-deep, Math.min(deep, flag.z + column * width)) };
  if (attacking)
    for (const spot of hiddenFirst(g, p, at, -on, half, deep)) {
      const clear = clearSpawnSpot(g, p, spot, -on, 3);
      if (clear) return clear;
    }
  return clearSpawnSpot(g, p, at, attacking ? -on : on, 10);
}

/** Places round `at` for a man of the wave to come up, those the fewest defenders have in sight first. */
function hiddenFirst(g: Game, p: Soldier, at: Vec, back: number, half: number, deep: number): Vec[] {
  const { aside, back: steps, clear } = holdRules.hide,
    watch = g.players.filter((q) => q.team !== p.team && standing(q)),
    spots: { x: number; z: number; seen: number }[] = [];
  for (const step of steps)
    for (const dz of aside) {
      const x = at.x + back * step,
        z = at.z + dz;
      if (Math.abs(x) > half || Math.abs(z) > deep) continue;
      const head = { x, y: groundHeight(x, z, g.map) + 1.5, z };
      let seen = 0;
      for (const q of watch) {
        const away = Math.hypot(q.x - x, q.z - z);
        if (away < clear) seen += watch.length;
        else if (g.collision.ray({ x: q.x, y: (q.y ?? 0) + 1.6, z: q.z }, head) > 0.99) seen++;
      }
      spots.push({ x, z, seen });
      // Out of everybody's sight, and nearer his own place than any still to try.
      if (!seen) return [{ x, z }, ...spots.sort((a, b) => a.seen - b.seen)];
    }
  // Sorting keeps the order of equals, so the nearest to his place wins.
  return spots.sort((a, b) => a.seen - b.seen);
}

/** Every attacker off the field: how a run starts, and how the last of a wave run. */
function sendAway(p: Soldier) {
  p.hp = 0;
  p.downed = null;
  p.away = true;
  p.path = [];
  p.mode = "Respawn";
}
export function clearAttack(g: Game) {
  for (const p of attackers(g)) sendAway(p);
}

function restore(g: Game) {
  for (const p of g.players) {
    if (p.team === g.offensive!.attacker) continue;
    if (p.hp <= 0) p.respawnAt = Math.min(p.respawnAt, g.tick + 30 + p.teamIndex * holdRules.stepTicks);
  }
}

function beginBuild(g: Game, h: HoldState) {
  h.phase = "build";
  h.since = g.tick;
  h.until = g.tick + holdRules.buildTicks;
  h.ready = [];
  h.fewSince = undefined;
  g.emit({ type: "hold", phase: "build", wave: h.wave, until: h.until });
}
function beginWave(g: Game, h: HoldState) {
  h.phase = "wave";
  h.since = g.tick;
  h.men = h.toCome = waveMen(h.wave, g.humanPlayerIds.length);
  h.groupAt = g.tick;
  h.ready = [];
  for (const p of attackers(g)) if (p.hp <= 0) p.respawnAt = g.tick;
  g.emit({ type: "hold", phase: "wave", wave: h.wave, men: h.men });
}

/** A player calls for the wave early, or takes it back. */
export function callWave(g: Game, p: Soldier) {
  const h = g.hold;
  if (h?.phase !== "build") return;
  h.ready = h.ready.includes(p.id) ? h.ready.filter((id) => id !== p.id) : [...h.ready, p.id];
}

/** Runs once a tick; returns the winner when the last wave is beaten. */
export function advanceHold(g: Game): Team | undefined {
  const h = g.hold,
    o = g.offensive;
  if (!h || !o || g.phase !== "playing") return undefined;
  // A player's first stores, whenever he joins.
  for (const id of g.humanPlayerIds) h.stores[id] ??= storesShare(workRules.start, g.humanPlayerIds.length);
  if (o.phase > 0 && o.since === g.tick) abandonGuns(g, o.phase - 1);
  advanceWaves(g);
  advanceWorks(g);
  if (aidPostStands(g))
    for (const p of g.players)
      if (p.hp <= 0 && p.team === o.defender && p.lastDeath)
        p.respawnAt = Math.min(p.respawnAt, p.lastDeath.tick + Math.round(holdRules.respawnSeconds * 30 * workRules.aidRespawn));
  if (h.phase === "build") {
    const players = g.humanPlayerIds.length;
    if (g.tick >= h.until || (players > 0 && g.humanPlayerIds.every((id) => h.ready.includes(id)))) beginWave(g, h);
    return undefined;
  }
  // This group is up: the next waits its turn.
  if (g.tick > h.groupAt + g.map.hold!.attackers * holdRules.stepTicks) h.groupAt += holdRules.groupTicks;
  const left = holdLeft(g);
  if (left > holdRules.stragglers) h.fewSince = undefined;
  else if (left) {
    h.fewSince ??= g.tick;
    const few = g.tick - h.fewSince;
    if (few >= holdRules.markTicks && g.tick % 30 === 0)
      for (const p of attackers(g)) if (standing(p)) p.marked = { tick: g.tick, team: o.defender };
    if (few < holdRules.fleeTicks) return undefined;
    for (const p of attackers(g)) if (standing(p)) sendAway(p);
  }
  if (left && h.fewSince === undefined) return undefined;
  // The wounded of a beaten wave are past fighting.
  for (const p of attackers(g)) if (p.downed) g.finishDowned(p, "bled");
  g.emit({ type: "hold", phase: "beaten", wave: h.wave });
  if (h.wave >= h.waves) return o.defender;
  h.wave++;
  restore(g);
  refitWorks(g);
  bringStores(g, workRules.perWave);
  beginBuild(g, h);
  return undefined;
}
