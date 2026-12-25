// What a side's one strike a minute is for.
//
// Artillery opens the way for infantry, so the commander keeps the guns for
// the flag its squads are about to go in on, and lets them go just before:
// the attack is close enough to follow the last shell onto the flag, and not
// yet so close that it stands under the first. While an attack is on its way
// the guns wait for it (`gunsHeld`), and nothing else is worth the strike.
// With no attack coming, the game may spend it on a target of its own choosing
// (src/bot-guns.ts: a bunch of enemies, then a tank).
//
// The commander has no eyes of its own: a soldier of the attack who can see
// the flag makes the call, under the rules a player calls under.
import type { AiSoldier, AiSquad, AiWorld, Side } from "./world";
import { dist, type Vec } from "../engine/vec";
import { believedNear, believedStrength } from "./picture";

export const gunRules = {
  // An attack is about to go in once this many of its soldiers are within
  // `close` of the flag; on a small side, this share of its living men.
  men: 6,
  share: 0.3,
  close: 55,
  // Soldiers within this of it are on their way, and the guns are held for them
  coming: 110,
  // for this long at most after they are ready.
  holdTicks: 45 * 30,
  // At least this much enemy strength believed on a flag to be worth shells.
  defended: 1.5,
  // Enemies this near a flag count as on it.
  onFlag: 18,
  // Shells for this much strength on a flag, or a strongpoint, whatever the ground before it.
  crowd: 5,
  // Smoke when the attack has at least this much open ground to cross, metres,
  // laid this far short of the flag, between it and the attack.
  open: 24,
  smokeShort: 12,
  // How finely that ground is looked at.
  sample: 6,
  // The set piece: men who go in together go behind their own shells.
  // The shells fall this far in front of the flag, where its defenders lie, or
  // on the enemies believed within `line` of that spot.
  lineShort: 7,
  line: 16,
  // The men set off so long before the last shell that, at this many metres a
  // second, they are `inside` metres from the flag as it lands: called shells
  // don't hurt the caller's own side, and those under them stay down for a while.
  run: 5.5,
  inside: 9,
  // A soldier with sight of the spot makes the call; if none has in this long,
  // it is made off the map, with the wider circle a player's has.
  sightedTicks: 30,
};

export interface GunOrder {
  kind: "shells" | "smoke";
  flag: number;
  at: Vec;
}

const fit = (q: AiSoldier) => q.hp > 0 && !q.downed;

// Whether an objective is the enemy's to defend and a side's to take now.
const toTake = (g: AiWorld, team: Side, i: number) => {
  const s = g.ai.objectives(team)[i];
  return !!s && !!s.owner && s.owner !== team && g.ai.objectiveOpen(i);
};

// How many a side needs near a flag for it to be an attack.
export function attackSize(g: AiWorld, team: Side) {
  let n = 0;
  for (const q of g.players) if (q.team === team && fit(q)) n++;
  return Math.max(1, Math.min(gunRules.men, Math.ceil(n * gunRules.share)));
}

// A side's soldiers bound for a flag and within `reach` of it.
function bound(g: AiWorld, team: Side, flag: number, reach: number) {
  const at = g.sectors[flag];
  return g.players.filter((q) => q.team === team && fit(q) && q.objective === flag && dist(q, at) < reach);
}

// Whether an attack is on its way that the guns should wait for.
export function gunsHeld(g: AiWorld, team: Side): boolean {
  if (g.tick >= g.artillery.readyAt[team] + gunRules.holdTicks) return false;
  if (g.picture?.sides[team]?.board?.storm?.stage === "gather") return true;
  const size = attackSize(g, team);
  return g.sectors.some((_, i) => toTake(g, team, i) && bound(g, team, i, gunRules.coming).length >= size);
}

// Metres of the straight way from `from` to the flag that lie in plain sight of it.
function openGround(g: AiWorld, from: Vec, flag: Vec) {
  const far = dist(from, flag),
    steps = Math.floor(far / gunRules.sample);
  let open = 0;
  for (let i = 1; i <= steps; i++) {
    const t = (i * gunRules.sample) / far;
    if (g.ai.inSight(flag, { x: flag.x + (from.x - flag.x) * t, z: flag.z + (from.z - flag.z) * t })) open += gunRules.sample;
  }
  return open;
}

