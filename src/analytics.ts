// Play counts for the public site, through GoatCounter (goatcounter.com):
// no cookies, no stored identifiers, no personal data. Each count is one
// tracking-pixel request. Builds without VITE_GOATCOUNTER_CODE (local dev,
// PR previews) send nothing, and neither do automated browsers or the
// review/autoplay URLs CI uses.
//
// What is counted:
//   visit                          one per page load (with the referrer)
//   match/<map>/<mode>             a battle deployed from the briefing
//   finish/<map>/<mode>/<result>   a battle played to the end
//   next/<result>/<choice>         what he fights after it: again, mode or map
//   survey/<step>                  the question after a battle: shown, sent or refused
//   report/sent                    something wrong, told on the What's new page
//   training/<lesson>              a training lesson started
//   invite/results/<result>       a friend's link copied from the results
//   discord/<where>                the Discord link followed, from site or results
//   coop/join                      a co-op room joined
//   first-visit/<step>             how far someone new gets (src/first-visit.ts)

export type AnalyticsEnv = {
  code: string | undefined;
  hostname: string;
  search: string;
  webdriver: boolean;
};

const siteCode = /^[a-z0-9-]{2,50}$/;
const reviewParams = ["autoplay", "demo", "playtest", "renderReview", "coopReview", "perf"];

/** The GoatCounter count endpoint, or undefined when nothing should be sent. */
export function countEndpoint(env: AnalyticsEnv): string | undefined {
  const code = env.code?.trim().toLowerCase();
  if (!code || !siteCode.test(code)) return undefined;
  if (env.webdriver) return undefined;
  if (env.hostname === "localhost" || env.hostname === "127.0.0.1" || env.hostname === "[::1]") return undefined;
  const params = new URLSearchParams(env.search);
  if (reviewParams.some((name) => params.has(name))) return undefined;
  return `https://${code}.goatcounter.com/count`;
}

/** Event names are short slash-separated paths, safe for GoatCounter's path field. */
export const eventName = (...parts: (string | undefined)[]): string =>
  parts
    .filter((part): part is string => !!part)
    .map(
      (part) =>
        part
          .toLowerCase()
          .replace(/[^a-z0-9-]+/g, "-")
          .replace(/^-+|-+$/g, "") || "unknown",
    )
    .join("/");

export function countUrl(endpoint: string, path: string, opts: { title?: string; referrer?: string; event: boolean }): string {
  const url = new URL(endpoint);
  url.searchParams.set("p", path);
  if (opts.title) url.searchParams.set("t", opts.title);
  if (opts.referrer) url.searchParams.set("r", opts.referrer);
  if (opts.event) url.searchParams.set("e", "true");
  url.searchParams.set("rnd", Math.random().toString(36).slice(2, 8));
  return url.toString();
}

let endpoint: string | undefined | null = null;
function liveEndpoint(): string | undefined {
  if (endpoint === null) {
    try {
      endpoint = countEndpoint({
        code: import.meta.env.VITE_GOATCOUNTER_CODE,
        hostname: location.hostname,
        search: location.search,
        webdriver: navigator.webdriver === true,
      });
    } catch {
      endpoint = undefined;
    }
  }
  return endpoint;
}

function send(path: string, opts: { title?: string; referrer?: string; event: boolean }): void {
  const base = liveEndpoint();
  if (!base) return;
  try {
    const url = countUrl(base, path, opts);
    // A plain GET pixel: works without CORS and is what GoatCounter documents for no-JS counting.
    const pixel = new Image();
    pixel.referrerPolicy = "no-referrer-when-downgrade";
    pixel.src = url;
  } catch {
    /* counting must never disturb the game */
  }
}

let visited = false;
/** One page view per load. Query strings are left out so every map is one "page". */
export function countVisit(): void {
  if (visited) return;
  visited = true;
  let referrer = "";
  try {
    if (document.referrer && new URL(document.referrer).host !== location.host) referrer = document.referrer;
  } catch {
    /* ignore */
  }
  send(location.pathname, { title: document.title, referrer, event: false });
}

/** A page of the website turned to without a page load (src/site/site.ts). */
export function countPage(path: string, title: string): void {
  send(path, { title, event: false });
}

/** A custom event such as match/verdun/offensive. */
export function countEvent(path: string, title?: string): void {
  send(path, { title: title ?? path, event: true });
}
