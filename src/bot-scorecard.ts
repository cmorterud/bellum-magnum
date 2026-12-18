// Bot scorecard: what one seeded match shows about how each side's bots
// fight. Measurement only, it changes nothing in the match. Later bot work
// is compared with today's bots on these numbers (tools/bot-scorecard.ts,
// tools/difficulty-ladder.mjs).
//
//   const card = createScorecard(g);
//   while (playing) { card.before(); g.step(...); card.after(); }
//   card.result();
import { dominationRules } from "./domination";
import { dist } from "./map";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import { suppressionRules } from "./suppression";

export type HitSide = "front" | "flank" | "rear";
// Where a blow came from, against the way the victim faced: within 60
// degrees of his front, past 120 degrees (his back), or in between.
export function hitSide(victim: { x: number; z: number; yaw: number }, from: { x: number; z: number }): HitSide {
  const dx = from.x - victim.x,
    dz = from.z - victim.z;
  const d = Math.hypot(dx, dz);
  if (d < 0.01) return "front";
  const cos = (Math.sin(victim.yaw) * dx - Math.cos(victim.yaw) * dz) / d;
  return cos > 0.5 ? "front" : cos < -0.5 ? "rear" : "flank";
}

export const scorecardRules = {
  // Samples of crowding, squad spread and stalled soldiers, in ticks.
  sampleTicks: 15,
  // A soldier with a route and no target who covers less than this many
  // metres in stallTicks counts as stalled.
  stallTicks: 90,
  stallMetres: 0.5,
};

interface SideTally {
  shots: number;
  aimedShots: number;
  bulletHits: number;
  aimedHits: number;
  kills: number;
  deaths: number;
  killKinds: Record<string, number>;
  bulletKillSides: Record<HitSide, number>;
  killRanges: number[];
  spreadSum: number;
  spreadSamples: number;
  stalled: number;
  stallChecks: number;
  engagedTicks: number;
  targetLocks: number;
  reacquired: number;
  targetSwitches: number;
  lockKills: number;
  bulletDeaths: number;
  diedEngagingOther: number;
  diedUnengaged: number;
}
interface Tracked {
  label: string;
  lives: number;
  lifeTicks: number;
  kills: number;
  deaths: number;
  deathCauses: Record<string, number>;
  diedSuppressed: number;
  objectiveTicks: number;
}
export interface TrackedResult {
  id: number;
  label: string;
  team: Team;
  lives: number;
  meanLifeSeconds: number;
  kills: number;
  deaths: number;
  // "bullet front", "bullet flank", "bullet rear", "grenade", "artillery", ...
  deathCauses: Record<string, number>;
  // Deaths while pinned by near misses (src/suppression.ts threshold).
  diedSuppressed: number;
  // Time spent on a flag his side does not hold.
  objectiveSeconds: number;
}
export interface SideResult {
  shots: number;
  // Rounds fired with an enemy in sight as the soldier's target. The rest is
  // fire at a remembered or heard position, which seldom hits anyone, so a
  // side that lays down more of it shows fewer hits per shot for the same aim.
  aimedShots: number;
  bulletHits: number;
  // Bullet hits on the very man the shooter had as his target.
  aimedHits: number;
  hitsPerShot: number;
  // Marksmanship proper: aimed hits over aimed rounds. Only bots keep a
  // target, so a stand-in's own shots count as unaimed in his side's tally.
  hitsPerAimedShot: number;
  kills: number;
  deaths: number;
  killKinds: Record<string, number>;
  killRangeMedian: number | null;
  // Share of bullet kills that struck the victim from his flank or rear.
  flankOrRearKillShare: number | null;
  // Mean distance of a squad's living members from their squad's centre.
  squadSpread: number | null;
  // Share of checks that found a soldier with a route and no target not moving.
  stalledShare: number | null;
  // How the side chooses whom to shoot (soldier scoring, docs/BOT_BRAIN.md).
  // Minutes its soldiers spent with an enemy as their target.
  engagedMinutes: number;
  // Kills and deaths for each of those minutes: a better choice of enemy and
  // of firing spot trades better while fighting.
  killsPerEngagedMinute: number | null;
  deathsPerEngagedMinute: number | null;
  // Times a soldier took a new enemy as his target, times he took the same
  // one again after losing him from sight, and times he dropped one enemy
  // straight for another, for each engaged minute.
  locksPerEngagedMinute: number | null;
  reacquiredPerEngagedMinute: number | null;
  switchesPerEngagedMinute: number | null;
  // Share of new targets that the same soldier went on to kill.
  lockKillShare: number | null;
  // Of the side's bullet deaths: shot by an enemy other than the one he was
  // fighting (the wrong man chosen, or a second enemy unseen), or shot with
  // no enemy as his target at all.
  diedEngagingOtherShare: number | null;
  diedUnengagedShare: number | null;
}
export interface ScorecardResult {
  seconds: number;
  winner: Team | "draw" | null;
  scores: Record<Team, number>;
  firstCaptureSeconds: number | null;
  captures: number;
  // Share of samples with two or more of each side on one flag.
  mixedFlagShare: number;
  sides: Record<Team, SideResult>;
  tracked: TrackedResult[];
}

