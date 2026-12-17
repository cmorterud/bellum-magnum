import { expect, it } from "vitest";
import { Game } from "./simulation";
import { TestCollision } from "./collision-world";
import type { Event } from "./sim-types";
import { idle } from "./command";
import { industrialMap } from "./map";
import { meleeRules, botMeleeIntent, meleePose } from "./melee";
import { PlaytestLog } from "./playtest";

function duel() {
  const map = { ...industrialMap, boxes: [] };
  const world = new TestCollision(map);
  const g = new Game(world, true, 3000, 12345, undefined, {
    map,
    teamSize: 1,
    assaults: false,
    ambientArtillery: false,
  });
  g.artillery.enabled = false;
  g.botSettings.engagementRange = 0;
  const [p, q] = g.players;
  Object.assign(p, {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    pitch: 0,
    weapon: "serviceRifle",
    protectedUntil: 0,
  });
  Object.assign(q, {
    x: 0,
    y: 0,
    z: -1.6,
    yaw: Math.PI,
    protectedUntil: 0,
    nextThink: 1e9,
    forwardPost: { x: 0, z: -1.6 },
  });
  return { g, p, q, world };
}
const swings = (e: Event[]) =>
  e.filter((e) => e.type === "melee" && e.phase === "start");

it("winds up, kills with one clean thrust to the body, blocks other actions, honors held input and recovery", () => {
  const { g, p, q } = duel();
  const events: Event[] = [];
  const ammo = p.ammo;
  for (let i = 0; i < 60; i++) {
    g.step({
      ...idle(),
      melee: true,
      fire: i < 24,
      reload: i < 24,
      grenade: i < 24,
    });
    events.push(...g.events);
  }
  expect(swings(events)).toHaveLength(1);
  expect(
    events.filter((e) => e.type === "melee" && e.phase === "strike"),
  ).toMatchObject([{ tick: 8, damage: 100, target: q.id, killed: true, zone: "body" }]);
  expect(q.hp).toBeLessThanOrEqual(0);
  expect(p.ammo).toBe(ammo);
  expect(p.grenades).toBe(3);
  expect(p.kills).toBe(1);
  expect(q.deaths).toBe(1);
  expect(g.scores.blue).toBe(0); // Domination/sector kills do not grant points.
});

it("does limb damage when only a limb is in clear reach past cover", () => {
  const { g, p, q } = duel();
  const torsoY = q.y + 1.1;
  const ray = g.collision.ray.bind(g.collision);
  // A parapet hides the torso; the head and legs stay in clear reach.
  g.collision.ray = (a, b) => (Math.abs(b.y - torsoY) < 0.05 ? 0.5 : ray(a, b));
  const events: Event[] = [];
  for (let i = 0; i < 12; i++) {
    g.step({ ...idle(), melee: i === 0 });
    events.push(...g.events);
  }
  expect(events.find((e) => e.type === "melee" && e.phase === "strike")).toMatchObject({ damage: 65, zone: "limb", killed: false });
  expect(q.hp).toBe(35);
  expect(q.staggerUntil).toBe(17);
});

it("checks range, facing, height, cover, allies and spawn protection at the strike rather than locking on at input", () => {
  for (const obstacle of [
    "dodge",
    "behind",
    "high",
    "wall",
    "ally",
    "protected",
  ] as const) {
    const { g, p, q } = duel();
    g.step({ ...idle(), melee: true });
    if (obstacle === "dodge") q.z = -5;
    if (obstacle === "behind") q.z = 1;
    if (obstacle === "high") {
      q.y = 3;
      q.hop = { startTick: g.tick, height: 3, velocity: 0, originY: 0 };
    }
    if (obstacle === "wall") g.collision.ray = () => 0;
    if (obstacle === "ally") q.team = p.team;
    if (obstacle === "protected") q.protectedUntil = 1000;
    const events: Event[] = [];
    for (let i = 0; i < 10; i++) {
      g.step(idle());
      events.push(...g.events);
    }
    expect(q.hp, obstacle).toBe(100);
    expect(
      events.find((e) => e.type === "melee" && e.phase === "strike"),
    ).toMatchObject({ damage: 0, killed: false });
  }
});

