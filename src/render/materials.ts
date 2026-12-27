// Materials, textures and shared meshes: painted, glowing, wind-swayed,
// weapon and model materials, flags, cubes and forest parts.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { nightField } from "../night";
import { modelDetailRules, nearCascades, nearShadowForest, viewDistanceScale } from "../detail-budget";
import { architecturePixels, architecturalTextures, architectureSize, type ArchitecturalTexture } from "../architecture-surfaces";
import type { BillboardBuffer } from "../engine/render/billboards";
import { GasView } from "../gas-view";
import { gripHandGeometry } from "../hand-geometry";
import { sharedModelAtlas, modelAtlasSize, modelUV, type ModelSurface } from "../model-surfaces";
import { headTurnInstancingVS, headTurnNormalVS, headTurnTransformVS } from "../head-turn";
import { modelWear, modelWearDiffusePS } from "../model-wear";
import { propDetailDiffusePS, propDetailPixels, propDetailSize } from "../engine/render/prop-detail";
import { vehiclePlatePixels, vehiclePlateSize, vehicleUv1, vehicleWearChunk } from "../vehicle-surfaces";
import { flagCloth } from "../flag";
import { cutEarthPixelsWork, cutEarthSize } from "../cut-earth";
import { earthPixelsWork, earthDiffusePS, earthGlossPS, earthNormalPS } from "../environment-surface";
import { finish, type Work } from "../engine/sliced-work";
import { battlefieldSurfaces, surfaceSize, weaponBake, type BakedSurface, type SurfaceSet } from "../surface-bake";
import { characterGeometry, type CharacterShape } from "../character-geometry";
import { shadedFigureShapes } from "../figure-geometry";
import { rifleGeometry, type RifleShape } from "../rifle-geometry";
import {
  weaponSurfaceMaps,
  weaponSurfaceSize,
  weaponSurfaces,
  weaponLooks,
  type WeaponSurface,
  type WeaponSurfaceSet,
} from "../weapon-surfaces";
import { groundSurfacePixelsWork, chalkCountry } from "../ground-surface";
import { foliageCut, foliageGeometry, foliagePixels, foliageShapes, foliageSize, type FoliageShape } from "../foliage";
import { groundLayerPixelsWork, groundLayerSize } from "../ground-layers";
import { surfacePixels, dustPixels, type SurfaceKind } from "../battlefield-look";
import { gallipoliCutTint, gallipoliDressed } from "../gallipoli-dressing";
import * as pc from "playcanvas";
import { airshipKit } from "./map-models";
import { barkShapes, forestGeometry, type ForestShape } from "../forest-geometry";
import { setMaterialChunk } from "../engine/render/shader-chunks";
import { pixelsPerMetre, wireOpacityPS, wireRules } from "../engine/render/wire-lines";
import { centredSway, clothSway, flagDroop, rootedSway, swayKinds, windTransformVS, type SwayKind } from "../wind";
import type { Soldier } from "../sim-types";
import type { Renderer } from "../rendering";
import { installCloakCloth } from "./cloaks";
import { color, type SoldierRig, windSemantic, forestSway } from "./shared";

export function texture(self: Renderer, name: string, width: number, height: number, pixels: () => Uint8Array, repeat = true) {
  if (!self.textures.has(name)) {
    const t = new pc.Texture(self.app.graphicsDevice, {
      name,
      width,
      height,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      anisotropy: 4,
      addressU: repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE,
    });
    (t.lock() as Uint8Array).set(pixels());
    t.unlock();
    self.textures.set(name, t);
  }
  return self.textures.get(name)!;
}

// A surface's textures (and, for the ground, the shared earth tile), baked
// as a job: the ground's atlas alone is a million texels.
export function* prepareSurface(self: Renderer, kind: SurfaceKind | ArchitecturalTexture): Work {
  const ground = kind === "mud";
  const architectural = architecturalTextures.includes(kind as ArchitecturalTexture);
  const size = ground ? 1024 : architectural ? architectureSize : 512;
  if (!self.textures.has(`${kind}-diffuse`)) {
    const data = ground
      ? yield* groundSurfacePixelsWork(self.map, size)
      : (self.surfaceBaker?.take(kind as BakedSurface) ??
        (architectural ? architecturePixels(kind as ArchitecturalTexture, size) : surfacePixels(kind as SurfaceKind, size)));
    for (const channel of ["diffuse", "normal", "gloss"] as const) {
      self.texture(`${kind}-${channel}`, size, size, () => data[channel], !ground);
      yield "ground texture";
    }
  }
  if (ground && !self.textures.has("earth-diffuse")) {
    const earth = yield* earthPixelsWork();
    self.texture("earth-diffuse", 512, 512, () => earth.diffuse);
    yield "ground texture";
    self.texture("earth-normal", 512, 512, () => earth.normal);
    yield "ground texture";
  }
  if (ground && !self.textures.has("cut-earth-diffuse")) {
    // The worker bakes it from the start of the build (src/surface-bake.ts);
    // without one it is baked here in slices.
    const baker = self.surfaceBaker;
    baker?.want(["cut-earth"]);
    const waiting = baker?.ready(["cut-earth"]);
    if (waiting) yield waiting;
    const cut = baker?.take("cut-earth") ?? (yield* cutEarthPixelsWork());
    self.texture("cut-earth-diffuse", cutEarthSize, cutEarthSize, () => cut.diffuse);
    yield "ground texture";
    self.texture("cut-earth-normal", cutEarthSize, cutEarthSize, () => cut.normal);
    yield "ground texture";
  }
  if (ground && self.look?.ground && !self.textures.has("ground-layers")) {
    const baker = self.surfaceBaker;
    baker?.want(["ground-layers"]);
    const waiting = baker?.ready(["ground-layers"]);
    if (waiting) yield waiting;
    const layers = baker?.take("ground-layers")?.diffuse ?? (yield* groundLayerPixelsWork());
    self.texture("ground-layers", groundLayerSize, groundLayerSize, () => layers);
    yield "ground texture";
  }
  if (ground && chalkCountry(self.map) && !self.textures.has("chalk-diffuse")) {
    const chalk = yield* earthPixelsWork(512, true);
    self.texture("chalk-diffuse", 512, 512, () => chalk.diffuse);
    yield "ground texture";
  }
}

