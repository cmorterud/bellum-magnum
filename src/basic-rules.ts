// Who is who in Basic training, its acts, its patience and its grades.
/** The most recruits who train together. Each is the soldier of his seat in the room (src/coop/protocol.ts coopSquadSeats). */
export const basicRecruits = 4;
export const sergeantId = 4;
export const sectionIds = [5, 6, 7, 8, 9] as const;
export const casualtyId = 10;
/** Soldiers a side: up to four recruits, the sergeant, his section and a casualty against eight figures or live enemies. */
export const basicTeamSize = 11;
export const sergeantName = "Sgt. Hobbs";
export const basicActs = [
  "Obstacle course",
  "Rifle range",
  "Grenade bay",
  "Bayonet lane",
  "The guns",
  "Man down",
  "The tank",
  "Over the top",
] as const;

/** Noises the course asks a page for. */
export type BasicSound = "step" | "act" | "raise" | "fell" | "whistle" | "alarm" | "call" | "tock";
/** From a room to its recruits' pages: a noise, or that one of them was stood somewhere else. to: for him alone. */
export type DrillEvent = { type: "drill"; to?: number } & ({ cue: BasicSound } | { cue: "placed"; yaw: number });

export const basicRules = {
  // Ticks on one step before the plainer hint, and before Enter moves on.
  hintAfter: 10 * 30,
  skipAfter: 25 * 30,
  // A figure turns up or drops in this long.
  figureTicks: 7,
  coachTicks: 3.2 * 30,
  // The mad minute, cut to half: long enough to work the bolt and reload once.
  madMinuteTicks: 30 * 30,
  beckonEvery: 2.6 * 30,
  // How long each step's tick mark stands before the next line.
  passTicks: 20,
};
export const shootingGrades = [
  { id: "marksman", name: "Marksman", hits: 12 },
  { id: "first", name: "First class shot", hits: 8 },
  { id: "second", name: "Second class shot", hits: 4 },
  { id: "third", name: "Third class shot", hits: 0 },
] as const;
export const shootingGrade = (hits: number) => shootingGrades.find((g) => hits >= g.hits)!;