it("makes a running charge lethal but limits turning and movement during the longer recovery; collision still stops it", () => {
  const { g, p, q } = duel();
  q.z = -3.9;
  p.vz = -7;
  g.step({ ...idle(), melee: true, sprint: true, z: -1 });
  expect(p.melee?.kind).toBe("charge");
  expect(p.melee!.endTick).toBe(Number.MAX_SAFE_INTEGER);
  const first = p.z;
  for (let i = 0; i < 12; i++) g.step({ ...idle(), z: -1, sprint: true });
  expect(q.hp).toBe(0);
  expect(p.z).toBeLessThan(first - 2);
  const before = p.yaw;
  g.step({ ...idle(), z: -1, yaw: Math.PI });
  expect(Math.abs(p.yaw - before)).toBeCloseTo(0.03);
  for (let i = 0; i < 15; i++) g.step({ ...idle(), z: -1, yaw: p.yaw });
  expect(Math.hypot(p.vx, p.vz)).toBeLessThan(1.5);
  expect(p.nextMelee).toBe(61);
  const blocked = duel();
  blocked.g.collision.move = (pos) => pos;
  blocked.p.vz = -7;
  blocked.g.step({ ...idle(), z: -1, sprint: true, melee: true });
  blocked.q.z = -3;
  for (let i = 0; i < 13; i++)
    blocked.g.step({ ...idle(), z: -1, sprint: true });
  expect(blocked.p.melee).toBeNull();
  expect(blocked.p.z).toBe(0);
  expect(blocked.q.hp).toBe(100);
});

it("uses a shorter weaker butt strike for machine guns and cannot charge from standing, crouching or in the air", () => {
  const { g, p, q } = duel();
  p.weapon = "machineGun";
  q.z = -1.1;
  p.vz = -7;
  g.collision.move = (pos) => pos;
  g.step({ ...idle(), melee: true, sprint: true, z: -1 });
  expect(p.melee?.kind).toBe("butt");
  for (let i = 0; i < 9; i++) g.step(idle());
  expect(q.hp).toBe(55);
  for (const state of [
    "standing",
    "crouch",
    "reload",
    "throw",
    "stagger",
    "hop",
  ]) {
    const { g, p } = duel();
    if (state === "crouch") p.crouched = true;
    if (state === "reload") p.reloadAt = 100;
    if (state === "throw") p.throwUntil = 100;
    if (state === "stagger") p.staggerUntil = 100;
    if (state === "hop")
      p.hop = { startTick: 0, height: 0, velocity: 3, originY: 0 };
    g.step({
      ...idle(),
      melee: true,
      sprint: true,
      z: -1,
      crouch: state === "crouch",
    });
    expect(p.melee?.kind, state).toBe(
      state === "standing" || state === "crouch" ? "bayonet" : undefined,
    );
  }
});

it("cancels on death/falling, resets on respawn/restart and clears unfinished attacks at match end", () => {
  for (const reason of ["death", "fall", "end"]) {
    const { g, p, q } = duel();
    g.step({ ...idle(), melee: true });
    if (reason === "death") {
      p.hp = 0;
      p.respawnAt = 1e9;
    }
    if (reason === "fall") {
      p.y = 4;
      p.fall = { startTick: g.tick, velocity: -3 };
    }
    if (reason === "end") g.duration = g.tick + 1;
    for (let i = 0; i < 10; i++) g.step(idle());
    expect(p.melee).toBeNull();
    expect(q.hp).toBe(100);
    g.respawn(p);
    expect(p.meleeThreat).toBeNull();
    expect(p.meleeHeld).toBe(false);
    expect(p.staggerUntil).toBe(0);
  }
});

it("requires continuous close awareness and a reaction delay before a bot can start a melee attack", () => {
  const { g, p, q } = duel();
  g.botSettings.reactionTicks = 27;
  Object.assign(p, {
    ammo: 0, // a loaded rifle is fired instead
    spottedAt: 0,
    awareness: { ...p.awareness, visible: true, seenAt: 0 },
  });
  let first = -1;
  for (g.tick = 1; g.tick <= 40; g.tick++) {
    p.awareness.seenAt = g.tick;
    const c = idle();
    expect(botMeleeIntent(g, p, q, c)).toBe(true);
    if (c.melee && first < 0) first = g.tick;
  }
  expect(first).toBe(27);
  q.z = -6;
  expect(botMeleeIntent(g, p, q, idle())).toBe(false);
  expect(p.meleeThreat).toBeNull();
  q.z = -1.6;
  p.awareness.visible = false;
  expect(botMeleeIntent(g, p, q, idle())).toBe(false);
  p.awareness.visible = true;
  p.awareness.seenAt = g.tick;
  const c = idle();
  botMeleeIntent(g, p, q, c);
  expect(c.melee).toBe(false);
  expect(meleeRules.bayonet.rest).toBeGreaterThan(0);
});