// Textures a battle can first need when buildings break (each costs a
// 100+ ms bake on the main thread). Only maps with kit-built architecture.
export function* prepareBreakageSurfaces(self: Renderer): Work {
  const objects = Object.values(self.map.destruction?.objects ?? {});
  if (!objects.some((object) => object.original.architecture)) return;
  const kinds: (SurfaceKind | ArchitecturalTexture)[] = [
    "plaster",
    "floorboards",
    "wood",
    ...architecturalTextures.filter((kind) => self.map.fort || !kind.startsWith("fort-")),
  ];
  for (const kind of kinds)
    if (!self.textures.has(`${kind}-diffuse`)) {
      yield* self.prepareSurface(kind);
      yield "surfaces";
    }
}

// Uploads the surfaces the worker baked during the terrain steps, one per
// step. Yielding the promise makes runSliced wait for the rest without
// holding the page; finish() runs straight on and bakes what is missing.
export function* collectBakedSurfaces(self: Renderer): Work {
  const baker = self.surfaceBaker;
  if (!baker) return;
  const kinds = battlefieldSurfaces(!!self.map.fort);
  const waiting = baker.ready([...kinds, "model-atlas", "vehicle-plate", "prop-detail", "foliage", "cloak-wool", "cloak-canvas"]);
  if (waiting) yield waiting;
  for (const kind of kinds) {
    const set = baker.take(kind);
    if (!set || self.textures.has(`${kind}-diffuse`)) continue;
    const size = surfaceSize(kind);
    for (const channel of ["diffuse", "normal", "gloss"] as const) {
      self.texture(`${kind}-${channel}`, size, size, () => set[channel]);
      yield "surfaces";
    }
  }
  const atlas = baker.take("model-atlas");
  if (atlas) installModelAtlas(self, atlas);
  const plate = baker.take("vehicle-plate");
  if (plate) installVehiclePlate(self, plate);
  for (const cloth of ["wool", "canvas"] as const) {
    const cloak = baker.take(`cloak-${cloth}`);
    if (cloak) installCloakCloth(self, cloth, cloak);
  }
  const detail = baker.take("prop-detail");
  if (detail) propDetailTexture(self, detail.diffuse);
}

export function surfaceMaterial(self: Renderer, kind: SurfaceKind | ArchitecturalTexture, tint: string) {
  // Linen that a mission is to burn has a material of its own (src/render/airship-burning.ts).
  const hers = !!self.map.mission?.burns,
    burns = kind === "fabric" && hers,
    // And her iron one that an aeroplane can tear a hole in (src/render/airship-crash.ts).
    torn = kind === "iron" && hers,
    family = `surface-${kind}${burns ? "-burns" : torn ? "-torn" : ""}`,
    key = `${family}-${tint}`;
  if (!self.materials.has(key)) {
    const make = (dye: string) => {
      const made = buildSurfaceMaterial(self, kind, dye);
      if (burns) airshipKit().burnable(self, made);
      if (torn) airshipKit().tears(self, made);
      return made;
    };
    const m = make(tint);
    // Tints of one textured surface fold into one vertex-coloured batch
    // material (src/engine/render/tint-folding.ts); the ground has its own shader and stays.
    if (kind !== "mud") self.tintFolding?.register(m, family, color(tint), () => make("#ffffff"));
    self.materials.set(key, m);
  }
  return self.materials.get(key)!;
}

