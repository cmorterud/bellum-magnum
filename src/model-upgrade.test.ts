import { test, expect } from "vitest";
import * as pc from "playcanvas";
import { anzacDress, soldierLookFor } from "./soldier-kit";
import { modelScene } from "../tools/model-scene";
import { gripHandGeometry } from "./hand-geometry";
import { characterGeometry, type CharacterShape } from "./character-geometry";
import { modelSurfaceAtlas, modelSurfaces, modelUV } from "./model-surfaces";
import { rifleGeometry } from "./rifle-geometry";
import { weaponSurfaceMaps as rifleSurfaceMaps } from "./weapon-surfaces";
import { idle } from "./command";
import { armLengths, weaponProfiles } from "./weapons";

test("sculpted uniforms, boots, faces, helmets and mirrored hands have finite UVs, unit normals and bounded meshes", () => {
  // Sculpted head and helmet shells are merged into the near torso mesh only,
  // so they may cost more than the batched limb shapes.
  const budget: Partial<Record<CharacterShape, number>> = {
    sculptHead: 800,
    coat: 750,
    adrian: 1000,
    stahlhelm: 1000,
    brodie: 1000,
    puttee: 400,
    ankleBoot: 300,
    nose: 150,
  };
  for (const shape of [
    "coat",
    "coatHem",
    "sleeve",
    "trouser",
    "shortLeg",
    "calf",
    "boot",
    "face",
    "adrian",
    "stahlhelm",
    "brodie",
    "pouch",
    "sculptHead",
    "puttee",
    "ankleBoot",
    "adrianCrest",
    "nose",
  ] as CharacterShape[]) {
    const mesh = characterGeometry(shape, 16);
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
    expect(mesh.uvs.length).toBe((mesh.positions.length / 3) * 2);
    expect(mesh.indices.length / 3).toBeLessThan(budget[shape] ?? 400);
    expect(mesh.positions.every((v) => Math.abs(v) <= 0.6)).toBe(true);
    for (let i = 0; i < mesh.normals.length; i += 3) expect(Math.hypot(...mesh.normals.slice(i, i + 3))).toBeCloseTo(1);
  }
  for (const side of ["left", "right"] as const) {
    const mesh = gripHandGeometry(side, "world");
    expect(mesh.positions.every(Number.isFinite)).toBe(true);
    expect(mesh.indices.every((i) => i >= 0 && i < mesh.positions.length / 3)).toBe(true);
    expect(mesh.uvs.length).toBe((mesh.positions.length / 3) * 2);
    expect(mesh.indices.length / 3).toBeGreaterThan((gripHandGeometry(side, "far").indices.length / 3) * 1.5);
    for (let i = 0; i < mesh.normals.length; i += 3) expect(Math.hypot(...mesh.normals.slice(i, i + 3))).toBeCloseTo(1);
  }
  expect(characterGeometry("adrian").positions).not.toEqual(characterGeometry("stahlhelm").positions);
  expect(rifleGeometry("berthierStock").positions).not.toEqual(rifleGeometry("gewehrStock").positions);
});

test.each(["french", "german"] as const)("%s coat stays joined at the waist without a second pair of dangling panels", (faction) => {
  const { r, p, destroy } = modelScene(faction);
  try {
    const rig = r.soldiers[0],
      root = r.people[0],
      hem = root.findByName("coat hem") as pc.Entity;
    expect(root.findByName("coat skirt")).toBeNull();
    expect(root.find((e: pc.GraphNode) => e.name === "coat hem")).toHaveLength(1);
    expect(root.find((e: pc.GraphNode) => e.name === "boot")).toHaveLength(2);
    expect(hem.parent).toBe(rig.hips);
    expect(hem.getLocalScale().y).toBeLessThan(0.2);
    const bounds = hem.render!.meshInstances[0].mesh!.aabb;
    expect(bounds.halfExtents.x * hem.getLocalScale().x * 2).toBeGreaterThan(0.48);
    for (const crouched of [false, true]) {
      p.crouched = crouched;
      p.command = { ...idle(), sprint: !crouched };
      for (let i = 0; i < 30; i++) {
        r.animateSoldier(p, 0, -i * 0.08, 1 / 60, 100 + i);
        const hipSpace = rig.hips.getWorldTransform().clone().invert();
        const waist = hipSpace.transformPoint(hem.getPosition());
        expect(waist.y - hem.getLocalScale().y / 2).toBeGreaterThan(-0.09);
        for (const leg of rig.legs) expect((leg.ankle.findByName("boot") as pc.Entity).parent).toBe(leg.ankle);
      }
    }
  } finally {
    destroy();
  }
});

test("material atlas isolates cloth, skin, leather and metal tiles; rifle reflectance follows grain", () => {
  const atlas = modelSurfaceAtlas(),
    again = modelSurfaceAtlas();
  for (const channel of ["diffuse", "normal", "gloss"] as const)
    expect(Buffer.from(atlas[channel]).equals(Buffer.from(again[channel]))).toBe(true);
  for (const tile of modelSurfaces) {
    const [u, v] = modelUV(0.5, 0.5, tile);
    expect(u).toBeGreaterThan(0);
    expect(u).toBeLessThan(1);
    expect(v).toBeGreaterThan(0);
    expect(v).toBeLessThan(1);
  }
  expect(atlas.normal.length).toBe(atlas.diffuse.length);
  expect(atlas.gloss).not.toEqual(atlas.diffuse);
  expect(rifleSurfaceMaps("walnut").normal).not.toEqual(rifleSurfaceMaps("steel").normal);
});

