import * as pc from "playcanvas";
import { drawQuads, FxQuads } from "./engine/render/fx-quads";
import { backdropBoxMesh } from "./backdrop";
import { duckboards } from "./duckboards";
import { groundHeight, type MapDefinition } from "./map";
import { floodDepth } from "./standing-water";
import type { Crater } from "./destruction";
import { duckboardTracks, floatingAt, floatingDebris, trackSurface, type FloatingPiece } from "./ypres-dressing";
import {
  freshPondLevel,
  freshPondRules,
  measureFreshPond,
  floodStrips,
  measurePond,
  pondHolds,
  pondLevel,
  puddleMaskPixels,
  puddleThreshold,
  rainAtlasPixels,
  rainDirection,
  rainDropCount,
  rainDrops,
  rainPonds,
  rainRippleNormals,
  trenchFloorWeight,
  trenchWaterLevel,
  type FloodStrip,
  type RainDrop,
  type RainPond,
} from "./weather";

type Quality = keyof typeof rainDropCount;
const boardKey = (x: number, z: number) => `${Math.round(x * 2)}:${Math.round(z * 2)}`;
type Splash = { x: number; y: number; z: number; age: number; life: number; size: number; water: boolean; board: boolean };
type Ring = { x: number; y: number; z: number; age: number; life: number; size: number };
// The trench floor's water is drawn on a grid this fine, so each vertex can
// carry how much of the floor's water stands there (trenchFloorWeight).
export const trenchGridStep = 0.5;
// Work done each frame once shells reshape the ground: trench-water vertices
// re-weighed, ponds tested, and at most one pond measured again.
export const waterRecheck = { vertices: 2500, tests: 12, measures: 1 } as const;
const inStrip = (x: number, z: number, s: FloodStrip) => x >= s.x0 && x <= s.x1 && z >= s.z0 && z <= s.z1;

const forward = new pc.Vec3();
const splashCount = { low: 60, medium: 140, high: 200 } as const;
// Rings spreading where drops land on standing water (shell holes, flooded
// trench floors), round the viewer. Flat quads in the same mesh as the drops.
export const ringCount = { low: 24, medium: 56, high: 80 } as const;