function buildSurfaceMaterial(self: Renderer, kind: SurfaceKind | ArchitecturalTexture, tint: string) {
  const ground = kind === "mud";
  const architectural = architecturalTextures.includes(kind as ArchitecturalTexture);
  // Shared 1.6 m architectural tiles (512 px) need no per-house large textures.
  const size = ground ? 1024 : architectural ? architectureSize : 512;
  if (!self.textures.has(`${kind}-diffuse`)) finish(self.prepareSurface(kind));
  const m = new pc.StandardMaterial();
  m.diffuse = color(tint);
  m.diffuseMap = self.textures.get(`${kind}-diffuse`)!;
  // Authored color texels are sRGB; decode both terrain layers in hardware.
  // Normal/roughness textures remain linear data.
  if (ground || kind === "plaster" || kind === "wood" || kind === "floorboards" || architectural) m.diffuseMap.srgb = true;
  m.normalMap = self.textures.get(`${kind}-normal`)!;
  m.bumpiness = ground ? 0.4 : kind === "wood" || kind === "floorboards" ? 0.35 : 0.7;
  m.glossMap = self.textures.get(`${kind}-gloss`)!;
  m.glossMapChannel = "r";
  // Broad soil highlights must not bleach an entire bank as its normal
  // turns toward the sun. Separate puddles retain their glossy water finish.
  m.gloss = kind === "glass" ? 0.92 : ground ? 0.35 : kind === "bark" ? 0.18 : kind === "floorboards" ? 0.25 : 0.6;
  m.specular = color(ground ? "#343b30" : kind === "glass" ? "#4d565a" : "#252728");
  if (ground) {
    for (const channel of ["diffuse", "normal", "gloss"] as const) {
      m[`${channel}MapTiling`].set(3 / self.map.width, 3 / self.map.depth);
      // PlayCanvas counts V from the top (1 - tiling - offset), so a plain 0.5
      // would lay the whole atlas, roads and all, one 3 m tile too far south.
      m[`${channel}MapOffset`].set(0.5, 0.5 - 3 / self.map.depth);
    }
    const earthDiffuse = self.textures.get("earth-diffuse")!;
    earthDiffuse.srgb = true;
    m.setParameter("earthDiffuse", earthDiffuse);
    m.setParameter("earthNormal", self.textures.get("earth-normal")!);
    const cutDiffuse = self.textures.get("cut-earth-diffuse")!;
    cutDiffuse.srgb = true;
    m.setParameter("cutDiffuse", cutDiffuse);
    m.setParameter("cutNormal", self.textures.get("cut-earth-normal")!);
    // Chalk downland: cut faces below the topsoil are white chalk.
    const chalky = chalkCountry(self.map);
    const chalkDiffuse = chalky ? self.textures.get("chalk-diffuse")! : earthDiffuse;
    chalkDiffuse.srgb = true;
    m.setParameter("chalkDiffuse", chalkDiffuse);
    m.setParameter("chalkLine", chalky ? (self.map.terrain?.bankHeight ?? 0) - 0.45 : -1e4);
    m.setParameter("cutTint", gallipoliDressed(self.map) ? gallipoliCutTint : [1, 1, 1]);
    m.setParameter("freshCraters[0]", self.freshCraterUniform);
    m.setParameter("groundLayerMap", self.textures.get("ground-layers") ?? earthDiffuse);
    self.setEarthDetailRange(m);
    m.setParameter("cloud_map", self.cloudTexture());
    setMaterialChunk(m, "diffusePS", earthDiffusePS);
    setMaterialChunk(m, "glossPS", earthGlossPS);
    setMaterialChunk(m, "normalMapPS", earthNormalPS);
  }
  m.update();
  return m;
}

// Smoke and dust are drawn unlit. At night that would make them glow, so
// unless a cloud is itself a light (`glow`), it is dimmed to the dark.
export function dustMaterial(self: Renderer, hex: string, glow = false) {
  const m = new pc.StandardMaterial();
  m.diffuse = color("#000000");
  m.emissive = color(hex);
  if (nightField(self.map) && !glow) m.emissiveIntensity = 0.14;
  const texture = self.texture("dust", 128, 128, () => dustPixels(), false);
  m.emissiveMap = texture;
  m.opacityMap = texture;
  m.opacityMapChannel = "a";
  m.blendType = pc.BLEND_NORMAL;
  m.depthWrite = false;
  m.cull = pc.CULLFACE_NONE;
  m.useLighting = false;
  m.opacity = 0;
  m.update();
  return m;
}

export function faceCamera(self: Renderer, entity: pc.Entity, roll = 0) {
  entity.setRotation(self.camera.getRotation());
  entity.rotateLocal(90, 0, 0);
  entity.rotateLocal(0, roll, 0);
}

// The shared close-up weathering tile for flat-colour materials
// (src/engine/render/prop-detail.ts): from the worker when it baked it, else drawn here.
export function propDetailTexture(self: Renderer, pixels?: Uint8Array) {
  self.textures ??= new Map();
  let texture = self.textures.get("prop-detail");
  if (!texture) {
    texture = new pc.Texture(self.app.graphicsDevice, {
      name: "prop detail",
      width: propDetailSize,
      height: propDetailSize,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      anisotropy: 4,
      addressU: pc.ADDRESS_REPEAT,
      addressV: pc.ADDRESS_REPEAT,
    });
    (texture.lock() as Uint8Array).set(pixels ?? propDetailPixels());
    texture.unlock();
    self.textures.set("prop-detail", texture);
  }
  return texture;
}

// Grain, grime and rain streaks faded in within a few metres (src/engine/render/prop-detail.ts),
// on a flat or vertex-coloured material with no diffuse map.
export function layPropDetail(self: Renderer, m: pc.StandardMaterial) {
  if (!self.app.graphicsDevice) return;
  m.setParameter("prop_detail", propDetailTexture(self));
  setMaterialChunk(m, "diffusePS", propDetailDiffusePS);
}

function flatMaterial(self: Renderer, c: string) {
  const m = new pc.StandardMaterial();
  m.diffuse = color(c);
  m.gloss = 0.1;
  layPropDetail(self, m);
  m.update();
  return m;
}

export function material(self: Renderer, c: string) {
  if (!self.materials.has(c)) {
    const m = flatMaterial(self, c);
    // Every flat colour folds into one vertex-coloured batch material (src/engine/render/tint-folding.ts).
    self.tintFolding?.register(m, "flat", color(c), () => flatMaterial(self, "#ffffff"));
    self.materials.set(c, m);
  }
  return self.materials.get(c)!;
}

