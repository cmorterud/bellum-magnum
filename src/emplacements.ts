import { angleDelta } from "./awareness";
import { bodyBlocked, groundHeight, supportHeight } from "./map";
import { viewDirection } from "./player-view";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import type { Command } from "./command";
import type { V3 } from "./engine/vec";
import { weaponProfile } from "./weapons";
import { coolBarrel, type BarrelHeat } from "./weapon-heat";
import { mortarFor, mortarRules } from "./mortar-stats";
import { emplacedGunName, type FactionId } from "./loadouts";
import {
  advanceFieldGun,
  fieldGunAim,
  fieldGunSeat,
  fieldGunView,
  isFieldGun,
  knockOutFieldGun,
  operateFieldGun,
  type FieldGunState,
} from "./field-guns";
import { fieldGunRules } from "./field-gun-stats";

export const emplacementRules = {
  setupTicks: 45,
  durability: 130,
  traverse: Math.PI / 4,
  pitchMin: -0.23,
  pitchMax: 0.33,
  pivotHeight: 1.02,
  sightHeight: 0.11,
  barrelLength: 0.88,
  operatorOffset: 0.8,
};

type GunSupply = { ammo: number; reserve: number };
export type EmplacementPose = { at: V3; seat: V3; baseYaw: number };
export interface Emplacement extends EmplacementPose, GunSupply {
  owner: number;
  team: Team;
  weaponId: string;
  hp: number;
  readyAt: number;
  operator?: number;
  yaw: number;
  pitch: number;
  nextShot: number;
  reloadAt: number;
  lastShotAt: number;
  barrel: BarrelHeat;
  // A trench mortar (src/mortar.ts) rather than a machine gun: its range card
  // in metres and how far the landing ring has bloomed past its settled size.
  mortar?: { range: number; bloom: number };
  // A map's nest (src/map-armoury.ts): either side may man it (its team
  // becomes the gunner's), and it turns all the way round on its pivot.
  neutral?: boolean;
  turns?: boolean;
  // A field gun dug in on the map (src/field-guns.ts) rather than a kit's.
  field?: FieldGunState;
}
export type Placement = EmplacementPose & { valid: boolean; reason?: string; mortar?: boolean };

const offset = (origin: V3, yaw: number, forward: number, side = 0, up = 0): V3 => ({
  x: origin.x + Math.sin(yaw) * forward + Math.cos(yaw) * side,
  y: origin.y + up,
  z: origin.z - Math.cos(yaw) * forward + Math.sin(yaw) * side,
});

// The two kits that set something up: the emplaced machine gun and the mortar.
export const setsUpKit = (p: Pick<Soldier, "loadout">) => p.loadout === "emplacement" || p.loadout === "mortar";
export const kitOwns = (p: Pick<Soldier, "loadout">, gun: Pick<Emplacement, "mortar">) =>
  p.loadout === (gun.mortar ? "mortar" : "emplacement");

export function emplacementWeapon(p: Pick<Soldier, "faction" | "loadout">, era?: 1914) {
  if (p.loadout === "mortar") return mortarFor(p.faction).name;
  return emplacedGunName(p.faction as FactionId | undefined, era);
}

export function mountedGun(g: Game, p: Soldier) {
  return p.mountedGun === undefined ? undefined : g.emplacements.get(p.mountedGun);
}

function footprintClear(g: Game, point: V3, radius: number, height: number) {
  if (bodyBlocked(point.x, point.z, point.y, radius, g.map, height)) return false;
  return [
    [0, 0],
    [radius, 0],
    [-radius, 0],
    [0, radius],
    [0, -radius],
  ].every(([dx, dz]) => Math.abs(supportHeight(point.x + dx, point.z + dz, g.map, point.y + 0.18) - point.y) <= 0.16);
}

export function placementFor(g: Game, p: Soldier, yaw: number): Placement {
  const mortar = p.loadout === "mortar";
  const at = offset(p, yaw, mortar ? 0.95 : 1.25);
  at.y = supportHeight(at.x, at.z, g.map, p.y + 0.18);
  const seat = offset(at, yaw, -(mortar ? mortarRules.operatorOffset : emplacementRules.operatorOffset));
  seat.y = supportHeight(seat.x, seat.z, g.map, at.y + 0.18);
  const placement = { at, seat, baseYaw: yaw, ...(mortar ? { mortar: true } : {}) };
  if (
    !setsUpKit(p) ||
    p.hp <= 0 ||
    p.emplacementLost ||
    p.mantle ||
    p.hop ||
    p.fall ||
    p.melee ||
    p.mountedGun !== undefined ||
    p.flameKit !== undefined ||
    Math.abs(p.y - at.y) > 0.18 ||
    g.tick < p.staggerUntil ||
    g.tick < p.throwUntil
  )
    return { ...placement, valid: false, reason: "You need a ready kit and level ground" };
  if (g.emplacements.has(p.id)) return { ...placement, valid: false, reason: "Pack up your existing emplacement first" };
  const reason = siteTrouble(g, placement, mortar, p);
  return reason ? { ...placement, valid: false, reason } : { ...placement, valid: true };
}

