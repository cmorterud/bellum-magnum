// What time of year the game keeps. For a few weeks a battlefield can wear the
// season (src/maps/sawmill/christmas.ts): a look and nothing else, so that
// every page and server still agrees about the battle. It ends by itself.
export type Season = "christmas";

/** The snow stays until the end of January 2027, midnight in Detroit (Cody, 2026-12-31). */
export const christmasEnds = Date.UTC(2027, 1, 1, 5);

/**
 * `?season=christmas` shows it on any day, and `?season=0` never. The pages our
 * own checks and cameras open keep the ordinary year unless they ask, so they
 * give the same answer whatever the date.
 */
export function seasonAt(now: number, address: string | undefined): Season | undefined {
  // Not on a page: the server, the tests and the workers.
  if (address === undefined) return undefined;
  const params = new URLSearchParams(address),
    asked = params.get("season");
  if (asked !== null) return asked === "christmas" ? "christmas" : undefined;
  if (params.has("renderReview") || params.has("playtest")) return undefined;
  return now < christmasEnds ? "christmas" : undefined;
}

/** Settled as the page opens: a battle never changes its weather half way. */
export const season = seasonAt(Date.now(), typeof document === "undefined" ? undefined : document.location?.search);
