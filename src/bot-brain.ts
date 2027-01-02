import { knownFlags } from "./flag-reports";
import { antiTankHunt, blockAntiTankHunt, antiTankBotAim } from "./anti-tank";
import { evadeMine } from "./mine";
import { evadeMoment, momentDuty, momentGoal, momentUnroutable } from "./moments";
import { evadeArtillery } from "./artillery";
import { assaultCommand } from "./assault";
import { elbowRoom } from "./bot-elbow-room";
import { angleDelta, awarenessSample, canNotice, freshAwareness, observeTarget, semiAutoIntent, turnToward } from "./awareness";
import { battlePerformance } from "./engine/battle-performance";
import { holdsUnderContact, holdStance } from "./bot-contact";
import { emplacementBotCommand } from "./bot-emplacement";
import { respectTarget } from "./ai/engage";
import { fieldGunBotCommand, fieldGunPost } from "./bot-field-gun";
import { mortarBotCommand } from "./bot-mortar";
import { garrisonPost } from "./bot-garrison";
import { nestBotCommand } from "./bot-nest";
import { observerBotCommand, observerGoal, observerUnroutable } from "./bot-observer";
import { botWorkRules, dueOn } from "./ai/scheduler";
import { gunCarBotCommand } from "./bot-gun-car";
import { sidecarBotCommand } from "./bot-sidecar";
import { unstick } from "./bot-unstick";
import { chargeCommand, startLoneCharge, charging, chargingOver, chargeRules } from "./charge";
import { reactionCoverCommand, braceCommand } from "./combat-reaction";
import { type Command, idle } from "./command";
import { eyeHeightOf } from "./crouch";
import { ctfGoal, ctfGoalUnroutable, ctfBotCommand } from "./ctf";
import { flagOccupant } from "./domination";
import { downedBotCommand, rescueBotCommand, dressBotCommand, targetable } from "./downed";
import { medicBotCommand } from "./medic";
import { barricadeBotCommand } from "./barricade-men";
import { engineerBotCommand } from "./bot-engineer";
import { spyBotCommand } from "./bot-spy";
import { sapperBotCommand } from "./sapper";
import { clamp } from "./engine/vec";
import { botFlareTarget } from "./flares";
import { botGuns } from "./bot-guns";
import { escapeGas } from "./gas";
import { clearLane, comradeInLine } from "./bot-fire-lane";
import { evadeGrenade } from "./bot-grenade";
import { attentive, foeAtHand } from "./bot-foe-at-hand";
import { steadyStance } from "./bot-steady";
import { columnBotCommand } from "./grey-columns";
import { armoured } from "./iron-rules";
import { holdBotCommand, holdPart } from "./hold-men";
import { jobBotCommand, jobPart } from "./bot-job";
import { flagJobBotCommand, flagJobPart } from "./bot-flag-jobs";
import { ordersBotCommand, ordersPart } from "./bot-orders";
import { ironBotCommand, ironPart } from "./iron-trooper";
import { crewBotCommand, crewPart } from "./missions/crew";
import { sectionBotCommand, sectionPart, sectionRouted, sectionUnroutable } from "./section";
import { sectionOf } from "./section-roster";
import { maskedBotAim } from "./hip-fire";
import { moraleBotCommand } from "./ai/morale";
import { reportSighting } from "./ai/picture";
import { coveredRules, flankPoint, flankUnreachable, flankWaits, goingRound } from "./ai/section";
import { hiveSoldier, rememberTarget, scoredTarget } from "./ai/targets";
import { storming, stormPoint, stormSmoke } from "./ai/storm";
import { goingOver, waitInLine, waveFlag, wavePlace, wavePoint, waveRules, waveSmoke } from "./ai/wave";
import { calledFlag } from "./ai/call";
import { lullCommand, spares } from "./lull";
import { slipsBy } from "./squad-job";
import { jobManCommand, shieldedBy } from "./job-men";
import { justBack } from "./safe-spawn";
import { mapTraits } from "./map-traits";
import { heldFire } from "./ai/stand";
import { keepsPlace, lieLow, planStandMove, standReady } from "./bot-stand";
import { musterPart, waitForWhistle } from "./muster";
import { breachVault, dist, groundHeight, mantleLanding, walkSegment, walkWork } from "./map";
import { botMeleeIntent } from "./melee";
import { pathfind } from "./navigation";
import { routeTo, villageRoute, wayFor } from "./bot-route";
import { searchWork } from "./engine/nav/search";
import { sightLimit } from "./night";
import { objectiveOpen } from "./offensive";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { firingPosition, exposedAimHeight, rifleHeight, projectileRange } from "./combat-rules";
import { botEngagementCap, botLongAim, botReach, lineReach } from "./bot-settings";
import { smokeBlocks } from "./smoke";
import {
  audible,
  checkCorners,
  collapseEscape,
  formUp,
  grenadeCommand,
  heard,
  listen,
  overwatchHold,
  reloadCallout,
  reportContact,
  squadContact,
  squadFeatures,
  squadObjective,
  squadOf,
  stackAtDoor,
  suppressiveFire,
  threatScore,
} from "./squads";
import { stretcherBotCommand } from "./stretcher";
import { suppressionCommand } from "./suppression";
import { inTheWater, swimming, wayAshore } from "./swimming";
import { swingWinchGoal } from "./swing-bridge";
import { holdsFire, planAmbush } from "./ambush";
import { usesVillageTactics, planVillageMove, villageCover, villageSteering, screenCrossing, walkLeft } from "./village-tactics";
import { botHoldsFire } from "./weapon-heat";
import { weaponProfile } from "./weapons";
import { zeroHourBotCommand } from "./zero-hour";
import { botAimHeight, botAimOffset, safeBotDestination, senses } from "./bot-aim";

