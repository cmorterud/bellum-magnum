import type { MapDefinition } from "./map";
import { type BotSettings, type Difficulty, difficultyProfiles } from "./sim-types";

// How far bots pick and fire at a target, whatever the round could reach:
// they stay intelligent but not deadly at range (each map's engagementRange
// is at most this).
export const botEngagementCap = 59;
// Ypres's lines stand ~95 m apart: there (Cody, 2026-12-07) bots open fire
// out to botLongRange.reach, their long shots loosened by botLongAim.
export const botReach = (map: Pick<MapDefinition, "layoutWiden">, settings: Pick<BotSettings, "engagementRange">) =>
  Math.min(map.layoutWiden ? botLongRange.reach : botEngagementCap, settings.engagementRange);
// Where a bot's sights converge with its barrel when nothing nearer is under
// them: the old 60 m reach, which its aim was tuned against.
export const botSightReach = 60;
// Near misses suppress only over a round's first stretch, the old reach the
// bots' nerve was tuned for: a spent round cracking over a far trench would
// pin men who are not in the fight and stall every battle.
export const suppressionReach = 60;
// Past `from` metres a bot's aim error grows by `per` of itself for every
// further `step` metres, on top of the angle already widening the miss.
export const botLongRange = { reach: 110, from: 60, step: 50, per: 1 };
export const botLongAim = (d: number) => (d > botLongRange.from ? 1 + (botLongRange.per * (d - botLongRange.from)) / botLongRange.step : 1);
export function botSettingsFor(map: MapDefinition, difficulty: Difficulty = "regular"): BotSettings {
  const base = {
    ...defaultBotSettings,
    ...(map.terrain?.firingPositions ? { engagementRange: 59, aimError: 0.04 } : {}),
    // Ypres's lines stand ~95 m apart: they trade fire across no man's land,
    // with the long shots loosened (botLongAim) so the crossing stays survivable.
    ...(map.layoutWiden ? { engagementRange: botLongRange.reach } : {}),
  };
  const profile = difficultyProfiles[difficulty] ?? difficultyProfiles.regular;
  return {
    ...base,
    difficulty,
    reactionTicks: Math.round(base.reactionTicks * profile.reaction),
    reactionJitterTicks: Math.round(base.reactionJitterTicks * profile.reaction),
    aimError: base.aimError * profile.aim,
    grenadeGapTicks: profile.grenadeGapTicks,
    squadMemoryTicks: profile.squadMemoryTicks,
    overwatch: profile.overwatch,
    hearingRange: profile.hearingRange,
    linkDelayTicks: profile.linkDelayTicks,
    pictureMemoryTicks: profile.pictureMemoryTicks,
    nerve: profile.nerve,
    sight: profile.sight,
    view: profile.view,
    shotNotice: profile.shotNotice,
    coverSense: profile.coverSense,
  };
}
export const defaultBotSettings: BotSettings = {
  awareness: true,
  reactionTicks: 27,
  reactionJitterTicks: 18,
  aimError: 0.05,
  engagementRange: 40,
  burstPeriodTicks: 24,
  burstFireTicks: 15,
  focusMinTicks: 60,
  focusMaxTicks: 120,
  distractionMinTicks: 24,
  distractionMaxTicks: 54,
  difficulty: "regular",
  squads: true,
  grenadeGapTicks: 240,
  squadMemoryTicks: 150,
  overwatch: true,
  hearingRange: 15,
  linkDelayTicks: 15,
  pictureMemoryTicks: 600,
  nerve: 1,
  sight: 1,
  view: 1.1,
  shotNotice: 40,
  coverSense: 1,
};
