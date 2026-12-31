// The spy: he takes the coat of a fallen enemy and walks among them. While he
// has it on, enemy bots leave him alone, but one who sees him close by grows
// suspicious, and calls him out when he is sure. Other players have only their
// eyes: he wears no blue, so whoever has an enemy's cloth and no mark of his
// own side is the spy (src/render/shared.ts badge).
//
// Any shot of his own, a hit, a flag, a gun or a tank takes the coat off for
// good, and he needs another. In it or out of it he can set a bomb under an
// enemy gun and cut their telephone line (src/telephones.ts).
import { angleDelta } from "./awareness";
import type { Command } from "./command";
import { rifleHeight } from "./combat-rules";
import { carriedFlag } from "./ctf";
import { damageEmplacements, destroyGun, type Emplacement } from "./emplacements";
import type { V3 } from "./engine/vec";
import { factionFor, kitFor, riflemanWeapon, type FactionId } from "./loadouts";
import { dist } from "./map";
import { sightLimit } from "./night";
import { gunChargeProfile } from "./orders";
import type { Grenade, Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { smokeBlocks } from "./smoke";
import { cutLine, lineCut, telephoneOf, type Telephone } from "./telephones";
import { earnValour } from "./valour";
import { armWith, dropCenter, loadoutForWeapon, type DroppedWeapon } from "./weapon-drops";
import { weaponProfile } from "./weapons";

export const spyRules = {
  /** The most players of a side who may be spies at once. */
  aSide: 2,
  coat: { reach: 1.9, ticks: 3 * 30 },
  bomb: { reach: 2.4, ticks: 2.5 * 30, fuse: 7 * 30 },
  line: { reach: 1.9, ticks: 3 * 30 },
  /** Nobody changes coats with an enemy this near looking on. */
  watched: 14,
  /** Whoever sees the knife go in from this near knows him. */
  witness: 16,
  /** Half the angle a man takes in. */
  view: 1.05,
  doubt: {
    reach: 10,
    /** How fast it grows, a second, at the edge of that and face to face. */
    far: 0.16,
    near: 0.85,
    /** Running, going bent low, aiming and working make it grow this many times as fast. */
    runs: 1.8,
    low: 1.4,
    aims: 1.5,
    works: 2.2,
    /** A man in a fight has little mind for him. */
    busy: 0.6,
    skill: { recruit: 0.6, regular: 0.9, veteran: 1.2 },
    /** It passes this fast, a second, this long after the last look. */
    fades: 0.15,
    after: 30,
    /** At this he turns to look. */
    turns: 0.4,
    /** Everybody this near hears him called out. */
    heard: 16,
    everyTicks: 3,
  },
};

export interface Coat {
  /** The army he belongs to. */
  own: FactionId;
  at: number;
}
export type SpyWork = "coat" | "bomb" | "line";
/** A bot who is growing suspicious of him: who, how sure (0 to 1), and when he last looked. */
export type Doubt = [id: number, doubt: number, at: number];
/** Why a coat came off: called out, hit, seen with the knife, or by his own doing. */
export type CoatLost = "caught" | "hit" | "knife" | "own";
export type SpyEvent = {
  type: "spy";
  phase: "coat" | "off" | "bomb" | "gun" | "line";
  actor: number;
  team: Team;
  at: V3;
  why?: CoatLost;
  /** Who knew him. */
  by?: number;
};

export const isSpy = (p: Pick<Soldier, "loadout">) => p.loadout === "spy";
const other = (team: Team): Team => (team === "blue" ? "red" : "blue");
const tell = (g: Game, p: Soldier, phase: SpyEvent["phase"], more: Partial<SpyEvent> = {}) =>
  g.emit({ type: "spy", phase, actor: p.id, team: p.team, at: { x: p.x, y: p.y, z: p.z }, ...more });

/** Whether his boots tell an enemy what he is: a player in the coat keeps his secret, a bot does not (src/bot-spy.ts). */
export const betrays = (g: Pick<Game, "humanPlayerIds">, p: Pick<Soldier, "id" | "coat">) => !p.coat || !g.humanPlayerIds.includes(p.id);

type SpyCount = Pick<Game, "players" | "humanPlayerIds" | "gunners">;
/** The spies a side has besides this man: living ones, those whose next life it is, and one up at the aeroplane's gun. */
export const otherSpies = (g: SpyCount, p: Pick<Soldier, "id" | "team">) =>
  g.humanPlayerIds.filter((id) => {
    const q = g.players[id];
    if (!q || id === p.id || q.team !== p.team) return false;
    return (
      (q.pendingLoadout ?? q.loadout) === "spy" ||
      (q.hp > 0 && q.loadout === "spy") ||
      g.gunners.some((t) => t.actor === id && t.kept?.loadout === "spy")
    );
  }).length;
export const spiesFull = (g: SpyCount, p: Pick<Soldier, "id" | "team">) => otherSpies(g, p) >= spyRules.aSide;

/** Whether this enemy, on his feet, has him in plain view this near. */
export function eyesOn(g: Game, q: Soldier, p: Soldier, reach: number) {
  if (q.team === p.team || q.hp <= 0 || q.downed || q.aloft || q.away) return false;
  if (Math.abs(q.x - p.x) > reach || Math.abs(q.z - p.z) > reach || Math.abs(q.y - p.y) > 2.5) return false;
  const d = dist(p, q);
  if (d > Math.min(reach, sightLimit(g, p))) return false;
  if (d > 0.5 && Math.abs(angleDelta(q.yaw, Math.atan2(p.x - q.x, q.z - p.z))) > spyRules.view) return false;
  const from = { x: q.x, y: q.y + rifleHeight(g.map, q), z: q.z },
    to = { x: p.x, y: p.y + (p.prone ? 0.3 : p.crouched ? 0.8 : 1.3), z: p.z };
  return !smokeBlocks(g, from, to) && g.collision.ray(from, to) > 0.99;
}
export const watchedBy = (g: Game, p: Soldier, reach: number, but?: number) =>
  g.players.find((q) => q.id !== but && eyesOn(g, q, p, reach));

const fit = (p: Soldier) =>
  p.hp > 0 &&
  !p.downed &&
  !p.aloft &&
  p.tank === undefined &&
  p.mountedGun === undefined &&
  p.sidecar === undefined &&
  !p.mantle &&
  !p.melee;

/** The fallen enemy beside him whose coat he can take. */
export function coatInReach(g: Pick<Game, "weaponDrops">, p: Soldier): DroppedWeapon | undefined {
  if (!isSpy(p) || p.coat || !fit(p)) return undefined;
  let best: DroppedWeapon | undefined,
    nearest = spyRules.coat.reach;
  for (const d of g.weaponDrops.list) {
    if (!d.fallen || d.team === p.team) continue;
    const at = dropCenter(d),
      far = Math.hypot(at.x - p.x, at.z - p.z);
    if (far < nearest && Math.abs(at.y - p.y) < 1.6) [best, nearest] = [d, far];
  }
  return best;
}
/** Whether that gun of theirs can be blown up. */
const standsAgainst = (gun: Emplacement, team: Team) =>
  gun.team !== team && gun.field?.downUntil === undefined && !(gun.neutral && gun.operator === undefined);
export const enemyGuns = (g: Pick<Game, "emplacements">, p: Soldier) =>
  [...g.emplacements.values()].filter((gun) => standsAgainst(gun, p.team));
export function gunInReach(g: Pick<Game, "emplacements" | "grenades">, p: Soldier): Emplacement | undefined {
  if (!isSpy(p) || p.bombed || !fit(p)) return undefined;
  return enemyGuns(g, p).find(
    (gun) =>
      Math.hypot(gun.at.x - p.x, gun.at.z - p.z) < spyRules.bomb.reach &&
      Math.abs(gun.at.y - p.y) < 1.4 &&
      !g.grenades.some((b) => b.gun === gun.owner),
  );
}
export function lineInReach(g: Game, p: Soldier): Telephone | undefined {
  if (!isSpy(p) || !fit(p) || !g.artillery.enabled) return undefined;
  const set = telephoneOf(g, other(p.team));
  return set && dist(set, p) < spyRules.line.reach && !lineCut(g, set.team) ? set : undefined;
}
/** What he can put his hands to here. */
export const spyWork = (g: Game, p: Soldier): SpyWork | undefined =>
  coatInReach(g, p) ? "coat" : gunInReach(g, p) ? "bomb" : lineInReach(g, p) ? "line" : undefined;

/** Holding Interact at a body, a gun or a telephone. True while his hands are full. */
export function workSpy(g: Game, p: Soldier, c: Command): boolean {
  if (!isSpy(p)) return false;
  const kind = c.interact ? spyWork(g, p) : undefined;
  if (!kind) {
    p.spying = undefined;
    return false;
  }
  if (p.spying?.kind !== kind) {
    // One job to a press: held on, it does not run into the next.
    if (p.spying === undefined && p.spied) return false;
    p.spying = { kind, ticks: 0 };
  }
  c.x = c.z = 0;
  c.fire = c.aim = c.sprint = c.grenade = c.smoke = c.reload = false;
  c.crouch = true;
  if (kind === "coat" && watchedBy(g, p, spyRules.watched)) {
    p.spying = { kind, ticks: 0, watched: true };
    return true;
  }
  p.spying = { kind, ticks: p.spying.ticks + 1 };
  if (p.spying.ticks < spyRules[kind].ticks) return true;
  p.spying = undefined;
  p.spied = true;
  if (kind === "coat") putOn(g, p, coatInReach(g, p)!);
  else if (kind === "bomb") setBomb(g, p, gunInReach(g, p)!);
  else {
    cutLine(g, other(p.team));
    tell(g, p, "line");
    earnValour(g, p.id, "spy");
  }
  return true;
}

function putOn(g: Game, p: Soldier, drop: DroppedWeapon) {
  const theirs = factionFor(g.map, other(p.team)),
    plain = drop.weapon.kind === "serviceRifle" && loadoutForWeapon(drop.weapon.kind, drop.weapon.id) === "rifleman",
    id = riflemanWeapon(theirs, kitFor(g.map)),
    full = weaponProfile({ weapon: "serviceRifle", weaponId: id });
  g.weaponDrops.list.splice(g.weaponDrops.list.indexOf(drop), 1);
  armWith(
    g,
    p,
    plain ? drop.weapon : { kind: "serviceRifle", id, ammo: full.magazine, reserve: full.reserve, nextShot: 0, lastShotAt: -1000 },
  );
  p.loadout = "spy";
  p.coat = { own: p.faction ?? factionFor(g.map, p.team), at: g.tick };
  p.faction = theirs;
  p.protectedUntil = 0;
  p.wary = [];
  // Whoever had him in his sights a moment ago has lost him: a bot would keep at him until it next looked about.
  for (const q of g.players) if (q.target === p.id && !g.humanPlayerIds.includes(q.id)) q.target = -1;
  tell(g, p, "coat");
}

/** The coat comes off, and he is what he was. */
export function takeOff(g: Game, p: Soldier, why: CoatLost, by?: Soldier) {
  if (!p.coat) return;
  p.faction = p.coat.own;
  p.coat = p.wary = undefined;
  tell(g, p, "off", { why, ...(by ? { by: by.id } : {}) });
  // Whoever is near turns on him.
  const about = why === "own" || !g.tactics ? [] : g.players;
  for (const q of about)
    if (q.team !== p.team && q.hp > 0 && dist(p, q) < spyRules.doubt.heard) g.tactics!.heard[q.id] = { x: p.x, z: p.z, tick: g.tick };
}

/** A wound given: it costs whichever of the two is in the enemy's coat. */
export function coatStruck(g: Game, victim: Soldier, source: Soldier | undefined, kind: string, weapon: string) {
  if (!source || source.team === victim.team) return;
  if (victim.coat && ["bullet", "melee", "burn"].includes(kind)) takeOff(g, victim, "hit", source);
  if (!source.coat || kind !== "melee") return;
  const saw = weapon === "Trench knife" ? watchedBy(g, source, spyRules.witness, victim.id) : victim;
  if (saw) takeOff(g, source, "knife", saw);
}

function setBomb(g: Game, p: Soldier, gun: Emplacement) {
  const at = { x: (gun.at.x + p.x) / 2, y: gun.at.y + 0.2, z: (gun.at.z + p.z) / 2 };
  p.bombed = true;
  const bomb: Grenade = {
    ...at,
    id: ++g.grenadeSequence,
    kind: "charge",
    gun: gun.owner,
    actor: p.id,
    team: p.team,
    vx: 0,
    vy: 0,
    vz: 0,
    bornAt: g.tick,
    explodeAt: g.tick + spyRules.bomb.fuse,
  };
  g.grenades.push(bomb);
  tell(g, p, "bomb");
}
/** The bomb goes off: it kills round the gun, and that gun is done for. */
export function blowGun(g: Game, bomb: Grenade) {
  const gun = g.emplacements.get(bomb.gun!),
    at = { x: bomb.x, y: bomb.y + 0.6, z: bomb.z },
    theirs = !!gun && gun.team !== bomb.team && gun.field?.downUntil === undefined;
  // From over the gun: its own bulk must not shield the men round it.
  g.explode({ ...at, y: at.y + 1.4 }, bomb.actor, bomb.team, gunChargeProfile);
  damageEmplacements(g, at, 3, 500);
  if (!theirs) return;
  if (g.emplacements.get(bomb.gun!) === gun && gun.field?.downUntil === undefined) destroyGun(g, gun);
  const p = g.players[bomb.actor];
  if (!p) return;
  tell(g, p, "gun", { at });
  earnValour(g, p.id, "spy");
}

/** What gives him away at once. */
const undone = (g: Game, p: Soldier) =>
  p.hp <= 0 ||
  !!p.downed ||
  !isSpy(p) ||
  !!p.aloft ||
  p.tank !== undefined ||
  p.mountedGun !== undefined ||
  p.sidecar !== undefined ||
  p.lastShotAt >= p.coat!.at ||
  (!!p.throwAction && !p.throwAction.smoke) ||
  (!!g.ctf && !!carriedFlag(g, p));

/** Once a tick. */
export function advanceSpies(g: Game) {
  for (const p of g.players) {
    if (p.spied && !p.command.interact) p.spied = undefined;
    if (p.spying && !fit(p)) p.spying = undefined;
    if (p.coat) {
      if (undone(g, p)) takeOff(g, p, "own");
      else if (g.tick % spyRules.doubt.everyTicks === p.id % spyRules.doubt.everyTicks) suspect(g, p);
    }
  }
}

/** How fast a man's doubt grows, a second, with the spy this far off and doing what he does. */
export function doubtRate(p: Soldier, far: number, busy: boolean) {
  const r = spyRules.doubt,
    close = Math.max(0, 1 - far / r.reach) ** 1.5;
  return (
    (r.far + (r.near - r.far) * close) *
    (p.command.sprint && Math.hypot(p.vx, p.vz) > 4 ? r.runs : 1) *
    (p.spying ? r.works : p.crouched || p.prone ? r.low : 1) *
    (p.command.aim ? r.aims : 1) *
    (busy ? r.busy : 1)
  );
}
function suspect(g: Game, p: Soldier) {
  const r = spyRules.doubt,
    seconds = r.everyTicks / 30,
    had = p.wary ?? [],
    wary: Doubt[] = [];
  for (const q of g.players) {
    const old = had.find(([id]) => id === q.id);
    // Players judge for themselves.
    const looks = !g.humanPlayerIds.includes(q.id) && eyesOn(g, q, p, r.reach);
    if (!looks && !old) continue;
    let [, doubt, at] = old ?? [q.id, 0, g.tick];
    if (looks) {
      doubt += doubtRate(p, dist(p, q), q.target >= 0) * r.skill[g.settingsOf(q.team).difficulty ?? "regular"] * seconds;
      at = g.tick;
    } else if (q.hp <= 0 || q.downed) continue;
    else if (g.tick - at > r.after) doubt -= r.fades * seconds;
    if (doubt >= 1) return takeOff(g, p, "caught", q);
    if (doubt <= 0) continue;
    if (doubt >= r.turns && looks && g.tactics) g.tactics.heard[q.id] = { x: p.x, z: p.z, tick: g.tick };
    wary.push([q.id, Math.round(doubt * 1000) / 1000, at]);
  }
  p.wary = wary;
}
