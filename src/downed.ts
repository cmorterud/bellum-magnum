import { dist, supportHeight, walkSegment } from "./map";
import { bodyInReach, isBody } from "./missions/bodies";
import type { Vec, V3 } from "./engine/vec";
import { pistolOnly, switchWeapon } from "./loadouts";
import type { Game } from "./simulation";
import { pathfind } from "./navigation";
import type { Soldier, Team } from "./sim-types";
import type { Command } from "./command";
import type { Wound } from "./combat-history";
import { partyOf, sendStretchers } from "./stretcher";
import { dressLimit, rescueReach } from "./lull";
import { mapTraits } from "./map-traits";
import { hasBandageBag } from "./bandage-bag";
import { isMedic, medicRules, updateMedicDressing } from "./medic";
import { soldierHealth } from "./weapon-stats";

// Wounded, not dead. A lethal hit that isn't too heavy (no head shot, nothing
// far past the soldier's last hit points, no gas, fire or fall) leaves the
// soldier down and bleeding instead. Down, they can crawl and use the pistol,
// a comrade can drag them into cover and bandage them, and a bandaged soldier
// fights on: no death, no respawn, no reinforcement spent. Unhelped, they
// bleed out, and a player can give up at once instead of waiting.
export const downedRules = {
  // What is left while down: any further hit finishes the soldier.
  hp: 20,
  bleedTicks: 25 * 30,
  // A heavier single hit than this kills outright (an anti-tank round, a
  // shell or grenade bursting close by).
  maxHit: 130,
  crawlSpeed: 0.7,
  dragSpeed: 1.5,
  // Where a rescuer can reach the casualty to drag or bandage.
  reach: 1.7,
  // A dragged casualty trails this far behind the rescuer.
  dragGap: 1.05,
  bandageTicks: 4 * 30,
  reviveHp: 30,
  // A downed player holds Interact this long to give up.
  giveUpTicks: 30,
  // A downed soldier draws enemy fire again for this long after firing.
  shotExposureTicks: 60,
  // Self-dressing a light wound, once per life.
  // Below which it can be dressed, and what it mends to: a rifle bullet in
  // the chest (85) then leaves him standing. Bots wait until they are worse
  // hurt: stopping at 70 kept them from the fight and from calling the guns.
  dressBelow: 70,
  botDressBelow: 60,
  dressHp: 90,
  dressTicks: 75,
  // Bots: how far they come to help, how often helpers are chosen, how far
  // they drag an exposed casualty toward the rear.
  rescueRange: 35,
  assignEvery: 15,
  dragDistance: 6,
  dragTicks: 8 * 30,
  // Bots look for enemies with a line on the casualty among the nearest few.
  exposureRange: 80,
};

export type DownedFate = "bled" | "gaveUp" | "finished";
export interface Downed {
  since: number;
  bleedUntil: number;
  // The hit that put them down, replayed as the cause of death if they die.
  wound: Wound;
  team: Team | null;
  rescuer?: number;
  // Ticks Interact has been held toward giving up.
  giveUp: number;
}
export interface Tending {
  target: number;
  since: number;
  // Ticks of bandaging done so far; dragging pauses it.
  progress: number;
  dragging: boolean;
  /** A body of the enemy's he is hauling out of sight (src/missions/raider.ts). */
  body?: true;
}
export type DownedEvent =
  | { type: "downed"; actor: number; source: number; at: V3 }
  | { type: "revived"; actor: number; rescuer: number }
  | { type: "tend"; actor: number; target: number; phase: "start" | "stop" }
  | { type: "dressed"; actor: number; by?: number };

const rejected = new Set(["gas", "burn", "flame", "fall", "redeploy", "melee"]);
// Whether a hit that would kill leaves the soldier down instead.
export function woundsInstead(
  g: Pick<Game, "map" | "wounds" | "humanPlayerIds" | "mission">,
  p: Soldier,
  amount: number,
  kind: string,
  zone?: string,
) {
  // In a mission a player goes down whatever hits him, for a friend to pick up; the enemy just falls.
  if (g.map.mission)
    return (g.humanPlayerIds.includes(p.id) || g.mission?.partner === p.id) && !p.downed && kind !== "fall" && kind !== "redeploy";
  return (
    g.wounds &&
    !mapTraits(g.map).practice &&
    !p.downed &&
    !p.downedThisLife &&
    p.tank === undefined &&
    !p.unarmed &&
    !rejected.has(kind) &&
    zone !== "head" &&
    amount <= downedRules.maxHit
  );
}

