// Where a co-op squad may be sent for an enemy officer or a patrol of its own
// that is cut off (src/job-men.ts), on a big battlefield: sheltered places a
// man can walk to from every flag, all over the field, since either side may have
// any of it. Which of them lie behind the enemy's line at the time, the job works
// out itself. src/job-places.test.ts checks them.
import type { Vec } from "./engine/vec";

/** x and z by turns, in metres. */
const at = (...xz: number[]): Vec[] => Array.from({ length: xz.length / 2 }, (_, i) => ({ x: xz[2 * i], z: xz[2 * i + 1] }));

export const ypresPlaces = at(
  ...[36, -16, 42, 2, 46, -56, 48, -72, 50, 18, 50, 66, 62, -40, 82, -25, 88, -58],
  ...[88, 22, 88, 60, 108, -26, 112, 24],
);
// Its farms and village further back (src/ypres-map.ts longYpresMap).
export const longYpresPlaces = at(
  ...[36, -16, 42, 2, 46, -56, 48, -72, 50, 18, 50, 66, 62, -40, 82, -25, 90, -58],
  ...[96, 22, 90, 62, 112, -58, 118, 20, 128, 60, 148, -26, 152, 24],
);
export const verdunPlaces = at(
  ...[-144, 28, -142, -49, -120, 48, -114, 0, -108, -56, -96, 6, -74, 46],
  ...[-58, 48, -28, -50, -26, -25, -26, 52, 0, -27, 0, 44, 24, -56, 36, 42],
  ...[46, -30, 62, 4, 70, 34, 78, 50],
);
export const gallipoliPlaces = at(
  ...[-76, -26, -68, 44, -28, 62, -24, -16, -20, 24, -18, -64, -8, 60, 0, 30],
  ...[12, -62, 12, 58, 20, -20, 26, 50, 34, -28, 56, 22, 58, -22, 58, 58],
  ...[60, -64, 84, -50, 84, 50, 88, 22],
);
export const monsPlaces = at(
  ...[-106, -60, -98, 30, -86, 52, -78, 14, -70, -26, -42, 14, -42, 30],
  ...[-26, -44, -24, 66, -18, 0, -16, 24, 2, -44, 10, 58, 24, -48, 26, -24],
  ...[42, 42, 50, -48, 56, -72, 60, -24, 60, 58, 88, 32, 90, -42, 110, -64, 112, 58],
);
export const springPlaces = at(
  ...[-122, -70, -122, 10, -118, 54, -98, 14, -74, 26, -72, 78, -70, -46],
  ...[-42, -70, -40, -18, -38, 12, -24, 78, -20, 6, -6, -26, 4, -74, 8, 22],
  ...[18, 34, 30, 78, 36, 70, 38, -24, 40, 18, 48, 30, 64, -76, 78, -20],
  ...[98, -40, 100, 44],
);
// Its flags farther apart (src/wide-flags.ts).
export const wideSpringPlaces = at(
  ...[-146, -70, -146, 10, -142, 72, -122, 14, -98, 26, -96, 81, -94, -58, -66, -50],
  ...[-52, -18, -50, 12, -24, 81, -20, 6, -6, -26, 4, -40, 8, 22, 18, 34],
  ...[36, 81, 36, 0, 40, -60, 40, 58, 66, 58, 60, -50, 70, 18, 78, 30, 94, -39, 110, -60],
  ...[130, -60, 132, 60, -36, 60, -34, -72],
);
