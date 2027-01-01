// Every soldier's trench cloak, drawn together: one draw an army for the men
// near the eye, one a few steps off, one for the distant stand-ins, and one a
// near shadow cascade. The page moves six points a man (src/cloak-motion.ts);
// the shader bends the cloth along them (src/cloak-shader.ts). Cloaks are in
// no soldier batch, so nothing here ever makes a batch again.
import * as pc from "playcanvas";
import { uploadInstances } from "../engine/render/used-upload";
import { cloakClothPixels, cloakClothSize } from "../cloak-cloth";
import { capeBake, capePixels } from "../cloak-cape";
import { cloakLink, cloakMesh, type CloakDetail } from "../cloak-geometry";
import { cloakArmyFor, cloakFade, cloakLooks, cloakPatch, type CloakArmy, type CloakCloth } from "../cloak-look";
import { classDress, classIndex, cloakFinish } from "../class-dress";
import { soldierClassIds, type SoldierClass } from "../soldier-classes";
import { cloakRules, hangCloak, moveCloak, newCloak, settleCloak, type CloakState, type CloakSurroundings } from "../cloak-motion";
import { cloakDiffusePS, cloakInstancingVS, cloakNormalVS, cloakStride, cloakTransformVS } from "../cloak-shader";
import { nearCascades, viewDistanceScale } from "../detail-budget";
import { setMaterialChunk } from "../engine/render/shader-chunks";
import { groundHeight } from "../map";
import { modelWear } from "../model-wear";
import type { Renderer } from "../rendering";
import { isKitFaction } from "../soldier-kit";
import { windStrength } from "../wind";
import { badgeOf, color, soldierCadence, wornClass, type SoldierRig } from "./shared";
import { finiteTangents } from "../engine/render/mesh-math";

/** Metres from the eye at which a cloak's full folds give way to the plainer sheet. */
export const cloakDetailRules = { near: 9 };

type Slot = CloakDetail | "shadow";
const slots: Slot[] = ["near", "mid", "far", "shadow"];
type Bucket = { instance: pc.MeshInstance; buffer: pc.VertexBuffer; data: Float32Array; count: number };
type Army = { buckets: Record<Slot, Bucket>; link: number };
/** One man's cloak: how it hangs, and what the shader last read of it. */
export type Cloak = { state: CloakState; army: CloakArmy; data: Float32Array; owed: number; far: boolean; link: number };

const semantics = [
  pc.SEMANTIC_ATTR2,
  pc.SEMANTIC_ATTR3,
  pc.SEMANTIC_ATTR6,
  pc.SEMANTIC_ATTR7,
  pc.SEMANTIC_ATTR9,
  pc.SEMANTIC_ATTR10,
  pc.SEMANTIC_ATTR11,
  pc.SEMANTIC_ATTR12,
  pc.SEMANTIC_ATTR14,
];
const skinSemantic = pc.SEMANTIC_ATTR8;

export class CloakView {
  readonly root = new pc.Entity("cloaks");
  private armies = new Map<CloakArmy, Army>();
  private worn = new Map<number, Cloak>();
  /** Bodies left lying keep theirs. */
  private left: Cloak[] = [];
  private around: CloakSurroundings = { windX: 0, windZ: 0, ground: 0 };
  private legs = new Float32Array(18);
  private matrix = new Float32Array(16);
  // The ground under a man lying down, lifted by what of him lies under his cloak.
  private lift = 0;
  private groundBelow = (x: number, z: number) => groundHeight(x, z, this.self.map) + this.lift;
  constructor(
    private self: Renderer,
    private capacity: number,
  ) {
    self.app.root.addChild(this.root);
  }

  /** Builds an army's meshes and material while the battle loads, not at the first sight of it. */
  prepare(faction: string | undefined) {
    this.army(cloakArmyFor(faction));
  }

  private army(name: CloakArmy) {
    let army = this.armies.get(name);
    if (army) return army;
    const { self } = this,
      material = clothMaterial(self, name),
      mid = this.mesh(name, "mid");
    const buckets = {} as Record<Slot, Bucket>;
    for (const slot of slots)
      buckets[slot] = this.bucket(slot === "mid" || slot === "shadow" ? mid : this.mesh(name, slot), material, slot);
    army = { buckets, link: cloakLink(cloakLooks[name]) };
    this.armies.set(name, army);
    return army;
  }