/** Why a gun can't stand here, or undefined when it can. `by`: the man setting it up, who may be in the way. */
export function siteTrouble(g: Game, { at, seat, baseYaw: yaw }: EmplacementPose, mortar: boolean, by?: Soldier): string | undefined {
  // A machine gun needs a clear line ahead; a mortar needs open sky above.
  const breech = offset(at, yaw, 0, 0, mortar ? mortarRules.muzzleHeight : emplacementRules.pivotHeight);
  const muzzle = mortar ? offset(breech, yaw, 0.6, 0, 4) : offset(breech, yaw, emplacementRules.barrelLength);
  if (
    !footprintClear(g, at, mortar ? 0.4 : 0.52, 1.22) ||
    !footprintClear(g, seat, 0.4, 1.42) ||
    Math.abs(seat.y - at.y) > 0.16 ||
    g.collision.ray(breech, muzzle) < 0.999
  )
    return mortar ? "Find level ground with open sky above the tube" : "Find room for the gun and operator on level ground";
  for (const gun of g.emplacements.values()) {
    if (Math.abs(gun.at.y - at.y) < 1.3 && Math.hypot(gun.at.x - at.x, gun.at.z - at.z) < 1.8) return "Too close to another emplacement";
  }
  if (
    g.players.some(
      (q) =>
        q !== by &&
        q.hp > 0 &&
        Math.abs(q.y - at.y) < 1.3 &&
        (Math.hypot(q.x - at.x, q.z - at.z) < 0.75 || Math.hypot(q.x - seat.x, q.z - seat.z) < 0.65),
    )
  )
    return "Another soldier is in the way";
  return undefined;
}

export function nearbyGun(g: Game, p: Soldier) {
  let result: Emplacement | undefined;
  let distance = Infinity;
  for (const gun of g.emplacements.values()) {
    // A field gun answers to whoever reaches its seat first, either side; a
    // map's nest (src/map-armoury.ts) to whoever reaches it while it's free.
    const field = isFieldGun(gun);
    if (
      field
        ? gun.field.downUntil !== undefined || (gun.team !== p.team && gun.operator !== undefined)
        : gun.team !== p.team && !(gun.neutral && gun.operator === undefined)
    )
      continue;
    if (Math.abs(gun.seat.y - p.y) > (field ? 0.45 : 0.32)) continue;
    const d = Math.hypot(gun.seat.x - p.x, gun.seat.z - p.z);
    if (
      d >= (field ? fieldGunRules.mountReach : 1.85) ||
      d >= distance ||
      g.collision.ray(offset(p, 0, 0, 0, 1), offset(gun.seat, 0, 0, 0, 1)) < 0.999
    )
      continue;
    result = gun;
    distance = d;
  }
  return result;
}

function profileFor(gun: Pick<Emplacement, "weaponId">) {
  return weaponProfile({ weapon: "machineGun", weaponId: gun.weaponId });
}

export function supply(weaponId: string, mortar = false): GunSupply {
  if (mortar) return { ammo: mortarRules.bombs, reserve: 0 };
  const { magazine, reserve } = profileFor({ weaponId });
  return { ammo: magazine, reserve };
}

export function dismount(g: Game, p: Soldier, announce = true) {
  const gun = mountedGun(g, p);
  p.mountedGun = undefined;
  if (!gun || gun.operator !== p.id) return;
  gun.operator = undefined;
  p.triggerPressed = false;
  if (announce) g.emit({ type: "emplacement", actor: p.id, phase: "dismount", owner: gun.owner });
}

