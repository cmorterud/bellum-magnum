// Sky, light and air: the match light and look, clouds, fog, night flares,
// atmosphere and backdrop drawing, sky life, render quality and resolution.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { basicComputer } from "../basic-computer";
import { installPlainLight } from "../engine/render/plain-light";
import { screenDevice, setScreenSamples } from "../engine/render/screen-samples";
import { gunnerAircraft, missionAircraft } from "../battle-planes";
import type { RenderScene } from "./scene";
import { everywhereMask } from "../zeppelin-light";
import { setNearShadowFilter } from "../engine/render/shadow-filter";
import { profileOf, type Quality } from "../graphics-quality";
import { lookFor, hexColor } from "../map-look";
import { fogLiftProgress, matchLight, skyRebakeDegrees } from "../match-light";
import { heldFor } from "../morning-fog";
import { skyCubemapFacesWork } from "../sky";
import type { SurfaceBaker } from "../surface-bake";
import { duskAt } from "../hold-waves";
import { brazierSites, clothGeometry, clothScraps, mistBanks } from "../atmosphere";
import { nightField, nightLamps, nightRules, tapeBoxes } from "../night";
import { flareBrightness, flarePosition as starShellPosition, flareRules } from "../flares";
import { BillboardBuffer } from "../engine/render/billboards";
import { backdropBoxMesh, backdropHeight, backdropLife, distantFlares, distantFlashes, flarePosition, flareTicks } from "../backdrop";
import { ResolvedDepthCameraFrame } from "../camera-frame-depth";
import { applyPostFinish, postFinishEnabled, postFinishFor } from "../engine/render/post-finish";
import { frameCost } from "../engine/render/frame-cost";
import { phoneVisit } from "../phone-visit";
import { DynamicResolution, dynamicResolutionEnabled, dynamicResolutionRules, pixelRatioFor } from "../engine/render/dynamic-resolution";
import { temporalAa, temporalAaEnabled } from "../engine/render/temporal-aa";
import { lightShaftsEnabled, lightShaftsFor, shaftAir } from "../light-shafts";
import { battlePerformance } from "../engine/battle-performance";
import { applyPrint } from "../engine/render/print-look";
import { askForBakeShaders, bakeSkyLightSteps } from "../engine/render/light-bake";
import { applyToneState, installContrast } from "../engine/render/tone-curve";
import { printInksFor, printSettings } from "../print-inks";
import { CloudLayer, cloudCoverFor, cloudsEnabled, cloudTexture as bakeCloudTexture, paintClouds } from "../cloud-layer";
import { applyHeightFog, heightFogFor } from "../height-fog";
import { hasSwitch, numberSwitch, onUnlessOff, ssaoScaleFor } from "../visual-switches";
import { groundLayerUniforms } from "../ground-layers";
import { earthDetailRange } from "../environment-surface";
import { finish, type Work } from "../engine/sliced-work";
import { rainIntensity } from "../weather";
import * as pc from "playcanvas";
import { driftSpeed } from "../wind";
import { hillHeight, playArea, groundHeight } from "../map";
import { mapTraits } from "../map-traits";
import type { Renderer } from "../rendering";
import { lampHazeMaterial } from "./night-look";
import { flareLightIntensity, burstLightIntensity, color, smokeLean } from "./shared";

