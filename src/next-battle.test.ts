import { describe, expect, it } from "vitest";
import { alike, nextBattles, nextDifficulty } from "./next-battle";
import { fieldById, fields, modeOf } from "./site/catalogue";

const field = (id: string) => fieldById(id)!;
const after = (won: boolean, id = "spring-offensive", mode = "default", log = [id]) =>
  nextBattles({ fields, field: field(id), mode: modeOf(field(id), mode), won, log: log.map((map) => ({ map })) });
const names = (offers: ReturnType<typeof after>) => offers.map((o) => `${o.field.id}/${o.mode.id}`);

describe("the battles offered after a battle", () => {
  it("are the same again and three other battlefields, won or lost", () => {
    for (const f of fields)
      for (const mode of f.modes)
        for (const won of [true, false]) {
          const offers = after(won, f.id, mode.id);
          expect(new Set(offers.map((o) => o.field)).size).toBe(4);
          expect(offers[won ? 3 : 0]).toEqual({ field: f, mode });
          for (const o of offers) expect(o.field.modes).toContain(o.mode);
        }
  });

  it("keep the way of fighting on two of them, and change it on the third", () => {
    const attack = modeOf(field("verdun"), "default");
    const [first, second, third] = after(true);
    expect(names([first, second])).toEqual(["verdun/default", "trenches/default"]);
    expect(alike(third.field, attack)).toBeUndefined();
    // The same mode goes by another id where it is the battlefield's own.
    expect(names(after(true, "railhead", "default")).slice(0, 2)).toEqual(["spring-offensive/domination", "verdun/domination"]);
    for (const o of after(true, "zeppelin", "mission").slice(0, 2)) expect(o.mode.mission).toBeTruthy();
  });

  it("are the ones not fought yet, then those fought longest ago", () => {
    expect(after(true, "spring-offensive", "default", ["spring-offensive", "verdun"])[0].field.id).toBe("trenches");
    const all = ["spring-offensive", ...fields.map((f) => f.id).filter((id) => id !== "spring-offensive")];
    expect(after(true, "spring-offensive", "default", all)[0].field.id).toBe("fort-vaux");
  });

  it("are on Normal once Easy is beaten, except the same battlefield", () => {
    expect(nextDifficulty("recruit", true, false)).toBe("regular");
    expect(nextDifficulty("recruit", true, true)).toBe("recruit");
    expect(nextDifficulty("recruit", false, false)).toBe("recruit");
    expect(nextDifficulty("veteran", true, false)).toBe("veteran");
  });

  it("are light ones on a weak computer, and one of them first after a heavy one, won or lost", () => {
    for (const f of fields)
      for (const mode of f.modes)
        for (const won of [true, false]) {
          const offers = nextBattles({ fields, field: f, mode, won, log: [{ map: f.id }], basic: true });
          expect(new Set(offers.map((o) => o.field)).size).toBe(4);
          for (const o of offers) if (o.field !== f) expect(o.field.weight, o.field.id).toBe("light");
          expect(offers[0].field === f).toBe(!won && f.weight !== "heavy");
        }
  });
});