export function emplacementCommand(g: Game, p: Soldier, c: Command, interactPressed: boolean) {
  const mounted = mountedGun(g, p);
  if (mounted && interactPressed) {
    dismount(g, p);
    return true;
  }
  if (mounted) return true;
  if (!c.deployGun && !c.packGun && !interactPressed) return false;
  if (c.deployGun) {
    const placement = placementFor(g, p, c.yaw);
    if (placement.valid) {
      const weaponId = emplacementWeapon(p, g.map.era),
        mortar = p.loadout === "mortar";
      const { at, seat, baseYaw } = placement;
      const packed = p.packedEmplacement;
      g.emplacements.set(p.id, {
        at,
        seat,
        baseYaw,
        owner: p.id,
        team: p.team,
        weaponId,
        hp: emplacementRules.durability,
        readyAt: g.tick + emplacementRules.setupTicks,
        yaw: baseYaw,
        pitch: 0,
        ...(packed ? { ammo: packed.ammo, reserve: packed.reserve, hp: packed.hp } : supply(weaponId, mortar)),
        reloadAt: 0,
        nextShot: g.tick,
        lastShotAt: -1000,
        barrel: { heat: 0, overheated: false },
        ...(mortar ? { mortar: { range: packed?.range ?? mortarRules.startRange, bloom: mortarRules.bloomMax } } : {}),
      });
      p.packedEmplacement = undefined;
      p.protectedUntil = 0;
      g.emit({ type: "emplacement", actor: p.id, phase: "deploy", owner: p.id });
    }
    return true;
  }
  const gun = nearbyGun(g, p);
  if (!gun) return false;
  if (
    p.mantle ||
    p.hop ||
    p.fall ||
    p.melee ||
    g.tick < p.staggerUntil ||
    g.tick < p.throwUntil ||
    gun.operator !== undefined ||
    g.tick < gun.readyAt
  )
    return true;
  if (c.packGun) {
    if (gun.owner === p.id && kitOwns(p, gun)) {
      p.packedEmplacement = { ammo: gun.ammo, reserve: gun.reserve, hp: gun.hp, ...(gun.mortar ? { range: gun.mortar.range } : {}) };
      g.emplacements.delete(gun.owner);
      g.emit({ type: "emplacement", actor: p.id, phase: "pack", owner: gun.owner });
    }
    return true;
  }
  // A field gun's seat is the trail's side on rough, cratered ground: only
  // something standing in it stops the layer, not the lie of the earth.
  const seatClear = gun.field ? !bodyBlocked(gun.seat.x, gun.seat.z, gun.seat.y, 0.3, g.map, 1.42) : footprintClear(g, gun.seat, 0.4, 1.42);
  if (
    !seatClear ||
    g.players.some((q) => q !== p && q.hp > 0 && Math.abs(q.y - gun.seat.y) < 1.3 && Math.hypot(q.x - gun.seat.x, q.z - gun.seat.z) < 0.6)
  )
    return true;
  gun.operator = p.id;
  if (gun.field || gun.neutral) gun.team = p.team;
  p.mountedGun = gun.owner;
  p.reloadAt = 0;
  p.weaponChange = undefined;
  p.protectedUntil = 0;
  g.emit({ type: "emplacement", actor: p.id, phase: "mount", owner: gun.owner });
  return true;
}

/**
 * Where a mounted gun or mortar points for a look: held within its traverse
 * either side of where it was set up, and its elevation limits. The co-op
 * page lays its own gun with this at once instead of waiting for the server.
 */
export function gunAim(gun: Pick<Emplacement, "baseYaw" | "mortar" | "field" | "turns">, yaw: number, pitch: number) {
  if (gun.field) return fieldGunAim(gun, yaw, pitch);
  if (gun.turns) return { yaw, pitch: Math.max(emplacementRules.pitchMin, Math.min(emplacementRules.pitchMax, pitch)) };
  const arc = angleDelta(gun.baseYaw, yaw);
  return {
    yaw: gun.baseYaw + Math.max(-emplacementRules.traverse, Math.min(emplacementRules.traverse, arc)),
    pitch: gun.mortar
      ? Math.max(-0.45, Math.min(0.5, pitch))
      : Math.max(emplacementRules.pitchMin, Math.min(emplacementRules.pitchMax, pitch)),
  };
}

export function operateGun(g: Game, p: Soldier, gun: Emplacement, c: Command) {
  if (isFieldGun(gun)) return operateFieldGun(g, p, gun, c);
  Object.assign(c, { x: 0, z: 0, sprint: false, crouch: true });
  ({ yaw: gun.yaw, pitch: gun.pitch } = gunAim(gun, c.yaw, c.pitch));
  // A pivot nest: the gunner walks round behind the gun as it turns.
  if (gun.turns) {
    gun.baseYaw = gun.yaw;
    gun.seat = {
      x: gun.at.x - Math.sin(gun.yaw) * emplacementRules.operatorOffset,
      y: gun.seat.y,
      z: gun.at.z + Math.cos(gun.yaw) * emplacementRules.operatorOffset,
    };
  }
  Object.assign(p, gun.seat, {
    yaw: gun.yaw,
    pitch: gun.pitch,
    crouched: true,
    prone: false,
    vx: 0,
    vz: 0,
    triggerPressed: false,
    triggerHeld: c.fire,
  });
  const profile = profileFor(gun);
  if ((c.reload || (c.fire && gun.ammo === 0)) && gun.ammo < profile.magazine && gun.reserve > 0 && !gun.reloadAt) {
    gun.reloadAt = g.tick + profile.reloadTicks;
    g.emit({ type: "reload", actor: p.id });
    g.emit({ type: "emplacement", actor: p.id, phase: "reload", owner: gun.owner });
  }
}