// Line strands (wire, cable): lit like material(c), with alpha-to-coverage
// from their apparent thickness (src/engine/render/wire-lines.ts).
export function wireMaterial(self: Renderer, c: string) {
  const key = `wire:${c}`;
  if (!self.materials.has(key)) {
    const m = self.material(c).clone();
    m.alphaToCoverage = true;
    setMaterialChunk(m, "opacityPS", wireOpacityPS);
    m.update();
    self.materials.set(key, m);
  }
  return self.materials.get(key)!;
}

export function cube(
  self: Renderer,
  name: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  c: string,
  solid = false,
  parent?: pc.Entity,
  rotationZ = 0,
) {
  const e = new pc.Entity(name);
  e.addComponent("render", {
    type: "box",
    material: self.map.terrain && ["wood", "wood post", "duckboard"].includes(name) ? self.surfaceMaterial("wood", c) : self.material(c),
    castShadows: true,
    receiveShadows: true,
    batchGroupId: self.batchGroup,
  });
  e.setLocalPosition(x, y, z);
  e.setLocalScale(w, h, d);
  e.setLocalEulerAngles(0, 0, rotationZ);
  (parent ?? self.worldParent ?? self.app.root).addChild(e);
  if (solid) {
    e.addComponent("collision", {
      type: "box",
      halfExtents: new pc.Vec3(w / 2, h / 2, d / 2),
    });
    e.addComponent("rigidbody", { type: "static", friction: 0 });
  }
  return e;
}

// Every leaf on the map (src/foliage.ts): cut-out sprays coloured by their
// vertices. No blending, so they sort, batch and cast shadows like solid parts.
export function foliageMaterial(self: Renderer) {
  let m = self.materials.get("foliage") as pc.StandardMaterial | undefined;
  if (!m) {
    const map = self.texture(
      "foliage",
      foliageSize,
      foliageSize,
      () => self.surfaceBaker?.take("foliage")?.diffuse ?? foliagePixels(),
      false,
    );
    map.srgb = true;
    m = new pc.StandardMaterial();
    m.diffuseMap = map;
    m.diffuseVertexColor = true;
    m.opacityMap = map;
    m.opacityMapChannel = "a";
    m.alphaTest = foliageCut;
    m.cull = pc.CULLFACE_NONE;
    m.gloss = 0.22;
    m.specular = color("#1c1f18");
    m.update();
    self.materials.set("foliage", m);
  }
  return m;
}

export function forestPart(
  self: Renderer,
  name: string,
  shape: ForestShape | FoliageShape,
  variant: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tint: string,
  parent: pc.Entity,
) {
  const entity = self.cube(name, x, y, z, w, h, d, tint, false, parent);
  const leaves = foliageShapes.has(shape);
  // Leaves carry their colour in the mesh, so every crown shares one material.
  const key = `forest-${shape}-${variant % 4}` + (leaves ? tint : "");
  // Standing plants sway in the map's wind (src/wind.ts); ground litter does not.
  const sway = forestSway[shape];
  if (!self.kitMeshes.has(key)) {
    const leafy = leaves ? foliageGeometry(shape as FoliageShape, variant, tint) : undefined,
      data = leafy ?? forestGeometry(shape as ForestShape, variant),
      mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setUvs(0, data.uvs);
    mesh.setIndices(data.indices);
    if (data.colors) mesh.setColors(data.colors);
    if (!leafy) mesh.setVertexStream(pc.SEMANTIC_TANGENT, pc.calculateTangents(data.positions, data.normals, data.uvs, data.indices), 4);
    if (sway) mesh.setVertexStream(windSemantic, rootedSway(data.positions, sway === "tree" ? 0 : 1), 4);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    mesh.incRefCount();
    self.kitMeshes.set(key, mesh);
  }
  const bark = barkShapes.has(shape);
  const base = bark ? self.surfaceMaterial("bark", tint) : leaves ? foliageMaterial(self) : self.material(tint);
  const swayed = sway && self.windMaterial(base, sway, leaves ? "leaves" : (bark ? "bark:" : "") + tint);
  // Dark roots and pale splinters are in the vertices.
  if (swayed && bark && !swayed.diffuseVertexColor) {
    swayed.diffuseVertexColor = true;
    swayed.update();
  }
  // Trunks and limbs are two browns of one bark, so a cell of forest folds
  // them into one batch (tint-folding.ts, cascade-merge.ts).
  if (swayed && bark && sway === "tree")
    self.tintFolding?.register(swayed, "wind-bark", color(tint), () => swaying(buildSurfaceMaterial(self, "bark", "#ffffff"), sway));
  entity.render!.meshInstances = [new pc.MeshInstance(self.kitMeshes.get(key)!, swayed ?? base, entity)];
  // Twigs are thinner than a far-cascade texel (src/detail-budget.ts).
  if (nearShadowForest.has(shape)) entity.render!.shadowCascadeMask = nearCascades;
  return entity;
}

// Once a frame: every swaying material reads these from the device scope.
export function setWindUniforms(self: Renderer, seconds: number) {
  const wind = self.wind,
    scope = self.app.graphicsDevice.scope;
  self.windState[0] = wind.dir.x;
  self.windState[1] = wind.dir.z;
  // Wrapped so the shader's sines keep their precision in a long match.
  self.windState[2] = seconds % 3600;
  self.windState[3] = wind.strength;
  self.windGust[0] = wind.gust;
  scope.resolve("wind_state").setValue(self.windState);
  scope.resolve("wind_gust").setValue(self.windGust);
  // Line strands' apparent thickness, from last frame's camera.
  const camera = self.camera?.camera,
    eye = self.camera?.getPosition();
  if (camera && eye) {
    const v = self.wireView,
      height = self.app.graphicsDevice.height;
    v[0] = eye.x;
    v[1] = eye.y;
    v[2] = eye.z;
    v[3] = wireRules.thickness * pixelsPerMetre(camera.fov, height);
    scope.resolve("wire_view").setValue(v);
    self.propEye[0] = eye.x;
    self.propEye[1] = eye.y;
    self.propEye[2] = eye.z;
    scope.resolve("prop_eye").setValue(self.propEye);
  }
}

