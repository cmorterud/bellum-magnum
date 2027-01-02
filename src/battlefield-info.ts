import type { MapDefinition } from "./map";
import { publicAsset } from "./public-assets";
import { mapTraits } from "./map-traits";
import { mapCard, mapCards } from "./maps/cards";
import type { MapCard } from "./maps/map-card";

/** A battlefield's card, by id (src/maps/<id>/card.ts). */
export const battlefieldInfo: Record<string, MapCard> = Object.fromEntries(mapCards.map((card) => [card.id, card]));
// Soldiers a side each battlefield starts with: resolveTeamSize(map) written
// out. Reading map.defaultTeamSize lays an unbuilt battlefield out
// (src/lazy-map.ts), which froze the landing while a card or pin only showed.
// battlefield-info.test.ts keeps this in step.
export const battlefieldTeamSize: Record<string, number> = Object.fromEntries(mapCards.map((card) => [card.id, card.size]));
/** "50 a side. " for a battlefield's card, or nothing where a count means nothing. */
export function teamSizeLine(map: Pick<MapDefinition, "id">) {
  const card = mapCard(map.id),
    size = card?.size;
  if (mapTraits(map).practice || mapTraits(map).missionOnly || !card || !size) return "";
  if (mapTraits(map).horde) return "You and 20 more. ";
  return card.roster ? `${card.roster} ${size}v${size}. ` : `${size} a side. `;
}
export function battlefieldCard(map: Pick<MapDefinition, "id" | "name">, href?: string, slow = false) {
  const info = battlefieldInfo[map.id];
  const roster = info.roster ? teamSizeLine(map) : "";
  // Maps that field tanks say so on their card, over the preview image.
  const tanks = mapTraits(map).tanks ? `<em class="tank-badge">TANKS</em>` : "";
  const content = `${tanks}<img src="${publicAsset(`previews/${map.id}.jpg`)}" alt="${map.name} battlefield" width="320" height="180" loading="lazy"><strong>${map.name}</strong><small>${info.setting} · ${info.factions}</small><p>${slow ? "<b>May run slowly on this computer.</b> " : ""}${roster}${info.description}</p>`;
  return href
    ? `<a data-battlefield="${map.id}" href="${href}">${content}</a>`
    : `<span data-battlefield="${map.id}" aria-current="page">${content}</span>`;
}
