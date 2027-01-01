import * as pc from "playcanvas";
import { expect, it } from "vitest";
import type { KillcamShow } from "../killcam";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import { asShown, killcamFov, killcamLens, killcamOn, killcamShot, killcamView, stageKillcam } from "./killcam";
import type { RenderScene } from "./scene";

const man = (id: number, x: number, z: number) =>
  ({ id, x, y: 0, z, yaw: 0, pitch: 0, recoilYaw: 0, recoilPitch: 0, hp: 100, command: {} }) as unknown as Soldier;
const showing = (over: Partial<KillcamShow> = {}): KillcamShow => ({
  life: 1,
  killer: 1,
  victim: 0,
  blow: 1000,
  age: 10,
  length: 100,
  tick: 999,
  rate: 1,
  men: new Map([
    [0, man(0, 0, -60)],
    [1, man(1, 0, 0)],
  ]),
  told: [],
  veil: 0,
  ...over,
});
const body = (id: number) => ({ id, entity: { enabled: true } });
function renderer(ray = 1) {
  const rigs = [0, 1].map(() => ({ remnantCreated: true, deathAt: 900, deathStyle: "fall", alive: false, settled: true }));
  return {
    soldiers: rigs,
    people: [new pc.Entity(), new pc.Entity()],
    pendingCasualties: new Map(),
    casualties: [body(0), body(0), body(5)],
    camera: { camera: { fov: 20, aspectRatio: 16 / 9 } },
    ray: () => ray,
  } as unknown as Renderer;
}

it("closes in on a far man by the time he is hit, and stays wide for one near by", () => {
  expect(killcamLens(90, 60).fov).toBe(killcamView.wide);
  const { fov, back } = killcamLens(90, 0);
  // He is an eighth of the picture's height, and the killer's head and shoulders are still in it.
  expect(1.7 / (2 * 90 * Math.tan((fov * Math.PI) / 360))).toBeCloseTo(killcamView.share, 1);
  expect(back * Math.tan((fov * Math.PI) / 360)).toBeGreaterThan(killcamView.shoulders * 0.99);
  expect(killcamLens(300, 0)).toMatchObject({ fov: killcamView.narrowest });
  expect(killcamLens(6, 0)).toEqual({ fov: killcamView.wide, back: killcamView.back });
  // Hand to hand it stands further off.
  expect(killcamLens(1, 0).back).toBeGreaterThan(killcamView.back);
  // A wall at the killer's back: wide again.
  expect(killcamFov(fov, 1)).toBe(killcamView.wide);
  expect(killcamFov(fov, back)).toBeCloseTo(fov);
});

it("stands behind the killer and looks at the man he hits", () => {
  const self = renderer(),
    show = showing();
  stageKillcam(self, show);
  let shot = killcamShot(self, 1 / 60)!;
  for (let i = 0; i < 200; i++) shot = killcamShot(self, 1 / 60)!;
  expect(shot.z).toBeGreaterThan(killcamView.back);
  expect(Math.abs(shot.x)).toBeLessThan(1);
  expect(shot.tz).toBeLessThan(0);
  // He whom it is about is in the middle of it.
  expect(Math.atan2(shot.tx - shot.x, shot.z - shot.tz)).toBeCloseTo(Math.atan2(0 - shot.x, shot.z + 60), 3);
  // Against a wall the camera is never behind it.
  const close = renderer(0.1);
  stageKillcam(close, show);
  expect(Math.hypot(killcamShot(close, 1 / 60)!.z)).toBeLessThan(1);
});

it("puts a dead man's body by while he is shown alive, and gives it back", () => {
  const self = renderer(),
    [older, own, other] = self.casualties;
  stageKillcam(self, showing());
  expect(killcamOn(self)).toBeDefined();
  // The body of this death only: the one before it lies there still.
  expect([older, own, other].map((c) => c.entity.enabled)).toEqual([true, false, true]);
  Object.assign(self.soldiers[0], { remnantCreated: false, deathAt: null, alive: true });
  stageKillcam(self, undefined);
  expect(killcamOn(self)).toBeUndefined();
  expect(own.entity.enabled).toBe(true);
  expect(self.soldiers[0]).toMatchObject({ remnantCreated: true, deathAt: 900, alive: false, settled: false });
  expect(self.people[0].getLocalScale().x).toBe(0);
});

it("reads the rest of the match as it is now", () => {
  const live = [man(0, 5, 5), man(1, 6, 6), man(2, 7, 7)],
    g = { players: live, tick: 1100 } as unknown as RenderScene,
    show = showing(),
    seen = asShown(g, show);
  expect(seen.tick).toBe(1100);
  expect(seen.players).toEqual([show.men.get(0), show.men.get(1), live[2]]);
  expect(g.players).toBe(live);
});