  private mesh(name: CloakArmy, detail: CloakDetail) {
    const { kitMeshes, app } = this.self,
      key = `cloak-${name}-${detail}`;
    let mesh = kitMeshes.get(key);
    if (!mesh) {
      const data = cloakMesh(name, detail);
      mesh = new pc.Mesh(app.graphicsDevice);
      mesh.setPositions(data.positions);
      mesh.setNormals(data.normals);
      mesh.setUvs(0, data.uvs);
      mesh.setColors(data.colors);
      mesh.setVertexStream(pc.SEMANTIC_TANGENT, finiteTangents(data.positions, data.normals, data.uvs, data.indices), 4);
      mesh.setVertexStream(skinSemantic, data.skin, 4);
      mesh.setIndices(data.indices);
      mesh.update(pc.PRIMITIVE_TRIANGLES);
      mesh.incRefCount();
      kitMeshes.set(key, mesh);
    }
    return mesh;
  }

  private bucket(mesh: pc.Mesh, material: pc.Material, slot: Slot): Bucket {
    const device = this.self.app.graphicsDevice,
      node = new pc.Entity(`cloaks ${slot}`),
      instance = new pc.MeshInstance(mesh, material, node),
      format = new pc.VertexFormat(
        device,
        semantics.map((semantic) => ({ semantic, components: 4, type: pc.TYPE_FLOAT32 })),
      ),
      buffer = new pc.VertexBuffer(device, format, this.capacity, { usage: pc.BUFFER_DYNAMIC });
    this.root.addChild(node);
    instance.setInstancing(buffer);
    instance.instancingCount = 0;
    if (slot === "shadow") {
      // In the shadow maps only, both near cascades (src/detail-budget.ts).
      instance.castShadow = true;
      instance.shadowCascadeMask = nearCascades;
      this.self.app.scene.layers.getLayerById(pc.LAYERID_WORLD)!.addShadowCasters([instance]);
    } else {
      instance.castShadow = false;
      node.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: true });
    }
    return { instance, buffer, data: new Float32Array(this.capacity * cloakStride), count: 0 };
  }

  private draw(cloak: Cloak, slot: Slot) {
    const bucket = this.army(cloak.army).buckets[slot];
    if (bucket.count >= this.capacity) return;
    bucket.data.set(cloak.data, bucket.count++ * cloakStride);
  }

  private cloakOf(id: number, faction: string | undefined, badge: "blue" | "red" | undefined, cls: SoldierClass) {
    const army = cloakArmyFor(faction);
    let cloak = this.worn.get(id);
    if (!cloak || cloak.army !== army) {
      cloak = { state: newCloak(id), army, data: new Float32Array(cloakStride), owed: 0, far: false, link: 0 };
      this.worn.set(id, cloak);
      cloak.data[30] = cloakFade(id);
      cloak.data[31] = 0.7 + 0.6 * (cloakFade(id * 7 + 1) - 0.92) * 6.25;
      cloak.data[33] = (id * 2.399) % 6.283;
    }
    // The training figures all wear the one pattern.
    const worn = isKitFaction(faction) ? cls : "rifleman",
      link = this.army(army).link * classDress[worn].length;
    // Another class, another cut: it is hung afresh.
    if (cloak.link !== link) {
      cloak.link = cloak.data[35] = link;
      cloak.state.hung = false;
    }
    cloak.data[34] = (badge === "blue" ? 1 : badge ? 0 : 64) + 2 * classIndex(worn);
    return cloak;
  }

  /** The wind where a man stands, metres a second. */
  private windAt(x: number, z: number) {
    const { wind, simSeconds } = this.self,
      speed = windStrength(wind, simSeconds, x, z) * cloakRules.windSpeed;
    this.around.windX = wind.dir.x * speed;
    this.around.windZ = wind.dir.z * speed;
    return speed;
  }

  // The shader's copy: the body's matrix by rows, then the strings.
  private write(cloak: Cloak, m: ArrayLike<number>) {
    const { data, state } = cloak;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) data[r * 4 + c] = m[c * 4 + r];
    data.set(state.at, 12);
    data[32] = state.flutter;
  }

  /**
   * A stand-in's cloak: no strings to move, only a lean for its pace and the
   * wind. `key` is the stand-in's kit; `swing` its legs' angle, radians.
   */
  standIn(id: number | undefined, key: string, x: number, y: number, z: number, yaw: number, pace: number, swing: number, drop: number) {
    // A star: a spy, who shows no patch (src/render/shared.ts badgeOf).
    const [team, kit] = key.split("|", 2) as ["blue" | "red" | "blue*" | "red*", string],
      [army, cls] = kit.split("-", 2) as [string, SoldierClass],
      badge = team === "blue" || team === "red" ? this.self.shownTeam({ team }) : undefined,
      cloak = this.cloakOf(id ?? (team === "blue" ? -1 : -2), army, badge, cls),
      m = this.matrix,
      a = (yaw * Math.PI) / 180,
      sin = Math.sin(a),
      cos = Math.cos(a),
      speed = this.windAt(x, z),
      { windX, windZ } = this.around;
    m.fill(0);
    m[0] = cos;
    m[2] = -sin;
    m[5] = 1;
    m[8] = sin;
    m[10] = cos;
    m[12] = x;
    m[13] = y + 1.02 - drop;
    m[14] = z;
    m[15] = 1;
    const { link } = cloak,
      { at } = cloak.state;
    hangCloak(cloak.state, m, link);
    // The air's push back along his heading and across it, as a slope.
    const back = Math.min(1, Math.max(0, (cloakRules.drag / cloakRules.gravity) * (pace + windX * sin + windZ * cos))),
      side = (cloakRules.drag / cloakRules.gravity) * (windX * cos - windZ * sin) * 0.6,
      stir = 0.05 * pace * 0.2 + 0.02;
    for (let i = 0; i < 2; i++)
      for (let k = 0; k < 3; k++) {
        const o = i * 9 + k * 3,
          hang = link * (k + 1),
          t = back + stir * Math.sin(this.self.simSeconds * 5 + k * 0.8 + cloak.data[33]) + (i ? -1 : 1) * swing * 0.12 * k,
          short = 1 / Math.sqrt(1 + t * t + side * side),
          low = at[o + 1] + hang * (1 - short),
          under = Math.max(0, y + 0.03 - low),
          push = hang * t * short + under * 0.8;
        at[o] += sin * push + cos * side * hang * short;
        at[o + 1] = low + under;
        at[o + 2] += cos * push - sin * side * hang * short;
      }
    cloak.state.flutter = Math.min(1, (speed + pace) / 7);
    cloak.far = true;
    this.write(cloak, m);
    this.draw(cloak, "far");
  }

  private joint(joint: pc.GraphNode, at: number) {
    const p = joint.getPosition();
    this.legs[at] = p.x;
    this.legs[at + 1] = p.y;
    this.legs[at + 2] = p.z;
  }

  /** The same six joints from a falling body's thighs and calves, each pinned at its middle with -y down the limb. */
  private fallenLegs(bones: pc.GraphNode[], at: number[]) {
    for (let i = 0; i < 4; i++) {
      const m = bones[at[i]].getWorldTransform().data,
        o = (i >> 1) * 9;
      for (let a = 0; a < 3; a++) {
        if (!(i & 1)) this.legs[o + a] = m[12 + a] + m[4 + a] * 0.21;
        this.legs[o + 3 + (i & 1) * 3 + a] = m[12 + a] - m[4 + a] * 0.21;
      }
    }
  }

  /** Moves the cloak of a man drawn in full, and queues it for this frame. */
  private wear(cloak: Cloak, rig: SoldierRig, x: number, y: number, z: number, seated: boolean, dt: number) {
    const m = rig.upper.getWorldTransform().data,
      { around, legs } = this;
    this.windAt(x, z);
    for (let i = 0; i < 2; i++) {
      const leg = rig.legs[i];
      this.joint(leg.hip, i * 9);
      this.joint(leg.knee, i * 9 + 3);
      this.joint(leg.ankle, i * 9 + 6);
    }
    around.legs = legs;
    around.ground = seated ? rig.hips.getPosition().y - 0.1 : y;
    around.groundAt = m[5] < 0.6 && !seated ? this.groundBelow : undefined;
    this.lift = Math.max(0, m[9]) * 0.1;
    // Back from a stand-in he keeps the swing he was drawn with.
    if (cloak.far) {
      cloak.far = false;
      cloak.state.x = m[12];
      cloak.state.y = m[13];
      cloak.state.z = m[14];
      cloak.state.speed.fill(0);
    }
    moveCloak(cloak.state, m, cloak.link, around, dt);
    this.write(cloak, m);
  }

  /** A fallen man's cloak goes with his body: its owner gets a fresh one with his next life. */
  take(id: number) {
    const cloak = this.worn.get(id);
    this.worn.delete(id);
    return cloak;
  }

  /** Lays it over a body whose fall is done: it moves no more. */
  lay(cloak: Cloak, torso: pc.Mat4, max: number) {
    const m = this.matrix;
    m.set(torso.data);
    for (let a = 0; a < 3; a++) m[12 + a] += m[4 + a] * 0.08;
    const { around } = this;
    around.windX = around.windZ = 0;
    around.legs = undefined;
    around.groundAt = this.groundBelow;
    this.lift = 0.1;
    hangCloak(cloak.state, m, cloak.link);
    for (let i = 0; i < 20; i++) moveCloak(cloak.state, m, cloak.link, around, 0.04);
    cloak.state.flutter = 0;
    this.write(cloak, m);
    this.left.push(cloak);
    if (this.left.length > max) this.left.shift();
  }

  /** Queues a cloak for the eye, where it can see it, and for its shadow. */
  private place(cloak: Cloak, x: number, y: number, z: number, eye: pc.Vec3, look: pc.Vec3, scale: number) {
    const dx = x - eye.x,
      dy = y - eye.y,
      dz = z - eye.z,
      d = Math.sqrt(dx * dx + dy * dy + dz * dz) * scale;
    if (d < 6 || dx * look.x + dy * look.y + dz * look.z > 0) this.draw(cloak, d < cloakDetailRules.near ? "near" : "mid");
    this.draw(cloak, "shadow");
  }

  /** Once a frame, when every soldier stands where he will be drawn. */
  frame(dt: number) {
    const { self } = this,
      g = self.activeGame,
      eye = self.camera.getPosition(),
      look = self.camera.forward,
      fov = self.camera.camera?.fov ?? 70,
      scale = viewDistanceScale(fov);
    if (!g) return this.flush();
    for (const p of g.players) {
      const rig = self.soldiers[p.id],
        root = self.people[p.id];
      if (!rig || !root || rig.standIn || root.getLocalScale().x === 0) continue;
      const cloak = this.cloakOf(p.id, p.faction, badgeOf(self, p), wornClass(p, self.actorKits.get(p.id))),
        at = root.getPosition();
      cloak.owed += dt;
      const { every } = soldierCadence(p.id === self.localPlayerId, at.x - eye.x, at.y + 1 - eye.y, at.z - eye.z, look, fov < 45);
      if (every < 4 || !cloak.state.hung || (self.drawCount + p.id) % every === 0) {
        this.wear(cloak, rig, at.x, at.y, at.z, p.sidecar !== undefined, cloak.owed);
        cloak.owed = 0;
      }
      this.place(cloak, at.x, at.y + 1, at.z, eye, look, scale);
    }
    for (const body of self.casualties) {
      const { cloak } = body,
        bone = body.bones[body.settle?.torso ?? -1];
      if (!cloak || !bone || !body.entity.enabled) continue;
      // The bone sits in the middle of the chest (ragdollPose, casualties.ts).
      const m = this.matrix;
      m.set(bone.getWorldTransform().data);
      for (let a = 0; a < 3; a++) m[12 + a] -= m[4 + a] * 0.22 + m[8 + a] * 0.045;
      // No wind under the cloak of a man on the ground: it lay over the fallen like a tent.
      this.around.windX = this.around.windZ = 0;
      this.fallenLegs(body.bones, body.settle!.legs);
      this.around.legs = this.legs;
      this.around.groundAt = this.groundBelow;
      this.lift = Math.max(0, m[9]) * 0.12;
      settleCloak(cloak.state, m, cloak.link, this.around, dt);
      this.write(cloak, m);
      this.place(cloak, m[12], m[13], m[14], eye, look, scale);
    }
    for (const cloak of this.left) {
      const { data } = cloak,
        d = Math.hypot(data[3] - eye.x, data[7] - eye.y, data[11] - eye.z) * scale;
      this.draw(cloak, d < 40 ? "mid" : "far");
    }
    this.flush();
  }

  private flush() {
    for (const { buckets } of this.armies.values())
      for (const slot of slots) {
        const b = buckets[slot];
        b.instance.instancingCount = b.count;
        b.instance.visible = b.count > 0;
        uploadInstances(b.buffer, b.data, b.count);
        b.count = 0;
      }
  }

  /** Cloaks drawn last frame, by how they were drawn. */
  drawn() {
    const n: Record<Slot, number> = { near: 0, mid: 0, far: 0, shadow: 0 };
    for (const { buckets } of this.armies.values()) for (const slot of slots) n[slot] += buckets[slot].instance.instancingCount;
    return n;
  }

  /** Nothing is drawn until the next frame() (the stand-ins behind the briefing are hidden). */
  hide() {
    for (const { buckets } of this.armies.values())
      for (const slot of slots) {
        buckets[slot].count = 0;
        buckets[slot].instance.instancingCount = 0;
        buckets[slot].instance.visible = false;
      }
  }

  destroy() {
    const layer = this.self.app.scene.layers.getLayerById(pc.LAYERID_WORLD)!;
    for (const { buckets } of this.armies.values()) {
      layer.removeShadowCasters([buckets.shadow.instance]);
      buckets.shadow.instance.destroy();
      for (const slot of slots) buckets[slot].buffer.destroy();
    }
    this.armies.clear();
    this.root.destroy();
  }
}

