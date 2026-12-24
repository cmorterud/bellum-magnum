import { expect, test } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { sawmillMap } from "./sawmill-map";
import { projectileRange } from "./combat-rules";
import { board, seatAt, seatsOn, sidecarPose, sidecarRules, rideOf, toWorld, type Sidecar } from "./sidecar";
import { groundHeight, type Box } from "./map";
import { sidecarBotCommand } from "./bot-sidecar";

function valley() {
  const map = sawmillMap;
  const g = new Game(new WorldCollision(map), true, 480 * 30, 3, undefined, { map, teamSize: 8, ambientArtillery: false });
  // Everyone else stands still, out of the way.
  g.commandOverride = () => idle();
  g.step(idle());
  const p = g.players[0];
  const bike = g.sidecars.list.find((b) => b.team === p.team && !b.solo)!;
  for (const q of g.players) if (q !== p) Object.assign(q, { x: q.team === "blue" ? -158 : 158, z: q.teamIndex * 1.5 - 6 });
  return { g, p, bike };
}
const step = (g: Game, c: Partial<Command>, n = 1) => {
  for (let i = 0; i < n; i++) g.step({ ...idle(), yaw: g.players[0].yaw, ...c });
};

test("each side's patrol car and motorcycle stand at its shed", () => {
  const { g } = valley();
  expect(g.sidecars.list.map((b) => `${b.team} ${b.solo ? "motorcycle" : "car"}`).sort()).toEqual([
    "blue car",
    "blue motorcycle",
    "red car",
    "red motorcycle",
  ]);
  for (const b of g.sidecars.list) expect(Math.abs(b.y - groundHeight(b.x, b.z, g.map))).toBeLessThan(0.5);
});

test("a soldier climbs on with Interact, drives off fast along the road and climbs off again", () => {
  const { g, p, bike } = valley();
  const at = toWorld(bike, 0.1, -0.9);
  Object.assign(p, { ...at, y: groundHeight(at.x, at.z, g.map), yaw: bike.yaw });
  step(g, { interact: true });
  expect(rideOf(g, p)?.seat).toBe("driver");
  const start = { x: bike.x, z: bike.z };
  step(g, { interact: false, drive: { throttle: 1, turn: 0 } }, 60);
  const moved = Math.hypot(bike.x - start.x, bike.z - start.z);
  expect(moved).toBeGreaterThan(8);
  expect(bike.speed).toBeGreaterThan(6);
  // The rider goes with it.
  expect(Math.hypot(p.x - bike.x, p.z - bike.z)).toBeLessThan(0.5);
  // Brake to a stop and climb off.
  // Brake until it stops: held on, the brake becomes reverse.
  for (let i = 0; i < 60 && bike.speed > 0.3; i++) step(g, { drive: { throttle: -1, turn: 0 } });
  step(g, { drive: { throttle: 0, turn: 0 } }, 10);
  expect(Math.abs(bike.speed)).toBeLessThan(0.5);
  step(g, { interact: true });
  expect(p.sidecar).toBeUndefined();
  expect(Math.hypot(p.x - bike.x, p.z - bike.z)).toBeGreaterThan(0.8);
});

test("the motorcycle carries two and no gun, and outruns the car", () => {
  const top = (solo: boolean) => {
    const { g, p } = valley();
    const machine = g.sidecars.list.find((b) => b.team === p.team && !!b.solo === solo)!;
    expect(seatsOn(machine)).toEqual(solo ? ["driver", "pillion"] : expect.arrayContaining(["gunner"]));
    board(g, machine, p, "driver");
    let fastest = 0;
    for (let i = 0; i < 150; i++) {
      step(g, { drive: { throttle: 1, turn: 0 } });
      fastest = Math.max(fastest, machine.speed);
    }
    return fastest;
  };
  expect(top(true)).toBeGreaterThan(top(false) + 1);
});

