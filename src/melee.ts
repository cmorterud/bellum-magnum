import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";
import { eyeHeightOf, hitCentres } from "./crouch";
import { angleDelta, turnToward } from "./awareness";
import { bladeOnHorde } from "./horde/hits";
import { behind } from "./iron-rules";

export type MeleeKind = "bayonet" | "charge" | "butt" | "club" | "takedown";
export interface MeleeAttack {
  kind: MeleeKind;
  startTick: number;
  strikeTick: number;
  endTick: number;
  yaw: number;
  struck: boolean;
  sweepFrom?: { x: number; y: number; z: number };
  // The enemy a player's lunge stepped onto (meleeRules.lunge), if any.
  lock?: number;
  // The blow found nobody: a longer, off-balance recovery.
  whiff?: boolean;
  // The blow drew blood (hit-stop and twist in the first-person view).
  landed?: boolean;
}
/** A blow with wood rather than steel: how it sounds and staggers. */
export const blunt = (kind: MeleeKind) => kind === "butt" || kind === "club";
export const meleeRules = {
  // A clean thrust to the body kills; one that only finds a limb past cover
  // does `limbDamage` (Cody, 2026-12-12).
  bayonet: { reach: 1.8, damage: 100, limbDamage: 65, windup: 7, duration: 24, rest: 8 },
  charge: { reach: 1.9, damage: 100, limbDamage: 100, windup: 12, duration: 42, rest: 18 },
  butt: { reach: 1.25, damage: 45, limbDamage: 45, windup: 8, duration: 27, rest: 9 },
  // A trench club (Soldier.club): quicker than the bayonet and swung across,
  // so it finds up to `targets` enemies inside a wide `halfAngle` and never
  // stops on a comrade.
  club: { reach: 1.95, damage: 100, limbDamage: 100, windup: 5, duration: 18, rest: 3, halfAngle: 1.1, targets: 3 },
  // A player at an enemy's back: a hand over the mouth and the knife. Quick,
  // sure, and heard by nobody more than a few steps away. The man is held from
  // the first moment, so he can't turn out of it.
  takedown: {
    reach: 2.1,
    damage: 300,
    limbDamage: 300,
    windup: 8,
    duration: 24,
    rest: 4,
    range: 1.9,
    halfAngle: 0.7,
    back: 1.05,
    stop: 0.75,
  },
  halfAngle: 0.48,
  staggerTicks: 9,
  // A rifle butt knocks a survivor off balance for longer.
  buttStaggerTicks: 18,
  // A player's thrust or butt-stroke finds its man: an enemy this close and
  // this far off the crosshair is stepped onto over the windup, stopping
  // `stop` short of him, and turned onto at `turn` a tick. With nobody there
  // the lunge carries the soldier forward into air at `freeStep` m/s.
  lunge: { range: 3, halfAngle: 0.7, height: 0.7, stop: 1.15, maxSpeed: 6.5, turn: 0.22, freeStep: 2.4 },
  // A blow into air costs this many more ticks before the next.
  whiffRest: 8,
  // A player's charge (bayonet plan PR 4): it runs at `speed` for up to
  // `maxTicks`, then the man is spent. An enemy inside `range` and
  // `halfAngle` of the run draws the final lunge by itself: the charger
  // turns onto him at `turn` and surges at `surge`. A charge that ends
  // without striking anyone stumbles to a stop over `stumbleTicks`.
  // Bots run their charge a little slower (`botSpeed`) so a machine gun in
  // the open can still break a bot line; they share the rest.
  rush: { speed: 7.6, botSpeed: 6.8, maxTicks: 120, range: 2.6, halfAngle: 0.6, turn: 0.15, surge: 8.2, stumbleTicks: 15 },
  // Turning while committed, in radians a tick. A thrust follows the mouse
  // briskly; a fresh charge steers well and stiffens as it gathers speed
  // over `chargeSettle` ticks; a charge that has struck staggers on.
  turn: { thrust: 0.1, chargeStart: 0.09, chargeFull: 0.05, recovery: 0.03, chargeSettle: 30 },
  // Up and down look stays open enough to stab a man in a trench below.
  pitch: 0.6,
  // Once sprinting forward this fast, V starts a charge rather than a thrust.
  chargeSpeed: 2.5,
  // A bot sidesteps a thrust or charge it sees coming at it, this often by
  // difficulty, from within `sidestepRange` (bayonet plan PR 6).
  sidestep: { recruit: 0.15, regular: 0.35, veteran: 0.55 } as Record<string, number>,
  sidestepRange: 3.2,
  // An unloaded bot braces against a charge running at him from this close.
  braceRange: 10,
};
const location = (p: Soldier) => ({
  x: p.x,
  y: p.y + eyeHeightOf(p) - 0.3,
  z: p.z,
});
export const meleeReady = (g: Game, p: Soldier) =>
  p.hp > 0 &&
  !p.melee &&
  !p.mantle &&
  !p.hop &&
  !p.fall &&
  !p.prone &&
  !p.reloadAt &&
  g.tick >= p.throwUntil &&
  g.tick >= p.nextMelee &&
  g.tick >= p.staggerUntil;

