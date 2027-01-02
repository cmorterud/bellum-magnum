// Every battlefield's card, in the briefing's order. A new battlefield is a
// folder here (docs/ADDING_A_MAP.md); src/maps/maps.test.ts says what is missing.
import { beersheba } from "./beersheba/card";
import { flandersSky } from "./flanders-sky/card";
import { fortVaux } from "./fort-vaux/card";
import { gallipoli } from "./gallipoli/card";
import { lastTrench } from "./last-trench/card";
import { nightRaid } from "./night-raid/card";
import { railhead } from "./railhead/card";
import { sawmill } from "./sawmill/card";
import { stEloi } from "./st-eloi/card";
import { souville } from "./souville/card";
import { springOffensive } from "./spring-offensive/card";
import { training } from "./training/card";
import { trenches } from "./trenches/card";
import { verdun } from "./verdun/card";
import { village } from "./village/card";
import { zeppelin } from "./zeppelin/card";
import type { MapCard } from "./map-card";

const list = [
  fortVaux,
  zeppelin,
  training,
  trenches,
  stEloi,
  village,
  verdun,
  springOffensive,
  gallipoli,
  sawmill,
  railhead,
  flandersSky,
  beersheba,
  nightRaid,
  lastTrench,
  souville,
] as const;

/** A battlefield offered to players. */
export type OfferedMapId = (typeof list)[number]["id"];
export type MapId = OfferedMapId | "test-yard";
export type OfferedCard = MapCard & { id: OfferedMapId };
export const mapCards: readonly OfferedCard[] = list;
const byId = new Map<string, OfferedCard>(mapCards.map((card) => [card.id, card]));
export const mapCard = (id: string) => byId.get(id);
