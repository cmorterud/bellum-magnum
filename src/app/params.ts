// What the address asks for: co-op rooms, reviews, recordings and profiling switches.
// Read once as the page loads; a new battlefield or mode is a new page.
import { saveStore, saveKeys } from "../save-store";
import { readParty } from "../coop/party-id";
import { isBattleRoom, isSquadRoom } from "../coop/squads";
import { battlePerformance } from "../engine/battle-performance";
import { factionOverride, parseFactionOverride } from "../loadouts";
import { parseRifleRule } from "../rifle-trial";

export const params = new URLSearchParams(location.search);
// The browser's storage through the save store (src/save-store.ts): never throws.
export const browserStorage = saveStore;
export const coopRoom = params.get("coop");
export const coopMode = coopRoom !== null;
// A public battle (pb- room): strangers split between both sides, no leader.
export const battleMode = coopRoom !== null && isBattleRoom(coopRoom);
// A squad its leader took into this public battle (src/coop/party.ts): who sits
// together, and the squad's lobby, where Leave takes its players back to.
export const party = battleMode ? readParty({ id: params.get("party"), size: Number(params.get("size")) }) : undefined;
const squad = params.get("squad") ?? "";
export const homeSquad = battleMode && isSquadRoom(squad) ? squad : undefined;
const loopback = location.hostname === "localhost" || location.hostname === "127.0.0.1";
// A local co-op review round (tools/coop-browser.mjs) plays against the local
// Worker even in a production build, which names the live one: on main the
// round otherwise knocked on bellummagnum.com, which turns 127.0.0.1 away.
const localCoopReview = loopback && params.has("coop") && params.has("coopReview");
export const coopEndpoint = localCoopReview
  ? `http://${location.hostname}:8787`
  : import.meta.env.VITE_COOP_URL || (loopback ? `http://${location.hostname}:8787` : undefined);
export const coopReview = coopMode && loopback && params.has("coopReview");
export const coopSmoke = coopReview && params.get("coopReview") === "smoke";
export const bots = coopMode || params.get("bots") !== "0";
export const autoplay = !coopMode && params.has("autoplay");
export const demo = coopReview || (!coopMode && (params.has("demo") || autoplay));
// The squad leader moved the squad here after a round: this page joins its
// seat on its own once the battlefield is built (followSquad).
// &join=1 (Raise squad, or Join on the open squads list) goes straight into
// the squad with the last kit used, the same way.
const squadNext = coopMode && params.has("squadNext");
export const autoJoin = squadNext || (coopMode && params.has("join"));
// Deploy on the website (&play=1): the battle starts by itself, behind the
// loading cover, with the choices made there.
export const deployed = !coopMode && params.has("play");
// The remembered "Open squad" choice.
export const squadOpenKey = saveKeys.squadOpen;
battlePerformance.enabled = params.has("perf") || params.has("playtest");
// A profile of this player's side of a live co-op match (src/coop/net-profile.ts):
// ?netprofile records from the first snapshot and saves at the final whistle;
// F9 starts or saves one in any co-op match. Built on first use only.
export const netProfileAuto = coopMode && params.has("netprofile");
// &render=0 (the CI profile): draw a frame only every few seconds. A software
// GPU took 7 s a frame, and snapshots and inputs waited behind it, so the
// round trip and jitter it measured were the page's, not the network's.
export const drawingOff = coopMode && params.get("render") === "0";
export const perfAlwaysOn = battlePerformance.enabled;
// ?factions=anzac,ottoman (or =gallipoli) dresses both sides of any map in other armies.
if (!coopMode) Object.assign(factionOverride, parseFactionOverride(params.get("factions")));
// ?rifles=one (or near, mine): a battle against bots under a trial rule for the rifles (src/rifle-trial.ts).
export const rifleRule = coopMode ? undefined : parseRifleRule(params.get("rifles"));
export const renderReview = autoplay && params.has("playtest") && params.has("renderReview");
export const duration = Number(params.get("duration") ?? 480);
// The battlefield you last deployed to opens the next visit (main.ts start()).
const lastMap = saveStore.get(saveKeys.lastMap);
export const requestedMap = params.get("map") ?? (params.has("mode") ? null : lastMap);