test("a wrecked machine throws its riders and a new one stands at the shed later", () => {
  const { g, p, bike } = valley();
  const at = seatAt(bike, "pillion");
  Object.assign(p, { x: at.x, z: at.z - 0.5, y: groundHeight(at.x, at.z, g.map) });
  step(g, { interact: true });
  expect(p.sidecar).toBe(bike.id);
  bike.hp = 1;
  const enemy = g.players.find((q) => q.team !== p.team)!;
  g.projectiles.push({
    id: 999,
    actor: enemy.id,
    team: enemy.team,
    x: bike.x,
    y: bike.y + 3,
    z: bike.z,
    vx: 0,
    vy: -288,
    vz: 0,
    remaining: 50,
    bornAt: g.tick,
    damage: 100,
  });
  step(g, {}, 2);
  expect(bike.state).toBe("wreck");
  expect(p.sidecar).toBeUndefined();
  step(g, {}, sidecarRules.respawnSeconds * 30 + 2);
  const fresh = g.sidecars.list.filter((b) => b.team === p.team && !b.solo);
  expect(fresh).toHaveLength(1);
  expect(fresh[0].state).toBe("ready");
  expect(fresh[0].id).not.toBe(bike.id);
});

test("the pedestal gun fires straight back over the crew, and its rounds pass them", () => {
  const { g, p, bike } = valley();
  const at = seatAt(bike, "gunner");
  Object.assign(p, { x: at.x, z: at.z, y: groundHeight(at.x, at.z, g.map) });
  step(g, { interact: true });
  expect(rideOf(g, p)?.seat).toBe("gunner");
  // Two teammates up front.
  const crew = g.players.filter((q) => q.team === p.team && q !== p).slice(0, 2);
  crew.forEach((q, i) => board(g, bike, q, i ? "pillion" : "driver"));
  step(g, {}, 1);
  expect(crew.map((q) => q.sidecar)).toEqual([bike.id, bike.id]);
  const hp = crew.map((q) => q.hp),
    ammo = bike.gun.ammo;
  // Facing dead ahead, then round over the bonnet, the seats and the tail.
  for (const turn of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    step(g, { yaw: bike.yaw + turn, pitch: -0.1, fire: true }, 6);
    expect(Math.abs(Math.atan2(Math.sin(bike.aimYaw - bike.yaw - turn), Math.cos(bike.aimYaw - bike.yaw - turn)))).toBeLessThan(1e-6);
  }
  step(g, { fire: false }, 30);
  expect(bike.gun.ammo).toBeLessThan(ammo - 4);
  expect(crew.map((q) => q.hp)).toEqual(hp);
  // The gunner walks round the pedestal, opposite the muzzle.
  step(g, { yaw: bike.yaw + Math.PI }, 1);
  const pivot = toWorld(bike, -1.15, 0),
    ahead = { x: Math.sin(bike.yaw), z: -Math.cos(bike.yaw) };
  expect((p.x - pivot.x) * ahead.x + (p.z - pivot.z) * ahead.z).toBeGreaterThan(0.4);
});

test("the driver drives where he looks: forward turns the car to the camera's heading", () => {
  const { g, p, bike } = valley();
  const at = toWorld(bike, 0.1, -0.9);
  Object.assign(p, { ...at, y: groundHeight(at.x, at.z, g.map), yaw: bike.yaw });
  step(g, { interact: true });
  expect(rideOf(g, p)?.seat).toBe("driver");
  const want = bike.yaw + Math.PI / 2;
  step(g, { interact: false, yaw: want, drive: { throttle: 1, turn: 0, toward: want } }, 90);
  expect(Math.abs(Math.atan2(Math.sin(bike.yaw - want), Math.cos(bike.yaw - want)))).toBeLessThan(0.25);
  expect(bike.speed).toBeGreaterThan(4);
  // Nothing held: it rolls to a stop on its own.
  step(g, { yaw: want, drive: { throttle: 0, turn: 0, toward: want } }, 240);
  expect(Math.abs(bike.speed)).toBeLessThan(0.5);
});

test("over a crest at speed the car leaves the ground and comes down again", () => {
  const { g, bike } = valley();
  const ground = bike.y;
  // Climbing hard as the ground levels off: it should fly on a little.
  Object.assign(bike, { speed: 12, climb: 3.5 });
  step(g, {}, 1);
  expect(bike.air).toBeDefined();
  let top = bike.y;
  for (let i = 0; i < 60 && bike.air !== undefined; i++) {
    step(g, {}, 1);
    top = Math.max(top, bike.y);
  }
  expect(top - ground).toBeGreaterThan(0.2);
  expect(bike.air).toBeUndefined();
  expect(Math.abs(bike.y - groundHeight(bike.x, bike.z, g.map))).toBeLessThan(0.5);
});