// A copy of a material whose vertices bend with the wind. The mesh must carry
// the sway stream (src/wind.ts); the cost is a few vertex instructions.
export function windMaterial(self: Renderer, base: pc.StandardMaterial, kind: SwayKind, key: string) {
  const cacheKey = `wind:${kind}:${key}`;
  if (!self.materials.has(cacheKey)) self.materials.set(cacheKey, swaying(base.clone(), kind));
  return self.materials.get(cacheKey)! as pc.StandardMaterial;
}

function swaying(m: pc.StandardMaterial, kind: SwayKind) {
  const amp = swayKinds[kind];
  m.setAttribute("wind_sway", windSemantic);
  setMaterialChunk(m, "transformVS", windTransformVS);
  m.setParameter("wind_amp", [amp.bend, amp.flutter, amp.cloth]);
  m.update();
  return m;
}

// Unit sphere, cone or box like the engine's primitives, with the sway stream.
export function windPrimitive(self: Renderer, type: "sphere" | "cone" | "box", base: number, flutter: number) {
  const key = `wind-${type}-${base}-${flutter}`;
  if (!self.kitMeshes.has(key)) {
    const geometry = type === "sphere" ? new pc.SphereGeometry() : type === "cone" ? new pc.ConeGeometry() : new pc.BoxGeometry();
    // Built stream by stream: Mesh.fromGeometry uploads a finished vertex
    // buffer, and a stream added to it afterwards is silently dropped.
    const mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(geometry.positions!);
    mesh.setNormals(geometry.normals!);
    mesh.setUvs(0, geometry.uvs!);
    mesh.setIndices(geometry.indices!);
    mesh.setVertexStream(windSemantic, centredSway(geometry.positions!, base, flutter), 4);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    mesh.incRefCount();
    self.kitMeshes.set(key, mesh);
  }
  return self.kitMeshes.get(key)!;
}

// Swap a plant primitive's mesh for its swaying twin, keeping its batch.
export function swayPrimitive(
  self: Renderer,
  e: pc.Entity,
  type: "sphere" | "cone" | "box",
  kind: SwayKind,
  base: number,
  flutter: number,
  tint: string,
) {
  if (!e.render || !self.app.graphicsDevice) return e;
  e.render.meshInstances = [
    new pc.MeshInstance(self.windPrimitive(type, base, flutter), self.windMaterial(self.material(tint), kind, tint), e),
  ];
  return e;
}

// The cloth on a flag pole: swaying outdoors, still in the fort.
export function flagMaterial(self: Renderer, tint: string) {
  const wind = self.wind;
  return wind.strength > 0 ? self.windMaterial(self.material(tint), "flag", tint) : self.material(tint);
}

export function flagMesh(self: Renderer, length: number, height: number, droop = flagDroop(self.wind)) {
  const cloth = flagCloth(length, height, droop),
    mesh = new pc.Mesh(self.app.graphicsDevice);
  mesh.setPositions(cloth.positions);
  mesh.setNormals(cloth.normals);
  mesh.setVertexStream(windSemantic, clothSway(cloth.positions, length), 4);
  mesh.setIndices(cloth.indices);
  mesh.update(pc.PRIMITIVE_TRIANGLES);
  return mesh;
}

export function modelMesh(
  self: Renderer,
  key: string,
  build: () => { positions: number[]; normals: number[]; indices: number[]; uvs: number[]; colors?: number[] },
  vehicle = false,
) {
  self.kitMeshes ??= new Map();
  if (!self.kitMeshes.has(key)) {
    const data = build(),
      mesh = new pc.Mesh(self.app.graphicsDevice);
    mesh.setPositions(data.positions);
    mesh.setNormals(data.normals);
    mesh.setUvs(0, data.uvs);
    mesh.setIndices(data.indices);
    if (data.colors) mesh.setColors(data.colors);
    if (vehicle) mesh.setUvs(1, vehicleUv1(data.positions, data.normals));
    mesh.setVertexStream(
      pc.SEMANTIC_TANGENT,
      pc.calculateTangents(data.positions, data.normals, data.uvs, data.indices).map((v) => (Number.isFinite(v) ? v : 0)),
      4,
    );
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    mesh.incRefCount();
    self.kitMeshes.set(key, mesh);
  }
  return self.kitMeshes.get(key)!;
}

// The soldiers' material atlas (src/model-surfaces.ts) as three textures:
// from the worker when it baked one, else the page's shared copy.
export function installModelAtlas(self: Renderer, maps?: SurfaceSet) {
  self.textures ??= new Map();
  if (self.textures.has("model-atlas-diffuse")) return;
  const data = maps ?? sharedModelAtlas();
  for (const channel of ["diffuse", "normal", "gloss"] as const) {
    const texture = new pc.Texture(self.app.graphicsDevice, {
      name: `soldier ${channel}`,
      width: modelAtlasSize.width,
      height: modelAtlasSize.height,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      anisotropy: 4,
      addressU: pc.ADDRESS_CLAMP_TO_EDGE,
      addressV: pc.ADDRESS_CLAMP_TO_EDGE,
    });
    (texture.lock() as Uint8Array).set(data[channel]);
    texture.unlock();
    self.textures.set(`model-atlas-${channel}`, texture);
  }
}