const duskVision = { color: "#a9bfe6", intensity: 1.2, range: 19 };
export function buildNight(self: Renderer) {
  const root = self.joint("night lamps", self.mapRoot);
  self.lampHaze = undefined;
  const vision = self.look.nightVision ?? (self.map.hold && duskVision);
  if (vision) {
    self.nightVision = self.joint("night vision", self.app.root);
    self.nightVision.addComponent("light", {
      type: "omni",
      color: color(vision.color),
      intensity: self.map.night ? vision.intensity : 0,
      range: vision.range,
      castShadows: false,
    });
  }
  // Up to three flares burn as lights at once; any more are left dark.
  self.flareRigs = Array.from({ length: 3 }, () => {
    const light = self.joint("flare light", root);
    light.addComponent("light", { type: "omni", color: color("#eaf4d6"), intensity: 0, range: 70, castShadows: false });
    const quad = (name: string, hex: string) => {
      const e = self.joint(name, root);
      e.addComponent("render", { type: "plane", material: self.dustMaterial(hex, true), castShadows: false, receiveShadows: false });
      return e;
    };
    const rig = { light, core: quad("flare", "#ffffff"), halo: quad("flare halo", "#dcefc6") };
    rig.light.enabled = rig.core.enabled = rig.halo.enabled = false;
    return rig;
  });
  self.burstLights = Array.from({ length: 3 }, () => {
    const light = self.joint("burst light", root);
    light.addComponent("light", {
      type: "omni",
      color: color("#ffd9a0"),
      intensity: 0,
      range: 40,
      castShadows: false,
      mask: everywhereMask,
    });
    light.enabled = false;
    return { light, bornAt: -1e9, radius: 0 };
  });
  self.craterGlows = Array.from({ length: 6 }, () => {
    const glow = self.joint("crater embers", root);
    glow.addComponent("render", {
      type: "plane",
      material: self.dustMaterial("#ff6a20", true),
      castShadows: false,
      receiveShadows: false,
    });
    glow.enabled = false;
    return glow;
  });
  // By day the ground needs neither lamps nor tape; a night wave has only its flares.
  if (!self.map.night) return;
  const glow = { brazier: ["#ff8a3a", 2.0], lantern: ["#ffc878", 0.9], flag: ["#ffdca8", 0.8] } as const;
  for (const lamp of nightLamps(self.map)) {
    // Electric bulbs go out: src/render/raid-kit.ts.
    if (lamp.kind === "electric") continue;
    const [tint, intensity] = glow[lamp.kind];
    // Useful light reaches the lamp's radius; the falloff runs on a little past it.
    self.joint(`${lamp.kind} light`, root, lamp.x, lamp.y + 0.25, lamp.z).addComponent("light", {
      type: "omni",
      color: color(tint),
      intensity,
      range: lamp.radius * 1.35,
      castShadows: false,
    });
    if (lamp.kind === "flag") {
      self.cube("flag lamp", lamp.x + 0.09, lamp.y, lamp.z, 0.1, 0.15, 0.1, "#000000", false, root).render!.material =
        self.glowMaterial("#ffd9a0");
      self.cube("flag lamp cap", lamp.x + 0.09, lamp.y + 0.1, lamp.z, 0.13, 0.04, 0.13, "#2a2621", false, root);
    }
  }
  // The damp air round each open light takes some of it.
  const lit = nightLamps(self.map).filter((lamp) => lamp.kind !== "electric");
  if (lit.length) self.lampHaze = { ...self.billboards("lamp haze", root, lit.length, "#ffae62", 0.5, lampHazeMaterial(self)), lamps: lit };
  const tape = backdropBoxMesh(tapeBoxes(self.map)),
    mesh = new pc.Mesh(self.app.graphicsDevice);
  mesh.setPositions(tape.positions);
  mesh.setNormals(tape.normals);
  mesh.setColors(tape.colors);
  mesh.setIndices(tape.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const lanes = self.joint("lane tape", root),
    instance = new pc.MeshInstance(mesh, self.paintedMaterial(), lanes);
  instance.castShadow = false;
  lanes.addComponent("render", { meshInstances: [instance], castShadows: false });
}

// A dynamic mesh of camera-facing quads sharing one smoke material.
export function billboards(
  self: Renderer,
  name: string,
  parent: pc.Entity,
  capacity: number,
  hex: string,
  opacity: number,
  made?: pc.StandardMaterial,
) {
  const buffer = new BillboardBuffer(capacity),
    mesh = new pc.Mesh(self.app.graphicsDevice),
    material = made ?? self.dustMaterial(hex);
  material.opacity = opacity;
  material.opacityVertexColor = true;
  material.opacityVertexColorChannel = "a";
  material.update();
  mesh.setPositions(buffer.positions);
  mesh.setUvs(0, buffer.uvs);
  mesh.setColors32(buffer.colors);
  mesh.setIndices(buffer.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  const entity = self.joint(name, parent),
    instance = new pc.MeshInstance(mesh, material, entity);
  instance.castShadow = false;
  // The quads move every frame and span the map; never cull the batch.
  instance.cull = false;
  entity.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
  return { buffer, mesh };
}

export function beginBillboards(self: Renderer, batch: { buffer: BillboardBuffer }) {
  const r = self.camera.right,
    u = self.camera.up;
  batch.buffer.begin([r.x, r.y, r.z], [u.x, u.y, u.z]);
  return batch.buffer;
}

export function endBillboards(self: Renderer, batch: { buffer: BillboardBuffer; mesh: pc.Mesh }) {
  batch.buffer.end();
  batch.mesh.setPositions(batch.buffer.positions);
  batch.mesh.setColors32(batch.buffer.colors);
  batch.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
}

export function buildAtmosphere(self: Renderer) {
  const atmosphere = self.look.atmosphere!,
    root = self.joint("atmosphere", self.mapRoot);
  const banks = mistBanks(self.map, atmosphere.fieldWidth),
    sites = brazierSites(self.map);
  const cloth = clothGeometry(clothScraps(self.map)),
    clothMesh = new pc.Mesh(self.app.graphicsDevice);
  clothMesh.setPositions(cloth.positions);
  clothMesh.setNormals(cloth.normals);
  clothMesh.setColors(cloth.colors);
  clothMesh.setIndices(cloth.indices);
  clothMesh.update(pc.PRIMITIVE_TRIANGLES);
  const scraps = self.joint("cloth on wire", root),
    clothInstance = new pc.MeshInstance(clothMesh, self.paintedMaterial(), scraps);
  clothInstance.castShadow = false;
  scraps.addComponent("render", { meshInstances: [clothInstance], castShadows: false });
  self.atmosphere = {
    root,
    banks,
    sites,
    fieldMist: self.billboards("field mist", root, banks.filter((b) => !b.trench).length || 1, "#bcc1c3", atmosphere.fieldMist),
    trenchMist: self.billboards("trench mist", root, banks.filter((b) => b.trench).length || 1, "#b4b9bb", atmosphere.trenchMist),
    brazierSmoke: self.billboards("brazier smoke", root, Math.max(1, sites.length * 6), "#9c9d99", 0.22),
    craterSmoke: self.billboards("smouldering craters", root, 30, "#5e5a55", 0.34),
    smoulders: Array.from({ length: 6 }, () => ({ at: null, bornAt: -1e9 })),
    cloth,
    clothMesh,
  };
  root.enabled = self.quality !== "low";
}

export function drawAtmosphere(self: Renderer, g: RenderScene, alpha: number) {
  const a = self.atmosphere;
  if (!a?.root.enabled) return;
  const tick = self.drawTick(g, alpha) + 1,
    t = tick / 30;
  // Field banks drift downwind (src/wind.ts) and wrap within their field;
  // trench banks only sway along the wind, held in by the trench walls.
  // A bank closer than 7 m is left out rather than filling the screen.
  const eye = self.camera.getPosition(),
    span = playArea(self.map).depth + 30,
    width = self.look.atmosphere!.fieldWidth ?? 64;
  const wind = self.wind,
    travel = t * driftSpeed(wind.strength) * 0.25;
  const wrap = (v: number, size: number) => ((((v + size / 2) % size) + size) % size) - size / 2;
  const field = self.beginBillboards(a.fieldMist),
    trench = self.beginBillboards(a.trenchMist);
  a.banks.forEach((bank, i) => {
    let x = bank.x,
      z = bank.z,
      y = bank.y;
    if (bank.trench) {
      const sway = Math.sin(t * 0.2 + i) * 1.2;
      x += wind.dir.x * sway;
      z += wind.dir.z * sway;
    } else {
      // Each bank keeps its own pace; banks are a sheet's height off the hills.
      const d = travel * (bank.drift / 0.4);
      x = wrap(bank.x + wind.dir.x * d, width);
      z = wrap(bank.z + wind.dir.z * d, span);
      y += hillHeight(x, z, self.map) - hillHeight(bank.x, bank.z, self.map);
    }
    if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) > 7) (bank.trench ? trench : field).add(x, y, z, bank.w, bank.h, ((i * 23) % 9) - 4);
  });
  self.endBillboards(a.fieldMist);
  self.endBillboards(a.trenchMist);
  const braziers = self.beginBillboards(a.brazierSmoke);
  a.sites.forEach((site, n) => {
    const y = groundHeight(site.x, site.z, self.map) + 0.6;
    for (let i = 0; i < 6; i++) {
      const rise = (t * 0.09 + i / 6 + n * 0.37) % 1,
        size = 0.5 + rise * 1.9;
      const lean = rise * smokeLean(wind, t, site.x, site.z) * 1.6,
        waver = Math.sin(t * 0.7 + i) * 0.15;
      braziers.add(
        site.x + wind.dir.x * lean - wind.dir.z * waver,
        y + rise * 6.5,
        site.z + wind.dir.z * lean + wind.dir.x * waver + Math.sin(i * 2.3 + n) * 0.2,
        size,
        size * 1.2,
        i * 41 + n * 17,
      );
    }
  });
  self.endBillboards(a.brazierSmoke);
  const craters = self.beginBillboards(a.craterSmoke);
  for (const slot of a.smoulders) {
    const life = Math.max(0, 1 - (tick - slot.bornAt) / 30 / 25);
    if (!slot.at || life <= 0) continue;
    for (let i = 0; i < 5; i++) {
      const rise = (t * 0.07 + i / 5) % 1,
        size = 0.9 + rise * 3.4;
      const lean = rise * smokeLean(wind, t, slot.at.x, slot.at.z) * 2.4;
      craters.add(
        slot.at.x + wind.dir.x * lean,
        slot.at.y + 0.3 + rise * 7,
        slot.at.z + wind.dir.z * lean + Math.sin(i * 1.9) * 0.4,
        size,
        size * 1.15,
        i * 53,
        life,
      );
    }
  }
  self.endBillboards(a.craterSmoke);
  a.cloth.update(t, wind);
  a.clothMesh.setPositions(a.cloth.positions);
  a.clothMesh.setNormals(a.cloth.normals);
  a.clothMesh.update(pc.PRIMITIVE_TRIANGLES, false);
}

