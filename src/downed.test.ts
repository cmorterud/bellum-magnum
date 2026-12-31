import { expect, test } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import type { Soldier } from "./sim-types";
import { idle } from "./command";
import { testYard, groundHeight } from "./map";
import { downedRules, restrainDowned, targetable } from "./downed";
import { flagOccupant } from "./domination";
import { decodeSoldier, soldierSnapshot } from "./coop/soldier-snapshot";
import { grenadesFor } from "./soldier-classes";

const open = { ...testYard, boxes: [] };
function game(bots = false, teamSize = 4) {
  const g = new Game(new WorldCollision(open), bots, 60000, 7, undefined, {
    map: open,
    teamSize,
    ambientArtillery: false,
    assaults: false,
  });
  for (const p of g.players) p.protectedUntil = 0;
  return g;
}
const place = (g: Game, p: Soldier, x: number, z: number) => Object.assign(p, { x, z, y: groundHeight(x, z, g.map), vx: 0, vz: 0 });
const hurt = (g: Game, p: Soldier, amount: number, source: number, team: "blue" | "red" | null, details: object) =>
  (g as any).damage(p, amount, source, team, details);
const rifle = (zone = "chest") => ({ kind: "bullet", weapon: "Rifle", zone });

test("a heavy hit that would just kill leaves the soldier down and bleeding, not dead", () => {
  const g = game(true),
    p = g.players[1],
    shooter = g.players.find((q) => q.team === "red")!;
  hurt(g, p, 85, shooter.id, "red", rifle());
  expect(p.hp).toBe(100 - 85);
  hurt(g, p, 85, shooter.id, "red", rifle());
  expect(p.downed).toBeTruthy();
  expect(p.hp).toBe(downedRules.hp);
  expect(p.deaths).toBe(0);
  expect(shooter.kills).toBe(0);
  expect(p.weapon).toBe("pistol");
  expect(g.events.some((e) => e.type === "downed" && e.actor === p.id && e.source === shooter.id)).toBe(true);
  expect(g.events.some((e) => e.type === "death")).toBe(false);
  // Down, any further hit finishes them, and the finisher gets the kill.
  hurt(g, p, 10, shooter.id, "red", rifle("legs"));
  expect(p.hp).toBe(0);
  expect(p.downed).toBeNull();
  expect(shooter.kills).toBe(1);
  expect(g.events.find((e) => e.type === "death")).toMatchObject({ actor: p.id, killer: shooter.id, fate: "finished" });
});

test("a man down whose class has no pistol keeps his rifle and can't fire it", () => {
  const g = game(true),
    p = g.players[1],
    shooter = g.players.find((q) => q.team === "red")!;
  delete p.inventory!.sidearm;
  p.hp = 50;
  hurt(g, p, 85, shooter.id, "red", rifle());
  expect(p.downed).toBeTruthy();
  expect(p.weapon).toBe("serviceRifle");
  const command = { ...idle(), fire: true, aim: true };
  restrainDowned(g, p, command);
  expect(command).toMatchObject({ fire: false, aim: false });
});

test("head shots, crushing overkill, gas and fire still kill outright, and only one down a life", () => {
  const g = game(true),
    [a, b, c, d] = g.players.filter((q) => q.team === "blue"),
    red = g.players.find((q) => q.team === "red")!;
  hurt(g, a, 150, red.id, "red", rifle("head"));
  expect(a.hp).toBe(0);
  hurt(g, b, downedRules.maxHit + 1, red.id, "red", { kind: "artillery", weapon: "Artillery strike" });
  expect(b.hp).toBe(0);
  hurt(g, c, 100, red.id, "red", { kind: "gas", weapon: "Gas" });
  expect(c.hp).toBe(0);
  // Downed, bandaged, then hit again: this time it kills.
  hurt(g, d, 100, red.id, "red", { kind: "grenade", weapon: "Grenade" });
  expect(d.downed).toBeTruthy();
  d.downed = null;
  d.hp = 30;
  hurt(g, d, 40, red.id, "red", rifle());
  expect(d.hp).toBe(0);
});