// A bayoneted rifle at a forward sprint: V now starts a charge rather than a
// thrust. The HUD prompt and charging bots read the same test.
export const chargeStance = (p: Soldier, c: Command, speed = meleeRules.chargeSpeed) =>
  p.weapon === "serviceRifle" &&
  !p.slung &&
  c.sprint &&
  !c.aim &&
  !p.crouched &&
  c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw) > 0.65 &&
  Math.hypot(p.vx, p.vz) >= speed;

// What V would do now and whether it would land: the HUD's reach cue. An
// enemy in the strike cone and within reach, judged as the strike will be.
export function meleeReach(g: Game, p: Soldier) {
  const held = p.melee ? undefined : takedownTarget(g, p);
  if (held) return { kind: "takedown" as MeleeKind, target: held };
  const kind: MeleeKind = p.club ? "club" : p.weapon === "serviceRifle" ? "bayonet" : "butt";
  const yaw = p.melee?.yaw ?? p.yaw;
  const near = p.hp <= 0 ? undefined : kind === "club" ? clubbed(g, p)[0] : reachable(g, p, yaw, meleeRules[kind].reach, location(p));
  // A comrade in the way takes the blow, so he hides the cue too.
  const target = near && near.team !== p.team && g.tick >= near.protectedUntil ? near : undefined;
  return { kind, target };
}

/** What the melee key does now: a sprinting rifleman charges, a man with a club swings it. */
export const meleeKind = (p: Soldier, c: Command, back = false): MeleeKind =>
  chargeStance(p, c) ? "charge" : back ? "takedown" : p.club ? "club" : p.weapon === "serviceRifle" ? "bayonet" : "butt";

export function startMelee(g: Game, p: Soldier, c: Command) {
  if (!meleeReady(g, p)) return;
  const held = takedownTarget(g, p),
    kind = meleeKind(p, c, !!held);
  const rule = meleeRules[kind];
  p.melee = {
    kind,
    startTick: g.tick,
    strikeTick: g.tick + rule.windup,
    endTick: kind === "charge" ? Number.MAX_SAFE_INTEGER : g.tick + rule.duration,
    yaw: p.yaw,
    struck: false,
  };
  if (kind !== "charge") {
    const lock = kind === "takedown" ? held : lungeTarget(g, p);
    if (lock) p.melee.lock = lock.id;
    if (lock && kind === "takedown") {
      cancelMelee(g, lock);
      lock.staggerAt = g.tick;
      lock.staggerUntil = Math.max(lock.staggerUntil, g.tick + rule.windup + 2);
    }
  }
  p.nextMelee = g.tick + rule.duration + rule.rest;
  p.protectedUntil = 0;
  p.mode = kind === "charge" ? "Bayonet charge" : "Melee";
  g.emit({
    type: "melee",
    phase: "start",
    actor: p.id,
    kind,
    target: null,
    at: location(p),
  });
}

