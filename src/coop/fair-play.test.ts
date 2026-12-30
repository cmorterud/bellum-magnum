import { describe, expect, it } from "vitest";
import { idle } from "../command";
import { maxRewindTicks } from "../lag-compensation";
import { SaveStore } from "../save-store";
import type { Event } from "../sim-types";
import {
  allowedRewind,
  addressKey,
  FairPlayStats,
  fairPlayRules,
  RemovedList,
  reportControlsHTML,
  StepBudget,
  voteLine,
  VoteKick,
  votesNeeded,
} from "./fair-play";
import { coopTickRate, readClientMessage } from "./protocol";
import { CoopRoom } from "./room";
import { pickBattle, rememberRemovedFrom, removedFromRooms } from "./squads";

// Seat 0 walks east (open ground at Fort Vaux for 20 ticks) for `ticks` ticks; perTick inputs arrive each tick, and
// `stall` ticks in the middle get none (their inputs come in a burst after).
function walk(ticks: number, perTick: number, stall?: { from: number; length: number }) {
  const room = new CoopRoom(["rifleman", "rifleman"]);
  room.game.commandOverride = () => idle();
  const p = room.game.players[0],
    start = { x: p.x, z: p.z };
  let sequence = 0,
    owed = 0;
  for (let tick = 0; tick < ticks; tick++) {
    const now = tick * (1000 / coopTickRate);
    const stalled = stall && tick >= stall.from && tick < stall.from + stall.length;
    if (stalled) owed += perTick;
    else for (let i = 0; i < perTick + owed; i++) room.input(0, { type: "input", sequence: ++sequence, command: { ...idle(), x: 1 } }, now);
    if (!stalled) owed = 0;
    room.step(now);
  }
  return { distance: Math.hypot(p.x - start.x, p.z - start.z), refused: room.fairPlay(0).refusedSteps };
}

describe("step budget", () => {
  it("spends only what ticks without a step earned, up to the cap", () => {
    const budget = new StepBudget(3);
    expect(budget.take()).toBe(false);
    for (let i = 0; i < 10; i++) budget.earn();
    expect([budget.take(), budget.take(), budget.take(), budget.take()]).toEqual([true, true, true, false]);
    expect(budget.refused).toBe(2);
  });

  it("walks a page that floods the room with inputs no faster than an honest one", () => {
    const honest = walk(20, 1),
      flood = walk(20, 3);
    // Unchecked, the flood walked three times as far (7.6 m against 2.5 m).
    expect(honest.distance).toBeGreaterThan(2);
    expect(flood.distance).toBeLessThanOrEqual(honest.distance * 1.05);
    expect(flood.refused).toBeGreaterThan(0);
  });

  it("still lets a page that stalled catch up the steps it owed", () => {
    const honest = walk(30, 1),
      stalled = walk(30, 1, { from: 5, length: 10 });
    expect(stalled.distance).toBeGreaterThan(honest.distance * 0.9);
    expect(stalled.refused).toBe(0);
  });
});

describe("rewind allowance", () => {
  it("judges shots no further back than the page's own round trip allows", () => {
    expect(allowedRewind(undefined, 30)).toBe(maxRewindTicks);
    expect(allowedRewind(40, 30)).toBe(9);
    expect(allowedRewind(0, 30)).toBeLessThan(maxRewindTicks);
    expect(allowedRewind(2000, 30)).toBe(maxRewindTicks);
  });

  it("clamps a claimed view older than the page's ping and counts it", () => {
    const room = new CoopRoom(["rifleman", "rifleman"]);
    room.game.commandOverride = () => idle();
    for (let i = 0; i < 20; i++) room.step(i * 33);
    room.input(0, { type: "input", sequence: 1, command: idle(), ping: 20 }, 700);
    room.input(0, { type: "input", sequence: 2, command: idle(), view: 0 }, 700);
    room.step(700);
    room.step(733);
    expect(room.game.viewLag.get(0)).toBe(allowedRewind(20, coopTickRate));
    expect(room.fairPlay(0).stats.rewindClamped).toBe(1);
  });
});