export function advanceEmplacements(g: Game) {
  for (const gun of g.emplacements.values()) {
    if (isFieldGun(gun)) {
      advanceFieldGun(g, gun);
      continue;
    }
    coolBarrel(gun.barrel);
    if (!gun.reloadAt || g.tick < gun.reloadAt) continue;
    const added = Math.min(gun.reserve, profileFor(gun).magazine - gun.ammo);
    gun.ammo += added;
    gun.reserve -= added;
    gun.reloadAt = 0;
  }
}

function destroyGun(g: Game, gun: Emplacement) {
  if (isFieldGun(gun)) return knockOutFieldGun(g, gun);
  const operator = gun.operator === undefined ? undefined : g.players[gun.operator];
  if (operator) dismount(g, operator);
  if (gun.owner >= 0) g.players[gun.owner].emplacementLost = true;
  g.emplacements.delete(gun.owner);
  g.emit({ type: "emplacement", actor: gun.owner, phase: "destroy", owner: gun.owner });
}

export function damageEmplacements(g: Game, at: V3, radius: number, damage: number) {
  for (const gun of g.emplacements.values()) {
    if (gun.field?.downUntil !== undefined) continue;
    const center = { ...gun.at, y: gun.at.y + (gun.field ? 0.9 : 0.52) };
    const distance = Math.hypot(center.x - at.x, center.y - at.y, center.z - at.z);
    if (distance >= radius || g.collision.ray(at, center) < 0.995) continue;
    gun.hp -= damage * (1 - distance / radius);
    if (gun.hp <= 0) destroyGun(g, gun);
  }
}

export function checkEmplacementSupport(g: Game) {
  for (const gun of g.emplacements.values()) {
    // A field gun stands on the ground itself: a crater under it overturns it.
    if (isFieldGun(gun)) {
      const y = groundHeight(gun.at.x, gun.at.z, g.map);
      if (Math.abs(y - gun.at.y) > 0.3) {
        destroyGun(g, gun);
        gun.at.y = y;
        gun.seat = fieldGunSeat(gun);
      }
      continue;
    }
    if (!footprintClear(g, gun.at, 0.52, 1.22) || !footprintClear(g, gun.seat, 0.4, 1.42)) destroyGun(g, gun);
  }
}

export function resupplyEmplacement(g: Game, p: Soldier) {
  p.emplacementLost = false;
  p.packedEmplacement = undefined;
  const gun = g.emplacements.get(p.id);
  if (gun)
    Object.assign(gun, supply(gun.weaponId, !!gun.mortar), {
      hp: emplacementRules.durability,
      reloadAt: 0,
      barrel: { heat: 0, overheated: false },
    });
}

/** How long a gun takes to load, in ticks. */
export const gunReloadTicks = (gun: Pick<Emplacement, "weaponId">) => profileFor(gun).reloadTicks;
/** 0..1 through a reload under way. */
export const gunReloadProgress = (gun: Pick<Emplacement, "weaponId" | "reloadAt">, tick: number) =>
  Math.max(0, Math.min(1, 1 - (gun.reloadAt - tick) / gunReloadTicks(gun)));

export function emplacementView(gun: Emplacement) {
  if (gun.field) return fieldGunView(gun);
  const dir = viewDirection(gun.yaw, gun.pitch);
  if (gun.mortar) {
    // The mortarman kneels behind the baseplate, left of the tube, and looks
    // out past it the way the sight on its left side does.
    const side = -0.42;
    const eye = { x: gun.seat.x + Math.cos(gun.baseYaw) * side, y: gun.seat.y + 1.3, z: gun.seat.z + Math.sin(gun.baseYaw) * side };
    const pivot = { ...gun.at, y: gun.at.y + 0.3 };
    const muzzle = { ...gun.at, y: gun.at.y + mortarRules.muzzleHeight };
    return { eye, pivot, muzzle };
  }
  const pivot = { ...gun.at, y: gun.at.y + emplacementRules.pivotHeight };
  // Both sights sit above the barrel on the rotating assembly.
  const back = emplacementRules.operatorOffset,
    up = emplacementRules.sightHeight;
  const eye = {
    x: pivot.x - dir.x * back - Math.sin(gun.yaw) * Math.sin(gun.pitch) * up,
    y: pivot.y - dir.y * back + Math.cos(gun.pitch) * up,
    z: pivot.z - dir.z * back + Math.cos(gun.yaw) * Math.sin(gun.pitch) * up,
  };
  const muzzle = {
    x: pivot.x + dir.x * emplacementRules.barrelLength,
    y: pivot.y + dir.y * emplacementRules.barrelLength,
    z: pivot.z + dir.z * emplacementRules.barrelLength,
  };
  return { eye, pivot, muzzle };
}
