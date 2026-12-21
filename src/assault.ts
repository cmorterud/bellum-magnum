import { dueOn } from "./ai/scheduler";
import { objectiveOpen } from "./offensive";
import { dominationRules } from "./domination";
import { weaponProfile } from "./weapons";
import { availableCraterCover, craterDepth } from "./crater-cover";
import { hillHeight, groundHeight, dist, mantleLanding, walkSegment } from "./map";
import type { Vec } from "./engine/vec";
import { artilleryRules, artilleryThreat, barrageOffsets, type FireMission } from "./artillery";
import { botSmokeAvailable, smokeDensity } from "./smoke";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import type { Command } from "./command";
export interface Assault {
  id: number;
  team: Team;
  members: number[];
  leader: number;
  startedAt: number;
  expiresAt: number;
  launch: Vec;
  departure: Vec;
  approach: Vec;
  route: Vec[];
  progress: Record<number, number>;
  waitUntil: Record<number, number>;
  screens: Record<number, { actor: number; tick: number; ready?: boolean }>;
  objective?: string;
  // A domination side holding every flag between the lines goes over like an
  // attack and defend wave (no smoke to wait for, every man at once).
  push?: boolean;
}
export interface AssaultState {
  enabled: boolean;
  readyAt: Record<Team, number>;
  sequence: number;
  missions: Assault[];
  // Domination: when each side's preparatory bombardment lifts and its push goes over.
  prep?: Partial<Record<Team, number>>;
}
// The attacker's waves in attack and defend: this many missions out at
// once, up to this many men past the front trench, this many men a wave,
// and long enough to cross behind a creeping barrage.
export const assaultWaves = { missions: 10, attackers: 60, members: 8, seconds: 100 };
// Domination on trench ground goes over in waves too (2026-12-09): every
// ready launch point at once, all for one flag, up to `share` of the side
// past its front trench, then a lull of `gapSeconds` before the next. Bot
// match analytics (tools/match-analytics.ts) found raids of three to six,
// one at a time, crossing no man's land but never once taking a trench flag
// (0 of 80 raiders on Ypres), so the flags behind the lines never changed hands.
export const dominationWaves = {
  missions: 6,
  share: 0.45,
  members: 6,
  seconds: 110,
  gapSeconds: 40,
  minPoints: 2,
  muster: 0.2,
  pushMuster: 0.3,
  leanSeconds: 3,
  formUp: 30,
};
export const createAssaultState = (): AssaultState => ({
  enabled: true,
  readyAt: { blue: 18 * 30, red: 29 * 30 },
  sequence: 0,
  missions: [],
});
export function advanceAssaults(g: Game) {
  if (!g.assaults.enabled || !g.map.terrain?.firingPositions) return;
  g.assaults.missions = g.assaults.missions.filter((m) => {
    const living = m.members.filter((id) => g.players[id]?.hp > 0 && g.players[id].assaultId === m.id);
    if (g.tick < m.expiresAt && living.some((id) => m.progress[id] < 3)) return true;
    for (const id of m.members) {
      const p = g.players[id];
      if (p.assaultId === m.id) {
        p.assaultId = null;
        p.path = [];
        p.nextThink = g.tick;
      }
    }
    g.emit({
      type: "assaultEnd",
      mission: m.id,
      team: m.team,
      reached: living.filter((id) => m.progress[id] === 3).length,
    });
    return false;
  });
  if (g.tick % 30) return;
  const cover = availableCraterCover(g.map);
  for (const team of ["blue", "red"] as const) {
    const side = team === "blue" ? -1 : 1,
      enemy = team === "blue" ? "red" : "blue";
    const front = g.map.terrain.trenchLines?.find((l) => l.team === team && l.role === "front");
    const opposing = g.map.terrain.trenchLines?.find((l) => l.team === enemy && l.role === "front");
    if (!front || !opposing) continue;
    const edge = (line: typeof front, sign: number) => sign * (Math.min(...line.sections.map((p) => sign * p.x)) - 7);
    const active = g.assaults.missions.filter((m) => m.team === team);
    // Attacking in attack and defend the whole side goes over, wave after
    // wave from every launch point, once the whistles blow at zero hour.
    const o = g.offensive;
    let wave = o?.attacker === team;
    if (wave && o?.zeroHour && !o.zeroHour.whistled) continue;
    // Only on the big fields that play to the larger score limit (seven
    // flags or more, Ypres and Spring Offensive); smaller trench fields keep
    // their raids.
    const surge = !o && g.scoring === "domination" && g.sectors.length >= dominationRules.largeFlags;
    // Holding every flag between the lines, a side goes over for the other's
    // home flags as an attack wave would.
    const push = surge && g.sectors.some((s) => !s.home) && g.sectors.every((s) => s.home || s.owner === team);
    if (push) wave = true;
    // Include returning survivors from expired plans, not just current squads.
    const attackers = g.players.filter(
      (p) =>
        p.team === team &&
        p.hp > 0 &&
        !g.humanPlayerIds.includes(p.id) &&
        (p.assaultId !== null || p.forwardPost || side * (p.x - edge(front, side)) < 0),
    );
    if (
      g.tick < g.assaults.readyAt[team] ||
      (wave
        ? active.length >= assaultWaves.missions || attackers.length > (push ? g.teamSize * 0.6 : assaultWaves.attackers)
        : surge
          ? active.length >= dominationWaves.missions || attackers.length > g.teamSize * dominationWaves.share
          : // Where each side's flags stand deep in its rear (MapDefinition.homesHeld,
            // Ypres) a raid of five dies in the other side's support line: bigger
            // parties go, three at a time.
            g.map.homesHeld
            ? active.length >= 3 || attackers.length > 14
            : active.length >= 2 || attackers.length > 5)
    )
      continue;
    const centerX = (edge(front, side) + edge(opposing, -side)) / 2;
    const near = cover.filter((c) => side * (c.x - centerX) > 0),
      far = cover.filter((c) => side * (c.x - centerX) < 0);
    if (!near.length || !far.length) continue;
    const flags =
      g.scoring === "domination"
        ? g.sectors.filter(
            // Attack and defend: whichever open flag the side does not hold.
            // Domination: the other side's flags, any flag nobody's home, and
            // its own home flags once the other side has taken them.
            (s) =>
              (g.offensive ? objectiveOpen(g, s) : s.home === enemy || !s.home || s.owner === enemy) && (s.owner !== team || s.contested),
          )
        : [];
    if (g.scoring === "domination" && !flags.length) continue;
    // A domination wave goes for one flag: the nearest to its own front line.
    const frontAt = { x: front.sections.reduce((a, q) => a + q.x, 0) / front.sections.length, z: 0 };
    const surgeFlag = surge ? flags.slice().sort((a, b) => dist(a, frontAt) - dist(b, frontAt))[0] : undefined;
    const pushNow = push && (g.assaults.prep?.[team] ?? g.tick) <= g.tick;
    const candidates = front.sections
      .map((section, index) => {
        const launch = {
          x: section.x - side * 2,
          z: section.stepZ ?? section.z,
        };
        const members = g.players.filter(
          (p) =>
            p.team === team &&
            !g.humanPlayerIds.includes(p.id) &&
            p.weapon !== "machineGun" &&
            p.hp > 0 &&
            p.ammo >= Math.min(10, Math.ceil(weaponProfile(p).magazine * 0.6)) &&
            !p.mantle &&
            !p.hop &&
            !p.fall &&
            !p.duckUntil &&
            !p.forwardPost &&
            p.assaultId === null &&
            !artilleryThreat(g, p) &&
            // A push forms up from the whole trench around each point as
            // its bombardment lifts; other launches take the men on the step.
            (pushNow
              ? dist(p, launch) < dominationWaves.formUp && Math.abs(p.z - launch.z) < 12
              : p.y > 0.65 && p.y < 1.5 && dist(p, launch) < 4),
        );
        const first = near.slice().sort((a, b) => dist(launch, a) - a.depth * 2 - (dist(launch, b) - b.depth * 2))[0];
        const last = far.slice().sort((a, b) => dist(first, a) - a.depth * 2 - (dist(first, b) - b.depth * 2))[0];
        const flag =
          surgeFlag ??
          flags
            .slice()
            .sort(
              (a, b) =>
                dist(a, last) +
                active.filter((m) => m.objective === a.id).length * 24 -
                (dist(b, last) + active.filter((m) => m.objective === b.id).length * 24),
            )[0];
        const target = flag
          ? { x: flag.x, z: flag.z }
          : opposing.sections.map((s) => ({ x: s.x + side * 1.6, z: s.stepZ ?? s.z })).sort((a, b) => dist(a, last) - dist(b, last))[0];
        const screened = g.smokeClouds.some((c) => smokeDensity(c, g.tick) > 0.65 && dist(c, first) < 7);
        return {
          launch,
          members,
          first,
          last,
          target,
          objective: flag?.id,
          score:
            dist(launch, first) -
            (screened ? 8 : 0) +
            (flag ? dist(last, target) * 0.3 : 0) +
            ((index + g.assaults.sequence) % front.sections.length) * 0.01,
        };
      })
      .filter(
        (c) =>
          c.members.length >= 3 &&
          // A wave's point launches again as soon as its next men are up.
          !active.some((m) => dist(m.launch, c.launch) < 12 && (!wave || g.tick - m.startedAt < 3 * 30)),
      )
      .sort((a, b) => a.score - b.score);
    // A wave waits until it can go over from more than one point.
    // ...and with enough men on the steps to go over together: one at a
    // time, parties of three were cut down before the enemy wire.
    const prep = (g.assaults.prep ??= {});
    if (surge) {
      const ready = candidates.reduce((n, c) => n + Math.min(c.members.length, push ? assaultWaves.members : dominationWaves.members), 0);
      const mustered =
        candidates.length >= dominationWaves.minPoints &&
        ready >= g.teamSize * (push ? dominationWaves.pushMuster : dominationWaves.muster);
      if (push && prep[team] === undefined) {
        // A push opens with a short bombardment of the trench in its way and
        // goes over as it lifts, as the attack does at zero hour.
        if (mustered && surgeFlag) {
          const goAt = bombard(g, team, surgeFlag, opposing);
          if (goAt !== undefined) {
            prep[team] = goAt;
            g.assaults.readyAt[team] = goAt;
          }
        }
        continue;
      }
      if (!push) prep[team] = undefined;
      if (!mustered && !(push && candidates.length)) continue;
    }
    let launched = 0;
    for (const { launch, members, first, last, target, objective } of candidates) {
      const leader = members.find((p) => botSmokeAvailable(g, p) && !p.reloadAt) ?? (wave ? members[0] : undefined);
      if (!leader) continue;
      const m: Assault = {
        id: ++g.assaults.sequence,
        team,
        members: members
          .slice(
            0,
            wave
              ? assaultWaves.members
              : surge
                ? dominationWaves.members
                : g.map.homesHeld
                  ? Math.min(6, 18 - attackers.length)
                  : Math.min(4, 8 - attackers.length),
          )
          .map((p) => p.id),
        leader: leader.id,
        startedAt: g.tick,
        expiresAt: g.tick + (wave ? assaultWaves.seconds : surge ? dominationWaves.seconds : g.map.homesHeld ? 80 : 45) * 30,
        launch,
        departure: { x: edge(front, side), z: launch.z },
        approach: { x: edge(opposing, -side), z: target.z },
        route: [{ x: first.x, z: first.z }, { x: last.x, z: last.z }, target],
        progress: {},
        waitUntil: {},
        screens: {},
        ...(objective ? { objective } : {}),
        ...(push ? { push } : {}),
      };
      if (!m.members.includes(leader.id)) m.members[0] = leader.id;
      for (const id of m.members) {
        g.players[id].assaultId = m.id;
        m.progress[id] = 0;
        m.waitUntil[id] = g.tick + (wave ? 10 : 4 * 30) + (id % 4) * 5;
        g.players[id].path = [];
      }
      g.assaults.missions.push(m);
      // The next launch can overlap this wave, rather than waiting for its end.
      g.assaults.readyAt[team] = g.tick + (wave ? 1 : 12 + (m.id % 3) * 3) * 30;
      g.emit({
        type: "assaultStart",
        mission: m.id,
        team,
        members: m.members,
        launch: m.launch,
        route: m.route,
        ...(m.objective ? { objective: m.objective } : {}),
      });
      launched++;
      // A wave launches from every ready point at once.
      if (!wave && !surge) break;
      if (surge && !push && launched >= dominationWaves.missions - active.length) break;
    }
    if (surge && launched) {
      g.assaults.readyAt[team] = g.tick + dominationWaves.gapSeconds * 30;
      prep[team] = undefined;
    }
  }
}

