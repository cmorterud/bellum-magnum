import { describe, expect, it } from "vitest";
import { nextBattle } from "./next-battle";
import { fieldById, fields } from "./site/catalogue";

const spring = fieldById("spring-offensive")!;
const after = (won: boolean, log: string[] = [spring.id], difficulty: "recruit" | "regular" | "veteran" = "recruit") =>
  nextBattle({ fields, field: spring, won, difficulty, log: log.map((map) => ({ map })) });

describe("the battle offered after a battle", () => {
  it("is the same again after a defeat, no harder", () => {
    expect(after(false)).toEqual({ field: spring, again: true, difficulty: "recruit" });
  });

  it("is an attack not fought yet after a win, on Normal once Easy is beaten", () => {
    const next = after(true);
    expect(next.field).toBe(fields.find((f) => f.attacker && f !== spring));
    expect(next).toMatchObject({ again: false, difficulty: "regular" });
    expect(after(true, [], "veteran").difficulty).toBe("veteran");
    expect(after(true, [spring.id, next.field.id]).field).not.toBe(next.field);
  });

  it("goes back to the one fought longest ago when he has seen them all", () => {
    const attacks = fields.filter((f) => f.attacker && f !== spring).map((f) => f.id);
    expect(after(true, [spring.id, ...attacks]).field.id).toBe(attacks.at(-1));
  });
});
