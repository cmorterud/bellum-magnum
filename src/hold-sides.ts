// Who holds the line where Hold the Line is played (src/hold-line.ts): the side
// that defends in the battlefield's own attack. From the cards, so that the
// website and the co-op messages know it without loading a battlefield;
// hold-line.test.ts checks it against the real ones.
import { mapCards } from "./maps/cards";
import type { Team } from "./sim-types";

export const holdSides: Readonly<Record<string, Team>> = Object.fromEntries(
  mapCards.filter((card) => card.modes.includes("hold")).map((card) => [card.id, card.attacker === "red" ? "blue" : "red"]),
);
