import "../physics-ready.fixture";
import { expect, it, vi } from "vitest";
import * as pc from "playcanvas";
import { artilleryExplosionProfile, deformExplosion, runtimeMap } from "../destruction";
import { VisualWorkQueue } from "../engine/render/visual-work";
import { GroundShaper, groundCuts, groundMap } from "../ground-work";
import { groundHeight, testYard } from "../map";
import { TerrainPhysics } from "../physics";
import { Renderer } from "../rendering";
import { GroundWorker, groundInFlight, groundQuietMs } from "./client";
import type { GroundAnswer, GroundRequest } from "./protocol";

// A worker that answers when told to, so a test can shell the ground meanwhile.
class SlowWorker {
  onmessage: ((e: MessageEvent<GroundAnswer>) => void) | null = null;
  onerror: ((e: ErrorEvent) => void) | null = null;
  terminated = false;
  received: GroundRequest[] = [];
  private answers: GroundAnswer[] = [];
  private ground?: GroundShaper;
  postMessage(message: GroundRequest) {
    const m = structuredClone(message);
    this.received.push(m);
    if (m.type === "map") {
      this.ground = new GroundShaper(m.map, m.cuts);
      this.answers.push({ type: "ready", battlefield: m.battlefield });
    } else if (m.type === "cuts") this.ground!.restore(m.cuts);
    else if (m.type === "change") this.ground!.change(m.change);
    else this.answers.push({ type: "patch", ticket: m.ticket, patch: this.ground!.shape(m.key, m.craters) });
  }
  terminate() {
    this.terminated = true;
  }
  answer() {
    for (const data of this.answers.splice(0)) this.onmessage!({ data } as MessageEvent<GroundAnswer>);
  }
  get shapes() {
    return this.received.filter((m) => m.type === "shape").map((m) => m.key);
  }
}

function scene() {
  const map = runtimeMap(testYard),
    device = new pc.NullGraphicsDevice(),
    root = new pc.Entity(),
    physics = new TerrainPhysics(),
    port = new SlowWorker(),
    camera = new pc.Entity();
  let clock = 0;
  const worker = new GroundWorker(
    () => port,
    () => clock,
  );
  camera.setPosition(20, 2, 20);
  const r = Object.assign(Object.create(Renderer.prototype), {
    map,
    app: { graphicsDevice: device },
    mapRoot: root,
    camera,
    terrainPhysics: physics,
    terrainPatches: new Map(),
    visualWork: new VisualWorkQueue(),
    terrainWork: new Set<string>(),
    fallingTrees: [],
    boardVisuals: [],
    groundDecor: [],
    objectVisuals: new Map(),
    groundWorker: worker,
    material: () => new pc.StandardMaterial(),
    joint: (name: string, parent: pc.Entity) => {
      const entity = new pc.Entity(name);
      parent.addChild(entity);
      entity.addComponent = ((_type: string, options: any) => {
        Object.assign(entity, { render: options });
        return options;
      }) as any;
      return entity;
    },
  });
  for (let x = -2; x < 5; x++) for (let z = -2; z < 5; z++) r.rebuildTerrainPatch(`${x},${z}`);
  r.terrainBlocks.flush();
  const shell = (x: number, z: number) => {
    const change = deformExplosion(map, { x, y: groundHeight(x, z, map) + 0.02, z }, { ...artilleryExplosionProfile, damage: 0 }, () => 1)!;
    r.applyWorldChange(change);
    return change;
  };
  const drawn = (key: string) => {
    r.terrainBlocks.flush();
    return [...r.terrainBlocks.blockOf(key).parts.get(key).positions];
  };
  const floor = (x: number, z: number) => 3 - physics.ray({ x, y: 3, z }, { x, y: -4, z }) * 7;
  const settle = () => {
    for (let i = 0; i < 40 && (r.terrainWork.size || worker.repaint.size); i++) {
      port.answer();
      r.flushTerrainWork();
    }
  };
  const wait = (ms: number) => (clock += ms);
  const close = () => {
    r.terrainBlocks.destroy();
    root.destroy();
    physics.destroy();
    device.destroy();
  };
  return { map, r, worker, port, shell, drawn, floor, settle, wait, close };
}
const now = (map: Parameters<typeof groundMap>[0], key: string) => [
  ...new GroundShaper(groundMap(map, "soil"), groundCuts(map)).shape(key).positions,
];