// The viewer's own night sight follows the camera, and each burning flare
// carries a light down with it (src/flares.ts gives its place and strength).
export function drawNight(self: Renderer, g: RenderScene, alpha: number) {
  const eye = self.camera.getPosition(),
    tick = self.drawTick(g, alpha) + 1;
  self.nightVision?.setPosition(eye.x, eye.y + 1.4, eye.z);
  const burning = g.flares.flares
    .map((flare) => ({ at: starShellPosition(flare, tick), strength: flareBrightness(flare, tick) }))
    .filter((f): f is { at: NonNullable<ReturnType<typeof starShellPosition>>; strength: number } => !!f.at)
    .sort((a, b) => Math.hypot(a.at.x - eye.x, a.at.z - eye.z) - Math.hypot(b.at.x - eye.x, b.at.z - eye.z));
  self.flareRigs.forEach((rig, i) => {
    const flare = burning[i];
    rig.light.enabled = rig.core.enabled = rig.halo.enabled = !!flare;
    if (!flare) return;
    const { at, strength } = flare;
    rig.light.setPosition(at.x, at.y, at.z);
    rig.light.light!.intensity = flareLightIntensity * strength * (self.map.hold ? duskLight.flare : (self.look.flare ?? 1));
    // Reach the edge of the lit circle from wherever it hangs, and no farther,
    // so the ground a player sees lit is the ground the rule calls lit.
    rig.light.light!.range = Math.hypot(at.y, flareRules.radius) + 6;
    for (const [quad, size, opacity] of [
      [rig.core, 2.2, 1],
      [rig.halo, 15, 0.3],
    ] as const) {
      quad.setPosition(at.x, at.y, at.z);
      self.faceCamera(quad);
      quad.setLocalScale(size, 1, size);
      quad.render!.meshInstances[0].setParameter("material_opacity", opacity * strength);
    }
  });
  if (self.lampHaze) {
    const haze = self.beginBillboards(self.lampHaze);
    for (const [i, lamp] of self.lampHaze.lamps.entries()) {
      const fire = lamp.kind === "brazier",
        // Coals flare and sink; a lantern's flame hardly moves.
        waver = 1 + (Math.sin(tick * 0.31 + i * 2.1) + Math.sin(tick * 0.13 + i)) * (fire ? 0.09 : 0.02),
        size = (fire ? 3.4 : 1.5) * waver;
      haze.add(lamp.x, lamp.y + (fire ? 0.35 : 0), lamp.z, size, size, 0, fire ? 0.75 : 0.6);
    }
    self.endBillboards(self.lampHaze);
  }
  // A burst's flash lasts as long as the rule says it shows the ground.
  for (const burst of self.burstLights) {
    const age = tick - burst.bornAt;
    burst.light.enabled = age >= 0 && age < nightRules.burstTicks;
    if (burst.light.enabled) burst.light.light!.intensity = burstLightIntensity * (1 - age / nightRules.burstTicks) ** 2;
  }
  // Fresh craters glow for twenty seconds, sharing the slots of their smoke.
  self.craterGlows.forEach((glow, i) => {
    const slot = self.atmosphere?.smoulders[i],
      age = slot?.at ? (tick - slot.bornAt) / 30 : Infinity;
    glow.enabled = age < 20;
    if (!slot?.at || age >= 20) return;
    glow.setPosition(slot.at.x, slot.at.y + 0.25, slot.at.z);
    self.faceCamera(glow);
    glow.setLocalScale(2.4, 1, 1.2);
    glow.render!.meshInstances[0].setParameter("material_opacity", 0.55 * (1 - age / 20) * (0.85 + 0.15 * Math.sin(tick * 0.4 + i)));
  });
}

