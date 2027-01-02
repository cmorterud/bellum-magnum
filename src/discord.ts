// The way to the game's Discord server, on the website and on the results.
// The invite stands here and nowhere else. When it is replaced, put in the
// new link and the day it ends; for one that never ends, leave `ends` out.
import { countEvent, eventName } from "./analytics";

export interface Invite {
  url: string;
  /** When the link stops working. From then on nobody is shown it. */
  ends?: string;
}

/** Made on 1 January 2027 for 30 days; it goes some hours early, never late. */
const invite: Invite = { url: "https://discord.gg/m4FMWQYwG", ends: "2027-01-31T00:00:00Z" };

/** The link while it works, or nothing once it has run out. */
export const discordUrl = (now = Date.now(), { url, ends }: Invite = invite) => (ends && now >= Date.parse(ends) ? undefined : url);

/** A plain link, or nothing. It opens beside the game, which stays as it is. */
export function discordLink(words: string) {
  const url = discordUrl();
  return url ? `<a class="discord-link" href="${url}" target="_blank" rel="noopener">${words}</a>` : "";
}

/** The panel on the results, or nothing. */
export function discordPanel() {
  const link = discordLink("Join the Discord");
  return (
    link &&
    `<section class="join-discord" aria-labelledby="join-discord-title"><div><h2 id="join-discord-title">Talk to other players</h2>` +
      `<p>Find people to play with, and tell the developer what you think.</p></div>${link}</section>`
  );
}

/** Counts who follows the links inside `root`, by where they stand. */
export function countDiscord(root: ParentNode, where: "site" | "results") {
  for (const link of root.querySelectorAll(".discord-link")) link.addEventListener("click", () => countEvent(eventName("discord", where)));
}
