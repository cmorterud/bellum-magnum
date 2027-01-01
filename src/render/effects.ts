// Battle effects drawn each frame: grenades, smoke, artillery, projectiles and
// tracers, impacts, muzzle flash and weapon heat, camp smoke.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { basicComputer } from "../basic-computer";
import { phoneVisit } from "../phone-visit";
import { PuffSheet } from "../engine/render/puff-sheet";
import { nightField } from "../night";
import type { RenderScene } from "./scene";
import { profileOf } from "../graphics-quality";
import { burstRadius } from "../night";
import { deathStyle, deathStyleRules, onFoot } from "../death-style";
import { shadowless } from "./shadow-schedule";
import { ContactBlobs, contactBlobRules } from "../engine/render/contact-blobs";
import { debrisRules } from "../debris-field";
import { earthRainStrength } from "../earth-rain";
import {
  blastFaces,
  boxMaterial,
  groundMaterial,
  impactDebris,
  impactStyles,
  impactSurface,
  nearestFace,
  struckBox,
} from "../impact-surface";
import { campSmokePuff, campSmokeRules } from "../camp-life";
import { weaponAim } from "../recoil";
import { scoped } from "../loadouts";
import { aimBlend } from "../weapon-handling";
import { eyeHeightOf } from "../crouch";
import { WeaponFx } from "../weapon-fx";
import { blastKind, blastMarkRules, type BlastKind } from "../battle-fx";
import { shellStreak } from "../shell-streak";
import { roundRules, wakeId } from "../round-wakes";
import { fieldGunMuzzle, tankGunMuzzle, tracerEvery, tracerRound } from "../muzzle-blast";
import { heatRules } from "../weapon-heat";
import { firstPersonView, barrelEnd, viewDirection } from "../player-view";
import { dustShare } from "../shell-dust";
import { keepsCase } from "../spent-case";
import { hangingClouds, smokeOpaque, smokeShape } from "../smoke";
import { smokeVeilOf } from "../engine/render/smoke-veil";
import { artilleryRules } from "../artillery";
import * as pc from "playcanvas";
import { grenadeExplosionProfile } from "../destruction";
import { windStrength } from "../wind";
import { groundHeight } from "../map";
import { projectileRange } from "../combat-rules";
import type { Event } from "../sim-types";
import type { Vec, V3 } from "../engine/vec";
import type { Renderer } from "../rendering";
import { killcamOn } from "./killcam";
import { impactRules, color, showRifle } from "./shared";

export function drawCampSmoke(self: Renderer, g: RenderScene, alpha: number) {
  const c = self.campSmoke;
  if (!c) return;
  const smoke = self.beginBillboards(c),
    seconds = (self.drawTick(g, alpha) + 1) / 30;
  for (const chimney of c.chimneys)
    for (let i = 0; i < campSmokeRules.puffs; i++) {
      const p = campSmokePuff(chimney, i, seconds, self.wind);
      smoke.add(p.x, p.y, p.z, p.size, p.size * 1.1, i * 41 + chimney.x, p.alpha);
    }
  self.endBillboards(c);
}

// Soft ground shadows under soldiers past the stand-in switch and tanks past
// the shadow distance (src/engine/render/contact-blobs.ts).
export function drawContactBlobs(self: Renderer, g: RenderScene) {
  const casters = self.blobCasters,
    rules = contactBlobRules;
  casters.length = 0;
  // Full soldiers cast real shadows in the near cascades up to the stand-in
  // switch; the blob grows in over the few metres before it.
  const shadows = shadowless(self) ? 0 : profileOf(self.quality, self.eased, basicComputer.on, phoneVisit.on).shadowDistance,
    to = Math.min(self.standInDistance, shadows),
    from = to - 5;
  for (const p of g.players) {
    if (p.hp <= 0 || p.tank !== undefined || p.mountedGun !== undefined) continue;
    const ground = groundHeight(p.x, p.z, self.map);
    if (p.y - ground > 0.6) continue;
    casters.push(
      p.prone
        ? { x: p.x, z: p.z, y: ground, yaw: p.yaw, radius: rules.prone[0], length: rules.prone[1], fadeFrom: from, fadeTo: to }
        : {
            x: p.x,
            z: p.z,
            y: ground,
            yaw: p.yaw,
            radius: rules.soldier,
            fadeFrom: from,
            fadeTo: to,
            height: p.crouched ? rules.standingHeight * 0.7 : rules.standingHeight,
          },
    );
  }
  for (const t of g.tanks?.list ?? [])
    casters.push({ x: t.x, z: t.z, y: groundHeight(t.x, t.z, self.map), yaw: t.yaw, radius: rules.tank * 0.6, length: rules.tank });
  self.contactBlobs ??= new ContactBlobs(self.app, self.app.root);
  const up = self.sun.up;
  self.blobSun.x = -up.x;
  self.blobSun.y = -up.y;
  self.blobSun.z = -up.z;
  self.contactBlobs.draw(casters, self.camera.getPosition(), shadows, self.blobSun);
}