it("records melee attacks, charges, hits and kills in the event-only diagnostic summary", () => {
  const { g, p, q } = duel(),
    log = new PlaytestLog();
  p.vz = -7;
  q.z = -3.9;
  for (let i = 0; i < 14; i++) {
    const c = { ...idle(), melee: i === 0, sprint: true, z: -1 };
    g.step(c);
    log.recordTick(g, c, i / 30);
  }
  expect(log.summary()).toMatchObject({
    meleeAttacks: 1,
    bayonetCharges: 1,
    meleeHits: 1,
    meleeKills: 1,
  });
});

it("lets a real bot recognize a nearby enemy, pause, wind up and strike instead of instantly shooting", () => {
  const { g, p, q } = duel();
  g.botSettings.engagementRange = 30;
  g.collision.move = (pos) => pos;
  q.yaw = Math.PI;
  q.z = -1.1;
  q.ammo = 0; // a loaded rifle is fired instead
  q.reserve = 0;
  p.hp = 10000;
  const events: Event[] = [];
  for (let i = 0; i < 110; i++) {
    g.step(idle());
    events.push(...g.events);
  }
  const acquired = events.find(
    (e) =>
      e.type === "botAttention" && e.actor === q.id && e.phase === "acquired",
  )!;
  const start = events.find(
    (e) => e.type === "melee" && e.actor === q.id && e.phase === "start",
  )!;
  const strike = events.find(
    (e) =>
      e.type === "melee" &&
      e.actor === q.id &&
      e.phase === "strike" &&
      e.damage,
  )!;
  expect(acquired).toBeDefined();
  expect(start).toBeDefined();
  expect(strike).toBeDefined();
  expect(start.tick - acquired.tick).toBeGreaterThanOrEqual(18);
  expect(strike.tick - start.tick).toBe(8); // Industrial rifle uses its butt.
  expect(events.some((e) => e.type === "fire")).toBe(false);
  expect(p.hp).toBeLessThan(10000);
});

it("a nearer friendly body blocks the thrust, and an interruption cancels an unfinished attack", () => {
  const { g, p, q } = duel();
  g.collision.move = (pos) => pos;
  g.players.push({
    ...structuredClone(q),
    id: 2,
    team: p.team,
    z: -0.8,
    protectedUntil: 0,
  });
  g.step({ ...idle(), melee: true });
  for (let i = 0; i < 9; i++) g.step(idle());
  expect(q.hp).toBe(100);
  expect(g.players[2].hp).toBe(100);
  const pair = duel();
  pair.g.collision.move = (pos) => pos;
  pair.q.weapon = "serviceRifle";
  pair.q.ammo = pair.q.reserve = 0;
  pair.q.hp = 10000;
  pair.p.hp = 10000;
  pair.g.botSettings.engagementRange = 30;
  const events: Event[] = [];
  for (let i = 0; i < 90 && !pair.q.melee; i++) {
    pair.g.step(idle());
    events.push(...pair.g.events);
  }
  expect(pair.q.melee).not.toBeNull();
  // The bot has begun its wind-up; a player's already-started attack can interrupt it.
  pair.p.melee = {
    kind: "bayonet",
    startTick: pair.g.tick - 6,
    strikeTick: pair.g.tick + 1,
    endTick: pair.g.tick + 18,
    yaw: 0,
    struck: false,
  };
  pair.g.step(idle());
  expect(
    pair.g.events.some(
      (e) =>
        e.type === "melee" && e.phase === "cancel" && e.actor === pair.q.id,
    ),
  ).toBe(true);
  expect(pair.q.melee).toBeNull();
  expect(pair.q.staggerUntil).toBe(pair.g.tick + 9);
});