/** The enemy whose back is to this player at arm's length, if any: V takes him with the knife. Of the bots only a spy does (src/bot-spy.ts). */
export function takedownTarget(g: Game, p: Soldier) {
  const rule = meleeRules.takedown;
  if ((!p.coat && !g.humanPlayerIds.includes(p.id)) || p.hp <= 0 || p.downed) return undefined;
  const q = enemyWithin(g, p, rule.range, rule.halfAngle);
  if (!q || q.downed || q.prone || q.mantle) return undefined;
  const at = seenBy(g, p)(q) ?? q;
  return behind(at, p, rule.back) ? q : undefined;
}
/** The nearest enemy in front of him this near, in clear reach, as he sees them. */
export function enemyWithin(g: Game, p: Soldier, reach: number, halfAngle: number) {
  return reachable(g, p, p.yaw, reach, location(p), halfAngle, (q) => q.team === p.team || q.downed != null || g.tick < q.protectedUntil);
}

const bearingTo = (p: { x: number; z: number }, q: { x: number; z: number }) => Math.atan2(q.x - p.x, p.z - q.z);
const lungeOpen = (g: Game, p: Soldier, q: Soldier) =>
  q !== p && q.hp > 0 && q.tank === undefined && q.team !== p.team && g.tick >= q.protectedUntil;

// The man a charge's final lunge turns onto: the nearest enemy close in
// front of the run, in clear view, as the charger's screen drew him.
function rushTarget(g: Game, p: Soldier, yaw: number) {
  const rules = meleeRules.rush,
    from = location(p),
    seen = seenBy(g, p);
  let best: Seen | undefined,
    nearest = Infinity;
  for (const q of g.players) {
    if (!lungeOpen(g, p, q)) continue;
    const at = seen(q);
    if (!at || Math.abs(at.y - p.y) >= meleeRules.lunge.height) continue;
    const d = Math.hypot(at.x - p.x, at.z - p.z);
    if (d > rules.range || d >= nearest || Math.abs(angleDelta(yaw, bearingTo(p, at))) > rules.halfAngle) continue;
    const torso = hitCentres(at)[1] ?? hitCentres(at)[0];
    if (g.collision.ray(from, torso) <= 0.99) continue;
    nearest = d;
    best = at;
  }
  return best;
}

// A player's charge that ended without striking anyone: he stumbles to a stop.
function stumble(g: Game, p: Soldier) {
  if (p.hp <= 0) return;
  p.staggerUntil = Math.max(p.staggerUntil, g.tick + meleeRules.rush.stumbleTicks);
}

// The enemy a lunge would step onto: in range, near the crosshair and in
// clear view, the one closest to where the player looks winning.
export function lungeTarget(g: Game, p: Soldier) {
  const rules = meleeRules.lunge,
    from = location(p),
    seen = seenBy(g, p);
  let best: Soldier | undefined,
    score = Infinity;
  for (const q of g.players) {
    if (!lungeOpen(g, p, q)) continue;
    const at = seen(q);
    if (!at || Math.abs(at.y - p.y) >= rules.height) continue;
    const d = Math.hypot(at.x - p.x, at.z - p.z);
    if (d > rules.range) continue;
    const off = Math.abs(angleDelta(p.yaw, bearingTo(p, at)));
    if (off > rules.halfAngle) continue;
    const torso = hitCentres(at)[1] ?? hitCentres(at)[0];
    if (g.collision.ray(from, torso) <= 0.99) continue;
    const s = off * 2 + d;
    if (s < score) {
      score = s;
      best = q;
    }
  }
  return best;
}

export function cancelMelee(g: Game, p: Soldier) {
  if (!p.melee) return;
  g.emit({
    type: "melee",
    phase: "cancel",
    actor: p.id,
    kind: p.melee.kind,
    target: null,
    at: location(p),
  });
  if (p.melee.kind === "charge") p.nextMelee = Math.max(g.tick + meleeRules.charge.rest, p.nextMelee > g.tick ? p.nextMelee : 0);
  p.melee = null;
}

