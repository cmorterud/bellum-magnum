// Field guns dug in at a few fixed places on the maps where tanks fight: each
// side's quick-firing field gun (src/field-gun-stats.ts), laid over open
// sights. Any soldier walks up to the layer's seat and presses Interact to
// man one, whichever side dug it in (a gun overrun is turned on its owners).
// It turns and tips after the layer's look; the trigger fires the round
// in the breech, armour-piercing or high explosive, and the crew reloads.
// A second soldier of the gun's side at the loader's place reloads it faster.
// The shield stops rifle and machine-gun rounds from the front.
//
// A field gun is an Emplacement (src/emplacements.ts) with `field` set and a
// negative owner, so Interact, the seat, the co-op snapshot and the blast
// damage all come from the mounted-gun code; its shells fly with the tanks'
// (src/tanks.ts advanceShells). Only on tank maps with tanks switched on.
import { turnToward } from "./awareness";
import { finish, type Work } from "./engine/sliced-work";
import type { Emplacement } from "./emplacements";
import { bodyBlocked, groundHeight } from "./map";
import type { Vec, V3 } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import type { Command } from "./command";
import { factionFor } from "./loadouts";
import { fieldGunFor, fieldGunReloadTicks, fieldGunRules, fieldGunSpecs, type FieldGunModel, type FieldGunShell } from "./field-gun-stats";
import { hullDistance, rayTanks, supportsTanks } from "./tanks";
import { viewDirection } from "./player-view";
import { mapTraits } from "./map-traits";

export interface FieldGunState {
  model: FieldGunModel;
  // Index among the map's gun sites; the emplacement's owner is -1 - site.
  site: number;
  // The side that dug it in (an overrun gun keeps fighting for its captors).
  home: Team;
  // The round the crew will load next, and the one in the breech.
  shell: FieldGunShell;
  loaded?: FieldGunShell;
  // Knocked out until this tick, then put right.
  downUntil?: number;
  // Whether the reload under way has a loader.
  assisted?: boolean;
}
export type FieldGun = Emplacement & { field: FieldGunState };
export const isFieldGun = (gun: Emplacement | undefined): gun is FieldGun => !!gun?.field;
export const fieldGunOwner = (site: number) => -1 - site;
export const fieldGunUsable = (g: Pick<Game, "tick">, gun: FieldGun) => gun.field.downUntil === undefined;

const sideOffset = (at: Vec, yaw: number, forward: number, side: number): Vec => ({
  x: at.x + Math.sin(yaw) * forward + Math.cos(yaw) * side,
  z: at.z - Math.cos(yaw) * forward + Math.sin(yaw) * side,
});

// The layer's and loader's places move with the trail as the gun traverses.
export function fieldGunSeat(gun: Pick<Emplacement, "at" | "yaw">): V3 {
  const { back, side } = fieldGunRules.seat;
  return { ...sideOffset(gun.at, gun.yaw, -back, side), y: gun.at.y };
}
export function loaderPlace(gun: Pick<Emplacement, "at" | "yaw">): V3 {
  const { back, side } = fieldGunRules.loader;
  return { ...sideOffset(gun.at, gun.yaw, -back, side), y: gun.at.y };
}

// Where the gun can be laid for a look: any way round, within its elevation
// limits. layFieldGun turns it there, at a player's pace unless told otherwise.
export function fieldGunAim(yaw: number, pitch: number) {
  return { yaw, pitch: Math.max(fieldGunRules.pitchMin, Math.min(fieldGunRules.pitchMax, pitch)) };
}
export function layFieldGun(
  gun: Pick<Emplacement, "yaw" | "pitch">,
  yaw: number,
  pitch: number,
  ticks = 1,
  rate: { yaw: number; pitch: number } = fieldGunRules.playerRate,
) {
  return {
    yaw: turnToward(gun.yaw, yaw, rate.yaw * ticks),
    pitch: turnToward(gun.pitch, fieldGunAim(yaw, pitch).pitch, rate.pitch * ticks),
  };
}

// The layer's eye at the sight, the trunnion and the muzzle.
export function fieldGunView(gun: Pick<Emplacement, "at" | "yaw" | "pitch">) {
  const dir = viewDirection(gun.yaw, gun.pitch);
  const pivot = { ...gun.at, y: gun.at.y + fieldGunRules.boreHeight };
  const { back, side, up } = fieldGunRules.sight;
  const eye = {
    x: pivot.x - dir.x * back + Math.cos(gun.yaw) * side,
    y: pivot.y - dir.y * back + up,
    z: pivot.z - dir.z * back + Math.sin(gun.yaw) * side,
  };
  const l = fieldGunRules.barrelLength;
  const muzzle = { x: pivot.x + dir.x * l, y: pivot.y + dir.y * l, z: pivot.z + dir.z * l };
  return { eye, pivot, muzzle, dir };
}