const emptySide = (): SideTally => ({
  shots: 0,
  aimedShots: 0,
  bulletHits: 0,
  aimedHits: 0,
  kills: 0,
  deaths: 0,
  killKinds: {},
  bulletKillSides: { front: 0, flank: 0, rear: 0 },
  killRanges: [],
  spreadSum: 0,
  spreadSamples: 0,
  stalled: 0,
  stallChecks: 0,
  engagedTicks: 0,
  targetLocks: 0,
  reacquired: 0,
  targetSwitches: 0,
  lockKills: 0,
  bulletDeaths: 0,
  diedEngagingOther: 0,
  diedUnengaged: 0,
});
const round = (n: number, places = 3) => +n.toFixed(places);

export function createScorecard(g: Game) {
  const sides: Record<Team, SideTally> = { blue: emptySide(), red: emptySide() };
  const tracked = new Map<number, Tracked>();
  const prior = new Map<number, { x: number; z: number; yaw: number; hp: number; suppression: number; target: number }>();
  const lastTarget = new Map<number, number>();
  const stallFrom = new Map<number, { tick: number; x: number; z: number; clean: boolean }>();
  const startTick = g.tick;
  let samples = 0,
    mixedFlags = 0,
    captures = 0,
    firstCapture: number | null = null;
  const soldier = (id: number): Soldier | undefined => (g.players[id]?.id === id ? g.players[id] : g.players.find((q) => q.id === id));

  return {
    // Follow one soldier closely: a stand-in player (src/stand-in-players.ts).
    track(id: number, label: string) {
      tracked.set(id, { label, lives: 1, lifeTicks: 0, kills: 0, deaths: 0, deathCauses: {}, diedSuppressed: 0, objectiveTicks: 0 });
    },
    // Call before each step: where everyone stood and faced.
    before() {
      for (const p of g.players) prior.set(p.id, { x: p.x, z: p.z, yaw: p.yaw, hp: p.hp, suppression: p.suppression, target: p.target });
    },
    // Call after each step: reads the step's events.
    after() {
      const blow = new Map<number, { kind: string; from?: { x: number; z: number }; source: number }>();
      for (const e of g.events) {
        if (e.type === "damage") {
          blow.set(e.actor, { kind: e.kind ?? "other", from: e.from, source: e.source });
          const attacker = soldier(e.source),
            victim = soldier(e.actor);
          if (e.kind === "bullet" && attacker && victim && attacker.team !== victim.team) {
            sides[attacker.team].bulletHits++;
            // His target going into the step, or coming out of it: a hit that
            // kills clears the target within the step.
            if (prior.get(attacker.id)?.target === victim.id || attacker.target === victim.id) sides[attacker.team].aimedHits++;
          }
        }
      }
      for (const e of g.events) {
        if (e.type === "fire") {
          const p = soldier(e.actor);
          if (p) {
            sides[p.team].shots++;
            if (p.target >= 0) sides[p.team].aimedShots++;
          }
        } else if (e.type === "capture" || e.type === "neutralized") {
          captures++;
          firstCapture ??= (g.tick - startTick) / 30;
        } else if (e.type === "death") {
          const victim = soldier(e.actor);
          if (!victim) continue;
          sides[victim.team].deaths++;
          const was = prior.get(victim.id),
            hit = blow.get(victim.id);
          const kind = hit?.kind ?? "other";
          const side = hit?.from && was ? hitSide(was, hit.from) : undefined;
          const follow = tracked.get(victim.id);
          const killedBy = e.killer;
          if (kind === "bullet" && killedBy !== undefined && soldier(killedBy)?.team !== victim.team) {
            sides[victim.team].bulletDeaths++;
            if (!was || was.target < 0) sides[victim.team].diedUnengaged++;
            else if (was.target !== killedBy) sides[victim.team].diedEngagingOther++;
          }
          if (follow) {
            follow.deaths++;
            const cause = kind === "bullet" && side ? `bullet ${side}` : kind;
            follow.deathCauses[cause] = (follow.deathCauses[cause] ?? 0) + 1;
            if (was && was.suppression >= suppressionRules.threshold) follow.diedSuppressed++;
          }
          const killer = e.killer === undefined ? undefined : soldier(e.killer);
          if (!killer || killer.team === victim.team) continue;
          const tally = sides[killer.team];
          tally.kills++;
          tally.killKinds[kind] = (tally.killKinds[kind] ?? 0) + 1;
          const stood = prior.get(killer.id);
          if (was && stood) tally.killRanges.push(dist(was, stood));
          if (kind === "bullet" && side) tally.bulletKillSides[side]++;
          if (stood?.target === victim.id || lastTarget.get(killer.id) === victim.id) tally.lockKills++;
          const credit = tracked.get(killer.id);
          if (credit) credit.kills++;
        }
      }
      for (const p of g.players) {
        const before = prior.get(p.id)?.target ?? -1;
        if (p.hp > 0 && p.target >= 0) sides[p.team].engagedTicks++;
        // A new enemy, not the same one again after a moment out of sight.
        if (p.target >= 0 && p.target !== before) {
          if (p.target !== lastTarget.get(p.id)) sides[p.team].targetLocks++;
          else sides[p.team].reacquired++;
          if (before >= 0) sides[p.team].targetSwitches++;
          lastTarget.set(p.id, p.target);
        }
      }
      for (const [id, follow] of tracked) {
        const p = soldier(id),
          was = prior.get(id);
        if (!p) continue;
        if (p.hp > 0) {
          follow.lifeTicks++;
          if (was && was.hp <= 0) follow.lives++;
          if (g.sectors.some((s) => s.owner !== p.team && dist(p, s) <= dominationRules.radius)) follow.objectiveTicks++;
        }
      }
      if (g.tick % scorecardRules.sampleTicks !== 0) return;
      samples++;
      for (const s of g.sectors) {
        let blue = 0,
          red = 0;
        for (const p of g.players) {
          if (p.hp <= 0 || dist(p, s) > dominationRules.radius) continue;
          if (p.team === "blue") blue++;
          else red++;
        }
        if (blue >= 2 && red >= 2) mixedFlags++;
      }
      for (const squad of g.tactics?.squads ?? []) {
        const alive = squad.members.map(soldier).filter((q): q is Soldier => !!q && q.hp > 0);
        if (alive.length < 2) continue;
        const cx = alive.reduce((n, q) => n + q.x, 0) / alive.length,
          cz = alive.reduce((n, q) => n + q.z, 0) / alive.length;
        sides[squad.team].spreadSum += alive.reduce((n, q) => n + Math.hypot(q.x - cx, q.z - cz), 0) / alive.length;
        sides[squad.team].spreadSamples++;
      }
      for (const p of g.players) {
        // Only time spent alive with somewhere to go and nobody to fight counts.
        const idle = p.hp > 0 && p.path.length > 0 && p.target < 0 && !p.mantle;
        const mark = stallFrom.get(p.id);
        if (!mark || g.tick - mark.tick >= scorecardRules.stallTicks) {
          if (mark && mark.clean && idle) {
            sides[p.team].stallChecks++;
            if (Math.hypot(p.x - mark.x, p.z - mark.z) < scorecardRules.stallMetres) sides[p.team].stalled++;
          }
          stallFrom.set(p.id, { tick: g.tick, x: p.x, z: p.z, clean: idle });
        } else if (!idle) mark.clean = false;
      }
    },
    result(): ScorecardResult {
      const side = (t: SideTally): SideResult => {
        const ranges = [...t.killRanges].sort((a, b) => a - b);
        const engaged = t.engagedTicks / 30 / 60;
        const bulletKills = t.bulletKillSides.front + t.bulletKillSides.flank + t.bulletKillSides.rear;
        return {
          shots: t.shots,
          aimedShots: t.aimedShots,
          bulletHits: t.bulletHits,
          aimedHits: t.aimedHits,
          hitsPerShot: t.shots ? round(t.bulletHits / t.shots) : 0,
          hitsPerAimedShot: t.aimedShots ? round(t.aimedHits / t.aimedShots) : 0,
          kills: t.kills,
          deaths: t.deaths,
          killKinds: t.killKinds,
          killRangeMedian: ranges.length ? round(ranges[Math.floor(ranges.length / 2)], 1) : null,
          flankOrRearKillShare: bulletKills ? round((t.bulletKillSides.flank + t.bulletKillSides.rear) / bulletKills) : null,
          squadSpread: t.spreadSamples ? round(t.spreadSum / t.spreadSamples, 1) : null,
          stalledShare: t.stallChecks ? round(t.stalled / t.stallChecks) : null,
          engagedMinutes: round(engaged, 1),
          killsPerEngagedMinute: engaged ? round(t.kills / engaged) : null,
          deathsPerEngagedMinute: engaged ? round(t.deaths / engaged) : null,
          locksPerEngagedMinute: engaged ? round(t.targetLocks / engaged) : null,
          reacquiredPerEngagedMinute: engaged ? round(t.reacquired / engaged) : null,
          switchesPerEngagedMinute: engaged ? round(t.targetSwitches / engaged) : null,
          lockKillShare: t.targetLocks ? round(t.lockKills / t.targetLocks) : null,
          diedEngagingOtherShare: t.bulletDeaths ? round(t.diedEngagingOther / t.bulletDeaths) : null,
          diedUnengagedShare: t.bulletDeaths ? round(t.diedUnengaged / t.bulletDeaths) : null,
        };
      };
      return {
        seconds: round((g.tick - startTick) / 30, 1),
        winner: g.phase === "ended" ? g.winner : null,
        scores: { ...g.scores },
        firstCaptureSeconds: firstCapture === null ? null : round(firstCapture, 1),
        captures,
        mixedFlagShare: samples ? round(mixedFlags / samples) : 0,
        sides: { blue: side(sides.blue), red: side(sides.red) },
        tracked: [...tracked].map(([id, f]) => ({
          id,
          label: f.label,
          team: soldier(id)?.team ?? "blue",
          lives: f.lives,
          meanLifeSeconds: round(f.lifeTicks / 30 / Math.max(1, f.lives), 1),
          kills: f.kills,
          deaths: f.deaths,
          deathCauses: f.deathCauses,
          diedSuppressed: f.diedSuppressed,
          objectiveSeconds: round(f.objectiveTicks / 30, 1),
        })),
      };
    },
  };
}