/** The atlas for a model with a shader of its own (the riders of src/cavalry). */
export function modelAtlas(self: Renderer) {
  installModelAtlas(self);
  const [diffuse, normal, gloss] = ["diffuse", "normal", "gloss"].map((channel) => self.textures.get(`model-atlas-${channel}`)!);
  return { diffuse, normal, gloss };
}

const instanceSemantics = [pc.SEMANTIC_ATTR11, pc.SEMANTIC_ATTR12, pc.SEMANTIC_ATTR14, pc.SEMANTIC_ATTR15];
export function modelMaterial(self: Renderer, tint: string, merged = false, shaded = false) {
  installModelAtlas(self);
  // `shaded` meshes carry their own shadows and stains in the vertex colours.
  const key = merged ? "soldier-kit-textured" : `model-material-${shaded ? "shaded-" : ""}${tint}`;
  if (!self.materials.has(key)) {
    const material = new pc.StandardMaterial();
    material.diffuse = color(tint);
    material.diffuseVertexColor = merged || shaded;
    material.diffuseMap = self.textures.get("model-atlas-diffuse")!;
    material.normalMap = self.textures.get("model-atlas-normal")!;
    material.bumpiness = 0.45;
    material.glossMap = self.textures.get("model-atlas-gloss")!;
    material.glossMapChannel = "r";
    material.gloss = 0.7;
    material.specular = color("#45473e");
    // Soil on hems, cuffs and boots (the atlas alpha) and dust on every
    // upward face, in this map's own earth (src/model-wear.ts).
    const wear = modelWear(self.map);
    material.setParameter("wearSoil", wear.soil);
    material.setParameter("wearDust", wear.dust);
    material.setParameter("wearAmount", [wear.soilAmount, wear.dustAmount]);
    setMaterialChunk(material, "diffusePS", modelWearDiffusePS);
    // The torso mesh carries the head, which turns on the neck.
    if (merged) {
      material.setParameter("head_turn", [0, 0, 0, 1]);
      setMaterialChunk(material, "transformInstancingVS", headTurnInstancingVS);
      // The engine only wires up these streams for its own instancing chunk.
      instanceSemantics.forEach((semantic, i) => material!.setAttribute(`instance_line${i + 1}`, semantic));
      setMaterialChunk(material, "transformVS", headTurnTransformVS);
      setMaterialChunk(material, "normalVS", headTurnNormalVS);
    }
    material.update();
    self.materials.set(key, material);
  }
  return self.materials.get(key)!;
}

// The vehicle plate's two textures (src/vehicle-surfaces.ts): from the
// worker when it baked them, else drawn here.
export function installVehiclePlate(self: Renderer, maps?: SurfaceSet) {
  self.textures ??= new Map();
  if (self.textures.has("vehicle-plate-detail")) return;
  const data = maps ? { detail: maps.diffuse, normal: maps.normal } : vehiclePlatePixels();
  for (const channel of ["detail", "normal"] as const) {
    const texture = new pc.Texture(self.app.graphicsDevice, {
      name: `vehicle plate ${channel}`,
      width: vehiclePlateSize,
      height: vehiclePlateSize,
      format: pc.PIXELFORMAT_RGBA8,
      mipmaps: true,
      minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
      magFilter: pc.FILTER_LINEAR,
      anisotropy: 4,
      addressU: pc.ADDRESS_REPEAT,
      addressV: pc.ADDRESS_REPEAT,
    });
    (texture.lock() as Uint8Array).set(data[channel]);
    texture.unlock();
    self.textures.set(`vehicle-plate-${channel}`, texture);
  }
}

// Lays the vehicle plate (chips, rust runs, grease) over a material through
// the mesh's second UVs (vehicleUv1). `wear` is [chips, rust].
function layVehiclePlate(self: Renderer, material: pc.StandardMaterial, wear: [number, number]) {
  installVehiclePlate(self);
  material.diffuseDetailMap = self.textures.get("vehicle-plate-detail")!;
  material.diffuseDetailMapUv = 1;
  if (material.normalMap) {
    material.normalDetailMap = self.textures.get("vehicle-plate-normal")!;
    material.normalDetailMapUv = 1;
    material.normalDetailMapBumpiness = 1;
  }
  material.setParameter("vehicleWear", wear);
  setMaterialChunk(material, "diffusePS", vehicleWearChunk(modelWearDiffusePS));
}

// Tanks, cars and sidecars: the soldiers' merged atlas material with the
// vehicle plate laid over it.
export function vehicleMaterial(self: Renderer) {
  let material = self.materials.get("vehicle-plate") as pc.StandardMaterial | undefined;
  if (!material) {
    material = (modelMaterial(self, "#ffffff", true) as pc.StandardMaterial).clone();
    // The atlas relief is cut for soldier-sized parts and stretches across
    // whole plates; the vehicle plate's own relief carries the surface.
    material.bumpiness = 0.15;
    layVehiclePlate(self, material, [0.9, 0.75]);
    material.update();
    self.materials.set("vehicle-plate", material);
  }
  return material;
}