// ---- Sites ---------------------------------------------------------------

export interface FieldGunSite extends Vec {
  y: number;
  yaw: number;
  team: Team;
}
const siteCache = new WeakMap<object, FieldGunSite[]>();

// Where each map's guns were dug in: behind each side's front line at the
// opening of the battle (attack and defend's first phase), covering the
// ground tanks cross. The site itself is the best level, open spot near
// each point (siteGround, fieldOfFire).
const plannedSites: Record<string, { team: Team; x: number; z: number }[]> = {
  // Frezenberg: each side's guns just behind its trench system, laid over
  // it onto no man's land and the far side's front.
  trenches: [
    { team: "blue", x: -76, z: -22 },
    { team: "blue", x: -76, z: 22 },
    { team: "red", x: 74, z: -24 },
    { team: "red", x: 74, z: 24 },
  ],
  // March 1918: the British forward zone round flags G-I, the Germans
  // behind their jumping-off wire.
  "spring-offensive": [
    { team: "blue", x: 28, z: -26 },
    { team: "blue", x: 28, z: 28 },
    { team: "red", x: 104, z: -34 },
    { team: "red", x: 104, z: 34 },
  ],
};

// Level open ground clear of trenches, buildings, flags and the spawn, with
// a long open field of fire toward the enemy, near each planned point (or,
// on a map without a plan, a third of the way in from either flank, a
// little forward of each side's spawn). Found from the map alone.
export function fieldGunSites(map: Game["map"], ray: Game["collision"]["ray"], source: object = map): FieldGunSite[] {
  return finish(findFieldGunSites(map, ray, source));
}
/** The same a point at a time, for a page that must stay live. Kept by `source`, the map every battle on it is copied from. */
export function* findFieldGunSites(map: Game["map"], ray: Game["collision"]["ray"], source: object = map): Work<FieldGunSite[]> {
  const cached = siteCache.get(source);
  if (cached) return cached;
  // Placed in the map editor: exactly where the designer put them.
  if (map.fieldGuns) {
    const placed = map.fieldGuns.map((f) => ({ x: f.x, y: groundHeight(f.x, f.z, map), z: f.z, yaw: f.yaw, team: f.team }));
    siteCache.set(source, placed);
    return placed;
  }
  const sites: FieldGunSite[] = [];
  const area = map.playArea ?? { width: map.width, depth: map.depth };
  const halfZ = area.depth / 2 - 12,
    halfX = area.width / 2 - 8;
  const plan =
    plannedSites[map.id] ??
    (["blue", "red"] as const).flatMap((team) => {
      const own = map.spawn[team],
        enemy = map.spawn[team === "blue" ? "red" : "blue"];
      const x = own.x + (enemy.x - own.x) * 0.22;
      return [
        { team, x, z: -halfZ * 0.5 },
        { team, x, z: halfZ * 0.5 },
      ];
    });
  for (const point of plan) {
    const enemy = map.spawn[point.team === "blue" ? "red" : "blue"];
    const yaw = enemy.x > point.x ? Math.PI / 2 : -Math.PI / 2;
    let best: (FieldGunSite & { score: number }) | undefined;
    for (let dx = -16; dx <= 16; dx += 2) {
      yield "field guns";
      for (let dz = -16; dz <= 16; dz += 2) {
        const x = point.x + dx,
          z = point.z + dz;
        if (Math.abs(x) > halfX || Math.abs(z) > halfZ) continue;
        if (sites.some((s) => Math.hypot(s.x - x, s.z - z) < 24)) continue;
        // As good as the best at most, however far he sees from here.
        const away = Math.hypot(dx, dz) * 1.5;
        if (best && 90 - away <= best.score) continue;
        const y = siteGround(map, x, z, yaw);
        if (y === undefined) continue;
        const lane = fieldOfFire(ray, x, y, z, yaw);
        if (lane < 45) continue;
        const score = Math.min(lane, 90) - away;
        if (!best || score > best.score) best = { x, y, z, yaw, team: point.team, score };
      }
    }
    if (best) sites.push({ x: best.x, y: best.y, z: best.z, yaw: best.yaw, team: best.team });
  }
  siteCache.set(source, sites);
  return sites;
}

