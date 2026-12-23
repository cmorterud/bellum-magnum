import * as pc from "playcanvas";
import { refillMesh } from "./engine/render/used-upload";
import type { MapDefinition } from "./map";
import { aircraftAt, RatPack, ratRules, type Aircraft, type AircraftType, type V3 } from "./sky-life";

// Everything in sky-life.ts drawn as boxes in one dynamic mesh: one draw
// call, no shadows, no colliders. Each box is 24 vertices in a fixed index
// pattern, so the index buffer never changes; a frame writes only the
// boxes it uses and trims the draw count to them.

// A box in a model's own space (nose toward -z, up +y): centre, size,
// colour, and which part it is (propellers spin).
export type Part = { c: [number, number, number]; s: [number, number, number]; color: string; part?: "prop" };

const linear = (hex: string) => [1, 3, 5].map((i) => (parseInt(hex.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];

const markingParts = (marking: AircraftType["marking"], x: number, y: number, z: number, size: number, below: boolean): Part[] => {
  const dy = below ? -1 : 1,
    layer = (k: number) => y + dy * (0.065 + k * 0.004);
  if (marking === "cross") {
    // A black cross on a white square (the 1916-17 Eisernes Kreuz).
    return [
      { c: [x, layer(0), z], s: [size, 0.01, size], color: "#e8e6dc" },
      { c: [x, layer(1), z], s: [size * 0.8, 0.01, size * 0.24], color: "#151515" },
      { c: [x, layer(1), z], s: [size * 0.24, 0.01, size * 0.8], color: "#151515" },
    ];
  }
  // Rings from the outside in: British red-white-blue reads outer blue, French outer red.
  const [outer, centre] = marking === "roundel" ? ["#25346b", "#b3261e"] : ["#b3261e", "#25346b"];
  return [
    { c: [x, layer(0), z], s: [size, 0.01, size], color: outer },
    { c: [x, layer(1), z], s: [size * 0.66, 0.01, size * 0.66], color: "#ece9df" },
    { c: [x, layer(2), z], s: [size * 0.33, 0.01, size * 0.33], color: centre },
  ];
};

// The three airframes, from a type's colours and markings.
export function airframeParts(type: AircraftType): Part[] {
  const f = type.fabric,
    m = type.metal,
    wood = "#3b2e22",
    dark = "#1d1c1a";
  const parts: Part[] = [];
  const add = (c: Part["c"], s: Part["s"], color: string, part?: Part["part"]) => parts.push({ c, s, color, ...(part ? { part } : {}) });
  const span = type.kind === "twoSeater" ? 12.6 : type.kind === "scout" ? 9 : 9.5,
    length = type.kind === "twoSeater" ? 7.2 : 6.6;
  const nose = -length / 2;
  // Fuselage tapering to the tail in three steps, cowling and propeller.
  add([0, 0, nose + 1.6], [0.95, 1.0, 2.6], f);
  add([0, 0.05, nose + 3.9], [0.75, 0.8, 2.2], f);
  add([0, 0.1, nose + 5.9], [0.45, 0.5, 2.0], f);
  add([0, 0, nose + 0.25], [1.0, 1.0, 0.55], m);
  add([0, 0, nose - 0.1], [type.kind === "twoSeater" ? 2.9 : 2.5, 0.2, 0.06], wood, "prop");
  // Cockpits: one for a scout, two in a two-seater.
  add([0, 0.52, nose + 2.4], [0.55, 0.06, 0.7], dark);
  if (type.kind === "twoSeater") add([0, 0.47, nose + 3.6], [0.55, 0.06, 0.7], dark);
  if (type.kind === "monoplane") {
    add([0, -0.15, nose + 1.9], [span, 0.1, 1.85], f);
    parts.push(
      ...markingParts(type.marking, span * 0.36, -0.15, nose + 1.9, 1.1, false),
      ...markingParts(type.marking, -span * 0.36, -0.15, nose + 1.9, 1.1, false),
    );
    parts.push(
      ...markingParts(type.marking, span * 0.36, -0.15, nose + 1.9, 1.1, true),
      ...markingParts(type.marking, -span * 0.36, -0.15, nose + 1.9, 1.1, true),
    );
    add([0, 0.55, nose + 1.6], [0.06, 0.7, 0.06], wood);
  } else {
    // Biplane: upper and lower wings, interplane struts. A Nieuport-style
    // scout's lower wing is a narrow sesquiplane one.
    const chord = type.kind === "twoSeater" ? 1.75 : 1.5,
      lowerSpan = type.kind === "scout" ? span * 0.88 : span * 0.92;
    const lowerChord = type.marking === "cocarde" ? chord * 0.55 : chord;
    add([0, 1.05, nose + 1.9], [span, 0.11, chord], f);
    add([0, -0.5, nose + 2.05], [lowerSpan, 0.11, lowerChord], f);
    for (const x of type.kind === "twoSeater" ? [-4.6, -2.2, 2.2, 4.6] : [-3.1, 3.1]) add([x, 0.27, nose + 1.95], [0.07, 1.5, 0.08], wood);
    add([-0.35, 0.75, nose + 1.6], [0.06, 0.6, 0.06], wood);
    add([0.35, 0.75, nose + 1.6], [0.06, 0.6, 0.06], wood);
    const mx = span * 0.36;
    parts.push(
      ...markingParts(type.marking, mx, 1.05, nose + 1.9, chord * 0.85, false),
      ...markingParts(type.marking, -mx, 1.05, nose + 1.9, chord * 0.85, false),
    );
    parts.push(
      ...markingParts(type.marking, mx * 0.95, -0.5, nose + 2.05, lowerChord * 0.85, true),
      ...markingParts(type.marking, -mx * 0.95, -0.5, nose + 2.05, lowerChord * 0.85, true),
    );
  }
  // Tail: tailplane, fin and a rudder in national colours.
  add([0, 0.12, nose + 6.6], [type.kind === "twoSeater" ? 3.6 : 3, 0.08, 1.0], f);
  add([0, 0.6, nose + 6.7], [0.08, 0.95, 0.85], f);
  if (type.marking === "cross") {
    add([0, 0.55, nose + 7.2], [0.08, 1.05, 0.38], "#e8e6dc");
    add([0, 0.55, nose + 7.2], [0.1, 0.7, 0.14], "#151515");
    add([0, 0.55, nose + 7.2], [0.1, 0.14, 0.32], "#151515");
  } else {
    const order = type.marking === "roundel" ? ["#25346b", "#ece9df", "#b3261e"] : ["#25346b", "#ece9df", "#b3261e"];
    order.forEach((color, i) => add([0, 0.55, nose + 7.05 + i * 0.12], [0.08, 1.05, 0.12], color));
  }
  // Undercarriage: two wheels on V legs.
  for (const x of [-0.75, 0.75]) {
    add([x, -1.15, nose + 1.4], [0.12, 0.62, 0.62], dark);
    add([x * 0.7, -0.75, nose + 1.4], [0.06, 0.7, 0.06], wood);
  }
  return parts;
}

export const ratParts: Part[] = [
  { c: [0, 0.05, 0], s: [0.08, 0.075, 0.2], color: "#3d352d" },
  { c: [0, 0.045, -0.135], s: [0.055, 0.055, 0.08], color: "#4a4036" },
  { c: [0, 0.018, 0.2], s: [0.014, 0.014, 0.2], color: "#5a4a40" },
];

export const skyLifeCaps = { boxes: 640, aircraft: 4 };

// Box corners and faces: 6 faces x 4 corners.
const faces: [number[], number[], number[]][] = [
  [
    [1, 0, 0],
    [0, 1, 0],
    [0, 0, 1],
  ],
  [
    [-1, 0, 0],
    [0, 0, 1],
    [0, 1, 0],
  ],
  [
    [0, 1, 0],
    [0, 0, 1],
    [1, 0, 0],
  ],
  [
    [0, -1, 0],
    [1, 0, 0],
    [0, 0, 1],
  ],
  [
    [0, 0, 1],
    [1, 0, 0],
    [0, 1, 0],
  ],
  [
    [0, 0, -1],
    [0, 1, 0],
    [1, 0, 0],
  ],
];

// Writes boxes, transformed, into flat arrays: the pure half, testable without a GPU.
export class BoxWriter {
  readonly positions: Float32Array;
  readonly normals: Float32Array;
  readonly colors: Uint8Array;
  readonly indices: Uint16Array;
  count = 0;
  private colorCache = new Map<string, [number, number, number]>();
  constructor(readonly capacity: number) {
    if (capacity * 24 > 65535) throw Error("Too many boxes");
    this.positions = new Float32Array(capacity * 72);
    this.normals = new Float32Array(capacity * 72);
    this.colors = new Uint8Array(capacity * 96);
    this.indices = new Uint16Array(capacity * 36);
    for (let b = 0; b < capacity; b++)
      for (let f = 0; f < 6; f++) {
        const v = b * 24 + f * 4;
        this.indices.set([v, v + 1, v + 2, v, v + 2, v + 3], b * 36 + f * 6);
      }
  }
  begin() {
    this.count = 0;
  }
  // Basis: right (r), up (u) and back (k, = -nose) in world space, origin o, scale.
  model(parts: readonly Part[], o: V3, basis: number[], scale: number, prop = 0) {
    for (const p of parts) {
      if (this.count >= this.capacity) return;
      const cx = p.c[0] * scale,
        cy = p.c[1] * scale,
        cz = p.c[2] * scale,
        sx = p.s[0] * scale,
        sy = p.s[1] * scale,
        sz = p.s[2] * scale;
      // Local axes of the box itself (identity unless a prop turns).
      let ax = [1, 0, 0],
        ay = [0, 1, 0];
      const az = [0, 0, 1];
      if (p.part === "prop") {
        const c = Math.cos(prop),
          s = Math.sin(prop);
        ax = [c, s, 0];
        ay = [-s, c, 0];
      }
      this.box(cx, cy, cz, sx, sy, sz, ax, ay, az, o, basis, this.tint(p.color));
    }
  }
  private tint(hex: string) {
    let c = this.colorCache.get(hex);
    if (!c) this.colorCache.set(hex, (c = linear(hex)));
    return c;
  }
  private box(
    cx: number,
    cy: number,
    cz: number,
    sx: number,
    sy: number,
    sz: number,
    ax: number[],
    ay: number[],
    az: number[],
    o: V3,
    B: number[],
    tint: number[],
  ) {
    const b = this.count++,
      P = this.positions,
      N = this.normals,
      C = this.colors;
    const R = Math.round(tint[0] * 255),
      G = Math.round(tint[1] * 255),
      Bl = Math.round(tint[2] * 255);
    // Local box axis -> model space -> world.
    const toWorld = (x: number, y: number, z: number, out: number[], at: number, add: boolean) => {
      const mx = (add ? cx : 0) + ax[0] * x + ay[0] * y + az[0] * z;
      const my = (add ? cy : 0) + ax[1] * x + ay[1] * y + az[1] * z;
      const mz = (add ? cz : 0) + ax[2] * x + ay[2] * y + az[2] * z;
      out[at] = (add ? o.x : 0) + B[0] * mx + B[3] * my + B[6] * mz;
      out[at + 1] = (add ? o.y : 0) + B[1] * mx + B[4] * my + B[7] * mz;
      out[at + 2] = (add ? o.z : 0) + B[2] * mx + B[5] * my + B[8] * mz;
    };
    const tmp = [0, 0, 0];
    for (let f = 0; f < 6; f++) {
      const [n, u, v] = faces[f];
      toWorld(n[0], n[1], n[2], tmp, 0, false);
      const shade = n[1] < 0 ? 0.7 : 1;
      for (let k = 0; k < 4; k++) {
        const p = k === 0 || k === 3 ? -1 : 1,
          q = k < 2 ? -1 : 1,
          i = (b * 24 + f * 4 + k) * 3;
        toWorld(
          ((n[0] + u[0] * p + v[0] * q) * sx) / 2,
          ((n[1] + u[1] * p + v[1] * q) * sy) / 2,
          ((n[2] + u[2] * p + v[2] * q) * sz) / 2,
          P as unknown as number[],
          i,
          true,
        );
        N[i] = tmp[0];
        N[i + 1] = tmp[1];
        N[i + 2] = tmp[2];
        const c = (b * 24 + f * 4 + k) * 4;
        C[c] = R * shade;
        C[c + 1] = G * shade;
        C[c + 2] = Bl * shade;
        C[c + 3] = 255;
      }
    }
  }
}

// Heading (yaw, nose toward (sin yaw, 0, -cos yaw)), nose pitch up and bank
// to the right, as world right/up/back columns.
export function basisFor(yaw: number, pitch: number, roll: number): number[] {
  const cy = Math.cos(yaw),
    sy = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  const f = [sy * cp, sp, -cy * cp];
  const r0 = [cy, 0, sy];
  const u0 = [r0[1] * f[2] - r0[2] * f[1], r0[2] * f[0] - r0[0] * f[2], r0[0] * f[1] - r0[1] * f[0]];
  // Bank right: right dips, up leans right.
  const r = [r0[0] * cr - u0[0] * sr, r0[1] * cr - u0[1] * sr, r0[2] * cr - u0[2] * sr];
  const u = [u0[0] * cr + r0[0] * sr, u0[1] * cr + r0[1] * sr, u0[2] * cr + r0[2] * sr];
  return [r[0], r[1], r[2], u[0], u[1], u[2], -f[0], -f[1], -f[2]];
}

export class SkyLifeView {
  readonly root: pc.Entity;
  private writer = new BoxWriter(skyLifeCaps.boxes);
  private mesh: pc.Mesh;
  private material: pc.StandardMaterial;
  private airframes = new Map<AircraftType, Part[]>();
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
  }
  // `called`: fighters on a strafing run, drawn before the passers-by.
  draw(dt: number, seconds: number, eye: V3, soldiers: readonly V3[], called: readonly Aircraft[] = []) {
    const w = this.writer;
    w.begin();
    // Aircraft.
    const planes = aircraftAt(this.map, seconds, this.planes);
    for (const p of [...called, ...planes].slice(0, skyLifeCaps.aircraft)) {
      let parts = this.airframes.get(p.type);
      if (!parts) this.airframes.set(p.type, (parts = airframeParts(p.type)));
      w.model(parts, p, basisFor(p.yaw, p.pitch, p.roll), 1, p.prop);
    }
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
    this.root.destroy();
    this.mesh.destroy();
    this.material.destroy();
  }
}