// These limits affect real movement and aim; charge movement still uses world collision.
export function meleeMovement(g: Game, p: Soldier, c: Command) {
  const a = p.melee;
  if (!a) return undefined;
  const forwardIntent = c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw);
  const turn = meleeRules.turn;
  const rate =
    a.kind !== "charge"
      ? turn.thrust
      : a.struck
        ? turn.recovery
        : turn.chargeStart + (turn.chargeFull - turn.chargeStart) * Math.min(1, (g.tick - a.startTick) / turn.chargeSettle);
  a.yaw = turnToward(a.yaw, c.yaw, rate);
  c.yaw = a.yaw;
  c.pitch = Math.max(-meleeRules.pitch, Math.min(meleeRules.pitch, c.pitch));
  c.fire = c.reload = c.grenade = c.smoke = c.mantle = c.aim = false;
  c.crouch = p.crouched;
  if (a.kind !== "charge" && !a.struck) {
    const rules = meleeRules.lunge;
    const lock = a.lock !== undefined ? g.players.find((q) => q.id === a.lock) : undefined;
    const at = lock && lungeOpen(g, p, lock) ? seenBy(g, p)(lock) : undefined;
    if (at) {
      // Turn onto him and close the gap by the strike, stopping short.
      a.yaw = turnToward(a.yaw, bearingTo(p, at), rules.turn);
      c.yaw = a.yaw;
      const d = Math.hypot(at.x - p.x, at.z - p.z);
      const left = Math.max(1, a.strikeTick - g.tick);
      const speed = Math.max(
        0,
        Math.min(rules.maxSpeed, ((d - (a.kind === "takedown" ? meleeRules.takedown.stop : rules.stop)) / left) * 30 * 1.3),
      );
      const toward = bearingTo(p, at);
      c.x = Math.sin(toward);
      c.z = -Math.cos(toward);
      return speed;
    }
    c.x = Math.sin(a.yaw);
    c.z = -Math.cos(a.yaw);
    return rules.freeStep;
  }
  if (a.kind !== "charge" && a.whiff) return 1.2;
  if (a.kind === "charge" && !a.struck) {
    const rush = meleeRules.rush;
    if (!c.sprint || forwardIntent < 0.65 || g.tick - a.startTick >= rush.maxTicks) {
      cancelMelee(g, p);
      stumble(g, p);
      return 1.4;
    }
    a.sweepFrom = location(p);
    let speed = g.humanPlayerIds.includes(p.id) ? rush.speed : rush.botSpeed;
    // The final lunge draws itself onto the man in front.
    const prey = rushTarget(g, p, a.yaw);
    if (prey) {
      a.yaw = turnToward(a.yaw, bearingTo(p, prey), rush.turn);
      c.yaw = a.yaw;
      speed = rush.surge;
    }
    c.x = Math.sin(a.yaw);
    c.z = -Math.cos(a.yaw);
    return speed;
  }
  return a.kind === "charge" ? 1.4 : 2.5;
}

function contact(g: Game, p: Soldier, from = location(p)) {
  const a = p.melee!;
  return a.kind === "club" ? clubbed(g, p)[0] : reachable(g, p, a.yaw, meleeRules[a.kind].reach, from);
}

// Everyone a club's swing meets, nearest first: it goes past comrades.
function clubbed(g: Game, p: Soldier) {
  const rule = meleeRules.club,
    met: Soldier[] = [];
  while (met.length < rule.targets) {
    const next = reachable(
      g,
      p,
      p.melee?.yaw ?? p.yaw,
      rule.reach,
      location(p),
      rule.halfAngle,
      (q) => q.team === p.team || met.includes(q),
    );
    if (!next) break;
    met.push(next);
  }
  return met;
}

