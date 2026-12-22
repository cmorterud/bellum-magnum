import { describe, expect, it } from "vitest";
import { readClientMessage, squadLeader } from "./protocol";
import { squadCode } from "./squads";

describe("squads", () => {
  it("names the squad so players can compare", () => {
    expect(squadCode("sq-abcdefghjkmn")).toBe("ABCD-EFGH-JKMN");
    expect(squadCode("review-1")).toBeUndefined();
  });
  it("leads from the lowest seat with a player", () => {
    expect(squadLeader([false, false, true, true])).toBe(2);
    expect(squadLeader([false, false, false, false])).toBeUndefined();
  });
});

describe("next battle message", () => {
  it("reads a valid pick and drops a bad one", () => {
    const pick = readClientMessage(
      JSON.stringify({ type: "next", round: 1, setup: { map: "verdun", tanks: true, rain: true, side: "red", difficulty: "veteran" } }),
    );
    expect(pick).toMatchObject({ type: "next", round: 1, setup: { map: "verdun", side: "red" } });
    expect(readClientMessage(JSON.stringify({ type: "next", round: 1, setup: { map: "training" } }))).toBeUndefined();
    // Round 0: the leader moves the squad before its first battle.
    expect(readClientMessage(JSON.stringify({ type: "next", round: 0, setup: { map: "verdun" } }))).toMatchObject({
      round: 0,
      setup: { map: "verdun" },
    });
    expect(readClientMessage(JSON.stringify({ type: "next", round: -1, setup: { map: "verdun" } }))).toBeUndefined();
  });
});

describe("scoreboard players", () => {
  it("tags other people's soldiers so they stand out from bots", async () => {
    const { humanTag } = await import("../scoreboard");
    const game = { localPlayerId: 1, humanPlayerIds: [0, 1, 3] };
    expect(humanTag(game, { id: 0 })).toContain("Player 1");
    expect(humanTag(game, { id: 1 })).toBe("");
    expect(humanTag(game, { id: 2 })).toBe("");
    expect(humanTag(game, { id: 3 })).toContain("Player 4");
  });
});
