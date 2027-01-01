import "./physics-ready.fixture";
import { it, expect, vi } from "vitest";
import * as pc from "playcanvas";
import { Renderer } from "./rendering";
import { casualtyRules } from "./soldier-presentation";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Event, Soldier } from "./sim-types";
import { testYard } from "./map";
import { grenadeExplosionProfile } from "./destruction";
import { TerrainPhysics } from "./physics";
import { VisualWorkQueue } from "./engine/render/visual-work";
import { terrainGeometry } from "./terrain-geometry";
import type { Ragdoll, RagdollPhysics } from "./ragdoll";
import { finish } from "./engine/sliced-work";
import { prepareFall } from "./render/casualties";
import { rifleShown, showRifle } from "./render/shared";
import { dropsHeldWeapon } from "./weapon-drops";

it("skins a live rig to physical ragdoll bones, bounds bodies, follows excavation and releases native/GPU resources", () => {
  const map = { ...testYard, boxes: [] };
  const g = new Game(new WorldCollision(map), false, 5000, 12345, undefined, {
    map,
  });
  const p = g.players[0];
  Object.assign(p, { x: 0, y: 0, z: 0 });
  const device = new pc.NullGraphicsDevice(),
    root = new pc.Entity("world");
  Object.assign(root, { _enabledInHierarchy: true });
  type Corpse = {
    entity: pc.Entity;
    mesh: pc.Mesh;
    x: number;
    z: number;
    age: number;
    ragdoll: Ragdoll;
    skins: pc.SkinInstance[];
    bones: pc.Entity[];
  };
  type Harness = {
    app: { root: pc.Entity; graphicsDevice: pc.GraphicsDevice };
    map: typeof g.map;
    terrainPhysics: TerrainPhysics;
    ragdollPhysics?: RagdollPhysics;
    activeGame?: Game;
    deathHits: Map<number, pc.Vec3>;
    camera: pc.Entity;
    people: pc.Entity[];
    soldiers: unknown[];
    materials: Map<string, pc.StandardMaterial>;
    casualties: Corpse[];
    soldierStats: Record<string, number>;
    joint(name: string, parent: pc.Entity, x?: number, y?: number, z?: number): pc.Entity;
    cube: Renderer["cube"];
    createSoldier(p: Soldier): void;
    retainCasualty(p: Soldier): void;
    casualtyMesh(p: Soldier): pc.Mesh;
    drawCasualties(dt: number): void;
    effect(e: Event): void;
    visualWork: VisualWorkQueue;
    casualtyTemplates: Map<string, pc.Mesh>;
    actorKits: Map<number, string>;
    pendingCasualties: Map<number, unknown>;
  };
  const scene = new pc.Scene(device),
    world = new pc.Layer({ id: pc.LAYERID_WORLD });
  scene.layers = new pc.LayerComposition();
  scene.layers.pushOpaque(world);
  const r = Object.create(Renderer.prototype) as Harness;
  Object.assign(r, {
    app: { root, graphicsDevice: device, scene },
    map: g.map,
    terrainPhysics: new TerrainPhysics(),
    camera: new pc.Entity("camera"),
    people: [],
    soldiers: [],
    materials: new Map(),
    casualties: [],
    droppedShapes: new Map(),
    visualWork: new VisualWorkQueue(),
    soldierStats: {
      collapses: 0,
      remnants: 0,
      expired: 0,
      evicted: 0,
      peakRemnants: 0,
    },
  });
  const joint = r.joint.bind(r);
  r.joint = (name, parent, x = 0, y = 0, z = 0) => {
    const e = joint(name, parent, x, y, z);
    e.removeComponent = ((_type: string) => {
      delete (e as unknown as { render?: unknown }).render;
    }) as typeof e.removeComponent;
    e.addComponent = ((_type: string, options: { meshInstances: pc.MeshInstance[] }) => {
      Object.assign(e, {
        render: { entity: e, meshInstances: options.meshInstances },
      });
      e.once("destroy", () => {
        for (const instance of options.meshInstances) instance.destroy();
      });
      return e.render;
    }) as typeof e.addComponent;
    return e;
  };
  const box = new pc.BoxGeometry(),
    mesh = new pc.Mesh(device);
  mesh.setPositions(box.positions);
  mesh.setNormals(box.normals);
  mesh.setIndices(box.indices);
  mesh.update();
  const components: pc.RenderComponent[] = [];
  r.cube = (name, x, y, z, w, h, d, tint, _solid, parent, rotation = 0) => {
    const e = r.joint(name, parent ?? root, x, y, z);
    e.setLocalScale(w, h, d);
    e.setLocalEulerAngles(0, 0, rotation);
    const material = new pc.StandardMaterial();
    material.diffuse = new pc.Color().fromString(tint!);
    Object.assign(e, {
      render: {
        entity: e,
        meshInstances: [new pc.MeshInstance(mesh, material, e)],
      },
    });
    components.push(e.render!);
    return e;
  };
  r.createSoldier(p);
  r.deathHits = new Map();
  r.people[0].findComponents = (() => {
    const found: pc.RenderComponent[] = [];
    const visit = (e: pc.Entity) => {
      if (e.render) found.push(e.render);
      for (const child of e.children) visit(child as pc.Entity);
    };
    visit(r.people[0]);
    return found;
  }) as (typeof r.people)[0]["findComponents"];
  expect((r.people[0].findByName("upper body") as pc.Entity).render!.meshInstances).toHaveLength(1);
  expect((r.people[0].findByName("helmet") as pc.Entity).render).toBeUndefined();
  const patchKeys = ["-1,-1", "-1,0", "0,-1", "0,0"];
  for (const key of patchKeys) r.terrainPhysics.setPatch(key, terrainGeometry(g.map, key), root);
  const before = g.snapshot();
  const heldKit = `${p.faction}-rifleman-${p.weapon}-${p.weaponId}`;
  r.actorKits = new Map([[p.id, heldKit]]);
  const prepared = r.casualtyMesh(p);
  expect(r.ragdollPhysics).toBeUndefined();
  // With his pistol drawn he leaves the same body.
  r.actorKits.set(p.id, `${p.faction}-rifleman-pistol-Webley`);
  expect(r.casualtyMesh(p)).toBe(prepared);
  r.actorKits.set(p.id, heldKit);
  r.retainCasualty(p);
  expect(r.casualties).toHaveLength(1);
  const first = r.casualties[0],
    points: number[] = [];
  expect(first.mesh).toBe(prepared);
  first.mesh.getPositions(points);
  expect(points.length).toBeGreaterThan(500);
  expect(points.every(Number.isFinite)).toBe(true);
  const palette: number[] = [];
  first.mesh.getColors(palette);
  expect(new Set(palette.map((v) => v.toFixed(3))).size).toBeGreaterThan(8);
  const pouch = new pc.Color().fromString("#817152");
  expect(
    palette.some(
      (v, i) =>
        i % 4 === 0 &&
        Math.abs(v - pouch.r ** 2.2) < 0.0001 &&
        Math.abs(palette[i + 1] - pouch.g ** 2.2) < 0.0001 &&
        Math.abs(palette[i + 2] - pouch.b ** 2.2) < 0.0001,
    ),
  ).toBe(true);
  // What he holds is a mesh of its own, on the same bones.
  expect(first.entity.render!.meshInstances).toHaveLength(2);
  const held = first.entity.render!.meshInstances[1];
  expect(held.mesh!.skin!.boneNames).toHaveLength(14);
  expect(held.skinInstance!.bones.at(-1)).toBe(first.bones[13]);
  const heldBones: number[] = [];
  held.mesh!.getVertexStream(pc.SEMANTIC_BLENDINDICES, heldBones);
  const names = held.mesh!.skin!.boneNames;
  expect([...new Set(heldBones.filter((_, i) => i % 4 === 0))].map((i) => names[i]).sort()).toEqual(["left forearm", "weapon"]);
  // He casts through a plainer shape on the same bones, made in a later frame.
  expect(world.shadowCasters).toHaveLength(0);
  expect(r.visualWork.flush()).toBe(1);
  expect(first.entity.render!.meshInstances[0].castShadow).toBe(false);
  expect(world.shadowCasters).toHaveLength(1);
  expect(world.shadowCasters[0].skinInstance).toBe(first.skins[0]);
  expect(world.shadowCasters[0].mesh!.primitive[0].count).toBeLessThanOrEqual(first.mesh.primitive[0].count);
  expect(first.entity.collision).toBeUndefined();
  expect(first.entity.rigidbody).toBeUndefined();
  expect(first.ragdoll.bodies).toHaveLength(14);
  expect(first.ragdoll.joints).toHaveLength(13);
  expect(first.mesh.skin!.boneNames).toHaveLength(13);
  expect(r.terrainPhysics.ray({ x: -2, y: 1.25, z: 0 }, { x: 2, y: 1.25, z: 0 })).toBe(1);
  first.skins[0].updateMatrixPalette(first.entity, 1);
  for (const matrix of first.skins[0].matrices as pc.Mat4[])
    expect([...matrix.data].every((value, i) => Math.abs(value - (i % 5 === 0 ? 1 : 0)) < 0.00001)).toBe(true);
  r.drawCasualties(0);
  expect(first.age).toBe(0);
  expect(g.snapshot()).toEqual(before);
  for (let i = 0; i < 600 && !first.ragdoll.frozen; i++) r.drawCasualties(1 / 60);
  expect(first.ragdoll.frozen).toBe(true);
  const applyPose = vi.spyOn(first.bones[0], "setPosition");
  r.drawCasualties(0.1);
  expect(applyPose).not.toHaveBeenCalled();
  const settled = first.ragdoll.positions[0].clone();
  expect(first.ragdoll.positions[1].y).toBeLessThan(0.8);
  first.skins[0].updateMatrixPalette(first.entity, 2);
  expect([...first.skins[0].matrixPalette].every(Number.isFinite)).toBe(true);
  expect((first.skins[0].matrices[1] as pc.Mat4).isIdentity()).toBe(false);
  g.explode({ x: settled.x, y: 0.025, z: settled.z }, 0, "blue", { ...grenadeExplosionProfile, damage: 0 });
  for (const key of patchKeys) r.terrainPhysics.setPatch(key, terrainGeometry(g.map, key), root);
  for (let i = 0; i < 180; i++) r.drawCasualties(1 / 60);
  expect(first.ragdoll.positions[0].y).toBeLessThan(settled.y - 0.1);
  const release = vi.spyOn(first.mesh, "destroy");
  for (let i = 0; i < casualtyRules.max; i++) r.retainCasualty(p);
  expect(r.casualties).toHaveLength(casualtyRules.max);
  expect(release).not.toHaveBeenCalled();
  expect(r.casualties.every((c) => c.mesh === first.mesh)).toBe(true);
  // His bones left the graphics card with him.
  expect(first.skins.map((skin) => skin.boneTexture)).toEqual([null, null]);
  expect(r.casualties[0].skins[0].boneTexture).toBeTruthy();
  expect(r.soldierStats.peakRemnants).toBe(casualtyRules.max);
  expect(r.ragdollPhysics!.ragdolls.size).toBe(casualtyRules.max);
  // The evicted first body had no stand-in kit to settle into: it left a
  // helmet where it lay instead.
  const lasting = r as unknown as {
    settled: { torso: pc.Mat4; left: pc.Mat4; right: pc.Mat4 }[];
    droppedKit: unknown[];
    distantSoldiers?: unknown;
    drawSettled(): void;
  };
  expect(lasting.droppedKit).toHaveLength(1);
  // With the kit's stand-in baked, bodies whose time is up settle where they lie.
  const posed = vi.fn();
  lasting.distantSoldiers = { has: () => true, addPosed: posed };
  const final = vi.spyOn(r.casualties[0].mesh, "destroy");
  r.drawCasualties(30);
  expect(r.casualties).toHaveLength(0);
  expect(final).not.toHaveBeenCalled();
  expect(r.soldierStats.expired).toBe(casualtyRules.max);
  expect(r.ragdollPhysics!.ragdolls.size).toBe(0);
  expect(lasting.settled).toHaveLength(casualtyRules.max);
  lasting.drawSettled();
  expect(posed).toHaveBeenCalledTimes(casualtyRules.max);
  for (const body of lasting.settled)
    for (const m of [body.torso, body.left, body.right]) {
      expect([...m.data].every(Number.isFinite)).toBe(true);
      // Where the body is (these were retained standing and expired at once).
      expect(m.getTranslation().y).toBeLessThan(1.2);
      expect(m.getTranslation().y).toBeGreaterThan(-2.5);
    }
  lasting.distantSoldiers = undefined;
  // First person scales the local world actor to zero. Death must capture its
  // full live pose once, then hide it again, without duplicating the body.
  r.activeGame = g;
  r.deathHits = new Map([[0, new pc.Vec3(5, 0, 0)]]);
  p.hp = 0;
  r.people[0].setLocalScale(pc.Vec3.ZERO);
  const death: Event = { type: "death", actor: 0, id: 10000, tick: g.tick };
  r.effect(death);
  r.effect(death);
  expect(r.casualties).toHaveLength(0);
  expect(r.visualWork.size).toBe(1);
  expect(r.people[0].getLocalScale().equals(pc.Vec3.ONE)).toBe(true);
  // The ragdoll waits while the death fall plays, then starts from its pose.
  r.visualWork.flush();
  expect(r.casualties).toHaveLength(0);
  expect(r.visualWork.size).toBe(1);
  const fallen = r as unknown as { poseDeathFall(p: Soldier, rig: unknown, age: number, lieDown: boolean): void };
  fallen.poseDeathFall(p, r.soldiers[0], 8, false);
  r.visualWork.flush();
  expect(r.casualties).toHaveLength(0);
  fallen.poseDeathFall(p, r.soldiers[0], 16, false);
  r.visualWork.flush();
  expect(r.casualties).toHaveLength(1);
  expect(r.people[0].getLocalScale().equals(pc.Vec3.ZERO)).toBe(true);
  const visible: number[] = [];
  r.casualties[0].mesh.getPositions(visible);
  expect(Math.max(...visible.filter((_, i) => i % 3 === 1)) - Math.min(...visible.filter((_, i) => i % 3 === 1))).toBeGreaterThan(1.1);
  r.drawCasualties(30);
  expect(r.ragdollPhysics!.ragdolls.size).toBe(0);
  // Reusing a canonical mesh still follows a different death's world pose.
  r.people[0].setLocalScale(pc.Vec3.ONE);
  // Stand the rig back up from its fall, as a respawn would.
  const standing = r.soldiers[0] as { body: pc.Entity };
  standing.body.setLocalPosition(0, 0.94, 0);
  standing.body.setLocalEulerAngles(0, 0, 0);
  r.people[0].setPosition(4, 0, 3);
  r.retainCasualty(p);
  const moved = r.casualties[0];
  expect(moved.mesh).toBe(first.mesh);
  moved.skins[0].updateMatrixPalette(moved.entity, 500);
  const vertex = new pc.Vec3(points[0], points[1], points[2]);
  const transformed = (moved.skins[0].matrices[0] as pc.Mat4).transformPoint(vertex);
  expect(transformed.x - vertex.x).toBeCloseTo(4, 4);
  expect(transformed.z - vertex.z).toBeCloseTo(3, 4);
  r.drawCasualties(30);
  // Loading builds the body his death will draw: his rifle falls from his
  // hands, so it is the one without it, and nothing is left for the battle.
  p.hp = 100;
  expect(dropsHeldWeapon(p)).toBe(true);
  const weapon = `${p.weapon}|${p.weaponId}`,
    rig = r.soldiers[0] as { rifle: pc.Entity; upper: pc.Entity; farDetail?: boolean };
  Object.assign(r, {
    weaponTemplates: new Map([[weapon, []]]),
    droppedShapes: new Map([[weapon, undefined]]),
    kitMeshes: new Map([
      ["fine", rig.upper.render!.meshInstances[0].mesh!],
      ["plain", mesh],
    ]),
  });
  rig.upper.tags.clear();
  rig.upper.tags.add("model-near:fine", "model-far:plain");
  rig.upper.render!.batchGroupId = -1;
  // He is far off as he is prepared, so his model is out of sight and has no size: his body is made whole all the same.
  // What he carries is not known to the page either, only what he holds.
  const { inventory } = p;
  Object.assign(rig, { standIn: true });
  p.inventory = undefined;
  r.people[0].setLocalScale(0, 0, 0);
  r.people[0].setPosition(0, -10000, 0);
  const made = new Map(r.casualtyTemplates);
  // Nor has one who isn't drawn at all, such as an instructor waiting to be called.
  for (const standIn of [false, true]) {
    Object.assign(rig, { standIn });
    if (!standIn) r.people[0].setPosition(p.x, p.y, p.z);
    else r.people[0].setPosition(0, -10000, 0);
    for (const key of r.casualtyTemplates.keys()) if (!made.has(key)) r.casualtyTemplates.delete(key);
    finish(prepareFall(r as unknown as Renderer, p));
    expect([r.people[0].getLocalScale().x, r.people[0].getPosition().y]).toEqual([0, standIn ? -10000 : p.y]);
    const bodies = [...r.casualtyTemplates].filter(([key]) => !made.has(key));
    expect(bodies.length).toBeGreaterThan(0);
    for (const [, body] of bodies) {
      expect(body.aabb.halfExtents.y).toBeGreaterThan(0.5);
      expect(Math.abs(body.aabb.center.y)).toBeLessThan(3);
    }
  }
  Object.assign(rig, { standIn: false });
  p.inventory = inventory;
  r.people[0].setLocalScale(1, 1, 1);
  r.people[0].setPosition(p.x, p.y, p.z);
  expect(rifleShown(rig)).toBe(true);
  expect(rig.farDetail).toBe(false);
  expect(r.casualtyTemplates.size).toBe(3);
  showRifle(rig, false);
  r.retainCasualty(p);
  expect(r.casualtyTemplates.size).toBe(3);
  // The plain model of him while he lies far off, the fine one close to.
  const near = r.casualties[0].mesh,
    drawn = () => r.casualties[0].entity.render!.meshInstances[0].mesh;
  // The body is the one he left with his rifle in his hands.
  expect(near).toBe(first.mesh);
  expect(drawn()).toBe(near);
  r.camera.setPosition(60, 1.7, 0);
  r.drawCasualties(0);
  expect(drawn()).not.toBe(near);
  expect([...r.casualtyTemplates.values()]).toContain(drawn());
  r.camera.setPosition(0, 1.7, 0);
  r.drawCasualties(0);
  expect(drawn()).toBe(near);
  r.drawCasualties(30);
  expect(world.shadowCasters).toHaveLength(0);
  for (const template of r.casualtyTemplates.values()) {
    template.decRefCount();
    template.destroy();
  }
  expect(release).toHaveBeenCalledOnce();
  r.ragdollPhysics!.destroy();
  r.terrainPhysics.destroy();
  mesh.destroy();
  device.destroy();
});