// Nearest body in the thrust cone wins; allies and protected lives block it too.
function reachable(
  g: Game,
  p: Soldier,
  yaw: number,
  reach: number,
  from: ReturnType<typeof location>,
  halfAngle = meleeRules.halfAngle,
  skip?: (q: Soldier) => boolean,
) {
  const seen = seenBy(g, p);
  let best: Soldier | undefined,
    nearest = Infinity;
  for (const q of g.players) {
    if (q === p || q.hp <= 0 || q.tank !== undefined || skip?.(q)) continue;
    const at = seen(q);
    if (!at) continue;
    const d = Math.hypot(at.x - from.x, at.z - from.z);
    if (d > reach || Math.abs(angleDelta(yaw, Math.atan2(at.x - from.x, from.z - at.z))) > halfAngle) continue;
    // A man lying flat can still be reached with a downward thrust.
    const open = hitCentres(at).some(
      (to) => Math.abs(to.y - from.y) < (at.prone ? 1.3 : 0.6) && Math.hypot(d, to.y - from.y) <= reach && g.collision.ray(from, to) > 0.99,
    );
    const gap = Math.hypot(at.x - p.x, at.z - p.z);
    if (open && gap < nearest) {
      nearest = gap;
      best = q;
    }
  }
  return best;
}

type Seen = { x: number; y: number; z: number; yaw: number; crouched: boolean; prone: boolean; downed: boolean };
// Where `p` saw each soldier: in co-op, as they stood on the screen of the
// player's who struck (src/lag-compensation.ts, as rounds are judged), so a
// thrust at a man running across lands where he was drawn. Elsewhere, where
// he is. Undefined for a soldier dead or in a tank on that screen.
function seenBy(g: Game, p: Soldier): (q: Soldier) => Seen | undefined {
  const rewind = g.viewLag.get(p.id) ?? 0;
  const past = rewind ? g.hitHistory?.seenBy(p.id, g.tick - rewind) : undefined;
  return (q) => {
    const pose = past?.[q.id];
    if (!pose) return { x: q.x, y: q.y, z: q.z, yaw: q.yaw, crouched: q.crouched, prone: !!q.prone, downed: !!q.downed };
    return pose.alive ? pose : undefined;
  };
}

export function advanceMelee(
  g: Game,
  damage: (target: Soldier, amount: number, source: number, team: Soldier["team"], kind?: MeleeAttack["kind"]) => void,
) {
  const strikes: { p: Soldier; a: MeleeAttack; target?: Soldier }[] = [];
  for (const p of g.players) {
    const a = p.melee;
    if (!a) continue;
    if (p.hp <= 0 || p.mantle || p.hop || p.fall) {
      cancelMelee(g, p);
      continue;
    }
    if (!a.struck && g.tick >= a.strikeTick) {
      const target = contact(g, p) ?? (a.kind === "charge" && a.sweepFrom ? contact(g, p, a.sweepFrom) : undefined);
      if (a.kind !== "charge" || target || (g.crowd && g.crowd.near(p.x, p.z, 1.7) > 0)) {
        a.struck = true;
        if (a.kind === "charge") {
          a.strikeTick = g.tick;
          a.endTick = g.tick + meleeRules.charge.duration - meleeRules.charge.windup;
          p.nextMelee = a.endTick + meleeRules.charge.rest;
        }
        strikes.push({ p, a, target });
        if (a.kind === "club") for (const other of clubbed(g, p).slice(1)) strikes.push({ p, a, target: other });
      }
    }
    if (
      a.kind === "charge" &&
      !a.struck &&
      a.sweepFrom &&
      g.tick > a.startTick &&
      (p.x - a.sweepFrom.x) * Math.sin(a.yaw) - (p.z - a.sweepFrom.z) * Math.cos(a.yaw) < 0.01
    ) {
      cancelMelee(g, p);
      stumble(g, p);
      continue;
    }
    if (g.tick >= a.endTick) {
      g.emit({
        type: "melee",
        phase: "end",
        actor: p.id,
        kind: a.kind,
        target: null,
        at: location(p),
      });
      p.melee = null;
    }
  }
  // Resolve contacts together so simultaneous, already-landed blows can trade.
  for (const { p, a, target } of strikes) {
    const landed = !!target && target.hp > 0 && target.team !== p.team && g.tick >= target.protectedUntil;
    const zone = landed ? strikeZone(g, p, target!, a.kind) : undefined;
    const rule = meleeRules[a.kind];
    const amount = zone === "body" ? rule.damage : zone === "limb" ? rule.limbDamage : 0;
    // The horde (src/horde/hits.ts): a blade finds one of them, a club as many as it finds men.
    const felled =
      !target && g.crowd
        ? bladeOnHorde(g, p, a.yaw, rule.reach, a.kind === "club" ? meleeRules.club.halfAngle : 0.7, a.kind === "club" ? 3 : 1, rule.damage)
        : 0;
    if (!target && !felled && a.kind !== "charge") {
      a.whiff = true;
      p.nextMelee += meleeRules.whiffRest;
    }
    if (amount && target) {
      a.landed = true;
      cancelMelee(g, target);
      target.staggerAt = g.tick;
      target.staggerUntil = g.tick + (blunt(a.kind) ? meleeRules.buttStaggerTicks : meleeRules.staggerTicks);
      damage(target, amount, p.id, p.team, a.kind);
    }
    g.emit({
      type: "melee",
      phase: "strike",
      actor: p.id,
      kind: a.kind,
      target: target?.id ?? null,
      damage: amount || (felled && rule.damage),
      killed: !!amount && target!.hp <= 0,
      ...(zone ? { zone } : {}),
      at: target ? location(target) : location(p),
    });
  }
}

