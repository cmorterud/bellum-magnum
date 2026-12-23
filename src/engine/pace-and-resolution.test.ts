import { describe, expect, it } from "vitest";
import { FramePacer } from "./frame-pacing";
import { DynamicResolution } from "./render/dynamic-resolution";

// A laptop without a fan on a 144 Hz screen, as in the profile of 2026-12-23:
// drawing costs a fixed part and a part per pixel, both dearer the hotter it
// is, and heat follows how busy it has been. A rough spell comes at 24 s.
function battle(seconds: number, tell: boolean) {
  const refresh = 1000 / 144,
    pacer = new FramePacer(),
    resolution = new DynamicResolution(2);
  let n = 0,
    drawn = 0,
    heat = 0.8,
    most = 1;
  const frames: { at: number; every: number; ratio: number }[] = [];
  while (n * refresh < seconds * 1000) {
    const now = n * refresh;
    if (!pacer.due(now)) {
      n++;
      continue;
    }
    const gap = now - drawn;
    drawn = now;
    resolution.frame(gap, true, pacer.intervalMs, tell && pacer.slowed);
    const rough = now > 24000 && now < 27000 ? 1.8 : 1,
      gpu = (8.5 + 4 * resolution.pixelRatio ** 2) * (0.8 + 0.25 * heat) * rough;
    heat += ((gpu / Math.max(gap, gpu) - heat) * gap) / 12000;
    pacer.ran(now, 8 * rough, true, resolution.room);
    if (now > 24000) most = Math.max(most, resolution.pixelRatio);
    frames.push({ at: now / 1000, every: pacer.every, ratio: resolution.pixelRatio });
    n += Math.max(1, Math.ceil(gpu / refresh));
  }
  const back = frames.find((f) => f.at > 28 && f.every === 2)?.at ?? Infinity;
  return { frames, most, back };
}

describe("the pace and the automatic resolution together", () => {
  it("wins the pace back before it sharpens the picture", () => {
    const { frames, back } = battle(60, true);
    const slowed = frames.filter((f) => f.every > 2);
    expect(slowed.length).toBeGreaterThan(0);
    for (const f of slowed) expect(f.ratio).toBe(1);
    expect(back).toBeLessThan(45);
  });

  it("spent the spare time on pixels when it was not told", () => {
    expect(battle(60, false).most).toBe(2);
    expect(battle(60, true).most).toBeLessThan(1.5);
  });
});
