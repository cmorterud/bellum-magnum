import * as pc from "playcanvas";
import { refillMesh } from "./engine/render/used-upload";
import type { MapDefinition } from "./map";
import { basisFor, BoxWriter, type Part } from "./sky-boxes";
import type { SkyPlanes } from "./sky-planes-view";
import { aircraftAt, RatPack, ratRules, type Aircraft, type V3 } from "./sky-life";

// Everything in sky-life.ts drawn. The aeroplanes are one mesh for each type
// (src/sky-planes-view.ts), made as the battle begins; rats and propellers are boxes
// in one dynamic mesh: one draw call. No shadows, no colliders. Each box is 24
// vertices in a fixed index pattern, so the index buffer never changes; a
// frame writes only the boxes it uses and trims the draw count to them.

export const ratParts: Part[] = [
  { c: [0, 0.05, 0], s: [0.08, 0.075, 0.2], color: "#3d352d" },
  { c: [0, 0.045, -0.135], s: [0.055, 0.055, 0.08], color: "#4a4036" },
  { c: [0, 0.018, 0.2], s: [0.014, 0.014, 0.2], color: "#5a4a40" },
];

export const skyLifeCaps = { boxes: 128, aircraft: 4 };

export class SkyLifeView {
  readonly root: pc.Entity;
  private writer = new BoxWriter(skyLifeCaps.boxes);
  private mesh: pc.Mesh;
  private material: pc.StandardMaterial;
  private overhead?: SkyPlanes;
  private gone = false;
  private planes: Aircraft[] = [];
  readonly rats: RatPack;
  private lastCount = -1;
  stats = { aircraft: 0, rats: 0, boxes: 0 };
  constructor(
    app: pc.AppBase,
    parent: pc.Entity,
    readonly map: MapDefinition,
    readonly quality: string,
    private ground: (x: number, z: number) => number,
  ) {
    this.root = new pc.Entity("sky and trench life");
    parent.addChild(this.root);
    this.rats = new RatPack(map, ratRules.count[quality] ?? ratRules.count.medium);
    const material = (this.material = new pc.StandardMaterial());
    material.diffuseVertexColor = true;
    material.gloss = 0.15;
    material.update();
    const mesh = (this.mesh = new pc.Mesh(app.graphicsDevice));
    mesh.setPositions(this.writer.positions);
    mesh.setNormals(this.writer.normals);
    mesh.setColors32(this.writer.colors);
    mesh.setIndices(this.writer.indices);
    mesh.update(pc.PRIMITIVE_TRIANGLES, false);
    const entity = new pc.Entity("sky life mesh"),
      instance = new pc.MeshInstance(mesh, material, entity);
    instance.castShadow = false;
    // Spans the sky and moves every frame.
    instance.cull = false;
    entity.addComponent("render", { meshInstances: [instance], castShadows: false, receiveShadows: false });
    this.root.addChild(entity);
    // Fetched after the battle has started: the first of them is seconds away. Without it the sky is empty.
    void import("./sky-planes-view").then(
      (kit) => {
        if (!this.gone) this.overhead = new kit.SkyPlanes(app, this.root, map, material, skyLifeCaps.aircraft);
      },
      () => undefined,
    );
  }
  // `called`: those the battle flies itself (src/battle-planes.ts), drawn before the passers-by.
  draw(dt: number, seconds: number, eye: V3, soldiers: readonly V3[], called: readonly Aircraft[] = []) {
    const w = this.writer;
    w.begin();
    // Aircraft.
    const planes = aircraftAt(this.map, seconds, this.planes);
    this.overhead?.draw([...called, ...planes], w);
    this.stats.aircraft = called.length + planes.length;
    // Rats.
    this.rats.update(dt, seconds, eye, soldiers);
    for (const rat of this.rats.rats) {
      const y = this.ground(rat.x, rat.z);
      const scurry = rat.running ? Math.abs(Math.sin(seconds * 40 + rat.seed)) * 0.015 : 0;
      w.model(ratParts, { x: rat.x, y: y + scurry, z: rat.z }, basisFor(rat.dir > 0 ? Math.PI : 0, 0, 0), 1.1);
    }
    this.stats.rats = this.rats.rats.length;
    this.stats.boxes = w.count;
    this.upload();
  }
  private upload() {
    const w = this.writer,
      live = w.count;
    if (live === 0 && this.lastCount === 0) return;
    // At least one (degenerate) box keeps the draw valid for the shader warm-up.
    const boxes = Math.max(1, live);
    if (live === 0) w.positions.fill(0, 0, 72);
    refillMesh(
      this.mesh,
      { [pc.SEMANTIC_POSITION]: w.positions, [pc.SEMANTIC_NORMAL]: w.normals, [pc.SEMANTIC_COLOR]: w.colors },
      boxes * 24,
    );
    this.mesh.primitive[0].count = boxes * 36;
    this.lastCount = live;
  }
  destroy() {
    this.gone = true;
    this.root.destroy();
    this.overhead?.destroy();
    this.mesh.destroy();
    this.material.destroy();
  }
}