// Hot light machine guns in other soldiers' hands shimmer and smoke too.
export function drawWeaponHeat(self: Renderer, g: RenderScene, dt: number) {
  if (!self.weaponFx) return;
  const eye = self.camera.getPosition();
  for (const q of g.players) {
    if (
      q.hp <= 0 ||
      q.mountedGun !== undefined ||
      q.weapon === "pistol" ||
      q.barrel.heat < 0.3 ||
      (q.id === self.localPlayerId && firstPersonView(q, true))
    )
      continue;
    const rig = self.soldiers[q.id];
    if (!rig || rig.standIn || Math.hypot(q.x - eye.x, q.z - eye.z) > 60) continue;
    const m = rig.rifle.getWorldTransform().transformPoint(new pc.Vec3(0, 0.025, barrelEnd(q.weapon, q.weaponId))),
      f = rig.rifle.forward;
    self.weaponFx.heat(
      {
        key: `soldier-${q.id}`,
        at: { x: m.x, y: m.y, z: m.z },
        dir: { x: f.x, y: f.y, z: f.z },
        length: 0.45,
        heat: q.barrel.heat,
        overheated: q.barrel.overheated,
        water: self.waterCooled(q.weaponId, false),
        near: false,
      },
      dt,
    );
  }
}

export function drawSmoke(self: Renderer, g: RenderScene, alpha: number) {
  const now = self.drawTick(g, alpha) + 1;
  if (self.app.graphicsDevice)
    smokeVeilOf(self.app.graphicsDevice as pc.GraphicsDevice).set(hangingClouds(g, self.map, now), self.camera, smokeOpaque);
  const wind = self.wind;
  const active = new Set(g.smokeClouds.map((s) => s.id));
  for (const [id, volume] of self.smokeVolumes)
    if (!active.has(id)) {
      volume.sheet.destroy();
      volume.material.destroy();
      self.smokeVolumes.delete(id);
    }
  for (const cloud of g.smokeClouds) {
    let volume = self.smokeVolumes.get(cloud.id);
    if (!volume) {
      const material = self.dustMaterial("#c4c8c6");
      volume = {
        sheet: new PuffSheet(self.app.graphicsDevice, self.app.root as pc.Entity, "concealing smoke cloud", material, 15),
        material,
      };
      self.smokeVolumes.set(cloud.id, volume);
    }
    const age = (g.tick - cloud.bornAt + alpha) / 30,
      { density, radius, height } = smokeShape(cloud, now);
    volume.sheet.entity.setPosition(cloud.x, cloud.y, cloud.z);
    volume.material.opacity = density * 2.2;
    volume.material.update();
    for (const [i, puff] of volume.sheet.puffs.entries()) {
      const angle = i * 2.4 + Math.sin(age * 0.25 + i) * 0.06;
      const ring = i < 3 ? 0 : 0.49;
      // Higher puffs lean a little downwind, kept inside the cloud the
      // rules use for sight, so the drift never shows false cover.
      const rise = Math.sin(i * 1.7),
        lean = radius * 0.06 * Math.min(1, windStrength(wind, age, cloud.x, cloud.z)) * (rise + 1) * 0.5;
      puff.x = Math.cos(angle) * radius * ring * (1 - 0.12 * ring) + wind.dir.x * lean;
      puff.y = rise * height * 0.25;
      puff.z = Math.sin(angle) * radius * ring * (1 - 0.12 * ring) + wind.dir.z * lean;
      const swell = 1 + Math.sin(age * 0.8 + i) * 0.06;
      puff.roll = Math.sin(i * 2.4 + age * 0.15) * 9;
      // Keep the visible billows within the existing optical envelope.
      puff.wide = radius * 1.15 * swell;
      puff.high = height * 1.75 * swell;
    }
    volume.sheet.face(self.camera);
  }
}

export function drawArtillery(self: Renderer, g: RenderScene, alpha: number) {
  const markers: {
    id: number;
    target: Vec;
    radius: number;
    color: string;
  }[] = [];
  if (self.artilleryPreview)
    markers.push({
      id: -1,
      target: self.artilleryPreview.target,
      radius: artilleryRules.scatterRadius,
      color: self.artilleryPreview.valid ? "#8cdaa4" : "#db875d",
    });
  const active = new Set(markers.map((m) => m.id));
  for (const [id, entity] of self.artilleryMarkers)
    if (!active.has(id)) {
      entity.destroy();
      self.artilleryMarkers.delete(id);
    }
  for (const marker of markers) {
    let root = self.artilleryMarkers.get(marker.id);
    if (!root) {
      root = self.joint("artillery ground marker", self.app.root);
      for (let i = 0; i < 40; i++) self.cube("warning dash", 0, 0, 0, 0.2, 0.06, 1.2, marker.color, false, root);
      self.cube("target beacon", 0, 0, 0, 0.16, 4, 0.16, marker.color, false, root);
      self.artilleryMarkers.set(marker.id, root);
    }
    root.enabled = marker.id === -1 || Math.sin(g.tick * 0.12) > -0.5;
    for (let i = 0; i < 40; i++) {
      const angle = (i / 40) * Math.PI * 2,
        x = marker.target.x + Math.sin(angle) * marker.radius,
        z = marker.target.z + Math.cos(angle) * marker.radius;
      const dash = root.children[i] as pc.Entity;
      dash.setPosition(x, groundHeight(x, z, self.map) + 0.1, z);
      dash.setEulerAngles(0, (angle * 180) / Math.PI, 0);
      dash.render!.material = self.material(marker.color);
    }
    const beacon = root.children[40] as pc.Entity;
    beacon.setPosition(marker.target.x, groundHeight(marker.target.x, marker.target.z, self.map) + 2, marker.target.z);
    beacon.render!.material = self.material(marker.color);
  }
  const shells = new Set(g.artillery.shells.map((s) => s.id));
  for (const [id, entity] of self.shells)
    if (!shells.has(id)) {
      entity.destroy();
      self.shells.delete(id);
    }
  // Shells in flight, drawn as the battery draws them on the way up.
  const eye = self.camera?.getPosition();
  for (const shell of g.artillery.shells) {
    if (self.batteryView?.owns(g, shell)) continue;
    const previous = self.previousShells.get(shell.id) ?? shell;
    const x = previous.x + (shell.x - previous.x) * alpha,
      y = previous.y + (shell.y - previous.y) * alpha,
      z = previous.z + (shell.z - previous.z) * alpha;
    self.battle().core.streaks.push(shellStreak({ x, y, z }, { x: shell.vx, y: shell.vy, z: shell.vz }, eye, wakeId.shell(shell.id)));
  }
}