// Painted field-gun steel: flat colour, so the plate alone with no soil or dust.
export function paintVehiclePlate(self: Renderer, material: pc.StandardMaterial) {
  material.setParameter("wearSoil", [0, 0, 0]);
  material.setParameter("wearDust", [0, 0, 0]);
  material.setParameter("wearAmount", [0, 0]);
  layVehiclePlate(self, material, [0.8, 0.6]);
}

export function gripHand(self: Renderer, name: string, parent: pc.Entity, side: "left" | "right") {
  const e = self.cube(name, 0, 0, 0, 1, 1, 1, "#bba185", false, parent);
  if (!self.app.graphicsDevice || !e.render) return e;
  for (const detail of ["world", "far"] as const) self.modelMesh(`hand-${side}-${detail}`, () => gripHandGeometry(side, detail));
  e.render.meshInstances = [new pc.MeshInstance(self.kitMeshes.get(`hand-${side}-world`)!, self.modelMaterial("#bba185"), e)];
  e.tags.add(`model-near:hand-${side}-world`, `model-far:hand-${side}-far`, `hand-side:${side}`);
  return e;
}

// Up from the chest over the face as it goes on; gone while it is off.
export function poseGasMask(self: Renderer, rig: SoldierRig, on: number) {
  if (!rig.gasMask || rig.maskShown === on) return;
  rig.maskShown = on;
  const scale = on > 0 ? 0.75 + 0.25 * on : 0;
  rig.gasMask.setLocalScale(scale, scale, scale);
  rig.gasMask.setLocalPosition(0, -0.4 * (1 - on), -0.1 * (1 - on));
}

export function createGasView(self: Renderer) {
  const root = self.joint("gas", self.mapRoot);
  return new GasView({
    map: self.map,
    billboards: (name, capacity, hex, opacity) => self.billboards(name, root, capacity, hex, opacity),
    begin: (batch) => self.beginBillboards(batch),
    end: (batch) => self.endBillboards(batch as { buffer: BillboardBuffer; mesh: pc.Mesh }),
    enable: (on) => {
      if (root.enabled !== on) root.enabled = on;
    },
  });
}

export function applyModelDetail(self: Renderer, p: Soldier, rig: SoldierRig) {
  // Measured as seen: through a scope or zoomed sights a man looks closer.
  const distance = self.people[p.id].getPosition().distance(self.camera.getPosition()) * viewDistanceScale(self.camera.camera?.fov ?? 70);
  const far = p.id !== self.localPlayerId && distance > (rig.farDetail ? modelDetailRules.leave : modelDetailRules.enter);
  setModelDetail(self, rig, far);
}

/** Dress him in the fine or the plain model of his trunk, head and kit. */
export function setModelDetail(self: Renderer, rig: SoldierRig, far: boolean) {
  if (rig.farDetail === far) return;
  rig.farDetail = far;
  // This single torso/head/equipment mesh is deliberately outside actor
  // batches: swapping a batched source would leave the copied batch stale,
  // or force a whole-roster rebuild on every distance transition.
  const prefix = far ? "model-far:" : "model-near:";
  const tag = rig.upper.tags.list().find((t) => t.startsWith(prefix));
  if (rig.upper.render?.batchGroupId === -1 && tag) rig.upper.render.meshInstances[0].mesh = self.kitMeshes.get(tag.slice(prefix.length))!;
}

export function organic(
  self: Renderer,
  name: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tint: string,
  parent: pc.Entity,
  shape: CharacterShape = "soft",
  surface?: ModelSurface,
  coarse = false,
) {
  const entity = self.cube(name, x, y, z, w, h, d, tint, false, parent);
  if (self.app.graphicsDevice && entity.render) {
    self.kitMeshes ??= new Map();
    // Small kit (pouches, buttons, brows) reads as round with half the sides.
    const key = `organic-${shape}${surface ? `-${surface}` : ""}${coarse ? "-coarse" : ""}`;
    for (const detail of ["near", "far"] as const) {
      const meshKey = `${key}-${detail}`;
      self.modelMesh(meshKey, () => {
        const data = characterGeometry(shape, surface ? (detail === "near" ? (coarse ? 8 : 16) : 6) : 10);
        if (surface) data.uvs = data.uvs.flatMap((_, i, a) => (i % 2 ? [] : modelUV(a[i], a[i + 1], surface)));
        // Baked shade (eye sockets, helmet insides) for the merged torso
        // mesh only: batched limbs keep one vertex format. Alpha leaves out hair.
        const colors =
          shadedFigureShapes.has(shape) && data.shade ? data.shade.flatMap((v, i) => [v, v, v, 1 - (data.hair?.[i] ?? 0)]) : undefined;
        return { ...data, colors };
      });
    }
    entity.render.meshInstances = [
      new pc.MeshInstance(self.kitMeshes.get(`${key}-near`)!, surface ? self.modelMaterial(tint) : self.material(tint), entity),
    ];
    entity.tags.add(`model-near:${key}-near`, `model-far:${key}-far`);
  }
  return entity;
}