// Where the blade went in: the body when the torso is in clear reach, else
// whatever limb the strike found past the cover.
function strikeZone(g: Game, p: Soldier, q: Soldier, kind: MeleeKind): "body" | "limb" {
  const from = location(p),
    at = seenBy(g, p)(q) ?? q;
  const torso = hitCentres(at)[1] ?? hitCentres(at)[0];
  const reach = meleeRules[kind].reach;
  const d = Math.hypot(torso.x - from.x, torso.z - from.z);
  return Math.abs(torso.y - from.y) < (at.prone ? 1.3 : 0.6) &&
    Math.hypot(d, torso.y - from.y) <= reach + 0.3 &&
    g.collision.ray(from, torso) > 0.99
    ? "body"
    : "limb";
}

// A bot that sees a thrust or a charge coming at it may step aside: once per
// attack, decided by its side's difficulty, it sprints across the line of
// the blade while it is still winding up or running in.
function sidestep(g: Game, p: Soldier, c: Command) {
  if (p.melee || p.mountedGun !== undefined || p.prone || p.downed || g.tick < p.staggerUntil) return false;
  const chance = meleeRules.sidestep[g.settingsOf(p.team).difficulty] ?? 0;
  if (!chance) return false;
  for (const q of g.players) {
    const a = q.melee;
    if (!a || a.struck || q.team === p.team || q.hp <= 0) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > meleeRules.sidestepRange || Math.abs(angleDelta(a.yaw, bearingTo(q, p))) > 0.6) continue;
    if (a.kind !== "charge" && g.tick >= a.strikeTick) continue;
    // Seen coming: the same roll for the whole attack.
    const roll = Math.abs(Math.sin((q.id + 1) * 12.9898 + a.startTick * 78.233 + (p.id + 1) * 37.719) * 43758.5453) % 1;
    if (roll >= chance) continue;
    const across = angleDelta(a.yaw, bearingTo(q, p)) >= 0 ? 1 : -1;
    const away = a.yaw + (across * Math.PI) / 2;
    c.yaw = turnToward(p.yaw, bearingTo(p, q), 0.2);
    c.x = Math.sin(away);
    c.z = -Math.cos(away);
    c.sprint = true;
    c.fire = c.aim = c.melee = c.reload = false;
    p.mode = "Sidestepping";
    return true;
  }
  return false;
}

