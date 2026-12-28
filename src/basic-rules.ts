// Who is who in Basic training, its acts, its patience and its grades.
/** Soldiers a side: the recruit, the sergeant, his section and a casualty against eight figures or live enemies. */
export const basicTeamSize = 8;
export const sergeantId = 1;
export const sectionIds = [2, 3, 4, 5, 6] as const;
export const casualtyId = 7;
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