export function drawBackdrop(self: Renderer, g: RenderScene, alpha: number) {
  const b = self.backdrop;
  if (!b?.life.enabled) return;
  const tick = self.drawTick(g, alpha) + 1,
    t = tick / 30;
  const { balloons, smoke: columns } = backdropLife(self.map);
  b.balloons.forEach((balloon, i) => {
    const spec = balloons[i];
    balloon.setPosition(spec.x, spec.y + Math.sin(t * 0.31 + i * 2) * 1.4, spec.z);
    balloon.setEulerAngles(Math.sin(t * 0.23 + i) * 2, (spec.yaw * 180) / Math.PI + Math.sin(t * 0.07 + i) * 6, 0);
  });
  const smoke = self.beginBillboards(b.smoke),
    columnLean = 0.45 + 1.3 * self.wind.strength;
  for (const column of columns) {
    // Rise from the land the fire is on, which climbs toward the horizon.
    const funnel = column.y !== undefined,
      base = column.y ?? backdropHeight(self.map, column.x, column.z);
    for (let i = 0; i < 12; i++) {
      const rise = (t * 0.035 + i / 12) % 1,
        size = (4 + rise * 16) * column.scale;
      // Columns past the edge bend downwind like the smoke on the field; a ship's trails off low.
      const bend = rise ** 1.4 * (funnel ? 46 : 16) * column.scale * columnLean;
      smoke.add(
        column.x + bend * self.wind.dir.x,
        base + rise * (funnel ? 22 : 40) * column.scale,
        column.z + bend * self.wind.dir.z + Math.sin(i * 2.1) * 2 * (funnel ? rise : 1),
        size,
        size * 1.1,
        i * 37,
        // Funnel smoke stands against the open sky, where a puff may not just go out: it thins away.
        funnel ? Math.min(1, (1 - rise) * 1.6) : 1,
      );
    }
  }
  self.endBillboards(b.smoke);
  const bursts = distantFlashes(self.map, g.tick - 45, g.tick + 1);
  b.flashes.forEach((slot, i) => {
    const flash = bursts[bursts.length - 1 - i],
      age = flash ? (tick - flash.tick) / 30 : Infinity;
    slot.glow.enabled = age < 0.35;
    slot.plume.enabled = age < 1.5;
    if (!flash) return;
    const glow = Math.max(0, 1 - age / 0.35);
    slot.glow.setPosition(flash.x, flash.y + 2, flash.z);
    self.faceCamera(slot.glow);
    slot.glow.setLocalScale(6 + age * 20, 1, 6 + age * 20);
    // Per-instance opacity: updating the material would rebuild its shader every frame.
    slot.glow.render!.meshInstances[0].setParameter("material_opacity", glow);
    slot.plume.setPosition(flash.x, flash.y + 3 + age * 5, flash.z);
    self.faceCamera(slot.plume, i * 50);
    slot.plume.setLocalScale(5 + age * 9, 1, 6 + age * 10);
    slot.plume.render!.meshInstances[0].setParameter("material_opacity", 0.55 * Math.max(0, 1 - age / 1.5));
  });
  const burning = distantFlares(g.tick - flareTicks, g.tick + 1);
  b.flares.forEach((slot, i) => {
    const flare = burning[burning.length - 1 - i],
      at = flare && flarePosition(flare, tick);
    slot.glow.enabled = !!at?.burning;
    if (!at?.burning) return;
    slot.glow.setPosition(at.x, at.y, at.z);
    self.faceCamera(slot.glow);
    const flicker = 0.8 + 0.2 * Math.sin(tick * 1.7 + i);
    slot.glow.setLocalScale(2.6 * flicker, 1, 2.6 * flicker);
    slot.glow.render!.meshInstances[0].setParameter("material_opacity", flicker);
  });
}

// The visible sky and the ambient light come from one generated cubemap,
// so shade facing the sky is bluer and surfaces facing the ground warmer.
// The scene's light, fog and sky from this.look; again when the weather changes.
export function applyLook(self: Renderer) {
  finish(self.applyLookSteps());
}

export function* applyLookSteps(self: Renderer): Work {
  applyLookLight(self);
  yield* hangSkySteps(self);
}

