import { expect, it } from "vitest";
import { freshRecord, rankMerit } from "./career";
import { kitUnlocks } from "./kit-unlocks";
import { lookOf, rankedNames, readLook, ribbonsOf, shortRank, wornOf } from "./player-look";
import { factions, type FactionId } from "./loadouts";

const record = (rank: number) => ({
  ...freshRecord(),
  name: 1_234_567_890,
  merit: rankMerit[rank],
  ribbons: ["first-action", "old-sweat"],
});

it("says a player's rank, kit and ribbons in a few numbers, and nothing that marks him out elsewhere", () => {
  const look = lookOf({ ...record(9), stowed: ["map-case"] });
  expect(look.rank).toBe(9);
  expect(look.name).toBeLessThan(256);
  expect(wornOf(look)).toEqual(kitUnlocks.map((u) => u.id).filter((id) => id !== "map-case"));
  expect(ribbonsOf(look)).toHaveLength(2);
  expect(JSON.stringify(look).length).toBeLessThan(60);
  expect(readLook(JSON.parse(JSON.stringify(look)))).toEqual(look);
  // Ribbons go only where they show.
  expect(lookOf(record(3)).ribbons).toBe(0);
});

it("refuses what isn't a look, and kit above the rank", () => {
  const look = lookOf(record(2));
  for (const bad of [
    null,
    "look",
    {},
    { ...look, rank: 10 },
    { ...look, rank: 1.5 },
    { ...look, worn: -1 },
    { ...look, worn: 2 ** 40 },
    { ...look, name: "Sgt." },
  ])
    expect(readLook(bad)).toBeUndefined();
  expect(wornOf({ ...look, worn: 2 ** kitUnlocks.length - 1 })).toEqual(["unit-patch", "sandbag-cover"]);
});

it("names a lobby as each army writes it, and two of one name apart", () => {
  const look = lookOf(record(3));
  const names = rankedNames([look, null, look], (seat) => (seat === 0 ? "british" : "british"));
  expect(names[0]).toMatch(/^Sgt\. /);
  expect(names[1]).toBeUndefined();
  expect(names[2]).not.toBe(names[0]);
  for (const army of Object.keys(factions) as FactionId[]) expect(shortRank(9, army)).toBeTruthy();
});