it("keeps the bayonet raised through a sustained sprint and strikes only the first later contact", () => {
  const { g, p, q } = duel();
  q.z = -35;
  p.vz = -7;
  const second = { ...structuredClone(q), id: 2, z: -35.7 };
  g.players.push(second);
  const events: Event[] = [];
  g.step({ ...idle(), z: -1, sprint: true, melee: true });
  events.push(...g.events);
  for (let i = 0; i < 90; i++) {
    g.step({ ...idle(), z: -1, sprint: true });
    events.push(...g.events);
  }
  expect(p.melee?.kind).toBe("charge");
  expect(p.melee?.struck).toBe(false);
  expect(Math.hypot(p.vx, p.vz)).toBeGreaterThan(6.5);
  expect(meleePose(p.melee!, g.tick).ready).toBe(1);
  expect(
    JSON.parse(JSON.stringify(g.snapshot())).players[0].melee.endTick,
  ).toBe(Number.MAX_SAFE_INTEGER);
  expect(
    events.filter((e) => e.type === "melee" && e.phase === "strike"),
  ).toHaveLength(0);
  while (g.tick < 200) {
    g.step({ ...idle(), z: -1, sprint: true });
    events.push(...g.events);
  }
  expect(q.deaths).toBe(1);
  expect(second.hp).toBe(100);
  expect(
    events.filter((e) => e.type === "melee" && e.phase === "strike"),
  ).toMatchObject([{ target: q.id, damage: 100 }]);
  expect(p.melee).toBeNull();
});
it("lowers a sustained charge when sprint is released, and an ally or protected body absorbs one contact", () => {
  const { g, p, q } = duel();
  q.z = -45;
  p.vz = -7;
  g.step({ ...idle(), z: -1, sprint: true, melee: true });
  for (let i = 0; i < 60; i++) g.step({ ...idle(), z: -1, sprint: true });
  expect(p.melee?.struck).toBe(false);
  g.step({ ...idle(), z: -1 });
  expect(p.melee).toBeNull();
  expect(p.nextMelee).toBeGreaterThan(g.tick);
  for (const protect of [false, true]) {
    const d = duel();
    d.p.vz = -7;
    d.q.z = -12;
    if (protect) d.q.protectedUntil = 1e9;
    else d.q.team = d.p.team;
    const contacts: Event[] = [];
    for (let i = 0; i < 55; i++) {
      d.g.step({ ...idle(), z: -1, sprint: true, melee: i === 0 });
      contacts.push(...d.g.events);
    }
    expect(d.q.hp).toBe(100);
    expect(
      contacts.filter((e) => e.type === "melee" && e.phase === "strike"),
    ).toMatchObject([{ damage: 0, target: d.q.id }]);
  }
});

it("keeps a readied charge active when forward input follows a sharp mouse turn, while limiting actual turning", () => {
  const { g, p, q } = duel();
  q.z = -45;
  p.vz = -7;
  g.step({ ...idle(), z: -1, sprint: true, melee: true });
  g.step({ ...idle(), x: 1, yaw: Math.PI / 2, sprint: true });
  expect(p.melee?.kind).toBe("charge");
  expect(p.melee?.struck).toBe(false);
  // A fresh charge steers briskly but still well short of the mouse.
  expect(p.yaw).toBeGreaterThan(0.08);
  expect(p.yaw).toBeLessThan(0.1);
});

it("shows the reach cue only for an enemy the strike would land on", async () => {
  const { meleeReach } = await import("./melee");
  for (const [setup, expected] of [
    ["in reach", true], ["too far", false], ["off to the side", false], ["ally in front", false], ["protected", false],
  ] as const) {
    const { g, p, q } = duel();
    const [, , ally] = g.players.length > 2 ? g.players : [];
    if (setup === "too far") q.z = -2.2;
    if (setup === "off to the side") q.x = 1.4;
    if (setup === "protected") q.protectedUntil = 1e9;
    if (setup === "ally in front") {
      const friend = ally ?? q;
      if (friend === q) q.team = p.team;
      else Object.assign(friend, { x: 0, y: 0, z: -0.9, team: p.team, hp: 100 });
    }
    const cue = meleeReach(g, p);
    expect(cue.kind, setup).toBe("bayonet");
    expect(!!cue.target, setup).toBe(expected);
  }
});

