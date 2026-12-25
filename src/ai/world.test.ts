// The AI runs on any world of the AiWorld shape, not only this game's Game:
// a bare stand-in world with no game code behind it plans and scores.
import { expect, test } from "vitest";
import { commandHive } from "./commander";
import { advancePicture, control, createPicture, pictureRules, reportSighting } from "./picture";
import { scoredTarget } from "./targets";
import type { AiHooks, AiObjective, AiSettings, AiSoldier, AiSquad, AiWorld, Side } from "./world";

const hooks: Omit<AiHooks, "objectives"> = {
  blocked: () => false,
  walkable: () => true,
  route: (_from, to) => [to],
  reaches: () => true,
  objectiveOpen: () => true,
  onObjective: (p, o) => Math.hypot(p.x - o.x, p.z - o.z) < 5,
  heavyWeapon: () => false,
  hasNerves: () => true,
  spokenFor: () => false,
  smokeReady: () => false,
  rethinkSoon: () => {},
  mayCallGuns: () => false,
  fireMissionRefused: () => "no guns",
  fireMissionDanger: 30,
  inSight: () => true,
  strongpoint: () => false,
  cover: () => 0,
};
const settings: AiSettings = { nerve: 1, pictureMemoryTicks: 600, linkDelayTicks: 0 };
const man = (id: number, team: Side, x: number, z: number): AiSoldier => ({
  id,
  team,
  x,
  z,
  y: 0,
  yaw: 0,
  hp: 100,
  suppression: 0,
  objective: -1,
  target: -1,
  spottedAt: 0,
  mode: "",
  reloadAt: 0,
  nextGrenade: 0,
  command: { aim: false },
});
function world(): AiWorld & { tick: number } {
  const flag = (x: number, owner: Side | null): AiObjective => ({
    x,
    z: 0,
    owner,
    contested: false,
    control: owner === "blue" ? 1 : owner === "red" ? -1 : 0,
  });
  const sectors = [flag(-40, "blue"), flag(0, null), flag(40, "red")];
  const w: AiWorld & { tick: number } = {
    tick: 0,
    bots: true,
    players: [man(0, "blue", -60, 0), man(1, "blue", -58, 4), man(2, "red", 60, 0), man(3, "red", 58, -4)],
    sectors,
    map: { spawn: { blue: { x: -70, z: 0 }, red: { x: 70, z: 0 } }, width: 160, depth: 80 },
    artillery: { readyAt: { blue: 0, red: 0 }, missions: [] },
    scheduler: { charge: () => {} },
    settingsOf: () => settings,
    emit: () => {},
    ai: { ...hooks, objectives: () => sectors },
  };
  w.picture = createPicture(w);
  return w;
}

test("a stand-in world keeps a picture: a sighting shows as enemy ground", () => {
  const w = world();
  const [blue, , red] = w.players;
  reportSighting(w, blue, red);
  for (; w.tick < pictureRules.refreshTicks * 2; w.tick++) advancePicture(w);
  expect(control(w, "blue", red.x, red.z)).toBeLessThan(0);
  expect(control(w, "blue", blue.x, blue.z)).toBeGreaterThan(0);
});

test("a stand-in world's commander sends its squads at objectives", () => {
  const w = world();
  const squads: AiSquad[] = [
    { id: 0, team: "blue", members: [0], objective: -1, reserve: false, assault: null },
    { id: 1, team: "blue", members: [1], objective: -1, reserve: false, assault: null },
  ];
  expect(commandHive(w, "blue", squads)).toBe(true);
  for (const s of squads) expect(s.objective).toBeGreaterThanOrEqual(0);
});

test("target scoring takes the nearer of two visible enemies", () => {
  const w = world();
  const [blue, , far, near] = w.players;
  const picked = scoredTarget(
    w,
    blue,
    [
      { q: far, d: 120 },
      { q: near, d: 118 },
    ],
    undefined,
    () => true,
  );
  expect(picked).toBe(near);
});
