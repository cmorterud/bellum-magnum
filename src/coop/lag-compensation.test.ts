import { expect, it } from "vitest";
import { maxRewindTicks, rewindTicks } from "../lag-compensation";
import { periscopeEye } from "../periscope";
import type { Event } from "../sim-types";
import { idle } from "../command";
import type { V3 } from "../engine/vec";
import { loadCoopMap } from "./maps";
import { coopSetup, readClientMessage } from "./protocol";
import { CoopRoom } from "./room";

// 100 ms between the server moving a soldier and the guest's screen drawing
// it there: three 30 Hz ticks.
const defaultLatencyTicks = 3;
const botSpeed = 5; // m/s, a running man
const range = 8;

async function setUp() {
  const setup = coopSetup("spring-offensive", false, false);
  const room = new CoopRoom(["rifleman", "marksman"], 480, setup, await loadCoopMap(setup.map));
  room.game.commandOverride = () => idle();
  const g = room.game,
    guest = g.players[1];
  const bot = g.players.find((p) => p.team !== guest.team && !g.humanPlayerIds.includes(p.id))!;
  // Somewhere the guest can see a bot run across eight metres of open
  // ground: try the guest at each soldier's spawn until one looks out on some.
  let yaw = 0,
    found = false;
  for (const spot of g.players.map((p) => ({ x: p.x, y: p.y, z: p.z }))) {
    Object.assign(guest, spot);
    const eye = periscopeEye(guest);
    for (yaw = 0; yaw < Math.PI * 2 && !found; yaw += Math.PI / 8) {
      const ahead = (d: number, side: number): V3 => ({
        x: eye.x + Math.sin(yaw) * d + Math.cos(yaw) * side,
        y: eye.y - 0.5,
        z: eye.z - Math.cos(yaw) * d + Math.sin(yaw) * side,
      });
      // Clear to the bot's chest all along his run, on ground level with the
      // guest's (not up on a parapet above a guest in a trench).
      const level = (at: V3) =>
        g.collision.ray({ ...at, y: guest.y + 1.5 }, { ...at, y: guest.y + 0.3 }) === 1 &&
        g.collision.ray({ ...at, y: guest.y + 0.3 }, { ...at, y: guest.y - 0.3 }) < 1;
      const chest = (side: number): V3 => ({ ...ahead(range, side), y: guest.y + 1.2 });
      found = [-2, -1, 0, 1, 2].every(
        (side) =>
          g.collision.ray(eye, ahead(range + 1, side)) === 1 && g.collision.ray(eye, chest(side)) === 1 && level(ahead(range, side)),
      );
    }
    if (found) {
      yaw -= Math.PI / 8;
      break;
    }
  }
  expect(found).toBe(true);
  // Everyone else well out of the line.
  for (const p of g.players)
    if (p !== guest && p !== bot) {
      p.x += 500;
      p.z += 500;
    }
  const across = { x: Math.cos(yaw), z: Math.sin(yaw) };
  const start = { x: guest.x + Math.sin(yaw) * range - across.x * 1.5, z: guest.z - Math.cos(yaw) * range - across.z * 1.5 };
  Object.assign(bot, { x: start.x, z: start.z, y: guest.y, vx: 0, vz: 0, hp: 100, protectedUntil: 0, crouched: false });
  return { room, guest, bot, yaw, across };
}

function aimAt(from: V3, to: V3) {
  const dx = to.x - from.x,
    dy = to.y - from.y,
    dz = to.z - from.z;
  return { yaw: Math.atan2(dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) };
}

/**
 * The guest fires at a bot running across their sights, aiming at the bot
 * where their screen shows him: 100 ms behind the server. Returns whether
 * the bot was hit.
 */
async function fireAtRunningBot(sendView: boolean, latencyTicks = defaultLatencyTicks) {
  const { room, guest, bot, yaw, across } = await setUp();
  const g = room.game;
  const shown = new Map<number, V3>();
  let now = 0,
    sequence = 0;
  const hits: Event[] = [];
  for (let i = 0; i < 40; i++) {
    const view = g.tick - latencyTicks;
    const seen = shown.get(view) ?? { x: bot.x, y: bot.y, z: bot.z };
    const fire = i === 30;
    const aim = aimAt(periscopeEye(guest), { x: seen.x, y: seen.y + 1.2, z: seen.z });
    const command = { ...idle(), aim: true, firstPerson: true, ...(i > 3 ? aim : { yaw, pitch: 0 }), fire };
    room.input(1, { type: "input", sequence: ++sequence, command, ...(sendView ? { view } : {}) }, now);
    // The bot runs on, on the server.
    bot.x += (across.x * botSpeed) / 30;
    bot.z += (across.z * botSpeed) / 30;
    bot.vx = bot.vz = 0;
    now += 1000 / 30;
    room.step(now);
    shown.set(g.tick, { x: bot.x, y: bot.y, z: bot.z });
    hits.push(...room.takeEvents().filter((e) => e.type === "impact" && e.actor === guest.id && e.target === bot.id && e.hit));
  }
  return hits.length > 0;
}

it("lands a guest's shot on a running bot where the guest saw him at 100 ms latency", async () => {
  expect(await fireAtRunningBot(true)).toBe(true);
  // Judged where the bot is on the server, the same shot falls behind him.
  expect(await fireAtRunningBot(false)).toBe(false);
});

it("still lands it for a player an ocean away: 450 ms behind the server", async () => {
  expect(await fireAtRunningBot(true, 14)).toBe(true);
  expect(await fireAtRunningBot(false, 14)).toBe(false);
});

it("rewinds no further than the limit and never into the future", () => {
  expect(rewindTicks(100, 97.2)).toBe(3);
  expect(rewindTicks(100, 104)).toBe(0);
  expect(rewindTicks(100, undefined)).toBe(0);
  expect(rewindTicks(100, 0)).toBe(maxRewindTicks);
});

it("reads the guest's view tick off the wire and rejects nonsense", () => {
  const input = (view: unknown) =>
    readClientMessage(JSON.stringify({ type: "input", round: 1, sequence: 1, command: { x: 0, z: 0, yaw: 0, pitch: 0 }, view }));
  expect(input(1234.5)).toMatchObject({ view: 1234.5 });
  for (const bad of [-1, "12", null, 1e12]) expect(input(bad)).not.toHaveProperty("view");
});

it("records who was alive at each tick, so a rewound round passes through the dead", async () => {
  const { room, bot } = await setUp();
  const g = room.game;
  g.viewLag.set(1, 2);
  for (let i = 0; i < 3; i++) room.step(0);
  const past = g.hitHistory!.at(g.tick - 2)!;
  expect(past[bot.id].alive).toBe(true);
  Object.assign(bot, { hp: 0, respawnAt: g.tick + 300 });
  room.step(0);
  expect(g.hitHistory!.at(g.tick)![bot.id].alive).toBe(false);
});