// The gun's ground height if it can be dug in here facing `yaw`, else nothing.
function siteGround(map: Game["map"], x: number, z: number, yaw: number): number | undefined {
  const y = groundHeight(x, z, map);
  // Both wheels level; the muzzle's ground, the crew's and the trail's spade
  // near enough (the carriage tilts to sit on rough ground; src/rendering.ts).
  for (const [f, s, slack] of [
    [0, -0.8, 0.3],
    [0, 0.8, 0.3],
    [1.2, 0, 0.6],
    [-1, -0.55, 0.6],
    [-1, 0.6, 0.6],
    [-3, 0, 0.8],
  ]) {
    const p = sideOffset({ x, z }, yaw, f, s);
    if (Math.abs(groundHeight(p.x, p.z, map) - y) > slack) return undefined;
  }
  // Not in a shell hole or trench, and clear of any trench's lip.
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (const r of [3.5, 6]) {
      const h = groundHeight(x + Math.cos(a) * r, z + Math.sin(a) * r, map);
      if (h < y - 1.2 || h > y + 1) return undefined;
    }
  }
  if (bodyBlocked(x, z, y + 0.15, 3.4, map, 1.6)) return undefined;
  const behind = sideOffset({ x, z }, yaw, -2.2, 0);
  if (bodyBlocked(behind.x, behind.z, y + 0.15, 2.4, map, 1.6)) return undefined;
  if (map.sectors.some((s) => Math.hypot(s.x - x, s.z - z) < 14)) return undefined;
  // Not in a bush or a tree's trunk.
  const near = (b: { x: number; z: number; w: number; d: number }) =>
    Math.abs(b.x - x) < b.w / 2 + 3.5 && Math.abs(b.z - z) < b.d / 2 + 3.5;
  if (map.vegetation?.some(near) || map.boxes.some((b) => (b.kind === "brush" || b.kind === "tree") && near(b))) return undefined;
  // Not in or against a wire belt.
  if (map.wireBelts?.some((b) => Math.abs(b.x - x) < b.w / 2 + 3.5 && Math.abs(b.z - z) < b.d / 2 + 3.5)) return undefined;
  for (const team of ["blue", "red"] as const) {
    const s = map.spawn[team];
    if (Math.hypot(s.x - x, s.z - z) < 16) return undefined;
  }
  return y;
}

// Metres of open ground the gun can see down its arc (the mean of three
// bearings, each up to 120 m).
function fieldOfFire(ray: Game["collision"]["ray"], x: number, y: number, z: number, yaw: number) {
  const from = { x, y: y + fieldGunRules.boreHeight + 0.1, z };
  let total = 0;
  for (const turn of [-0.3, 0, 0.3]) {
    const d = viewDirection(yaw + turn, 0),
      reach = 120;
    total += reach * ray(from, { x: from.x + d.x * reach, y: from.y, z: from.z + d.z * reach });
  }
  return total / 3;
}

export const fieldGunsOn = (g: Pick<Game, "map" | "tanks">) => !!g.tanks?.enabled && supportsTanks(g.map) && !mapTraits(g.map).practice;

export function createFieldGun(g: Pick<Game, "map" | "tick">, site: FieldGunSite, index: number): FieldGun {
  const model = fieldGunFor(factionFor(g.map, site.team));
  const gun: FieldGun = {
    at: { x: site.x, y: site.y, z: site.z },
    seat: { x: 0, y: 0, z: 0 },
    baseYaw: site.yaw,
    yaw: site.yaw,
    pitch: 0,
    owner: fieldGunOwner(index),
    team: site.team,
    weaponId: fieldGunSpecs[model].name,
    hp: fieldGunRules.durability,
    readyAt: 0,
    ammo: 1,
    reserve: 0,
    nextShot: 0,
    reloadAt: 0,
    lastShotAt: -1000,
    barrel: { heat: 0, overheated: false },
    field: { model, site: index, home: site.team, shell: "ap", loaded: "ap" },
  };
  gun.seat = fieldGunSeat(gun);
  return gun;
}

// `ray`: the map's own collision (the same in every client and the tests).
export function placeFieldGuns(g: Game, ray: Game["collision"]["ray"], source: object = g.map) {
  if (!fieldGunsOn(g)) return;
  fieldGunSites(g.map, ray, source).forEach((site, i) => {
    const gun = createFieldGun(g, site, i);
    g.emplacements.set(gun.owner, gun);
  });
}

export function* fieldGuns(g: Pick<Game, "emplacements">): Generator<FieldGun> {
  for (const gun of g.emplacements.values()) if (isFieldGun(gun)) yield gun;
}

