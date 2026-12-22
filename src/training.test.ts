import { issuedKits } from "./loadout-picker";
import { describe, it, expect } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import {
  bayonetLane,
  trainingWire,
  wireMarks,
  trainingMap,
  trainingStations,
  trainingYaw,
  movementMarks,
  demolitionMarks,
  trainingRoutes,
  trainingTrenchExit,
  trainingInstructor,
  trainingAid,
  trainingTank,
  trainingFinale,
} from "./training-map";
import { strawDummyHp } from "./straw-dummy";
import { TrainingSession, benchDrills, mortarDrill, trainingLessons } from "./training";
import { mortarRules } from "./mortar-stats";
import { mortarSpread } from "./mortar";
import { blocked, dist, mantleLanding, groundHeight } from "./map";
import { artilleryExplosionProfile } from "./destruction";
import { trainingCue, trainingHUD, trainingMenu, trainingPrompt } from "./training-ui";
import { freshControls } from "./controls";
import { trainingMarkerPosition } from "./training-markers";
import { cloudPosition, gasStrikeRules, gasStrikeSpan, gasRules } from "./gas";
import { crewTank, nearbyTank } from "./tanks";
import { artillerySector } from "./artillery-sectors";
import { emplacementRules, placementFor } from "./emplacements";
import { architecturePieces } from "./architecture-geometry";
import { dominationRules } from "./domination";
import { BattlefieldFeedback, type SoundCue } from "./battlefield";

function freePractice() {
  const session = new TrainingSession();
  session.free = true;
  return session;
}
function exercise(index = 0, session = freePractice()) {
  session.select(index);
  const g = new Game(new WorldCollision(trainingMap), true, 1, 12345, undefined, {
    map: trainingMap,
    teamSize: 4,
    ambientArtillery: false,
    tanks: session.id === "tank",
  });
  session.begin(g);
  const step = (input: Partial<Command> = {}, ticks = 1) => {
    for (let n = 0; n < ticks; n++) {
      const c = { ...idle(), firstPerson: true, ...input };
      g.step(c);
      session.observe(g, c);
    }
  };
  const fireAt = (id = 4) => {
    const p = g.players[0],
      q = g.players[id],
      yaw = Math.atan2(q.x - p.x, -(q.z - p.z));
    // Raise the sights first: a round fired on the way up leaves from the hip.
    step({ yaw, aim: true }, 8);
    step({ yaw, aim: true, fire: true });
    step({ yaw, aim: true }, 24);
  };
  return { g, session, step, fireAt, p: g.players[0], done: session.progress[index] };
}

function followRoute({ g, p, session, step }: ReturnType<typeof exercise>) {
  let next = session.advanceRoute(g);
  const visited = [];
  while (next === null) {
    const point = session.routePoint!;
    expect(point).toBeDefined();
    visited.push(point.at);
    for (let tick = 0; tick < 400 && session.routePoint?.at === point.at && next === null; tick++) {
      const distance = dist(p, point.at);
      const yaw = Math.atan2(point.at.x - p.x, p.z - point.at.z);
      step({ x: (point.at.x - p.x) / distance, z: (point.at.z - p.z) / distance, yaw });
      next = session.advanceRoute(g);
    }
    expect(
      next !== null || session.routePoint?.at !== point.at,
      `Stuck walking to ${JSON.stringify(point.at)} at ${p.x}, ${p.y}, ${p.z}`,
    ).toBe(true);
  }
  return { next, visited };
}