describe("player record", () => {
  const team = (id: number) => (id < 10 ? "blue" : "red");
  it("counts shots, hits, head shots and team kills, and flags each once", () => {
    const stats = new FairPlayStats();
    const events: object[] = [];
    for (let i = 0; i < 70; i++) {
      events.push({
        type: "fire",
        actor: 1,
        projectile: i,
        from: { x: 0, y: 0, z: 0 },
        to: { x: 0, y: 0, z: 1 },
        recoil: { pitch: 0, yaw: 0 },
      });
      events.push({ type: "impact", actor: 1, projectile: i, at: { x: 0, y: 0, z: 1 }, target: 12, hit: true });
      events.push({ type: "damage", actor: 12, source: 1, zone: "head", kind: "bullet" });
    }
    for (let i = 0; i < fairPlayRules.teamKillVote; i++) events.push({ type: "death", actor: 2, killer: 1 });
    // Another player's shots and a death by the player's own hand don't count.
    events.push(
      { type: "death", actor: 1, killer: 1 },
      { type: "impact", actor: 3, projectile: 0, at: { x: 0, y: 0, z: 0 }, target: 12, hit: true },
    );
    stats.count(1, events as Event[], team);
    expect(stats.summary()).toMatchObject({ shots: 70, hits: 70, heads: 70, teamKills: fairPlayRules.teamKillVote, kills: 0 });
    expect(stats.newFlags(0).sort()).toEqual(["aim", "teamKilling"]);
    expect(stats.newFlags(fairPlayRules.refusedSteps)).toEqual(["speed"]);
    expect(stats.newFlags(fairPlayRules.refusedSteps)).toEqual([]);
  });

  it("leaves an ordinary good player unflagged", () => {
    const stats = new FairPlayStats();
    const events: object[] = [];
    for (let i = 0; i < 100; i++) {
      events.push({
        type: "fire",
        actor: 1,
        projectile: i,
        from: { x: 0, y: 0, z: 0 },
        to: { x: 0, y: 0, z: 1 },
        recoil: { pitch: 0, yaw: 0 },
      });
      if (i % 2) events.push({ type: "impact", actor: 1, projectile: i, at: { x: 0, y: 0, z: 1 }, target: 12, hit: true });
      if (i % 8 === 1) events.push({ type: "damage", actor: 12, source: 1, zone: "head", kind: "bullet" });
    }
    events.push({ type: "death", actor: 2, killer: 1 });
    stats.count(1, events as Event[], team);
    expect(stats.newFlags(10)).toEqual([]);
  });
});

describe("vote kick", () => {
  const voters = [0, 1, 2, 3, 4];
  it("needs 60% of the other players and never fewer than two", () => {
    expect([1, 2, 3, 4, 5, 10].map(votesNeeded)).toEqual([2, 2, 2, 3, 3, 6]);
  });

  it("passes when enough say yes, and names the outcome", () => {
    const votes = new VoteKick();
    expect(votes.report(0, "a", 4, "cheating", voters, 0)).toBe("started");
    expect(votes.view(4, voters, 0)).toMatchObject({ target: 4, yes: 1, needed: 3, seconds: 30 });
    expect(votes.view(4, voters, 0)?.mine).toBeUndefined();
    expect(votes.view(1, voters, 0)?.mine).toBeNull();
    // The target's own vote doesn't count; another report on them is a yes.
    votes.cast(4, false);
    expect(votes.report(1, "b", 4, "griefing", voters, 1000)).toBe("counted");
    expect(votes.settle(voters, 1000)).toBeUndefined();
    votes.cast(2, true);
    expect(votes.settle(voters, 2000)).toMatchObject({ target: 4, passed: true, yes: 3, no: 0, reason: "cheating" });
    expect(votes.running).toBeUndefined();
  });

  it("fails once too many say no or time runs out, and then protects the target a while", () => {
    const votes = new VoteKick();
    votes.report(0, "a", 4, "cheating", voters, 0);
    votes.cast(1, false);
    expect(votes.settle(voters, 100)).toBeUndefined();
    votes.cast(2, false);
    expect(votes.settle(voters, 200)).toMatchObject({ passed: false, yes: 1, no: 2 });
    expect(votes.report(1, "b", 4, "cheating", voters, 300)).toBe("targetCooldown");

    const timed = new VoteKick();
    timed.report(0, "a", 3, "griefing", voters, 0);
    expect(timed.settle(voters, fairPlayRules.voteMs - 1)).toBeUndefined();
    expect(timed.settle(voters, fairPlayRules.voteMs)).toMatchObject({ passed: false });
  });

  it("keeps one vote at a time, a caller's cooldown by address, and needs other players", () => {
    const votes = new VoteKick();
    expect(votes.report(0, "a", 0, "cheating", voters, 0)).toBe("invalid");
    expect(votes.report(0, "a", 3, "cheating", [0, 3], 0)).toBe("tooFew");
    expect(votes.report(0, "a", 3, "cheating", voters, 0)).toBe("started");
    expect(votes.report(1, "b", 4, "cheating", voters, 10)).toBe("busy");
    votes.cancel(3);
    // The same address from another seat waits out the cooldown.
    expect(votes.report(2, "a", 4, "cheating", voters, 20)).toBe("callerCooldown");
    expect(votes.report(2, "a", 4, "cheating", voters, fairPlayRules.callerCooldownMs + 20)).toBe("started");
  });

  it("ends a vote whose target left, and drops votes of players who left", () => {
    const votes = new VoteKick();
    votes.report(0, "a", 4, "cheating", voters, 0);
    votes.cast(1, true);
    votes.cast(2, true);
    // Players 1 and 2 left before it counted: 1 of 2 needed.
    expect(votes.settle([0, 3, 4], 100)).toBeUndefined();
    expect(votes.view(0, [0, 3, 4], 100)).toMatchObject({ yes: 1, needed: 2 });
    expect(votes.settle([0, 3], 200)).toBeUndefined();
    expect(votes.running).toBeUndefined();
  });

  it("lets the room call a vote itself on a run of team kills", () => {
    const votes = new VoteKick();
    expect(votes.callVote(2, "teamKilling", voters, 0)).toBe(true);
    expect(votes.view(0, voters, 0)).toMatchObject({ server: true, yes: 0 });
    expect(votes.callVote(3, "teamKilling", voters, 0)).toBe(false);
  });

  it("words the vote for the voter, the target and someone who voted", () => {
    const view = { target: 4, reason: "cheating" as const, yes: 1, no: 0, needed: 3, seconds: 20 };
    expect(voteLine({ ...view, mine: null }, "Player 5")).toBe("Vote to remove Player 5 · Cheating · F1 yes · F2 no · 1 of 3 yes · 20 s");
    expect(voteLine({ ...view, mine: true }, "Player 5")).toMatch(/You voted yes/);
    expect(voteLine(view, "Player 5")).toMatch(/^Players are voting on removing you/);
  });
});

