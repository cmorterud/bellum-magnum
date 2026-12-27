import { describe, it, expect } from "vitest";
import { BattlefieldFeedback, farFireRules, impactRules, type SoundCue } from "./battlefield";
import { footSurface } from "./foot-surface";
import { duckboards, intactBoard } from "./duckboards";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Event } from "./sim-types";
import { idle } from "./command";
// The classic, narrower Ypres layout these coordinates were written for.
import { classicTrenchMap as trenchMap } from "./classic-trench-map";
import { testYard, groundHeight } from "./map";
import { grenadeExplosionProfile, artilleryExplosionProfile } from "./destruction";
import { fortVauxMap } from "./fort-vaux-map";
import { verdunMap } from "./verdun-map";
import { distantFlashes } from "./backdrop";
import { weaponProfile } from "./weapons";
function scene(trench = true, bots = false) {
  const g = new Game(new WorldCollision(trench ? trenchMap : { ...testYard, boxes: [] }), bots, 5000, 12345, undefined, {
    map: trench ? trenchMap : { ...testYard, boxes: [] },
  });
  const cues: SoundCue[] = [];
  const feedback = new BattlefieldFeedback((c) => cues.push(c));
  feedback.reset(g);
  return { g, feedback, cues, p: g.players[0] };
}
const event = (e: object) => ({ tick: 0, id: 1, ...e }) as Event;
describe("battlefield presentation", () => {
  it("mixes a co-op salute relative to the current seat and respects cover and distance", () => {
    const g = new Game(new WorldCollision(testYard), true, 5000, 12345, undefined, {
      map: testYard,
      humanPlayerIds: [0, 1],
      teamSize: 2,
    });
    const cues: SoundCue[] = [],
      feedback = new BattlefieldFeedback((cue) => cues.push(cue));
    const [host, guest] = g.players;
    g.localPlayerId = 1;
    Object.assign(host, { x: 4, y: 0, z: 7 });
    Object.assign(guest, { x: 8, y: 0, z: 7 });
    g.collision.ray = () => 0.25;
    feedback.coopVoice(g, 0, "hold-line");
    feedback.coopVoice(g, 1, "hold-line");
    expect(cues[0]).toMatchObject({ kind: "voice", line: "hold-line", local: false, occluded: true, seed: 0, at: { x: 4, z: 7 } });
    expect(cues[1]).toMatchObject({ line: "hold-line", local: true, occluded: false, seed: 1 });
    host.x = 36;
    feedback.coopVoice(g, 0, "hold-line");
    expect(cues[2].volume).toBeLessThan(cues[0].volume);
    host.x = 42;
    feedback.coopVoice(g, 0, "hold-line");
    expect(cues).toHaveLength(3);
    feedback.coopVoice(g, 0, "on-me", { x: 4, y: 0, z: 7 });
    expect(cues[3]).toMatchObject({ line: "on-me", occluded: true, at: { x: 4, z: 7 } });
  });
  it("adds leaf steps only on intact forest floor, with irregular ambient cues that do not mutate the simulation", () => {
    const g = new Game(new WorldCollision(verdunMap), false, 5000, 12345, undefined, { map: verdunMap });
    const cues: SoundCue[] = [],
      f = new BattlefieldFeedback((c) => cues.push(c));
    let point: { x: number; z: number } | undefined;
    for (let x = -14; x < 20 && !point; x++)
      for (let z = -14; z < 20; z++)
        if (footSurface({ x, z }, g.map) === "leaves") {
          point = { x, z };
          break;
        }
    expect(point).toBeDefined();
    expect(footSurface(point!, g.map)).toBe("leaves");
    Object.assign(g.players[0], { ...point, y: groundHeight(point!.x, point!.z, g.map), protectedUntil: 0 });
    g.tick = 450;
    f.reset(g);
    const snapshot = g.snapshot();
    f.step(g);
    expect(g.snapshot()).toEqual(snapshot);
    // Verdun's backdrop adds the battlefield ambience and times its distant
    // rumble to the bursts on its horizon, so the forest no longer adds its own.
    // The match's next stray is already on its way in at this moment, heard
    // from the battery plan (src/shell-sound.ts); the rest is the ambience.
    const ambience = () => cues.filter((c) => c.kind !== "incoming");
    expect(ambience().map((c) => c.kind)).toEqual(["forestWind", "forestCreak", "wireWind", "distantGun"]);
    expect(cues.find((c) => c.kind === "forestWind")!.volume).toBeLessThan(0.05);
    f.step(g);
    expect(ambience()).toHaveLength(4);
    g.explode({ ...point!, y: g.players[0].y + 0.03 }, -1, null, { ...grenadeExplosionProfile, damage: 0 });
    expect(footSurface(point!, g.map)).toBe("mud");
    const plain = scene(false);
    plain.g.tick = 500;
    plain.feedback.step(plain.g);
    expect(plain.cues).toHaveLength(0);
  });
  it("plays trench ambience: louder wind near the wire, distant guns and bursts heard after their flash", () => {
    const listen = (x: number) => {
      const { g, feedback, cues, p } = scene();
      Object.assign(p, { x, z: 0, y: groundHeight(x, 0, trenchMap) });
      for (let t = 1; t <= 2400; t++) {
        g.tick = t;
        feedback.step(g);
      }
      return { cues, p, g };
    };
    const nearWire = listen(-78),
      middle = listen(0);
    const kinds = new Set(nearWire.cues.map((c) => c.kind));
    for (const kind of ["wireWind", "distantGun", "distantBattle"] as const) expect(kinds.has(kind)).toBe(true);
    const wind = (cues: SoundCue[]) => cues.find((c) => c.kind === "wireWind")!.volume;
    expect(wind(nearWire.cues)).toBeGreaterThan(wind(middle.cues) * 2);
    // Every rumble matches a timetabled burst, delayed by its distance at 343 m/s.
    const rumbles = middle.cues.filter((c) => c.kind === "distantBattle");
    expect(rumbles.length).toBeGreaterThan(10);
    for (const r of rumbles) {
      const flash = distantFlashes(trenchMap, 0, 2400).find((f) => f.x === r.at.x && f.z === r.at.z)!;
      expect(flash).toBeDefined();
      expect(r.seed - flash.tick).toBe(Math.round((Math.hypot(flash.x, flash.z) / 343) * 30));
    }
  });
  it("rattles the wire only while a soldier pushes through it", () => {
    const run = (x: number, vx: number) => {
      const { g, feedback, cues, p } = scene();
      Object.assign(p, { x, z: 0, y: groundHeight(x, 0, trenchMap), vx, vz: 0 });
      for (let t = 1; t <= 90; t++) {
        g.tick = t;
        feedback.step(g);
      }
      return cues.filter((c) => c.kind === "wireSnag");
    };
    const pushing = run(-81.5, -1.8);
    expect(pushing.length).toBeGreaterThanOrEqual(4);
    expect(pushing.length).toBeLessThanOrEqual(9);
    expect(pushing.every((c) => c.local)).toBe(true);
    expect(run(-81.5, 0)).toHaveLength(0);
    expect(run(-70, -4)).toHaveLength(0);
    // A soldier's own belt in no-man's land is clear to them.
    const own = trenchMap.wireBelts!.find((b) => b.team === "blue")!;
    const { g, feedback, cues, p } = scene();
    Object.assign(p, { x: own.x, z: own.z, y: groundHeight(own.x, own.z, trenchMap), vx: 2, vz: 0 });
    for (let t = 1; t <= 60; t++) {
      g.tick = t;
      feedback.step(g);
    }
    expect(cues.some((c) => c.kind === "wireSnag")).toBe(p.team !== "blue");
  });
  it("plays crown breakage and falling timber for Verdun IDs, with bounded nearby sounds", () => {
    const g = new Game(new WorldCollision(verdunMap), false, 5000, 12345, undefined, { map: verdunMap });
    const source = g.map.vegetation!.find((b) => b.id!.startsWith("verdun-wood-central") && b.treeStyle === "pine")!;
    Object.assign(g.players[0], { x: source.x + 4, z: source.z, y: source.baseY!, protectedUntil: 0 });
    const cues: SoundCue[] = [],
      f = new BattlefieldFeedback((c) => cues.push(c));
    f.reset(g);
    const at = { x: source.x + source.w / 2 + 0.2, y: source.baseY! + 0.7, z: source.z };
    g.events = [];
    g.explode(at, -1, null, { ...grenadeExplosionProfile, damage: 0, craterRadius: 0, terrainReach: 0 });
    for (const e of g.events) f.event(g, e);
    expect(cues.some((c) => c.kind === "branchSnap")).toBe(true);
    cues.length = 0;
    g.events = [];
    g.explode(at, -1, null, { ...artilleryExplosionProfile, damage: 0, craterRadius: 0, terrainReach: 0 });
    for (const e of g.events) f.event(g, e);
    expect(cues.some((c) => c.kind === "timber")).toBe(true);
    expect(cues.filter((c) => c.kind === "timber").length).toBeLessThanOrEqual(4);
  });
  it("plays close melee swings and contact sounds without speech or distant chatter", () => {
    const { g, p, feedback, cues } = scene();
    const at = { x: p.x, y: p.y + 1.2, z: p.z };
    feedback.event(
      g,
      event({
        type: "melee",
        phase: "start",
        kind: "bayonet",
        actor: 0,
        target: null,
        at,
      }),
    );
    feedback.event(
      g,
      event({
        type: "melee",
        phase: "strike",
        kind: "bayonet",
        actor: 0,
        target: 1,
        damage: 65,
        at,
      }),
    );
    feedback.event(
      g,
      event({
        type: "melee",
        phase: "strike",
        kind: "bayonet",
        actor: 0,
        target: null,
        damage: 0,
        at,
      }),
    );
    feedback.event(
      g,
      event({
        type: "melee",
        phase: "start",
        kind: "butt",
        actor: 99,
        target: null,
        at: { ...at, x: p.x + 40 },
      }),
    );
    expect(cues.map((c) => c.kind)).toEqual(["meleeSwing", "meleeHit"]);
    expect(feedback.stats.callouts).toBe(0);
  });
  it("plays service reports and local bolt/clip mechanics without distant mechanism chatter or speech", () => {
    const { g, p, feedback, cues } = scene();
    p.weaponId = undefined;
    feedback.event(
      g,
      event({
        type: "fire",
        actor: 0,
        weapon: "serviceRifle",
        from: { x: p.x, y: p.y + 1.5, z: p.z },
      }),
    );
    for (const action of ["boltOpen", "clip", "boltClose"]) feedback.event(g, event({ type: "weaponAction", actor: 0, action }));
    g.players.push({ ...structuredClone(p), id: 1, x: p.x + 20 });
    feedback.event(g, event({ type: "weaponAction", actor: 1, action: "boltOpen" }));
    expect(cues.map((c) => c.kind)).toEqual(["serviceRifle", "brass", "bolt", "clip", "bolt"]);
    expect(cues.every((c) => c.local)).toBe(true);
    expect(cues[1].delay).toBeGreaterThan(0.2);
    expect(feedback.stats.callouts).toBe(0);
  });
  it.each([
    ["SMLE Mk III", 0, ["seat", "strip", "seat", "strip", "clipEject"]],
    ["SMLE Mk III", 6, ["seat", "strip", "clipEject"]],
    ["Gewehr 98", 0, ["seat", "strip", "clipEject"]],
    ["Berthier Mle 1916", 0, ["enbloc"]],
  ] as const)("voices each step of a %s clip reload from %i rounds instead of the one shared clip click", (weaponId, ammo, expected) => {
    const { g, p, feedback, cues } = scene();
    Object.assign(p, { weapon: "serviceRifle", weaponId, ammo, reserve: 40 });
    const ticks = weaponProfile(p).reloadTicks;
    p.reloadAt = g.tick + ticks;
    for (let i = 0; i < ticks; i++) {
      // The simulation's own mid-reload clip event is left to these steps.
      feedback.event(g, event({ type: "weaponAction", actor: 0, action: "clip", weaponId }));
      feedback.step(g);
      g.tick++;
    }
    const steps = cues.filter((c) => c.kind === "clip");
    expect(steps.map((c) => c.action)).toEqual(expected);
    expect(steps.every((c) => c.local && c.weaponId === weaponId)).toBe(true);
  });
  it("lets the man holding the weapon hear it come up, click on empty and work its slide", () => {
    const { g, p, feedback, cues } = scene();
    Object.assign(p, { weapon: "shotgun", weaponId: "Trench gun", ammo: 0, reserve: 0, reloadAt: 0, lastShotAt: -1000 });
    const step = (command: Partial<typeof p.command>) => {
      Object.assign(p.command, command);
      g.tick++;
      const before = cues.length;
      feedback.step(g);
      return cues.slice(before).flatMap((c) => c.action ?? []);
    };
    step({});
    expect(step({ aim: true })).toEqual(["raise"]);
    expect(step({ aim: true })).toEqual([]);
    expect(step({ fire: true })).toEqual(["dry"]);
    // Held down it clicks once.
    expect(step({ fire: true })).toEqual([]);
    expect(step({ aim: false, fire: false })).toEqual(["raise"]);
    cues.length = 0;
    for (const action of ["boltOpen", "boltClose", "cartridges"]) feedback.event(g, event({ type: "weaponAction", actor: 0, action }));
    expect(cues.map((c) => c.action)).toEqual(["pumpBack", "pumpHome", "shell"]);
  });
  it("gives a mounted gun its own heavy report and hisses when a barrel seizes", () => {
    const { g, p, feedback, cues } = scene();
    const from = { x: p.x, y: p.y + 1.1, z: p.z };
    for (let i = 0; i < 6; i++)
      feedback.event(g, event({ type: "fire", actor: 0, weapon: "machineGun", weaponId: "Vickers", emplacement: 0, projectile: i, from }));
    feedback.event(g, event({ type: "overheat", actor: 0, at: from, emplacement: 0 }));
    const kinds = cues.map((c) => c.kind);
    expect(kinds.filter((k) => k === "heavyGun")).toHaveLength(6);
    expect(kinds).not.toContain("machineGun");
    // Brass falls from every third round of a belt.
    expect(kinds.filter((k) => k === "brass")).toHaveLength(2);
    expect(kinds.at(-1)).toBe("steam");
    expect(cues.find((c) => c.kind === "heavyGun")!.weaponId).toBe("Vickers");
  });
  it("keeps battlefield effects audible without spoken smoke, grenade or incoming callouts", () => {
    const { g, p, feedback, cues } = scene(false);
    Object.assign(p, { x: 0, y: 0, z: 0 });
    g.players.push({ ...p, id: 1, x: 3 });
    const snapshot = g.snapshot();
    for (const e of [
      { type: "smokeThrow", actor: 0, from: { x: 0, y: 1, z: 0 } },
      { type: "grenadeThrow", actor: 1, from: { x: 3, y: 1, z: 0 } },
      { type: "artilleryLaunch", actor: -1, from: { x: 4, y: 35, z: 0 } },
      {
        type: "artilleryImpact",
        actor: -1,
        at: { x: 4, y: 1, z: 0 },
        radius: 12,
        hits: [],
      },
      { type: "fire", actor: 1, from: { x: 3, y: 1, z: 0 } },
    ]) {
      feedback.event(g, event(e));
      g.tick += 400;
    }
    expect(cues.map((c) => c.kind)).toEqual(["incoming", "artillery", "debris", "rifle"]);
    expect(feedback.stats.callouts).toBe(0);
    expect(feedback.recent.some((c) => c.kind === "voice")).toBe(false);
    g.tick = snapshot.tick;
    expect(g.snapshot()).toEqual(snapshot);
  });
  it("uses the same visible duckboard footprints for wood steps, and excavation removes that surface", () => {
    const { g, p } = scene();
    const board = duckboards(g.map).find((b) => b.x === -41 && b.z === 18)!;
    expect(board).toBeDefined();
    expect(intactBoard(board, g.map)).toBe(true);
    expect(footSurface(board, g.map)).toBe("wood");
    expect(footSurface({ x: board.x + 1, z: board.z }, g.map)).toBe("mud");
    expect(footSurface(p, testYard)).toBe("concrete");
    g.explode({ ...board, y: 0.1 }, 0, "blue", {
      ...grenadeExplosionProfile,
      damage: 0,
    });
    expect(intactBoard(board, g.map)).toBe(false);
    expect(footSurface(board, g.map)).toBe("mud");
  });
  it("derives steps from actual grounded distance, with no steps while idle, blocked, airborne or teleporting", () => {
    const { g, p, feedback, cues } = scene(false);
    Object.assign(p, { x: 0, z: 0, y: 0 });
    feedback.step(g);
    for (let i = 0; i < 40; i++) {
      g.step({ ...idle(), x: 1 });
      feedback.step(g);
    }
    const moving = cues.length;
    expect(moving).toBeGreaterThan(2);
    expect(cues.every((c) => c.kind === "concrete")).toBe(true);
    for (let i = 0; i < 30; i++) {
      g.step(idle());
      feedback.step(g);
    }
    const stopped = cues.length;
    for (let i = 0; i < 30; i++) feedback.step(g);
    expect(cues.length).toBe(stopped);
    p.x += 30;
    feedback.step(g);
    expect(cues.length).toBe(stopped);
    p.fall = { startTick: g.tick, velocity: -3 };
    for (let i = 0; i < 20; i++) {
      p.x += 0.2;
      feedback.step(g);
    }
    expect(cues.length).toBe(stopped);
    expect(feedback.stats.concreteSteps).toBe(stopped);
  });
  it("keeps crouch footsteps quieter", () => {
    const { g, p, feedback, cues } = scene(false);
    Object.assign(p, { x: 0, z: 0, y: 0 });
    feedback.step(g);
    for (let i = 0; i < 40; i++) {
      g.step({ ...idle(), x: 1, crouch: true });
      feedback.step(g);
    }
    expect(cues.length).toBeGreaterThan(0);
    expect(cues.every((c) => c.volume < 0.05)).toBe(true);
    expect(cues.every((c) => c.local)).toBe(true);
  });
  it("routes distant rifles and shell whistles from their real positions, respecting cover and the range cap", () => {
    const { g, p, feedback, cues } = scene();
    Object.assign(p, { x: -21, z: -1, y: 0 });
    feedback.event(g, event({ type: "fire", actor: 5, from: { x: 19, y: 2.5, z: -1 } }));
    expect(cues[0].kind).toBe("rifle");
    expect(cues[0].occluded).toBe(true);
    expect(cues[0].local).toBe(false);
    expect(feedback.stats.distantRifles).toBe(1);
    feedback.event(g, event({ type: "fire", actor: 0, from: { x: p.x, y: 1.5, z: p.z } }));
    expect(cues[1].local).toBe(true);
    feedback.event(g, event({ type: "artilleryLaunch", from: { x: 0, y: 35, z: 0 } }));
    // A shell the plan does not follow is heard over its drop from the launch point.
    const whistle = cues.find((c) => c.kind === "incoming")!;
    expect(whistle).toBeDefined();
    expect(whistle.shell).toBe("field");
    expect(whistle.path![0].at.y).toBe(35);
    expect(whistle.at.y).toBeLessThan(35);
    // Two hundred metres off a report is still heard, as a far one, with no cover check.
    const beforeDistantShot = cues.length;
    feedback.event(g, event({ type: "fire", actor: 9, from: { x: 200, y: 2, z: 0 } }));
    expect(cues.length).toBe(beforeDistantShot + 1);
    expect(cues.at(-1)!.occluded).toBe(false);
    expect(cues.at(-1)!.distance).toBeGreaterThan(200);
    // Past a bullet's reach it is not.
    feedback.event(g, event({ type: "fire", actor: 9, from: { x: 500, y: 2, z: 0 } }));
    expect(cues.length).toBe(beforeDistantShot + 1);
  });
  it("plays cracks only for unobstructed simulation near-miss events belonging to the local listener, with a cooldown", () => {
    const { g, feedback, cues } = scene();
    const crack = event({
      type: "nearMiss",
      actor: 0,
      source: 8,
      at: { x: 0, y: 3, z: 0 },
      distance: 0.4,
    });
    feedback.event(g, crack);
    feedback.event(g, crack);
    feedback.event(g, { ...crack, actor: 1 } as Event);
    expect(cues.length).toBe(1);
    g.tick += 5;
    feedback.event(g, crack);
    expect(cues.length).toBe(2);
    expect(cues[0].kind).toBe("crack");
    expect(cues[0].occluded).toBe(false);
  });
  it("picks out the man whose rounds have just come close, for a few seconds", () => {
    const { g, p, feedback, cues } = scene(true, true);
    const foe = g.players.find((q) => q.team !== p.team)!;
    const shot = event({ type: "fire", actor: foe.id, from: { x: p.x + 90, y: 2, z: p.z } });
    feedback.event(g, shot);
    expect(cues.at(-1)).toMatchObject({ hostile: true, aimed: false });
    feedback.event(g, event({ type: "nearMiss", actor: p.id, source: foe.id, at: p, distance: 0.5 }));
    feedback.event(g, shot);
    expect(cues.at(-1)).toMatchObject({ kind: "rifle", aimed: true });
    g.tick += 120;
    feedback.event(g, shot);
    expect(cues.at(-1)!.aimed).toBe(false);
  });
  it("knows an enemy's footsteps from a comrade's, and hears him past a crowd of comrades", () => {
    const { g, p, feedback, cues } = scene(false, true);
    const foe = g.players.find((q) => q.team !== p.team)!,
      men = g.players.filter((q) => q.team === p.team && q !== p);
    g.players.forEach((q) => Object.assign(q, { x: 90, z: 90, y: 0 }));
    Object.assign(p, { x: 0, z: 0 });
    men.slice(0, 9).forEach((q, i) => Object.assign(q, { x: 1 + i * 0.3, z: 2 }));
    Object.assign(foe, { x: 0, z: 9 });
    feedback.step(g);
    for (let i = 0; i < 12; i++) {
      g.tick++;
      foe.x += 0.2;
      men[0].x += 0.2;
      feedback.step(g);
    }
    const by = (id: number) => cues.filter((c) => c.seed > 1 && Math.abs(c.at.z - (id === foe.id ? 9 : 2)) < 0.1);
    expect(by(foe.id).length).toBeGreaterThan(0);
    expect(by(foe.id).every((c) => c.hostile)).toBe(true);
    expect(by(men[0].id).every((c) => !c.hostile)).toBe(true);
  });
  it("scales blast reaction with distance and cover, decays hearing and camera motion, and permits disabling motion", () => {
    const { g, p, feedback } = scene(false);
    Object.assign(p, { x: 0, y: 0, z: 0 });
    const before = JSON.stringify(g.snapshot());
    feedback.event(
      g,
      event({
        type: "grenadeExplosion",
        at: { x: 4, y: 1, z: 0 },
        radius: 7,
        hits: [],
      }),
    );
    const strength = feedback.state(g.tick).muffle;
    expect(strength).toBeGreaterThan(0.5);
    expect(Math.abs(feedback.state(g.tick + 1).pitch)).toBeGreaterThan(0.001);
    expect(Math.abs(feedback.state(g.tick + 1).pitch)).toBeLessThan(0.01);
    expect(feedback.state(g.tick + 2, false).pitch).toBe(0);
    expect(feedback.state(g.tick + 2, false).muffle).toBeGreaterThan(0);
    expect(feedback.state(g.tick + 120).muffle).toBe(0);
    expect(Math.abs(feedback.state(g.tick + 30).roll)).toBeLessThan(0.001);
    expect(JSON.stringify(g.snapshot())).toBe(before);
    g.tick += 150;
    g.collision.ray = () => 0.5;
    feedback.event(
      g,
      event({
        type: "grenadeExplosion",
        at: { x: 4, y: 1, z: 0 },
        radius: 7,
        hits: [],
      }),
    );
    expect(feedback.state(g.tick).muffle).toBeLessThan(strength * 0.5);
  });
  it("bounds stacked effects, clears death/respawn/restart feedback, and bounds diagnostics", () => {
    const { g, p, feedback, cues } = scene(false);
    Object.assign(p, { x: 0, z: 0, y: 0 });
    const blast = event({
      type: "artilleryImpact",
      at: { x: 1, y: 1, z: 0 },
      radius: 12,
      hits: [],
    });
    for (let i = 0; i < 200; i++) feedback.event(g, blast);
    expect(feedback.state(g.tick).muffle).toBeLessThanOrEqual(1);
    expect(feedback.recent.length).toBe(160);
    expect(cues.length).toBeGreaterThan(0);
    p.hp = 0;
    feedback.step(g);
    expect(feedback.state(g.tick).muffle).toBe(0);
    feedback.event(g, event({ type: "respawn", actor: 0 }));
    expect(feedback.state(g.tick).muffle).toBe(0);
    feedback.reset(g);
    expect(feedback.recent.length).toBe(0);
    expect(feedback.stats.blastReactions).toBe(0);
  });
});