/** The scene's own light and fog, at once. */
export function applyLookLight(self: Renderer) {
  const look = self.look,
    trenches = !mapTraits(self.map).testRange;
  self.app.scene.ambientLight = color(look.sky.horizon);
  self.app.scene.exposure = look.exposure;
  self.app.scene.fog.type = "linear";
  self.app.scene.fog.color = color(look.sky.horizon);
  self.app.scene.fog.start = look.fog.start;
  self.app.scene.fog.end = look.fog.end;
  const camera = self.camera.camera!;
  camera.clearColor = color(look.sky.horizon);
  camera.farClip = look.farClip ?? (trenches ? 210 : 180);
  const light = self.sun.light!;
  light.color = color(look.sun.color);
  light.intensity = look.sun.intensity;
  light.shadowIntensity = look.sun.shadowStrength;
  // A night sky casts no shadows, which also spares the shadow pass.
  light.castShadows = look.sun.shadowStrength > 0 && onUnlessOff("shadows");
  self.sun.setEulerAngles(90 - look.sun.elevation, look.sun.azimuth, 0);
}

/** The sky, and the light it throws into shade. */
export function* hangSkySteps(self: Renderer, made?: SkyFaces): Work {
  const look = self.look,
    skybox = self.app.scene.skybox,
    atlas = self.app.scene.envAtlas;
  self.skyBake?.return(undefined);
  self.skyBake = undefined;
  yield* self.buildSkySteps(undefined, 32, made);
  self.skyBakedSun = { elevation: look.sun.elevation, azimuth: look.sun.azimuth };
  if (skybox && skybox !== self.app.scene.skybox) skybox.destroy();
  if (atlas && atlas !== self.app.scene.envAtlas) atlas.destroy();
}

export function applyMatchLight(self: Renderer, g: RenderScene, alpha: number) {
  const seconds = self.matchLightTime ?? (self.drawTick(g, alpha) + 1) / 30,
    look = self.look;
  if (!look.sunPath && !self.raining && !look.fogLift) return;
  const dry = lookFor(self.map),
    light = matchLight(dry, seconds, self.raining ? look : undefined, self.raining ? rainIntensity(seconds) : 1);
  const sun = self.sun.light!;
  if (look.sunPath || self.raining) {
    self.sun.setEulerAngles(90 - light.elevation, light.azimuth, 0);
    sun.intensity = light.intensity;
    sun.color = self.sunColor.set(light.color[0], light.color[1], light.color[2]);
    sun.shadowIntensity = light.shadowStrength;
  }
  const lift = look.fogLift,
    held = g.mission?.fog;
  // From an aeroplane, as from the film camera, it is looked down through.
  const flying = g.players[g.localPlayerId]?.aloft && g.players[g.localPlayerId];
  const film = self.filmCamera ?? (flying || undefined),
    filmHeight = film && !self.map.sky ? film.y - groundHeight(film.x, film.z, self.map) : undefined;
  const k =
    !lift || (self.reviewCamera && self.matchLightTime === undefined)
      ? 1
      : fogLiftProgress(lift, held ? heldFor(held, self.drawTick(g, alpha), lift.seconds) : seconds, filmHeight);
  self.app.scene.fog.start = lift ? lift.start + (light.fogStart - lift.start) * k : light.fogStart;
  self.app.scene.fog.end = lift ? lift.end + (light.fogEnd - lift.end) * k : light.fogEnd;
  if (!look.sunPath) return;
  const baked = (self.skyBakedSun ??= { elevation: look.sun.elevation, azimuth: look.sun.azimuth });
  if (!self.skyBake && Math.hypot(light.elevation - baked.elevation, light.azimuth - baked.azimuth) >= skyRebakeDegrees) {
    self.skyBakedSun = { elevation: light.elevation, azimuth: light.azimuth };
    const up = self.sun.up;
    self.skyBake = self.rebakeSkyWork([up.x, up.y, up.z]);
  }
  if (self.skyBake && self.skyBake.next().done) self.skyBake = undefined;
}

// A night wave in Hold the Line (src/hold-waves.ts): the day's own light turned
// down until the flares do the work. The sky and its light are one number, the
// sun another, so nothing is baked or built when the dark comes.
// The eye comes to it from daylight, so a flare burns lower than on a night field.
const duskLight = { sun: 0.05, sky: 0.09, fog: 0.07, flare: 0.36, moon: [0.55, 0.68, 1] as const, settle: 1.6 };
export function applyDusk(self: Renderer, g: RenderScene, alpha: number, dt: number) {
  const to = g.hold ? duskAt(g, self.drawTick(g, alpha)) : 0;
  // Smooth where a wave was called for early.
  self.dusk = Math.abs(to - self.dusk) < 0.002 ? to : self.dusk + (to - self.dusk) * (1 - Math.exp(-dt / duskLight.settle));
  const k = self.dusk;
  if (!k && !self.duskShown) return;
  self.duskShown = k > 0;
  const look = self.look,
    scene = self.app.scene,
    sun = self.sun.light!,
    // Where the match's own light has not set it this frame.
    moved = !!look.sunPath || self.raining;
  const mix = (day: number, night: number) => day + (day * night - day) * k;
  sun.intensity = mix(moved ? sun.intensity : look.sun.intensity, duskLight.sun);
  if (!moved) sun.color = self.sunColor.copy(color(look.sun.color));
  const c = sun.color,
    [r, gr, b] = duskLight.moon;
  sun.color = self.sunColor.set(c.r + (r - c.r) * k, c.g + (gr - c.g) * k, c.b + (b - c.b) * k);
  scene.skyboxIntensity = mix(skyIntensity, duskLight.sky);
  const fog = color(look.sky.horizon),
    dim = mix(1, duskLight.fog);
  scene.fog.color = self.fogColor.set(fog.r * dim * (1 - 0.4 * k), fog.g * dim * (1 - 0.2 * k), fog.b * dim);
  self.camera.camera!.clearColor = self.fogColor;
  scene.ambientLight = self.fogColor;
  if (self.nightVision) self.nightVision.light!.intensity = duskVision.intensity * k;
}

