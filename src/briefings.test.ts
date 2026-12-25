import { expect, it } from "vitest";
import { mapBriefing } from "./briefings";
import { battlefieldInfo } from "./battlefield-info";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";

const words = ["one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];

it("says how many flags each battlefield has, as its own modes count them", () => {
  for (const field of battlefields) {
    const counts = battleModes(field).map((m) => m.map.sectors.length);
    const card = battlefieldInfo[field.id].description.toLowerCase();
    for (const [, said] of card.matchAll(/\b(one|two|three|four|five|six|seven|eight|nine|ten) flags\b/g))
      expect(counts, `${field.id}'s card says ${said} flags`).toContain(words.indexOf(said) + 1);
  }
});

it("briefs every battlefield with its own story and its own rules", () => {
  const stories = new Set<string>();
  for (const field of battlefields) {
    if (field.id === "training") continue;
    for (const { map } of battleModes(field)) {
      const text = mapBriefing(map, 6);
      expect(text, field.id).not.toMatch(/undefined|NaN|null/);
      if (map.hold) expect(text, field.id).toMatch(/lines against ten waves/);
      else if (map.offensive) expect(text, field.id).toMatch(/ attacks (in \w+ parts|down \w+ lanes)\./);
      else if (map.orders) expect(text, field.id).toMatch(/Five orders, one after another\. First to win three wins\./);
      else if (map.scoring !== "ctf") expect(text, field.id).toMatch(new RegExp(`${words[map.sectors.length - 1]} flags\\. First to`, "i"));
    }
    stories.add(mapBriefing(field, 6).split(".")[0]);
  }
  // Railhead's start card once told the player about Ypres.
  expect(stories.size).toBe(battlefields.filter((f) => f.id !== "training").length);
});

it("keeps every map's text short: a card in one or two lines, a briefing in a few short sentences", () => {
  for (const field of battlefields) {
    expect(battlefieldInfo[field.id].description.split(" ").length, `${field.id}'s card`).toBeLessThanOrEqual(20);
    for (const { map } of battleModes(field))
      expect(mapBriefing(map, 6).split(" ").length, `${field.id}'s briefing`).toBeLessThanOrEqual(45);
  }
});
