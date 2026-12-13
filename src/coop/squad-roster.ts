import { coopSeats, squadLeader, type Presence } from "./protocol";

/**
 * Who is in the squad, for the lobby, the post-match screen and the pause
 * menu: every seated player by seat ("Player 2", the names the HUD and the
 * scoreboard use), which one is you, who leads (picks the next battle), and,
 * between rounds, who is ready.
 */
export function squadRosterHTML(localSeat: number, seated: Presence, connected: Presence, ready?: Presence) {
  const leader = squadLeader(seated);
  const seats = coopSeats.filter(seat => seated[seat]);
  const items = seats.map(seat => {
    const tags = [seat === localSeat ? "you" : "", seat === leader ? "squad leader" : ""].filter(Boolean);
    const state = !connected[seat] ? "reconnecting" : ready ? (ready[seat] ? "ready" : "choosing") : "";
    return `<li class="${seat === localSeat ? "you" : ""}" data-seat="${seat}"><b>Player ${seat + 1}</b>` +
      tags.map(tag => `<span class="tag">${tag}</span>`).join("") +
      (state ? `<span class="state ${state}">${state}</span>` : "") + "</li>";
  }).join("");
  return `<section class="squad-roster" id="coop-roster" aria-label="Your squad"><h3>Squad · ${seats.length} of ${coopSeats.length}</h3><ul>${items}</ul></section>`;
}