export function* rebakeSkyWork(self: Renderer, sun: [number, number, number]): Work {
  const start = battlePerformance.begin();
  const skybox = self.app.scene.skybox,
    atlas = self.app.scene.envAtlas;
  // Four rows are some 0.8 ms of work; eight, with nothing else in the way, were 1.6.
  yield* self.buildSkySteps(sun, 4);
  if (skybox && skybox !== self.app.scene.skybox) skybox.destroy();
  if (atlas && atlas !== self.app.scene.envAtlas) atlas.destroy();
  battlePerformance.end("skyRebake", start);
}

export const skyIntensity = 1.6;
/** What a worker sends of a sky: the faces seen, and those that light the shade (skyScales). */
export type SkyFaces = Promise<Uint8Array[][] | undefined>;
const skyScales = (look: Renderer["look"]) => [
  // The print draws the sun over the sky (applyTone), so none is painted on it.
  { size: 256, scale: 1 / skyIntensity, core: printSettings.strength > 0 ? 0 : 1 },
  { size: 64, scale: look.ambient / skyIntensity, core: 1 },
];
/** Has a worker work out the sky while the battlefield is built under it. */
export function askForSky(self: Renderer, baker: SurfaceBaker): SkyFaces {
  const { x, y, z } = self.sun.up;
  return baker.make({ type: "sky", look: self.look, sun: [x, y, z], scales: skyScales(self.look) });
}
export function* buildSkySteps(self: Renderer, sunAt?: [number, number, number], rows = 32, made?: SkyFaces): Work {
  const up = self.sun.up,
    sun: [number, number, number] = sunAt ?? [up.x, up.y, up.z],
    device = self.app.graphicsDevice;
  // Both cubemaps are stored dimmer by skyIntensity, which the scene restores.
  // The lighting copy is brighter by look.ambient, so shade isn't near black
  // while the visible sky keeps its colour.
  const cubemap = (name: string, size: number, faces: Uint8Array[]) =>
    new pc.Texture(device, {
      name,
      cubemap: true,
      width: size,
      height: size,
      format: pc.PIXELFORMAT_SRGBA8,
      mipmaps: true,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
      levels: [faces],
    });
  askForBakeShaders(self, device, () =>
    cubemap(
      "blank sky lighting",
      4,
      Array.from({ length: 6 }, () => new Uint8Array(4 * 4 * 4)),
    ),
  );
  yield;
  let faces: Uint8Array[][] | undefined;
  if (made) yield made.then((done) => (faces = done));
  faces ??= [];
  for (const { size, scale, core } of skyScales(self.look).slice(faces.length))
    faces.push(yield* skyCubemapFacesWork(self.look, sun, size, scale, rows, core));
  const [skyFaces, lightingFaces] = faces;
  const lighting = cubemap("generated sky lighting", 64, lightingFaces);
  let atlas: pc.Texture;
  try {
    atlas = yield* bakeSkyLightSteps(self, lighting);
  } finally {
    lighting.destroy();
  }
  self.app.scene.skybox = cubemap("generated sky", 256, skyFaces);
  // A sky baked in the middle of a night wave stays dark.
  if (!self.dusk) self.app.scene.skyboxIntensity = skyIntensity;
  self.app.scene.envAtlas = atlas;
}

// Low grades and vignettes in each material's tone map; Medium and High
// leave that to CameraFrame. Cheap enough to run every frame, which keeps it
// right through rain, sun climbs, canvas resizes and quality changes.
export function applyTone(self: Renderer) {
  const device = self.app.graphicsDevice as pc.GraphicsDevice,
    look = self.look;
  applyToneState(device, {
    gradeOn: !self.frame,
    curve: self.toneCurve,
    grade: {
      brightness: look.grade.brightness,
      contrast: look.grade.contrast,
      saturation: look.grade.saturation,
      tint: hexColor(look.grade.tint),
    },
    vignette: look.vignette,
    viewport: [device.width, device.height],
  });
  const fog = self.app.scene.fog,
    strength = printSettings.strength;
  // Soldiers' cloth is dyed for the print in its own shader (src/model-wear.ts).
  device.scope.resolve("wearPrint").setValue(strength);
  applyPrint(device, {
    inks: strength > 0 ? printInksFor(self.map) : undefined,
    strength,
    compose: !!self.frame,
    settled: !!self.frame?.taa.enabled,
    fog: { start: fog.start, end: fog.end },
    camera: self.camera.camera!,
    sun: self.map.fort ? undefined : self.sun.up,
    sky: self.app.scene.skybox,
  });
}

export function cloudCover(self: Renderer) {
  return cloudsEnabled() ? cloudCoverFor(self.look ?? lookFor(self.map), nightField(self.map), !!self.map.sky) : 0;
}

// The cloud noise, shared by the sheet and the ground's shade.
export function cloudTexture(self: Renderer, pixels?: Uint8Array) {
  if (!self.cloudMap) {
    const device = self.app.graphicsDevice as pc.GraphicsDevice;
    self.cloudMap = bakeCloudTexture(device, self.cloudCover(), pixels);
    // No shade until the sheet first draws.
    device.scope.resolve("cloud_shadow").setValue(new Float32Array(4));
    device.scope.resolve("cloud_sun").setValue(new Float32Array(3));
  }
  return self.cloudMap;
}

/** Its noise painted in slices, before the first thing that asks for it. */
export function* prepareClouds(self: Renderer): Work {
  if (!self.cloudMap) cloudTexture(self, yield* paintClouds(undefined, self.cloudCover()));
}

