// Graphics quality: Low, Medium and High gate every costly rendering effect.
// "auto" starts at High and steps down while play stays slow, then remembers
// the level it settled on.
export type Quality = "low" | "medium" | "high";
import { saveKeys } from "./save-store";
export type QualityChoice = Quality | "auto";
export const qualities: Quality[] = ["low", "medium", "high"];
export const qualityChoices: QualityChoice[] = ["auto", ...qualities];

export interface QualityProfile {
  // Post-processing through PlayCanvas's CameraFrame: grading, vignette, AO.
  postProcessing: boolean;
  // Screen-space ambient occlusion and its resolution scale.
  ssao: false | { scale: number; samples: number };
  // Multisampling of the scene render target when post-processing is on.
  samples: number;
  cascades: number;
  shadowDistance: number;
  shadowResolution: number;
  // The canvas's own multisampling, where there is no post-processing (4 unless said).
  canvasSamples?: number;
  // The canvas may go down to this share of the page's pixels across while frames are late.
  leastPixels?: number;
  // And to this while it is under 20 frames a second even so, or while frames take longer than `crawlMs`.
  lastPixels?: number;
  crawlMs?: number;
  // The only cascade is drawn once in this many frames, sooner when the view leaves it.
  shadowEvery?: number;
}
export const qualityProfiles: Record<Quality, QualityProfile> = {
  low: { postProcessing: false, ssao: false, samples: 1, cascades: 1, shadowDistance: 55, shadowResolution: 1024 },
  medium: { postProcessing: true, ssao: { scale: 0.5, samples: 8 }, samples: 2, cascades: 2, shadowDistance: 90, shadowResolution: 2048 },
  // High was 4x multisampling and 12 occlusion samples until 2026-12-18. On
  // Cody's M3 (1600x813 at DPR 2, Spring Offensive) each cost about 6-7 ms of a
  // 20 ms GPU frame (`npm run profile -- --ab "msaa=1;ssao=0"`), and the
  // dynamic resolution sat pinned at its 50% floor. 2x and 8 samples hand
  // that time back to resolution, which shows more than the extra smoothing.
  high: { postProcessing: true, ssao: { scale: 0.5, samples: 8 }, samples: 2, cascades: 3, shadowDistance: 120, shadowResolution: 2048 },
};

// Low draws straight to the canvas, for which every shader of the scene is
// another one: switched to in a battle, sky, ground and men were gone for the
// seconds they took to compile (2026-12-25). So a battle under way that is too
// slow at Medium stays there with Low's shadow size and reach, coarser ambient
// occlusion and fewer pixels. None of these needs a new shader; one cascade
// instead of two, or no occlusion, would. The next page load starts at Low.
export interface EasedProfile extends QualityProfile {
  pixelRatio: number;
}
export const easedProfile: EasedProfile = {
  ...qualityProfiles.medium,
  ssao: { scale: 0.25, samples: 8 },
  shadowDistance: qualityProfiles.low.shadowDistance,
  shadowResolution: qualityProfiles.low.shadowResolution,
  pixelRatio: 0.75,
};
// Low on a basic computer (src/basic-computer.ts). Two of them ran Spring
// Offensive's smallest battle at 22 and 31 fps (2026-12-29). Low drew all its
// shadows again every frame, a third of all triangles, where High draws its far
// ones every other time; and four samples a pixel at the page's full size.
export const basicProfile: QualityProfile = {
  ...qualityProfiles.low,
  shadowDistance: 40,
  shadowEvery: 2,
  canvasSamples: 2,
  leastPixels: 0.7,
  lastPixels: 0.5,
};
// Low on a phone. Its graphics chip is the limit on the slow ones: the page's own
// work is a few milliseconds a frame, yet they stood at a fraction of 60 FPS with
// the picture already at its lowest step. A phone that stays slow goes below that
// step, though not as far as a laptop: its page is small, and a coarse picture is
// blown up further.
const onPhone = { shadowEvery: 2, leastPixels: 1, lastPixels: 0.7, crawlMs: 40 } satisfies Partial<QualityProfile>;
export const phoneProfile: QualityProfile = { ...qualityProfiles.low, ...onPhone };
export const basicPhoneProfile: QualityProfile = { ...basicProfile, ...onPhone };

/** What a level is drawn with; `eased` only counts at Medium, `basic` and `phone` at Low. */
export function profileOf(quality: Quality, eased = false, basic = false, phone = false): QualityProfile & { pixelRatio?: number } {
  if (eased && quality === "medium") return easedProfile;
  if (quality !== "low") return qualityProfiles[quality];
  if (phone) return basic ? basicPhoneProfile : phoneProfile;
  return basic ? basicProfile : qualityProfiles.low;
}

export const qualityStorageKey = saveKeys.quality;
export function parseQuality(value: string | null | undefined): QualityChoice | undefined {
  return (qualityChoices as string[]).includes(value ?? "") ? (value as QualityChoice) : undefined;
}

// Watches real frame times during play. After a settling period it checks a
// window of frames and steps down one level at a time while play is slow:
// the median frame misses the budget, or too many frames hitch.
export class AutoQuality {
  static readonly settleMs = 2500;
  static readonly windowMs = 4000;
  // Below 50 fps on the median frame is too slow to keep.
  static readonly budgetMs = 20;
  // At High, more than 8% of frames over 25 ms reads as stutter even when the
  // median frame is fine (a laptop GPU throttling under sustained load).
  // Below High the hitches are mostly the simulation's own, which no
  // graphics level removes, so only the median counts there.
  static readonly hitchMs = 25;
  static readonly hitchShare = 0.08;
  // Throttling builds up, so a level must pass this many windows in a row.
  static readonly passes = 6;
  // Still under about 36 fps at the lowest level: no graphics level helps, only
  // a smaller battle (src/basic-computer.ts). A screen at 60 Hz gives 33 ms
  // when it misses every other picture. Good laptops here settle at 22.
  static readonly tooSlowMs = 28;
  // One frame longer than this is a freeze, or the page put aside, and says nothing
  // of the level; from the third in a row it is how the machine draws.
  static readonly freezeMs = 250;
  static readonly asideMs = 1500;
  static readonly crawl = 3;
  private long = 0;
  tooSlow = false;
  quality: Quality = "high";
  done = false;
  private frames: number[] = [];
  private elapsed = 0;
  private passed = 0;
  // Returns the new quality when it changes; null otherwise.
  frame(ms: number): Quality | null {
    if (this.done || !(ms > 0) || ms > AutoQuality.asideMs) return null;
    this.long = ms > AutoQuality.freezeMs ? this.long + 1 : 0;
    if (this.long && this.long < AutoQuality.crawl) return null;
    this.elapsed += ms;
    if (this.elapsed < AutoQuality.settleMs) return null;
    this.frames.push(ms);
    if (this.elapsed < AutoQuality.settleMs + AutoQuality.windowMs) return null;
    const sorted = [...this.frames].sort((a, b) => a - b),
      median = sorted[Math.floor(sorted.length / 2)];
    const hitches = sorted.filter((f) => f > AutoQuality.hitchMs).length / sorted.length;
    this.frames = [];
    this.elapsed = 0;
    if (this.quality === "low") {
      this.tooSlow = median > AutoQuality.tooSlowMs;
      this.done = true;
      return null;
    }
    if (median <= AutoQuality.budgetMs && (this.quality !== "high" || hitches <= AutoQuality.hitchShare)) {
      this.done = ++this.passed >= AutoQuality.passes;
      return null;
    }
    this.passed = 0;
    this.quality = this.quality === "high" ? "medium" : "low";
    return this.quality;
  }
}