// Every burst, from a grenade to a heavy shell, is drawn from the pooled
// battle effects (src/battle-fx.ts): flash, fireball, earth column, ejecta,
// ground surge, clods and hanging smoke. Nothing is created per blast.
export function blastEffect(self: Renderer, at: V3, _radius: number, kind: BlastKind, seed: number) {
  self.blastSequence++;
  const eye = self.camera.getPosition();
  // Far bursts still show, but a little smaller than their full look.
  const d = Math.hypot(at.x - eye.x, at.z - eye.z);
  self.battle().core.blast(at, kind, seed + self.blastSequence * 0.137, d > 220 ? 0.8 : 1);
  // An artillery shell's dirt hangs low for a moment: what is drawn is what hides (src/shell-dust.ts).
  if (kind === "field" || kind === "heavy") self.battle().core.shellDust(at, dustShare(self.map), seed + self.blastSequence * 0.531);
  // A close one brings its earth down all round the man watching.
  const rain = earthRainStrength(at, eye, kind);
  if (rain > 0) self.battle().core.earthRain(at, eye, rain, seed + self.blastSequence * 0.413);
  if (d < blastMarkRules.view) self.blastMarks(at, kind, seed + self.blastSequence * 0.291);
}

// Polish E1 PR 2: earth splashed up the walls a blast faces, scorch on the
// nearest, and scorch on hard ground that takes no crater. They last the
// match in the battle effects' mark pool (256, 64 on Low).
export function blastMarks(self: Renderer, at: V3, kind: BlastKind, seed: number) {
  const core = self.battle().core,
    reach = blastMarkRules.reach[kind],
    size = blastMarkRules.size[kind];
  const earth = core.options.earth;
  for (const [i, face] of blastFaces(self.map, at, reach).entries()) {
    const near = 1 - face.distance / reach;
    core.mark(face.on, face.normal, "splash", size * (0.55 + 0.45 * near), seed + i * 1.7, earth);
    if (near > 0.45) core.mark(face.on, face.normal, "scorch", size * 0.6 * near, seed + i * 2.3);
  }
  const ground = groundHeight(at.x, at.z, self.map);
  if (blastMarkRules.hardGround.has(groundMaterial(self.map)) && Math.abs(at.y - ground) < 0.6)
    core.mark({ x: at.x, y: ground + 0.02, z: at.z }, { x: 0, y: 1, z: 0 }, "scorch", size * 1.2, seed + 9.1);
}
/** Metres of glowing streak behind the player's own rounds. */
const ownStreak = 14;
export function drawProjectiles(self: Renderer, g: RenderScene, alpha: number) {
  if (!g.projectiles.length) return;
  const core = self.battle().core,
    eye = self.camera.getPosition();
  for (const p of g.projectiles) {
    const previous = self.previousProjectiles.get(p.id) ?? p;
    const x = previous.x + (p.x - previous.x) * alpha;
    const y = previous.y + (p.y - previous.y) * alpha;
    const z = previous.z + (p.z - previous.z) * alpha;
    const speed = Math.hypot(p.vx, p.vy, p.vz) || 1,
      dx = p.vx / speed,
      dy = p.vy / speed,
      dz = p.vz / speed;
    const travelled = projectileRange - p.remaining - (speed / 30) * (1 - alpha);
    const lit = tracerRound(p);
    // Closest approach of the last tick's path to the eye.
    const ex = eye.x - x,
      ey = eye.y - y,
      ez = eye.z - z,
      along = ex * dx + ey * dy + ez * dz;
    const back = Math.max(-speed / 30, Math.min(0, along));
    const miss = Math.hypot(ex - dx * back, ey - dy * back, ez - dz * back);
    const own = p.actor === self.localPlayerId;
    const snap = !lit && !own && miss < 2.2 && along < 0;
    // A far ball round is drawn longer, up to one tick's flight, so its
    // motion reads at a distance as well as its streak.
    const far = Math.hypot(ex, ey, ez);
    // The player's own streak is long, for he sees it from behind; it and its
    // wake start clear of his sights.
    const flown = Math.max(0, travelled - (own ? 4 : 0));
    if (own && !flown) continue;
    const length = Math.max(
      0.12,
      own ? Math.min(ownStreak, flown) : Math.min(lit ? 9 : snap ? 5 : Math.min(speed / 30, 3 + far * 0.04), travelled),
    );
    core.streaks.push({
      x,
      y,
      z,
      dx,
      dy,
      dz,
      length,
      ...(lit && own ? { width: Math.max(roundRules.own.width, far * roundRules.own.minAngle) } : {}),
      kind: lit ? "tracer" : own ? "own" : snap ? "snap" : "ball",
      id: wakeId.round(p.id),
      speed,
      flown,
    });
  }
}

