import * as pc from "playcanvas";
import { describe, expect, it } from "vitest";
import { modelScene } from "../tools/model-scene";
import { BattleFxCore, battleFxLimits } from "./battle-fx";
import { tankEngineVoice } from "./tank-audio";
import { hullGeometry, trackGeometry, trackPhases, trackPitch } from "./tank-geometry";
import { tankPlan } from "./tank-hud";
import { TankView } from "./tank-render";
import { tankRules, type TankModel } from "./tanks";

const models: TankModel[] = ["mark-iv", "a7v", "saint-chamond"];
const colours = { shoe: "#3b3833", wheel: "#4a463c", hub: "#2a2822" };

describe("tank look and feel", () => {
  it("build every hull and track as clean merged meshes", () => {
    for (const model of models)
      for (const data of [hullGeometry(model), trackGeometry(model, -1, 0, colours), trackGeometry(model, 1, 0.1, colours)]) {
        const vertices = data.positions.length / 3;
        expect(vertices, model).toBeGreaterThan(200);
        expect(data.normals.length).toBe(data.positions.length);
        expect(data.colors.length).toBe(vertices * 4);
        expect(Math.max(...data.indices)).toBeLessThan(Math.min(vertices, 65536));
        // Every normal is a unit vector: no folded quad left without one.
        for (let i = 0; i < data.normals.length; i += 3)
          expect(
            Math.abs(Math.hypot(data.normals[i], data.normals[i + 1], data.normals[i + 2]) - 1),
            `${model} normal ${i / 3}`,
          ).toBeLessThan(1e-4);
        // Colours are linear and in range.
        expect(data.colors.every((c) => c >= 0 && c <= 1)).toBe(true);
      }
  });

  it("run the track round so the last baked phase leads into the first", () => {
    for (const model of models) {
      const start = trackGeometry(model, 1, 0, colours).positions,
        end = trackGeometry(model, 1, trackPitch, colours).positions;
      expect(end.length).toBe(start.length);
      // One full shoe pitch on, every shoe and wheel is back where another stood.
      const key = (p: number[]) => {
        const set = new Set<string>();
        for (let i = 0; i < p.length; i += 3) set.add(`${p[i].toFixed(2)},${p[i + 1].toFixed(2)},${p[i + 2].toFixed(2)}`);
        return set;
      };
      const a = key(start),
        b = key(end);
      let shared = 0;
      for (const k of b) if (a.has(k)) shared++;
      expect(shared / b.size, model).toBeGreaterThan(0.9);
      expect(trackPhases).toBeGreaterThanOrEqual(8);
    }
  });

  it("sound the engine harder under load and fall silent when knocked out", () => {
    const ear = { x: 0, y: 0, z: 0 };
    const tank = { x: 10, y: 0, z: 0, speed: 0, effort: 0, state: "mobile" as const };
    const idle = tankEngineVoice(tank, ear, false)!,
      flat = tankEngineVoice({ ...tank, speed: tankRules.maxSpeed, effort: 1 }, ear, false)!;
    expect(flat.beat).toBeGreaterThan(idle.beat);
    expect(flat.level).toBeGreaterThan(idle.level);
    expect(flat.clank).toBeGreaterThan(idle.clank);
    expect(tankEngineVoice({ ...tank, state: "wreck" }, ear, false)).toBeUndefined();
    expect(tankEngineVoice({ ...tank, x: 400 }, ear, false)).toBeUndefined();
  });

  it("draw the commander's plan with the main gun's arc lit when it can fire", () => {
    const t = { model: "mark-iv" as const, yaw: 0, state: "mobile" as const };
    expect(tankPlan(t, 1.5, true, true)).toContain('class="gun ready"');
    expect(tankPlan(t, 0, false, false)).not.toContain("ready");
  });

  it("lay track ruts in a ring that keeps to its cap", () => {
    const core = new BattleFxCore(() => 0, { quality: "high", night: false, earth: [0.5, 0.4, 0.3] });
    for (let i = 0; i < battleFxLimits.ruts + 50; i++) core.rut({ x: i * 0.4, y: 0, z: 0 }, { x: 1, z: 0 }, 0.6, 0.6, i, false);
    expect(core.ruts.length).toBe(battleFxLimits.ruts);
    core.exhaust({ x: 0, y: 2, z: 0 }, { x: 0, y: 0, z: 0 }, 1, 3, true);
    core.trackDust({ x: 0, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, 1, 5, true);
    expect(core.smoke.length).toBeGreaterThan(0);
  });
});

it("warms the tracks at every step of their run, so a rolling tank builds none", () => {
  const { r, destroy } = modelScene(),
    app = r.app;
  const view = new TankView(
    app as pc.Application,
    () => new pc.Entity(),
    () => new pc.StandardMaterial(),
  );
  const meshes = (view as unknown as { trackMeshes: Map<string, pc.Mesh> }).trackMeshes;
  let steps = 0;
  for (const _ of view.warmTracks(["mark-iv", "mark-iv"])) expect(meshes.size).toBe(++steps);
  expect([...meshes.keys()].sort()).toEqual(
    [-1, 1].flatMap((side) => Array.from({ length: trackPhases }, (_, phase) => `mark-iv:${side}:${phase}`)).sort(),
  );
  destroy();
});
