import { readFileSync, statSync } from "node:fs";
import { expect, it } from "vitest";
import { featureRowsHTML, landingClips } from "./landing-clips";

const file = (path: string) => new URL(`../${path}`, import.meta.url);

// The clips are filmed by tools/readme-media.mjs from the README's set pieces.
it("has a filmed clip, a poster and a set piece for every feature row", () => {
  const pieces = readFileSync(file("tools/readme-set-pieces.mjs"), "utf8");
  for (const clip of landingClips) {
    expect(pieces, clip.name).toMatch(new RegExp(`name:\\s*["']${clip.name}["']`));
    // Small enough to start on a phone connection: well under a megabyte each.
    expect(statSync(file(`public/clips/${clip.name}.mp4`)).size, clip.name).toBeLessThan(900_000);
    expect(statSync(file(`public/clips/${clip.name}.jpg`)).size, clip.name).toBeLessThan(120_000);
  }
});

it("shows six rows of muted, inline clips that load only when needed", () => {
  const html = featureRowsHTML();
  expect(landingClips).toHaveLength(6);
  expect(html.match(/<video muted playsinline loop preload="none"/g)).toHaveLength(landingClips.length);
  expect(html).not.toMatch(/<video[^>]* src=/);
  expect(html).not.toMatch(/recorded in/i);
  expect(html).toContain('id="landing-briefing"');
});