// Can be shot at: on their feet, or down but firing. Nobody shoots at a man in his own army's coat (src/spy.ts).
export const targetable = (g: Pick<Game, "tick">, q: Soldier) =>
  q.hp > 0 && q.chute === undefined && !q.aloft && !q.coat && (!q.downed || g.tick - q.lastShotAt < downedRules.shotExposureTicks);
export const standing = (q: Soldier) => q.hp > 0 && !q.downed;
// A stretcher bearer bandages faster and comes from further off (src/medic.ts).
export const bandageTicksOf = (p: { loadout?: string }) => (isMedic(p) ? medicRules.bandageTicks : downedRules.bandageTicks);
export const rescueRangeOf = (p: Soldier) => (isMedic(p) ? medicRules.rescueRange : downedRules.rescueRange);

export function putDown(g: Game, p: Soldier, wound: Wound, team: Team | null) {
  p.hp = downedRules.hp;
  p.downed = { since: g.tick, bleedUntil: g.tick + downedRules.bleedTicks, wound, team, giveUp: 0 };
  p.downedThisLife = true;
  p.tending = null;
  p.dressing = 0;
  p.reloadAt = 0;
  p.mantle = p.hop = null;
  p.dash = undefined;
  p.throwAction = null;
  p.throwUntil = 0;
  p.charge = null;
  p.crouched = p.prone = false;
  p.combatReaction = p.combatCover = null;
  p.path = [];
  p.mode = "Downed";
  // Only the pistol now.
  if (p.inventory && p.equippedSlot !== "sidearm") switchWeapon(p, "sidearm", g.tick);
  g.emit({ type: "downed", actor: p.id, source: wound.source, at: { x: p.x, y: p.y, z: p.z } });
}

function stopTending(g: Game, p: Soldier) {
  const t = p.tending;
  if (!t) return;
  p.tending = null;
  const q = g.players[t.target];
  if (q?.downed?.rescuer === p.id) q.downed.rescuer = undefined;
  g.emit({ type: "tend", actor: p.id, target: t.target, phase: "stop" });
}

function revive(g: Game, q: Soldier, by: Soldier) {
  q.downed = null;
  q.hp = Math.max(q.hp, isMedic(by) ? medicRules.reviveHp : downedRules.reviveHp);
  q.mode = "Navigate";
  q.nextThink = g.tick;
  by.tending = null;
  by.rescueOf = undefined;
  by.rescueDrag = undefined;
  if (q.inventory && q.equippedSlot === "sidearm" && !pistolOnly(q)) switchWeapon(q, "primary", g.tick);
  g.emit({ type: "revived", actor: q.id, rescuer: by.id });
}

/** Put on his feet by a friend in some other way than a bandage: swept up on to a horse. */
export function revivedBy(g: Game, q: Soldier, by: Soldier) {
  if (q.downed?.rescuer !== undefined) stopTending(g, g.players[q.downed.rescuer]);
  revive(g, q, by);
}

// The downed comrade within reach, nearest first.
export function casualtyInReach(g: Game, p: Soldier, reach = downedRules.reach): Soldier | undefined {
  let best: Soldier | undefined,
    bestDistance = reach;
  for (const q of g.players) {
    if (q === p || q.team !== p.team || !q.downed || q.hp <= 0) continue;
    if (q.downed.rescuer !== undefined && q.downed.rescuer !== p.id && g.players[q.downed.rescuer]?.tending?.target === q.id) continue;
    const d = dist(p, q);
    if (d <= bestDistance && Math.abs(q.y - p.y) < 1.2) {
      best = q;
      bestDistance = d;
    }
  }
  return best;
}

// A downed soldier's command: crawl, pistol, reload, nothing else. Holding
// Interact counts toward giving up. Returns true once they give up.
export function restrainDowned(g: Game, p: Soldier, c: Command): boolean {
  const d = p.downed!;
  c.sprint = c.mantle = c.grenade = c.smoke = c.melee = c.crouch = c.prone = false;
  c.artillery = c.gasStrike = c.flare = undefined;
  c.whistle = c.deployGun = c.packGun = false;
  c.equip = undefined;
  c.loadout = undefined;
  if (p.weapon !== "pistol") c.fire = c.aim = false;
  // Being dragged or bandaged: lie still.
  if (d.rescuer !== undefined && g.players[d.rescuer]?.tending?.target === p.id) c.x = c.z = 0;
  d.giveUp = c.interact ? d.giveUp + 1 : 0;
  c.interact = false;
  return d.giveUp >= downedRules.giveUpTicks;
}

