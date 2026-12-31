import type { MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { openness } from "./open-ground";
import { type BotSettings, type Difficulty, type Team, difficultyProfiles } from "./sim-types";

// How far bots pick and fire at a target, whatever the round could reach:
// they stay intelligent but not deadly at range. Through woods, streets and
// clutter they engage out to botEngagementCap; across open ground (a field,
// no man's land) out to botLongRange.reach, their long shots loosened by
// botLongAim. The same rule on every map (Cody, 2026-12-19), read from the
// ground between the two men (src/open-ground.ts), never from a map's name.
export const botEngagementCap = 59;
// Openness (0-1) at or below `closed` keeps the close reach; at or above
// `open` gives the full long reach; linear between.
export const openGroundReach = { closed: 0.25, open: 0.75 };
/** The farthest a bot ever engages under these settings. */
export const botReach = (settings: Pick<BotSettings, "engagementRange">) => Math.min(botLongRange.reach, settings.engagementRange);
/** How far a bot at `from` engages a man at `to`, by how open the ground between them is. */
export function lineReach(map: MapDefinition, from: Vec, to: Vec, cap: number): number {
  const d = Math.hypot(to.x - from.x, to.z - from.z);
  if (d < botEngagementCap || cap <= botEngagementCap) return Math.min(cap, botEngagementCap);
  const t = Math.max(0, Math.min(1, (openness(map, from, to) - openGroundReach.closed) / (openGroundReach.open - openGroundReach.closed)));
  return Math.min(cap, botEngagementCap + (botLongRange.reach - botEngagementCap) * t);
}
// Where a bot's sights converge with its barrel when nothing nearer is under
// them: the old 60 m reach, which its aim was tuned against.
export const botSightReach = 60;
// Near misses suppress only over a round's first stretch, the old reach the
// bots' nerve was tuned for: a spent round cracking over a far trench would
// pin men who are not in the fight and stall every battle.
export const suppressionReach = 60;
// Past `from` metres a bot's aim error grows by `per` of itself for every
// further `step` metres, on top of the angle already widening the miss.
export const botLongRange = { reach: 100, from: 60, step: 50, per: 1 };
export const botLongAim = (d: number) => (d > botLongRange.from ? 1 + (botLongRange.per * (d - botLongRange.from)) / botLongRange.step : 1);
export function botSettingsFor(map: MapDefinition, difficulty: Difficulty = "regular"): BotSettings {
  const base = {
    ...defaultBotSettings,
    // The cap; each line's own reach comes from the ground (lineReach).
    engagementRange: botLongRange.reach,
    ...(map.terrain?.firingPositions ? { aimError: 0.04 } : {}),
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
/** What the bots of one battle do otherwise than its difficulty says. */
export interface BotSkillOptions {
  // A difficulty for one side or both, over the shared one: the ladder
  // matches of tools/difficulty-ladder.ts. Reaction, aim, grenades, squad
  // memory, overwatch and hearing follow the side; the rest stay shared.
  sideDifficulty?: Partial<Record<Team, Difficulty>>;
  // A side slower and wilder than its difficulty: the enemy in a newcomer's first battles (src/green-enemy.ts).
  greenSide?: Team;
  // Bots of both sides call no gas for so long after the battle starts (src/green-enemy.ts).
  noBotGasTicks?: number;
}
/** The enemy in a newcomer's first battles on some maps (src/green-enemy.ts): slower to fire and wider of the mark than Easy. */
export const greenRules = { reaction: 1.5, aim: 1.63 };
export const greener = (s: BotSettings): BotSettings => ({
  ...s,
  reactionTicks: Math.round(s.reactionTicks * greenRules.reaction),
  reactionJitterTicks: Math.round(s.reactionJitterTicks * greenRules.reaction),
  aimError: s.aimError * greenRules.aim,
});
/** Each side's own skill, where it has one: a difficulty of its own, a greener enemy, or neither (undefined: both share `shared`). */
export function sideSettingsFor(
  map: MapDefinition,
  shared: BotSettings,
  asked: Partial<BotSettings> | undefined,
  options: BotSkillOptions,
): Partial<Record<Team, BotSettings>> | undefined {
  const { sideDifficulty, greenSide } = options;
  if (!sideDifficulty && !greenSide) return undefined;
  const sides: Partial<Record<Team, BotSettings>> = {};
  for (const team of ["blue", "red"] as const) {
    const difficulty = sideDifficulty?.[team];
    if (difficulty) sides[team] = { ...botSettingsFor(map, difficulty), ...asked, difficulty };
    if (team === greenSide) sides[team] = greener(sides[team] ?? shared);
  }
  return sides;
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