// One fire mission on the enemy front trench in the push's lane, drawn from
// the side's own battery like any call (src/artillery.ts): the charge must be
// ready and nothing else of the side's in the air, and the call spends it.
// Without it the wave goes over unsupported. Returns the tick it goes over.
function bombard(
  g: Game,
  team: Team,
  flag: Vec,
  line: NonNullable<NonNullable<Game["map"]["terrain"]>["trenchLines"]>[number],
): number | undefined {
  const actor = g.players.find((p) => p.team === team && p.hp > 0 && !g.humanPlayerIds.includes(p.id));
  if (!actor) return undefined;
  if (
    !g.artillery.enabled ||
    g.tick < g.artillery.readyAt[team] ||
    g.artillery.missions.some((m) => m.team === team) ||
    g.gas.clouds.some((c) => c.team === team && g.tick < c.landAt) ||
    (g.artillery.plans ?? []).some((pl) => pl.team === team && g.tick < pl.end)
  )
    return g.tick;
  g.artillery.readyAt[team] = g.tick + artilleryRules.cooldown;
  const near = line.sections.slice().sort((a, b) => Math.abs(a.z - flag.z) - Math.abs(b.z - flag.z))[0];
  const aims = [{ x: near.x, z: near.z }];
  const half = { x: (g.map.playArea?.width ?? g.map.width) / 2 - 1, z: (g.map.playArea?.depth ?? g.map.depth) / 2 - 1 };
  let last = g.tick;
  aims.forEach((aim) => {
    const first = g.tick + artilleryRules.warning;
    const mission: FireMission = {
      id: ++g.artillery.missionSequence,
      actor: actor.id,
      team,
      target: aim,
      uncertainty: 0,
      dangerRadius: artilleryRules.dangerRadius,
      calledAt: g.tick,
      firstImpactAt: first,
      endsAt: first + artilleryRules.barrageDuration + 30,
      launched: 0,
      impacts: [],
      impactOffsets: barrageOffsets(g.seed ^ Math.imul(g.artillery.missionSequence, 83492791) ^ g.tick),
    };
    for (let k = 0; k < artilleryRules.shellCount; k++) {
      const a = g.random() * Math.PI * 2,
        r = Math.sqrt(g.random()) * artilleryRules.scatterRadius * 0.7;
      mission.impacts.push({
        x: Math.max(-half.x, Math.min(half.x, aim.x + Math.cos(a) * r)),
        z: Math.max(-half.z, Math.min(half.z, aim.z + Math.sin(a) * r)),
      });
    }
    g.artillery.missions.push(mission);
    g.emit({
      type: "artilleryCall",
      actor: actor.id,
      team,
      mission: mission.id,
      target: aim,
      firstImpactAt: first,
      endsAt: mission.endsAt,
      radius: mission.dangerRadius!,
      uncertainty: 0,
    });
    last = Math.max(last, first + artilleryRules.barrageDuration);
  });
  // Over the top as the last shells fall on the far trench.
  return last - dominationWaves.leanSeconds * 30;
}