it("limits audible footsteps to eight nearby soldiers even in a crowded formation", () => {
  const { g, p, feedback, cues } = scene(false);
  Object.assign(p, { x: 0, y: 0, z: 0 });
  for (let id = 1; id < 30; id++) g.players.push({ ...structuredClone(p), id, x: id * 0.05, z: id * 0.05 });
  feedback.step(g);
  for (let i = 0; i < 10; i++) {
    for (const soldier of g.players) soldier.x += 0.15;
    feedback.step(g);
  }
  expect(cues.length).toBeGreaterThan(0);
  expect(cues.length).toBeLessThanOrEqual(8);
});
it("voices rounds striking near the listener by material, a few a step, with ricochets off stone and steel", () => {
  const { g, p, feedback, cues } = scene(false);
  Object.assign(p, { x: 0, y: 0, z: 0 });
  for (let i = 0; i < 6; i++)
    feedback.event(g, event({ type: "impact", id: 10 + i, actor: 5, projectile: i, at: { x: 3, y: 0, z: -4 }, target: null, hit: false }));
  const impacts = cues.filter((c) => c.kind === "impact");
  expect(impacts).toHaveLength(impactRules.perStep);
  expect(impacts[0].surface).toBeDefined();
  // A round on a tank's plates rings like steel, and some go howling off.
  g.tick++;
  for (let i = 0; i < 40; i++) {
    if (i % 3 === 0) g.tick++;
    feedback.event(
      g,
      event({ type: "impact", id: 100 + i, actor: 5, projectile: i, at: { x: 2, y: 1, z: 2 }, target: null, hit: false, tank: 1 }),
    );
  }
  expect(cues.filter((c) => c.surface === "metal").length).toBeGreaterThan(10);
  const ricochets = cues.filter((c) => c.kind === "ricochet").length;
  expect(ricochets).toBeGreaterThan(2);
  expect(ricochets).toBeLessThan(20);
  // Out of earshot, nothing.
  const before = cues.length;
  g.tick++;
  feedback.event(g, event({ type: "impact", id: 999, actor: 5, projectile: 1, at: { x: 60, y: 0, z: 0 }, target: null, hit: false }));
  expect(cues.length).toBe(before);
});
it("hears a trench mortar leave its tube, a tank gun's report and far shell bursts as their own voices", () => {
  const { g, p, feedback, cues } = scene(false);
  Object.assign(p, { x: 0, y: 0, z: 0 });
  feedback.event(
    g,
    event({ type: "mortar", phase: "launch", actor: 3, owner: 3, at: { x: 10, y: 0, z: 0 }, from: { x: 10, y: 0.5, z: 0 } }),
  );
  expect(cues.at(-1)!.kind).toBe("mortarLaunch");
  feedback.event(g, event({ type: "tank", phase: "cannon", at: { x: 0, y: 2, z: 200 } }));
  expect(cues.at(-1)!.kind).toBe("tankGun");
  feedback.event(
    g,
    event({ type: "artilleryImpact", actor: 1, mission: 1, shell: 1, at: { x: 0, y: 0, z: -300 }, radius: 8, hits: [], ambient: true }),
  );
  expect(cues.at(-1)!.kind).toBe("artillery");
  expect(cues.at(-1)!.blast).toBe("heavy");
  expect(cues.at(-1)!.occluded).toBe(false);
  feedback.event(
    g,
    event({ type: "grenadeExplosion", actor: 1, grenade: 1, at: { x: 0, y: 0, z: -50 }, radius: 5, hits: [], mortar: true }),
  );
  expect(cues.at(-1)!.blast).toBe("mortar");
});
it("voices only a couple of far reports a step so a 64-a-side battle stays cheap", () => {
  const { g, p, feedback, cues } = scene(false);
  Object.assign(p, { x: 0, y: 0, z: 0 });
  for (let i = 0; i < 10; i++)
    feedback.event(g, event({ type: "fire", id: i, actor: 9, weapon: "serviceRifle", from: { x: 0, y: 2, z: -250 } }));
  expect(cues.filter((c) => c.distance > 200)).toHaveLength(farFireRules.perStep);
  g.tick++;
  feedback.event(g, event({ type: "fire", id: 50, actor: 9, weapon: "serviceRifle", from: { x: 0, y: 2, z: -250 } }));
  expect(cues.filter((c) => c.distance > 200)).toHaveLength(farFireRules.perStep + 1);
});

it("sounds what falls on a given tick once, however far apart the steps it hears", () => {
  const map = fortVauxMap;
  const heard = (from: number, by: number) => {
    const cues: SoundCue[] = [],
      feedback = new BattlefieldFeedback((c) => cues.push(c)),
      g = new Game(new WorldCollision(map), false, 30 * 600, 3, undefined, { map });
    g.standTo = 1e6;
    for (g.tick = from; g.tick <= 2400; g.tick += by) feedback.step(g);
    return cues.filter((c) => c.kind === "distantBattle").length;
  };
  const whole = heard(1, 1);
  expect(whole).toBeGreaterThan(2);
  // At 60 Hz, and on a page that shows only the half ticks, or every other tick.
  for (const [from, by] of [
    [0.5, 0.5],
    [0.5, 1],
    [1, 2],
  ])
    expect(heard(from, by)).toBe(whole);
});