// A marksman's scope seen from the other end: when a soldier with a scoped
// rifle has it at his eye and it points near this camera, its objective lens
// catches the light. The warning a careful player looks for before he
// crosses an open stretch. Dimmer at night (flares and the moon only).
export const glintRules = {
  /** The glint starts this far off the line to the camera (cosine) and peaks here. */
  start: Math.cos((14 * Math.PI) / 180),
  full: Math.cos((4 * Math.PI) / 180),
  /** Closer than this a man is seen, not a glint. */
  nearest: 12,
  /** Size in radians of view, so it reads at any range, and its floor in metres. */
  angle: 0.016,
  floor: 0.08,
  night: 0.35,
};
export function scopeGlint(eye: V3, lens: V3, look: V3, night: boolean, phase: number) {
  const dx = eye.x - lens.x,
    dy = eye.y - lens.y,
    dz = eye.z - lens.z,
    d = Math.hypot(dx, dy, dz);
  if (d < glintRules.nearest) return null;
  const facing = (look.x * dx + look.y * dy + look.z * dz) / d;
  if (facing <= glintRules.start) return null;
  const t = Math.min(1, (facing - glintRules.start) / (glintRules.full - glintRules.start)),
    k = t * t * (3 - 2 * t) * (night ? glintRules.night : 1) * (0.8 + 0.2 * Math.sin(phase));
  return { size: Math.max(glintRules.floor, d * glintRules.angle) * (0.6 + 0.4 * k), k: 3 * k };
}
export function drawScopeGlints(self: Renderer, g: RenderScene, alpha: number) {
  const core = self.battle().core,
    eye = self.camera.getPosition(),
    time = performance.now() / 1000;
  for (const q of g.players) {
    // A scope laid on the shoulder, or an observer's field glasses at his eyes.
    const glasses = !!q.command.observing;
    if (q.id === self.localPlayerId || q.hp <= 0 || q.downed || q.tank !== undefined) continue;
    if (!glasses && (!scoped(q) || q.mastery === "lightScope" || aimBlend(q, g.tick) < 0.6)) continue;
    // From the simulation, not the body: a far soldier is drawn as a stand-in.
    const was = self.previous[q.id] ?? q,
      at = { x: was.x + (q.x - was.x) * alpha, y: was.y + (q.y - was.y) * alpha, z: was.z + (q.z - was.z) * alpha },
      { yaw, pitch } = glasses ? { yaw: q.yaw, pitch: q.pitch } : weaponAim(q),
      look = viewDirection(yaw, pitch),
      // The objective: a hand's width ahead of the eye, just over the barrel
      // (the glasses' a little nearer, at the eye itself).
      ahead = glasses ? 0.14 : 0.32,
      lens = { x: at.x + look.x * ahead, y: at.y + eyeHeightOf(q) + look.y * ahead + (glasses ? 0 : 0.02), z: at.z + look.z * ahead };
    const glint = scopeGlint({ x: eye.x, y: eye.y, z: eye.z }, lens, look, !!self.map.night, time * 6 + q.id);
    if (glint) core.glints.push({ ...lens, ...glint });
  }
}

/** Lights a burst's flash from the slot that has been dark longest; only a night map has any. */
function flash(self: Renderer, at: V3, radius: number, tick: number) {
  if (!self.burstLights?.length) return;
  const burst = self.burstLights.reduce((a, b) => (a.bornAt <= b.bornAt ? a : b));
  burst.bornAt = tick;
  burst.radius = radius;
  burst.light.setPosition(at.x, at.y + 2.5, at.z);
  burst.light.light!.range = radius * 1.25;
}

