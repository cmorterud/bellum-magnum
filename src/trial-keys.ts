/**
 * What an address asks to try: things players do not have yet, for a solo battle.
 * Every link from the website into a battle, and from one battle to the next, carries these on: a trial that Play drops is never seen.
 */
export const trialKeys: readonly string[] = [
  // A job for every flag of Spring Offensive, not the south lane's alone (src/maps/spring-offensive/flag-jobs.ts).
  "alljobs",
  // The shared front on the website's map and after a battle (src/shared-front.ts).
  "front",
  // Last Trench among the battlefields (src/horde/offered.ts).
  "horde",
];