test("a bot gunner and passenger shoot at an enemy in sight while the car drives", () => {
  const { g, p, bike } = valley();
  const team = g.players.filter((q) => q.team === p.team && q !== p);
  const [gunner, rider] = team;
  board(g, bike, p, "driver");
  board(g, bike, gunner, "gunner");
  board(g, bike, rider, "pillion");
  // An enemy standing in the open 35 m ahead and to the side.
  const enemy = g.players.find((q) => q.team !== p.team)!;
  const spot = toWorld(bike, 30, 18);
  Object.assign(enemy, { ...spot, y: groundHeight(spot.x, spot.z, g.map), hp: 100000 });
  const shooters = new Set<number>();
  g.commandOverride = (game, q) => (q === gunner || q === rider ? sidecarBotCommand(game, q, idle()) : idle());
  for (let i = 0; i < 90; i++) {
    step(g, { drive: { throttle: 0.4, turn: 0 } });
    for (const e of g.events as { type: string; actor?: number }[]) if (e.type === "fire" && e.actor !== undefined) shooters.add(e.actor);
  }
  expect(shooters.has(gunner.id)).toBe(true);
  expect(shooters.has(rider.id)).toBe(true);
  expect(bike.speed).toBeGreaterThan(2);
});

test("a fast full-lock turn slides the tail out and scrubs speed; a slow one stays planted", () => {
  const { g, p, bike } = valley();
  const at = toWorld(bike, 0.1, -0.9);
  Object.assign(p, { ...at, y: groundHeight(at.x, at.z, g.map), yaw: bike.yaw });
  step(g, { interact: true });
  expect(rideOf(g, p)?.seat).toBe("driver");
  // Slow: a walking-pace turn holds its line.
  step(g, { interact: false, drive: { throttle: 0.3, turn: 0 } }, 15);
  let slowSlip = 0;
  for (let i = 0; i < 20; i++) {
    step(g, { drive: { throttle: 0, turn: 1 } });
    slowSlip = Math.max(slowSlip, Math.abs(bike.slip ?? 0));
  }
  expect(Math.abs(bike.speed)).toBeLessThan(6);
  expect(slowSlip).toBeLessThan(0.2);
  // Fast: up to speed, then hard over.
  Object.assign(bike, { speed: sidecarRules.field, slip: undefined, steer: 0 });
  let fastSlip = 0;
  for (let i = 0; i < 20; i++) {
    step(g, { drive: { throttle: 1, turn: 1 } });
    fastSlip = Math.max(fastSlip, Math.abs(bike.slip ?? 0));
  }
  expect(fastSlip).toBeGreaterThan(1.5);
  // Straightened up, grip takes the slide back.
  step(g, { drive: { throttle: 0, turn: 0 } }, 45);
  expect(Math.abs(bike.slip ?? 0)).toBeLessThan(0.3);
});

test("the patrol car is quick: top speeds on road and across country", () => {
  expect(sidecarRules.road).toBeGreaterThanOrEqual(20);
  expect(sidecarRules.field).toBeGreaterThanOrEqual(15);
});

// The steepest hillside on the valley's flanks, and the heading along it.
function steepSide(g: Game) {
  let best = { x: 0, z: 0, slope: 0, yaw: 0 };
  const h = (x: number, z: number) => groundHeight(x, z, g.map);
  for (let x = -150; x <= 150; x += 4)
    for (let z = -100; z <= 100; z += 4) {
      const gx = (h(x + 1, z) - h(x - 1, z)) / 2,
        gz = (h(x, z + 1) - h(x, z - 1)) / 2,
        slope = Math.atan(Math.hypot(gx, gz));
      // Along the contour: forward (sin yaw, -cos yaw) at right angles to the fall line.
      if (slope > best.slope && slope < 1.2) best = { x, z, slope, yaw: Math.atan2(gz, gx) };
    }
  return best;
}