export function effect(self: Renderer, e: Event) {
  if (e.type === "mission") {
    if (e.phase === "burst") self.flightView?.burst(e, self.battle().core);
    // Round the aeroplanes on their way in to the airship.
    if (e.phase === "burst" && self.map.zeppelin) self.battle().core.flak(e.at, Math.round(e.at.x * 7 + e.at.z * 13));
    self.chargeView?.event(e, self.battle().core, self.camera.getPosition(), self.localPlayerId);
    // A shell on the ground a mission is fought over, seen from that ground (src/missions/lights-out.ts).
    if (e.phase === "burst" && !self.flightView && !self.chargeView) {
      self.blastEffect(e.at, 10, "field", e.at.x * 3.7 + e.at.z);
      flash(self, e.at, burstRadius(10), e.tick);
    }
    return;
  }
  if (e.type === "flame") {
    const shooter = self.activeGame?.players[e.actor];
    self.fx().flame(e, !!shooter && firstPersonView(shooter, e.actor === self.localPlayerId));
    // Burnt ground or a charred wall where the jet struck, once per
    // metre; it lasts the match (E1 PR 2) instead of fading in 12 s.
    const key = `${Math.round(e.to.x)},${Math.round(e.to.y)},${Math.round(e.to.z)}`;
    if (e.impact && !self.charred.has(key)) {
      self.charred.add(key);
      const ground = groundHeight(e.to.x, e.to.z, self.map),
        seed = e.to.x * 3.1 + e.to.z * 7.7;
      const box = Math.abs(e.to.y - ground) < 0.5 ? null : struckBox(self.map, e.to);
      if (box) {
        const face = nearestFace(box, e.to, 0.3);
        if (face.distance < 0.4) self.battle().core.mark(face.on, face.normal, "char", 0.75 + (((seed % 1) + 1) % 1) * 0.4, seed);
      } else if (Math.abs(e.to.y - ground) < 0.5)
        self
          .battle()
          .core.mark({ x: e.to.x, y: ground + 0.02, z: e.to.z }, { x: 0, y: 1, z: 0 }, "char", 0.9 + (((seed % 1) + 1) % 1) * 0.5, seed);
    }
  }
  if (e.type === "respawn") {
    self.deathHits.delete(e.actor);
    self.deathCauses?.delete(e.actor);
  }
  if (e.type === "damage" && self.activeGame) {
    const g = self.activeGame,
      victim = g.players[e.actor],
      shooter = g.players[e.source];
    const ticks = (self.deathCauses?.get(e.actor)?.ticks ?? []).filter((t) => g.tick - t <= deathStyleRules.burstTicks);
    if (e.kind === "bullet" || e.kind === undefined) ticks.push(g.tick);
    (self.deathCauses ??= new Map()).set(e.actor, {
      kind: e.kind,
      weapon: e.weapon,
      zone: e.zone,
      ticks,
      recentHits: ticks.length,
      automatic: e.kind === "bullet" && shooter?.weapon === "machineGun",
      amount: e.amount,
      hpBefore: (victim?.hp ?? 0) + (e.amount ?? 0),
    });
  }
  if (e.type === "damage" && self.activeGame) {
    const at = (id: number) =>
      self.soldiers[id]?.standIn
        ? new pc.Vec3(self.activeGame!.players[id].x, self.activeGame!.players[id].y, self.activeGame!.players[id].z)
        : self.people[id]?.getPosition();
    const target = at(e.actor),
      source = at(e.source);
    if (target && source) self.deathHits.set(e.actor, target.clone().sub(source).normalize().mulScalar(7));
  }
  if (e.type === "weaponDrop" && self.activeGame) {
    // Bake the weapon from its carrier's model now, while it is still held.
    const drop = [...self.activeGame.weaponDrops.list].reverse().find((d) => d.owner === e.actor);
    if (drop) self.weaponTemplate(drop);
  }
  if (e.type === "death" && self.activeGame) {
    const p = self.activeGame.players[e.actor],
      rig = self.soldiers[e.actor],
      actor = self.people[e.actor];
    // Shown as he was a while ago (src/killcam.ts), he falls once that is over.
    if (p && rig && actor && !rig.remnantCreated && !killcamOn(self)?.men.has(e.actor)) {
      showRifle(rig, !p.weaponDropped);
      rig.deathStyle = deathStyle(self.deathCauses?.get(e.actor), onFoot(p));
      if (rig.standIn) {
        rig.standIn = false;
        rig.gait = undefined;
        rig.placed = undefined;
        actor.setPosition(p.x, p.y, p.z);
      }
      actor.setLocalScale(pc.Vec3.ONE);
      self.queueCasualty(p);
      rig.deathAt = e.tick;
      rig.alive = false;
      self.soldierStats.collapses++;
    }
  }
  if (e.type === "grenadeExplosion" || e.type === "artilleryImpact") self.blastCasualties(e);
  // Burst lights are built only on night maps.
  if (self.burstLights?.length && (e.type === "grenadeExplosion" || e.type === "artilleryImpact")) {
    flash(self, e.at, burstRadius(e.type === "artilleryImpact" ? e.radius : grenadeExplosionProfile.radius), e.tick);
  }
  if (e.type === "moment" && e.phase === (self.map.moment?.danger.when === "landing" ? "landed" : "bang")) {
    const { at, id, tick } = e;
    self.blastCasualties({ type: "artilleryImpact", id, tick, at, radius: 9, hits: [], actor: -1, mission: -1, shell: 0 });
    return;
  }
  if (e.type === "mine" && e.phase === "blow") {
    const eye = self.camera.getPosition();
    self.battle().core.mine(e.at, e.radius, 7.31);
    self.blastCasualties({ ...e, type: "artilleryImpact", actor: -1, mission: -1, shell: 0 });
    // Its earth comes down on everyone within a long way of it.
    const rain = 1 - Math.hypot(e.at.x - eye.x, e.at.z - eye.z) / 75;
    if (rain > 0) self.battle().core.earthRain(e.at, eye, Math.min(1, rain * 1.6), 19.7);
    const light = self.burstLights?.[0];
    if (light) {
      light.bornAt = e.tick;
      light.radius = burstRadius(60);
      light.light.setPosition(e.at.x, e.at.y + 12, e.at.z);
      light.light.light!.range = light.radius * 1.5;
    }
    return;
  }
  if (e.type === "destruction") {
    // Holes go with the walls that held them.
    if (self.battleFxView && e.change.kind !== "settle" && e.change.kind !== "cut") {
      self.battleFxView.core.clearHoles(e.change.at, e.change.kind === "rifle" ? 0.6 : e.change.kind === "mine" ? 16 : 4);
      for (const id of e.change.collapses ?? []) {
        const b = self.map.destruction?.objects[id]?.original;
        if (b) self.battleFxView.core.clearHoles({ x: b.x, y: 0, z: b.z }, Math.max(b.w, b.d) / 2 + 0.5);
      }
    }
    for (const [i, id] of (e.change.collapses ?? []).slice(0, 4).entries()) {
      const b = self.map.destruction!.objects[id].original;
      self.spawnDebris(
        { x: b.x, y: (b.baseY ?? 0) + b.h * 0.55, z: b.z },
        impactDebris(boxMaterial(b, self.map)) ?? "stone",
        8,
        e.id + i * 41,
      );
    }
    // Dust and grit warn that unsupported kit pieces are about to give way.
    for (const [i, id] of (e.change.failing ?? []).slice(0, 4).entries()) {
      const b = self.map.destruction!.objects[id]?.original;
      if (b)
        self.spawnDebris(
          { x: b.x, y: (b.baseY ?? 0) + b.h * 0.2, z: b.z },
          impactDebris(boxMaterial(b, self.map)) ?? "stone",
          3,
          e.id + i * 53,
          true,
        );
    }
    if (e.change.kind === "rifle") {
      self.spawnDebris(e.change.at, "wood", 2, e.id, true);
    } else if (e.change.kind === "settle" || e.change.kind === "cut" || e.change.kind === "mine") {
      // A crater's slopes settling a tick after the blast, or wire cut by
      // hand (src/sapper.ts), or a mine's crater opening: no new burst.
    } else if (e.change.kind === "collapse") {
      self.spawnDebris(
        e.change.at,
        impactDebris(boxMaterial({ kind: "masonry", x: 0, z: 0, w: 0, d: 0, h: 0 }, self.map)) ?? "stone",
        10,
        e.id,
      );
    } else {
      self.spawnDebris(e.change.at, self.groundDebris(), e.change.crater ? 18 : 6, e.id);
      const changed = e.change.objects.map((o) => self.map.destruction!.objects[o.id]);
      for (const [i, object] of changed
        .filter((o) => ["wood", "tree", "log", "stump"].includes(o.original.kind))
        .slice(0, 4)
        .entries()) {
        const b = object.original;
        self.spawnDebris(
          {
            x: b.x,
            y: Math.max(b.baseY ?? 0, Math.min((b.baseY ?? 0) + b.h, e.change.at.y)) + 0.1,
            z: b.z,
          },
          "wood",
          3,
          e.id + i,
        );
      }
      for (const [i, object] of changed
        .filter((o) => o.original.kind === "brush")
        .slice(0, 4)
        .entries()) {
        const b = object.original;
        self.spawnDebris({ x: b.x, y: (b.baseY ?? 0) + 0.4, z: b.z }, "leaf", 3, e.id + i);
      }
    }
    return;
  }
  if (e.type === "smokeShellImpact") {
    self.battle().core.groundBlast(e.at, { x: 0, y: 1, z: 0 }, 0.35, e.shell * 3.7 + e.at.z);
    return;
  }
  if (e.type === "artilleryImpact") {
    // A fresh crater smoulders for a while; the oldest wisp is reused.
    const smoulder = self.atmosphere?.smoulders.reduce((a, b) => (a.bornAt <= b.bornAt ? a : b));
    if (smoulder) Object.assign(smoulder, { at: { ...e.at }, bornAt: e.tick });
    self.blastEffect(e.at, e.radius, blastKind(e), e.shell * 7.31 + e.at.x);
    return;
  }
  if (e.type === "grenadeExplosion") {
    self.blastEffect(e.at, e.radius, blastKind(e), e.grenade * 3.17 + e.at.z);
    return;
  }
  if (e.type === "fire") {
    // His gun is in the hands he had then, and shows the shots of that time (src/killcam.ts).
    if (!killcamOn(self)?.men.has(e.actor)) self.muzzleEffect(e);
    return;
  }
  // A field gun's round: a big flash, the blast lifting dust round the gun.
  if (e.type === "fieldGun" && e.phase === "fire" && e.to) {
    const d = { x: e.to.x - e.at.x, y: e.to.y - e.at.y, z: e.to.z - e.at.z },
      n = Math.hypot(d.x, d.y, d.z) || 1;
    const dir = { x: d.x / n, y: d.y / n, z: d.z / n },
      flat = Math.hypot(dir.x, dir.z) || 1;
    self.fx().shot({
      at: e.at,
      dir,
      right: { x: -dir.z / flat, y: 0, z: dir.x / flat },
      weaponId: fieldGunMuzzle,
      mounted: true,
      heat: 0,
      seed: e.gun * 17.3 + e.at.x,
      near: false,
    });
    self.battle().core.groundBlast(e.at, dir, 1, e.gun * 17.3 + e.at.x);
    return;
  }
  if (e.type === "fieldGun" && e.phase === "knockedOut") {
    self.battle().core.smoulder(e.at, e.gun * 29.1 + e.at.z);
    return;
  }
  // A tank's main gun: flash and barrel smoke from the shared pools.
  if (e.type === "tank" && e.phase === "cannon" && e.to) {
    const d = { x: e.to.x - e.at.x, y: e.to.y - e.at.y, z: e.to.z - e.at.z },
      n = Math.hypot(d.x, d.y, d.z) || 1;
    const dir = { x: d.x / n, y: d.y / n, z: d.z / n },
      flat = Math.hypot(dir.x, dir.z) || 1;
    self.fx().shot({
      at: e.at,
      dir,
      right: { x: -dir.z / flat, y: 0, z: dir.x / flat },
      weaponId: tankGunMuzzle,
      mounted: true,
      heat: 0,
      seed: e.tank * 13.7 + e.at.x,
      near: false,
    });
    self.battle().core.groundBlast(e.at, dir, 1, e.tank * 13.7 + e.at.x);
    return;
  }
  // Plate pierced: a flash inside; knocked out: it blows and burns; crippled: it smokes.
  if (e.type === "tank" && (e.phase === "pierced" || e.phase === "knockedOut" || e.phase === "immobilized")) {
    const t = self.activeGame?.tanks.list.find((o) => o.id === e.tank),
      hull = t ? { x: t.x, y: t.y, z: t.z } : e.at;
    const seed = e.tank * 31.7 + (self.activeGame?.tick ?? 0);
    if (e.phase === "pierced") self.battle().core.pierce(e.at, hull, seed);
    else if (e.phase === "knockedOut") self.battle().core.wreck(hull, seed);
    else self.battle().core.smoulder(hull, seed);
    return;
  }
  // A gun blown up in Changing Orders, for a flag or by a co-op squad: it goes up and burns.
  if (e.type === "orders" || e.type === "job" || e.type === "flagJob") {
    if (e.phase === "blown" && e.at) {
      self.battle().core.wreck(e.at, e.at.x * 3.1 + e.at.z);
      flash(self, e.at, burstRadius(10), self.activeGame?.tick ?? 0);
    }
    return;
  }
  if (e.type === "overheat") {
    const g = self.activeGame,
      gun = e.emplacement === undefined ? undefined : g?.emplacements.get(e.emplacement);
    const shooter = g?.players[e.actor];
    const dir = gun
      ? viewDirection(gun.yaw, gun.pitch)
      : shooter
        ? viewDirection(weaponAim(shooter).yaw, weaponAim(shooter).pitch)
        : { x: 0, y: 0, z: -1 };
    self.fx().overheat({
      at: e.at,
      dir,
      length: gun ? 0.75 : 0.5,
      water: self.waterCooled(gun?.weaponId ?? shooter?.weaponId, !!gun),
      near: e.actor === self.localPlayerId,
    });
    return;
  }
  if (e.type !== "impact") return;
  self.impactEffect(e);
}