// ---- Crew ----------------------------------------------------------------

export function loaderAt(g: Game, gun: FieldGun): Soldier | undefined {
  const spot = loaderPlace(gun);
  return g.players.find(
    (q) =>
      q.hp > 0 &&
      !q.downed &&
      q.team === gun.team &&
      q.id !== gun.operator &&
      q.tank === undefined &&
      q.mountedGun === undefined &&
      Math.abs(q.y - spot.y) < 0.6 &&
      Math.hypot(q.x - spot.x, q.z - spot.z) < fieldGunRules.loaderReach,
  );
}

// The manned gun of a soldier's side whose loader's place he stands at.
export function loadingFor(g: Game, p: Soldier): FieldGun | undefined {
  for (const gun of fieldGuns(g)) if (gun.operator !== undefined && gun.operator !== p.id && loaderAt(g, gun) === p) return gun;
  return undefined;
}

function startReload(g: Game, gun: FieldGun, actor?: number) {
  const loader = !!loaderAt(g, gun);
  gun.field.assisted = loader;
  gun.reloadAt = g.tick + fieldGunReloadTicks(gun.field.model, loader);
  if (actor !== undefined) g.emit({ type: "emplacement", actor, phase: "reload", owner: gun.owner });
}

// The layer at work: no walking; the gun turns after his look.
export function operateFieldGun(g: Game, p: Soldier, gun: FieldGun, c: Command) {
  Object.assign(c, { x: 0, z: 0, sprint: false, crouch: true });
  const rate = g.humanPlayerIds.includes(p.id) ? fieldGunRules.playerRate : fieldGunRules.botRate;
  ({ yaw: gun.yaw, pitch: gun.pitch } = layFieldGun(gun, c.yaw, c.pitch, 1, rate));
  gun.seat = fieldGunSeat(gun);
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
  // A call for the other round: the next load is that, and a round of the
  // wrong kind in the breech comes out for it.
  if (c.shell && c.shell !== gun.field.shell) {
    gun.field.shell = c.shell;
    if (gun.ammo > 0 && gun.field.loaded !== c.shell && !gun.reloadAt) {
      gun.ammo = 0;
      gun.field.loaded = undefined;
      startReload(g, gun, p.id);
    }
  }
  if (!gun.ammo && !gun.reloadAt) startReload(g, gun, p.id);
}

// Fire the round in the breech along the line the sights are laid on.
export function fireFieldGun(g: Game, p: Soldier, gun: FieldGun) {
  const shell = gun.field.loaded ?? gun.field.shell;
  const spec = fieldGunSpecs[gun.field.model];
  const view = fieldGunView(gun);
  const spread = fieldGunRules.spread;
  const yaw = gun.yaw + (g.random() - 0.5) * spread,
    pitch = gun.pitch + (g.random() - 0.5) * spread;
  // The sight and the bore converge where the sight line first meets
  // something, so the round lands on what the layer sees.
  const look = viewDirection(gun.yaw, gun.pitch),
    reach = fieldGunRules.range;
  const far = { x: view.eye.x + look.x * reach, y: view.eye.y + look.y * reach, z: view.eye.z + look.z * reach };
  const t = Math.max(0.02, Math.min(g.collision.ray(view.eye, far), g.tanks.list.length ? rayTanks(g, view.eye, far).t : 1));
  const target = {
    x: view.eye.x + (far.x - view.eye.x) * t,
    y: view.eye.y + (far.y - view.eye.y) * t,
    z: view.eye.z + (far.z - view.eye.z) * t,
  };
  const from = view.muzzle;
  const len = Math.max(0.5, Math.hypot(target.x - from.x, target.y - from.y, target.z - from.z));
  const off = viewDirection(yaw, pitch);
  const d = {
    x: (target.x - from.x) / len + off.x - look.x,
    y: (target.y - from.y) / len + off.y - look.y,
    z: (target.z - from.z) / len + off.z - look.z,
  };
  const n = Math.hypot(d.x, d.y, d.z) || 1,
    speed = spec.shellSpeed;
  gun.ammo = 0;
  gun.field.loaded = undefined;
  gun.lastShotAt = g.tick;
  gun.nextShot = g.tick + 1;
  p.lastShotAt = g.tick;
  p.protectedUntil = 0;
  g.tanks.shells.push({
    id: ++g.tanks.sequence,
    tank: gun.owner,
    actor: p.id,
    team: p.team,
    ...from,
    previous: { ...from },
    vx: (d.x / n) * speed,
    vy: (d.y / n) * speed,
    vz: (d.z / n) * speed,
    remaining: reach,
    shell,
    gun: gun.field.model,
  });
  g.emit({
    type: "fieldGun",
    phase: "fire",
    gun: gun.owner,
    actor: p.id,
    shell,
    at: { ...from },
    to: { x: from.x + (d.x / n) * reach, y: from.y + (d.y / n) * reach, z: from.z + (d.z / n) * reach },
  });
  startReload(g, gun);
}