export function clouds(self: Renderer) {
  if (!self.cloudLayer) {
    self.cloudLayer = new CloudLayer(
      self.app,
      self.app.root,
      self.look,
      self.cloudTexture(),
      self.look.farClip ?? (!mapTraits(self.map).testRange ? 210 : 180),
    );
    self.cloudLayer.entity.enabled = self.cloudCover() > 0;
  }
  return self.cloudLayer;
}

export function drawClouds(self: Renderer) {
  const layer = self.clouds(),
    wind = self.wind,
    eye = self.camera?.getPosition();
  if (!eye) return;
  const pace = 0.5 + wind.strength;
  layer.update(
    self.simSeconds * pace,
    wind.dir,
    eye,
    self.sun.up,
    layer.entity.enabled && self.quality !== "low",
    self.app.graphicsDevice as pc.GraphicsDevice,
  );
}

export function applyFog(self: Renderer) {
  const look = self.look;
  if (self.fogLook !== look) {
    self.fogLook = look;
    self.fogSettings = heightFogFor(look, nightField(self.map));
  }
  const up = self.sun.up;
  applyHeightFog(
    self.app.graphicsDevice as pc.GraphicsDevice,
    self.camera.camera!,
    self.fogSettings,
    [up.x, up.y, up.z],
    hexColor(look.sky.glow).map((v) => v ** 2.2 * (1 - 0.97 * self.dusk)) as [number, number, number],
  );
}

// Where the ground's triplanar detail hands over to one cheap read (S1).
// A uniform, so a quality change mid-match compiles nothing.
export function setEarthDetailRange(self: Renderer, m: pc.StandardMaterial) {
  const range = earthDetailRange(self.quality);
  m.setParameter("earthDiffuseFar", range);
  m.setParameter("earthNormalFar", range);
  // Grass and setts in this map's (and weather's) colours (src/ground-layers.ts).
  const ground = groundLayerUniforms(self.look ?? {}, self.quality);
  m.setParameter("turfGreen", ground.green);
  m.setParameter("turfStraw", ground.straw);
  m.setParameter("settStone", ground.setts);
  m.setParameter("groundLayers", ground.layers);
}

/** Cheaper ground and light on a basic computer that starts at Low; ?plain=0 keeps the full ones. Before anything compiles. */
export function lightenBasicComputer(device: pc.GraphicsDevice, quality: Quality) {
  if (basicComputer.on && quality === "low" && onUnlessOff("plain")) installPlainLight(device);
}

