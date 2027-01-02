// Rifle, machine gun and pistol fire: a shot leaving the muzzle, rounds in
// flight, what they hit, and the damage a hit does.
//
// Functions here take the Game (src/simulation.ts) as `g`; the Game keeps a
// method of the same name that calls each.
import { shootLamps } from "../fort-lamps";
import { sceneHolds } from "../phase-scenes";
import { missionHurt } from "../missions/crew";
import { armoured, strikePlate } from "../iron-rules";
import { isFieldGun, rayShields } from "../field-guns";
import { dismount, emplacementView, type Emplacement } from "../emplacements";
import { lightScopeRules } from "../class-mastery";
import { scoped } from "../loadouts";
import { damageAt, type HitZone } from "../weapon-stats";
import { rememberWound, reportDeath, type DamageDetails, type Wound } from "../combat-history";
import { recordHit } from "../hit-reaction";
import { putDown, woundsInstead } from "../downed";
import { reactToThreat } from "../combat-reaction";
import { bulletOnTank, leave as leaveTank, rayTanks } from "../tanks";
import { bulletOnSidecar, raySidecars } from "../sidecar";
import { dropOnDeath } from "../weapon-drops";
import { dropFlame, fireFlame } from "../flamethrower";
import { breakMirror, mirrorOnPath, periscopeEye, periscopeLift, periscopeRaised, periscopeRules } from "../periscope";
import { cancelMelee } from "../melee";
import { eyeHeightOf, cameraHeightOf, hitCentres, hitRadius, hitReachOf, crouchRules } from "../crouch";
import { weaponAim, kickRecoil } from "../recoil";
import { addShotHeat } from "../weapon-heat";
import { hipFireOffset } from "../hip-fire";
import { lmgBrace } from "../lmg-handling";
import { gunOnRing } from "../gunship";
import { firstPersonView, viewMuzzle } from "../player-view";
import { coatStruck } from "../spy";
import { suppressNearMiss, suppressionRules } from "../suppression";
import { damageVegetation } from "../destruction";
import { weaponProfiles, weaponProfile, equippedStats, weaponMount } from "../weapons";
import { redeployTicks } from "../offensive";
import { drawnBetween, type HitPose } from "../lag-compensation";
import { raySphere, type V3 } from "../engine/vec";
import type { Projectile, Soldier, Team } from "../sim-types";
import { sightLine } from "../movement";
import { botSightReach, suppressionReach } from "../bot-settings";
import { projectileRange, rifleHeight, spentRound, timberPassage, timberPassDamage } from "../combat-rules";
import { roundThroughHorde, sightsOnHorde } from "../horde/hits";
import type { Game } from "../simulation";

// Where a round struck a prone soldier, by how far along the body it landed.
function proneZone(victim: Soldier, at: V3, side: number): HitZone {
  const ahead = (at.x - victim.x) * Math.sin(victim.yaw) - (at.z - victim.z) * Math.cos(victim.yaw);
  if (ahead >= 0.14) return "head";
  if (ahead >= -0.4) return side > 0.24 ? "arms" : "chest";
  return ahead >= -0.8 ? "stomach" : "legs";
}

/**
 * How far to a man's left or right a round goes by the middle of him. Not where
 * it enters: a round into the ribs of a man seen from the side enters at his
 * arm, and counted as a hit in the arm however squarely he was aimed at.
 */
function strikesBeside(shot: Pick<Projectile, "vx" | "vz">, at: V3, victim: Soldier) {
  const { vx = 0, vz = 0 } = shot,
    pace = Math.hypot(vx, vz) || 1,
    ux = vx / pace,
    uz = vz / pace;
  const middle = hitCentres(victim).reduce((a, b) =>
    Math.hypot(b.x - at.x, b.y - at.y, b.z - at.z) < Math.hypot(a.x - at.x, a.y - at.y, a.z - at.z) ? b : a,
  );
  const on = Math.max(0, (middle.x - at.x) * ux + (middle.z - at.z) * uz),
    x = at.x + ux * on - middle.x,
    z = at.z + uz * on - middle.z;
  return Math.abs(x * Math.cos(victim.yaw) + z * Math.sin(victim.yaw));
}