test("unhelped, a downed soldier bleeds out and the soldier who downed them gets the kill", () => {
  const g = game(true),
    p = g.players[1],
    red = g.players.find((q) => q.team === "red")!;
  g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
  hurt(g, p, 100, red.id, "red", rifle());
  for (let i = 0; i < downedRules.bleedTicks - 1; i++) g.step(idle());
  expect(p.hp).toBeGreaterThan(0);
  g.step(idle());
  expect(p.hp).toBe(0);
  expect(red.kills).toBe(1);
  expect(p.lastDeath?.weapon).toBe("Rifle");
  expect(g.events.find((e) => e.type === "death")).toMatchObject({ actor: p.id, killer: red.id, fate: "bled" });
});

test("a downed player crawls slowly, fires only the pistol, can't capture, and can give up at once", () => {
  const g = game(true),
    p = g.players[0],
    red = g.players.find((q) => q.team === "red")!;
  g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
  place(g, p, 0, 0);
  hurt(g, p, 100, red.id, "red", rifle());
  for (let i = 0; i < 60; i++) g.step({ ...idle(), x: 1, sprint: true, grenade: true, melee: true, mantle: true });
  expect(p.x).toBeGreaterThan(downedRules.crawlSpeed * 2 * 0.7);
  expect(p.x).toBeLessThan(downedRules.crawlSpeed * 2 + 0.05);
  expect(p.grenades).toBe(grenadesFor(p.loadout));
  expect(p.melee).toBeNull();
  expect(flagOccupant(g, p, { ...g.sectors[0], x: p.x, z: p.z })).toBe(false);
  for (let i = 0; i < downedRules.giveUpTicks - 1; i++) g.step({ ...idle(), interact: true });
  expect(p.hp).toBeGreaterThan(0);
  g.step({ ...idle(), interact: true });
  expect(p.hp).toBe(0);
  expect(red.kills).toBe(1);
  expect(g.events.find((e) => e.type === "death")).toMatchObject({ actor: 0, fate: "gaveUp" });
});

test("redeploying while down is giving up, credited to the shooter", () => {
  const g = game(true),
    p = g.players[0],
    red = g.players.find((q) => q.team === "red")!;
  hurt(g, p, 100, red.id, "red", rifle());
  expect(g.redeploy()).toBe(true);
  expect(p.hp).toBe(0);
  expect(red.kills).toBe(1);
});

test("a comrade holding Interact drags the casualty while moving and bandages them while still", () => {
  const g = game(true),
    rescuer = g.players[0],
    p = g.players[1],
    red = g.players.find((q) => q.team === "red")!;
  g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
  place(g, rescuer, 0, 0);
  place(g, p, 1.2, 0);
  hurt(g, p, 100, red.id, "red", rifle());
  const bleedUntil = p.downed!.bleedUntil;
  // Drag 3 m west: the casualty comes along behind, the rescuer slowed.
  for (let i = 0; i < 60; i++) g.step({ ...idle(), x: -1, interact: true, fire: true });
  expect(rescuer.x).toBeLessThan(-2);
  expect(rescuer.x).toBeGreaterThan(-downedRules.dragSpeed * 2 - 0.05);
  expect(Math.hypot(p.x - rescuer.x, p.z - rescuer.z)).toBeLessThan(downedRules.dragGap + 0.1);
  expect(p.x).toBeLessThan(-1);
  expect(rescuer.tending?.dragging).toBe(true);
  expect(g.events.some((e) => e.type === "fire" && e.actor === 0)).toBe(false);
  // The bleeding stops while someone tends the wound.
  expect(p.downed!.bleedUntil).toBe(bleedUntil + 60);
  for (let i = 0; i < downedRules.bandageTicks - 1; i++) g.step({ ...idle(), interact: true });
  expect(p.downed).toBeTruthy();
  g.step({ ...idle(), interact: true });
  expect(p.downed).toBeNull();
  expect(p.hp).toBe(downedRules.reviveHp);
  expect(p.deaths).toBe(0);
  expect(g.events.some((e) => e.type === "revived" && e.actor === p.id && e.rescuer === 0)).toBe(true);
  expect(rescuer.tending).toBeNull();
});

