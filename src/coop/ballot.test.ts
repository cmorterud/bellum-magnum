import { describe, expect, it } from "vitest";
import { Ballot, ballotRules, battleChoices, squadChoices } from "./ballot";
import { ballotHTML, ballotStatus } from "./ballot-view";
import { battleRotation, battleSetup, coopSetup, nextBattle, readClientMessage } from "./protocol";
import { mapTraits } from "../map-traits";

describe("a public battle's vote", () => {
  const last = battleSetup(battleRotation.at(-1)!, "red"),
    choices = battleChoices(last);
  it("offers the next battlefields of the rotation, never the one just fought", () => {
    expect(choices.map((c) => c.map)).toEqual(battleRotation.slice(0, 3));
    expect(choices[0]).toEqual(nextBattle(last));
  });
  it("goes round the battlefields it has been on once those are enough to fill the server's memory", () => {
    const five = new Set(battleRotation.slice(0, ballotRules.mostMaps));
    for (const map of five) {
      const offered = battleChoices(battleSetup(map as (typeof battleRotation)[number]), [], five).map((c) => c.map);
      expect(offered).toHaveLength(ballotRules.choices);
      for (const next of offered) expect(five.has(next) && next !== map).toBe(true);
    }
    const four = new Set([...five].slice(0, 4));
    expect(battleChoices(battleSetup(battleRotation[3]), [], four)[0].map).toBe(battleRotation[4]);
  });
  it("closes after a quarter of a minute, on the next in turn if nobody votes", () => {
    const ballot = new Ballot(choices, 1000, true);
    expect(ballot.decided([0, 1], 1000 + ballotRules.publicMs - 1)).toBeUndefined();
    expect(ballot.decided([0, 1], 1000 + ballotRules.publicMs)).toBe(choices[0]);
  });
  it("closes early once everyone here has voted, but leaves time to read the scores", () => {
    const ballot = new Ballot(choices, 0, true);
    ballot.cast(0, 2);
    ballot.cast(1, 2);
    ballot.cast(5, 1);
    expect(ballot.decided([0, 1, 5, 6], ballotRules.leastMs)).toBeUndefined();
    expect(ballot.decided([0, 1, 5], ballotRules.leastMs - 1)).toBeUndefined();
    expect(ballot.decided([0, 1, 5], ballotRules.leastMs)).toBe(choices[2]);
  });
  it("counts only the players still here", () => {
    const ballot = new Ballot(choices, 0, true);
    ballot.cast(0, 1);
    ballot.cast(3, 2);
    ballot.cast(4, 2);
    expect(ballot.view(0, [0], 5000)).toEqual({
      choices: choices.map(({ map, mode }) => ({ map, mode })),
      votes: [0, 1, 0],
      mine: 1,
      left: ballotRules.leastMs - 5000,
    });
    ballot.forget(0);
    expect(ballot.view(0, [0], 0).mine).toBeNull();
  });
});

describe("a squad's vote", () => {
  const last = coopSetup("trenches", true, false, "red", "veteran");
  it("offers another round here first, then other battlefields, set as it plays now", () => {
    const choices = squadChoices(last);
    expect(choices).toHaveLength(1 + ballotRules.choices);
    expect(choices[0]).toBe(last);
    expect(new Set(choices.map((c) => c.map)).size).toBe(choices.length);
    for (const c of choices) expect(c).toMatchObject({ side: "red", difficulty: "veteran" });
  });
  it("offers other missions after a mission", () => {
    const four = squadChoices(coopSetup("zeppelin", false, false, "blue", "regular", "mission")).slice(1);
    expect(four.length).toBeGreaterThan(0);
    for (const c of four) {
      expect(c.mode).toBe("mission");
      expect(mapTraits({ id: c.map }).mission).toBeTruthy();
    }
  });
  it("waits for everyone, gives a tie to the leader, and never opens for one alone", () => {
    const choices = squadChoices(last),
      ballot = new Ballot(choices, 0, false);
    ballot.cast(0, 2);
    expect(ballot.decided([0], 1e9)).toBeUndefined();
    expect(ballot.decided([0, 1], 1e9)).toBeUndefined();
    ballot.cast(1, 1);
    expect(ballot.decided([0, 1], 0)).toBe(choices[2]);
    // The leader has dropped out: the next seat leads.
    expect(ballot.decided([1, 2], 0)).toBeUndefined();
    ballot.cast(2, 3);
    expect(ballot.decided([1, 2], 0)).toBe(choices[1]);
    expect(ballot.cast(1, 9)).toBe(false);
  });
});

it("reads a vote off the wire and shows it", () => {
  expect(readClientMessage(JSON.stringify({ type: "ballot", round: 2, choice: 1 }))).toEqual({ type: "ballot", round: 2, choice: 1 });
  for (const choice of [-1, 0.5, "1", null])
    expect(readClientMessage(JSON.stringify({ type: "ballot", round: 2, choice }))).toBeUndefined();
  const maps = [
    {
      id: "trenches",
      name: "Ypres",
      sides: { blue: "a", red: "b" },
      preview: "p.jpg",
      modes: [{ id: "map", label: "Attack and defend" }],
      size: 8,
      tanks: true,
      rain: true,
    },
  ];
  const view = { choices: [{ map: "trenches" as const, mode: "map" as const }], votes: [1], mine: 0 };
  expect(ballotHTML(view, maps, "trenches")).toMatch(/aria-pressed="true".*Ypres.*Play here again.*1 vote</s);
  expect(ballotHTML({ ...view, left: 3200, mine: null }, maps, "x")).toMatch(/Attack and defend.*Pick one · 4 s left/s);
  expect(ballotStatus({ ...view, left: 900 })).toBe("Your vote is in · 1 s left");
});
