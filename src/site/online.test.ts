import { describe, expect, it } from "vitest";
import type { BattleListing, SquadListing } from "../coop/squads";
import { company, onlineNow, playersNow } from "./online";

const battle = (players: number, seats = 32) => ({ players, seats }) as BattleListing;
const squad = (players: number) => ({ players }) as SquadListing;
const front = (battles: BattleListing[], squads: SquadListing[] = [], state: "live" | "looking" | "unreachable" = "live") => ({
  battles,
  squads,
  state,
});

describe("pointing people to online play", () => {
  it("says nothing while nobody is there, or while the list can't be read", () => {
    for (const nobody of [front([]), front([battle(0)]), front([battle(3)], [], "looking"), front([battle(3)], [], "unreachable")]) {
      expect(onlineNow(nobody)).toBe("");
      expect(company(nobody).people).toBe(0);
    }
  });
  it("counts only people somebody could join", () => {
    expect(onlineNow(front([battle(1)]))).toBe("1 person is playing online now.");
    expect(onlineNow(front([battle(2)], [squad(1)]))).toBe("3 people are playing online now.");
    expect(onlineNow(front([battle(32, 32)], [squad(4)]))).toBe("");
  });
  it("leads to the battles, or to the squads when only those have anyone", () => {
    expect(company(front([battle(2)], [squad(1)])).page).toBe("pvp");
    expect(company(front([], [squad(1)])).page).toBe("co-op");
  });
  it("never says that a battle is going when none is", () => {
    expect(playersNow(front([]), "Find a battle")).toBe("Find a battle");
    expect(playersNow(front([battle(1)]), "Find a battle")).toBe("1 player in battle now");
  });
});
