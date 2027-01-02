// Where on the shared front (src/shared-front.ts) a battlefield lies, and which
// side of it an army is on.
import type { FactionId } from "./loadouts";
import type { Team } from "./sim-types";
import { mapCard } from "./maps/cards";
import type { FrontPart, FrontSide } from "./shared-front";

/** The part of the front a battlefield belongs to; the training camp and maps of one's own have none. */
export const partOf = (map: { id: string }): FrontPart | undefined => mapCard(map.id)?.front;
export const armySide = (army: FactionId): FrontSide => (army === "german" || army === "ottoman" ? "germany" : "allies");
/** The side of the front a team of this battlefield fights on. */
export const teamSide = (map: { id: string }, team: Team): FrontSide | undefined => {
  const card = mapCard(map.id);
  return card?.front && armySide(card.traits.armies[team]);
};
