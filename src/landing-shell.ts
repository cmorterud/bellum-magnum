// The landing page's first screen, painted by boot.ts before the game's code
// has even downloaded. It is the same hero main.ts draws (landingHeroHTML):
// the battlefield's picture, the name, what the game is and where you are
// going, with the Deploy button waiting. main.ts then swaps the live briefing
// in over it, so a visit opens on the landing page rather than a loading card.
//
// Kept tiny on purpose: boot.ts loads it, and it must not import a battlefield.
import wordmarkURL from "../docs/brand/wordmark-light.svg?url";
import { publicAsset } from "./public-assets";

/** The hero's one-line pitch (main.ts landingHeroHTML shows the same). */
export const heroPitch = "Go over the top with dozens of soldiers a side on the real battlefields of the First World War, from Ypres and Verdun to Gallipoli. Free in your browser, with nothing to install.";
export { wordmarkURL };
/** The hero's Co-op button, beside Deploy, to the landing's co-op hub (#coop). */
// With it, Play online: straight into a public battle against other players
// (main.ts playOnline asks the matchmaker which one).
export const heroCoopHTML = () => `<button type="button" class="hero-coop hero-battle" id="hero-battle">Play online <small>Fight other players, bots fill the ranks</small></button>` +
  `<a class="hero-coop" href="#coop">Co-op <small id="hero-coop-count">Play with up to three friends</small></a>`;
// Co-op shows where the build has a co-op Worker (main.ts coopEndpoint).
const coopOffered = () => !!import.meta.env.VITE_COOP_URL ||
  (typeof location !== "undefined" && (location.hostname === "localhost" || location.hostname === "127.0.0.1"));

// Battlefield names by id, as src/battlefields.ts names them (landing-shell.test.ts
// keeps the two in step). The map modules themselves are far too heavy to load here.
export const shellBattlefieldNames: Record<string, string> = {
  "fort-vaux": "Fort Vaux",
  zeppelin: "Zeppelin",
  training: "Training grounds",
  trenches: "Ypres",
  "night-raid": "Ypres at night",
  village: "Nimy, Mons 1914",
  verdun: "Verdun sector",
  "spring-offensive": "Spring Offensive",
  gallipoli: "Gallipoli",
  headland: "Lighthouse point",
  sawmill: "Sawmill Valley",
  railhead: "Railhead",
};
// The battlefield you last deployed to opens the next visit (main.ts).
export const lastMapKey = "bellum-last-map";
// A first visit lands on the Spring Offensive (Cody, 2026-12-07).
export const firstVisitMap = "spring-offensive";

/** The battlefield main.ts will open for these parameters, or undefined when it won't open the landing page. */
export function shellMapId(params: URLSearchParams, lastMap: string | null): string | undefined {
  // Co-op lobbies, scripted runs and reviews open on their own screens.
  for (const key of ["coop", "autoplay", "demo", "coopReview"]) if (params.has(key)) return undefined;
  const requested = params.get("map") ?? (params.has("mode") ? null : lastMap);
  const id = requested && requested in shellBattlefieldNames ? requested : requested === "industrial" ? undefined : firstVisitMap;
  return id === "training" ? undefined : id;
}

const storage = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
const returning = () => {
  if (storage("sector-control-loadout") !== null) return true;
  try { return Number(JSON.parse(storage("sector-control-career") ?? "{}").battles) > 0; } catch { return false; }
};

export function landingShellHTML(id: string, wasHere = returning(), coop = coopOffered()) {
  return `<div id="menu" class="overlay landing landing-shell" aria-busy="true"><section class="panel briefing landing-page" style="--hero:url('${publicAsset(`previews/${id}.jpg`)}')">
  <div class="briefing-hero landing-hero">
    <div class="hero-text">
      <h1 class="hero-wordmark"><img src="${wordmarkURL}" alt="Bellum Magnum" width="1413" height="234"></h1>
      <div class="hero-pitch">${heroPitch}</div>
      <div class="hero-actions"><button type="button" class="hero-deploy busy" disabled>Preparing battlefield…</button>${coop ? heroCoopHTML() : ""}</div>
    </div>
    <aside class="hero-now" aria-label="Your battlefield">
      <div class="eyebrow">${wasHere ? "WHERE YOU LEFT OFF" : "YOUR BATTLEFIELD"}</div>
      <h2>${shellBattlefieldNames[id]}</h2>
      <p class="shell-lines" aria-hidden="true"><i></i><i></i><i></i></p>
    </aside>
  </div></section></div>`;
}

/** Paints the landing hero into `root` when this visit opens on the landing page; says whether it did. */
export function paintLandingShell(root: HTMLElement, params: URLSearchParams): boolean {
  const id = shellMapId(params, storage(lastMapKey));
  if (!id) return false;
  root.innerHTML = landingShellHTML(id);
  return true;
}
