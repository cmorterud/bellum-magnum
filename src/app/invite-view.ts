// "Invite a friend" on the results of a battle played alone. The link comes
// first, so that it can be sent while the results are still up; then the way
// to the squad it leads to, where the leader waits for his friend.
import { countEvent, eventName } from "../analytics";
import { coopMapIds, type CoopMapId } from "../coop/protocol";
import { keepTrial } from "../horde/offered";
import { newSquadRoom, squadLink } from "../coop/squads";
import { bindInvite } from "../friend-invite";
import { phoneVisit } from "../phone-visit";
import { el } from "./page-shell";
import { difficulty } from "./kit-choice";
import { page } from "./page";
import { map, pageCoopMode, training } from "./page-map";
import { coopEndpoint, demo } from "./params";
import { playerSide } from "./soldier";

/** Nothing in training, on a phone, or where there is no co-op. */
export function offerInvite(result: string) {
  if (!coopEndpoint || training || demo || phoneVisit.on || !coopMapIds.includes(map.id as CoopMapId)) return { html: "", bind() {} };
  const html =
    `<section class="invite-friend" aria-labelledby="invite-friend-title"><div><h2 id="invite-friend-title">Play the next one with a friend</h2>` +
    `<p>Send a link and they are on your side. No account, no download.</p></div>` +
    `<div class="invite-friend-go"><button type="button" class="secondary" id="invite-friend">Invite a friend</button>` +
    `<button type="button" class="secondary" id="invite-friend-squad" hidden>Go to your squad</button></div>` +
    `<input id="invite-friend-url" type="text" aria-label="Invite link" readonly hidden><span id="invite-friend-status" role="status"></span></section>`;
  const bind = () => {
    // One squad for these results, however often the link is copied.
    const room = newSquadRoom(),
      squad = (join: boolean) =>
        new URL(squadLink(location.pathname, room, map.id, playerSide(), difficulty, pageCoopMode, join), location.origin),
      go = el("invite-friend-squad") as HTMLButtonElement;
    bindInvite({
      button: el("invite-friend") as HTMLButtonElement,
      field: el("invite-friend-url") as HTMLInputElement,
      said: el("invite-friend-status"),
      link: () => {
        const link = squad(false);
        keepTrial(link.searchParams, location.search);
        return link.href;
      },
      copied: "Invite link copied. Send it to your friend, then go to your squad.",
      done: () => {
        if (go.hidden) countEvent(eventName("invite", "results", result));
        go.hidden = false;
      },
    });
    go.onclick = () => page.leaveFor(squad(true).searchParams, "Making your squad at");
  };
  return { html, bind };
}
