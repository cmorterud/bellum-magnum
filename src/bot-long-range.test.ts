import { expect, it } from "vitest";
import { botSettingsFor, botLongAim, botLongRange, botReach } from "./bot-settings";
import { trenchMap } from "./trench-map";
import { verdunMap } from "./verdun-map";

it("lets Ypres's bots engage across its 90 m of no man's land, other maps keep theirs", () => {
  expect(botSettingsFor(trenchMap).engagementRange).toBe(botLongRange.reach);
  expect(botSettingsFor({ ...trenchMap, id: "night-raid" }).engagementRange).toBe(botLongRange.reach);
  expect(botSettingsFor(verdunMap).engagementRange).toBeLessThan(60);
});

it("loosens bot aim only past 60 m: double the error at 110 m", () => {
  expect(botLongAim(10)).toBe(1);
  expect(botLongAim(60)).toBe(1);
  expect(botLongAim(85)).toBeCloseTo(1.5);
  expect(botLongAim(110)).toBeCloseTo(2);
});
it("reaches 110 m only on Ypres", () => {
  expect(botReach(trenchMap, botSettingsFor(trenchMap))).toBe(110);
  expect(botReach(verdunMap, botSettingsFor(verdunMap))).toBeLessThan(60);
});
