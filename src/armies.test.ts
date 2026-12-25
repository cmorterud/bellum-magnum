import { expect, it } from "vitest";
import { statSync } from "node:fs";
import { readFileSync } from "node:fs";
import { armiesHTML, armyFields, armyFor, armyIds, armyKit } from "./armies";
import { battlefields } from "./battlefields";

const file = (path: string) => new URL(`../${path}`, import.meta.url);

it("films every army and says where it fights and what it carries", () => {
  const pieces = readFileSync(file("tools/readme-set-pieces.mjs"), "utf8");
  expect(pieces).toMatch(/name:\s*`army-\$\{army\}`/);
  for (const army of armyIds) {
    expect(statSync(file(`public/clips/army-${army}.mp4`)).size, army).toBeLessThan(900_000);
    expect(statSync(file(`public/clips/army-${army}.jpg`)).size, army).toBeLessThan(120_000);
    expect(armyFields(army).length, army).toBeGreaterThan(0);
    expect(
      armyKit(army).map(([k]) => k),
      army,
    ).toEqual(expect.arrayContaining(["Service rifle", "Sidearm"]));
  }
  expect(armyFields("anzac").map((m) => m.id)).toEqual(["gallipoli", "beersheba"]);
  expect(armyKit("anzac").map(([k]) => k)).toContain("Periscope rifle");
});

it("opens on the army you would fight as, with one tab and one file per army", () => {
  const verdun = battlefields.find((m) => m.id === "verdun")!;
  expect(armyFor(verdun, "blue")).toBe("french");
  expect(armyFor(verdun, "red")).toBe("german");
  const html = armiesHTML("french");
  expect(html.match(/role="tab"/g)).toHaveLength(armyIds.length);
  expect(html).toContain('data-army="french" aria-selected="true"');
  expect(html).toMatch(/<video muted playsinline loop preload="none"/);
  expect(html).not.toMatch(/<video[^>]* src=/);
});
