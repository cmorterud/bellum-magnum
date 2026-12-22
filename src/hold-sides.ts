// Who holds the line where Hold the Line is played (src/hold-line.ts): the side
// that defends in the battlefield's own attack. Written out so that the website
// and the co-op messages know it without loading a battlefield;
// hold-line.test.ts checks it against the real ones.
import type { Team } from "./sim-types";

export const holdSides: Readonly<Record<string, Team>> = {
  "spring-offensive": "blue",
  verdun: "blue",
  trenches: "red",
  gallipoli: "red",
  village: "blue",
};