/** Whether what he has hold of is still what he took hold of: a man bleeding, or a body. */
const holds = (p: Soldier, q: Soldier) => (p.tending?.body ? isBody(q) : !!q.downed && q.hp > 0);

// A soldier on their feet holding Interact beside a downed comrade drags
// them while moving and bandages them while still. Returns true while
// tending, which takes Interact from everything else.
export function updateTending(g: Game, p: Soldier, c: Command): boolean {
  const busy = !c.interact || p.downed || p.hp <= 0 || p.tank !== undefined || p.mountedGun !== undefined || p.mantle || p.melee;
  const current = p.tending ? g.players[p.tending.target] : undefined;
  const target = busy
    ? undefined
    : current && holds(p, current) && dist(p, current) <= downedRules.reach + 0.8
      ? current
      : (casualtyInReach(g, p) ?? bodyInReach(g, p));
  if (!target) {
    stopTending(g, p);
    return false;
  }
  if (p.tending?.target !== target.id) {
    stopTending(g, p);
    p.tending = { target: target.id, since: g.tick, progress: 0, dragging: false, ...(target.downed ? {} : { body: true }) };
    g.emit({ type: "tend", actor: p.id, target: target.id, phase: "start" });
  }
  if (target.downed) target.downed.rescuer = p.id;
  const t = p.tending!;
  t.dragging = !!t.body || Math.hypot(c.x, c.z) > 0.1;
  c.fire = c.aim = c.sprint = c.grenade = c.smoke = c.melee = c.mantle = false;
  c.equip = undefined;
  if (!t.dragging && ++t.progress >= bandageTicksOf(p)) revive(g, target, p);
  return true;
}

/** A medic without the bandage bag heals himself to full, as often as he likes; everybody else dresses one wound a life. */
const healsHimself = (p: Soldier) => isMedic(p) && !hasBandageBag(p);
/** Whether holding Interact would dress a wound of his own. */
export const canDress = (g: Game, p: Soldier) =>
  p.hp > 0 && (healsHimself(p) ? p.hp < soldierHealth : !p.dressed && p.hp < dressLimit(g, downedRules.dressBelow));

// Hold Interact with a light wound to dress it yourself, once a life. A
// stretcher bearer dresses a hurt comrade beside him first, and himself as
// often as he likes, back to full (src/medic.ts).
export function updateDressing(g: Game, p: Soldier, c: Command) {
  if (updateMedicDressing(g, p, c)) return;
  const medic = healsHimself(p);
  if (
    !c.interact ||
    p.downed ||
    (p.dressed && !medic) ||
    p.hp >= (medic ? soldierHealth : dressLimit(g, downedRules.dressBelow)) ||
    p.hp <= 0 ||
    p.tank !== undefined ||
    p.mountedGun !== undefined ||
    p.mantle ||
    p.melee
  ) {
    p.dressing = 0;
    return;
  }
  p.dressing = (p.dressing ?? 0) + 1;
  c.fire = c.aim = c.sprint = c.grenade = c.smoke = false;
  if (p.dressing >= (medic ? medicRules.dressTicks : downedRules.dressTicks)) {
    p.hp = medic ? soldierHealth : downedRules.dressHp;
    p.dressed = true;
    p.dressing = 0;
    p.woundMarks = p.woundMarks?.slice(0, 1);
    g.emit({ type: "dressed", actor: p.id });
  }
}

// Each tick, after everyone has moved: dragged casualties follow their
// rescuers, the bleeding runs on (paused while someone tends the wound), and
// rescuers whose casualty is gone or out of reach let go.
export function advanceDowned(g: Game, finish: (p: Soldier, fate: DownedFate) => void) {
  for (const p of g.players) {
    const t = p.tending;
    if (!t) continue;
    const q = g.players[t.target];
    if (!standing(p) || !q || !holds(p, q) || dist(p, q) > downedRules.reach + 1.2) {
      stopTending(g, p);
      continue;
    }
    if (q.downed) q.downed.bleedUntil++;
    if (t.dragging) drag(g, p, q);
  }
  for (const p of g.players) {
    if (!p.downed || p.hp <= 0) continue;
    if (g.tick >= p.downed.bleedUntil) finish(p, "bled");
  }
  if (g.tick % downedRules.assignEvery === 0) {
    assignRescuers(g);
    sendStretchers(g);
  }
}