test("driven across a hillside too steep to hold, the car slides down it instead of riding along on its side", () => {
  const { g, p, bike } = valley();
  const side = steepSide(g);
  expect(side.slope).toBeGreaterThan(sidecarRules.slipRoll + 0.1);
  const pose = sidecarPose(g.map, side.x, side.z, side.yaw);
  Object.assign(bike, { x: side.x, z: side.z, yaw: side.yaw, ...pose, speed: 0 });
  expect(Math.abs(bike.roll)).toBeGreaterThan(sidecarRules.slipRoll);
  board(g, bike, p, "driver");
  const startY = bike.y;
  let leanTicks = 0;
  // Stopped across it, brakes on: it still goes down sideways.
  for (let i = 0; i < 120; i++) {
    step(g, { drive: { throttle: 0, turn: 0 } });
    if (Math.abs(bike.roll) > sidecarRules.slipRoll + 0.15) leanTicks++;
  }
  expect(bike.y).toBeLessThan(startY - 1);
  expect(leanTicks).toBeLessThan(45);
});

test("on any ground the body sits clear of the turf between and beyond the wheels", () => {
  const { g } = valley();
  const r = sidecarRules;
  for (let x = -140; x <= 140; x += 7)
    for (let z = -90; z <= 90; z += 9)
      for (const yaw of [0, 1.1, 2.3]) {
        const pose = sidecarPose(g.map, x, z, yaw);
        for (const [f, s] of [
          [r.front, 0],
          [-r.back, 0],
          [r.front, r.right],
          [-r.back, -r.left],
          [0, r.right],
          [0, -r.left],
        ]) {
          const at = toWorld({ x, z, yaw }, f, s);
          const plane = pose.y + f * Math.tan(pose.pitch) + s * Math.tan(pose.roll);
          expect(groundHeight(at.x, at.z, g.map) - plane, `${x},${z},${yaw}`).toBeLessThan(r.clearance + 0.05);
        }
      }
});

// Cody 2026-12-19: over a crest the car flew, came down on a rock's edge
// and sat there nose down, unable to go forward or back.
const rocksOf = (g: Game) => g.map.boxes.filter((b) => /-rock-\d/.test(b.id ?? ""));
function dropOnto(g: Game, bike: Sidecar, rock: Box, yaw: number, off: number) {
  const x = rock.x - Math.sin(yaw) * off,
    z = rock.z + Math.cos(yaw) * off;
  Object.assign(bike, {
    x,
    z,
    yaw,
    y: (rock.baseY ?? 0) + rock.h + 0.8,
    air: -2,
    speed: 3,
    pitch: 0,
    roll: 0,
    slip: undefined,
  });
}

test("a car that comes down on a rock's edge or against its side always drives off again", () => {
  let landed = 0;
  for (const yaw of [0, 0.7, 1.57, 2.4])
    for (const off of [-2.4, -1.6, -0.8, 0.8, 1.6, 2.4]) {
      const { g, p, bike } = valley();
      g.sidecars.list = [bike];
      const rock = rocksOf(g)[0];
      dropOnto(g, bike, rock, yaw, off);
      board(g, bike, p, "driver");
      step(g, { drive: { throttle: 0, turn: 0 } }, 60);
      if (bike.air !== undefined || bike.state !== "ready") continue;
      landed++;
      const start = { x: bike.x, z: bike.z };
      let moved = 0;
      // Forward, and if that goes nowhere, back.
      for (const throttle of [1, -1])
        for (let i = 0; i < 120 && moved < 2; i++) {
          step(g, { drive: { throttle, turn: 0 } });
          moved = Math.max(moved, Math.hypot(bike.x - start.x, bike.z - start.z));
        }
      expect(moved, `yaw ${yaw}, ${off} m off the rock`).toBeGreaterThanOrEqual(2);
    }
  expect(landed).toBeGreaterThan(15);
});

test("driven at a rock from open ground the car stops against it and doesn't pass through", () => {
  const { g, p, bike } = valley();
  g.sidecars.list = [bike];
  const rock = rocksOf(g).find((b) => b.h > 0.8)!;
  // Square on from 10 m out, nose toward the rock.
  const yaw = Math.PI / 2;
  const x = rock.x - 10,
    z = rock.z;
  Object.assign(bike, {
    x,
    z,
    yaw,
    ...sidecarPose(g.map, x, z, yaw),
    speed: 0,
  });
  board(g, bike, p, "driver");
  for (let i = 0; i < 240; i++) {
    step(g, { drive: { throttle: 1, turn: 0 } });
    expect(toWorld(bike, sidecarRules.front, 0).x).toBeLessThan(rock.x - rock.w / 2 + 0.3);
  }
});