// A round striking something: dust in that surface's colour thrown back
// toward the shooter, a spark off metal, and a chip or two that stays.
// Pooled throughout (WeaponFx particles, the debris field); nothing is
// created per round. Strikes too far off to see are skipped.
export function impactEffect(self: Renderer, e: Extract<Event, { type: "impact" }>) {
  const at = e.at,
    eye = self.camera.getPosition();
  const distance = Math.hypot(at.x - eye.x, at.y - eye.y, at.z - eye.z);
  if (distance > impactRules.puffs) return;
  self.battle().core.wakes.end(wakeId.round(e.projectile), at);
  const material = impactSurface(self.map, at, { soldier: e.target !== null, tank: e.tank !== undefined });
  const shooter = self.activeGame?.players[e.actor];
  const toward = shooter
    ? { x: shooter.x - at.x, y: shooter.y + 1.4 - at.y, z: shooter.z - at.z }
    : { x: eye.x - at.x, y: eye.y - at.y, z: eye.z - at.z };
  const tracer = shooter?.weapon === "machineGun" && e.projectile % tracerEvery === 0;
  self.battle().core.strike(at, material, toward, e.projectile * 3.7 + e.actor, distance, { tracer, tank: e.tank !== undefined });
  // Walls, sandbags and timber keep a chipped hole.
  if (e.target === null && e.tank === undefined && distance < impactRules.chips) {
    const box = struckBox(self.map, at);
    if (box && box.kind !== "wire" && box.kind !== "brush") {
      const base = box.baseY ?? 0,
        faces = [
          { d: Math.abs(at.x - (box.x + box.w / 2)), n: { x: 1, y: 0, z: 0 } },
          { d: Math.abs(at.x - (box.x - box.w / 2)), n: { x: -1, y: 0, z: 0 } },
          { d: Math.abs(at.z - (box.z + box.d / 2)), n: { x: 0, y: 0, z: 1 } },
          { d: Math.abs(at.z - (box.z - box.d / 2)), n: { x: 0, y: 0, z: -1 } },
          { d: Math.abs(at.y - (base + box.h)), n: { x: 0, y: 1, z: 0 } },
        ];
      const face = faces.reduce((a, b) => (b.d < a.d ? b : a));
      // On the face itself, so the decal neither floats nor sinks.
      const inside = (v: number, mid: number, half: number) => Math.min(mid + half - 0.04, Math.max(mid - half + 0.04, v));
      const on = {
        x: face.n.x ? box.x + (face.n.x * box.w) / 2 : inside(at.x, box.x, box.w / 2),
        y: face.n.y ? base + box.h : inside(at.y, base + box.h / 2, box.h / 2),
        z: face.n.z ? box.z + (face.n.z * box.d) / 2 : inside(at.z, box.z, box.d / 2),
      };
      if (face.d < 0.2) self.battle().core.hole(on, face.n, material, e.projectile * 5.3 + e.actor);
    }
  }
  const chips = impactStyles[material].chips,
    kind = impactDebris(material);
  if (kind && chips && distance < impactRules.chips) {
    const n = Math.hypot(toward.x, toward.y, toward.z) || 1;
    self.debris.spawn(
      { x: at.x + (toward.x / n) * 0.05, y: at.y + (toward.y / n) * 0.05, z: at.z + (toward.z / n) * 0.05 },
      kind,
      chips,
      e.projectile * 13 + e.actor,
      { scale: kind === "wood" ? 0.35 : 0.25, speed: 0.55, toward, litter: debrisRules.chipLitter },
    );
  }
}