// The casualty is hauled along behind, head first toward the rescuer.
function drag(g: Game, p: Soldier, q: Soldier) {
  const dx = p.x - q.x,
    dz = p.z - q.z,
    d = Math.hypot(dx, dz);
  if (d > downedRules.dragGap) {
    const pull = (d - downedRules.dragGap) / d;
    const at = g.collision.move(q, { x: dx * pull, z: dz * pull });
    q.x = at.x;
    q.z = at.z;
    q.y = supportHeight(q.x, q.z, g.map, q.y + 0.4, 0.3);
  }
  q.vx = q.vz = 0;
  // Lying on the back, feet trailing: they face away from the rescuer.
  if (d > 0.05) q.yaw = Math.atan2(-dx, dz);
}

// Bots: each casualty without a helper gets the nearest free comrade who
// isn't in a fight, crewing something or busy with another casualty.
function assignRescuers(g: Game) {
  for (const p of g.players) {
    if (p.rescueOf === undefined) continue;
    const q = g.players[p.rescueOf];
    if (!standing(p) || !q?.downed || q.hp <= 0 || dist(p, q) > rescueReach(g, rescueRangeOf(p)) * 1.5) releaseRescue(p, q);
  }
  for (const q of g.players) {
    if (!q.downed || q.hp <= 0 || partyOf(g, q)) continue;
    const helper = q.downed.rescuer !== undefined ? g.players[q.downed.rescuer] : undefined;
    if (helper && standing(helper) && (helper.rescueOf === q.id || helper.tending?.target === q.id)) continue;
    let best: Soldier | undefined,
      bestScore = Infinity;
    for (const p of g.players) {
      if (
        p.team !== q.team ||
        !standing(p) ||
        g.humanPlayerIds.includes(p.id) ||
        p.rescueOf !== undefined ||
        p.tending ||
        p.tank !== undefined ||
        p.mountedGun !== undefined ||
        p.charge ||
        p.unarmed ||
        p.assaultId !== null ||
        partyOf(g, p)
      )
        continue;
      // Raiders, flag carriers and escorts keep to their orders.
      const role = g.ctf?.roles[p.id]?.kind;
      if (role && role !== "guard") continue;
      const d = dist(p, q);
      // A stretcher bearer comes from further off, and before anyone else.
      const score = isMedic(p) ? d * medicRules.rescuePreference : d;
      if (d >= rescueReach(g, rescueRangeOf(p)) || score >= bestScore || Math.abs(p.y - q.y) > 3 || gaveUpOn.get(p) === q.id) continue;
      // Someone in a fight stays in it unless the casualty is right there.
      if (p.target >= 0 && d > 6) continue;
      best = p;
      bestScore = score;
    }
    if (best) sendRescuer(best, q);
  }
}

/** Sends a bot to a casualty: he goes at once, whatever he was doing. */
export function sendRescuer(p: Soldier, q: Soldier) {
  p.rescueOf = q.id;
  p.rescueDrag = undefined;
  rescueRoutes.delete(p);
  q.downed!.rescuer = p.id;
}

function releaseRescue(p: Soldier, q?: Soldier) {
  if (q?.downed?.rescuer === p.id) q.downed.rescuer = undefined;
  p.rescueOf = undefined;
  p.rescueDrag = undefined;
  rescueRoutes.delete(p);
  p.path = [];
  p.nextThink = 0;
}

// Whether an enemy on their feet nearby has a clear line onto the casualty.
export function exposed(g: Game, q: Soldier): boolean {
  const near = g.players
    .filter((e) => e.team !== q.team && standing(e) && dist(e, q) < downedRules.exposureRange)
    .sort((a, b) => dist(a, q) - dist(b, q))
    .slice(0, 8);
  return near.some((e) => g.collision.ray({ x: e.x, y: e.y + 1.45, z: e.z }, { x: q.x, y: q.y + 0.45, z: q.z }) > 0.99);
}

// Where to drag an exposed casualty: a few metres toward the rear, or
// failing that to one side, along open ground.
function dragGoal(g: Game, p: Soldier, q: Soldier): Vec | undefined {
  const rear = q.team === "blue" ? -1 : 1;
  for (const [x, z] of [
    [rear, 0],
    [rear * 0.7, 0.7],
    [rear * 0.7, -0.7],
    [0, 1],
    [0, -1],
  ]) {
    const goal = { x: q.x + x * downedRules.dragDistance, z: q.z + z * downedRules.dragDistance };
    if (walkSegment(q, goal, g.map) && walkSegment(p, goal, g.map)) return goal;
  }
  return undefined;
}