/**
 * Where a player's camera stands as he looks along yaw and pitch, as
 * src/render/frame.ts draws it: his eye in first person, otherwise behind and
 * above him, off his right shoulder, drawn in where something is in the way.
 */
export function playerCamera(g: Game, p: Soldier, yaw: number, pitch: number): V3 {
  const eye = periscopeEye(p);
  if (firstPersonView(p, true)) return eye;
  const distance = p.command.aim ? 2.5 : 4,
    flat = Math.cos(pitch) * distance;
  const desired = {
    x: p.x - Math.sin(yaw) * flat + Math.cos(yaw) * 0.65,
    y: p.y + cameraHeightOf(p) - Math.sin(pitch) * distance,
    z: p.z + Math.cos(yaw) * flat + Math.sin(yaw) * 0.65,
  };
  const f = g.collision.ray(eye, desired) * 0.95;
  return { x: eye.x + (desired.x - eye.x) * f, y: eye.y + (desired.y - eye.y) * f, z: eye.z + (desired.z - eye.z) * f };
}

/** Two up on one horse (src/missions/pillion.ts). */
const sharesHorse = (p: Soldier, q: Soldier) => p.behind === q.id || q.behind === p.id;

// How far back a player's screen is, in ticks, when the battle still
// remembers where everyone was then; otherwise 0.
function seenRewind(g: Game, p: Soldier) {
  const rewind = g.viewLag.get(p.id) ?? 0;
  return rewind && g.hitHistory?.seenBy(p.id, g.tick - rewind) ? rewind : 0;
}

// Alone, his own soldier is drawn as late as everybody else, so his sights lay
// on the enemy from where he stood then. (Online his page runs ahead with him.)
const ownStride = 1;
function eyeOnScreen(g: Game, p: Soldier, eye: V3): V3 {
  const rewind = g.screenTick === undefined ? 0 : seenRewind(g, p),
    then = rewind ? g.hitHistory?.seenBy(p.id, g.tick - rewind)?.[p.id] : undefined;
  if (!then?.alive || Math.hypot(then.x - p.x, then.y - p.y, then.z - p.z) > ownStride) return eye;
  return { x: eye.x + then.x - p.x, y: eye.y + then.y - p.y, z: eye.z + then.z - p.z };
}

/** What a soldier's sights rest on from `from` along `dir`: the first thing in the way, or the point `reach` metres off. */
export function sightsRestOn(g: Game, p: Soldier, from: V3, dir: V3, reach: number): V3 {
  const far = { x: from.x + dir.x * reach, y: from.y + dir.y * reach, z: from.z + dir.z * reach };
  let first = Math.min(g.collision.ray(from, far), g.tanks.list.length ? rayTanks(g, from, far).t : 1);
  // Aboard a patrol car, sights and rounds alike pass its own frame and crew.
  first = Math.min(first, raySidecars(g, from, far, p.id).t);
  // A player's sights were on the soldiers his screen showed.
  // Manning a machine gun too: the page lays it on the mouse at once.
  const rewind = seenRewind(g, p),
    past = rewind ? g.hitHistory?.seenBy(p.id, g.tick - rewind) : undefined;
  for (const q of g.players) {
    // Nobody hits a man in an aeroplane, only the aeroplane (src/missions/).
    if (
      q === p ||
      q.hp <= 0 ||
      q.aloft ||
      q.tank !== undefined ||
      (p.sidecar !== undefined && q.sidecar === p.sidecar) ||
      sharesHorse(p, q)
    )
      continue;
    const s: HitPose | Soldier | undefined = past ? past[q.id] : q;
    if (!s || (past && !past[q.id]?.alive)) continue;
    for (const centre of hitCentres(s)) first = Math.min(first, raySphere(from, far, centre, hitRadius(s)));
  }
  if (g.crowd) first = Math.min(first, sightsOnHorde(g, from, far, rewind));
  return { x: from.x + dir.x * reach * first, y: from.y + dir.y * reach * first, z: from.z + dir.z * reach * first };
}