export function fx(self: Renderer) {
  const key = `${self.map.id}|${nightField(self.map)}|${self.quality}`;
  if (!self.weaponFx || key !== self.weaponFxKey) {
    self.weaponFx?.destroy();
    self.weaponFx = new WeaponFx(self.app, (x, z) => groundHeight(x, z, self.map), { night: nightField(self.map), quality: self.quality });
    self.weaponFxKey = key;
  }
  return self.weaponFx;
}

/** `outside`: seen by somebody else, the player's own too. */
export function muzzleEffect(self: Renderer, e: Extract<Event, { type: "fire" }>, outside = false) {
  const g = self.activeGame,
    shooter = g?.players[e.actor];
  // A tank's machine guns fire from their mounts, seen from outside.
  const crewed = shooter?.tank !== undefined;
  // An aeroplane's gun goes on with her: its flash is on the gun, not left behind in the air (src/flight/view.ts).
  if (shooter?.aloft && self.eyePlane?.built && (g?.mission || e.actor === self.localPlayerId)) return self.eyePlane.shot();
  if (self.flightView && shooter?.aloft) return self.flightView.shot(e.actor);
  const mounted = e.emplacement !== undefined || crewed;
  let at = e.from,
    dir = { x: e.to.x - e.from.x, y: e.to.y - e.from.y, z: e.to.z - e.from.z };
  const near = !outside && e.actor === self.localPlayerId && !!shooter && !crewed && (mounted || firstPersonView(shooter, true));
  // In first person the flash belongs on the weapon the player can see.
  if (near && !mounted && self.fpMuzzle) ({ at, dir } = self.fpMuzzle);
  const n = Math.hypot(dir.x, dir.y, dir.z) || 1;
  dir = { x: dir.x / n, y: dir.y / n, z: dir.z / n };
  const flat = Math.hypot(dir.x, dir.z) || 1;
  self.fx().shot({
    at,
    dir,
    right: { x: -dir.z / flat, y: 0, z: dir.x / flat },
    weapon: e.weapon,
    weaponId: e.weaponId,
    mounted,
    heat: e.heat ?? 0,
    seed: e.projectile * 7.13 + e.actor * 0.37,
    near,
  });
  if (keepsCase(e.weapon, mounted)) self.fx().chambered.set(e.actor, { weapon: e.weapon, weaponId: e.weaponId });
  // Low muzzles scour the ground; every shot adds a little to the haze.
  if (!crewed) self.battle().core.muzzleDust(e.from, dir, e.projectile * 3.1 + e.actor, mounted || e.weapon === "machineGun" ? 1 : 0.5);
}

