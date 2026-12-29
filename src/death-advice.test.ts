import { expect, it } from "vitest";
import type { DamageKind } from "./combat-history";
import { deathAdvice } from "./death-advice";
import { wagonDeath } from "./rolling-stock";

const keys = { crouch: "C", prone: "X", mask: "M", melee: "V", smoke: "F" };
const kinds: DamageKind[] = ["bullet", "melee", "grenade", "artillery", "flame", "burn", "collapse", "fall", "gas"];

it("has one short line for every way to die", () => {
  for (const kind of kinds) {
    const line = deathAdvice({ kind, weapon: "Gewehr 98", distance: 30 }, keys);
    expect(line.length, kind).toBeGreaterThan(20);
    expect(line.split(" ").length, line).toBeLessThanOrEqual(16);
  }
  expect(deathAdvice({ kind: "redeploy", weapon: "Redeploy" }, keys)).toBe("");
});

it("tells a far shot, a near one and a machine gun apart", () => {
  const shot = (weapon: string, distance: number) => deathAdvice({ kind: "bullet", weapon, distance }, keys);
  expect(shot("Gewehr 98", 80)).toContain("crouch");
  expect(shot("Gewehr 98", 30)).toContain("cover to cover");
  expect(shot("Gewehr 98", 6)).toContain("close");
  expect(shot("Vickers", 80)).toContain("smoke");
});

it("blames the wagon, not a building, for a man run down", () => {
  expect(deathAdvice({ kind: "collapse", weapon: wagonDeath }, keys)).toContain("rails");
  expect(deathAdvice({ kind: "collapse", weapon: "Falling masonry" }, keys)).toContain("buildings");
});