// How far a rider's shot passes from what his crosshair rests on, in metres,
// with the wander taken out, and how far off that mark is.
function crosshairMiss(view: { firstPerson: boolean }, seat: "gunner" | "pillion", yaw: number, pitch: number) {
  const { g, p, bike } = valley();
  const at = toWorld({ ...bike, x: 0, z: 0 }, 0, 0);
  Object.assign(bike, { ...at, ...sidecarPose(g.map, at.x, at.z, bike.yaw), speed: 0 });
  board(g, bike, p, seat);
  // A driver sits beside and ahead of the shooter: his own crew is never the mark.
  board(g, bike, g.players.find((q) => q !== p && q.team === p.team)!, "driver");
  if (seat === "pillion") Object.assign(p, { ammo: 10, nextShot: 0 });
  // The middle of the gun's spread and of the rifle's hip-fire ring.
  g.random = () => (seat === "gunner" ? 0.5 : 0);
  step(g, { yaw, pitch, ...view }, 40);
  const camera = g.playerCamera(p, yaw, pitch);
  const dir = { x: Math.sin(yaw) * Math.cos(pitch), y: Math.sin(pitch), z: -Math.cos(yaw) * Math.cos(pitch) };
  const mark = g.sightsRestOn(p, camera, dir, projectileRange);
  step(g, { yaw, pitch, fire: true, ...view });
  const shot = g.events.find((e) => e.type === "fire" && e.actor === p.id);
  if (shot?.type !== "fire") throw new Error("no shot");
  const line = { x: shot.to.x - shot.from.x, y: shot.to.y - shot.from.y, z: shot.to.z - shot.from.z },
    n = Math.hypot(line.x, line.y, line.z);
  const range = Math.hypot(mark.x - camera.x, mark.y - camera.y, mark.z - camera.z);
  const along = ((mark.x - shot.from.x) * line.x + (mark.y - shot.from.y) * line.y + (mark.z - shot.from.z) * line.z) / n;
  const off = Math.hypot(
    shot.from.x + (line.x / n) * along - mark.x,
    shot.from.y + (line.y / n) * along - mark.y,
    shot.from.z + (line.z / n) * along - mark.z,
  );
  return { range, off, along };
}

for (const seat of ["gunner", "pillion"] as const)
  for (const [name, view] of [
    ["third person", { firstPerson: false }],
    ["first person", { firstPerson: true }],
  ] as const)
    test(`the ${seat}'s rounds go where the crosshair rests, near and far, in ${name}`, () => {
      const ranges: number[] = [];
      for (const yaw of [0.4, 1.57, 2.8, -1.2])
        for (const pitch of [-0.3, -0.12, -0.05, 0, 0.1]) {
          const { range, off, along } = crosshairMiss(view, seat, yaw, pitch);
          ranges.push(range);
          expect(along, `ahead of the muzzle at yaw ${yaw} pitch ${pitch}`).toBeGreaterThan(0);
          expect(off, `${range.toFixed(0)} m off at yaw ${yaw} pitch ${pitch}`).toBeLessThan(0.15);
        }
      expect(Math.min(...ranges)).toBeLessThan(15);
      expect(Math.max(...ranges)).toBeGreaterThan(80);
    });

test("the passenger's round flies on past the driver beside them", () => {
  const { g, p, bike } = valley();
  Object.assign(bike, { x: 0, z: 0, yaw: 0, ...sidecarPose(g.map, 0, 0, 0), speed: 0 });
  board(g, bike, p, "pillion");
  board(g, bike, g.players.find((q) => q !== p && q.team === p.team)!, "driver");
  Object.assign(p, { ammo: 10, nextShot: 0 });
  // Looking left, straight across the driver.
  const look = { yaw: -Math.PI / 2, pitch: -0.06, firstPerson: false };
  step(g, look, 40);
  step(g, { ...look, fire: true });
  const struck = () => g.events.find((e) => e.type === "impact");
  let hit = struck();
  for (let i = 0; i < 30 && !hit; i++) {
    step(g, look);
    hit = struck();
  }
  if (hit?.type !== "impact") throw new Error("no impact");
  expect(Math.hypot(hit.at.x - bike.x, hit.at.z - bike.z)).toBeGreaterThan(20);
});