describe("removed players", () => {
  it("keeps a removed address out for half an hour and survives storage", () => {
    const list = new RemovedList();
    list.add("abc", 0);
    expect(list.has("abc", fairPlayRules.removedMs - 1)).toBe(true);
    const back = new RemovedList(list.entries(1000));
    expect(back.has("abc", 1000)).toBe(true);
    expect(back.has("abc", fairPlayRules.removedMs)).toBe(false);
    expect(back.has(undefined, 0)).toBe(false);
    expect(new RemovedList(list.entries(1000)).next(1000)).toBe(fairPlayRules.removedMs);
    expect(new RemovedList().next(0)).toBe(Infinity);
  });

  it("hashes an address with the room, never keeping it as it is", async () => {
    const key = await addressKey("203.0.113.9", "pb-abcdefghjkmn", "secret");
    expect(key).toBe(await addressKey("203.0.113.9", "pb-abcdefghjkmn", "secret"));
    expect(key).not.toBe(await addressKey("203.0.113.9", "pb-abcdefghjkmn", "another"));
    expect(key).toMatch(/^[0-9a-f]{16}$/);
    expect(key).not.toBe(await addressKey("203.0.113.9", "pb-bcdefghjkmnp", "secret"));
  });

  it("sends a removed browser's Play button to another battle", () => {
    const items = new Map<string, string>();
    const store = new SaveStore(() => ({
      getItem: (k: string) => items.get(k) ?? null,
      setItem: (k: string, v: string) => void items.set(k, v),
      removeItem: (k: string) => void items.delete(k),
    }));
    rememberRemovedFrom("pb-abcdefghjkmn", 0, store);
    rememberRemovedFrom("sq-abcdefghjkmn", 0, store);
    expect(removedFromRooms(1000, store)).toEqual(["pb-abcdefghjkmn"]);
    expect(removedFromRooms(31 * 60_000, store)).toEqual([]);
    const rows = [
      { room: "pb-abcdefghjkmn", map: "railhead", players: 5, seats: 12, phase: "playing" as const, updated: 0 },
      { room: "pb-bcdefghjkmnp", map: "railhead", players: 2, seats: 12, phase: "playing" as const, updated: 0 },
    ];
    expect(pickBattle(rows, 1000)?.room).toBe("pb-abcdefghjkmn");
    expect(pickBattle(rows, 1000, ["pb-abcdefghjkmn"])?.room).toBe("pb-bcdefghjkmnp");
  });
});

it("reads reports and votes from pages, and lists other players to report", () => {
  expect(readClientMessage(JSON.stringify({ type: "report", seat: 3, reason: "cheating" }))).toEqual({
    type: "report",
    seat: 3,
    reason: "cheating",
  });
  expect(readClientMessage(JSON.stringify({ type: "report", seat: 3, reason: "rude" }))).toBeUndefined();
  expect(readClientMessage(JSON.stringify({ type: "report", seat: 99, reason: "cheating" }))).toBeUndefined();
  expect(readClientMessage(JSON.stringify({ type: "vote", yes: false }))).toEqual({ type: "vote", yes: false });
  expect(readClientMessage(JSON.stringify({ type: "vote", yes: "yes" }))).toBeUndefined();
  const html = reportControlsHTML(2, "Player <3>", false);
  expect(html.match(/class="secondary report-button" data-seat="2"/g)).toHaveLength(3);
  expect(html).toContain("Player &lt;3&gt;");
  expect(reportControlsHTML(5, "Player 6", true)).not.toContain("<button");
});
