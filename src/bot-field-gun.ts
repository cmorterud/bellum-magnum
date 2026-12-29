// Bots crewing the field guns (src/field-guns.ts). Each unmanned gun of a
// side calls up the nearest plain rifleman of that side, who walks to the
// layer's seat, sits down and lays the gun: on an enemy tank in its arc with
// armour-piercing, led for the tank's crawl. Crews come out of the riflemen, so
// the roster's role shares (src/loadouts.ts) stay as they are.
import { smokeHides } from "./smoke";
import { fogSight } from "./morning-fog";
import { angleDelta, turnToward } from "./awareness";
import { carriedFlag } from "./ctf";
import { mountedGun } from "./emplacements";
import { fieldGunRules, fieldGunSpecs, type FieldGunShell } from "./field-gun-stats";
import { fieldGunAim, fieldGunView, fieldGuns, type FieldGun } from "./field-guns";
import { dist } from "./map";
import type { Vec, V3 } from "./engine/vec";
import type { Game } from "./simulation";
import { botAimOffset } from "./bot-aim";
import type { Soldier } from "./sim-types";
import type { Command } from "./command";
import { tankRules, type Tank } from "./tanks";

export const botFieldGunRules = {
  // Riflemen this far from a gun's seat may be called to crew it.
  callUp: 70,
  // A crewman further than this from the gun (after a respawn, say) is let go.
  release: 110,
  // How often the crews are looked over, in ticks.
  rosterTicks: 30,
  // Tanks are engaged out to this range, not further: the guns sit within
  // sight of the far side's tank park, and tanks knocked out as they leave
  // it would be no use to their side.
  tankRange: 115,
  // Bot layers fire armour-piercing at tanks only. High explosive on
  // infantry, even only on men closing on the gun, stopped Trench front
  // attacks and raids dead in bot matches (the guns stand just behind the
  // trench the attack is making for); players still have it.
  // Laying errors, as a share of the side's bot aim error: a layer does
  // not hit a tank with every round.
  layError: 0.7,
  // Laid this close (radians) the layer fires.
  laid: 0.012,
  // A crewman this far above or below the seat can't sit at it.
  seatLevel: 0.45,
};

type Crew = { bot: number; since: number };
const crews = new WeakMap<Game, { tick: number; byGun: Map<number, Crew> }>();

function eligible(g: Game, q: Soldier, gun: FieldGun) {
  return (
    q.hp > 0 &&
    !q.downed &&
    q.team === gun.team &&
    q.loadout === "rifleman" &&
    q.tank === undefined &&
    !g.humanPlayerIds.includes(q.id) &&
    !carriedFlag(g, q) &&
    (q.mountedGun === undefined || q.mountedGun === gun.owner)
  );
}

// Who crews each gun: kept while he lives and stays near, else the nearest
// rifleman of the gun's side within call.
function roster(g: Game) {
  let state = crews.get(g);
  if (!state) crews.set(g, (state = { tick: -Infinity, byGun: new Map() }));
  if (g.tick - state.tick < botFieldGunRules.rosterTicks) return state.byGun;
  state.tick = g.tick;
  // In Hold the Line they are the players' own, for the tanks (src/hold-waves.ts).
  if (g.hold) return state.byGun;
  const taken = new Set<number>();
  for (const gun of fieldGuns(g)) {
    const crew = state.byGun.get(gun.owner);
    const busy = gun.field.downUntil !== undefined || (gun.operator !== undefined && gun.operator !== crew?.bot);
    const q = crew && g.players[crew.bot];
    if (busy || !q || !eligible(g, q, gun) || dist(q, gun.seat) > botFieldGunRules.release) state.byGun.delete(gun.owner);
    else taken.add(q.id);
  }
  for (const gun of fieldGuns(g)) {
    if (state.byGun.has(gun.owner) || gun.field.downUntil !== undefined || gun.operator !== undefined) continue;
    let best: Soldier | undefined,
      bestD = botFieldGunRules.callUp;
    for (const q of g.players) {
      if (taken.has(q.id) || q.mountedGun !== undefined || !eligible(g, q, gun)) continue;
      const d = dist(q, gun.seat);
      if (d < bestD) {
        best = q;
        bestD = d;
      }
    }
    if (best) {
      state.byGun.set(gun.owner, { bot: best.id, since: g.tick });
      taken.add(best.id);
    }
  }
  return state.byGun;
}

function crewedGun(g: Game, p: Soldier): FieldGun | undefined {
  for (const [owner, crew] of roster(g))
    if (crew.bot === p.id) {
      const gun = g.emplacements.get(owner);
      return gun && gun.field ? (gun as FieldGun) : undefined;
    }
  return undefined;
}

// Where a bot called up to a gun is going: the layer's seat. Used as the
// route goal by the bot's own movement (src/bot-brain.ts chooseBotCommand).
export function fieldGunPost(g: Game, p: Soldier): Vec | undefined {
  if (!g.emplacements.size || p.tank !== undefined || mountedGun(g, p)) return undefined;
  const gun = crewedGun(g, p);
  return gun ? { x: gun.seat.x, z: gun.seat.z } : undefined;
}