const rescueRoutes = new WeakMap<Soldier, { path: Vec[]; until: number }>();
// How near a rescuer has come, and when: one that has got no nearer in this
// long (pressed against a wall with no route to the casualty) gives up.
const rescueProgress = new WeakMap<Soldier, { casualty: number; best: number; tick: number }>();
const rescueGiveUpTicks = 90;
// The casualty each rescuer gave up on, so he isn't sent straight back.
const gaveUpOn = new WeakMap<Soldier, number>();
// A bot sent to a casualty: go to them, drag them out of the line of fire if
// they lie in it, then kneel and bandage.
export function rescueBotCommand(g: Game, p: Soldier, base: () => Command): Command | null {
  if (p.rescueOf === undefined) return null;
  const q = g.players[p.rescueOf];
  if (!q?.downed || q.hp <= 0 || !standing(p)) {
    releaseRescue(p, q);
    return null;
  }
  const d = dist(p, q);
  if (!p.tending && d > downedRules.reach - 0.35) {
    // The usual command still aims and fires; the route is our own.
    const c = base();
    c.fire = c.fire && d > 12;
    let route = rescueRoutes.get(p);
    if (!route || g.tick >= route.until) {
      route = { path: pathfind(p, q, g.map, true), until: g.tick + 20 };
      rescueRoutes.set(p, route);
    }
    let progress = rescueProgress.get(p);
    if (!progress || progress.casualty !== q.id) rescueProgress.set(p, (progress = { casualty: q.id, best: d, tick: g.tick }));
    else if (d < progress.best - 0.5) {
      progress.best = d;
      progress.tick = g.tick;
    } else if (g.tick - progress.tick > rescueGiveUpTicks) {
      rescueProgress.delete(p);
      gaveUpOn.set(p, q.id);
      releaseRescue(p, q);
      return null;
    }
    while (route.path.length > 1 && dist(p, route.path[0]) < 0.8) route.path.shift();
    const step = route.path[0] ?? q,
      s = Math.max(0.1, dist(p, step));
    c.x = (step.x - p.x) / s;
    c.z = (step.z - p.z) / s;
    c.sprint = d > 5 && !c.aim;
    c.interact = false;
    p.mode = "Rescue";
    return c;
  }
  const c: Command = { ...base(), x: 0, z: 0, fire: false, aim: false, sprint: false, interact: true };
  if (!p.tending) p.rescueDrag = exposed(g, q) ? { goal: dragGoal(g, p, q), until: g.tick + downedRules.dragTicks } : { until: g.tick };
  const plan = p.rescueDrag;
  if (plan?.goal && g.tick < plan.until && dist(q, plan.goal) > 0.6) {
    // Walk backwards toward the goal with the casualty in tow.
    const s = Math.max(0.1, dist(p, plan.goal));
    c.x = (plan.goal.x - p.x) / s;
    c.z = (plan.goal.z - p.z) / s;
    c.yaw = Math.atan2(q.x - p.x, -(q.z - p.z));
    p.mode = "Dragging";
  } else {
    if (plan) plan.goal = undefined;
    c.yaw = Math.atan2(q.x - p.x, -(q.z - p.z));
    c.pitch = -0.6;
    p.mode = "Bandaging";
  }
  return c;
}

// A downed bot lies where it fell and shoots back with the pistol.
export function downedBotCommand(c: Command): Command {
  c.x = c.z = 0;
  return c;
}

// A bot with a light wound and nobody to shoot stops to dress it.
export function dressBotCommand(g: Game, p: Soldier): Command | null {
  if (p.dressed || p.hp >= dressLimit(g, downedRules.botDressBelow) || p.downed || p.tank !== undefined || p.mountedGun !== undefined)
    return null;
  const last = p.recentDamage?.at(-1)?.tick ?? -Infinity;
  if (!p.dressing && (p.target >= 0 || g.tick - last < 90)) return null;
  p.mode = "Dressing";
  return {
    x: 0,
    z: 0,
    yaw: p.yaw,
    pitch: p.pitch,
    sprint: false,
    aim: false,
    fire: false,
    reload: false,
    mantle: false,
    grenade: false,
    interact: true,
    crouch: p.crouched,
  };
}

// Presentation: how far along a bandage is (0..1), for the rescuer and the HUD.
export const bandageProgress = (p: Pick<Soldier, "tending" | "loadout">) =>
  p.tending && !p.tending.dragging ? Math.min(1, p.tending.progress / bandageTicksOf(p)) : 0;
export const bleedLeft = (g: Pick<Game, "tick">, p: Pick<Soldier, "downed">) =>
  p.downed ? Math.max(0, p.downed.bleedUntil - g.tick) / 30 : 0;
