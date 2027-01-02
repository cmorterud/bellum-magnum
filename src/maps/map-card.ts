// What a battlefield says about itself before it is laid out: its card on the
// briefing and the website, its place on the map of the fronts, how many fight
// there and what it turns on. Plain facts, so any page or the server can read
// them without the megabytes of terrain code behind a battlefield.
import type { MapTraits } from "../map-traits";
import type { FrontPart } from "../shared-front";

/** A battlefield's pin on the map of the fronts (src/fronts-map.ts). */
export interface FrontPin {
  sheet: "west" | "east";
  lon: number;
  lat: number;
  // Where the medallion sits, from the place itself, in map units: close
  // battlefields (Ypres, Verdun) fan out on leader lines.
  dx: number;
  dy: number;
  label: "above" | "below" | "left" | "right";
  // The real place, said in the dossier. Fictional battlefields say where
  // they are pinned, not a claim about the place.
  place: string;
}

/** The modes a battlefield can offer, as src/site/catalogue.ts words them. */
export type CardMode = "attack" | "hold" | "domination" | "orders" | "ctf" | "mission" | "horde";

export interface MapCard {
  id: string;
  name: string;
  setting: string;
  factions: string;
  description: string;
  /** Said before "6v6" on the card of a small battlefield. */
  roster?: string;
  /** Soldiers a side: the battlefield's own size, and the sizes offered. */
  size: number;
  /** Soldiers a side in the modes after its own, where they differ. */
  otherSize?: number;
  /** Soldiers a side in Changing Orders, where it is laid out. */
  ordersSize?: number;
  sizes?: readonly number[];
  /** Its own mode first, then the others it is laid out for. */
  modes: readonly CardMode[];
  /** What the map of the fronts lists instead of modes (the training camp). */
  drills?: readonly string[];
  /** The side that attacks in "attack"; the other one holds in "hold". */
  attacker?: "blue" | "red";
  /**
   * How it runs on a weak computer (src/basic-computer.ts), at the smallest size
   * offered and Low graphics. Memory of the page and the graphics card, measured
   * 2026-12-30: "light" ones hold 420 to 570 MB, "heavy" ones 1,170 to 1,360, and
   * those in between (770 to 870) say nothing. A Chromebook with Intel UHD 600
   * ran the Zeppelin at 18 to 30 frames a second and Spring Offensive at 8 to 15.
   */
  weight?: "light" | "heavy";
  /** What the kit screen asks of a map (src/loadout-picker.ts). */
  artillery?: false;
  gas?: false;
  era?: 1914;
  fort?: true;
  sky?: true;
  /** Offered on phones alone (src/phone-visit.ts): no page for computers lists it, and no co-op or public battle is fought there. */
  phone?: true;
  /** Where it stands among the website's battlefields and on the map of the fronts, from 1. */
  place?: number;
  /** Where public battles reach it in their round of the fronts, from 1; left out, they never do. */
  publicTurn?: number;
  pin: FrontPin;
  /** The part of the shared front its wins move (src/shared-front.ts); left out, they move nothing. */
  front?: FrontPart;
  /** The service record's ribbon for a battle fought here. */
  ribbon?: { name: string; stripes: readonly string[] };
  traits: MapTraits;
}