export function fire(g: Game, p: Soldier, gun?: Emplacement, playerControlled = p.id === 0 || g.humanPlayerIds.includes(p.id)) {
  if (!gun && p.weapon === "flamethrower") {
    fireFlame(
      g,
      p,
      (q, n, source, team) =>
        g.damage(q, n, source, team, { kind: "flame", weapon: p.weaponId ?? "Flamethrower", from: g.attackOrigin(source) }),
      (c) => g.applyDestruction(p.id, c),
    );
    return;
  }
  const weapon = gun ? "machineGun" : p.weapon;
  const weaponId = gun?.weaponId ?? p.weaponId;
  const pose = gun ? emplacementView(gun) : undefined;
  let { yaw, pitch } = gun ?? weaponAim(p);
  // A light machine gun on its bipod or a rest fires tight; held, it wanders.
  const brace = !gun && p.weapon === "machineGun" ? lmgBrace(p, g.map) : undefined;
  if (gun) {
    const spread = p.command.aim ? 0.005 : 0.011;
    yaw += (g.random() - 0.5) * spread;
    pitch += (g.random() - 0.5) * spread;
  } else {
    // Fired from the hip, or before the sights are up, a shot wanders.
    const hip = hipFireOffset(p, g.tick, () => g.random(), brace);
    yaw += hip.yaw;
    pitch += hip.pitch;
    // Laid from a mirror image, a periscope rifle's shot wanders a little.
    if (periscopeRaised(p)) {
      yaw += (g.random() - 0.5) * 2 * periscopeRules.spread;
      pitch += (g.random() - 0.5) * 2 * periscopeRules.spread;
    }
  }
  const shooter = gun ?? p;
  shooter.ammo--;
  const profile = weaponProfile({ weapon, weaponId });
  shooter.nextShot = g.tick + profile.shotTicks;
  if (gun) gun.lastShotAt = g.tick;
  // Bloom feeds bot aim drift; the shared recoil below applies to every rifle.
  p.aimBloom = Math.min(1, p.aimBloom + 0.25);
  p.protectedUntil = 0;
  const dir = {
    x: Math.sin(yaw) * Math.cos(pitch),
    y: Math.sin(pitch),
    z: -Math.cos(yaw) * Math.cos(pitch),
  };
  const pivot = pose?.pivot ?? periscopeEye(p);
  const firstPerson = firstPersonView(p, playerControlled);
  // At an aeroplane's gun: his eye where his screen had it, the barrel where she has carried it by now.
  const ring = gun ? undefined : gunOnRing(g, p, { yaw, pitch });
  const camera = pose?.eye ?? ring?.eye ?? (playerControlled ? eyeOnScreen(g, p, playerCamera(g, p, yaw, pitch)) : pivot);
  // A player's round flies to whatever the sights rest on, however far;
  // a bot's sights converge where they always did, so long reach leaves
  // its accuracy as it was.
  const aim = sightsRestOn(g, p, camera, dir, playerControlled ? projectileRange : botSightReach);
  // A player's round meets soldiers where his screen showed them.
  const rewind = seenRewind(g, p);
  const muzzle = profile.muzzle;
  // A raised periscope rifle's sights and muzzle are on the mirror's line.
  let from =
    pose?.muzzle ??
    ring?.muzzle ??
    (periscopeRaised(p)
      ? { x: pivot.x + dir.x * 0.6, y: pivot.y + dir.y * 0.6, z: pivot.z + dir.z * 0.6 }
      : firstPerson
        ? viewMuzzle(p, g.tick)
        : {
            x: p.x + Math.cos(yaw) * weaponMount.x + dir.x * muzzle,
            y: p.y + rifleHeight(g.map, p) + periscopeLift(p),
            z: p.z + Math.sin(yaw) * weaponMount.x + dir.z * muzzle,
          });
  // The barrel sits below the eye, so a round aimed just over a parapet
  // the sights clear would bury itself in the lip a hand's width from the
  // muzzle. When the eye's line clears what the barrel's meets that close,
  // the round flies the eye's line, as a rifleman would lift his muzzle.
  if (playerControlled && !gun) {
    const start = sightLine(g.collision, pivot, from, aim);
    if (start) from = start;
  }
  const length = Math.max(0.001, Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z));
  const speed = profile.projectileSpeed;
  const shot: Projectile = {
    origin: { ...from },
    weapon,
    weaponId,
    id: ++g.projectileSequence,
    damage: profile.damage,
    actor: p.id,
    team: p.team,
    ...from,
    vx: ((aim.x - from.x) / length) * speed,
    vy: ((aim.y - from.y) / length) * speed,
    vz: ((aim.z - from.z) / length) * speed,
    remaining: projectileRange,
    bornAt: g.tick,
    ...(rewind ? { rewind } : {}),
  };
  const barrel = gun?.barrel ?? p.barrel;
  const overheated = addShotHeat(barrel, gun ? "emplaced" : p.weapon);
  g.emit({
    type: "fire",
    weapon,
    weaponId,
    actor: p.id,
    projectile: shot.id,
    recoil: { pitch: p.recoilPitch, yaw: p.recoilYaw },
    heat: barrel.heat,
    ...(gun ? { emplacement: gun.owner } : {}),
    from,
    to: {
      x: from.x + (shot.vx / speed) * projectileRange,
      y: from.y + (shot.vy / speed) * projectileRange,
      z: from.z + (shot.vz / speed) * projectileRange,
    },
  });
  if (overheated) g.emit({ type: "overheat", actor: p.id, at: { ...from }, ...(gun ? { emplacement: gun.owner } : {}) });
  let obstruction = g.collision.ray(pivot, from);
  // Native mesh rays can miss a muzzle starting exactly on a bank face.
  // A crouched barrel must also clear the authoritative height field/cover.
  if (p.crouched) obstruction = Math.min(obstruction, g.grenadeCollision.ray(pivot, from));
  let muzzleVictim: Soldier | undefined;
  // A passenger fires across the driver beside him, never into him.
  for (const q of g.players)
    if (q !== p && q.hp > 0 && q.tank === undefined && (p.sidecar === undefined || q.sidecar !== p.sidecar) && !sharesHorse(p, q))
      for (const centre of hitCentres(q)) {
        const t = raySphere(pivot, from, centre, hitRadius(q));
        if (t < obstruction) {
          obstruction = t;
          muzzleVictim = q;
        }
      }
  // A shotgun's other pellets leave with the first, each its own way in the cone.
  const load = gun ? undefined : equippedStats(p),
    volley = [shot];
  if (load?.pellets) {
    const scatter = load.spread ?? 0,
      flat = { ...shot };
    for (let i = 0; i < load.pellets; i++) {
      const pellet = i ? { ...flat, origin: { ...from }, id: ++g.projectileSequence } : shot;
      const turn = g.random() * Math.PI * 2,
        out = Math.sqrt(g.random()) * scatter,
        heading = Math.atan2(flat.vx, -flat.vz) + Math.cos(turn) * out,
        rise = Math.asin(flat.vy / speed) + Math.sin(turn) * out;
      pellet.vx = Math.sin(heading) * Math.cos(rise) * speed;
      pellet.vy = Math.sin(rise) * speed;
      pellet.vz = -Math.cos(heading) * Math.cos(rise) * speed;
      if (i) volley.push(pellet);
    }
  }
  // One of the horde at the end of his barrel: the round begins behind the muzzle, and meets him.
  if (g.crowd && obstruction >= 1 && sightsOnHorde(g, pivot, from, rewind) < 1) for (const round of volley) Object.assign(round, pivot);
  if (obstruction < 1) {
    // Do not spawn beyond cover or a soldier intersecting the barrel.
    for (const round of volley)
      g.impact(
        round,
        {
          x: pivot.x + (from.x - pivot.x) * obstruction,
          y: pivot.y + (from.y - pivot.y) * obstruction,
          z: pivot.z + (from.z - pivot.z) * obstruction,
        },
        muzzleVictim,
      );
  } else g.projectiles.push(...volley);
  if (!gun) kickRecoil(p, g.tick, brace);
}

