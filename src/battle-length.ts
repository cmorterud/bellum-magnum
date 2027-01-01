import type { MapDefinition } from "./map";

// How long a battle lasts at most, before anything that adds to it. Every mode
// on every map is meant to take 8 to 10 minutes (Cody, 2027-01-01); they took
// from 4 to 21. An attack keeps its own clock (OffensivePlan.clock), Changing
// Orders its own times (ordersRules) and a mission its own.
export const battleLength = {
  // Domination has no overtime. The score limits (dominationRules) end only a
  // one-sided battle sooner.
  domination: 540,
  // Level at the end, capture the flag goes on for up to two minutes more.
  ctf: 480,
};

export const battleSeconds = (map: Pick<MapDefinition, "scoring">) => (map.scoring === "ctf" ? battleLength.ctf : battleLength.domination);
