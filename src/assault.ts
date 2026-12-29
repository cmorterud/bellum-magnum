import { sectionOf } from "./section-roster";
import { dueOn } from "./ai/scheduler";
import { objectiveOpen, openFlags } from "./offensive";
import { dominationRules } from "./domination";
import { weaponProfile } from "./weapons";
import { availableCraterCover, craterDepth } from "./crater-cover";
import { hillHeight, dist, mantleLanding, walkSegment } from "./map";
import type { Vec } from "./engine/vec";
import { artilleryRules, artilleryThreat, launchShell, layMission } from "./artillery";
import { lobSmoke, botSmokeAvailable, smokeDensity } from "./smoke";
import { activeBarrage } from "./zero-hour";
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
  // Attack and defend: the smoke screen the next wave goes over behind (assaultScreen).
  screen?: { team: Team; objective: string; target: Vec; startedAt: number; fired: number };
  screenedAt?: number;
  screened?: string;
}
// The attacker's waves in attack and defend: this many missions out at
// once, up to this many men past the front trench, this many men a wave,
// and long enough to cross behind a creeping barrage.
// Men gather along the trench until `muster` are ready, so a wave is not a
// string of parties of three.
export const assaultWaves = { missions: 10, attackers: 80, members: 8, seconds: 100, muster: 16 };
// Once the opening barrages are spent, each wave goes over behind a smoke
// screen its batteries lay in front of the flag it is making for: `shells` of
// them across `width` metres, `short` metres on the attacker's side of the
// flag, at most once every `everySeconds`. Without one a wave crossed 90 m of
// Ypres in plain sight and died in the last forty (map review, 2026-12-22).
// It is the attack's own plan, not the side's called strike (src/artillery.ts),
// which stays with whoever calls it.
export const assaultScreen = { shells: 8, width: 44, short: 14, spreadTicks: 60, goTicks: 75, holdTicks: 540, everySeconds: 20 };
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
// How far along a bent front the parapet beside a launch point still counts, in metres.
const bentReach = 4;
export const createAssaultState = (): AssaultState => ({
  enabled: true,
  readyAt: { blue: 18 * 30, red: 29 * 30 },
  sequence: 0,
  missions: [],
});

// A man of an assault runs straight at his next point and plans no route. One
// who meets something he can't run through gets `ticks` to be `metres` from
// where he was; then he leaves the assault and finds his own way (at Ypres two
// pushed at a trench wall for over a minute, 2026-12-25).
const blockedRules = { ticks: 4 * 30, metres: 2.5 };
const pushing = new WeakMap<Soldier, { x: number; z: number; since: number }>();
function freeBlocked(g: Game) {
  for (const p of g.players) {
    if (p.assaultId === null) continue;
    const from = pushing.get(p);
    if (p.hp <= 0 || p.downed || p.mode !== "Advancing with squad") pushing.delete(p);
    else if (!from || dist(from, p) > blockedRules.metres) pushing.set(p, { x: p.x, z: p.z, since: g.tick });
    else if (g.tick - from.since >= blockedRules.ticks) {
      pushing.delete(p);
      p.assaultId = null;
      p.path = [];
      p.nextThink = g.tick;
    }
  }
}