it("starts a charge as soon as the soldier sprints forward, and lets a fresh charge steer before it stiffens", () => {
  const { g, p, q } = duel();
  q.z = -45;
  p.vz = -3;
  g.step({ ...idle(), z: -1, sprint: true, melee: true });
  expect(p.melee?.kind).toBe("charge");
  const turns: number[] = [];
  for (let i = 0; i < 40; i++) {
    const before = p.yaw;
    const yaw = p.yaw + 1;
    g.step({ ...idle(), x: Math.sin(yaw), z: -Math.cos(yaw), yaw, sprint: true });
    turns.push(p.yaw - before);
  }
  expect(turns[0]).toBeGreaterThan(0.08);
  expect(turns.at(-1)).toBeCloseTo(0.05);
});

it("lets the player look well down at a man in a trench during a thrust", () => {
  const { g, p } = duel();
  g.step({ ...idle(), melee: true, pitch: -0.9 });
  g.step({ ...idle(), pitch: -0.9 });
  expect(p.pitch).toBeCloseTo(-0.6);
});

it("steps a player's thrust onto an enemy off the crosshair and short of reach, and a thrust into air costs a longer recovery", () => {
  const { g, p, q } = duel();
  g.collision.move = (pos, step) => ({ x: pos.x + step.x, z: pos.z + step.z });
  Object.assign(q, { x: 1.2, z: -2.4 }); // 2.7 m out, 0.46 rad off the crosshair
  const events: Event[] = [];
  for (let i = 0; i < 12; i++) {
    g.step({ ...idle(), melee: i === 0 });
    events.push(...g.events);
  }
  expect(events.find((e) => e.type === "melee" && e.phase === "strike")).toMatchObject({ target: q.id, killed: true });
  const gap = Math.hypot(q.x - p.x, q.z - p.z);
  expect(gap).toBeLessThan(1.8);
  expect(gap).toBeGreaterThan(0.9);
  const air = duel();
  air.q.z = -6;
  air.g.collision.move = (pos, step) => ({ x: pos.x + step.x, z: pos.z + step.z });
  air.g.step({ ...idle(), melee: true });
  for (let i = 0; i < 8; i++) air.g.step(idle());
  expect(air.p.melee?.whiff).toBe(true);
  expect(air.p.z).toBeLessThan(-0.3); // carried forward into air
  expect(air.p.nextMelee - air.p.melee!.startTick).toBe(meleeRules.bayonet.duration + meleeRules.bayonet.rest + meleeRules.whiffRest);
});

it("judges a co-op thrust against the soldiers as the striker's screen drew them, as rounds are", async () => {
  const { HitHistory } = await import("./lag-compensation");
  const strike = (lag: number) => {
    const { g, p, q } = duel();
    g.humanPlayerIds.length = 0;
    g.hitHistory = new HitHistory();
    if (lag) g.viewLag.set(p.id, lag);
    q.x = -0.5;
    // No lunge steers onto him: only the judging differs.
    const range = meleeRules.lunge.range;
    meleeRules.lunge.range = 0;
    const events: Event[] = [];
    try {
      for (let i = 0; i < 12; i++) {
        g.step({ ...idle(), melee: i === 0 });
        events.push(...g.events);
        q.x += 0.25; // running across at 7.5 m/s
        q.vx = 7.5;
      }
    } finally {
      meleeRules.lunge.range = range;
    }
    return events.find((e) => e.type === "melee" && e.phase === "strike");
  };
  // Live, he has run out of the cone by the strike; six ticks back he was in front.
  expect(strike(0)).toMatchObject({ target: null });
  expect(strike(6)).toMatchObject({ target: 1 });
});

it("runs a player's charge faster for four seconds, then he is spent and stumbles", () => {
  const { g, p, q } = duel();
  q.z = -400;
  g.collision.move = (pos, step) => ({ x: pos.x + step.x, z: pos.z + step.z });
  p.vz = -7;
  g.step({ ...idle(), z: -1, sprint: true, melee: true });
  const start = p.melee!.startTick;
  let fastest = 0;
  while (p.melee && g.tick < start + 200) {
    g.step({ ...idle(), z: -1, sprint: true });
    fastest = Math.max(fastest, Math.hypot(p.vx, p.vz));
  }
  expect(fastest).toBeGreaterThan(7.3);
  expect(g.tick - start).toBe(meleeRules.rush.maxTicks);
  expect(p.staggerUntil).toBe(g.tick + meleeRules.rush.stumbleTicks);
});

