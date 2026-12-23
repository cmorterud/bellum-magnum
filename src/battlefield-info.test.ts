import { describe, expect, it } from "vitest";
import { battlefieldCard, battlefieldInfo, battlefieldTeamSize, teamSizeLine } from "./battlefield-info";
import { battlefields } from "./battlefields";
import { resolveTeamSize } from "./combat-rules";

describe("battlefield cards", () => {
  it("writes every battlefield's soldiers a side as the simulation starts it", () => {
    for (const map of battlefields) expect(battlefieldTeamSize[map.id], map.id).toBe(resolveTeamSize(map));
  });

  it("never writes undefined, NaN or null on a card or the map of the fronts", () => {
    for (const map of battlefields) {
      const card = battlefieldCard(map, `?map=${map.id}`);
      const dossier = `${teamSizeLine(map)}${battlefieldInfo[map.id].description}`;
      for (const text of [card, dossier]) expect(text, map.id).not.toMatch(/undefined|NaN|null/);
    }
  });

  it("gives each open battlefield a soldiers-a-side count", () => {
    expect(teamSizeLine({ id: "night-raid" })).toBe("50 a side. ");
    expect(teamSizeLine({ id: "spring-offensive" })).toBe("40 a side. ");
    expect(teamSizeLine({ id: "fort-vaux" })).toBe("Indoor 6v6. ");
    expect(teamSizeLine({ id: "training" })).toBe("");
  });
});
