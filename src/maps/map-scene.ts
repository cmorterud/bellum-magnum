// How a battlefield looks and what its briefing says: read once the game has
// loaded, never by the website or the server.
import type { MapLook } from "../map-look";
import type { ScatterKind } from "../scatter-kinds";

export interface MapScene {
  look: MapLook;
  /** The same ground under rain (src/weather.ts), on battlefields where it can fall. */
  rainLook?: MapLook;
  /** Strength, gust, and the compass bearing the wind blows toward in degrees (0 = +z, 90 = +x). */
  wind: { strength: number; gust: number; toward: number };
  /** Up to six kinds of small things lying about, following the map's date and place. */
  scatter?: ScatterKind[];
  /** The start card's text; `flags` is how many the map has, in words. */
  briefing?: (flags: string) => { story: string; attacker?: string; attack?: string; hold?: string };
}
