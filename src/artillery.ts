import { burstShrapnel, burstSmokeShell, shrapnelCone, shrapnelFuse, shrapnelRules, type ShellKind } from "./shell-kinds";
import { auditArtilleryCall } from "./artillery-audit";
import { eyeHeightOf } from "./crouch";
import { carriedFlag } from "./ctf";
import { smokeBlocks } from "./smoke";
import { spawnLineDistance } from "./spawn-front";
import { teamSpawn } from "./offensive";
import { observationPosts, opRules, postAt } from "./observation-posts";
import { deadGround, shellProfileFor } from "./naval-gunfire";
import { hillHeight, beyondPlayArea, blocked, dist, groundHeight, playArea, walkSegment, walkWork, type MapDefinition } from "./map";
import type { Vec, V3 } from "./engine/vec";
import type { Game } from "./simulation";
import { safeBotDestination } from "./bot-aim";
import { pathfind } from "./navigation";
import type { Soldier, Team } from "./sim-types";
import { idle, type Command } from "./command";
import {
  artilleryExplosionProfile,
  ambientArtilleryExplosionProfile,
  boundaryArtilleryExplosionProfile,
  barrageExplosionProfile,
  type ExplosionProfile,
} from "./destruction";
import { artillerySector } from "./artillery-sectors";
import { sightLimit } from "./night";
import { cloudExposure } from "./gas";
import { botWorkRules } from "./ai/scheduler";
import { searchWork } from "./engine/nav/search";
import { battlePerformance } from "./engine/battle-performance";
import type { OpeningShelling } from "./opening-shelling";
import type { FirePlan } from "./fire-plan-shells";