// Per-soldier variation keeps attention breaks/reactions staggered without
// consuming the gameplay RNG or changing projectile randomness.
export const botAttentionSample = awarenessSample;
export function beginBotFocus(g: Game, p: Soldier) {
  const min = Math.max(1, g.botSettings.focusMinTicks),
    max = Math.max(min, g.botSettings.focusMaxTicks);
  p.focusUntil = g.botSettings.focusMaxTicks > 0 ? g.tick + min + Math.floor(botAttentionSample(p, g.tick, 17) * (max - min + 1)) : 0;
  g.emit({
    type: "botAttention",
    actor: p.id,
    target: p.target,
    phase: "acquired",
    until: p.focusUntil,
  });
}
export function changeBotTarget(g: Game, p: Soldier, target: number) {
  if (p.target >= 0)
    g.emit({
      type: "botAttention",
      actor: p.id,
      target: p.target,
      phase: "lost",
      until: g.tick,
    });
  // A hive soldier taking back the man he lost a moment ago carries on with
  // his reaction and sights as they were (src/ai/targets.ts).
  const resumed = hiveSoldier(g, p) ? rememberTarget(g, p, p.target, target) : undefined;
  if (target >= 0 && resumed === undefined) {
    const nextLook = p.awareness.nextLook;
    p.awareness = freshAwareness();
    p.awareness.nextLook = nextLook;
  } else if (target < 0) p.awareness.visible = false;
  p.target = target;
  p.spottedAt = resumed ?? g.tick;
  p.focusUntil = 0;
  if (target >= 0) beginBotFocus(g, p);
}
// Team size from which bots think every other tick (Game.botThinkStride).
export const largeBattleTeamSize = 48;
// A bot's order carried into a tick it doesn't think on: keep moving, aiming,
// holding the trigger and stance, but don't repeat one-shot presses.
export function carryCommand(c: Command, keepMoving = true): Command {
  // Undefined rather than left out: every command keeps one shape (idle).
  const kept: Command = {
    ...c,
    artillery: undefined,
    flare: undefined,
    gasStrike: undefined,
    grenade: false,
    smoke: undefined,
    interact: undefined,
    deployGun: undefined,
    packGun: undefined,
    redeploy: undefined,
    gasMask: undefined,
    whistle: undefined,
    valour: undefined,
    order: undefined,
    equip: undefined,
    loadout: undefined,
    throwSpeed: undefined,
    build: undefined,
  };
  // Arriving at the last point of its route, stand rather than step past it.
  if (!keepMoving) {
    kept.x = kept.z = 0;
    kept.sprint = false;
  }
  return kept;
}
export function botCommand(g: Game, p: Soldier): Command {
  // Whole counts are taken apart before they are turned into units: the
  // running totals are shared by every game in the process, and a difference
  // of two large sums in fifths would carry their rounding into the count.
  const nodes = searchWork.expanded,
    samples = walkWork.samples;
  const start = battlePerformance.begin();
  searchWork.room = botWorkRules.ceiling * g.scheduler.pace - g.scheduler.usedAll(g.tick);
  searchWork.floor = botWorkRules.decisionFloor;
  try {
    return steadyStance(g, p, lullCommand(g, p, jobManCommand(g, p) ?? jobBotCommand(g, p, pickBotCommand(g, p))));
  } finally {
    searchWork.room = Infinity;
    searchWork.floor = Infinity;
    g.scheduler.charge(g.tick, "think", searchWork.expanded - nodes + (walkWork.samples - samples) / botWorkRules.samplesPerUnit);
    battlePerformance.end("bots", start);
  }
}
// Down, a bot lies still and fights with the pistol; sent to a downed
// comrade, it goes to help; lightly wounded and out of the fight, it
// dresses the wound.
export function pickBotCommand(g: Game, p: Soldier): Command {
  if (p.downed) return downedBotCommand(chooseBotCommand(g, p));
  // In steel plate he comes straight on (src/iron-trooper.ts).
  if (armoured(p)) return ironBotCommand(g, p, () => chooseBotCommand(g, p));
  // In a gun car on an attack he drives, fires or rides, and nothing else (src/bot-gun-car.ts).
  const inCar = gunCarBotCommand(g, p);
  if (inCar) return inCar;
  // From a grenade everybody runs, whatever he was about (src/bot-grenade.ts).
  const bomb = evadeGrenade(g, p);
  if (bomb) return bomb;
  // In the canal he swims for the bank before all else: he used to stop halfway over to dress a wound.
  const swim = swimBotCommand(g, p);
  if (swim) return unstick(g, p, swim);
  if (g.mission) return crewBotCommand(g, p, unstick(g, p, chooseBotCommand(g, p)));
  // At a field gun's sights the layer does nothing else (src/bot-field-gun.ts).
  if (p.mountedGun !== undefined && g.emplacements.get(p.mountedGun)?.field)
    return fieldGunBotCommand(g, p, { ...idle(), yaw: p.yaw, pitch: p.pitch, crouch: true });
  // A bot wedged where its route can't leave from steps off (src/bot-unstick.ts).
  // On a motorcycle nobody stops to drag a comrade or dress a wound (src/bot-sidecar.ts).
  const spying = spyBotCommand(g, p);
  if (spying) return spying;
  // Nor with an enemy a few steps off (src/bot-foe-at-hand.ts): the wounded wait until he is dealt with.
  const riding = p.sidecar !== undefined || foeAtHand(g, p);
  return (
    (riding
      ? undefined
      : (stretcherBotCommand(g, p, () => chooseBotCommand(g, p)) ??
        rescueBotCommand(g, p, () => chooseBotCommand(g, p)) ??
        dressBotCommand(g, p) ??
        medicBotCommand(g, p, () => chooseBotCommand(g, p)) ??
        sapperBotCommand(g, p, () => chooseBotCommand(g, p)) ??
        engineerBotCommand(g, p, () => chooseBotCommand(g, p)) ??
        barricadeBotCommand(g, p, () => chooseBotCommand(g, p)))) ??
    elbowRoom(
      g,
      p,
      unstick(
        g,
        p,
        (sectionOf(g, p.id)
          ? sectionBotCommand
          : g.hold
            ? holdBotCommand
            : g.orders
              ? ordersBotCommand
              : g.flagJobs
                ? flagJobBotCommand
                : columnBotCommand)(
          g,
          p,
          zeroHourBotCommand(
            g,
            p,
            fieldGunBotCommand(
              g,
              p,
              mortarBotCommand(
                g,
                p,
                sidecarBotCommand(
                  g,
                  p,
                  nestBotCommand(
                    g,
                    p,
                    emplacementBotCommand(
                      g,
                      p,
                      observerBotCommand(
                        g,
                        p,
                        moraleBotCommand(
                          g,
                          p,
                          () => chooseBotCommand(g, p),
                          g.tactics ? storming(g, p, squadOf(g, p)) || goingOver(g, p) : false,
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    )
  );
}
// In the canal a bot neither fights nor takes cover: it swims on along its
// route, or for the nearest landing steps, and climbs out (src/swimming.ts).
export function swimBotCommand(g: Game, p: Soldier): Command | undefined {
  if (!swimming(g.map, p)) return undefined;
  const c = { ...idle(), yaw: p.yaw, pitch: p.pitch };
  // Sent to a place in the water (his column's line across it, say), he would tread water there for good.
  const goal = [p.path[p.path.length - 1], p.villagePlan?.goal, g.sectors[p.objective]].find((at) => at && !inTheWater(g.map, at));
  if (!p.path.length || g.tick >= p.nextThink || inTheWater(g.map, p.path[p.path.length - 1])) {
    p.nextThink = g.tick + 30;
    p.path = goal ? pathfind(p, goal, g.map, true) : [];
    if (!p.path.length) p.path = wayAshore(g.map, p, goal);
  }
  while (p.path.length > 1 && dist(p, p.path[0]) < 1) p.path.shift();
  const dest = p.path[0];
  if (!dest) return c;
  const d = Math.max(0.1, dist(p, dest));
  c.x = (dest.x - p.x) / d;
  c.z = (dest.z - p.z) / d;
  p.mode = "Swimming";
  return c;
}
// A look's sight test: smoke and foliage, then the ray.
function sightClear(g: Game, p: Soldier, q: Soldier): boolean {
  const from = { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z },
    to = { x: q.x, y: q.y + exposedAimHeight(g.map, q), z: q.z };
  return !smokeBlocks(g, from, to) && g.collision.ray(from, to) > 0.99;
}
// A soldier by id: his place in the roster, where he nearly always stands.
// Looking through all of it several times a decision (all 128 for a bot with
// no target) cost more than the decision's own sums.
function soldierById(g: Game, id: number): Soldier | undefined {
  if (id < 0) return undefined;
  const q = g.players[id];
  return q?.id === id ? q : g.players.find((other) => other.id === id);
}
// Distant men (past the close reach) a look sweeps.
export const farLookRules = { perLook: 1 };
export function chooseBotCommand(g: Game, p: Soldier): Command {
  const swim = swimBotCommand(g, p);
  if (swim) return swim;
  const clear = evadeMine(g, p) ?? evadeMoment(g, p);
  if (clear) return clear;
  // A whistled charge runs on through falling shells: one near burst used to send the whole line back to its shelters.
  // Nor does a man with a place in a line leave it, attacking or defending: he lies low there, or runs on to it (src/bot-stand.ts).
  const low = lieLow(g, p);
  if (low) return low;
  const evasion = chargingOver(g, p) || keepsPlace(g, p) ? null : evadeArtillery(g, p);
  // Under cover from the shells he still answers an enemy who is on top of him (src/bot-foe-at-hand.ts).
  if (evasion && !(p.mode === "Artillery shelter" && foeAtHand(g, p))) return evasion;
  const gasEscape = escapeGas(g, p);
  if (gasEscape) return gasEscape;
  const escape = collapseEscape(g, p);
  if (escape) return escape;
  const charge = chargeCommand(g, p);
  if (charge) return charge;
  const coverReaction = goingOver(g, p) || goingRound(g, p, g.tactics && squadOf(g, p)) ? null : reactionCoverCommand(g, p);
  if (coverReaction) return coverReaction;
  const duck = suppressionCommand(g, p);
  if (duck) return braceCommand(g, p, duck);
  const c = idle();
  const squad = g.tactics ? squadOf(g, p) : undefined;
  botGuns(g, p, squad, c);
  c.flare = botFlareTarget(g, p) ?? undefined;
  // A self-loader is topped up at a third: ten rounds are never fifteen.
  const topUp = p.weapon === "serviceRifle" ? 2 : p.weapon === "rifle" ? Math.min(15, weaponProfile(p).magazine / 3) : 15;
  c.reload = p.ammo < 1 || (p.ammo < topUp && p.target < 0);
  c.yaw = p.yaw;
  c.pitch = p.pitch;
  if (stormSmoke(g, p, squad, c) || waveSmoke(g, p, c)) return c;
  if (momentDuty(g, p)) return { ...c, interact: true };
  // A capture-the-flag order, or for the anti-tank kit an enemy tank to hunt
  // down (src/anti-tank.ts), outranks the firing step or the flag.
  // A player's section goes where he sends it (src/section.ts), and men he has
  // whistled for come to him (src/muster.ts).
  const part =
    (g.mission ? crewPart(g, p) : (ironPart(g, p) ?? holdPart(g, p) ?? ordersPart(g, p) ?? jobPart(g, p) ?? flagJobPart(g, p))) ??
    sectionPart(g, p) ??
    musterPart(g, p);
  // Sent somewhere, he drops whatever position he had picked for himself.
  if (part) p.villagePlan = null;
  const ctfRaid = part ? undefined : ctfGoal(g, p),
    hunt = (part ?? ctfRaid) ? undefined : antiTankHunt(g, p);
  // Some attackers on the Nimy bank make for the swing bridge's gear.
  // Riflemen called up to crew a field gun walk to its seat.
  // One rifleman a side goes up to an observation post (src/bot-observer.ts).
  const gunPost = (part ?? ctfRaid ?? hunt) ? undefined : (fieldGunPost(g, p) ?? garrisonPost(g, p)),
    observer = (part ?? ctfRaid ?? hunt ?? gunPost) ? undefined : observerGoal(g, p);
  const raid = part?.goal ?? ctfRaid ?? hunt ?? gunPost ?? observer ?? swingWinchGoal(g, p) ?? momentGoal(g, p);
  const station = raid ? undefined : firingPosition(g, p),
    over = !raid && goingOver(g, p),
    hidden = !raid && !station && !over && goingRound(g, p, squad);
  if (g.tick >= p.nextThink && p.assaultId === null) {
    p.nextThink = g.tick + 30;
    const ordered = station || raid ? undefined : (calledFlag(g, p) ?? waveFlag(g, p) ?? squadObjective(g, p));
    if (part) sectionRouted(g, p);
    if (part?.over) p.path = [];
    else if (raid) {
      p.path = routeTo(g, p, raid);
      if (!p.path.length && dist(p, raid) > 1) {
        if (ctfRaid) ctfGoalUnroutable(g, p);
        else if (hunt) blockAntiTankHunt(g, p);
        else if (observer) observerUnroutable(g, p);
        else if (!part) momentUnroutable(g, p);
        else if (part) sectionUnroutable(g, p);
      }
    } else if (station) p.path = pathfind(p, station, g.map, true);
    else if (ordered !== undefined) {
      p.objective = ordered;
      // The flank party of a squad on its fix-and-flank drill walks round to
      // the side of the flag first (src/ai/section.ts).
      // A squad gathering to storm the keep walks to its forming-up point
      // and waits there for the go (src/ai/storm.ts).
      const ambush = planAmbush(g, p, wayFor(g, p));
      // So does a man of a wave, and on the whistle runs for the flag with it (src/ai/wave.ts).
      const forming = g.ctf || ambush ? null : (stormPoint(g, p, squad) ?? wavePlace(g, p));
      const run = forming || ambush ? null : wavePoint(g, p);
      // A place in the line, or a run, in place of any post he had picked.
      if (run || (forming && wavePlace(g, p))) p.villagePlan = null;
      const round = g.ctf || forming || run || ambush ? null : flankPoint(g, p, squad);
      // At the end of a covered way he waits for the rest of his squad.
      const waits = !!round && flankWaits(p, squad);
      const goal = forming && !forming.there ? forming.at : (run ?? (waits ? null : round));
      const way = goal ? routeTo(g, p, goal) : [];
      if (round && !waits && !way.length) flankUnreachable(p, squad);
      if (ambush || planStandMove(g, p, wayFor(g, p))) {
        // He has his window, or his place in the flag's line, and the way to it.
      } else if (forming?.there || waits) p.path = [];
      else if (way.length) p.path = way;
      else if (usesVillageTactics(g.map)) planVillageMove(g, p, villageRoute(g, p));
      else p.path = wayFor(g, p)(p, g.sectors[p.objective]);
      // A mission's field may have no flags to go to.
    } else if (!g.sectors.length) p.path = [];
    else {
      const ranks = knownFlags(g, p.team).map((s, i) => ({
        i,
        open: objectiveOpen(g, i),
        weight:
          dist(p, s) +
          (s.owner === p.team ? 32 : -(s.draw ?? 0)) +
          (s.contested ? -10 : 0) +
          g.players.filter((q) => q !== p && q.team === p.team && q.objective === i).length * 14,
      }));
      ranks.sort((a, b) => Number(b.open) - Number(a.open) || a.weight - b.weight);
      const current = ranks.find((rank) => rank.i === p.objective)!;
      if (!current.open || ranks[0].weight + 12 < current.weight) p.objective = ranks[0].i;
      if (usesVillageTactics(g.map)) planVillageMove(g, p, villageRoute(g, p));
      else p.path = wayFor(g, p)(p, g.sectors[p.objective]);
    }
  }
  // The farthest any line reaches; each enemy's own reach is read from the
  // ground between (lineReach): farther across open fields than through woods.
  const range = botReach(g.botSettings);
  // A man on his way to steal a flag runs on past the guards (src/bot-foe-at-hand.ts).
  if (p.target >= 0 && p.focusUntil > 0 && g.botSettings.focusMaxTicks > 0 && g.tick >= p.focusUntil && (ctfRaid || !attentive(g, p))) {
    const min = g.botSettings.distractionMinTicks,
      max = Math.max(min, g.botSettings.distractionMaxTicks);
    p.distractedUntil = g.tick + min + Math.floor(botAttentionSample(p, g.tick, 53) * (max - min + 1));
    g.emit({
      type: "botAttention",
      actor: p.id,
      target: p.target,
      phase: "distracted",
      until: p.distractedUntil,
    });
    p.distractedFrom = p.target;
    p.target = -1;
    p.spottedAt = g.tick;
    p.focusUntil = 0;
    p.awareness.confidence = 0;
    p.awareness.visible = false;
  }
  if (g.tick >= p.distractedUntil && (g.botSettings.awareness ? g.tick >= p.awareness.nextLook : dueOn(g.tick, p.id, 3))) {
    p.awareness.nextLook = g.tick + 5 + (p.id % 5);
    // Past the close reach a look sweeps only a couple of distant men: the
    // sight rays there are long and mostly blocked, and were most of the
    // cost of the open-ground reach.
    let farLooks = 0;
    // Nobody turns on a man who has only just come back. Training sets its own marks.
    const spared = !mapTraits(g.map).practice;
    const visible = (q: Soldier) => {
      if (
        q.team === p.team ||
        !targetable(g, q) ||
        (spared && justBack(g, q)) ||
        !(canNotice(g, p, q) || (!!g.tactics && audible(g, p, q)))
      )
        return false;
      const d = dist(q, p);
      // At night an unlit soldier is only seen close up (src/night.ts).
      if (d >= Math.min(lineReach(g.map, p, q, range) * senses(g, p).sight, sightLimit(g, q))) return false;
      if (holdsFire(p, d) || heldFire(g, p, d) || spares(g, p, d) || slipsBy(g, p, q, d) || shieldedBy(g, p, q, d)) return false;
      if (d > botEngagementCap && q.id !== p.target && ++farLooks > farLookRules.perLook) return false;
      return sightClear(g, p, q);
    };
    const existing = soldierById(g, p.target);
    // Each enemy's distance once, not again at every comparison of the sort.
    const ranged: { q: Soldier; d: number }[] = [];
    for (const q of g.players) {
      if (q.team === p.team || Math.abs(q.x - p.x) >= range || Math.abs(q.z - p.z) >= range || !targetable(g, q)) continue;
      const d = dist(q, p);
      if (d < range && d < lineReach(g.map, p, q, range)) ranged.push({ q, d });
    }
    // With squad tactics, the most dangerous visible enemy among the nearest
    // few comes first; otherwise the nearest.
    // On the hive brain, a cost weighed over the nearest few (src/ai/targets.ts).
    let target: Soldier | undefined;
    if (hiveSoldier(g, p)) target = scoredTarget(g, p, ranged, existing, visible);
    else {
      const near = ranged
        .sort((a, b) => a.d - b.d)
        .slice(0, 6)
        .map((r) => r.q);
      if (g.tactics) near.sort((a, b) => threatScore(g, p, a) - threatScore(g, p, b));
      target = existing && visible(existing) ? existing : near.find(visible);
    }
    if ((target?.id ?? -1) !== p.target) changeBotTarget(g, p, target?.id ?? -1);
    if (target) {
      observeTarget(g, p, target, target.y + botAimHeight(g, p, target));
      reportContact(g, p, target);
      reportSighting(g, p, target);
    } else listen(g, p);
  }
  const aimed = soldierById(g, p.target);
  let target = aimed && targetable(g, aimed) ? aimed : undefined;
  if (target && p.focusUntil === 0 && g.botSettings.focusMaxTicks > 0) beginBotFocus(g, p);
  if (
    target &&
    (smokeBlocks(
      g,
      { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z },
      {
        x: target.x,
        y: target.y + exposedAimHeight(g.map, target),
        z: target.z,
      },
    ) ||
      ((target.crouched || (g.tick >= p.awareness.nextTrigger && g.tick >= p.nextShot)) &&
        g.collision.ray(
          { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z },
          {
            x: target.x,
            y: target.y + exposedAimHeight(g.map, target),
            z: target.z,
          },
        ) < 0.99))
  ) {
    changeBotTarget(g, p, -1);
    target = undefined;
  }
  // Going over with a wave he runs on past men he can see, until one is close.
  if (over && target && dist(p, target) > waveRules.fightWithin) target = undefined;
  // So does a man on a covered way, who would give the squad away.
  if (hidden && target && dist(p, target) > coveredRules.fightWithin) target = undefined;
  p.awareness.confidence = clamp(p.awareness.confidence + (target && p.awareness.visible ? 1 / 30 : -1 / 20), 0, 1);
  if (startLoneCharge(g, p, target)) return chargeCommand(g, p) ?? c;
  if (botMeleeIntent(g, p, target, c)) return c;
  const objective = raid ?? station ?? p.villagePlan?.goal ?? g.sectors[p.objective];
  while (
    p.path.length &&
    (!g.map.buildings || Math.abs(p.y - (p.path[0].y ?? groundHeight(p.path[0].x, p.path[0].z, g.map))) < 0.24) &&
    dist(p, p.path[0]) < (station ? (p.path.length === 1 ? 0.15 : 0.6) : 1) &&
    (p.path.length === 1 || walkSegment(p, p.path[1], g.map))
  )
    p.path.shift();
  const dest = safeBotDestination(g, p);
  if (
    dest &&
    (walkLeft(p, objective) > (p.villagePlan ? 0.8 : station ? 0.15 : raid ? 1 : 4) ||
      (usesVillageTactics(g.map) && !flagOccupant(g, p, g.sectors[p.objective])))
  ) {
    const d = dist(p, dest);
    c.x = (dest.x - p.x) / Math.max(0.1, d);
    c.z = (dest.z - p.z) / Math.max(0.1, d);
    c.sprint = !target;
    p.mode = "Navigate";
    // The next step of the route climbs through a blast hole: face it and go.
    if (d < 2.4 && !p.mantle && !p.crouched && g.tick >= p.nextMantle && !walkSegment(p, dest, g.map) && breachVault(p, dest, g.map)) {
      c.mantle = true;
      c.sprint = false;
      c.yaw = Math.atan2(dest.x - p.x, -(dest.z - p.z));
      p.mode = "Climbing through breach";
    }
    if (
      g.tactics &&
      !over &&
      !hidden &&
      !formUp(g, p, c) &&
      !stackAtDoor(g, p, c) &&
      !overwatchHold(g, p, c, !!target, (at) => villageCover(g, p, at, true)) &&
      !target
    )
      checkCorners(g, p, c);
  } else {
    const flag = g.scoring === "domination" ? g.sectors.find((s) => flagOccupant(g, p, s)) : undefined;
    p.mode = flag
      ? flag.contested
        ? "Contesting flag"
        : flag.owner === p.team
          ? "Defending flag"
          : "Capturing flag"
      : station
        ? "Firing step"
        : "Capture";
    if (station) c.yaw = p.team === "blue" ? Math.PI / 2 : -Math.PI / 2;
  }
  // Men who have arrived don't shove, which pressed them at a full trench's
  // walls: they step aside for each other (src/bot-elbow-room.ts).
  const personal = station ? 0.75 : 1.4,
    alone = !!p.villagePlan || p.mode === "Capture";
  for (const q of g.players)
    if (
      (!alone || q.team !== p.team) &&
      q !== p &&
      q.hp > 0 &&
      // A box test first: the exact distance only for those close by.
      Math.abs(p.x - q.x) < personal &&
      Math.abs(p.z - q.z) < personal &&
      dist(p, q) < personal
    ) {
      const d = Math.max(0.1, dist(p, q));
      c.x += ((p.x - q.x) / d) * 0.7;
      c.z += ((p.z - q.z) / d) * 0.7;
    }
  // A short lapse of attention mid-fight is not a cue to set off along the
  // route again: the enemy is still there, so keep the same footing on him.
  const lost = !target && !station && !hidden && g.tick < p.distractedUntil ? soldierById(g, p.distractedFrom) : undefined,
    lapsed = lost && lost.hp > 0 ? lost : undefined;
  let holding = false;
  // The man of his own side who stands in his line of fire (src/bot-fire-lane.ts).
  let mate: Soldier | undefined;
  if (lapsed) {
    if (!p.villagePlan) {
      c.x *= 0.2;
      c.z *= 0.2;
      c.sprint = false;
    }
    respectTarget(p, lapsed, c, !!p.villagePlan);
    const range = dist(p, lapsed);
    if (!raid && !storming(g, p, squad) && holdsUnderContact(g, p, range)) {
      holding = true;
      holdStance(g, p, c, range);
    }
  }
  if (target) {
    p.mode = "Engage";
    const d = dist(p, target);
    // A charger runs straight at you in the open: easier to lead and to hit.
    const exposed = charging(target);
    const error = botAimOffset(
      p,
      g.tick,
      (exposed ? chargeRules.chargerAim : 1) *
        botLongAim(d) *
        g.settingsOf(p.team).aimError *
        (p.weapon === "machineGun" ? 1.35 : 1) *
        (1 + p.suppression * 1.5 + (g.botSettings.awareness ? (1 - p.awareness.confidence) * 0.8 + Math.hypot(p.vx, p.vz) * 0.08 : 0)),
    );
    const seen =
      g.botSettings.awareness && p.awareness.observed
        ? p.awareness.observed
        : {
            x: target.x,
            y: target.y + botAimHeight(g, p, target),
            z: target.z,
          };
    const velocity = g.botSettings.awareness ? p.awareness.velocity : { x: target.vx, z: target.vz };
    // Aim from delayed observations and estimated movement, not live target velocity.
    const rx = seen.x - p.x,
      rz = seen.z - p.z;
    const speed = weaponProfile(p).projectileSpeed;
    const a = velocity.x ** 2 + velocity.z ** 2 - speed ** 2;
    const b = 2 * (rx * velocity.x + rz * velocity.z);
    const lead = clamp((-b - Math.sqrt(Math.max(0, b * b - 4 * a * d * d))) / (2 * a), 0, projectileRange / speed);
    const estimate = g.botSettings.awareness
      ? Math.min(0.7, lead) * (exposed ? chargeRules.chargerLead : 0.35 + awarenessSample(p, p.spottedAt, 337) * 0.35)
      : lead;
    const aimX = rx + velocity.x * estimate,
      aimZ = rz + velocity.z * estimate;
    const aimDistance = Math.hypot(aimX, aimZ);
    const aimYaw = Math.atan2(aimX, -aimZ);
    // Engagement commands use ADS, including the optional driver in slot zero.
    const eyeHeight = p.y + eyeHeightOf(p);
    c.yaw = aimYaw + error.yaw;
    c.pitch = Math.atan2(seen.y - eyeHeight, aimDistance) + error.pitch;
    if (g.botSettings.awareness) {
      c.yaw = turnToward(p.yaw, c.yaw, 0.075);
      c.pitch = p.pitch + clamp(c.pitch - p.pitch, -0.035, 0.035);
    }
    c.aim = true;
    c.sprint = false;
    c.fire =
      g.tick - p.spottedAt >=
        g.settingsOf(p.team).reactionTicks +
          Math.floor(
            (g.settingsOf(p.team).reactionTicks > 0 ? g.settingsOf(p.team).reactionJitterTicks + 1 : 0) *
              botAttentionSample(p, p.spottedAt, 89),
          ) &&
      (g.botSettings.awareness
        ? g.botSettings.burstFireTicks > 0
        : g.tick % g.botSettings.burstPeriodTicks < g.botSettings.burstFireTicks) &&
      (!g.botSettings.awareness || (p.awareness.confidence >= 0.75 && Math.abs(angleDelta(c.yaw, aimYaw)) < 0.12));
    if (p.combatReaction && g.tick < p.combatReaction.pauseUntil) c.fire = false;
    if (c.fire) mate = comradeInLine(g, p, seen);
    if (mate) c.fire = false;
    if (c.fire) {
      c.fire = semiAutoIntent(g, p);
      if (c.fire && p.weapon === "machineGun" && botHoldsFire(p.barrel)) c.fire = false;
      if (c.fire && g.botSettings.awareness) {
        const scatter = maskedBotAim(p) * g.settingsOf(p.team).aimError * (p.weapon === "machineGun" ? 0.9 : 0.65) * (1 + p.suppression);
        c.yaw += (awarenessSample(p, g.tick, 401) * 2 - 1) * scatter;
        c.pitch += (awarenessSample(p, g.tick, 409) * 2 - 1) * scatter;
      }
    }
    // At range, half a squad holds and fires while the other half moves up
    // (src/bot-contact.ts); close in, the old footwork.
    // Raiders after an enemy flag or tank keep going (src/ctf.ts pressOn).
    // A storm of the keep, gathering or gone, keeps moving while it shoots
    // (src/ai/storm.ts): stopping to trade shots is what bled attacks out.
    const forming = stormPoint(g, p, squad) ?? wavePlace(g, p);
    const pressing = !!part?.press || storming(g, p, squad) || (!!forming && !forming.there);
    holding = !station && !raid && !pressing && holdsUnderContact(g, p, d);
    const advance = pressing ? 1 : p.villagePlan && dist(p, p.villagePlan.goal) > 1.4 ? 0.75 : 0.2;
    c.x *= advance;
    c.z *= advance;
    // Don't creep on along the route past (or away from) the man being shot at.
    if (!station && !pressing) respectTarget(p, target, c, !!p.villagePlan);
    if (holding) holdStance(g, p, c, d);
    else if (!station && !p.villagePlan && g.tick % 90 < 30) {
      c.x += Math.cos(c.yaw) * 0.5;
      c.z += Math.sin(c.yaw) * 0.5;
      p.mode = "Reposition";
    }
    if (mate) clearLane(g, p, c, seen, mate, !!station);
  } else if (Math.hypot(c.x, c.z) > 0.1) c.yaw = Math.atan2(c.x, -c.z);
  if (!target && g.botSettings.awareness && p.awareness.observed && g.tick - p.awareness.seenAt < 60) {
    const seen = p.awareness.observed;
    c.yaw = turnToward(p.yaw, Math.atan2(seen.x - p.x, p.z - seen.z) + Math.sin((g.tick + p.id) * 0.08) * 0.25, 0.04);
    p.mode = "Searching";
  }
  if (!target && g.tactics && !station && g.tick >= p.distractedUntil) {
    // A heard enemy, or one a squadmate saw, draws the eyes; gunners and
    // some riflemen fire at a position they can no longer see.
    const sound = heard(g, p),
      contact = squadContact(g, p);
    if (!suppressiveFire(g, p, c) && p.mode !== "Searching") {
      // Moving soldiers watch their way ahead; a close sound still turns them.
      const holding = Math.hypot(c.x, c.z) < 0.1;
      const toward = sound && (holding || dist(p, sound) < 15) ? sound : holding ? contact : null;
      if (toward && squadFeatures.attention && dist(p, toward) < 60) {
        c.yaw = turnToward(p.yaw, Math.atan2(toward.x - p.x, p.z - toward.z), 0.05);
        p.mode = sound ? "Listening" : "Watching contact";
      }
    }
    if (grenadeCommand(g, p, c)) return braceCommand(g, p, c);
  }
  if (g.tactics) reloadCallout(g, p, c);
  if (g.tick < p.distractedUntil) p.mode = "Scanning";
  if (
    g.map.terrain &&
    !station &&
    !p.mantle &&
    !p.hop &&
    !p.fall &&
    g.tick >= p.nextMantle &&
    Math.abs(p.x) < 34 &&
    objective &&
    dueOn(g.tick, p.id, 6)
  ) {
    const landing = mantleLanding(p, c, g.map);
    c.mantle ||= !!landing && dist(landing, objective) + 0.3 < dist(p, objective);
  }
  waitInLine(g, p, c);
  waitForWhistle(g, p, c);
  if (usesVillageTactics(g.map)) {
    villageSteering(g, p, c, target ? dist(p, target) : Infinity, holding);
    standReady(g, p, c, !!target);
    screenCrossing(g, p, c, objective);
  }
  // The anti-tank kit turns on an enemy tank in sight (src/anti-tank.ts).
  antiTankBotAim(g, p, c, target);
  return braceCommand(g, p, assaultCommand(g, p, ctfBotCommand(g, p, c)));
}