describe("training grounds", () => {
  it("has ten safe checkpoints, usable numbered boards and a real low wall to mantle", () => {
    expect(new Set(trainingStations.map((s) => s.id)).size).toBe(10);
    expect(trainingRoutes).toHaveLength(trainingStations.length - 1);
    expect(trainingMap.boxes.length).toBeLessThan(1500);
    for (const s of trainingStations) {
      expect(blocked(s.x, s.z, 0.6, trainingMap), s.id).toBe(false);
      expect(blocked(s.x - 7, s.z + 2, 0.6, trainingMap), s.id).toBe(false);
    }
    expect(mantleLanding({ x: -48, z: 57, y: 0 }, { x: 0, z: -1 }, trainingMap)).not.toBeNull();
  });
  it("keeps the target lanes clear and screens the road and other exercises behind the earth banks", () => {
    const collision = new WorldCollision(trainingMap);
    for (const [station, end] of [
      [trainingStations[1], { x: 0, z: 19, y: 3 }],
      [trainingStations[2], { x: 48, z: 104, y: 3 }],
    ] as const) {
      const eye = { x: station.x, z: station.z, y: 1.65 };
      expect(collision.ray(eye, { ...station.target, y: 1.2 }), station.id).toBe(1);
      expect(collision.ray(eye, end), station.id).toBeLessThan(1);
    }
    const weapon = trainingStations[1];
    const eye = { x: weapon.x, z: weapon.z, y: 1.65 };
    for (const x of [-44, 44]) {
      expect(collision.ray(eye, { x, z: 5, y: 5 })).toBeLessThan(0.75);
    }
    const road = trainingMap.streets![0].points;
    for (let i = 1; i < road.length; i++) {
      const a = road[i - 1],
        b = road[i],
        steps = Math.ceil(dist(a, b));
      for (let j = 0; j <= steps; j++) {
        const t = j / steps,
          x = a.x + (b.x - a.x) * t,
          z = a.z + (b.z - a.z) * t;
        expect(groundHeight(x, z, trainingMap), `road at ${x}, ${z}`).toBeLessThan(0.15);
        expect(blocked(x, z, 0.6, trainingMap), `road at ${x}, ${z}`).toBe(false);
      }
    }
  });
  it("allows an emplacement to deploy from the center firing position", () => {
    const session = freePractice();
    session.loadout = "emplacement";
    const { g, p, step } = exercise(1, session);
    expect(placementFor(g, p, p.yaw)).toMatchObject({ valid: true });
    step({ deployGun: true, yaw: p.yaw });
    expect(g.emplacements.get(p.id)?.weaponId).toBe("Vickers");
  });
  it("draws numbered instruction boards and every training letter on both faces", () => {
    const board = trainingMap.boxes.find((b) => b.id === "training-board-weapons")!;
    const pieces = architecturePieces(board, 0);
    expect(pieces.filter((p) => p.name === "painted entrance sign")).toHaveLength(2);
    for (const letter of "0123456789HJKPQVWXYZ&") {
      const geometry = architecturePieces({ ...board, architecture: { ...board.architecture!, sign: letter } }, 0);
      expect(geometry.filter((p) => p.name === "painted sign lettering").length, letter).toBeGreaterThan(0);
    }
  });
  it.each(trainingStations.map((s, i) => [i, s.name] as const))("exercise %i does not end or pass itself while idle (%s)", (index) => {
    const { g, session, step } = exercise(index);
    // Combat continues, but passing always requires a player's action or presence.
    step({}, 2);
    expect(g.phase).toBe("playing");
    expect(g.scoreLimit).toBeNull();
    expect(g.artillery.ambient.enabled).toBe(false);
    expect(session.passed).toBe(false);
  });
  it("recognizes walking, sprinting, crouching, jumping, mantling and camera switching through normal steps", () => {
    const { g, p, session, step, done } = exercise();
    step({ x: -1, sprint: true }, 60);
    step({ x: 1, yaw: 0 }, 25);
    step({ z: 1, yaw: 0 }, 25);
    step({ x: -1, yaw: 0 }, 25);
    step({ crouch: true });
    step({ crouch: false });
    Object.assign(p, { ...wireMarks.entry, y: 0 });
    for (let n = 0; n < 420 && !done.has("wire"); n++) step({ z: -1, crouch: true, prone: true });
    step({ crouch: false, prone: false }, 40);
    Object.assign(p, { x: -48, z: 62, y: 0, hop: null, fall: null });
    step({ mantle: true });
    step({}, 45);
    Object.assign(p, { x: -48, z: 57, y: 0, yaw: 0, hop: null, fall: null, nextMantle: 0 });
    step({ mantle: true });
    step({}, 45);
    step({ firstPerson: false });
    Object.assign(p, { x: -48, z: 46, y: groundHeight(-48, 46, g.map) });
    step({ aim: true, fire: true });
    expect([...done]).toEqual(expect.arrayContaining(["walk", "sprint", "strafe", "crouch", "wire", "hop", "mantle", "view", "step"]));
    expect(session.passed).toBe(true);
    expect(p.mantle).toBeNull();
    expect(g.phase).toBe("playing");
  });
  it("range targets do not fire back, and a moving target actually moves", () => {
    const { g, step } = exercise(1),
      before = { ...g.players[6] };
    let enemyShots = 0;
    for (let n = 0; n < 120; n++) {
      step();
      enemyShots += g.events.filter((e) => e.type === "fire" && e.actor !== 0).length;
    }
    expect(enemyShots).toBe(0);
    expect(dist(before, g.players[6])).toBeGreaterThan(0.5);
  });
  it("spawns every active trainee clear of cover in every exercise", () => {
    for (let i = 0; i < trainingStations.length; i++) {
      const { g } = exercise(i);
      for (const p of g.players.filter((p) => p.hp > 0)) expect(blocked(p.x, p.z, 0.6, g.map), `${i}: ${p.id}`).toBe(false);
    }
  });
  it("returns a killed trainee to the selected checkpoint with the selected faction and kit", () => {
    const session = freePractice();
    session.faction = "french";
    session.loadout = "marksman";
    const { g, p, step } = exercise(5, session);
    g.redeploy();
    session.observe(g, idle());
    expect(p.hp).toBe(0);
    expect(session.resupply(g)).toBe(false);
    step({}, 60);
    expect(p.hp).toBe(100);
    expect(dist(p, trainingStations[5])).toBeLessThan(0.1);
    expect(p.faction).toBe("french");
    expect(p.loadout).toBe("marksman");
    expect(p.weaponId).toBe("Scoped Lebel");
  });
  it("credits real rifle hits and reloads, not merely firing at the backstop", () => {
    const { g, p, step, fireAt, done } = exercise(1);
    step({ yaw: 1.5, fire: true });
    step({}, 34);
    expect(done.has("rifle")).toBe(false);
    fireAt();
    expect(done.has("rifle")).toBe(true);
    expect(g.players[4].hp).toBeLessThan(100);
    step({ reload: true });
    step({}, 66);
    expect(done.has("reload")).toBe(true);
    expect(p.ammo).toBe(10);
  });
  it.each(["marksman", "support"] as const)("uses the real %s loadout and credits hits", (loadout) => {
    const session = freePractice();
    session.loadout = loadout;
    const { p, fireAt, done } = exercise(1, session);
    fireAt();
    expect(p.loadout).toBe(loadout);
    expect(done.has(loadout === "marksman" ? "scope" : "machineGun")).toBe(true);
  });
  it("keeps the Armory pick in free practice at the mortar station", () => {
    const session = freePractice();
    session.loadout = "marksman";
    expect(exercise(4, session).p.loadout).toBe("marksman");
    expect(exercise(4, new TrainingSession()).p.loadout).toBe("mortar");
  });
  it("offers faction-specific kit and pistol switching without changing ordinary matches", () => {
    for (const faction of ["british", "german", "french"] as const) {
      const session = freePractice();
      session.faction = faction;
      const { p, step, fireAt, done } = exercise(1, session);
      expect(p.faction).toBe(faction);
      expect(p.inventory!.sidearm.kind).toBe("pistol");
      step({ equip: "sidearm" });
      step({}, 30);
      fireAt();
      expect(done.has("pistol")).toBe(true);
    }
    const normal = new Game(new WorldCollision(trainingMap), false, 1, 1, undefined, { map: { ...trainingMap, id: "village" } });
    normal.step(idle());
    expect(normal.phase).toBe("ended");
  });
  it("also teaches the AR-01 semiautomatic rifle", () => {
    const session = freePractice();
    session.faction = "trainingBlue";
    const { p, fireAt, done } = exercise(1, session);
    expect(p.weapon).toBe("rifle");
    expect(p.weaponId).toBe("AR-01");
    expect(p.ammo).toBe(30);
    fireAt();
    expect(done.has("semi")).toBe(true);
    expect(done.has("rifle")).toBe(false);
  });
  it("credits even a single direct flame hit from the pickup on a tick without a visible plume", () => {
    const { g, p, step, done } = exercise(1);
    const target = g.players[7];
    Object.assign(p, g.flames.kits[0].at);
    step({ interact: true });
    expect(p.weapon).toBe("flamethrower");
    step({}, 20);
    step({ fire: true, yaw: Math.PI }, 4);
    expect(done.has("flame")).toBe(false);
    if ((g.tick + 1) % 3 === 0) step();
    step({ fire: true });
    expect(g.events.some((e) => e.type === "flame")).toBe(false);
    expect(g.events).toContainEqual(expect.objectContaining({ type: "damage", kind: "flame", actor: target.id }));
    expect(done.has("flame")).toBe(true);
  });
  it("resupplies a dropped empty flame kit at the training pickup point", () => {
    const { g, p, step, session } = exercise(1);
    const kit = g.flames.kits[0];
    Object.assign(p, kit.at);
    step({ interact: true });
    expect(p.weapon).toBe("flamethrower");
    p.ammo = 0;
    step();
    step({ interact: true });
    expect(kit.at).toBeNull();
    expect(p.weapon).toBe("pistol");
    expect(session.resupply(g)).toBe(true);
    expect(kit).toMatchObject({ at: kit.home, fuel: 240, carrier: null });
    step();
    step({ interact: true });
    expect(p.weapon).toBe("flamethrower");
    expect(p.ammo).toBe(240);
  });
  it("recognizes a real grenade explosion in the target area and a smoke bloom", () => {
    const { g, step, done } = exercise(2);
    let explosion: unknown;
    expect(g.players[0].yaw).toBe(Math.PI);
    const yaw = trainingYaw(trainingStations[2]);
    step({ grenade: true, yaw, pitch: 0.15 });
    for (let n = 0; n < 130; n++) {
      step({ yaw, pitch: 0.15 });
      explosion = g.events.find((e) => e.type === "grenadeExplosion") ?? explosion;
    }
    expect(explosion).toBeTruthy();
    expect(done.has("grenade"), JSON.stringify(explosion)).toBe(true);
    step({ smoke: true, yaw });
    step({ yaw }, 150);
    expect(done.has("smoke")).toBe(true);
  });
  it("recognizes a bayonet thrust on a straw dummy and a charge through the trench onto the far one", () => {
    const { g, p, step, done } = exercise(3);
    const dummies = g.players.filter((q) => q.strawDummy);
    expect(dummies.map((q) => ({ x: q.x, z: q.z }))).toEqual([...bayonetLane.thrust, bayonetLane.charge]);
    const [first] = dummies;
    Object.assign(p, { x: first.x, z: first.z + 2, yaw: 0 });
    step({ melee: true });
    step({}, 40);
    expect(done.has("thrust")).toBe(true);
    // The sack took the blow, never fell and hangs where it did.
    expect(first.hp).toBe(strawDummyHp);
    expect(first.recentDamage?.at(-1)?.damage).toBeGreaterThan(0);
    expect({ x: first.x, z: first.z }).toEqual(bayonetLane.thrust[0]);
    // Down the charge lane from the boards, through the trench.
    const lane = bayonetLane.charge,
      trench = bayonetLane.trench;
    Object.assign(p, { x: lane.x, z: 21, y: 0, yaw: 0 });
    let deepest = 0;
    step({ z: -1, sprint: true }, 10);
    step({ z: -1, sprint: true, melee: true });
    for (let i = 0; i < 100; i++) {
      step({ z: -1, sprint: true });
      if (Math.abs(p.z - trench.z) < 0.5) deepest = Math.min(deepest, p.y);
    }
    expect(deepest).toBeLessThan(-0.6);
    expect(done.has("charge")).toBe(true);
    expect(g.players[0].kills).toBe(0);
  });
  it("does not count a machine-gun butt strike as a bayonet thrust", () => {
    const session = freePractice();
    session.loadout = "support";
    const { g, p, step, done } = exercise(3, session);
    const first = g.players[4];
    Object.assign(p, { x: first.x, z: first.z + 1.5, yaw: 0 });
    step({ melee: true });
    step({}, 40);
    expect(first.recentDamage?.at(-1)?.weapon).toBe("Rifle butt");
    expect(done.has("thrust")).toBe(false);
  });
  it("runs a trench mortar fire mission from the pit onto the target house", () => {
    const { g, p, session, step, done } = exercise(4, new TrainingSession());
    expect(p.loadout).toBe("mortar");
    expect(session.nextGoal).toBe("mortarSet");
    const house = session.station.target;
    // Set up short of the pit, too close to range on the house: it does not count.
    Object.assign(p, { x: -12, z: 20 });
    let yaw = Math.atan2(house.x - p.x, p.z - house.z);
    step({ deployGun: true, yaw });
    expect(g.emplacements.get(0)?.mortar).toBeDefined();
    expect(done.has("mortarSet")).toBe(false);
    expect(trainingPrompt(session, g, freshControls())).toContain("pack it");
    step({ yaw }, emplacementRules.setupTicks + 1);
    step({ packGun: true, yaw });
    expect(g.emplacements.has(0)).toBe(false);
    Object.assign(p, { ...mortarDrill.pit });
    yaw = Math.atan2(house.x - p.x, p.z - house.z);
    step({ deployGun: true, yaw });
    expect(session.nextGoal).toBe("mortarFire");
    const tube = g.emplacements.get(0)!;
    step({ yaw }, emplacementRules.setupTicks + 1);
    step({ interact: true, yaw });
    step({ yaw });
    expect(p.mountedGun).toBe(0);
    // A ranging bomb laid well off the line, then correct onto the house.
    const off = yaw + 0.35;
    step({ yaw: off }, 60);
    step({ fire: true, yaw: off });
    step({ yaw: off }, mortarRules.flightTicks[1] + 5);
    expect(session.nextGoal).toBe("mortarHit");
    const range = dist(tube.at, house);
    expect(range).toBeGreaterThan(mortarRules.minRange);
    step({ yaw, mortarRange: range }, 150);
    expect(Math.abs(tube.mortar!.range - range)).toBeLessThan(0.2);
    expect(mortarSpread(tube)).toBeLessThan(mortarDrill.hitRadius);
    for (let shot = 0; shot < 6 && !session.passed; shot++) {
      step({ fire: true, yaw, mortarRange: range });
      step({ yaw, mortarRange: range }, mortarRules.flightTicks[1] + 60);
    }
    expect(session.passed).toBe(true);
  });
  it("brings a fresh load of bombs once the last one has landed", () => {
    const { g, p, step } = exercise(4, new TrainingSession());
    Object.assign(p, { ...mortarDrill.pit });
    step({ deployGun: true, yaw: 0.8 });
    const tube = g.emplacements.get(0)!;
    tube.ammo = 0;
    step();
    expect(tube.ammo).toBe(mortarRules.bombs);
  });
  it("credits real structural breaches, fallen trees and craters; reset restores authored geometry", () => {
    const { g, session, p } = exercise(5);
    const wall = g.map.boxes.find((b) => b.architecture?.building === "demolition-house" && b.architecture.part === "wall")!;
    expect(wall).toBeTruthy();
    for (let i = 0; i < 4; i++)
      g.explode({ x: wall.x, y: (wall.baseY ?? 0) + 1, z: wall.z - wall.d / 2 - 0.12 }, 0, "blue", artilleryExplosionProfile);
    for (let i = 0; i < 4; i++)
      g.explode({ ...demolitionMarks.tree, x: demolitionMarks.tree.x + 0.6, y: 0.5 }, 0, "blue", artilleryExplosionProfile);
    g.explode({ x: -48, y: 0.1, z: 10 }, 0, "blue", artilleryExplosionProfile);
    session.observe(g, idle());
    expect(
      [...session.progress[5]],
      JSON.stringify(
        g.events.filter((e) => e.type === "destruction").map((e) => (e.type === "destruction" ? e.change.objects.slice(0, 4) : [])),
      ),
    ).toEqual(expect.arrayContaining(["breach", "tree", "crater"]));
    session.select(5, true);
    const clean = exercise(5, session);
    expect(clean.g.map.destruction!.craters).toHaveLength(0);
    expect(clean.session.progress[5].size).toBe(0);
    expect(trainingMap.boxes.some((b) => b.id === wall.id)).toBe(true);
    expect(p.hp).toBeGreaterThan(0);
  });
  it("activates real friendly and enemy AI only for combat exercises", () => {
    const { g, step } = exercise(8);
    let shots = 0,
      reactions = 0;
    for (let n = 0; n < 240 && (!shots || !reactions); n++) {
      step();
      shots += g.events.filter((e) => e.type === "fire" && e.actor !== 0).length;
      reactions += g.events.filter((e) => e.type === "combatReaction" || e.type === "reactionCover").length;
    }
    expect(g.players.filter((p) => p.team === "blue" && p.id !== 0 && p.hp > 0).length).toBeGreaterThan(0);
    expect(shots).toBeGreaterThan(0);
    expect(reactions).toBeGreaterThan(0);
  });
  it.each(["stays inside", "steps out before capture", "enters after capture"])(
    "finishes on the tick both flag requirements are met when the player %s",
    (route) => {
      const { g, p, step, done, session } = exercise(9, new TrainingSession());
      const flag = g.sectors[0],
        spawn = { x: p.x, y: p.y, z: p.z };
      const inZone = { x: flag.x, z: flag.z, y: groundHeight(flag.x, flag.z, g.map) };
      g.commandOverride = () => idle();
      const settings = freshControls();
      done.add("prepareAssault");
      done.add("advanceAssault");
      expect(trainingPrompt(session, g, settings)).toContain("Clear the remaining defenders");
      for (const q of g.players.slice(4))
        if (q.hp > 0)
          g.explode({ x: q.x, y: q.y + 0.5, z: q.z }, 0, "blue", {
            ...artilleryExplosionProfile,
            radius: 2,
            damage: 1000,
            partialCover: false,
            structuralRadius: 0,
            craterRadius: 0,
            terrainReach: 0,
          });
      step();
      expect(done.has("clear")).toBe(true);
      expect(trainingPrompt(session, g, settings)).toContain("Enter flag C’s marked capture zone");
      expect(trainingCue(session, g)?.radius).toBe(dominationRules.radius);

      Object.assign(g.players[1], { ...inZone, x: inZone.x + 2 });
      if (route !== "enters after capture") {
        Object.assign(p, inZone);
        step();
        if (route === "steps out before capture") Object.assign(p, spawn);
      }
      for (let tick = 0; flag.owner !== "blue" && tick < dominationRules.captureTicks; tick++) {
        expect(done.has("capture")).toBe(false);
        step();
      }
      expect(flag.owner).toBe("blue");
      if (route === "enters after capture") {
        expect(session.finalePassed).toBe(false);
        expect(trainingPrompt(session, g, settings)).toContain("Enter the secured zone");
        Object.assign(p, inZone);
        step();
      }
      expect(session.finalePassed).toBe(true);
      expect(g.players.slice(4).every((q) => q.hp <= 0)).toBe(true);
      session.free = true;
      expect(session.finalePassed).toBe(false);
    },
  );

  it("clears the player's prior flag entry when the capture exercise is replayed", () => {
    const { g, p, session, step } = exercise(9, new TrainingSession());
    const flag = g.sectors[0];
    Object.assign(p, { x: flag.x, z: flag.z, y: groundHeight(flag.x, flag.z, g.map) });
    step();

    session.select(9, true);
    const replay = exercise(9, session);
    replay.done.add("prepareAssault");
    replay.done.add("advanceAssault");
    for (const defender of replay.g.players.slice(4)) defender.hp = 0;
    Object.assign(replay.g.sectors[0], { owner: "blue", control: 1 });
    replay.step();
    expect(replay.done.has("clear")).toBe(true);
    expect(replay.done.has("capture")).toBe(false);
  });
  it("resupplies consumables and artillery, recognizes board interaction and preserves completed tasks across gear changes", () => {
    const { g, p, session, step } = exercise(1);
    step({ reload: true });
    p.ammo = 0;
    p.reserve = 0;
    p.grenades = 0;
    p.smokes = 0;
    p.hp = 20;
    g.artillery.readyAt.blue = 10000;
    session.resupply(g);
    expect(p.ammo).toBe(10);
    expect(p.reserve).toBe(60);
    expect(p.grenades).toBe(3);
    expect(p.smokes).toBe(1);
    expect(p.hp).toBe(100);
    expect(g.artillery.readyAt.blue).toBe(g.tick);
    p.inventory!.primary.ammo = 0;
    p.inventory!.sidearm.ammo = 0;
    step({ equip: "sidearm" });
    session.resupply(g);
    expect(p.inventory!.primary.ammo).toBe(10);
    expect(p.inventory!.sidearm.ammo).toBe(6);
    Object.assign(p, { x: 41, z: 24 });
    expect(session.interaction(g)).toBe(3);
    expect(() => session.select(-1)).toThrow();
    expect(() => session.select(10)).toThrow();
  });
  it("guides movement through real checkpoints, then opens the next station from the finish", () => {
    const exerciseState = exercise(0, new TrainingSession());
    const { g, p, session, step, done } = exerciseState;
    const moveTo = ({ x, z }: { x: number; z: number }, sprint = false, crouch = false, prone = false) => {
      for (let i = 0; i < 600 && Math.hypot(x - p.x, z - p.z) > 0.25; i++) {
        const d = Math.hypot(x - p.x, z - p.z);
        step({ x: (x - p.x) / d, z: (z - p.z) / d, sprint, crouch: crouch || prone, prone, yaw: 0 });
      }
      step({ crouch: crouch || prone, prone, yaw: 0 }, 10);
    };
    expect(g.players[3]).toMatchObject({ ...trainingInstructor, hp: 100, faction: "british", unarmed: true });
    expect(trainingPrompt(session, g, freshControls())).toContain("Training sergeant");
    expect(trainingCue(session, g)?.at).toEqual(movementMarks.walk);
    const marker = trainingCue(session, g)!;
    expect(trainingMarkerPosition(marker, g, () => ({ x: 640, y: 380, z: 8 }), 1280, 720)).toEqual({ x: 640, y: 380, arrow: "▼" });
    expect(trainingMarkerPosition(marker, g, () => ({ x: 2000, y: 380, z: 8 }), 1280, 720)?.arrow).toBe("▶");
    step({ crouch: true });
    step({});
    expect(done.size).toBe(0);
    expect(session.interaction(g)).toBeNull();
    moveTo(movementMarks.walk);
    expect(session.nextGoal).toBe("sprint");
    moveTo(movementMarks.sprint, true);
    expect(session.nextGoal).toBe("strafe");
    expect(trainingPrompt(session, g, freshControls())).toContain("<kbd>A</kbd> left");
    step({ x: -1, yaw: 0 }, 30);
    step({ x: 1, yaw: 0 }, 30);
    expect(session.nextGoal).toBe("strafe");
    expect(trainingPrompt(session, g, freshControls())).not.toContain("<kbd>A</kbd> left");
    step({ x: 1, yaw: 0 }, 20);
    step({ z: 1, yaw: 0 }, 30);
    expect(session.nextGoal).toBe("crouch");
    step({ crouch: true });
    expect(session.nextGoal).toBe("crouch");
    expect(trainingPrompt(session, g, freshControls())).toContain("again to stand");
    step();
    expect(trainingCue(session, g)?.at).toEqual(movementMarks.hop);
    moveTo(movementMarks.hop);
    step({ mantle: true });
    step({}, 28);
    expect(session.nextGoal).toBe("wire");
    expect(trainingCue(session, g)?.at).toEqual(wireMarks.entry);
    moveTo({ x: -58.4, z: 63.5 });
    moveTo(wireMarks.entry);
    expect(trainingPrompt(session, g, freshControls())).toContain("too low to crouch under");
    // Standing or crouched, the low wire stops the trainee at its edge.
    moveTo(wireMarks.exit);
    expect(p.z).toBeGreaterThan(trainingWire.z + trainingWire.d / 2 - 0.2);
    moveTo(wireMarks.exit, false, true);
    expect(p.z).toBeGreaterThan(trainingWire.z + trainingWire.d / 2 - 0.2);
    expect(session.nextGoal).toBe("wire");
    moveTo(wireMarks.exit, false, false, true);
    expect(p.z).toBeLessThan(trainingWire.z - trainingWire.d / 2);
    step({ crouch: false, prone: false }, 40);
    expect(p.crouched).toBe(false);
    expect(p.prone).toBe(false);
    expect(session.nextGoal).toBe("mantle");
    moveTo({ x: -53, z: 53.5 });
    moveTo({ x: -53, z: 58 });
    moveTo(movementMarks.mantle);
    step({ mantle: true });
    step({}, 38);
    expect(session.nextGoal).toBe("view");
    step({ firstPerson: false });
    expect(session.nextGoal).toBe("step");
    expect(trainingCue(session, g)?.at).toEqual(movementMarks.trench);
    moveTo(movementMarks.trench);
    expect(trainingCue(session, g)?.at).toEqual(movementMarks.step);
    step({ z: -1, mantle: true });
    step({ z: -1 }, 12);
    step({}, 20);
    expect(p.y).toBeCloseTo(-0.5, 1);
    step({ aim: true, fire: true });
    expect(session.passed).toBe(true);
    expect(session.interaction(g)).toBeNull();
    const route = followRoute(exerciseState);
    expect(route).toEqual({ next: 1, visited: [...trainingTrenchExit, ...trainingRoutes[0]] });
  });
  it("lays the range weapons on the ready-line benches for the guided drill to take up", () => {
    const { g, p, session, step, fireAt } = exercise(1, new TrainingSession());
    const take = (goal: "scope" | "machineGun" | "semi") => {
      const bench = benchDrills[goal].bench;
      expect(trainingCue(session, g)).toMatchObject({ at: bench, label: benchDrills[goal].label });
      Object.assign(p, { x: bench.x, z: bench.z - 1, y: 0, yaw: Math.PI });
      step({}, 2);
      expect(trainingPrompt(session, g, freshControls())).toContain("<kbd>E</kbd> to take");
      step({ interact: true });
      step({}, 20);
      expect(p.weaponId).toBe(session.benchWeapon(goal).id);
      Object.assign(p, { x: 0, z: 72, y: 0 });
    };
    expect(session.nextGoal).toBe("rifle");
    // Three weapons wait on the benches; the trainee starts with the service rifle.
    expect(g.weaponDrops.list.map((d) => d.weapon.id).sort()).toEqual(
      ["scope", "machineGun", "semi"].map((goal) => session.benchWeapon(goal as "scope").id).sort(),
    );
    expect(g.weaponDrops.list.every((d) => d.resting)).toBe(true);
    fireAt();
    step({ reload: true });
    step({}, 90);
    expect(session.nextGoal).toBe("scope");
    expect(p.loadout).toBe("rifleman");
    take("scope");
    expect(p.loadout).toBe("marksman");
    fireAt();
    expect(session.nextGoal).toBe("machineGun");
    take("machineGun");
    expect(p.loadout).toBe("support");
    for (let i = 0; i < 5 && session.nextGoal === "machineGun"; i++) fireAt(g.players[4].hp > 0 ? 4 : 5);
    expect(session.nextGoal).toBe("pistol");
    step({ equip: "sidearm" });
    step({}, 30);
    for (let i = 0; i < 3 && session.nextGoal === "pistol"; i++) fireAt(g.players[4].hp > 0 ? 4 : 5);
    expect(session.nextGoal).toBe("flame");
    expect(trainingCue(session, g)?.at).toEqual(g.flames.kits[0].at);
    const kit = g.flames.kits[0];
    Object.assign(p, kit.at);
    step({ interact: true });
    step({}, 20);
    expect(p.weapon).toBe("flamethrower");
    p.ammo = 0;
    step();
    expect(trainingPrompt(session, g, freshControls())).toContain("drop the empty kit");
    step({ interact: true });
    step();
    expect(kit.at).toEqual(kit.home);
    step({ interact: true });
    step({}, 20);
    expect(p.ammo).toBe(240);
    step({ fire: true });
    step();
    expect(session.nextGoal).toBe("semi");
    expect(p.flameKit).toBeUndefined();
    expect(kit.carrier).toBeNull();
    take("semi");
    expect(p.weapon).toBe("rifle");
    fireAt(g.players[4].hp > 0 ? 4 : 5);
    expect(session.nextGoal).toBe("deployGun");
    expect(p.loadout).toBe("emplacement");
  });
  it("puts a bench weapon back after the trainee dies without finishing its drill", () => {
    const { g, p, session, step } = exercise(1, new TrainingSession());
    for (const goal of ["rifle", "reload"] as const) session.progress[1].add(goal);
    const bench = benchDrills.scope.bench;
    Object.assign(p, { x: bench.x, z: bench.z - 1, y: 0 });
    step({}, 2);
    step({ interact: true });
    step({}, 20);
    expect(g.weaponDrops.list.some((d) => d.weapon.id === session.benchWeapon("scope").id)).toBe(false);
    p.hp = 0;
    p.respawnAt = g.tick + 1;
    step({}, 60);
    expect(p.hp).toBeGreaterThan(0);
    expect(
      g.weaponDrops.list.filter(
        (d) => d.weapon.id === session.benchWeapon("scope").id && d.resting && Math.abs(d.points[0].z - bench.z) < 1.5,
      ),
    ).toHaveLength(1);
  });
  it("requires a gas call on the marked sector, then a properly sealed mask and that strike landing", () => {
    const { g, p, session, step, done } = exercise(6, new TrainingSession());
    const target = artillerySector(g.map, session.station.target);
    const gasStrike = { ...target, area: true as const };
    step({ gasMask: true });
    step({}, gasRules.donTicks + 1);
    expect(done.size).toBe(0);
    step({ gasStrike });
    expect(session.nextGoal).toBe("gasMask");
    expect(done.has("gasLand")).toBe(false);
    step();
    expect(done.has("gasMask")).toBe(false);
    step({ gasMask: true });
    step({}, gasRules.doffTicks);
    step({ gasMask: true });
    step({}, gasRules.donTicks - 1);
    expect(done.has("gasMask")).toBe(false);
    step();
    expect(session.nextGoal).toBe("gasLand");
    step({}, gasStrikeRules.flightTicks);
    expect(session.nextGoal).toBe("gasExposure");
    expect(p.hp).toBe(100);
    Object.assign(p, cloudPosition(session.gasCloud(g)!, g.tick));
    step({}, gasStrikeRules.grow);
    expect(p.hp).toBeLessThan(100);
    expect(session.nextGoal).toBe("firstAid");
    step({ interact: true });
    expect(session.passed).toBe(false);
    Object.assign(p, trainingAid);
    step({ interact: true });
    expect(p.hp).toBe(100);
    expect(session.passed).toBe(true);
    expect(session.interaction(g)).toBeNull();
    expect(session.advanceRoute(g)).toBeNull();
    expect(trainingPrompt(session, g, freshControls())).toContain("Follow the marked route to Tank handling");
  });
  it.each(trainingRoutes.slice(1).map((_, i) => i + 1))("walks the prepared route from station %i into the next exercise", (index) => {
    const state = exercise(index, new TrainingSession());
    const { session, g, p } = state;
    if (session.id === "gas") Object.assign(p, trainingAid);
    if (session.id === "tank") Object.assign(p, { x: trainingTank.firingBay.x + 3, z: trainingTank.firingBay.z });
    if (session.id === "bayonet" || session.id === "squad") {
      const at = session.station.target;
      Object.assign(p, { ...at, y: groundHeight(at.x, at.z, g.map) });
    }
    for (const goal of session.goals) state.done.add(goal);
    expect(session.advanceRoute(g)).toBeNull();
    expect(session.interaction(g)).toBeNull();
    expect(trainingRoutes[index]).toContain(trainingCue(session, g)?.at);
    expect(followRoute(state).next).toBe(index + 1);

    const arrival = { x: p.x, z: p.z, yaw: p.yaw, pitch: -0.16 };
    session.select(index + 1);
    const arrivalGame = new Game(new WorldCollision(trainingMap), true, 1, 12345, undefined, {
      map: trainingMap,
      teamSize: 4,
      ambientArtillery: false,
      tanks: session.id === "tank",
    });
    session.begin(arrivalGame, arrival);
    expect(arrivalGame.players[0]).toMatchObject(arrival);
    expect(session.routePoint).toBeUndefined();
    expect(session.nextGoal).toBe(trainingLessons[index + 1][0]);
  });

  it("starts the next exercise on arrival after passing, and leaves Free Practice with board interactions", () => {
    const { g, session, p, done } = exercise(1, new TrainingSession());
    const entry = trainingStations[2];
    Object.assign(p, { x: entry.x, z: entry.z, y: groundHeight(entry.x, entry.z, g.map) });
    expect(session.advanceRoute(g)).toBeNull();
    for (const goal of session.goals) done.add(goal);
    p.hp = 0;
    expect(session.advanceRoute(g)).toBeNull();
    p.hp = 100;
    expect(session.advanceRoute(g)).toBe(2);
    session.free = true;
    expect(session.advanceRoute(g)).toBeNull();
    Object.assign(p, { x: entry.x - 7, z: entry.z });
    expect(session.interaction(g)).toBe(2);
  });

  it("boards the Mark IV, drives both waypoints, hits the marked target and dismounts", () => {
    const { g, p, session, step } = exercise(7, new TrainingSession());
    const tank = g.tanks.list[0];
    expect(g.tanks.list).toHaveLength(1);
    Object.assign(p, { x: tank.x + 2.8, z: tank.z });
    expect(nearbyTank(g, p)).toBe(tank);
    step({ interact: true });
    expect(crewTank(g, p)).toBe(tank);

    for (const at of [trainingTank.steeringGate, trainingTank.firingBay]) {
      for (let tick = 0; tick < 450 && dist(tank, at) >= 2.8; tick++) {
        const yaw = Math.atan2(at.x - tank.x, tank.z - at.z);
        const off = Math.atan2(Math.sin(yaw - tank.yaw), Math.cos(yaw - tank.yaw));
        step({ drive: { throttle: Math.abs(off) > 0.5 ? 0 : 1, turn: Math.max(-1, Math.min(1, off * 2.5)) }, yaw });
      }
      expect(dist(tank, at), JSON.stringify({ at, x: tank.x, z: tank.z, yaw: tank.yaw, state: tank.state })).toBeLessThan(2.8);
    }
    expect(session.nextGoal).toBe("tankFire");
    const target = session.station.target;
    const yaw = Math.atan2(target.x - tank.x, tank.z - target.z);
    const pitch = Math.atan2(1.4 - tank.y - 4.4, dist(tank, target));
    const impacts = [];
    for (let n = 0; n < 90 && session.nextGoal === "tankFire"; n++) {
      step({ aim: true, yaw, pitch });
      impacts.push(...g.events.filter((event) => event.type === "grenadeExplosion"));
    }
    expect(
      session.nextGoal,
      JSON.stringify({ yaw, pitch, tankYaw: tank.yaw, clear: tank.cannon.clear, ammo: tank.cannon.ammo, impacts }),
    ).toBe("tankExit");
    step({ interact: true });
    expect(crewTank(g, p)).toBeUndefined();
    expect(session.passed).toBe(true);
  });

  it("holds both squads until real smoke screens the marked approach and the player reaches it", () => {
    const { g, p, session, step } = exercise(9, new TrainingSession());
    step({}, 80);
    expect(session.nextGoal).toBe("prepareAssault");
    expect(g.players[1].x).toBe(session.station.x - 4);
    Object.assign(p, { ...trainingFinale.approach, z: trainingFinale.approach.z + 6 });
    step({ smoke: true, pitch: -0.15 });
    step({}, 110);
    expect(session.nextGoal).toBe("advanceAssault");
    Object.assign(p, trainingFinale.approach);
    step();
    expect(session.nextGoal).toBe("clear");
  });

  it("allows another gas strike when the cloud fades before exposure", () => {
    const { g, session, step } = exercise(6, new TrainingSession());
    const gasStrike = { ...artillerySector(g.map, session.station.target), area: true as const };
    step({ gasStrike, gasMask: true });
    // Step back out of the shells' reach (a fire mission's whole circle) and wait it out.
    Object.assign(g.players[0], { z: g.players[0].z + 20 });
    step({}, gasStrikeRules.flightTicks + gasStrikeSpan());
    expect(session.nextGoal).toBe("gasCall");
    step({ gasStrike });
    expect(session.nextGoal).toBe("gasMask");
  });

  it("lets fire support prepare the final assault after actual impact", () => {
    const { g, session, step } = exercise(9, new TrainingSession());
    step({ artillery: { ...artillerySector(g.map, session.station.target), area: true } });
    expect(session.nextGoal).toBe("prepareAssault");
    step({}, 220);
    expect(session.nextGoal).toBe("advanceAssault");
  });

  it("adds quiet wind to the camp without battlefield ambience", () => {
    const { g } = exercise(0, new TrainingSession());
    const cues: SoundCue[] = [];
    const feedback = new BattlefieldFeedback((cue) => cues.push(cue));
    feedback.reset(g);
    g.tick = 600;
    feedback.step(g);
    expect(cues.map((cue) => cue.kind)).toEqual(["forestWind"]);
  });

  it("prints remapped controls, an honest free-practice view and every station/armory choice", () => {
    const { g, session } = exercise(0, new TrainingSession());
    const controls = freshControls();
    controls.bindings.sprint = "KeyP";
    session.progress[0].add("walk");
    expect(trainingPrompt(session, g, controls)).toContain("<kbd>P</kbd>");
    expect(trainingPrompt(session, g, controls)).not.toContain("<kbd>Shift</kbd>");
    session.free = true;
    expect(trainingPrompt(session, g, controls)).toBe("");
    expect(trainingHUD(session, g)).not.toContain('aria-label="Exercise progress"');
    const menu = trainingMenu(session, true);
    for (const s of trainingStations) expect(menu).toContain(s.name.replace(/&/g, "&amp;"));
    // The armory is the loadout screen, mounted into this slot (src/loadout-picker.ts).
    expect(menu).toContain('id="training-kit-slot"');
    for (const role of ["rifleman", "marksman", "support", "emplacement"] as const)
      expect(issuedKits(trainingMap, "british")).toContain(role);
    expect(trainingLessons).toHaveLength(trainingStations.length);
  });
});