export const ambientArtilleryRules = {
  // A stray every 15-35 s (was 8-22 s): background, not a second fire mission.
  minInterval: 15 * 30,
  maxInterval: 35 * 30,
  edgeMargin: 8,
  spawnClearance: 34,
  // Beyond a stray shell's 18 m reach of the line a side spreads along to deploy.
  spawnLineClearance: 20,
};
const shellsPerBarrage = 8;
const barrageDuration = 4 * 30;
const shellHeight = 35;
const shellApproach = 12;
const shellGravity = 10;
// The pull on a shell over its last drop (for presentation that follows it).
export const shellDrop = { gravity: shellGravity };
export const artilleryRules = {
  // High-explosive shells that burst in one tick; the rest land a tick later
  // where they struck. Each burst digs a crater and breaks cover (15-55 ms
  // on Spring Offensive), and a bombardment landing six in one tick stalled
  // the server 100-300 ms (2026-12-09). A tick is 33 ms: nobody sees it.
  burstsPerTick: 1,
  initialDelay: 10 * 30,
  // One called strike (HE or gas) per side a minute, from the call (Cody
  // 2026-12-13: 30 s filled the sky). A side never has two in the air.
  cooldown: 60 * 30,
  // From the call to the first burst: the guns' reaction and a real shell's
  // flight (6-9 s from the batteries behind the line), the field telephone's
  // ring, the report of the guns and the shells' rush on the way in.
  warning: 7 * 30,
  shellCount: shellsPerBarrage,
  barrageDuration,
  interval: barrageDuration / (shellsPerBarrage - 1),
  // 1.5x the old 24-tick drop: shells fall faster, impacts stay on schedule.
  flightTicks: 16,
  // Shells land within this distance of the aim point (1.5x the old 14 m).
  scatterRadius: 21,
  dangerRadius: 21 + artilleryExplosionProfile.radius,
  minRange: 15,
  // Tactical-map calls and bot spotters: ground within 70 m of the caller.
  maxRange: 70,
  // Through field glasses a player calls fire on any ground he can see this
  // far off (src/field-glasses.ts).
  spotRange: 300,
};
// Ranging fire (field glasses): a single round shows where the battery's
// lay is off, and each round on the same mark takes most of that error out
// before the observer fires for effect. Rounds cost nothing from the charge;
// fire for effect spends it, as any call does.
export const rangingRules = {
  // Ranging rounds a battery gives before it fires for effect.
  rounds: 3,
  // How far off the battery lands an unranged call, at most (metres).
  error: 12,
  // What is left of the error after the observer corrects on a round he
  // saw land, and a little new error from the guns themselves.
  keep: 0.4,
  settle: 1.5,
  // A new mark within this of the last is a correction; farther is a new target.
  sameTarget: 30,
  // The battery forgets its corrections this long after the last round.
  forget: 45 * 30,
  // The round's flight from the call: shorter than a fire mission's warning.
  warning: 6 * 30,
  // A bot spotter's call: one ranging round up to `error` off the mark lands
  // first, and the salvo follows this long after it, the time a player would
  // take to see the burst and call fire for effect, whose shells take a
  // fire mission's warning to arrive. Bots don't range themselves.
  botLead: 7 * 30,
};
// Jitter interior arrivals, anchoring the first/last shell to the same window.
// A local random stream keeps timing from consuming combat/scatter randomness.
export function barrageOffsets(seed: number): number[] {
  const offsets = Array.from({ length: shellsPerBarrage }, (_, i) => {
    const nominal = Math.round(i * artilleryRules.interval);
    if (i === 0 || i === shellsPerBarrage - 1) return nominal;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return nominal + Math.floor((seed / 4294967296) * 11) - 5;
  });
  const gaps = offsets.slice(1).map((n, i) => n - offsets[i]);
  // Avoid a rare draw that still sounds almost evenly spaced.
  if (Math.max(...gaps) - Math.min(...gaps) < 8) {
    offsets[2] = Math.round(2 * artilleryRules.interval) - 5;
    offsets[3] = Math.round(3 * artilleryRules.interval) + 5;
  }
  return offsets;
}
export interface FireMission {
  id: number;
  actor: number;
  team: Team;
  target: Vec;
  calledAt: number;
  firstImpactAt: number;
  endsAt: number;
  launched: number;
  impacts: Vec[];
  impactOffsets: number[];
  uncertainty?: number;
  dangerRadius?: number;
  // A single ranging round (rangingRules), not a fire mission.
  ranging?: true;
  // Shrapnel or smoke; high explosive when absent (src/shell-kinds.ts).
  shell?: ShellKind;
  // A bot's call: impacts[0] is a ranging round (high explosive) ahead of the
  // salvo (rangingRules.botLead).
  sighter?: true;
}
// What a side's battery has learned from ranging rounds on its observer's mark.
export interface Spotting {
  actor: number;
  // The last ground marked, and how far off the battery lays onto it now.
  aim: Vec;
  error: Vec;
  // Ranging rounds fired since the last fire for effect.
  rounds: number;
  // The tick of the last ranging call, and where its round burst once it has.
  at: number;
  burst?: Vec;
}
export interface ArtilleryShell extends V3 {
  ambient?: boolean;
  // A gas shell: the cloud it bursts into instead of exploding.
  gas?: number;
  boundary?: boolean;
  // A zero-hour bombardment or creeping barrage shell (src/zero-hour.ts).
  barrage?: "bombard" | "creep" | "box";
  // Struck last tick and held there (artilleryRules.burstsPerTick): it bursts
  // where it is before anything else moves it.
  held?: true;
  // Shrapnel or smoke (src/shell-kinds.ts); high explosive when absent.
  kind?: ShellKind;
  id: number;
  mission: number;
  actor: number;
  team: Team;
  vx: number;
  vy: number;
  vz: number;
  bornAt: number;
}
export interface ArtilleryState {
  enabled: boolean;
  ambient: { enabled: boolean; seed: number; nextAt: number };
  readyAt: Record<Team, number>;
  missions: FireMission[];
  shells: ArtilleryShell[];
  missionSequence: number;
  shellSequence: number;
  reports: { mission: number; at: Vec; tick: number; barrage?: boolean }[];
  // Boundary salvo shells waiting for their launch tick.
  boundary?: { mission: number; launchAt: number; target: Vec }[];
  // The shelling of both lines while the match intro plays (src/opening-shelling.ts).
  opening?: OpeningShelling;
  // Ranging fire per side (rangingRules); absent until a side ranges.
  spotting?: Partial<Record<Team, Spotting>>;
  // SOS boxes and lifting barrages being fired (src/fire-plans.ts).
  plans?: FirePlan[];
}
export interface ArtilleryEvade {
  mission: number;
  until: number;
  destination: Vec;
  checkedAt: number;
  lastPosition: Vec;
}
export function createArtilleryState(seed = 12345, ambientEnabled = false): ArtilleryState {
  const ambient = {
    enabled: ambientEnabled,
    seed: (seed ^ 0x51a7e11) >>> 0,
    nextAt: 0,
  };
  ambient.nextAt = ambientGap(ambient);
  return {
    ambient,
    enabled: true,
    readyAt: {
      blue: artilleryRules.initialDelay,
      red: artilleryRules.initialDelay,
    },
    missions: [],
    shells: [],
    missionSequence: 0,
    shellSequence: 0,
    reports: [],
    boundary: [],
  };
}
// A snapshot-owned stream keeps stray timing/placement independent of combat RNG.
function ambientRandom(state: { seed: number }): number {
  state.seed = (Math.imul(state.seed, 1664525) + 1013904223) >>> 0;
  return state.seed / 4294967296;
}
function ambientGap(state: ArtilleryState["ambient"]): number {
  return (
    ambientArtilleryRules.minInterval +
    Math.floor(ambientRandom(state) * (ambientArtilleryRules.maxInterval - ambientArtilleryRules.minInterval + 1))
  );
}
// Where a shell starts its final 16-tick drop onto `target`, and how fast:
// 35 m above the surface it falls on, 12 m out on the firing side.
export function shellStart(g: Game, target: Vec, team: Team) {
  const side = team === "blue" ? -1 : 1;
  const floor = groundHeight(target.x, target.z, g.map);
  const above = { ...target, y: floor + 50 },
    below = { ...target, y: floor + 0.025 };
  const surface = above.y + (below.y - above.y) * g.collision.ray(above, below);
  const flightSeconds = artilleryRules.flightTicks / 30;
  return {
    x: target.x + side * shellApproach,
    y: surface + shellHeight,
    z: target.z,
    vx: (-side * shellApproach) / flightSeconds,
    vy: -shellHeight / flightSeconds + (shellGravity * flightSeconds) / 2,
    vz: 0,
  };
}
export function launchShell(
  g: Game,
  target: Vec,
  mission: number,
  actor: number,
  team: Team,
  ambient = false,
  boundary = false,
  gas?: number,
  barrage?: ArtilleryShell["barrage"],
  kind?: ShellKind,
) {
  const shell: ArtilleryShell = {
    id: ++g.artillery.shellSequence,
    mission,
    actor,
    team,
    ...(ambient ? { ambient: true } : {}),
    ...(boundary ? { boundary: true } : {}),
    ...(gas !== undefined ? { gas } : {}),
    ...(barrage ? { barrage } : {}),
    ...(kind ? { kind } : {}),
    ...shellStart(g, target, team),
    bornAt: g.tick,
  };
  g.artillery.shells.push(shell);
  g.emit({
    type: "artilleryLaunch",
    actor,
    mission,
    shell: shell.id,
    ...(ambient ? { ambient: true } : {}),
    from: { x: shell.x, y: shell.y, z: shell.z },
  });
}
// Where the next stray shell will fall and whose it is, drawn from the
// stream after the gap to it. Bounded rejection sampling over authored spawn
// positions only, never live targets, so it can be read ahead of time.
function ambientPick(g: Game, state: { seed: number }): { target: Vec; team: Team } | null {
  for (let i = 0; i < 64; i++) {
    const target = {
      x: (ambientRandom(state) - 0.5) * (playArea(g.map).width - ambientArtilleryRules.edgeMargin * 2),
      z: (ambientRandom(state) - 0.5) * (playArea(g.map).depth - ambientArtilleryRules.edgeMargin * 2),
    };
    if (
      Object.values(g.map.spawn).some((s) => dist(s, target) < ambientArtilleryRules.spawnClearance) ||
      (["blue", "red"] as const).some(
        (team) => spawnLineDistance(g.map, team, target, teamSpawn(g, team)) < ambientArtilleryRules.spawnLineClearance,
      )
    )
      continue;
    const team: Team = ambientRandom(state) < 0.5 ? "blue" : "red";
    // A stray into ground the fleet cannot reach comes from the other side.
    return { target, team: deadGround(g.map, team, target) ? (team === "blue" ? "red" : "blue") : team };
  }
  return null;
}
// Presentation: the stray shell due next, read from a copy of the stream so
// the match itself is untouched. Its final drop starts at `tick`.
export function nextAmbientShell(g: Game): { tick: number; target: Vec; team: Team } | null {
  const state = g.artillery.ambient;
  if (!g.artillery.enabled || !state.enabled) return null;
  const copy = { seed: state.seed };
  ambientRandom(copy);
  const pick = ambientPick(g, copy);
  return pick && { tick: state.nextAt, ...pick };
}
function advanceAmbient(g: Game) {
  const state = g.artillery.ambient;
  if (g.phase !== "playing" || !g.artillery.enabled || !state.enabled || g.tick < state.nextAt) return;
  state.nextAt = g.tick + ambientGap(state);
  const pick = ambientPick(g, state);
  if (pick) launchShell(g, pick.target, ++g.artillery.missionSequence, -1, pick.team, true);
}
export function teamHasHuman(g: Game, p: Soldier): boolean {
  return g.players.some((q) => q.team === p.team && g.humanPlayerIds.includes(q.id));
}
export function artilleryTargetReason(g: Game, p: Soldier, target: Vec & { area?: boolean; ranging?: boolean }): string | null {
  if (!g.artillery.enabled || g.phase !== "playing") return "Artillery unavailable";
  if (teamHasHuman(g, p) && !g.humanPlayerIds.includes(p.id)) return "Artillery is reserved for your team's human player";
  if (target.area && !g.humanPlayerIds.includes(p.id)) return "Tactical map calls require a human soldier";
  if (p.hp <= 0) return "Redeploy before calling artillery";
  if (target.ranging && target.area) return "Range from the field glasses";
  if (!target.area && (p.mantle || p.hop || p.fall)) return "Stand on solid ground to spot";
  if (!Number.isFinite(target.x) || !Number.isFinite(target.z)) return "Choose a target";
  if (target.area && (Math.abs(target.x) > playArea(g.map).width / 2 || Math.abs(target.z) > playArea(g.map).depth / 2))
    return "Choose a sector on the map";
  if (target.area) target = { ...artillerySector(g.map, target), area: true };
  if (!target.area && g.map.terrain && p.y - hillHeight(p.x, p.z, g.map) + eyeHeightOf(p) < g.map.terrain.bankHeight + 0.04)
    return "Use a firing step to spot over the parapet";
  const range = dist(p, target),
    reach = artilleryReach(g, p, target);
  if (range < artilleryRules.minRange || range > reach) return `Mark ground ${artilleryRules.minRange}–${reach} m away`;
  const margin = target.area ? 1 : artilleryRules.scatterRadius + 1;
  if (Math.abs(target.x) > playArea(g.map).width / 2 - margin || Math.abs(target.z) > playArea(g.map).depth / 2 - margin)
    return "Target too close to the map boundary";
  const from = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
  const to = {
    ...target,
    y: Math.max(
      groundHeight(target.x, target.z, g.map) + 0.15,
      (g.map.terrain?.bankHeight ?? 0) + hillHeight(target.x, target.z, g.map) + 0.1,
    ),
  };
  if (!target.area && (smokeBlocks(g, from, to) || g.collision.ray(from, to) < 0.995)) return "No clear view of that area";
  if (deadGround(g.map, p.team, target)) return "Dead ground: the ships' guns can't reach it";
  if (g.tick < g.artillery.readyAt[p.team]) return "Artillery is reloading";
  if (
    g.artillery.missions.some((m) => m.team === p.team) ||
    g.gas.clouds.some((c) => c.team === p.team && g.tick < c.landAt) ||
    (g.artillery.plans ?? []).some((pl) => pl.team === p.team && g.tick < pl.end)
  )
    return g.artillery.missions.some((m) => m.team === p.team && m.ranging) ? "Ranging round in the air" : "Fire mission already active";
  if (target.ranging && rangingLeft(g, p.team) <= 0) return "No ranging rounds left: fire for effect";
  return null;
}
// How far off a call may fall: through field glasses (a player's own call on
// ground he marks, not a map sector) anything in sight to spotRange.
export function artilleryReach(g: Game, p: Soldier, target: { area?: boolean }) {
  // From an observation post the glasses, and a bot spotter's eye, see farther.
  const post = !target.area && observerPost(g, p);
  if (!target.area && g.humanPlayerIds.includes(p.id)) return post ? opRules.spotRange : artilleryRules.spotRange;
  return post ? opRules.botReach : artilleryRules.maxRange;
}
// A side's observation posts as it deploys now (src/observation-posts.ts).
export function sidePosts(g: Pick<Game, "map" | "offensive">, team: Team) {
  return observationPosts(g.map, team, teamSpawn(g, team), teamSpawn(g, team === "blue" ? "red" : "blue"));
}
// The post a soldier calls from, if he stands at one of his side's.
export function observerPost(g: Game, p: Soldier) {
  return g.artillery.enabled ? postAt(sidePosts(g, p.team), p) : undefined;
}
export function rangingLeft(g: Game, team: Team) {
  return rangingRules.rounds - (g.artillery.spotting?.[team]?.rounds ?? 0);
}
// The battery has a round's fall to correct from on this mark.
export function rangedOn(g: Game, team: Team, target: Vec) {
  const s = g.artillery.spotting?.[team];
  return !!s?.burst && g.tick - s.at < rangingRules.forget && dist(s.aim, target) < rangingRules.sameTarget;
}
// How far off the battery lays onto a mark the observer sees: what was left
// after his correction on the last round, or a fresh error on a new target.
// From an observation post (`post`) he sees the fall of shot better: the
// error he leaves, and the battery's fresh one, shrink to opRules.lay.
function layError(g: Game, team: Team, target: Vec, post = false): Vec {
  const s = g.artillery.spotting?.[team];
  const ranged = s && rangedOn(g, team, target);
  const k = post ? opRules.lay : 1;
  const angle = g.random() * Math.PI * 2,
    radius = Math.sqrt(g.random()) * (ranged ? rangingRules.settle : rangingRules.error) * k;
  return {
    x: (ranged ? s.error.x * rangingRules.keep * k : 0) + Math.cos(angle) * radius,
    z: (ranged ? s.error.z * rangingRules.keep * k : 0) + Math.sin(angle) * radius,
  };
}
// Expected miss of a glasses call on `target` now (for the map circle and HUD).
export function layUncertainty(g: Game, team: Team, target: Vec, post = false) {
  const s = g.artillery.spotting?.[team];
  const k = post ? opRules.lay : 1;
  return s && rangedOn(g, team, target)
    ? (Math.hypot(s.error.x, s.error.z) * rangingRules.keep + rangingRules.settle) * k
    : rangingRules.error * k;
}
// A call on ground in sight: the error the battery lays with, spending what
// it learned from ranging (a fire for effect clears it).
export function observedLay(g: Game, p: Soldier, target: Vec): Vec {
  return layError(g, p.team, target, !!observerPost(g, p));
}
function clampToArea(g: Game, v: Vec, margin = 1): Vec {
  const area = playArea(g.map);
  return {
    x: Math.max(-area.width / 2 + margin, Math.min(area.width / 2 - margin, v.x)),
    z: Math.max(-area.depth / 2 + margin, Math.min(area.depth / 2 - margin, v.z)),
  };
}
// One round onto the mark, so the observer sees where the battery lays.
function rangingRound(g: Game, p: Soldier, target: Vec) {
  const error = layError(g, p.team, target, !!observerPost(g, p)),
    impact = clampToArea(g, { x: target.x + error.x, z: target.z + error.z });
  const prior = g.artillery.spotting?.[p.team];
  const mission: FireMission = {
    id: ++g.artillery.missionSequence,
    actor: p.id,
    team: p.team,
    target: { x: target.x, z: target.z },
    uncertainty: Math.hypot(error.x, error.z),
    dangerRadius: shellProfileFor(g.map, p.team).radius + Math.hypot(error.x, error.z) + 2,
    calledAt: g.tick,
    firstImpactAt: g.tick + rangingRules.warning,
    endsAt: g.tick + rangingRules.warning + 30,
    launched: 0,
    impacts: [impact],
    impactOffsets: [0],
    ranging: true,
  };
  (g.artillery.spotting ??= {})[p.team] = {
    actor: p.id,
    aim: { x: target.x, z: target.z },
    error,
    rounds: (prior?.rounds ?? 0) + 1,
    at: g.tick,
  };
  g.artillery.missions.push(mission);
  p.protectedUntil = 0;
  g.emit({
    type: "artilleryCall",
    actor: p.id,
    team: p.team,
    mission: mission.id,
    target: { x: target.x, z: target.z },
    firstImpactAt: mission.firstImpactAt,
    endsAt: mission.endsAt,
    radius: mission.dangerRadius!,
    uncertainty: mission.uncertainty,
    ranging: true,
  });
  return true;
}
// How far a tactical map call's salvo centre may drift, by whether the caller
// can see the sector. Coarser than an unranged call through the glasses
// (rangingRules.error) since 2026-12-19: the map is the blind call, and the
// glasses with ranging are the way to put shells close.
export const mapCallRules = { observed: 12, blind: 16 };
export function artilleryUncertainty(g: Game, p: Soldier, target: Vec): number {
  const from = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
  const to = {
    ...target,
    y: Math.max(
      groundHeight(target.x, target.z, g.map) + 0.15,
      (g.map.terrain?.bankHeight ?? 0) + hillHeight(target.x, target.z, g.map) + 0.1,
    ),
  };
  return (g.map.terrain && from.y - hillHeight(p.x, p.z, g.map) < g.map.terrain.bankHeight + 0.04) ||
    smokeBlocks(g, from, to) ||
    g.collision.ray(from, to) < 0.995
    ? mapCallRules.blind
    : mapCallRules.observed;
}
// A bot's fire mission gets the warning and the aim a player's ranging round
// gives: one high-explosive round up to rangingRules.error off the mark, then
// the salvo rangingRules.botLead later, laid as corrected from that burst. Drawn from the mission's own hash, not
// g.random(), so the battle's random stream is the same as without it.
function addSighter(g: Game, mission: FireMission, post = false) {
  const h = (salt: number) => ((Math.imul(mission.id ^ g.seed ^ Math.imul(salt, 2654435761), 2246822519) >>> 0) % 10007) / 10007;
  const angle = h(1) * Math.PI * 2,
    radius = (0.4 + 0.6 * Math.sqrt(h(2))) * rangingRules.error * (post ? opRules.lay : 1);
  const area = playArea(g.map);
  mission.impacts.unshift({
    x: Math.max(-area.width / 2 + 1, Math.min(area.width / 2 - 1, mission.target.x + Math.cos(angle) * radius)),
    z: Math.max(-area.depth / 2 + 1, Math.min(area.depth / 2 - 1, mission.target.z + Math.sin(angle) * radius)),
  });
  // The salvo is laid as a player's would be after one ranging round on that
  // burst: 40% of its error left (rangingRules.keep) and a little of the guns' own.
  const settle = Math.sqrt(h(3)) * rangingRules.settle,
    turn = h(4) * Math.PI * 2;
  const shift = {
    x: Math.cos(angle) * radius * rangingRules.keep + Math.cos(turn) * settle,
    z: Math.sin(angle) * radius * rangingRules.keep + Math.sin(turn) * settle,
  };
  for (const impact of mission.impacts.slice(1)) {
    impact.x = Math.max(-area.width / 2 + 1, Math.min(area.width / 2 - 1, impact.x + shift.x));
    impact.z = Math.max(-area.depth / 2 + 1, Math.min(area.depth / 2 - 1, impact.z + shift.z));
  }
  const error = Math.hypot(shift.x, shift.z);
  mission.uncertainty = (mission.uncertainty ?? 0) + error;
  mission.dangerRadius = (mission.dangerRadius ?? artilleryRules.dangerRadius) + error;
  mission.impactOffsets = [0, ...mission.impactOffsets.map((o) => o + rangingRules.botLead)];
  mission.endsAt += rangingRules.botLead;
  mission.sighter = true;
}
export function requestArtillery(g: Game, p: Soldier, target: Vec & { area?: boolean; ranging?: boolean; shell?: ShellKind }): boolean {
  if (artilleryTargetReason(g, p, target)) return false;
  const area = !!target.area;
  // Bots call by the old book: no ranging round, laid true on what they saw.
  // Only a player's own eye through the glasses carries a laying error.
  const human = g.humanPlayerIds.includes(p.id);
  if (!area && human && target.ranging) return rangingRound(g, p, target);
  const kind = target.shell;
  if (area) target = artillerySector(g.map, target);
  let center: Vec, uncertainty: number;
  if (area) {
    uncertainty = artilleryUncertainty(g, p, target);
    const angle = g.random() * Math.PI * 2;
    const drift = Math.sqrt(g.random()) * uncertainty;
    center = { x: target.x + Math.cos(angle) * drift, z: target.z + Math.sin(angle) * drift };
  } else if (!human) {
    uncertainty = 0;
    center = { x: target.x, z: target.z };
  } else {
    uncertainty = layUncertainty(g, p.team, target, !!observerPost(g, p));
    const error = layError(g, p.team, target, !!observerPost(g, p));
    center = { x: target.x + error.x, z: target.z + error.z };
  }
  if (g.artillery.spotting) delete g.artillery.spotting[p.team];
  const mission: FireMission = {
    id: ++g.artillery.missionSequence,
    actor: p.id,
    team: p.team,
    target: { x: target.x, z: target.z },
    uncertainty,
    dangerRadius: artilleryRules.dangerRadius + uncertainty + shellProfileFor(g.map, p.team).radius - artilleryExplosionProfile.radius,
    calledAt: g.tick,
    firstImpactAt: g.tick + artilleryRules.warning,
    endsAt: g.tick + artilleryRules.warning + artilleryRules.barrageDuration + 30,
    launched: 0,
    impacts: [],
    impactOffsets: barrageOffsets(g.seed ^ Math.imul(g.artillery.missionSequence, 83492791) ^ g.tick),
    ...(kind ? { shell: kind } : {}),
  };
  for (let i = 0; i < artilleryRules.shellCount; i++) {
    const angle = g.random() * Math.PI * 2,
      radius = Math.sqrt(g.random()) * artilleryRules.scatterRadius;
    mission.impacts.push({
      x: Math.max(-playArea(g.map).width / 2 + 1, Math.min(playArea(g.map).width / 2 - 1, center.x + Math.cos(angle) * radius)),
      z: Math.max(-playArea(g.map).depth / 2 + 1, Math.min(playArea(g.map).depth / 2 - 1, center.z + Math.sin(angle) * radius)),
    });
  }
  if (!human && !area) addSighter(g, mission, !!observerPost(g, p));
  auditArtilleryCall(g, p.team, target);
  g.artillery.readyAt[p.team] = g.tick + artilleryRules.cooldown;
  g.artillery.missions.push(mission);
  p.protectedUntil = 0;
  g.emit({
    type: "artilleryCall",
    actor: p.id,
    team: p.team,
    mission: mission.id,
    target: { x: target.x, z: target.z },
    firstImpactAt: mission.firstImpactAt,
    endsAt: mission.endsAt,
    radius: mission.dangerRadius!,
    uncertainty: mission.uncertainty,
    ...(kind ? { shell: kind } : {}),
  });
  return true;
}
// Queue a salvo on a soldier outside the play area. Each shell approaches from
// the nearer map edge, so it flies in over the dead zone.
export function boundarySalvo(g: Game, targets: Vec[], delays: number[]) {
  const mission = ++g.artillery.missionSequence;
  targets.forEach((target, i) => (g.artillery.boundary ??= []).push({ mission, launchAt: g.tick + (delays[i] ?? 0), target }));
}
export function advanceArtillery(g: Game) {
  advanceAmbient(g);
  if (g.artillery.boundary?.length)
    g.artillery.boundary = g.artillery.boundary.filter((s) => {
      if (g.tick < s.launchAt) return true;
      launchShell(g, s.target, s.mission, -1, s.target.x < 0 ? "blue" : "red", false, true);
      return false;
    });
  g.artillery.reports = (g.artillery.reports ?? []).filter((r) => g.tick - r.tick < 90);
  // A battery left ranging with no fire for effect stands down: its charge goes.
  for (const team of ["blue", "red"] as const) {
    const s = g.artillery.spotting?.[team];
    if (!s || g.tick - s.at < rangingRules.forget) continue;
    delete g.artillery.spotting![team];
    g.artillery.readyAt[team] = Math.max(g.artillery.readyAt[team], g.tick + artilleryRules.cooldown / 2);
  }
  for (const mission of g.artillery.missions) {
    while (
      mission.launched < mission.impacts.length &&
      g.tick >= mission.firstImpactAt - artilleryRules.flightTicks + mission.impactOffsets[mission.launched]
    ) {
      // A bot's ranging round is high explosive whatever the salvo fires.
      const sighter = mission.sighter && mission.launched === 0;
      const target = mission.impacts[mission.launched++];
      launchShell(
        g,
        target,
        mission.id,
        mission.actor,
        mission.team,
        false,
        false,
        undefined,
        undefined,
        sighter ? undefined : mission.shell,
      );
    }
  }
  const active: ArtilleryShell[] = [];
  let bursts = 0;
  for (const shell of g.artillery.shells) {
    if (shell.bornAt === g.tick) {
      active.push(shell);
      continue;
    }
    const from = { x: shell.x, y: shell.y, z: shell.z };
    const held = shell.held;
    const to = held
      ? from
      : {
          x: shell.x + shell.vx / 30,
          y: shell.y + shell.vy / 30 - shellGravity / (2 * 30 * 30),
          z: shell.z + shell.vz / 30,
        };
    if (!held) shell.vy -= shellGravity / 30;
    let fraction = held ? 0 : g.collision.ray(from, to);
    // A shrapnel shell's time fuse fires above the ground before it lands.
    if (!held && shell.kind === "shrapnel" && shell.vy < 0) {
      const fuse = shrapnelFuse(shell);
      const above = (t: number) =>
        from.y + (to.y - from.y) * t - groundHeight(from.x + (to.x - from.x) * t, from.z + (to.z - from.z) * t, g.map) - fuse;
      if (above(Math.min(1, fraction)) <= 0) {
        let low = 0,
          high = Math.min(1, fraction);
        if (above(0) <= 0) high = 0;
        else
          for (let i = 0; i < 10; i++) {
            const t = (low + high) / 2;
            if (above(t) <= 0) high = t;
            else low = t;
          }
        const at = { x: from.x + (to.x - from.x) * high, y: from.y + (to.y - from.y) * high, z: from.z + (to.z - from.z) * high };
        const cone = shrapnelCone(g.map, shell.team, at, shell);
        const hits = burstShrapnel(g, cone.at, cone.dir, shell.actor, shell.team);
        g.artillery.reports.push({ mission: shell.mission, at: { x: at.x, z: at.z }, tick: g.tick });
        g.emit({ type: "shrapnelBurst", actor: shell.actor, mission: shell.mission, shell: shell.id, at: cone.at, dir: cone.dir, hits });
        continue;
      }
    }
    // Ground crossing fallback handles short native-ray contact tolerances.
    if (!held && to.y <= groundHeight(to.x, to.z, g.map) + 0.025) {
      let low = 0,
        high = 1;
      for (let i = 0; i < 12; i++) {
        const t = (low + high) / 2;
        const x = from.x + (to.x - from.x) * t,
          y = from.y + (to.y - from.y) * t,
          z = from.z + (to.z - from.z) * t;
        if (y <= groundHeight(x, z, g.map) + 0.025) high = t;
        else low = t;
      }
      fraction = Math.min(fraction, high);
    }
    shell.x = from.x + (to.x - from.x) * fraction;
    shell.y = from.y + (to.y - from.y) * fraction;
    shell.z = from.z + (to.z - from.z) * fraction;
    if (fraction < 1 || to.y <= groundHeight(to.x, to.z, g.map) + 0.026 || g.tick - shell.bornAt >= 90) {
      const at = { x: shell.x, y: shell.y + 0.025, z: shell.z };
      if (shell.gas === undefined && !shell.kind && bursts >= artilleryRules.burstsPerTick) {
        // Held where it struck; it bursts there next tick.
        shell.held = true;
        active.push(shell);
        continue;
      }
      if (shell.kind === "smoke") {
        burstSmokeShell(g, at, shell.actor, shell.team, shell.id);
        g.emit({ type: "smokeShellImpact", actor: shell.actor, mission: shell.mission, shell: shell.id, at });
        continue;
      }
      if (shell.kind === "shrapnel") {
        // Fuse set too long for the ground it met: it bursts where it struck.
        const cone = shrapnelCone(g.map, shell.team, { ...at, y: at.y + 0.5 }, shell);
        const hits = burstShrapnel(g, cone.at, cone.dir, shell.actor, shell.team);
        g.artillery.reports.push({ mission: shell.mission, at: { x: at.x, z: at.z }, tick: g.tick });
        g.emit({ type: "shrapnelBurst", actor: shell.actor, mission: shell.mission, shell: shell.id, at: cone.at, dir: cone.dir, hits });
        continue;
      }
      if (shell.gas !== undefined) {
        // A small bursting charge cracks the case open: no blast, a jet of gas.
        g.gas.clouds.find((c) => c.id === shell.gas)?.bursts?.push({ x: at.x, y: at.y, z: at.z, tick: g.tick });
        g.emit({ type: "gasShellImpact", actor: shell.actor, cloud: shell.gas, shell: shell.id, at });
        continue;
      }
      const profile = shell.barrage
        ? barrageProfileFor(g.map)
        : shell.boundary
          ? boundaryArtilleryExplosionProfile
          : shell.ambient
            ? ambientArtilleryExplosionProfile
            : shellProfileFor(g.map, shell.team);
      bursts++;
      const hits = g.explode(
        at,
        shell.actor,
        // A barrage kills whoever walks into it, its own side included.
        shell.ambient || shell.boundary || shell.barrage ? null : shell.team,
        profile,
      );
      const spotting = g.artillery.spotting?.[shell.team];
      if (spotting && g.artillery.missions.some((m) => m.id === shell.mission && m.ranging)) spotting.burst = { x: at.x, z: at.z };
      g.artillery.reports.push({
        mission: shell.mission,
        at: { x: at.x, z: at.z },
        tick: g.tick,
        ...(shell.barrage ? { barrage: true } : {}),
      });
      g.emit({
        type: "artilleryImpact",
        actor: shell.actor,
        mission: shell.mission,
        shell: shell.id,
        at,
        radius: profile.radius,
        ...(shell.ambient ? { ambient: true } : {}),
        hits,
      });
    } else active.push(shell);
  }
  g.artillery.shells = active;
  g.artillery.missions = g.artillery.missions.filter((mission) => {
    if (g.tick < mission.endsAt || active.some((s) => s.mission === mission.id)) return true;
    g.emit({ type: "artilleryEnd", mission: mission.id });
    return false;
  });
}
// A zero-hour barrage shell's blast on this map (zeroHour.shellDamage).
export function barrageProfileFor(map: MapDefinition): ExplosionProfile {
  const damage = map.offensive?.zeroHour?.shellDamage;
  return damage === undefined ? barrageExplosionProfile : { ...barrageExplosionProfile, damage };
}
export function artilleryThreat(g: Game, p: Vec): FireMission | undefined {
  return g.artillery.missions.find((m) => dist(p, m.target) < (m.dangerRadius ?? artilleryRules.dangerRadius) + 2);
}
// React to real nearby flight/impacts, never a newly ordered mission's hidden zone.
// The attacker's own barrage is no surprise to its soldiers: they follow it
// on its timetable (src/zero-hour.ts) instead of running from it.
export function perceivedArtillery(g: Game, p: Vec, team?: Team): { id: number; at: Vec; endsAt: number } | undefined {
  const own = team !== undefined && team === g.offensive?.attacker;
  const shell = g.artillery.shells.find((s) => dist(s, p) < 22 && !(own && s.barrage));
  if (shell) return { id: shell.mission, at: shell, endsAt: g.tick + 90 };
  const report = (g.artillery.reports ?? []).find((r) => g.tick - r.tick < 60 && dist(p, r.at) < 24 && !(own && r.barrage));
  if (report) return { id: report.mission, at: report.at, endsAt: report.tick + 90 };
}
export function botArtilleryTarget(g: Game, p: Soldier): (Vec & { shell?: ShellKind }) | null {
  if (!g.artillery.enabled || g.tick < g.artillery.readyAt[p.team] || g.tick % 30 !== p.id % 30 || teamHasHuman(g, p)) return null;
  const reach = artilleryReach(g, p, {});
  // An enemy tank in reach is worth a fire mission on its own.
  const armour = g.tanks?.list.find(
    (t) =>
      t.team !== p.team &&
      t.state !== "wreck" &&
      dist(p, t) >= 35 &&
      dist(p, t) <= reach &&
      dist(p, t) < sightLimit(g, t) &&
      !artilleryTargetReason(g, p, t),
  );
  if (armour) return { x: armour.x, z: armour.z };
  // A spotter 35 m off and more can't pick out men lying flat: he calls fire
  // on those he can see standing or crouched (src/bot-contact.ts puts
  // halted soldiers down).
  // An enemy observer at work on a post is seen by his glinting glasses,
  // even lying flat, and is called on before anyone else.
  const watching = (q: Soldier) => !!q.command.observing && !!observerPost(g, q);
  const targets = g.players.filter(
    (q) =>
      q.hp > 0 &&
      q.tank === undefined &&
      q.team !== p.team &&
      (!q.prone || watching(q)) &&
      g.tick >= q.protectedUntil &&
      dist(p, q) >= 35 &&
      dist(p, q) <= reach,
  );
  targets.sort(
    (a, b) =>
      Number(watching(b)) - Number(watching(a)) ||
      g.players.filter((q) => q.hp > 0 && !q.prone && q.team !== p.team && dist(q, b) < 10).length -
        g.players.filter((q) => q.hp > 0 && !q.prone && q.team !== p.team && dist(q, a) < 10).length ||
      dist(p, a) - dist(p, b),
  );
  // At night a spotter must be able to see what it calls fire onto: lit by a
  // flare or a fire, or close. Darkness hides the rest (src/night.ts).
  const target = targets.find((target) => dist(p, target) < sightLimit(g, target) && !artilleryTargetReason(g, p, target));
  if (!target) return null;
  // Men with open sky over them get shrapnel; men under a bank or a roof, high explosive.
  const over = { x: target.x, y: target.y + shrapnelRules.height, z: target.z };
  const open = g.collision.ray(over, { x: target.x, y: target.y + 1, z: target.z }) >= 0.999;
  return open ? { x: target.x, z: target.z, shell: "shrapnel" } : { x: target.x, z: target.z };
}
// Planning a way out of a barrage. Every soldier under a fire mission hears
// it in the same tick, and each tried up to eight routes at once: on
// Gallipoli at 50 a side one such tick searched 37,000 route nodes (a soldier
// with no shelter in reach searched 7,000 alone; 2026-12-10), a stall of a
// third of a second. The side's scheduler now holds the work to unitsPerTick
// a tick (some 25 ms): past it a soldier takes cover a tick or two later,
// and one that has tried part of its shelters carries on with the rest.
// Nobody jumps the queue however long it has waited: a release after a
// fixed wait let forty soldiers caught together plan in one tick, 20,000
// units. Soldiers are served in the same order every tick, so each gets
// its turn; forty with no shelter in reach take about a second and a half.
// A shelter is only worth a route this many times its distance: one 24 m
// off that takes a 150 m walk round a terrace is no shelter, and finding
// that walk was the 7,000-node search.
export const evadePlanRules = { unitsPerTick: 2500, detour: 3 };
const evadePlans = new WeakMap<Soldier, { mission: number; tried: number; since: number }>();
export const evadeWork = () => searchWork.expanded + walkWork.samples / botWorkRules.samplesPerUnit;
export function evadeArtillery(g: Game, p: Soldier): Command | null {
  const threat = perceivedArtillery(g, p, p.team);
  if (!p.artilleryEvade && !threat) return null;
  if (p.artilleryEvade && g.tick >= p.artilleryEvade.until) {
    p.artilleryEvade = null;
    p.path = [];
    p.nextThink = g.tick;
    if (!threat) return null;
  }
  let plan = evadePlans.get(p);
  if (plan && (!threat || plan.mission !== threat.id)) {
    evadePlans.delete(p);
    plan = undefined;
  }
  const wanted =
    !!threat && (!p.artilleryEvade || (p.artilleryEvade.mission !== threat.id && dist(threat.at, p.artilleryEvade.destination) < 10));
  // The tick's planning is spent: wait.
  const busy = wanted && g.scheduler.used(g.tick, "evade") >= evadePlanRules.unitsPerTick;
  if (busy) {
    if (!plan) evadePlans.set(p, { mission: threat!.id, tried: 0, since: g.tick });
    battlePerformance.count("evadePlansDeferred");
    if (!p.artilleryEvade) return null;
  }
  if (wanted && !busy && threat) {
    const candidates: Vec[] = g.map.terrain?.firingPositions
      ? g.map.terrain.firingPositions
          .filter((s) => s.team === p.team)
          .map((s) => ({ x: s.x + (p.team === "blue" ? -2.5 : 2.5), z: s.z }))
          .concat(g.map.terrain.shelterBays?.filter((s) => s.team === p.team) ?? [])
      : Array.from({ length: 12 }, (_, i) => ({
          x: p.x + Math.sin((i * Math.PI) / 6) * 24,
          z: p.z + Math.cos((i * Math.PI) / 6) * 24,
        }));
    // Never run from a barrage into the dead zone beyond the boundary wire.
    const safe = candidates.filter(
      (v) =>
        beyondPlayArea(v.x, v.z, g.map) < -1.5 &&
        // Nor into a gas cloud.
        !cloudExposure(g, v, 2) &&
        !blocked(v.x, v.z, 0.6, g.map) &&
        (dist(v, threat!.at) >= 10 ||
          groundHeight(v.x, v.z, g.map) < groundHeight(p.x, p.z, g.map) - 0.3 ||
          g.collision.ray(
            {
              x: threat!.at.x,
              y: groundHeight(threat!.at.x, threat!.at.z, g.map) + 0.2,
              z: threat!.at.z,
            },
            { x: v.x, y: groundHeight(v.x, v.z, g.map) + 0.8, z: v.z },
          ) < 0.99),
    );
    safe.sort((a, b) => dist(p, a) - dist(p, b));
    let destination: Vec | undefined,
      route: Vec[] = [];
    const shelters = safe.slice(0, 8);
    let tried = plan?.tried ?? 0,
      stopped = false;
    for (; tried < shelters.length; tried++) {
      // Out of this tick's planning with shelters still to try: go on next tick.
      if (g.scheduler.used(g.tick, "evade") >= evadePlanRules.unitsPerTick) {
        stopped = true;
        break;
      }
      const candidate = shelters[tried];
      const before = evadeWork();
      const path = pathfind(p, candidate, g.map, true, undefined, Math.max(20, dist(p, candidate)) * evadePlanRules.detour);
      g.scheduler.charge(g.tick, "evade", evadeWork() - before);
      if (
        path.length &&
        // Written for a trench garrison, which shelters on its own side of
        // no man's land, but applied on every map with terrain: an attacker
        // past mid-map finds no shelter and only steps back. Lifting it for
        // maps without fire steps made Gallipoli's attack slower (85 s to
        // 111 s to the second spur over seeds 1-8, 2026-12-10), so it stays
        // until soldiers weigh shelter against the advance.
        (!g.map.terrain || path.every((v) => (p.team === "blue" ? v.x <= -18 : v.x >= 18)))
      ) {
        destination = candidate;
        route = path;
        break;
      }
    }
    if (stopped && !destination) {
      evadePlans.set(p, { mission: threat.id, tried, since: plan?.since ?? g.tick });
      if (!p.artilleryEvade) return null;
    } else evadePlans.delete(p);
    if (stopped && !destination) {
      // Keeps the cover it already has while it looks for better.
    } else {
      if (!destination) {
        destination = { x: p.x + (p.team === "blue" ? -2.5 : 2.5), z: p.z };
        route = walkSegment(p, destination, g.map) ? [destination] : [];
        if (!route.length) destination = { x: p.x, z: p.z };
      }
      p.artilleryEvade = {
        mission: threat!.id,
        until: threat!.endsAt,
        destination,
        checkedAt: g.tick,
        lastPosition: { x: p.x, z: p.z },
      };
      p.path = route;
      p.nextThink = g.tick + 30;
      g.emit({
        type: "artilleryEvade",
        actor: p.id,
        mission: threat!.id,
        to: { ...destination },
      });
    }
  }
  const evade = p.artilleryEvade!;
  if (threat) evade.until = Math.max(evade.until, threat.endsAt);
  if (dist(p, evade.destination) > 0.6 && !p.path.length && g.tick >= p.nextThink) {
    p.path = pathfind(p, evade.destination, g.map, true);
    p.nextThink = g.tick + 30;
  }
  if (g.tick - evade.checkedAt >= 15) {
    if (p.path.length && dist(p, evade.lastPosition) < 0.3) {
      // Axis-wise walking can snag where a sampled diagonal grazes a step.
      // Back off onto the trench floor, then resume the existing safe route.
      const away = p.team === "blue" ? -1 : 1;
      const detour = [
        { x: p.x + away * 2.5, z: p.z },
        { x: p.x, z: p.z + 1.5 },
        { x: p.x, z: p.z - 1.5 },
      ].find((v) => !blocked(v.x, v.z, 0.6, g.map) && walkSegment(p, v, g.map));
      if (detour) p.path.unshift(detour);
    }
    evade.checkedAt = g.tick;
    evade.lastPosition = { x: p.x, z: p.z };
  }
  // Do not round a ramp corner until the following segment is walkable from
  // the actual position; an early waypoint skip can leave a bot above its edge.
  while (p.path.length && dist(p, p.path[0]) < 0.35 && (p.path.length === 1 || walkSegment(p, p.path[1], g.map))) p.path.shift();
  const c = idle();
  const destination = safeBotDestination(g, p);
  if (destination) {
    const distance = Math.max(0.7, dist(p, destination));
    c.x = (destination.x - p.x) / distance;
    c.z = (destination.z - p.z) / distance;
    c.yaw = Math.atan2(c.x, -c.z);
    c.sprint = true;
  } else c.yaw = p.yaw;
  c.crouch = dist(p, evade.destination) < 1.2;
  // Arrived with the shells' line still open: flat on the ground.
  c.prone =
    c.crouch &&
    !!threat &&
    !carriedFlag(g, p) &&
    dist(p, threat.at) < 30 &&
    g.collision.ray(
      { x: threat.at.x, y: groundHeight(threat.at.x, threat.at.z, g.map) + 0.2, z: threat.at.z },
      { x: p.x, y: p.y + 0.8, z: p.z },
    ) >= 0.99;
  c.reload = p.ammo < (p.weapon === "serviceRifle" ? 5 : 30) && p.reserve > 0;
  p.mode = destination ? "Evade artillery" : "Artillery shelter";
  return c;
}

// The normal horizon aim marks ground ahead; looking down traces the surface precisely.
export function artilleryAim(g: Game, p: Soldier, yaw: number, pitch: number): Vec {
  const from = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
  const to = {
    x: from.x + Math.sin(yaw) * Math.cos(pitch) * 70,
    y: from.y + Math.sin(pitch) * 70,
    z: from.z - Math.cos(yaw) * Math.cos(pitch) * 70,
  };
  const hit = g.collision.ray(from, to);
  if (hit < 1)
    return {
      x: from.x + (to.x - from.x) * hit,
      z: from.z + (to.z - from.z) * hit,
    };
  const range = Math.max(16, Math.min(68, 45 + pitch * 30));
  return { x: p.x + Math.sin(yaw) * range, z: p.z - Math.cos(yaw) * range };
}