export function assaultCommand(g: Game, p: Soldier, c: Command): Command {
  const m = g.assaults.missions.find((m) => m.id === p.assaultId);
  if (!m) return c;
  let stage = m.progress[p.id];
  if (stage === 3) {
    c.x = c.z = 0;
    p.mode = "Holding forward trench";
    return c;
  }
  const offset = (m.members.indexOf(p.id) - 1.5) * 0.6;
  const side = p.team === "blue" ? -1 : 1;
  // Clear the whole friendly parapet before turning diagonally across the field.
  const departing = stage === 0 && side * (p.x - m.departure.x) > 0.5;
  const approaching = stage === 2 && -side * (p.x - m.approach.x) < 0.5 && Math.abs(p.z - m.approach.z - offset) > 1;
  const goal = departing ? m.departure : approaching ? m.approach : m.route[stage];
  const destination = { x: goal.x, z: goal.z + offset };
  const screen = m.screens[stage];
  const carriers = m.members
    .map((id) => g.players[id])
    .filter((q) => q.hp > 0 && q.assaultId === m.id && m.progress[q.id] === stage && botSmokeAvailable(g, q) && !q.reloadAt);
  const carrier = carriers.find((q) => q.id === m.leader) ?? carriers[0];
  // A wave going over at zero hour has the barrage for its screen: no smoke.
  const wave = g.offensive?.attacker === p.team || !!m.push;
  if (!wave && !screen && carrier?.id === p.id) {
    const desired = stage === 0 ? m.route[0] : { x: (p.x + goal.x) / 2, z: (p.z + goal.z) / 2 };
    const fraction = Math.min(1, 15 / Math.max(1, dist(p, desired)));
    const target = {
      x: p.x + (desired.x - p.x) * fraction,
      z: p.z + (desired.z - p.z) * fraction,
    };
    const range = Math.max(1, dist(p, target)),
      speed2 = 13 * 13;
    const dy = groundHeight(target.x, target.z, g.map) + 0.15 - (p.y + 1.95);
    const discriminant = speed2 * speed2 - 10 * (10 * range * range + 2 * dy * speed2);
    const elevation = discriminant >= 0 ? Math.atan((speed2 - Math.sqrt(discriminant)) / (10 * range)) : 0.65;
    c.x = c.z = 0;
    c.fire = false;
    c.aim = false;
    c.smoke = true;
    c.yaw = Math.atan2(target.x - p.x, -(target.z - p.z));
    c.pitch = Math.max(0.15, elevation) - 0.65;
    p.mode = "Screening the advance";
    return c;
  }
  if (g.tick < m.waitUntil[p.id]) {
    c.x = c.z = 0;
    c.crouch = stage > 0 && craterDepth(g.map, p) > 0.5;
    p.mode = stage ? "Regrouping in crater" : "Covering the assault";
    return c;
  }
  if (screen && !screen.ready)
    screen.ready = g.smokeClouds.some((s) => s.actor === screen.actor && s.bornAt >= screen.tick && smokeDensity(s, g.tick) > 0.65);
  // Once a leg starts, finish it even if its smoke fades. Survivors without
  // another canister make a short, exposed dash rather than freeze in the field.
  const dashWithoutSmoke = stage > 0 && !screen && !carrier && g.tick >= m.waitUntil[p.id] + 3 * 30;
  if (!wave && !screen?.ready && !dashWithoutSmoke) {
    c.x = c.z = 0;
    p.mode = "Waiting for smoke";
    return c;
  }
  const distance = dist(p, destination);
  if (
    distance < 1.7 &&
    !departing &&
    !approaching &&
    !p.mantle &&
    !p.hop &&
    !p.fall &&
    (stage < 2 || p.y - hillHeight(p.x, p.z, g.map) < g.map.terrain!.bankHeight - 0.5)
  ) {
    stage = ++m.progress[p.id];
    m.waitUntil[p.id] = g.tick + (wave ? 15 : stage === 1 ? 90 : 45);
    if (stage === 3) p.forwardPost = { x: p.x, z: p.z };
    g.emit({
      type: "assaultProgress",
      mission: m.id,
      actor: p.id,
      stage: stage === 1 ? "crater" : stage === 2 ? "forwardCrater" : "trench",
      at: { x: p.x, z: p.z },
    });
    c.x = c.z = 0;
    return c;
  }
  // Route directly across the walkable field; mantle only at a terrain edge.
  // Regrouping in each bowl supplies pauses between the exposed sprints.
  // In domination the last leg runs into the defenders' trench: men who
  // can see a foe fight their way in at a walk instead of sprinting past
  // with their rifles shouldered.
  const fighting = !g.offensive && stage === 2 && c.fire;
  c.x = (destination.x - p.x) / Math.max(0.7, distance);
  c.z = (destination.z - p.z) / Math.max(0.7, distance);
  if (fighting) {
    p.mode = "Fighting into trench";
    return c;
  }
  c.yaw = Math.atan2(c.x, -c.z);
  c.pitch = 0;
  c.sprint = true;
  c.aim = false;
  c.fire = false;
  c.reload = p.ammo < Math.min(10, Math.ceil(weaponProfile(p).magazine * 0.4)) && p.reserve > 0;
  if (!p.mantle && !p.hop && !p.fall && g.tick >= p.nextMantle) {
    const landing = mantleLanding(p, c, g.map);
    c.mantle = !!landing && dist(landing, destination) + 0.2 < distance;
  }
  // A rock/lining corner can be skirted while staying in the same crater lane.
  if (!c.mantle && dueOn(g.tick, p.id, 15) && !walkSegment(p, { x: p.x + c.x, z: p.z + c.z }, g.map)) {
    const step = { x: p.x + c.x, z: p.z };
    if (walkSegment(p, step, g.map)) c.z = 0;
    else {
      // Square against a wall (a man joining from behind the spawn's
      // revetment): slide along it, whichever way is open, nearer the goal first.
      const along = Math.sign(destination.z - p.z) || 1;
      const slide = [along, -along].find((s) => walkSegment(p, { x: p.x, z: p.z + s }, g.map));
      if (slide !== undefined) {
        c.x = 0;
        c.z = slide;
      }
    }
  }
  p.mode = "Advancing with squad";
  return c;
}
