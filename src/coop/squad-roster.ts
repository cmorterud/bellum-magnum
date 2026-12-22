import { squadPlaces, squadSeats, squadLeader, type CoopMapId, type Presence } from "./protocol";

/**
 * Who is in the squad, for the lobby, the post-match screen and the pause
 * menu: every seated player by seat ("Player 2", the names the HUD and the
 * scoreboard use), which one is you, who leads (picks the next battle), and,
 * between rounds, who is ready.
 */
// code: the squad's name (src/coop/squads.ts squadCode), so players can check
// they are in the same one. Empty places show as open, so the count reads at a glance.
// map: where they fight, since a two-seater has two places.
export function squadRosterHTML(
  localSeat: number,
  seated: Presence,
  connected: Presence,
  ready?: Presence,
  code?: string,
  map?: CoopMapId,
) {
  const places = map ? squadPlaces(map) : squadSeats;
  const leader = squadLeader(seated);
  const seats = squadSeats.filter((seat) => seated[seat]);
  const open = places
    .filter((seat) => !seated[seat])
    .map((seat) => `<li class="empty" data-open="${seat}"><b>Open place</b><span class="state">bot until someone joins</span></li>`)
    .join("");
  const items = seats
    .map((seat) => {
      const tags = [seat === localSeat ? "you" : "", seat === leader ? "squad leader" : ""].filter(Boolean);
      const state = !connected[seat] ? "reconnecting" : ready ? (ready[seat] ? "ready" : "choosing") : "";
      return (
        `<li class="${seat === localSeat ? "you" : ""}" data-seat="${seat}"><b>Player ${seat + 1}</b>` +
        tags.map((tag) => `<span class="tag">${tag}</span>`).join("") +
        (state ? `<span class="state ${state}">${state}</span>` : "") +
        "</li>"
      );
    })
    .join("");
  const name = code ? ` <span class="squad-code">${code}</span>` : "";
  return `<section class="squad-roster" id="coop-roster" aria-label="Your squad"><h3>Squad${name} · <span class="squad-count">${seats.length} of ${places.length}</span> in</h3><ul>${items}${open}</ul></section>`;
}