// Rain over the viewer and the water it raises (src/weather.ts): drops and
// splashes as quads in one dynamic mesh (one draw), the shell holes' water
// as one mesh whose levels rise, and the trench floors' water as one sheet
// whose pools spread. Nothing here is per drop or per pond on the GPU side.
// The water follows the ground as shells reshape it: a pond whose bank or
// floor is blown away is measured again (or drains), and the trench floor's
// sheet thins out over every hole blown into it, so no water hangs in the air.
export class RainView {
  readonly root: pc.Entity;
  private quads: FxQuads;
  private mesh: pc.Mesh;
  private drops: RainDrop[] = [];
  private splashes: Splash[] = [];
  private rings: Ring[] = [];
  // Plank tops (trench duckboards and Ypres tracks) on a half-metre grid.
  private boards = new Map<string, number>();
  private tracks: (x: number, z: number) => number | undefined;
  private floating:
    | {
        mesh: pc.Mesh;
        pieces: FloatingPiece[];
        local: { positions: number[]; normals: number[] }[];
        positions: Float32Array;
        normals: Float32Array;
        drawnAt: number;
      }
    | undefined;
  private seconds = 0;
  private ponds: { mesh: pc.Mesh; positions: Float32Array; flood: number } | undefined;
  // The old shell holes' ponds as they stand now (a copy of rainPonds, kept
  // in step with the ground); a drained one is `gone`.
  private old: (RainPond & { gone?: boolean })[] = [];
  private groundRevision = 0;
  private oldQueue: number[] = [];
  private freshQueue: number[] = [];
  // Craters whose water is still to be measured, and whether one came since the last frame.
  private unmeasured: { crater: Crater; bornAt: number }[] = [];
  private struck = false;
  private trenchCursor = -1;
  // Craters blown during the match, filling (polish D4).
  private fresh: { x: number; z: number; low: number; high: number; edge: number[]; bornAt: number; crater: Crater }[] = [];
  private freshMesh: { entity: pc.Entity; mesh: pc.Mesh; positions: Float32Array; dirty: boolean; levels: number[] } | undefined;
  private trench:
    | {
        entity: pc.Entity;
        material: pc.StandardMaterial;
        flood: number;
        mesh: pc.Mesh;
        xz: Float32Array;
        colors: Uint8Array;
        strips: FloodStrip[];
      }
    | undefined;
  private water: pc.StandardMaterial;
  private textures: pc.Texture[] = [];
  private rippleTime = 0;
  stats = { drops: 0, splashes: 0, rings: 0, floating: 0 };
  constructor(
    private app: pc.AppBase,
    parent: pc.Entity,
    private map: MapDefinition,
    private quality: Quality,
  ) {
    const device = app.graphicsDevice;
    this.root = new pc.Entity("rain");
    parent.addChild(this.root);
    const texture = (name: string, width: number, height: number, pixels: Uint8Array, repeat: boolean) => {
      const t = new pc.Texture(device, {
        name,
        width,
        height,
        format: pc.PIXELFORMAT_RGBA8,
        mipmaps: true,
        minFilter: pc.FILTER_LINEAR_MIPMAP_LINEAR,
        magFilter: pc.FILTER_LINEAR,
        addressU: repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE,
        addressV: repeat ? pc.ADDRESS_REPEAT : pc.ADDRESS_CLAMP_TO_EDGE,
      });
      (t.lock() as Uint8Array).set(pixels);
      t.unlock();
      this.textures.push(t);
      return t;
    };
    // Drops and splashes: unlit, faintly lighter than the sky behind them.
    const atlas = texture("rain atlas", 96, 32, rainAtlasPixels(32), false);
    const streaks = new pc.StandardMaterial();
    streaks.diffuse = new pc.Color(0, 0, 0);
    streaks.emissive = new pc.Color(1, 1, 1);
    streaks.emissiveVertexColor = true;
    streaks.emissiveVertexColorChannel = "rgb";
    streaks.opacityMap = atlas;
    streaks.opacityMapChannel = "a";
    streaks.opacityVertexColor = true;
    streaks.opacityVertexColorChannel = "a";
    streaks.blendType = pc.BLEND_NORMAL;
    streaks.depthWrite = false;
    streaks.cull = pc.CULLFACE_NONE;
    streaks.useLighting = false;
    streaks.update();
    this.quads = new FxQuads(rainDropCount.high + splashCount.high + ringCount.high, 3, 1);
    const mesh = (this.mesh = new pc.Mesh(device));
    mesh.setPositions(this.quads.positions);
    const normals = new Float32Array(this.quads.capacity * 12);
    for (let i = 1; i < normals.length; i += 3) normals[i] = 1;
    mesh.setNormals(normals);
    mesh.setUvs(0, this.quads.uvs);
    mesh.setColors32(this.quads.colors);
    mesh.setIndices(this.quads.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const drops = new pc.Entity("falling rain"),
      instance = new pc.MeshInstance(mesh, streaks, drops);
    instance.castShadow = false;
    // The box follows the eye; never cull it.
    instance.cull = false;
    drops.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    this.root.addChild(drops);
    // Standing water, pocked by the rain.
    const ripples = texture("rain ripples", 128, 128, rainRippleNormals(128), true);
    const water = (this.water = new pc.StandardMaterial());
    // Brown with silt: it takes the grey of the sky only at a glance.
    water.diffuse = new pc.Color().fromString("#4a4334");
    // A dull sheen, not a mirror: the rain-pocked surface spreads the sun's
    // highlight wide, and a bright specular turned whole pools white.
    water.specular = new pc.Color().fromString("#555a59");
    water.gloss = 0.78;
    water.emissive = new pc.Color().fromString("#1c1a16");
    water.normalMap = ripples;
    water.normalMapTiling.set(0.9, 0.9);
    water.bumpiness = 0.45;
    water.update();
    this.buildPonds();
    this.buildFloating();
    for (const p of duckboards(map))
      for (let dz = -1; dz <= 1; dz += 0.5)
        for (const dx of [-0.5, 0, 0.5]) this.boards.set(boardKey(p.x + dx, p.z + dz), groundHeight(p.x + dx, p.z + dz, map) + 0.048);
    this.tracks = trackSurface(duckboardTracks(map));
    this.buildTrenchWater(texture("trench puddles", 128, 128, puddleMaskPixels(128), true), ripples);
  }
  /** The same battlefield, unshelled, as another match's own copy of it. */
  follow(map: MapDefinition) {
    this.map = map;
    this.groundRevision = 0;
  }
  // A new crater fills from dry. Ponds it cut into are measured again. One is
  // measured a frame, after the frame the shell lands in: it fills for minutes.
  addCrater(crater: Crater, now: number) {
    if (crater.radius < freshPondRules.minRadius) return;
    const hit = this.fresh.filter((p) => Math.hypot(p.x - crater.x, p.z - crater.z) < crater.radius + Math.max(...p.edge));
    this.fresh = this.fresh.filter((p) => !hit.includes(p));
    this.unmeasured.push(...hit.map((p) => ({ crater: p.crater, bornAt: p.bornAt })), { crater, bornAt: now });
    this.struck = true;
    if (hit.length) this.buildFreshPonds();
  }
  private measureNewPond() {
    const next = this.unmeasured.shift();
    if (!next) return;
    const pond = measureFreshPond(next.crater, this.map);
    if (!pond || this.fresh.some((p) => Math.hypot(p.x - pond.x, p.z - pond.z) < 1)) return;
    this.fresh.push({ ...pond, ...next });
    while (this.fresh.length > freshPondRules.cap) {
      this.fresh.shift();
      this.freshQueue = this.freshQueue.filter((i) => i).map((i) => i - 1);
    }
    this.buildFreshPonds();
  }
  get freshPonds() {
    return this.fresh.length;
  }
  private buildFreshPonds() {
    if (this.freshMesh) {
      this.freshMesh.entity.destroy();
      this.freshMesh.mesh.destroy();
      this.freshMesh = undefined;
    }
    if (!this.fresh.length) return;
    const positions: number[] = [],
      normals: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    for (const p of this.fresh) {
      const centre = positions.length / 3,
        n = p.edge.length;
      positions.push(p.x, p.low, p.z);
      uvs.push(p.x / 2, p.z / 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2,
          x = p.x + Math.cos(a) * p.edge[i],
          z = p.z + Math.sin(a) * p.edge[i];
        positions.push(x, p.low, z);
        uvs.push(x / 2, z / 2);
        indices.push(centre, centre + 1 + ((i + 1) % n), centre + 1 + i);
      }
      for (let i = 0; i <= n; i++) normals.push(0, 1, 0);
    }
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setNormals(normals);
    mesh.setUvs(0, uvs);
    mesh.setIndices(indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const entity = new pc.Entity("filling shell holes");
    entity.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, this.water, entity)], castShadows: false });
    this.root.addChild(entity);
    this.freshMesh = { entity, mesh, positions: new Float32Array(positions), dirty: true, levels: this.fresh.map(() => -1e9) };
  }
  private drawFreshPonds(seconds: number, flood: number) {
    const m = this.freshMesh;
    if (!m) return;
    let k = 0,
      changed = m.dirty;
    this.fresh.forEach((p, j) => {
      const y = freshPondLevel(p, seconds - p.bornAt, flood);
      const move = Math.abs(y - m.levels[j]) > 0.004;
      if (move) {
        m.levels[j] = y;
        changed = true;
      }
      for (let i = 0; i <= p.edge.length; i++, k++) if (move) m.positions[k * 3 + 1] = y;
    });
    if (!changed) return;
    m.dirty = false;
    m.mesh.setPositions(m.positions);
    m.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
  }
  private buildPonds() {
    this.old = rainPonds(this.map).map((p) => ({ ...p, edge: [...p.edge] }));
    if (!this.old.length) return;
    const positions: number[] = [],
      normals: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    for (const p of this.old) {
      const centre = positions.length / 3,
        n = p.edge.length;
      positions.push(p.x, p.high, p.z);
      uvs.push(p.x / 2, p.z / 2);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2,
          x = p.x + Math.cos(a) * p.edge[i],
          z = p.z + Math.sin(a) * p.edge[i];
        positions.push(x, p.high, z);
        uvs.push(x / 2, z / 2);
        indices.push(centre, centre + 1 + ((i + 1) % n), centre + 1 + i);
      }
      for (let i = 0; i <= n; i++) normals.push(0, 1, 0);
    }
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setNormals(normals);
    mesh.setUvs(0, uvs);
    mesh.setIndices(indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const entity = new pc.Entity("flooded shell holes");
    entity.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, this.water, entity)], castShadows: false });
    this.root.addChild(entity);
    this.ponds = { mesh, positions: new Float32Array(positions), flood: -1 };
  }
  // Rewrite one old pond's outline (and level) in the pond mesh; a drained
  // pond's vertices drop far under the ground.
  private placeOldPond(index: number) {
    const ponds = this.ponds;
    if (!ponds) return;
    const p = this.old[index],
      n = p.edge.length;
    let k = 0;
    for (let j = 0; j < index; j++) k += this.old[j].edge.length + 1;
    const y = p.gone ? -100 : pondLevel(p, ponds.flood < 0 ? this.flood : ponds.flood);
    ponds.positions.set([p.x, y, p.z], k * 3);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      ponds.positions.set([p.x + Math.cos(a) * p.edge[i], y, p.z + Math.sin(a) * p.edge[i]], (k + 1 + i) * 3);
    }
    ponds.flood = -1;
  }
  // Wreckage afloat on the shell-hole ponds (Ypres): one small mesh whose
  // pieces ride the level up and drift and bob a little.
  private buildFloating() {
    const pieces = floatingDebris(this.map);
    if (!pieces.length) return;
    const local = pieces.map((p) => {
      const m = backdropBoxMesh([p.box]);
      return { positions: [...m.positions], normals: [...m.normals] };
    });
    const all = backdropBoxMesh(pieces.map((p) => p.box));
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(all.positions);
    mesh.setNormals(all.normals);
    mesh.setColors(all.colors);
    mesh.setIndices(all.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    const material = new pc.StandardMaterial();
    material.diffuseVertexColor = true;
    material.gloss = 0.45;
    material.specular = new pc.Color().fromString("#3a3d38");
    material.update();
    const entity = new pc.Entity("floating wreckage"),
      instance = new pc.MeshInstance(mesh, material, entity);
    // Pieces move every frame; the ponds' spread is small, never cull.
    instance.cull = false;
    entity.addComponent("render", { meshInstances: [instance], castShadows: false });
    this.root.addChild(entity);
    this.floating = {
      mesh,
      pieces,
      local,
      positions: new Float32Array(all.positions.length),
      normals: new Float32Array(all.normals.length),
      drawnAt: -1,
    };
  }
  private drawFloating(flood: number) {
    const f = this.floating;
    // It bobs a centimetre and turns a degree a second: ten times a second is as smooth as every frame.
    if (!f || Math.abs(this.seconds - f.drawnAt) < 0.1) return;
    f.drawnAt = this.seconds;
    let o = 0;
    f.pieces.forEach((piece, i) => {
      const pond = this.old[piece.pond],
        at = floatingAt(piece, pond, pond.gone ? -100 : pondLevel(pond, flood), this.seconds);
      const c = Math.cos(at.yaw),
        s = Math.sin(at.yaw),
        { positions, normals } = f.local[i];
      for (let k = 0; k < positions.length; k += 3, o += 3) {
        const x = positions[k],
          z = positions[k + 2],
          nx = normals[k],
          nz = normals[k + 2];
        f.positions[o] = at.x + x * c + z * s;
        f.positions[o + 1] = at.y + positions[k + 1] - piece.box.h * 0.6;
        f.positions[o + 2] = at.z - x * s + z * c;
        f.normals[o] = nx * c + nz * s;
        f.normals[o + 1] = normals[k + 1];
        f.normals[o + 2] = -nx * s + nz * c;
      }
    });
    f.mesh.setPositions(f.positions);
    f.mesh.setNormals(f.normals);
    f.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
    this.stats.floating = f.pieces.length;
  }
  private boardTop(x: number, z: number) {
    return this.boards.get(boardKey(x, z)) ?? this.tracks(x, z);
  }
  private buildTrenchWater(mask: pc.Texture, ripples: pc.Texture) {
    const strips = floodStrips(this.map);
    if (!strips.length) return;
    const positions: number[] = [],
      normals: number[] = [],
      uvs: number[] = [],
      indices: number[] = [];
    for (const s of strips) {
      const first = positions.length / 3;
      const nx = Math.max(1, Math.ceil((s.x1 - s.x0) / trenchGridStep)),
        nz = Math.max(1, Math.ceil((s.z1 - s.z0) / trenchGridStep));
      for (let j = 0; j <= nz; j++)
        for (let i = 0; i <= nx; i++) {
          const x = s.x0 + ((s.x1 - s.x0) * i) / nx,
            z = s.z0 + ((s.z1 - s.z0) * j) / nz;
          positions.push(x, 0, z);
          normals.push(0, 1, 0);
          uvs.push(x / 5, z / 5);
        }
      for (let j = 0; j < nz; j++)
        for (let i = 0; i < nx; i++) {
          const a = first + j * (nx + 1) + i,
            b = a + nx + 1;
          indices.push(a, b, b + 1, a, b + 1, a + 1);
        }
    }
    const count = positions.length / 3,
      xz = new Float32Array(count * 2),
      colors = new Uint8Array(count * 4).fill(255);
    for (let v = 0; v < count; v++) {
      xz[v * 2] = positions[v * 3];
      xz[v * 2 + 1] = positions[v * 3 + 2];
      colors[v * 4 + 3] = Math.round(trenchFloorWeight(groundHeight(xz[v * 2], xz[v * 2 + 1], this.map)) * 255);
    }
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(positions);
    mesh.setNormals(normals);
    mesh.setUvs(0, uvs);
    mesh.setColors32(colors);
    mesh.setIndices(indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    // The same water, cut by the puddle mask times each vertex's floor
    // weight: opaque, so no sorting.
    const material = this.water.clone() as pc.StandardMaterial;
    material.normalMap = ripples;
    material.normalMapTiling.set(2.2, 2.2);
    material.opacityMap = mask;
    material.opacityMapChannel = "a";
    material.opacityVertexColor = true;
    material.opacityVertexColorChannel = "a";
    material.alphaTest = puddleThreshold(0);
    material.update();
    const entity = new pc.Entity("flooded trench floors");
    entity.addComponent("render", { meshInstances: [new pc.MeshInstance(mesh, material, entity)], castShadows: false });
    this.root.addChild(entity);
    this.trench = { entity, material, flood: -1, mesh, xz, colors, strips };
  }
  // Shells reshape the ground: re-weigh the trench water and test every pond
  // again, a slice each frame so a barrage never stalls a frame.
  private followGround() {
    if (!this.struck) this.measureNewPond();
    this.struck = false;
    const state = this.map.destruction,
      revision = state ? (state.terrainRevision ?? state.revision) : 0;
    if (revision !== this.groundRevision) {
      this.groundRevision = revision;
      if (this.trench) this.trenchCursor = 0;
      this.oldQueue = this.old.map((_, i) => i);
      this.freshQueue = this.fresh.map((_, i) => i);
    }
    const trench = this.trench;
    if (trench && this.trenchCursor >= 0) {
      const count = trench.xz.length / 2,
        end = Math.min(count, this.trenchCursor + waterRecheck.vertices);
      let changed = false;
      for (let v = this.trenchCursor; v < end; v++) {
        const w = Math.round(trenchFloorWeight(groundHeight(trench.xz[v * 2], trench.xz[v * 2 + 1], this.map)) * 255);
        if (trench.colors[v * 4 + 3] !== w) {
          trench.colors[v * 4 + 3] = w;
          changed = true;
        }
      }
      this.trenchCursor = end >= count ? -1 : end;
      if (changed) {
        trench.mesh.setColors32(trench.colors);
        trench.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
      }
    }
    let tests = waterRecheck.tests,
      measures = waterRecheck.measures,
      oldMoved = false;
    while (tests > 0 && measures > 0 && this.oldQueue.length) {
      const i = this.oldQueue.shift()!,
        p = this.old[i];
      if (p.gone) continue;
      tests--;
      if (pondHolds(p, this.map)) continue;
      measures--;
      const again = p.bowl && measurePond(p.bowl, this.map);
      if (again && again.edge.length === p.edge.length) Object.assign(this.old[i], again);
      else p.gone = true;
      this.placeOldPond(i);
      oldMoved = true;
    }
    if (oldMoved && this.ponds) {
      this.ponds.mesh.setPositions(this.ponds.positions);
      this.ponds.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
    }
    let freshChanged = false;
    while (tests > 0 && measures > 0 && this.freshQueue.length) {
      const i = this.freshQueue.shift()!,
        p = this.fresh[i];
      if (!p) continue;
      tests--;
      if (pondHolds(p, this.map)) continue;
      measures--;
      const pond = measureFreshPond(p.crater, this.map);
      if (pond) Object.assign(p, pond);
      else p.edge = [];
      freshChanged = true;
    }
    if (freshChanged) {
      // Indices into the fresh list shift once drained ponds leave it.
      this.fresh = this.fresh.filter((p) => p.edge.length);
      this.freshQueue = this.freshQueue.filter((i) => i < this.fresh.length);
      this.buildFreshPonds();
    }
  }
  // How deep the drawn water stands at a point: the rain's rings and
  // splashes land on the water as it is drawn, ponds re-measured included.
  private depthAt(x: number, z: number) {
    let ground: number | undefined,
      depth = 0;
    const flood = this.flood;
    for (const p of this.old) {
      if (p.gone || Math.abs(x - p.x) > p.reach || Math.abs(z - p.z) > p.reach) continue;
      ground ??= groundHeight(x, z, this.map);
      depth = Math.max(depth, pondLevel(p, flood) - ground);
    }
    const levels = this.freshMesh?.levels;
    this.fresh.forEach((p, j) => {
      const reach = Math.max(...p.edge),
        level = levels?.[j];
      if (level === undefined || Math.abs(x - p.x) > reach || Math.abs(z - p.z) > reach) return;
      ground ??= groundHeight(x, z, this.map);
      depth = Math.max(depth, level - ground);
    });
    if (this.trench?.strips.some((s) => inStrip(x, z, s))) {
      ground ??= groundHeight(x, z, this.map);
      if (trenchFloorWeight(ground) > 0.5) depth = Math.max(depth, trenchWaterLevel(flood) - ground);
    }
    if (this.map.flood) depth = Math.max(depth, floodDepth(x, z, this.map, ground));
    return Math.max(0, depth);
  }
  setQuality(quality: Quality) {
    this.quality = quality;
  }
  // `intensity` is the shower's strength (src/weather.ts rainIntensity).
  draw(eye: pc.Vec3, right: pc.Vec3, up: pc.Vec3, seconds: number, flood: number, intensity: number, dt: number) {
    this.seconds = seconds;
    this.drawWater(flood, dt);
    this.followGround();
    this.drawFreshPonds(seconds, flood);
    this.drawFloating(flood);
    const q = this.quads;
    q.begin([eye.x, eye.y, eye.z], [right.x, right.y, right.z], [up.x, up.y, up.z]);
    // Between showers only a drizzle falls.
    const count = Math.round(rainDropCount[this.quality] * (0.1 + 0.9 * intensity));
    forward.cross(up, right);
    const drops = rainDrops(eye, seconds, count, this.drops, forward),
      [dx, dy, dz] = rainDirection;
    for (let i = 0; i < drops; i++) {
      const d = this.drops[i];
      // About a pixel wide wherever it falls.
      q.axial(d.x, d.y, d.z, dx, dy, dz, d.length, 0.009 + d.distance * 0.0014, 0, 0.8, 0.84, 0.87, d.alpha * (0.2 + 0.14 * intensity));
    }
    this.stats.drops = drops;
    this.drawSplashes(eye, dt, intensity);
    this.drawRings(eye, dt, intensity);
    q.end();
    drawQuads(this.mesh, q);
  }
  // Drops landing round the viewer: a short-lived fleck on the mud or a
  // brighter one on water, each where the ground (or the water) is.
  private drawSplashes(eye: pc.Vec3, dt: number, intensity: number) {
    const wanted = Math.round(splashCount[this.quality] * intensity);
    while (this.splashes.length < wanted) this.splashes.push({ x: 0, y: 0, z: 0, age: 1, life: 0, size: 0, water: false, board: false });
    let live = 0;
    for (let i = 0; i < this.splashes.length; i++) {
      const s = this.splashes[i];
      s.age += dt;
      if (s.age >= s.life) {
        if (i >= wanted) continue;
        const a = Math.random() * Math.PI * 2,
          r = 1 + Math.sqrt(Math.random()) * 10;
        s.x = eye.x + Math.cos(a) * r;
        s.z = eye.z + Math.sin(a) * r;
        const ground = groundHeight(s.x, s.z, this.map),
          depth = this.depthAt(s.x, s.z);
        // A plank above the water takes the drop: it bursts on the wood.
        const board = this.boardTop(s.x, s.z);
        s.board = board !== undefined && board > ground + depth;
        s.y = s.board ? board! + 0.015 : ground + depth + 0.03;
        s.age = 0;
        s.life = (s.board ? 0.16 : 0.12) + Math.random() * 0.12;
        s.size = s.board ? 0.16 : depth > 0 ? 0.13 : 0.1;
        s.water = depth > 0 && !s.board;
      }
      const t = s.age / s.life,
        grow = 0.5 + t * 0.8;
      if (
        this.quads.sprite(
          s.x,
          s.y + t * (s.board ? 0.07 : 0.04),
          s.z,
          s.size * grow,
          s.size * 0.6 * grow,
          0,
          1,
          0.82,
          0.86,
          0.88,
          (1 - t) * (s.board ? 0.6 : s.water ? 0.32 : 0.45),
        )
      )
        live++;
    }
    this.stats.splashes = live;
  }
  // Rings where drops strike standing water, spreading and fading.
  private drawRings(eye: pc.Vec3, dt: number, intensity: number) {
    const wanted = Math.round(ringCount[this.quality] * (0.4 + 0.6 * intensity));
    while (this.rings.length < wanted) this.rings.push({ x: 0, y: 0, z: 0, age: 1, life: 0, size: 0 });
    let live = 0;
    for (let i = 0; i < this.rings.length; i++) {
      const r = this.rings[i];
      r.age += dt;
      if (r.age >= r.life) {
        if (i >= wanted) continue;
        // A few tries for a spot on the water; else wait a beat and try again.
        r.life = 0;
        for (let k = 0; k < 4; k++) {
          const a = Math.random() * Math.PI * 2,
            d = 0.8 + Math.sqrt(Math.random()) * 9;
          const x = eye.x + Math.cos(a) * d,
            z = eye.z + Math.sin(a) * d,
            depth = this.depthAt(x, z);
          if (depth <= 0.005) continue;
          const board = this.boardTop(x, z),
            y = groundHeight(x, z, this.map) + depth;
          if (board !== undefined && board > y) continue;
          r.x = x;
          r.z = z;
          r.y = y + 0.006;
          r.life = 0.45 + Math.random() * 0.35;
          r.size = 0.16 + Math.random() * 0.16;
          break;
        }
        r.age = r.life ? 0 : -Math.random() * 0.2;
        if (!r.life) {
          r.life = 0.001;
          continue;
        }
      }
      if (r.age < 0) continue;
      const t = r.age / r.life,
        radius = r.size * (0.25 + t * 0.9);
      if (this.quads.oriented(r.x, r.y, r.z, radius, 0, 0, 0, 0, radius, 2, 0.78, 0.82, 0.84, (1 - t) ** 1.5 * 0.42)) live++;
    }
    this.stats.rings = live;
  }
  private flood = 0;
  private drawWater(flood: number, dt: number) {
    this.flood = flood;
    // The pocks shift in jumps, about twelve times a second.
    this.rippleTime += dt;
    if (this.rippleTime > 1 / 12) {
      this.rippleTime = 0;
      const u = Math.random(),
        v = Math.random();
      this.water.normalMapOffset.set(u, v);
      this.water.update();
      if (this.trench) {
        this.trench.material.normalMapOffset.set(v, u);
        this.trench.material.update();
      }
    }
    // Levels move a few millimetres a minute: rewrite them only when they show.
    const ponds = this.ponds;
    if (ponds && Math.abs(flood - ponds.flood) > 0.004) {
      ponds.flood = flood;
      let k = 0;
      for (const p of this.old) {
        const y = p.gone ? -100 : pondLevel(p, flood);
        for (let i = 0; i <= p.edge.length; i++, k++) ponds.positions[k * 3 + 1] = y;
      }
      ponds.mesh.setPositions(ponds.positions);
      ponds.mesh.update(pc.PRIMITIVE_TRIANGLES, false);
    }
    const trench = this.trench;
    if (trench && Math.abs(flood - trench.flood) > 0.004) {
      trench.flood = flood;
      trench.entity.setLocalPosition(0, trenchWaterLevel(flood), 0);
      trench.material.alphaTest = puddleThreshold(flood);
      trench.material.update();
    }
  }
  destroy() {
    this.root.destroy();
    this.mesh.destroy();
    this.ponds?.mesh.destroy();
    this.freshMesh?.mesh.destroy();
    this.trench?.mesh.destroy();
    this.floating?.mesh.destroy();
    for (const t of this.textures) t.destroy();
  }
}