test("a revive saves the reinforcement a death and respawn would have cost", () => {
  const g = game(true),
    rescuer = g.players[0],
    p = g.players[1],
    red = g.players.find((q) => q.team === "red")!;
  g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
  Object.assign(g.reinforcements, { enabled: true, finalAt: 0 });
  const before = g.reinforcements.remaining.blue;
  place(g, rescuer, 0, 0);
  place(g, p, 1, 0);
  hurt(g, p, 100, red.id, "red", rifle());
  for (let i = 0; i < downedRules.bandageTicks; i++) g.step({ ...idle(), interact: true });
  expect(p.hp).toBe(downedRules.reviveHp);
  for (let i = 0; i < 200; i++) g.step(idle());
  expect(g.reinforcements.remaining.blue).toBe(before);
});

test("bots leave a downed enemy alone unless he fires", () => {
  const g = game(true),
    p = g.players[1];
  hurt(g, p, 100, g.players.find((q) => q.team === "red")!.id, "red", rifle());
  expect(targetable(g, p)).toBe(false);
  p.lastShotAt = g.tick;
  expect(targetable(g, p)).toBe(true);
  g.tick += downedRules.shotExposureTicks;
  expect(targetable(g, p)).toBe(false);
});

test("a bot goes to a downed comrade and bandages them, the player included", () => {
  for (const casualty of [1, 0]) {
    const g = game(true);
    const blue = g.players.filter((q) => q.team === "blue"),
      red = g.players.filter((q) => q.team === "red");
    // Enemies far off and harmless; the helper only.
    for (const q of red) {
      place(g, q, 200, 200);
      q.protectedUntil = Infinity;
    }
    for (const q of blue) place(g, q, -40, 30);
    const p = g.players[casualty],
      helper = blue.find((q) => q.id !== 0 && q.id !== casualty)!;
    place(g, p, 0, 0);
    place(g, helper, -10, 3);
    const others = new Set(blue.filter((q) => q !== helper && q !== p).map((q) => q.id));
    g.commandOverride = (_, q) => (others.has(q.id) || red.includes(q) ? { ...idle(), yaw: q.yaw } : (undefined as any));
    hurt(g, p, 100, red[0].id, "red", rifle());
    let revived = -1;
    for (let i = 0; i < 30 * 20 && revived < 0; i++) {
      g.step(idle());
      if (g.events.some((e) => e.type === "revived" && e.actor === p.id)) revived = g.tick;
    }
    expect(revived).toBeGreaterThan(0);
    expect(p.hp).toBe(downedRules.reviveHp);
  }
});

test("in big battles, where bots think every other tick, a helper's held Interact still carries", () => {
  const g = game(true);
  g.botThinkStride = 2;
  const blue = g.players.filter((q) => q.team === "blue"),
    red = g.players.filter((q) => q.team === "red");
  for (const q of red) {
    place(g, q, 200, 200);
    q.protectedUntil = Infinity;
    q.hp = 0;
    q.respawnAt = Infinity;
  }
  for (const q of blue) {
    place(g, q, -40, 30);
    q.protectedUntil = Infinity;
  }
  const p = g.players[1],
    helper = blue.find((q) => q.id !== 0 && q.id !== 1)!;
  place(g, p, 0, 0);
  place(g, helper, -10, 3);
  p.protectedUntil = 0;
  hurt(g, p, 100, red[0].id, "red", rifle());
  let revived = false;
  for (let i = 0; i < 30 * 20 && !revived; i++) {
    g.step(idle());
    revived = g.events.some((e) => e.type === "revived" && e.actor === p.id);
  }
  expect(revived).toBe(true);
});

test("a light wound can be dressed once a life by holding Interact", () => {
  const g = game(true),
    p = g.players[0];
  g.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
  p.hp = 40;
  for (let i = 0; i < downedRules.dressTicks; i++) g.step({ ...idle(), interact: true });
  expect(p.hp).toBe(downedRules.dressHp);
  expect(p.dressed).toBe(true);
  p.hp = 30;
  for (let i = 0; i < downedRules.dressTicks * 2; i++) g.step({ ...idle(), interact: true });
  expect(p.hp).toBe(30);
});