// Weapon materials (src/weapon-surfaces.ts): oiled walnut, blued steel,
// bare worn steel, and "dark" (the blued maps, blacker and duller). One
// material per tint, shared by every weapon in the view and the world.
export function weaponMaterial(self: Renderer, tint: string, base: string) {
  const materialKey = `rifle-material-${tint}`;
  const material = new pc.StandardMaterial();
  material.diffuse = color(base);
  const look = weaponLooks[tint] ?? weaponLooks.steel;
  material.gloss = look.gloss;
  material.specular = color(look.specular);
  if (self.app.graphicsDevice) {
    const kind: WeaponSurface = tint === "walnut" ? "walnut" : tint === "brass" ? "brass" : tint === "edge" ? "edge" : "steel";
    const maps = self.weaponMaps.get(kind) ?? installWeaponMaps(self, kind);
    material.diffuseMap = maps.diffuse;
    material.normalMap = maps.normal;
    // Gloss rides in the normal map's alpha: one texture fewer per surface.
    material.glossMap = maps.normal;
    material.glossMapChannel = "a";
    material.bumpiness = look.bump;
    const [r, g, b] = look.tint ?? [1, 1, 1];
    material.diffuse = new pc.Color(look.shade * r, look.shade * g, look.shade * b);
  }
  material.update();
  self.materials.set(materialKey, material);
  self.weaponTints.set(material, color(base));
  return material;
}

// A weapon surface's two textures. The worker's bake when it has one;
// while it is still baking a tiny stand-in drawn here, which the end of the
// build swaps for the full size in place (collectBakedWeapons); with no
// worker at all (tests, tools) the page draws it at weaponSurfaceSize.
export function installWeaponMaps(self: Renderer, kind: WeaponSurface, baked?: WeaponSurfaceSet, bakedSize = 0) {
  const sizes = self.weaponBakeSizes;
  const baker = self.surfaceBaker;
  if (!baked && sizes && baker) {
    baked = baker.take(weaponBake(kind, sizes[kind]));
    bakedSize = sizes[kind];
  }
  const size = baked ? bakedSize : sizes && baker ? 16 : weaponSurfaceSize;
  const data = baked ?? weaponSurfaceMaps(kind, size);
  let maps = self.weaponMaps.get(kind);
  if (!maps) {
    maps = {} as Record<"diffuse" | "normal", pc.Texture>;
    for (const channel of ["diffuse", "normal"] as const) {
      const texture = new pc.Texture(self.app.graphicsDevice, {
        name: `weapon ${kind} ${channel}`,
        width: size,
        height: size,
        format: channel === "diffuse" ? pc.PIXELFORMAT_SRGBA8 : pc.PIXELFORMAT_RGBA8,
        mipmaps: true,
        minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
        magFilter: pc.FILTER_LINEAR,
        addressU: pc.ADDRESS_REPEAT,
        addressV: pc.ADDRESS_REPEAT,
        anisotropy: 8,
      });
      self.textures.set(`weapon-${kind}-${channel}`, texture);
      maps[channel] = texture;
    }
    self.weaponMaps.set(kind, maps);
  }
  for (const channel of ["diffuse", "normal"] as const) {
    const texture = maps[channel];
    if (texture.width !== size) texture.resize(size, size);
    (texture.lock() as Uint8Array).set(data[channel]);
    texture.unlock();
  }
  return maps;
}

// The end of the build: waits for the worker's full-size weapon surfaces and
// puts them into the textures every weapon material already uses.
export function* collectBakedWeapons(self: Renderer): Work {
  const baker = self.surfaceBaker,
    sizes = self.weaponBakeSizes;
  if (!baker || !sizes) return;
  const waiting = baker.ready(weaponSurfaces.map((kind) => weaponBake(kind, sizes[kind])));
  if (waiting) yield waiting;
  for (const kind of weaponSurfaces) {
    const set = baker.take(weaponBake(kind, sizes[kind]));
    // A worker that failed leaves the stand-ins: the page draws them after all.
    if (set) installWeaponMaps(self, kind, set, sizes[kind]);
    else if (self.weaponMaps.get(kind)?.diffuse.width === 16) installWeaponMaps(self, kind, weaponSurfaceMaps(kind), weaponSurfaceSize);
    else continue;
    yield "surfaces";
  }
}

export function riflePart(
  self: Renderer,
  name: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  tint: string,
  parent: pc.Entity,
  shape: RifleShape,
) {
  const base =
    tint === "walnut" ? "#5e3b22" : tint === "edge" ? "#6f716e" : tint === "dark" ? "#131517" : tint === "brass" ? "#a07a3c" : "#2c2f33";
  const entity = self.cube(name, x, y, z, w, h, d, base, false, parent);
  if (!self.app.graphicsDevice || !entity.render) return entity;
  self.modelMesh(`rifle-${shape}-world`, () => rifleGeometry(shape, "world"));
  // Half the sides, for the stand-ins' bake (src/detail-budget.ts).
  self.modelMesh(`rifle-${shape}-far`, () => rifleGeometry(shape, "far"));
  entity.tags.add(`rifle-shape:${shape}`, `rifle-tint:${tint}`, `model-far:rifle-${shape}-far`);
  const materialKey = `rifle-material-${tint}`;
  let material = self.materials.get(materialKey);
  if (!material) material = self.weaponMaterial(tint, base);
  entity.render.meshInstances = [new pc.MeshInstance(self.kitMeshes.get(`rifle-${shape}-world`)!, material, entity)];
  return entity;
}

export function scatterMaterial(self: Renderer) {
  let m = self.materials.get("ground scatter");
  if (!m) {
    const material = new pc.StandardMaterial();
    material.diffuseVertexColor = true;
    material.gloss = 0.12;
    material.cull = pc.CULLFACE_NONE;
    material.update();
    self.materials.set("ground scatter", (m = material));
  }
  return m;
}
