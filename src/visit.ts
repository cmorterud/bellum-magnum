// What a visit is for. The website (src/site/) is light: it opens at once and
// never builds a battlefield. The game (src/main.ts) opens only when the
// address says a battle is wanted: Deploy (&play=1), a co-op room, Training,
// or one of the switches scripts and developers use. A plain ?map=verdun, the
// link people share, opens the website with that battlefield picked.
//
// Kept tiny: boot.ts decides with it before anything else loads.

/** Any of these in the address opens the game itself. */
export const gameParams = [
  "play",
  "autoplay",
  "demo",
  "playtest",
  "profile",
  "renderReview",
  "coopReview",
  "squadNext",
  "draft",
  "perf",
  "bots",
  "duration",
  "teamSize",
  "zerohour",
  "intro",
  "factions",
  "record",
  "tank",
  "simworker",
  "botdebug",
  "standIns",
  "scatter",
  "hud",
  "minimap",
  "loadTrace",
  "pausetest",
] as const;
/** Battlefields with a screen of their own: the guided course. */
export const gameMaps = ["training"];
const invitePattern = /^sq-[a-km-np-z2-9]{12}$/;

/** An invite to a squad that has yet to pick a kit: the website's co-op page greets it. */
export function squadInvite(params: URLSearchParams): string | undefined {
  const room = params.get("coop");
  if (!room || !invitePattern.test(room) || params.has("join")) return undefined;
  return gameParams.some((name) => params.has(name)) ? undefined : room;
}

export function isGameVisit(params: URLSearchParams): boolean {
  if (squadInvite(params)) return false;
  if (params.has("coop") || gameParams.some((name) => params.has(name))) return true;
  return gameMaps.includes(params.get("map") ?? "");
}

/** Whether the battle starts by itself once it is ready, behind the loading cover. */
export const deploysItself = (params: URLSearchParams) =>
  params.has("play") || (params.has("coop") && (params.has("join") || params.has("squadNext")));

export type SitePage = "home" | "co-op" | "missions" | "pvp" | "whats-new";
/** The website's page for a path under the site's root. */
export function sitePage(pathname: string, base = "/"): SitePage {
  const path = (pathname.startsWith(base) ? pathname.slice(base.length) : pathname).replace(/^\/|\/(index\.html)?$|index\.html$/g, "");
  return path === "co-op" || path === "missions" || path === "pvp" || path === "whats-new" ? path : "home";
}
export const sitePath = (page: SitePage, base = "/") => (page === "home" ? base : `${base}${page}/`);