test("co-op guests see who is down and who is tending them", () => {
  const g = game(true),
    p = g.players[1],
    r = g.players[0];
  hurt(g, p, 100, g.players.find((q) => q.team === "red")!.id, "red", rifle());
  r.tending = { target: 1, since: 0, progress: 30, dragging: false };
  const seen = decodeSoldier(soldierSnapshot(p, g.tick)),
    rescuer = decodeSoldier(soldierSnapshot(r, g.tick));
  expect(seen.downed).toBeTruthy();
  expect(rescuer.tending).toMatchObject({ target: 1, progress: 30 });
});

test("stretcher bearers fetch a casualty nobody else can reach and bring them in without a death", async () => {
  const { stretcherRules } = await import("./stretcher");
  const g = game(true);
  const blue = g.players.filter((q) => q.team === "blue"),
    red = g.players.filter((q) => q.team === "red");
  for (const q of red) {
    place(g, q, 200, 200);
    q.protectedUntil = Infinity;
  }
  const p = blue[1];
  place(g, p, 10, 0);
  // Out of a lone helper's reach, inside the bearers'.
  place(g, blue[2], 10 - 45, 2);
  place(g, blue[3], 10 - 47, -2);
  place(g, blue[0], -60, 30);
  g.commandOverride = (_, q) => (red.includes(q) || q.id === 0 ? { ...idle(), yaw: q.yaw } : (undefined as any));
  Object.assign(g.reinforcements, { enabled: true, finalAt: 0 });
  const pool = g.reinforcements.remaining.blue;
  hurt(g, p, 100, red[0].id, "red", rifle());
  const phases: string[] = [];
  for (let i = 0; i < 30 * 60 && !phases.includes("evacuated"); i++) {
    g.step(idle());
    for (const e of g.events) if (e.type === "stretcher") phases.push(e.phase);
    if (phases.includes("lifted") || g.stretchers.parties[0]?.liftedAt !== undefined) {
      const party = g.stretchers.parties[0];
      if (party && g.tick - party.liftedAt! > stretcherRules.liftTicks + 5) {
        const [f, b] = [g.players[party.front], g.players[party.back]];
        expect(Math.hypot(f.x - b.x, f.z - b.z)).toBeLessThan(stretcherRules.length + 0.2);
        expect(Math.hypot(p.x - (f.x + b.x) / 2, p.z - (f.z + b.z) / 2)).toBeLessThan(0.01);
      }
    }
  }
  expect(phases[0]).toBe("sent");
  expect(phases).toContain("evacuated");
  expect(p.downed).toBeNull();
  expect(p.hp).toBe(100);
  expect(p.deaths).toBe(0);
  expect(red[0].kills).toBe(0);
  expect(g.reinforcements.remaining.blue).toBe(pool);
});

test("a fallen bearer drops the stretcher and the casualty bleeds again", () => {
  const g = game(true);
  const blue = g.players.filter((q) => q.team === "blue"),
    red = g.players.filter((q) => q.team === "red");
  for (const q of red) {
    place(g, q, 200, 200);
    q.protectedUntil = Infinity;
  }
  const p = blue[1];
  place(g, p, 10, 0);
  place(g, blue[2], 10 - 45, 2);
  place(g, blue[3], 10 - 47, -2);
  place(g, blue[0], -60, 30);
  g.commandOverride = (_, q) => (red.includes(q) || q.id === 0 ? { ...idle(), yaw: q.yaw } : (undefined as any));
  hurt(g, p, 100, red[0].id, "red", rifle());
  let lifted = false;
  for (let i = 0; i < 30 * 40 && !lifted; i++) {
    g.step(idle());
    lifted = g.stretchers.parties[0]?.liftedAt !== undefined;
  }
  expect(lifted).toBe(true);
  const party = g.stretchers.parties[0];
  hurt(g, g.players[party.back], 150, red[0].id, "red", rifle("head"));
  g.step(idle());
  expect(g.events.some((e) => e.type === "stretcher" && e.phase === "dropped")).toBe(true);
  expect(g.stretchers.parties).toHaveLength(0);
  expect(p.downed).toBeTruthy();
});