// Held to the arc the gun was dug in to cover.
function withinArc(gun: FieldGun, yaw: number, pitch: number) {
  const arc = Math.max(-fieldGunRules.traverse, Math.min(fieldGunRules.traverse, angleDelta(gun.baseYaw, yaw)));
  return fieldGunAim(gun.baseYaw + arc, pitch);
}

type Lay = { yaw: number; pitch: number; shell: FieldGunShell; tank?: Tank };

// What the layer should lay on from his sight: an enemy tank in the arc and
// in view.
function choose(g: Game, gun: FieldGun, p: Soldier): Lay | undefined {
  const { eye } = fieldGunView(gun);
  const seen = (to: V3) => !smokeHides(g, eye, to) && g.collision.ray(eye, to) > 0.995;
  const inArc = (yaw: number) => Math.abs(angleDelta(gun.baseYaw, yaw)) <= fieldGunRules.traverse;
  const speed = fieldGunSpecs[gun.field.model].shellSpeed;
  let best: Lay | undefined,
    // No farther than morning fog lets him see.
    bestD = Math.min(botFieldGunRules.tankRange, fogSight(g.map, g.tick, undefined, g.mission?.fog));
  for (const t of g.tanks.list) {
    if (t.team === gun.team || t.state === "wreck") continue;
    const d = Math.hypot(t.x - eye.x, t.z - eye.z);
    if (d >= bestD) continue;
    // Lead it by the round's flight.
    const flight = d / speed;
    const x = t.x + Math.sin(t.yaw) * t.speed * flight,
      z = t.z - Math.cos(t.yaw) * t.speed * flight;
    const aim = { x, y: t.y + tankRules.height * 0.5, z };
    const yaw = Math.atan2(aim.x - eye.x, -(aim.z - eye.z));
    if (!inArc(yaw) || !seen(aim)) continue;
    best = { yaw, pitch: Math.atan2(aim.y - eye.y, Math.hypot(aim.x - eye.x, aim.z - eye.z)), shell: "ap", tank: t };
    bestD = d;
  }
  return best;
}

// The crewman's command: walk up and sit at the gun; seated, lay and fire.
export function fieldGunBotCommand(g: Game, p: Soldier, c: Command): Command {
  if (!g.emplacements.size || p.hp <= 0 || p.downed || p.tank !== undefined || g.humanPlayerIds.includes(p.id)) return c;
  const mounted = mountedGun(g, p);
  if (mounted?.field) {
    const gun = mounted as FieldGun;
    p.mode = "Laying field gun";
    const want = choose(g, gun, p);
    // Each round laid a little off; the error drifts between rounds.
    const error = botAimOffset(p, gun.lastShotAt * 31, g.settingsOf(p.team).aimError * botFieldGunRules.layError);
    if (want) {
      want.yaw += error.yaw;
      want.pitch += error.pitch * 0.5;
    }
    const laid = want ? withinArc(gun, want.yaw, want.pitch) : { yaw: gun.baseYaw, pitch: 0 };
    const out: Command = {
      ...c,
      x: 0,
      z: 0,
      sprint: false,
      aim: false,
      fire: false,
      reload: false,
      interact: false,
      grenade: false,
      melee: false,
      yaw: laid.yaw,
      pitch: laid.pitch,
    };
    if (!want) return out;
    out.shell = want.shell;
    const onTarget =
      Math.abs(angleDelta(gun.yaw, laid.yaw)) <
        botFieldGunRules.laid + (want.tank ? Math.atan2(tankRules.width / 3, Math.max(1, dist(gun.at, want.tank))) : 0) &&
      Math.abs(gun.pitch - laid.pitch) < botFieldGunRules.laid &&
      Math.abs(angleDelta(laid.yaw, want.yaw)) < 0.01;
    out.fire = onTarget && gun.ammo > 0 && !gun.reloadAt && gun.field.loaded === want.shell;
    return out;
  }
  if (mounted) return c;
  const gun = crewedGun(g, p);
  if (!gun || gun.operator !== undefined) return c;
  const d = Math.hypot(gun.seat.x - p.x, gun.seat.z - p.z);
  if (d < fieldGunRules.mountReach - 0.5 && Math.abs(gun.seat.y - p.y) < botFieldGunRules.seatLevel) {
    p.mode = "Manning field gun";
    return {
      ...c,
      x: 0,
      z: 0,
      sprint: false,
      fire: false,
      aim: false,
      interact: !p.commandInteractHeld,
      yaw: turnToward(p.yaw, gun.yaw, 0.3),
    };
  }
  // The last steps straight to the seat.
  if (d < 6) {
    p.mode = "To the field gun";
    return { ...c, x: (gun.seat.x - p.x) / Math.max(0.1, d), z: (gun.seat.z - p.z) / Math.max(0.1, d), sprint: false };
  }
  return c;
}
