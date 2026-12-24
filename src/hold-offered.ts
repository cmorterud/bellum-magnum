// Whether players can pick Hold the Line (src/hold-line.ts). It is switched off
// for now (Cody, 2026-12-24) but kept whole: no menu lists it, and a link or a
// co-op room that asks for it plays the battlefield's own mode instead. Its own
// tests switch it back on (vi.mock), and a review page (&renderReview) still
// plays it. Set this to true to bring it back.
import type { CardMode } from "./maps/map-card";

export const holdOffered: boolean = false;

/** The modes on a battlefield's card that players can pick now. */
export const offeredModes = (modes: readonly CardMode[]) => modes.filter((mode) => mode !== "hold" || holdOffered);