/** A cloth's weave, and the picture of a whole cloak of it: from the worker when it baked them, else drawn here. */
export function installCloakCloth(self: Renderer, cloth: CloakCloth) {
  if (self.textures.has(`cloak-${cloth}-diffuse`)) return;
  const baker = self.surfaceBaker?.live ? self.surfaceBaker : undefined,
    data = baker ? undefined : cloakClothPixels(cloth);
  const weave = self.texture(`cloak-${cloth}-diffuse`, cloakClothSize, cloakClothSize, () => data);
  baker?.fill(weave, `cloak-${cloth}`, "diffuse");
  const kind = capeBake(cloth, self.weaponBakeSizes?.walnut !== 512),
    size = Number(kind.split("-")[2]),
    cape = self.texture(`cape-${cloth}`, size, size, () => (baker ? undefined : capePixels(cloth, size)), false);
  // Slopes in two channels, which leaves two for the light and the mud.
  cape.type = pc.TEXTURETYPE_SWIZZLEGGGR;
  baker?.fill(cape, kind, "normal");
}

function clothMaterial(self: Renderer, army: CloakArmy) {
  const key = `cloak-${army}`;
  let m = self.materials.get(key) as pc.StandardMaterial | undefined;
  if (m) return m;
  const look = cloakLooks[army],
    wear = modelWear(self.map),
    linear = (hex: string) => {
      const c = color(hex);
      return [c.r ** 2.2, c.g ** 2.2, c.b ** 2.2];
    };
  installCloakCloth(self, look.cloth);
  m = new pc.StandardMaterial();
  m.diffuse = color(look.tint);
  m.diffuseMap = self.textures.get(`cloak-${look.cloth}-diffuse`)!;
  m.normalMap = self.textures.get(`cape-${look.cloth}`)!;
  m.setParameter("cloakCape", m.normalMap);
  m.bumpiness = 0.9;
  m.diffuseVertexColor = true;
  // Proofed cotton has a dull shine, and rain makes both shine.
  m.gloss = (look.cloth === "wool" ? 0.12 : 0.34) + (self.raining ? 0.16 : 0);
  m.specular = color(self.raining ? "#3d413c" : look.cloth === "wool" ? "#1d1d1b" : "#34342e");
  m.cull = pc.CULLFACE_NONE;
  m.twoSidedLighting = true;
  m.setParameter("cloakLining", linear(look.lining));
  m.setParameter("cloakMetal", linear(look.metal));
  m.setParameter("cloakBlue", linear(cloakPatch.blue));
  m.setParameter("cloakRed", linear(cloakPatch.red));
  const dress = soldierClassIds.map((cls) => classDress[cls]);
  m.setParameter(
    "cloakDye[0]",
    dress.flatMap((d) => [...linear(d.cloak ?? look.tint), cloakFinish(d)]),
  );
  m.setParameter(
    "cloakWidth[0]",
    dress.map((d) => d.width),
  );
  m.setParameter("cloakWet", self.raining ? 1 : 0);
  m.setParameter("wearSoil", wear.soil);
  m.setParameter("wearDust", wear.dust);
  m.setParameter("wearAmount", [wear.soilAmount, wear.dustAmount]);
  setMaterialChunk(m, "transformInstancingVS", cloakInstancingVS);
  setMaterialChunk(m, "transformVS", cloakTransformVS);
  setMaterialChunk(m, "normalVS", cloakNormalVS);
  setMaterialChunk(m, "diffusePS", cloakDiffusePS);
  "abcdefghi".split("").forEach((row, i) => m!.setAttribute(`cloak_${row}`, semantics[i]));
  m.setAttribute("cloak_skin", skinSemantic);
  m.update();
  self.materials.set(key, m);
  return m;
}