/** How long before the end of a fire mission men this far from the flag set off to come in with its last shell. */
export const followTicks = (metres: number) => Math.round((Math.max(0, metres - gunRules.inside) / gunRules.run) * 30);

/** Where shells break a flag's defence for men who come from `from`: on the line in front of it. */
export function lineTarget(g: AiWorld, team: Side, flag: Vec, from: Vec): Vec {
  const d = Math.max(1, dist(from, flag)),
    short = {
      x: flag.x + ((from.x - flag.x) / d) * gunRules.lineShort,
      z: flag.z + ((from.z - flag.z) / d) * gunRules.lineShort,
    };
  const seen = believedNear(g, team, short, gunRules.line);
  if (seen.length < 3) return short;
  return { x: seen.reduce((n, b) => n + b.x, 0) / seen.length, z: seen.reduce((n, b) => n + b.z, 0) / seen.length };
}

/** The call for a set piece: by sight at first, and off the map once `waited` is long enough. Null when he can't make it. */
export function setPieceCall(g: AiWorld, p: AiSoldier, at: Vec, waited: number): (Vec & { area?: boolean }) | null {
  if (!g.ai.fireMissionRefused(p, at)) return at;
  const off = { ...at, area: true };
  return waited >= gunRules.sightedTicks && !g.ai.fireMissionRefused(p, off) ? off : null;
}

// What this soldier should call for his squad's attack now, or null.
export function gunOrder(g: AiWorld, p: AiSoldier, squad: AiSquad | undefined): GunOrder | null {
  const team = p.team,
    flag = p.objective;
  if (g.tick < g.artillery.readyAt[team] || squad?.reserve || !toTake(g, team, flag)) return null;
  // A storm calls its own (src/ai/storm.ts).
  if (g.picture?.sides[team]?.board?.storm?.flag === flag) return null;
  // Men are standing on a wave's line: the strike is theirs (src/ai/wave.ts).
  const wave = g.picture?.sides[team]?.board?.waves?.forming;
  if (wave?.flag === flag && wave.waiting >= 0) return null;
  const at = g.sectors[flag];
  if (dist(p, at) >= gunRules.close) return null;
  const danger = g.ai.fireMissionDanger;
  const attack = bound(g, team, flag, gunRules.close);
  if (attack.length < attackSize(g, team)) return null;
  // Never onto his own men.
  if (g.players.some((q) => q.team === team && q.hp > 0 && dist(q, at) < danger)) return null;
  const side = g.picture?.sides[team];
  const foe = side ? believedStrength(side, g.tick, at, gunRules.onFlag) : 0;
  const strong = g.ai.strongpoint(at, gunRules.onFlag);
  if (foe < gunRules.defended && !strong) return null;
  const middle = {
    x: attack.reduce((n, q) => n + q.x, 0) / attack.length,
    z: attack.reduce((n, q) => n + q.z, 0) / attack.length,
  };
  if (foe < gunRules.crowd && !strong && openGround(g, middle, at) >= gunRules.open) {
    const d = dist(middle, at);
    const screen = {
      x: at.x + ((middle.x - at.x) / d) * gunRules.smokeShort,
      z: at.z + ((middle.z - at.z) / d) * gunRules.smokeShort,
    };
    if (!g.ai.fireMissionRefused(p, screen)) return { kind: "smoke", flag, at: screen };
  }
  // Onto the men believed on the flag, or the flag itself.
  const near = believedNear(g, team, at, gunRules.onFlag);
  const target = near.length
    ? { x: near.reduce((n, b) => n + b.x, 0) / near.length, z: near.reduce((n, b) => n + b.z, 0) / near.length }
    : { x: at.x, z: at.z };
  for (const spot of [target, { x: at.x, z: at.z }]) if (!g.ai.fireMissionRefused(p, spot)) return { kind: "shells", flag, at: spot };
  return null;
}
