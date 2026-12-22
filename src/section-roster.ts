// Who is in whose section (src/section.ts), for the code that hands out other
// jobs to bots and has to leave a player's own men alone.
import type { V3 } from "./engine/vec";
import type { Game } from "./simulation";

export type SectionOrder =
  { kind: "form" } | { kind: "hold" | "storm" | "gun"; x: number; z: number; y?: number; yaw: number; sector?: string; gun?: number };
export interface SectionMan {
  id: number;
  since: number;
  stripes: number;
  /** Battles he has already come through with this player. */
  battles?: number;
}
/** A man who lived, as the next battle hears of him (src/section-veterans.ts). */
export type Veteran = { name: string; stripes: number; battles: number };
export interface Section {
  men: SectionMan[];
  order: SectionOrder;
  /** Men from his last battle still to come up, the next first. */
  reserve?: Veteran[];
  /** Who raised a hand to the last order, and when (src/coop/salute.ts draws it). */
  answer?: { id: number; tick: number };
}
export type SectionEvent =
  | { type: "section"; phase: "order"; actor: number; order: SectionOrder["kind"]; at: V3 }
  | { type: "section"; phase: "stripe" | "lost" | "joined"; actor: number; man: number; stripes: number };

export function sectionOf(g: Pick<Game, "sections">, id: number): { leader: number; section: Section; place: number } | undefined {
  for (const [leader, section] of Object.entries(g.sections)) {
    const place = section.men.findIndex((m) => m.id === id);
    if (place >= 0) return { leader: Number(leader), section, place };
  }
  return undefined;
}