it("draws a charge's final lunge onto a man close in front, off the line of the run", () => {
  const { g, p, q } = duel();
  g.collision.move = (pos, step) => ({ x: pos.x + step.x, z: pos.z + step.z });
  Object.assign(q, { x: 1.2, z: -4.5 }); // 0.26 rad off the run, out of the strike cone at reach
  p.vz = -7;
  const events: Event[] = [];
  for (let i = 0; i < 20; i++) {
    g.step({ ...idle(), z: -1, sprint: true, melee: i === 0 });
    events.push(...g.events);
  }
  expect(events.find((e) => e.type === "melee" && e.phase === "strike")).toMatchObject({ kind: "charge", target: q.id, killed: true });
  // A bot's charge draws onto him the same way.
  const bot = duel();
  bot.g.humanPlayerIds.length = 0;
  bot.g.collision.move = (pos, step) => ({ x: pos.x + step.x, z: pos.z + step.z });
  Object.assign(bot.q, { x: 1.2, z: -4.5 });
  bot.p.vz = -7;
  for (let i = 0; i < 20; i++) bot.g.step({ ...idle(), z: -1, sprint: true, melee: i === 0 });
  expect(bot.q.hp).toBeLessThanOrEqual(0);
});

it("has a bot fire a loaded rifle at point-blank and level the bayonet only once it is empty", () => {
  const { g, p, q } = duel();
  Object.assign(p, { ammo: 5, reloadAt: 0, nextShot: 0, spottedAt: 0, awareness: { ...p.awareness, visible: true, seenAt: 0 } });
  g.tick = 60;
  p.awareness.seenAt = g.tick;
  expect(botMeleeIntent(g, p, q, idle())).toBe(false);
  p.ammo = 0;
  expect(botMeleeIntent(g, p, q, idle())).toBe(true);
});

it("lets a bot sidestep a thrust it sees coming, more often the higher its difficulty", () => {
  const dodged = (difficulty: string) => {
    let n = 0;
    for (let start = 0; start < 200; start++) {
      const { g, p, q } = duel();
      g.botSettings.difficulty = difficulty as typeof g.botSettings.difficulty;
      g.tick = start + 2;
      // q lunges at p from 1.6 m in front of him.
      q.melee = { kind: "bayonet", startTick: start, strikeTick: start + 7, endTick: start + 24, yaw: Math.PI, struck: false };
      const c = idle();
      if (botMeleeIntent(g, p, q, c) && p.mode === "Sidestepping") {
        n++;
        expect(Math.hypot(c.x, c.z)).toBeCloseTo(1);
        expect(Math.abs(c.z)).toBeLessThan(0.01); // across the blade's line, not back along it
      }
    }
    return n / 200;
  };
  const recruit = dodged("recruit"), regular = dodged("regular"), veteran = dodged("veteran");
  expect(recruit).toBeGreaterThan(0.05);
  expect(regular).toBeGreaterThan(recruit);
  expect(veteran).toBeGreaterThan(regular);
  expect(veteran).toBeLessThan(0.75);
});

it("has a bot with an empty rifle brace against a charge running at it, bayonet levelled", () => {
  const { g, p, q } = duel();
  g.botSettings.difficulty = "recruit";
  Object.assign(p, { ammo: 0, yaw: 1.2 });
  q.z = -7;
  q.melee = { kind: "charge", startTick: 0, strikeTick: 12, endTick: 42, yaw: Math.PI, struck: false };
  g.tick = 20;
  const c = idle();
  expect(botMeleeIntent(g, p, q, c)).toBe(true);
  expect(p.mode).toBe("Bracing");
  expect(c.aim).toBe(true);
  expect(Math.hypot(c.x, c.z)).toBe(0);
  expect(Math.abs(c.yaw)).toBeLessThan(1.2); // turning to face him
  // A loaded man shoots at him instead.
  p.ammo = 5;
  p.mode = "";
  botMeleeIntent(g, p, q, idle());
  expect(p.mode).not.toBe("Bracing");
});