// Applies a graphics quality level: shadow cascades, and on Medium and High
// post-processing (tone mapping, grade, vignette and ambient occlusion).
export function setQuality(self: Renderer, quality: Quality) {
  self.quality = quality;
  for (const [key, m] of self.materials) if (key.startsWith("surface-mud-")) self.setEarthDetailRange(m);
  if (self.backdrop) self.backdrop.life.enabled = quality !== "low" && !self.eased;
  if (self.atmosphere) self.atmosphere.root.enabled = quality !== "low" && !self.eased;
  self.rainView?.setQuality(quality);
  self.snowView?.setQuality(quality);
  self.heatView?.setQuality(quality);
  const profile = profileOf(quality, self.eased, basicComputer.on, phoneVisit.on),
    light = self.sun.light!,
    look = self.look;
  light.numCascades = numberSwitch("cascades", profile.cascades, 1, 3);
  if (!onUnlessOff("shadows")) light.castShadows = false;
  light.cascadeDistribution = 0.6;
  light.shadowDistance = profile.shadowDistance;
  light.shadowResolution = numberSwitch("shadowres", profile.shadowResolution, 256, 4096);
  // ?pcf=1|3|5 forces the shadow filter (profiling the cost of soft edges).
  // Medium's PCF3 is High's PCF5 with the near ground's share off: the same
  // shaders, so Auto can step down in a battle (src/engine/render/shadow-filter.ts).
  const oneShader = profile.postProcessing && onUnlessOff("pcfnear"),
    pcf = numberSwitch("pcf", quality === "high" || oneShader ? 5 : 3, 1, 5);
  if (oneShader) setNearShadowFilter(self.app.graphicsDevice, quality === "high" || hasSwitch("pcf"));
  light.shadowType = pcf >= 5 ? pc.SHADOW_PCF5 : pcf >= 3 ? pc.SHADOW_PCF3 : pc.SHADOW_PCF1;
  // High draws the canvas at the screen's pixel ratio, with the scene's
  // scale stepped by frame times (src/engine/render/dynamic-resolution.ts).
  const ratio =
      (quality === "high" || phoneVisit.on) && dynamicResolutionEnabled() && typeof window !== "undefined"
        ? pixelRatioFor(window.devicePixelRatio)
        : 1,
    least = dynamicResolutionEnabled() ? (profile.leastPixels ?? 1) : 1;
  // ?pixels=50: the canvas at that percent of CSS pixels, fixed (profiling:
  // does the GPU's time follow the pixel count or the geometry?).
  const pixels = numberSwitch("pixels", 0, 10, 300);
  self.dynamicResolution =
    (ratio > 1 || least < 1) && !pixels
      ? new DynamicResolution(
          ratio,
          profile.crawlMs ? { ...dynamicResolutionRules, crawlMs: profile.crawlMs } : undefined,
          frameCost(self.app),
          least,
          profile.lastPixels,
        )
      : undefined;
  self.setPixelRatio(pixels ? pixels / 100 : (self.dynamicResolution?.pixelRatio ?? profile.pixelRatio ?? 1));
  setScreenSamples(screenDevice(self.app), profile.postProcessing && !hasSwitch("canvasmsaa") ? 1 : (profile.canvasSamples ?? 4));
  if (!profile.postProcessing) {
    self.frame?.destroy();
    self.frame = undefined;
    self.camera.camera!.toneMapping = pc.TONEMAP_NEUTRAL;
    return;
  }
  const frame = (self.frame ??= new ResolvedDepthCameraFrame(self.app, self.camera.camera!));
  frame.rendering.toneMapping = pc.TONEMAP_NEUTRAL;
  installContrast(self.app.graphicsDevice as pc.GraphicsDevice);
  // Temporal anti-aliasing replaces multisampling (src/engine/render/temporal-aa.ts);
  // `?taa=0` or `?msaa=` brings multisampling back.
  const taa = temporalAaEnabled() && !hasSwitch("msaa");
  frame.taa.enabled = taa;
  frame.taa.jitter = temporalAa.jitter;
  frame.rendering.samples = taa ? 1 : numberSwitch("msaa", profile.samples, 1, 4);
  frame.grading.enabled = true;
  frame.grading.brightness = 1 + look.grade.brightness;
  frame.grading.contrast = look.grade.contrast;
  frame.grading.saturation = look.grade.saturation;
  frame.grading.tint = color(look.grade.tint);
  frame.vignette.intensity = look.vignette;
  frame.vignette.inner = 0.55;
  frame.vignette.outer = 1.35;
  frame.vignette.curvature = 0.6;
  const ssao = profile.ssao && onUnlessOff("ssao");
  frame.ssao.type = ssao ? pc.SSAOTYPE_COMBINE : pc.SSAOTYPE_NONE;
  if (profile.ssao && ssao) {
    frame.ssao.intensity = 0.45;
    frame.ssao.radius = 1.4;
    frame.ssao.power = 4;
    frame.ssao.samples = profile.ssao.samples;
    frame.ssao.scale = ssaoScaleFor(profile.ssao.scale);
    frame.ssao.blurEnabled = true;
  }
  const finish = postFinishFor(nightField(self.map), postFinishEnabled());
  applyPostFinish(self.app, frame, finish);
  if (taa && finish.sharpness > 0) frame.rendering.sharpness = Math.min(1, finish.sharpness + temporalAa.extraSharpness);
  // Light shafts through the mist on misty maps, High only (src/light-shafts.ts).
  const shafts = quality === "high" && !self.raining ? lightShaftsFor(self.map, lightShaftsEnabled(self.map)) : undefined;
  frame.volumetricFog.enabled = !!shafts;
  if (shafts) {
    const fog = frame.volumetricFog;
    fog.light = self.sun.light!;
    fog.tint = color(look.sky.horizon);
    fog.ambientColor = color(look.sky.horizon);
    fog.ambientIntensity = shaftAir.ambientIntensity;
    fog.extinction = shaftAir.extinction;
    fog.heightBase = 0;
    Object.assign(fog, {
      density: shafts.density,
      heightFalloff: shafts.heightFalloff,
      anisotropy: shafts.anisotropy,
      intensity: shafts.intensity,
      maxDistance: shafts.maxDistance,
      steps: shafts.steps,
      scale: shafts.scale,
    });
  }
  frame.update();
}

export function resolutionFrame(self: Renderer, ms: number, active: boolean, pacedMs?: number, slowed = false) {
  if (self.dynamicResolution?.frame(ms, active, pacedMs, slowed) === undefined) return;
  // Resizing the canvas waits for everything queued before it, and clears a
  // frame already drawn: do it at the start of a quiet frame.
  const resize = () => {
    const now = self.dynamicResolution;
    if (!now) return;
    if (basicComputer.on && !self.frame)
      setScreenSamples(
        screenDevice(self.app),
        now.last ? 1 : (profileOf(self.quality, self.eased, true, phoneVisit.on).canvasSamples ?? 4),
      );
    self.setPixelRatio(now.pixelRatio);
  };
  if (self.quiet) self.quiet.later(resize);
  else resize();
}

// Eye adaptation (src/engine/render/eye-adaptation.ts) moves on by the time
// played. Held still in menus, pause and reviews, so renders stay repeatable.
export function eyeFrame(self: Renderer, ms: number, active: boolean) {
  const pass = self.frame?.eyePass;
  if (pass && active) pass.elapsed += Math.min(ms, 250) / 1000;
}

export function setPixelRatio(self: Renderer, ratio: number) {
  const device = self.app.graphicsDevice;
  if (device.maxPixelRatio === ratio) return;
  device.maxPixelRatio = ratio;
  self.app.resizeCanvas();
}

export function drawSkyLife(self: Renderer, g: RenderScene, alpha: number, dt: number, overview: boolean) {
  if (!self.app.graphicsDevice || !self.skyLifeOn) return;
  const start = battlePerformance.begin(),
    view = self.skyLife();
  view.root.enabled = !overview;
  if (!overview) {
    const soldiers = self.skyLifeSoldiers;
    soldiers.length = 0;
    for (const p of g.players) if (p.hp > 0) soldiers.push(p);
    const eye = self.camera.getPosition();
    const tick = self.drawTick(g, alpha) + 1;
    view.draw(
      dt,
      self.skyLifeTime ?? tick / 30,
      { x: eye.x, y: eye.y, z: eye.z },
      soldiers,
      missionAircraft(
        self.eyePlane ? undefined : g.mission?.planes,
        tick - 1,
        gunnerAircraft(g, tick - 1, self.eyePlane?.built ? self.localPlayerId : undefined, self.battlePlanes),
      ),
    );
  }
  battlePerformance.end("skyLife", start);
  battlePerformance.gauge("skyLife", view.stats.boxes);
}