test.each(["french", "german"] as const)(
  "%s actual rig retains material UVs through first person, distance changes and corpse preparation",
  (faction) => {
    const { r, g, p, destroy } = modelScene(faction);
    try {
      const rig = r.soldiers[0],
        upper = rig.upper.render.meshInstances[0],
        near = upper.mesh;
      const colors: number[] = [],
        uv: number[] = [];
      near.getColors(colors);
      near.getUvs(0, uv);
      expect(new Set(colors).size).toBeGreaterThan(8);
      expect(uv.length).toBe(near.vertexBuffer.numVertices * 2);
      expect(upper.material.normalMap).toBeTruthy();
      expect(upper.material.glossMap).toBeTruthy();
      expect(rig.upper.render.batchGroupId).toBe(-1);
      expect(rig.rifle.findByName("flush stock screw")).toBeNull();
      r.createFirstPersonRig();
      const view = r.firstPersonRig;
      // The view weapon's rigid pieces are merged per material; they keep their names as tags.
      expect(view.rifle.findByTag("part:flush stock screw").length).toBeGreaterThan(0);
      const worldStock = rig.rifle.findByName("wooden stock").render.meshInstances[0].mesh,
        viewStock = (view.rifle.findByTag("part:wooden stock")[0] as pc.Entity).render!.meshInstances[0].mesh!;
      const count = (m: pc.Mesh) => {
        const a: number[] = [];
        m.getIndices(a);
        return a.length / 3;
      };
      expect(count(viewStock)).toBeGreaterThan(count(worldStock) * 2);
      for (const loading of [false, true])
        for (const crouched of [false, true]) {
          Object.assign(p, { crouched, reloadAt: loading ? 100 + weaponProfiles.serviceRifle.reloadTicks : 0 });
          p.command = { ...idle(), firstPerson: true, aim: !loading };
          const before = structuredClone(p);
          for (const tick of [100, 104, 112, 119]) {
            r.animateSoldier(p, 0, 0, 1 / 60, tick);
            r.drawFirstPerson(p, tick, 1 / 60);
            const wrist = view.arms[0].elbow.getWorldTransform().transformPoint(new pc.Vec3(0, -armLengths.forearm, 0));
            // The wrist sits behind the grip, where the hand's own model begins.
            expect(wrist.distance(view.hands![0].skin.getPosition())).toBeLessThan(0.001);
            const hand = view.arms[1].elbow.findByName("hand");
            expect([...hand.getWorldTransform().data].every(Number.isFinite)).toBe(true);
            if (!loading) expect(Math.abs(hand.getRotation().dot(view.rifle.getRotation()))).toBeCloseTo(1);
          }
          expect(p).toEqual(before);
        }
      // Human remains detailed; a bot changes only shared presentation buffers.
      p.id = 1;
      r.people[1] = r.people[0];
      r.camera.setPosition(0, 1.6, 70);
      r.applyModelDetail(p, rig);
      const far = upper.mesh;
      expect(count(far)).toBeLessThan(count(near) * 0.65);
      expect(upper.material.normalMap).toBeTruthy();
      r.camera.setPosition(0, 1.6, 36);
      r.applyModelDetail(p, rig);
      expect(upper.mesh).toBe(far);
      r.camera.setPosition(0, 1.6, 10);
      r.applyModelDetail(p, rig);
      expect(upper.mesh).toBe(near);
      p.id = 0;
      const corpse = r.casualtyMesh(p),
        corpseUV: number[] = [],
        weights: number[] = [];
      corpse.getUvs(0, corpseUV);
      corpse.getVertexStream(pc.SEMANTIC_BLENDWEIGHT, weights);
      expect(corpseUV.every(Number.isFinite)).toBe(true);
      expect(corpseUV.length).toBe(corpse.vertexBuffer.numVertices * 2);
      // Without the weapon, which is a mesh of its own.
      expect(corpse.skin.boneNames).toHaveLength(13);
      expect(weights.filter((_: number, i: number) => i % 4 === 0).every((v: number) => v === 1)).toBe(true);
      expect(g.players[0].hp).toBe(100);
    } finally {
      destroy();
    }
  },
);

test("an ANZAC in shorts is bare from the hem to his sock, with no puttee to leave only the knee showing", () => {
  const dressed = [0, 1, 2, 3].map((id) => {
    const { r, destroy } = modelScene("anzac", id),
      count = (name: string) => r.people[0].find((e: pc.GraphNode) => e.name.startsWith(name)).length,
      { shorts } = anzacDress(soldierLookFor(id));
    expect([count("rolled sock"), count("bare knee")]).toEqual(shorts ? [2, 2] : [0, 0]);
    if (shorts) expect(count("puttee")).toBe(0);
    destroy();
    return shorts;
  });
  expect(new Set(dressed).size).toBe(2);
});