export function knockOutFieldGun(g: Game, gun: FieldGun, actor = gun.owner) {
  if (gun.field.downUntil !== undefined) return;
  const crew = gun.operator === undefined ? undefined : g.players[gun.operator];
  gun.operator = undefined;
  if (crew) {
    crew.mountedGun = undefined;
    crew.triggerPressed = false;
    g.emit({ type: "emplacement", actor: crew.id, phase: "dismount", owner: gun.owner });
  }
  gun.hp = 0;
  gun.reloadAt = 0;
  gun.field.downUntil = g.tick + fieldGunRules.restoreTicks;
  g.emit({ type: "fieldGun", phase: "knockedOut", gun: gun.owner, actor, at: { ...gun.at, y: gun.at.y + 1 } });
}

// Reloads finishing, knocked-out guns put right, hulls crushing guns.
export function advanceFieldGun(g: Game, gun: FieldGun) {
  if (gun.field.downUntil !== undefined) {
    if (g.tick < gun.field.downUntil) return;
    // Put right where it stood, back in the hands of the side that dug it in.
    gun.field.downUntil = undefined;
    gun.hp = fieldGunRules.durability;
    gun.at.y = groundHeight(gun.at.x, gun.at.z, g.map);
    gun.yaw = gun.baseYaw;
    gun.pitch = 0;
    gun.seat = fieldGunSeat(gun);
    gun.team = gun.field.home;
    gun.ammo = 1;
    gun.field.loaded = gun.field.shell;
    g.emit({ type: "fieldGun", phase: "restored", gun: gun.owner, actor: gun.owner, at: { ...gun.at, y: gun.at.y + 1 } });
    return;
  }
  if (gun.reloadAt && g.tick >= gun.reloadAt) {
    gun.reloadAt = 0;
    gun.ammo = 1;
    gun.field.loaded = gun.field.shell;
    gun.field.assisted = undefined;
  }
  for (const t of g.tanks.list)
    if (t.state !== "wreck" && t.team !== gun.team && hullDistance(t, { ...gun.at, y: gun.at.y + 0.6 }) < fieldGunRules.crushReach) {
      knockOutFieldGun(g, gun, t.driver ?? gun.owner);
      break;
    }
}

// ---- The shield ----------------------------------------------------------

// First hit of segment a→b on a field gun's shield, as a fraction (1 = none).
export function rayShields(g: Pick<Game, "emplacements">, a: V3, b: V3, ignore?: number): { t: number; gun?: FieldGun } {
  let best = 1,
    hit: FieldGun | undefined;
  const { forward, halfWidth, bottom, top } = fieldGunRules.shield;
  for (const gun of fieldGuns(g)) {
    if (gun.owner === ignore) continue;
    const fx = Math.sin(gun.yaw),
      fz = -Math.cos(gun.yaw);
    const cx = gun.at.x + fx * forward,
      cz = gun.at.z + fz * forward;
    // Cheap reject: the segment nowhere near the plate.
    const minX = Math.min(a.x, b.x) - 1.2,
      maxX = Math.max(a.x, b.x) + 1.2,
      minZ = Math.min(a.z, b.z) - 1.2,
      maxZ = Math.max(a.z, b.z) + 1.2;
    if (cx < minX || cx > maxX || cz < minZ || cz > maxZ) continue;
    const da = (a.x - cx) * fx + (a.z - cz) * fz,
      db = (b.x - cx) * fx + (b.z - cz) * fz;
    if (da === db || Math.sign(da) === Math.sign(db)) continue;
    const t = da / (da - db);
    if (t >= best) continue;
    const px = a.x + (b.x - a.x) * t,
      py = a.y + (b.y - a.y) * t,
      pz = a.z + (b.z - a.z) * t;
    const across = (px - cx) * Math.cos(gun.yaw) + (pz - cz) * Math.sin(gun.yaw);
    if (Math.abs(across) > halfWidth || py < gun.at.y + bottom || py > gun.at.y + top) continue;
    best = t;
    hit = gun;
  }
  return { t: best, gun: hit };
}