export function advanceAssaults(g: Game) {
  if (!g.assaults.enabled || !g.map.terrain?.firingPositions) return;
  if (g.tick % 10 === 0) freeBlocked(g);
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
  layScreen(g);
  if (g.tick % 30) return;
  screenLaterFlags(g);
  const cover = availableCraterCover(g.map);
  for (const team of ["blue", "red"] as const) {
    const side = team === "blue" ? -1 : 1,
      enemy = team === "blue" ? "red" : "blue";
    const front = g.map.terrain.trenchLines?.find((l) => l.team === team && l.role === "front");
    const opposing = g.map.terrain.trenchLines?.find((l) => l.team === enemy && l.role === "front");
    if (!front || !opposing) continue;
    const edge = (line: typeof front, sign: number) => sign * (Math.min(...line.sections.map((p) => sign * p.x)) - 7);
    // A front that bends (MapDefinition.layoutBend) is only as far forward as the trench by that z.
    const edgeBy = (line: typeof front, sign: number, z: number) =>
      g.map.layoutBend
        ? edge({ ...line, sections: line.sections.filter((s) => Math.abs(s.z - z) < s.length / 2 + bentReach) }, sign)
        : edge(line, sign);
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
        (p.assaultId !== null || p.forwardPost || side * (p.x - edgeBy(front, side, p.z)) < 0),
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
    const screen = g.assaults.screen?.team === team ? g.assaults.screen : undefined;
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
            // A mortarman at his tube was picked, and on losing it ran at the trench wall till the wave was over.
            p.mountedGun === undefined &&
            !p.downed &&
            p.ammo >= Math.min(10, Math.ceil(weaponProfile(p).magazine * 0.6)) &&
            !p.mantle &&
            !p.hop &&
            !p.fall &&
            !p.duckUntil &&
            !p.forwardPost &&
            p.assaultId === null &&
            !sectionOf(g, p.id) &&
            !artilleryThreat(g, p) &&
            // A push forms up from the whole trench around each point as
            // its bombardment lifts, and so does an attack's wave; other
            // launches take the men on the step.
            (pushNow || (wave && !push)
              ? dist(p, launch) < dominationWaves.formUp && Math.abs(p.z - launch.z) < 12
              : p.y > 0.65 && p.y < 1.5 && dist(p, launch) < 4),
        );
        const first = near.slice().sort((a, b) => dist(launch, a) - a.depth * 2 - (dist(launch, b) - b.depth * 2))[0];
        const nearest = far.slice().sort((a, b) => dist(first, a) - a.depth * 2 - (dist(first, b) - b.depth * 2))[0];
        const flag =
          surgeFlag ??
          flags.find((f) => f.id === screen?.objective) ??
          flags
            .slice()
            .sort(
              (a, b) =>
                dist(a, nearest) +
                active.filter((m) => m.objective === a.id).length * 24 -
                (dist(b, nearest) + active.filter((m) => m.objective === b.id).length * 24),
            )[0];
        const target = flag
          ? { x: flag.x, z: flag.z }
          : opposing.sections
              .map((s) => ({ x: s.x + side * 1.6, z: s.stepZ ?? s.z }))
              .sort((a, b) => dist(a, nearest) - dist(b, nearest))[0];
        // On a widened field the hole past the middle is still 30 m short:
        // a wave gathers for its rush in the last one before the flag.
        const last =
          wave && flag && g.map.layoutWiden
            ? far.slice().sort((a, b) => dist(a, target) - a.depth * 2 - (dist(b, target) - b.depth * 2))[0]
            : nearest;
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
    if (wave && !push) {
      const ready = (list: typeof candidates) => list.reduce((n, c) => n + Math.min(c.members.length, assaultWaves.members), 0);
      if (screen) {
        // Over the top as the screen thickens, and whoever is ready after
        // them while it stands.
        if (g.tick < screen.startedAt + assaultScreen.goTicks) continue;
        if (g.tick >= screen.startedAt + assaultScreen.holdTicks) g.assaults.screen = undefined;
      } else if (ready(candidates) < assaultWaves.muster || candidates.length < 2) continue;
      else if (!activeBarrage(g)) {
        if (g.assaults.screenedAt !== undefined && g.tick < g.assaults.screenedAt + assaultScreen.everySeconds * 30) continue;
        // The flag most of the wave would make for.
        const flag = flags
          .map((f) => ({ f, men: ready(candidates.filter((c) => c.objective === f.id)) }))
          // Turn about, so every flag that must fall is pressed at once.
          .sort((a, b) => Number(a.f.id === g.assaults.screened) - Number(b.f.id === g.assaults.screened) || b.men - a.men)[0]?.f;
        if (flag) {
          startScreen(g, team, flag);
          continue;
        }
      }
    }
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
        departure: { x: edgeBy(front, side, launch.z), z: launch.z },
        approach: { x: edgeBy(opposing, -side, target.z), z: target.z },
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

// Past the front trench nobody goes over in waves: men come up behind the
// ground just won and make for the next line's flags. The batteries keep
// laying the same screens in front of those, one flag then the other.
function screenLaterFlags(g: Game) {
  const o = g.offensive,
    a = g.assaults;
  if (!o || o.phase < 1 || activeBarrage(g)) return;
  if (a.screen && g.tick >= a.screen.startedAt + assaultScreen.holdTicks) a.screen = undefined;
  if (a.screen || (a.screenedAt !== undefined && g.tick < a.screenedAt + assaultScreen.everySeconds * 30)) return;
  const flags = openFlags(g)
    .map((i) => g.sectors[i])
    .filter((f) => f.owner !== o.attacker || f.contested);
  const flag = flags.find((f) => f.id !== a.screened) ?? flags[0];
  if (flag) startScreen(g, o.attacker, flag);
}

function startScreen(g: Game, team: Team, flag: { id: string; x: number; z: number }) {
  const side = team === "blue" ? -1 : 1;
  g.assaults.screen = {
    team,
    objective: flag.id,
    target: { x: flag.x + side * assaultScreen.short, z: flag.z },
    startedAt: g.tick,
    fired: 0,
  };
  g.assaults.screenedAt = g.tick;
  g.assaults.screened = flag.id;
}

// Hands the screen's smoke shells over one after another, from its middle out.
function layScreen(g: Game) {
  const s = g.assaults.screen;
  if (!s) return;
  const every = assaultScreen.spreadTicks / assaultScreen.shells;
  while (s.fired < assaultScreen.shells && g.tick >= s.startedAt + s.fired * every) {
    const k = s.fired++,
      step = ((k % 2 ? 1 : -1) * Math.ceil(k / 2) * assaultScreen.width) / assaultScreen.shells;
    launchShell(g, { x: s.target.x, z: s.target.z + step }, -1, -1, s.team, false, false, undefined, "creep", "smoke");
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
    g.gas.clouds.some((c) => c.team === team && g.tick < c.landAt)
  )
    return g.tick;
  g.artillery.readyAt[team] = g.tick + artilleryRules.cooldown;
  const near = line.sections.slice().sort((a, b) => Math.abs(a.z - flag.z) - Math.abs(b.z - flag.z))[0];
  const mission = layMission(g, { actor: actor.id, team, target: near, radius: artilleryRules.scatterRadius });
  // Over the top as the last shells fall on the far trench.
  return mission.firstImpactAt + artilleryRules.barrageDuration - dominationWaves.leanSeconds * 30;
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
    c.x = c.z = 0;
    c.fire = false;
    c.aim = false;
    c.smoke = true;
    Object.assign(c, lobSmoke(g.map, p, target));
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
  // Regrouping in each bowl supplies pauses between the exposed sprints.
  // In domination the last leg runs into the defenders' trench: men who
  // can see a foe fight their way in at a walk instead of sprinting past
  // with their rifles shouldered.
  if (!g.offensive && stage === 2 && c.fire) {
    c.x = (destination.x - p.x) / Math.max(0.7, distance);
    c.z = (destination.z - p.z) / Math.max(0.7, distance);
    p.mode = "Fighting into trench";
    return c;
  }
  crossOpenGround(g, p, c, destination);
  p.mode = "Advancing with squad";
  return c;
}

/** Runs straight at a place no walking route reaches, climbing out of and into trenches on the way. */
export function crossOpenGround(g: Game, p: Soldier, c: Command, destination: Vec) {
  const distance = dist(p, destination);
  c.x = (destination.x - p.x) / Math.max(0.7, distance);
  c.z = (destination.z - p.z) / Math.max(0.7, distance);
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
}
