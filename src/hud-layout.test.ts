import { readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { compactHud } from "./hud-layout";

it("goes compact on a short window or at a large text size", () => {
  expect(compactHud(1280, 720, 1)).toBe(false);
  expect(compactHud(1920, 1080, 1.5)).toBe(false);
  expect(compactHud(1280, 720, 1.25)).toBe(true);
  expect(compactHud(1000, 900, 1)).toBe(true);
});

it("keeps every passing message in a column, not at a place of its own on the screen", () => {
  const css = readFileSync(new URL("./style.css", import.meta.url), "utf8");
  for (const name of [
    "#capture",
    "#tank-hit",
    "#artillery-banner",
    "#artillery-status",
    ".kill-notice",
    ".boundary-warning",
    ".ctf-announcer",
    ".reinforcement-notice",
    ".job-notice",
    ".periscope-notice",
    ".identity-notice",
    ".valour-pop",
    ".gunner-clock",
    ".hold-build",
    ".spectate-label",
    ".coop-notice",
  ]) {
    const rule = css.split("\n").findIndex((l) => l.startsWith(`${name} {`));
    expect(rule, name).toBeGreaterThanOrEqual(0);
    expect(css.split("\n").slice(rule).join("\n").split("}")[0], name).not.toMatch(/position:\s*(absolute|fixed)/);
  }
});

it("puts the menu over every part of the HUD that has a place in the order", () => {
  const css = readFileSync(new URL("./style.css", import.meta.url), "utf8"),
    order = (selector: string) => Number(css.split(`\n${selector} {`)[1]?.match(/^[^}]*z-index:\s*(\d+)/)?.[1]);
  for (const part of ["#hud > header", ".battle-sidebar", ".hud-under"]) expect(order("#menu"), part).toBeGreaterThan(order(part));
});
