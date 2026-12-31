// The aeroplanes over a battlefield, drawn: one mesh for each type
// (src/sky-plane-shape.ts) and a propeller among sky-life-view.ts's boxes.
// Fetched once a battle has begun.
import * as pc from "playcanvas";
import { fighters, mapAircraft, twoSeaters, type Aircraft, type AircraftType } from "./sky-life";
import { basisFor, type BoxWriter, type Part } from "./sky-boxes";
import { airframe, aircraftNose } from "./sky-plane-shape";
import type { MapDefinition } from "./map";
import { askForModel, blenderShown, modelHere } from "./model-files";

/** Made in Blender (art/sky_plane.py), a trial: only with `?blender`. */
const files: Record<string, string> = {
  "R.E.8": "re8",
  "B.E.2c": "be2c",
  "Avro 504": "avro504",
  "Halberstadt CL.II": "halberstadt",
  "Albatros D.V": "albatros",
  "Nieuport 11": "nieuport",
  "Fokker E.III": "eindecker",
};

type Solid = Record<"positions" | "normals" | "colors" | "indices", ArrayLike<number>>;

const propeller = (type: AircraftType): Part[] => [
  { c: [0, 0, aircraftNose(type) - 0.1], s: [type.kind === "twoSeater" ? 2.9 : 2.5, 0.2, 0.06], color: "#3b2e22", part: "prop" },
];

export class SkyPlanes {
  private made = new Map<AircraftType, { mesh: pc.Mesh; prop: Part[] }>();
  private baked: pc.Mesh[] = [];
  private toMake: { type: AircraftType; work: ReturnType<typeof airframe> }[];
  /** Frames still given to those made in Blender to come: none is overhead so soon. */
  private patience = 0;
  private flying: pc.Entity[] = [];
  private turned = new pc.Mat4();
  private turn = new pc.Quat();
  constructor(
    private app: pc.AppBase,
    private root: pc.Entity,
    map: MapDefinition,
    private material: pc.Material,
    private most: number,
  ) {
    const types = new Set([...(mapAircraft[map.id]?.types ?? []), ...Object.values(fighters), ...Object.values(twoSeaters)]);
    this.toMake = [...types].map((type) => ({ type, work: airframe(type) }));
    if (!blenderShown("vehicles")) return;
    this.patience = 300;
    void Promise.all([...types].map((type) => askForModel(files[type.name]))).then(() => (this.patience = 0));
  }
  /** One piece of one type to a frame, so that none of them holds a frame up. */
  private makeNext() {
    if (this.patience > 0) {
      this.patience--;
      return;
    }
    const next = this.toMake[0];
    if (!next) return;
    let shape: Solid | undefined = blenderShown("vehicles") ? modelHere(files[next.type.name])?.[0] : undefined;
    if (!shape) {
      const step = next.work.next();
      if (!step.done) return;
      shape = step.value;
    }
    this.toMake.shift();
    this.made.set(next.type, { mesh: this.bake(shape), prop: propeller(next.type) });
  }
  private bake(s: Solid) {
    const mesh = new pc.Mesh(this.app.graphicsDevice);
    mesh.setPositions(s.positions as number[]);
    mesh.setNormals(s.normals as number[]);
    mesh.setColors32(Uint8Array.from(s.colors, (c) => Math.min(255, Math.round(c * 255))));
    mesh.setIndices(s.indices as number[]);
    mesh.update(pc.PRIMITIVE_TRIANGLES);
    mesh.incRefCount();
    this.baked.push(mesh);
    return mesh;
  }
  draw(planes: readonly Aircraft[], boxes: BoxWriter) {
    this.makeNext();
    for (let i = 0; i < this.most; i++) this.show(i, planes[i], boxes);
  }
  private show(i: number, p: Aircraft | undefined, boxes: BoxWriter) {
    const kit = p && this.made.get(p.type);
    let e = this.flying[i];
    if (!p || !kit) {
      if (e) e.enabled = false;
      return;
    }
    if (!e) {
      e = this.flying[i] = new pc.Entity("aeroplane overhead");
      e.addComponent("render", {
        meshInstances: [new pc.MeshInstance(kit.mesh, this.material, e)],
        castShadows: false,
        receiveShadows: false,
      });
      this.root.addChild(e);
    }
    const drawn = e.render!.meshInstances[0],
      b = basisFor(p.yaw, p.pitch, p.roll);
    e.enabled = true;
    if (drawn.mesh !== kit.mesh) drawn.mesh = kit.mesh;
    this.turned.set([b[0], b[1], b[2], 0, b[3], b[4], b[5], 0, b[6], b[7], b[8], 0, 0, 0, 0, 1]);
    e.setPosition(p.x, p.y, p.z);
    e.setRotation(this.turn.setFromMat4(this.turned));
    boxes.model(kit.prop, p, b, 1, p.prop);
  }
  /** Call once its root is gone. */
  destroy() {
    for (const mesh of this.baked) mesh.destroy();
  }
}
