// The shared front on the results (src/shared-front.ts): a battle won alone is
// told to the server, which answers how far it moved the line. A battle won
// online was told of by its room. Loaded only where the front is shown.
import "../front.css";
import { openFront } from "../front-client";
import { partOf, teamSide } from "../front-place";
import { addOwnWin } from "../front-record";
import { notWonWords, wonWords, type Words } from "../front-words";
import { frontForEverybody } from "../shared-front";
import type { Team } from "../sim-types";

export interface FoughtBattle {
  map: { id: string };
  team: Team;
  won: boolean;
  online: boolean;
  /** Whether this page may tell the server: not in tests and reviews. */
  counts: boolean;
}

export async function frontReport(slot: HTMLElement, kind: "live" | "demo", endpoint: string | undefined, fought: FoughtBattle) {
  const part = partOf(fought.map),
    side = teamSide(fought.map, fought.team);
  if (!part || !side || (kind === "live" && !fought.counts)) return;
  // Rooms tell of their battles only once everybody has the front, so behind its link there is nothing true to say here.
  if (kind === "live" && fought.online && !frontForEverybody) return slot.remove();
  const say = ({ title, text }: Words) => {
    const line = (tag: string, said: string) => Object.assign(document.createElement(tag), { textContent: said });
    slot.className = "front-report";
    slot.setAttribute("role", "status");
    slot.replaceChildren(line("small", "THE FRONT"), line("b", title), line("span", text));
  };
  // Its room is there at once, so nothing below it jumps when the answer comes.
  say({ title: fought.won ? "Word is going up the line…" : "The line stays where it was", text: "" });
  const source = await openFront(kind, endpoint);
  if (fought.won && (!fought.online || kind === "demo")) {
    const reply = await source.win(fought.map.id, side);
    if (!reply) return slot.remove();
    addOwnWin(reply.week, reply.won.km);
    return say(wonWords(reply));
  }
  const reply = await source.read();
  if (!reply) return slot.remove();
  if (!fought.won) return say(notWonWords(reply.push));
  const km = reply.worth[part][side];
  addOwnWin(reply.week, km);
  say(wonWords({ ...reply, won: { part, side, km } }, true));
}
