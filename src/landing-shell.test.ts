import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { firstVisitMap, landingShellHTML, shellBattlefieldNames, shellMapId } from "./landing-shell";
import { mapPending } from "./lazy-map";
// This file checks what stays unbuilt (src/test-setup.ts).
(globalThis as { keepMapsLazy?: boolean }).keepMapsLazy = true;

describe("landing shell", () => {
  it("names every battlefield as the battlefields list does", () => {
    expect(shellBattlefieldNames).toEqual(Object.fromEntries(battlefields.map((map) => [map.id, map.name])));
    // Naming them read no more than each map's head.
    expect(battlefields.filter((map) => map.id !== "fort-vaux" && map.id !== "zeppelin" && map.id !== "training").every(mapPending)).toBe(
      true,
    );
  });
  it("opens the battlefield main.ts will", () => {
    const at = (query: string, last: string | null = null) => shellMapId(new URLSearchParams(query), last);
    expect(at("")).toBe(firstVisitMap);
    expect(at("", "verdun")).toBe("verdun");
    expect(at("?map=gallipoli", "verdun")).toBe("gallipoli");
    expect(at("?mode=ctf", "verdun")).toBe(firstVisitMap);
    expect(at("?map=nowhere")).toBe(firstVisitMap);
    expect(at("?map=test-yard")).toBe(firstVisitMap);
    // Screens that are not the landing page keep the loading card.
    expect(at("?map=training")).toBeUndefined();
    expect(at("?coop=abc")).toBeUndefined();
    expect(at("?autoplay&map=verdun")).toBeUndefined();
  });
  it("draws the hero main.ts replaces", () => {
    const html = landingShellHTML("verdun", false);
    expect(html).toContain('id="menu"');
    expect(html).toContain("landing-hero");
    expect(html).toContain("previews/verdun.jpg");
    expect(html).toContain("Verdun sector");
    expect(html).toContain("YOUR BATTLEFIELD");
  });
});