export function heatGlow(self: Renderer, parent: pc.Entity, z: number, diameter: number, length: number) {
  if (!self.heatGlowMaterial) {
    const m = (self.heatGlowMaterial = new pc.StandardMaterial());
    m.diffuse = color("#000000");
    m.emissive = color("#d23a10");
    m.emissiveIntensity = 1.3;
    m.useLighting = false;
    m.blendType = pc.BLEND_ADDITIVEALPHA;
    m.depthWrite = false;
    m.opacity = 0;
    m.update();
  }
  const glow = self.joint("barrel heat glow", parent, 0, 0, z);
  glow.addComponent("render", { type: "cylinder", material: self.heatGlowMaterial, castShadows: false, receiveShadows: false });
  glow.setLocalEulerAngles(90, 0, 0);
  glow.setLocalScale(diameter, length, diameter);
  glow.enabled = false;
  return glow;
}

export function showHeat(self: Renderer, glow: pc.Entity | undefined, heat: number, tick: number) {
  if (!glow) return;
  const level = Math.max(0, (heat - heatRules.glowFrom) / (1 - heatRules.glowFrom));
  glow.enabled = level > 0.01;
  if (glow.enabled)
    // Dull red first, so the metal still shows through; bright only when seized.
    glow.render!.meshInstances[0].setParameter("material_opacity", Math.min(0.7, level ** 1.6 * 0.7 * (0.9 + 0.1 * Math.sin(tick * 0.9))));
}
