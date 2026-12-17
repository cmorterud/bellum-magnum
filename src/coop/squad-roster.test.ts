import { describe, expect, it } from "vitest";
import { readClientMessage, squadLeader } from "./protocol";
import { squadRosterHTML } from "./squad-roster";

describe("squad roster", () => {
  it("lists every seated player, marks you and the leader", () => {
    const html = squadRosterHTML(2, [false, true, true, false], [false, true, true, false], [false, true, false, false]);
    expect(html).toContain("2 of 4</span> in");
    expect(html.match(/Open place/g)).toHaveLength(2);
    const rows = [...html.matchAll(/<li[^>]*data-seat="(\d)">(.*?)<\/li>/g)].map((m) => [
      m[1],
      m[2]
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    ]);
    expect(rows).toEqual([
      ["1", "Player 2 squad leader ready"],
      ["2", "Player 3 you choosing"],
    ]);
  });
  it("names the squad so players can compare", async () => {
    const { squadCode } = await import("./squads");
    expect(squadCode("sq-abcdefghjkmn")).toBe("ABCD-EFGH-JKMN");
    expect(squadCode("review-1")).toBeUndefined();
    expect(squadRosterHTML(0, [true, false, false, false], [true, false, false, false], undefined, "ABCD-EFGH-JKMN")).toContain(
      "ABCD-EFGH-JKMN",
    );
  });
  it("shows a dropped player as reconnecting", () => {
    expect(squadRosterHTML(0, [true, true, false, false], [true, false, false, false])).toMatch(/Player 2.*reconnecting/);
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