export function advanceProjectiles(g: Game) {
  const active: Projectile[] = [];
  const cells = new Map<string, Soldier[]>();
  // A body reaches past its root's cell, a prone one furthest.
  let hitReach = 0;
  for (const p of g.players)
    if (p.hp > 0 && p.tank === undefined && !p.aloft) {
      hitReach = Math.max(hitReach, hitReachOf(p));
      const key = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`;
      const list = cells.get(key);
      if (list) list.push(p);
      else cells.set(key, [p]);
    }
  // The whole tick of a game stepping by halves carries a round half a tick, too.
  const ticks = g.stepTicks;
  const mirrors = g.players.filter((p) => p.periscope && !p.periscope.broken && p.periscope.lift > 0.05);
  const shields = g.tanks.enabled && g.emplacements.size > 0 && [...g.emplacements.values()].some(isFieldGun);
  g.hitHistory?.record(g.tick, g.players, g.humanPlayerIds);
  drawnBetween(g, g.halfStepped, g.players.length);
  for (const shot of g.projectiles) {
    // A newly fired round starts at the muzzle at this tick's boundary.
    if (shot.bornAt === g.tick) {
      active.push(shot);
      continue;
    }
    const speed = Math.hypot(shot.vx, shot.vy, shot.vz);
    if (speed < 1e-6 || !Number.isFinite(speed)) continue;
    const travel = Math.min((speed / 30) * ticks, shot.remaining);
    const from = { x: shot.x, y: shot.y, z: shot.z };
    const to = {
      x: from.x + (shot.vx / speed) * travel,
      y: from.y + (shot.vy / speed) * travel,
      z: from.z + (shot.vz / speed) * travel,
    };
    let nearest = g.collision.ray(from, to);
    let victim: Soldier | undefined;
    // Rounds stop on a tank's plates and only splash it.
    const armour = g.tanks.list.length ? rayTanks(g, from, to) : { t: 1 };
    if (armour.t < nearest) nearest = armour.t;
    const frame = g.sidecars.list.length ? raySidecars(g, from, to, shot.actor) : { t: 1 };
    // Rounds fired from a patrol car pass its own crew (the gun stands above their heads).
    const crew = g.sidecars.list.length ? g.players[shot.actor]?.sidecar : undefined;
    // Nor does a man behind the saddle shoot the one before him (src/missions/pillion.ts).
    const rider = g.players[shot.actor]?.behind ?? -1;
    if (frame.t < nearest) nearest = frame.t;
    // A player's round meets soldiers where his screen showed them; the wound lands on the soldier where he is now.
    const past = shot.rewind ? g.hitHistory?.seenBy(shot.actor, g.tick - shot.rewind) : undefined;
    let shift: V3 | undefined;
    if (past) {
      for (const q of g.players) {
        const s = past[q.id];
        if (
          q.id === shot.actor ||
          q.hp <= 0 ||
          q.aloft ||
          q.tank !== undefined ||
          !s?.alive ||
          (crew !== undefined && q.sidecar === crew) ||
          q.id === rider
        )
          continue;
        for (const centre of hitCentres(s)) {
          const t = raySphere(from, to, centre, hitRadius(s));
          if (t < nearest) {
            nearest = t;
            victim = q;
            shift = { x: q.x - s.x, y: q.y - s.y, z: q.z - s.z };
          }
        }
      }
    } else
      for (let cx = Math.floor((Math.min(from.x, to.x) - hitReach) / 4); cx <= Math.floor((Math.max(from.x, to.x) + hitReach) / 4); cx++)
        for (let cz = Math.floor((Math.min(from.z, to.z) - hitReach) / 4); cz <= Math.floor((Math.max(from.z, to.z) + hitReach) / 4); cz++)
          for (const q of cells.get(`${cx},${cz}`) ?? [])
            if (q.id !== shot.actor && q.id !== rider && q.hp > 0 && (crew === undefined || q.sidecar !== crew))
              for (const centre of hitCentres(q)) {
                const t = raySphere(from, to, centre, hitRadius(q));
                if (t < nearest) {
                  nearest = t;
                  victim = q;
                }
              }
    // A raised periscope's mirror, if the round reaches it first.
    const mirror = mirrors.length ? mirrorOnPath(mirrors, from, to, shot.actor, nearest) : undefined;
    if (mirror) {
      nearest = mirror.t;
      victim = undefined;
    }
    // A field gun's shield, if the round reaches it first.
    const plate = shields ? rayShields(g, from, to) : { t: 1 };
    if (plate.t < nearest) {
      nearest = plate.t;
      victim = undefined;
    }
    // The horde (src/horde/hits.ts): through the first of them, and spent in the last.
    const spent = g.crowd && roundThroughHorde(g, shot, from, to, nearest);
    if (spent !== undefined) {
      const at = { x: from.x + (to.x - from.x) * spent, y: from.y + (to.y - from.y) * spent, z: from.z + (to.z - from.z) * spent };
      g.emit({ type: "impact", actor: shot.actor, projectile: shot.id, at, target: null, hit: true });
      continue;
    }
    if (!victim) shift = undefined;
    shot.x = from.x + (to.x - from.x) * nearest;
    shot.y = from.y + (to.y - from.y) * nearest;
    shot.z = from.z + (to.z - from.z) * nearest;
    const o = shot.origin,
      nerveReach = !o || Math.hypot(from.x - o.x, from.y - o.y, from.z - o.z) < suppressionReach;
    if (nerveReach)
      for (
        let cx = Math.floor((Math.min(from.x, shot.x) - suppressionRules.radius) / 4);
        cx <= Math.floor((Math.max(from.x, shot.x) + suppressionRules.radius) / 4);
        cx++
      )
        for (
          let cz = Math.floor((Math.min(from.z, shot.z) - suppressionRules.radius) / 4);
          cz <= Math.floor((Math.max(from.z, shot.z) + suppressionRules.radius) / 4);
          cz++
        )
          for (const q of cells.get(`${cx},${cz}`) ?? []) suppressNearMiss(g, q, shot, from, shot);
    shootLamps(g, from, shot);
    const before = shot.remaining;
    shot.remaining = Math.max(0, shot.remaining - travel);
    const through =
      nearest < 1 && !victim && !shot.penetrated && !(armour.tank && nearest === armour.t) && !(frame.bike && nearest === frame.t)
        ? timberPassage(g.map, shot, { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z })
        : null;
    if (plate.t < 1 && nearest === plate.t && !mirror) {
      g.emit({
        type: "impact",
        actor: shot.actor,
        projectile: shot.id,
        at: { x: shot.x, y: shot.y, z: shot.z },
        target: null,
        hit: false,
        shield: true,
      });
    } else if (mirror) {
      breakMirror(g, mirror.owner, shot.actor);
      g.emit({
        type: "impact",
        actor: shot.actor,
        projectile: shot.id,
        at: { x: shot.x, y: shot.y, z: shot.z },
        target: null,
        hit: false,
      });
    } else if (through) {
      // Stone stops bullets, wood doesn't: one thin partition, at half damage.
      g.emit({
        type: "impact",
        actor: shot.actor,
        projectile: shot.id,
        at: { x: shot.x, y: shot.y, z: shot.z },
        target: null,
        hit: false,
      });
      const crossed = travel * nearest + Math.hypot(through.x - shot.x, through.y - shot.y, through.z - shot.z);
      Object.assign(shot, through, {
        penetrated: true,
        damage: (shot.damage ?? 25) * timberPassDamage,
        remaining: Math.max(0, before - crossed),
      });
      if (shot.remaining > 0) active.push(shot);
    } else if (nearest < 1 && !victim && frame.bike && nearest === frame.t) {
      bulletOnSidecar(g, frame.bike, shot);
      g.emit({
        type: "impact",
        actor: shot.actor,
        projectile: shot.id,
        at: { x: shot.x, y: shot.y, z: shot.z },
        target: null,
        hit: false,
      });
    } else if (nearest < 1 && !victim && armour.tank && nearest === armour.t) {
      bulletOnTank(g, armour.tank, shot);
      g.emit({
        type: "impact",
        actor: shot.actor,
        projectile: shot.id,
        at: { x: shot.x, y: shot.y, z: shot.z },
        target: null,
        hit: false,
        tank: armour.tank.id,
      });
    } else if (nearest < 1)
      g.impact(
        shot,
        shift ? { x: shot.x + shift.x, y: shot.y + shift.y, z: shot.z + shift.z } : { x: shot.x, y: shot.y, z: shot.z },
        victim,
        from,
      );
    else if (shot.remaining > 0 && !spentRound(g.map, shot)) active.push(shot);
  }
  g.projectiles = active;
}

export function attackOrigin(g: Game, source: number): V3 | undefined {
  const p = g.players.find((p) => p.id === source);
  return p ? { x: p.x, y: p.y + eyeHeightOf(p), z: p.z } : undefined;
}

export function damage(g: Game, victim: Soldier, amount: number, source: number, team: Team | null, details?: DamageDetails) {
  if (victim.hp <= 0 || !Number.isFinite(amount) || amount <= 0 || sceneHolds(g)) return;
  // The battle is over: only a fall from the airship still kills.
  if (g.phase === "ending" && details?.kind !== "fall") return;
  // Up at the aeroplane's gun nothing reaches him (src/gunner-turn.ts).
  if (victim.aloft && !g.mission) return;
  if (g.mission) amount *= missionHurt(g, victim, source, amount);
  if (amount <= 0) return;
  // Down, any further wound is the last.
  if (victim.downed) amount = victim.hp;
  // Steel plate takes what it can first (src/iron-rules.ts).
  const clad = armoured(victim),
    at = { x: victim.x, y: victim.y, z: victim.z };
  if (clad) {
    const left = strikePlate(victim, amount, details),
      phase = armoured(victim) ? (left < amount ? "hit" : undefined) : "broken";
    if (phase) g.emit({ type: "iron", phase, actor: victim.id, team: victim.team, source, at });
    if (left < 0.5) return;
    amount = left;
  }
  const actual = Math.min(victim.hp, amount),
    shooter = g.players.find((p) => p.id === source);
  const wound: Wound = {
    ...(details ?? {
      kind: "bullet",
      weapon: shooter?.weaponId ?? (shooter ? weaponProfiles[shooter.weapon].label : "Unknown attack"),
      from: g.attackOrigin(source),
    }),
    source,
    tick: g.tick,
    damage: actual,
  };
  coatStruck(g, victim, shooter, wound.kind, wound.weapon);
  const downs = amount >= victim.hp && !clad && woundsInstead(g, victim, amount, wound.kind, wound.zone);
  victim.hp = Math.max(0, victim.hp - actual);
  rememberWound(victim, wound);
  if (downs) {
    g.emit({
      type: "damage",
      actor: victim.id,
      source,
      amount: actual,
      at: { x: victim.x, y: victim.y, z: victim.z },
      kind: wound.kind,
      weapon: wound.weapon,
      from: wound.from,
      ...(wound.zone ? { zone: wound.zone } : {}),
    });
    dismount(g, victim);
    dropFlame(g, victim);
    cancelMelee(g, victim);
    victim.meleeThreat = null;
    putDown(g, victim, wound, team);
    return;
  }
  g.emit({
    type: "damage",
    actor: victim.id,
    source,
    amount: actual,
    at: { x: victim.x, y: victim.y, z: victim.z },
    kind: wound.kind,
    weapon: wound.weapon,
    from: wound.from,
    ...(wound.zone ? { zone: wound.zone } : {}),
  });
  if (!victim.hp) {
    if (clad) g.emit({ type: "iron", phase: "down", actor: victim.id, team: victim.team, source, at });
    const fate = victim.downed ? (g.dyingFate ?? "finished") : undefined;
    victim.downed = null;
    victim.tending = null;
    dismount(g, victim);
    // Before the flame kit drops and gives back the rifle it replaced.
    if (wound.kind !== "redeploy") dropOnDeath(g, victim, { from: wound.from, kind: wound.kind });
    else victim.weaponDropped = false;
    leaveTank(g, victim);
    dropFlame(g, victim);
    cancelMelee(g, victim);
    victim.meleeThreat = null;
    victim.deaths++;
    const report = reportDeath(g, victim, wound, team);
    victim.lastDeath = report;
    let killer: number | undefined;
    if (team !== null && victim.team !== team) {
      if (shooter) {
        shooter.kills++;
        killer = shooter.id;
      }
      if (g.scoring === "eliminations") {
        g.scores[team]++;
        g.emit({ type: "score" });
      }
    }
    for (const credit of report.assists) {
      g.players.find((p) => p.id === credit.actor)!.assists++;
      g.emit({ type: "assist", actor: credit.actor, target: victim.id, damage: credit.damage });
    }
    victim.respawnAt = g.tick + redeployTicks;
    victim.mode = "Respawn";
    victim.reloadAt = 0;
    victim.throwUntil = 0;
    victim.throwAction = null;
    victim.mantle = null;
    victim.crouched = false;
    victim.prone = false;
    victim.combatReaction = victim.combatCover = null;
    victim.hop = null;
    victim.fall = null;
    victim.dash = undefined;
    g.emit({ type: "death", actor: victim.id, report, ...(killer === undefined ? {} : { killer }), ...(fate ? { fate } : {}) });
  }
}

export function projectileDamage(g: Game, shot: Projectile, at: V3, victim: Soldier) {
  const stats = shot.weapon ? equippedStats({ weapon: shot.weapon, weaponId: shot.weaponId }) : undefined;
  // Classify the impact on the stance-aware soldier collision volume by how
  // high it struck, and by how far to his left or right the round would pass.
  const height = (at.y - victim.y) * (victim.crouched ? crouchRules.standingTop / crouchRules.crouchingTop : 1);
  const side = strikesBeside(shot, at, victim);
  let zone: HitZone = "legs";
  if (victim.prone) zone = proneZone(victim, at, side);
  else if (height >= 1.55) zone = "head";
  else if (height >= 0.91) {
    if (side > (victim.crouched ? 0.22 : 0.26)) zone = "arms";
    else zone = height >= 1.16 ? "chest" : "stomach";
  }
  const distance = shot.origin ? Math.hypot(at.x - shot.origin.x, at.y - shot.origin.y, at.z - shot.origin.z) : 0;
  shot.zone = zone;
  if (!stats) return shot.damage ?? 25;
  const shooter = g.players[shot.actor];
  if (zone === "stomach" && shooter?.mastery === "lightScope" && scoped(shooter))
    return lightScopeRules.stomachDamage * (shot.penetrated ? timberPassDamage : 1);
  return damageAt(stats, zone, distance, !g.humanPlayerIds.includes(shot.actor)) * (shot.penetrated ? timberPassDamage : 1);
}

export function impact(g: Game, shot: Projectile, at: V3, victim?: Soldier, from = at) {
  const hit = !!victim && victim.team !== shot.team && g.tick >= victim.protectedUntil;
  if (hit && victim) {
    g.damage(victim, g.projectileDamage(shot, at, victim), shot.actor, shot.team, {
      kind: "bullet",
      weapon: shot.weaponId ?? weaponProfiles[shot.weapon ?? g.players[shot.actor]?.weapon ?? "rifle"].label,
      from: shot.origin ?? g.attackOrigin(shot.actor) ?? from,
      ...(shot.zone ? { zone: shot.zone } : {}),
    });
    reactToThreat(g, victim, from, "hit", 0.95);
    if (victim.hp > 0) recordHit(victim, g.tick, shot.zone ?? "chest", shot.origin ?? from, at);
  }
  if (!victim) {
    const change = damageVegetation(g.map, at);
    if (change) g.applyDestruction(shot.actor, change);
  }
  g.emit({
    type: "impact",
    actor: shot.actor,
    projectile: shot.id,
    at,
    target: victim?.id ?? null,
    hit,
  });
}
