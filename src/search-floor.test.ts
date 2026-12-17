import { afterEach, describe, expect, it } from "vitest";
import { botWorkRules } from "./bot-scheduler";
import { searchWork } from "./navigation-search";
import { spendSearchRoom, searchRoom } from "./navigation";
// A soldier weighing eight shelters under shellfire ran eight searches in one
// decision, each promised the search floor: 2,400 units on top of a tick that
// was already full (night raid, capture the flag: 8 stall ticks in 10 minutes).
describe("the search floor is shared by one decision", () => {
  afterEach(() => {
    searchWork.room = Infinity;
    searchWork.floor = Infinity;
  });

  it("gives a search the room its tick has left", () => {
    searchWork.room = 2000;
    searchWork.floor = botWorkRules.decisionFloor;
    expect(searchRoom()).toBe(2000);
    spendSearchRoom(500);
    expect(searchRoom()).toBe(1500);
    expect(searchWork.floor).toBe(botWorkRules.decisionFloor);
  });

  it("promises the floor on a full tick, once a decision and not once a search", () => {
    searchWork.room = 0;
    searchWork.floor = botWorkRules.decisionFloor;
    let spent = 0;
    for (let search = 0; search < 8; search++) {
      const room = searchRoom();
      expect(room).toBeGreaterThanOrEqual(botWorkRules.searchCrumb);
      spendSearchRoom(room);
      spent += room;
    }
    expect(spent).toBeLessThanOrEqual(botWorkRules.decisionFloor + 8 * botWorkRules.searchCrumb);
    expect(spent).toBeLessThan((8 * botWorkRules.searchFloor) / 2);
  });

  it("keeps a full tick's work under a stall with the floor on top", () => {
    expect(botWorkRules.ceiling + botWorkRules.searchNodes / 2).toBeLessThanOrEqual(botWorkRules.stall);
    expect(botWorkRules.decisionFloor).toBeLessThanOrEqual(botWorkRules.searchFloor);
  });
});