it("draws and collides the worker's ground, asking for the nearest patches first and a few at a time", () => {
  const { map, r, worker, port, shell, drawn, floor, settle, close } = scene();
  r.startGroundWorker();
  expect(worker.live).toBe(false);
  port.answer();
  expect(worker.live).toBe(true);
  const change = shell(8, 8);
  expect(change.patches.length).toBeGreaterThan(groundInFlight);
  expect(r.flushTerrainWork()).toBe(0);
  const away = (key: string) => Math.hypot(...key.split(",").map((n) => (Number(n) + 0.5) * 8 - 20));
  expect(port.shapes).toEqual([...change.patches].sort((a, b) => away(a) - away(b)).slice(0, groundInFlight));
  // Asked for once, not every frame.
  r.flushTerrainWork();
  expect(port.shapes).toHaveLength(groundInFlight);
  expect(r.terrainWork.size).toBe(change.patches.length);
  settle();
  expect(r.terrainWork.size + worker.repaint.size).toBe(0);
  expect(floor(8, 8)).toBeCloseTo(groundHeight(8, 8, map), 3);
  for (const key of change.patches) expect(drawn(key)).toEqual(now(map, key));
  close();
});

it("keeps no copy of the ground the page shaped itself once the worker can shape it", () => {
  const { map, r, worker, port, shell, drawn, settle, close } = scene();
  // As when a battle is played again: the page shapes all the ground, and the worker is ready after.
  const kept = () => [...r.terrainPatches.values()].filter((patch) => patch.data).length;
  expect(kept()).toBeGreaterThan(0);
  r.startGroundWorker();
  port.answer();
  r.flushTerrainWork();
  expect(kept()).toBe(0);
  // The worker paints and shapes it as before.
  const change = shell(8, 8);
  settle();
  expect(r.terrainWork.size + worker.repaint.size).toBe(0);
  for (const key of change.patches) expect(drawn(key)).toEqual(now(map, key));
  close();
});

it("throws away ground that another shell has changed since it was asked for", () => {
  const { map, r, port, shell, drawn, floor, settle, close } = scene();
  r.startGroundWorker();
  port.answer();
  shell(8, 8);
  r.flushTerrainWork();
  // Shaped by the worker already, then hit again before the page takes it.
  const first = port.shapes[0];
  const again = shell(8.5, 8.5);
  expect(again.patches).toContain(first);
  port.answer();
  expect(r.flushTerrainWork()).toBe(0);
  expect(r.terrainWork.has(first)).toBe(true);
  settle();
  for (const key of again.patches) expect(drawn(key)).toEqual(now(map, key));
  expect(floor(8.5, 8.5)).toBeCloseTo(groundHeight(8.5, 8.5, map), 3);
  close();
});

it("sends all the cuts again when the worker's copy missed some", () => {
  const { map, r, port, shell, drawn, settle, close } = scene();
  r.startGroundWorker();
  port.answer();
  // A cut nobody told the renderer of.
  deformExplosion(map, { x: 6, y: 0.02, z: 6 }, { ...artilleryExplosionProfile, damage: 0 }, () => 1);
  const change = shell(8, 8);
  settle();
  expect(port.received.filter((m) => m.type === "cuts")).toHaveLength(1);
  for (const key of change.patches) expect(drawn(key)).toEqual(now(map, key));
  close();
});

it("keeps the worker when the page itself stood still, as on a laptop that slept", () => {
  const { map, r, worker, port, shell, drawn, settle, wait, close } = scene();
  r.startGroundWorker();
  port.answer();
  shell(8, 8);
  settle();
  const change = shell(10, 10);
  r.flushTerrainWork();
  wait(8 * 3600_000);
  // The first frame after it, before the answers are read.
  r.flushTerrainWork();
  expect(worker.lost).toBe(false);
  settle();
  for (const key of change.patches) expect(drawn(key)).toEqual(now(map, key));
  close();
});

it("goes back to shaping the ground on the page when the worker dies or goes quiet", () => {
  const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
  for (const how of ["dies", "goes quiet"]) {
    const { map, r, worker, port, shell, drawn, floor, settle, wait, close } = scene();
    r.startGroundWorker();
    port.answer();
    shell(8, 8);
    settle();
    const change = shell(10, 10);
    r.flushTerrainWork();
    if (how === "dies") port.onerror!({ message: "out of memory" } as ErrorEvent);
    else
      for (let quiet = 0; quiet <= groundQuietMs; quiet += 500) {
        expect(worker.lost).toBe(false);
        wait(500);
        r.flushTerrainWork();
      }
    for (let i = 0; i < 60 && (r.terrainWork.size || r.visualWork.size); i++) {
      r.flushTerrainWork();
      r.visualWork.flush();
    }
    expect(worker.lost).toBe(true);
    expect(port.terminated).toBe(true);
    expect(worker.repaint.size + r.terrainWork.size).toBe(0);
    for (const key of change.patches) expect(drawn(key)).toEqual(now(map, key));
    expect(floor(10, 10)).toBeCloseTo(groundHeight(10, 10, map), 3);
    close();
  }
  warn.mockRestore();
});