// A man with an empty rifle who sees a charge running at him stands his
// ground with the bayonet levelled at it (aimed, rifle at the shoulder),
// rather than turning his back, until it is close enough to thrust.
function brace(g: Game, p: Soldier, c: Command, near: number) {
  if (p.melee || p.mountedGun !== undefined || p.downed || !meleeReady(g, p)) return false;
  for (const q of g.players) {
    const a = q.melee;
    if (a?.kind !== "charge" || a.struck || q.team === p.team || q.hp <= 0) continue;
    const d = Math.hypot(q.x - p.x, q.z - p.z);
    if (d > meleeRules.braceRange || (d <= near && near <= meleeRules.bayonet.reach + 0.4)) continue;
    if (Math.abs(angleDelta(a.yaw, bearingTo(q, p))) > 0.5) continue;
    c.yaw = turnToward(p.yaw, bearingTo(p, q), 0.2);
    c.pitch = 0;
    c.x = c.z = 0;
    c.sprint = c.fire = c.melee = false;
    c.aim = true;
    p.mode = "Bracing";
    return true;
  }
  return false;
}

export function botMeleeIntent(g: Game, p: Soldier, target: Soldier | undefined, c: Command) {
  if (sidestep(g, p, c)) return true;
  const d = target ? Math.hypot(target.x - p.x, target.z - p.z) : Infinity;
  // A loaded rifle at point-blank is fired, as men did; the bayonet is for
  // an empty or reloading rifle.
  const loaded = p.ammo > 0 && !p.reloadAt && g.tick + 6 >= p.nextShot && p.weapon !== "flamethrower";
  if (!loaded && brace(g, p, c, d)) return true;
  if (loaded || !target || d > 2.5 || !p.awareness.visible || g.tick - p.awareness.seenAt > 10 || Math.abs(target.y - p.y) > 0.7) {
    p.meleeThreat = null;
    return false;
  }
  if (!p.meleeThreat || p.meleeThreat.target !== target.id || g.tick - p.meleeThreat.lastTick > 2)
    p.meleeThreat = { target: target.id, since: g.tick, lastTick: g.tick };
  p.meleeThreat.lastTick = g.tick;
  const yaw = Math.atan2(target.x - p.x, p.z - target.z);
  c.yaw = turnToward(p.yaw, yaw, 0.075);
  c.pitch = 0;
  c.fire = c.reload = c.grenade = c.smoke = c.mantle = c.aim = c.sprint = false;
  const reach = meleeRules[p.weapon === "serviceRifle" ? "bayonet" : "butt"].reach;
  c.x = d > reach - 0.15 ? Math.sin(c.yaw) * 0.65 : 0;
  c.z = d > reach - 0.15 ? -Math.cos(c.yaw) * 0.65 : 0;
  c.melee =
    g.tick - p.meleeThreat.since >= 18 + (p.id % 13) &&
    g.tick - p.spottedAt >= Math.max(18, g.settingsOf(p.team).reactionTicks) &&
    Math.abs(angleDelta(c.yaw, yaw)) < 0.25 &&
    d <= reach &&
    meleeReady(g, p);
  p.mode = "Close combat";
  return true;
}

// A shared pose curve drives the rifle thrust and the real-rig regression checks.
export function meleePose(a: MeleeAttack, tick: number) {
  const age = tick - a.startTick,
    hit = a.strikeTick - a.startTick,
    end = a.endTick - a.startTick;
  const ease = (v: number) => {
    v = Math.max(0, Math.min(1, v));
    return v * v * (3 - 2 * v);
  };
  if (a.kind === "charge" && !a.struck) {
    const ready = ease(age / 6);
    return { ready, thrust: ready * 0.2, lean: ready * 10 };
  }
  const thrust = ease((age - (hit - 4)) / 4) * (1 - ease((age - hit) / 7));
  const ready = ease(age / 3) * (1 - ease((age - hit) / Math.max(1, end - hit)));
  return {
    thrust,
    ready,
    lean: a.kind === "charge" ? ready * 10 + thrust * 7 : thrust * 9,
  };
}
