import { beaconSender, fieldReportsAllowed, scrub } from "./field-reports";
import { browserScriptError } from "./browser-script-error";
import { cameFrom } from "./came-from";
import { ClickWaits } from "./click-waits";
import { isBattleRoom } from "./coop/squads";
import { watchCover, type CoverNews } from "./loading-cover";
import { watchLoading } from "./loading-steps";
import { visitId } from "./playing-now";
import { saveKeys, saveStore, type SaveKey, type SaveStore } from "./save-store";
import { gameMaps, isGameVisit } from "./visit";
import {
  inBackground,
  type phoneSteps,
  textRoom,
  visitPath,
  visitProblem,
  type VisitEvent,
  type VisitPlace,
  type VisitStep,
} from "./visit-events";

// What happens in one visit, for the owner's private health page
// (worker/health.ts): the page opened, Play pressed, how the loading went,
// each minute of play and how smoothly it ran, errors, and leaving.
//
// Nothing is sent before a real key press or pointer movement, which leaves
// crawlers out. A visit is a random number that goes when the tab closes. How
// many people played in a day is counted without naming anybody: each page
// says how long ago this browser last played, and the Worker counts the ones
// whose last time was before the day began (privacy/index.html says all this).

/** How long into a loading the page says that it is still at it, s; then every minute. */
export const loadingNews = [10, 20, 30, 60];
const longestLoadingNews = 900;
/** Marks an error from before the game's own code was there to send a field report. */
const onPage = [1];

/** Where an address leads, before the game's own code can say. */
export function placeOf(params: URLSearchParams): Pick<VisitPlace, "kind" | "map" | "mode"> {
  if (!isGameVisit(params)) return { kind: "site", map: "", mode: "" };
  const name = (key: string) =>
    (params.get(key) ?? "")
      .toLowerCase()
      .replace(/[^a-z0-9-]/g, "")
      .slice(0, 40);
  const room = params.get("coop"),
    map = name("map");
  return {
    kind: room !== null ? (isBattleRoom(room) ? "public" : "coop") : gameMaps.includes(map) ? "practice" : "alone",
    map,
    mode: name("mode"),
  };
}

/** Seconds rounded up to 5 minutes, an hour or a day: enough to count people, too vague to tell which earlier visit was his. */
export function roughly(seconds: number) {
  const step = seconds <= 3600 ? 300 : seconds <= 2 * 86400 ? 3600 : 86400;
  return Math.ceil(seconds / step) * step;
}

/** What only a battle that opened sends: it names the loading it came from, in case that one's own last word got lost. */
const inBattle: readonly VisitStep[] = ["minute", "notes", "end"];

type Clock = { now: () => number; date: () => number };
const mostWaiting = 20;

export class Visits {
  /** The game says better than the address where it is (src/app/reports.ts). */
  place: () => Partial<VisitPlace> = () => ({});
  /** What the game has still to say when the page closes. */
  lastWord = () => {};
  /** What it says when he goes to another tab or app (true), and when he is back. */
  outOfSight: (hidden: boolean) => void = () => {};
  /** How long clicks wait for an answer; the game says when he is in its battle. */
  readonly clicks = new ClickWaits();
  /** The game reports its own errors from here on. */
  gameReports = false;
  /** When somebody last touched a key, the mouse or a controller. */
  private touchedAt = -Infinity;
  private human = false;
  private from = cameFrom();
  private waiting: { event: VisitEvent; at: number }[] = [];
  private going?: URLSearchParams;
  /** The loading that the battle on screen came from. */
  private opened = 0;
  private closing = false;
  private loading?: {
    id: number;
    from: number;
    stage: string;
    readyMs?: number;
    steps?: ReturnType<typeof watchLoading>;
    timer?: ReturnType<typeof setTimeout>;
  };

  constructor(
    private send: ((body: string) => void) | undefined,
    private build: string,
    private store: Pick<SaveStore, "get" | "set"> = saveStore,
    private visit: () => string = visitId,
    private clock: Clock = { now: () => performance.now(), date: () => Date.now() },
  ) {}

  get enabled() {
    return !!this.send;
  }

  /** Somebody is at the page: what waited for that goes out. */
  touch() {
    this.touchedAt = this.clock.now();
    if (this.human) return;
    this.human = true;
    const waiting = this.waiting;
    this.waiting = [];
    for (const { event, at } of waiting) this.post({ ...event, ago: Math.min(3600, Math.round((this.touchedAt - at) / 1000)) });
  }
  touchedSince(at: number) {
    return this.touchedAt >= at;
  }

  /** The address the site is about to open, before the page has it. */
  goingTo(query: URLSearchParams) {
    this.going = query;
  }

  /** On a phone, which stays on the site; `query` is the battle he tapped Play for. */
  phone(what: (typeof phoneSteps)[number], query?: URLSearchParams) {
    const before = this.going;
    this.going = query ?? before;
    this.step("phone", what);
    this.going = before;
  }

  /** One thing that happened. Never throws. */
  step(step: VisitStep, text = "", n: number[] = [], played?: number) {
    if (!this.send) return;
    try {
      const event: VisitEvent = {
        ...{ v: 1, visit: this.visit(), step, build: this.build, gpu: "", quality: "" },
        ...placeOf(this.going ?? new URLSearchParams(globalThis.location?.search ?? "")),
        ...this.place(),
        ...{
          from: this.from,
          ago: 0,
          since: -1,
          load: inBattle.includes(step) ? this.opened : (this.loading?.id ?? (step === "left" ? this.opened : 0)),
          text: scrub(text, textRoom(step)),
          n: n.map((x) => Math.round(x * 10) / 10),
          ...(played === undefined ? {} : { played: Math.round(played * 10) / 10 }),
        },
      };
      const kept = step === "here" ? saveKeys.lastHere : step === "minute" ? saveKeys.lastPlayed : undefined;
      if (kept) event.since = this.sinceLast(kept);
      if (this.human) this.post(event);
      else if (this.waiting.length < mostWaiting) this.waiting.push({ event, at: this.clock.now() });
    } catch {
      /* counting must never disturb the game */
    }
  }

  private sinceLast(key: SaveKey) {
    const now = Math.round(this.clock.date() / 1000),
      last = Number(this.store.get(key));
    this.store.set(key, String(now));
    return last > 0 && last <= now ? roughly(now - last) : -1;
  }

  /** The loading cover, from the click to the battle. */
  cover(news: CoverNews) {
    const now = this.clock.now();
    if (news.what === "up") {
      if (this.loading) return;
      this.sayClicks();
      this.closing = false;
      this.loading = { id: Math.round(this.clock.date() / 1000), from: now, stage: "Fetching the game", steps: watchLoading() };
      this.step(now - this.touchedAt < 1000 ? "press" : "link");
      this.stillLoading(0);
      return;
    }
    const loading = this.loading;
    if (!loading) return;
    if (news.what === "stage") {
      loading.stage = news.text;
      return;
    }
    clearTimeout(loading.timer);
    const waited = [now - loading.from];
    if (news.what === "failed") return this.step("failed", news.text, waited);
    if (news.what === "ready") {
      // The wait for his click is not the game's.
      loading.readyMs = waited[0];
      this.step("ready", this.steps(loading), waited);
      return;
    }
    this.step(news.what === "battle" ? "battle" : "screen", this.steps(loading), [loading.readyMs ?? waited[0]]);
    this.opened = loading.id;
    this.loading = undefined;
  }

  /** Where the time went, told once. */
  private steps(loading: NonNullable<Visits["loading"]>) {
    const { steps } = loading;
    loading.steps = undefined;
    return steps?.end() ?? "";
  }

  private stillLoading(i: number) {
    const loading = this.loading!,
      due = loadingNews[i] ?? loadingNews.at(-1)! + 60 * (i - loadingNews.length + 1);
    if (due > longestLoadingNews) return;
    loading.timer = setTimeout(
      () => {
        this.sayLoading(globalThis.document?.hidden);
        this.stillLoading(i + 1);
      },
      Math.max(0, due * 1000 - (this.clock.now() - loading.from)),
    );
  }

  private sayLoading(hidden = false) {
    const { stage, from } = this.loading!;
    this.step("loading", stage + (hidden ? inBackground : ""), [this.clock.now() - from]);
  }

  /**
   * He went to another tab or app, or came back. A phone may end a page out of
   * sight without letting it say so, and that is no crash.
   */
  sight(hidden: boolean) {
    if (!this.closing) this.outOfSight(hidden);
    if (hidden && !this.closing) this.sayClicks();
    if (this.loading && this.loading.readyMs === undefined && !this.closing) this.sayLoading(hidden);
  }

  private sayClicks(closing = false) {
    const said = this.send && this.clicks.take(this.clock.now(), closing);
    if (said) this.step("clicks", said.text, said.n);
  }

  /** The page is closing. */
  leave() {
    this.closing = true;
    this.lastWord();
    this.sayClicks(true);
    this.step("left", this.loading?.stage ?? "", this.loading ? [this.clock.now() - this.loading.from] : []);
    // Kept for the Back button, the page would go on counting: a battle that opened at once stood as 55 minutes of loading (2026-12-31).
    clearTimeout(this.loading?.timer);
    this.loading?.steps?.end();
    this.loading = undefined;
  }

  /** The battle in the website's frame (src/ahead.ts) speaks for this visit from here on. */
  hush() {
    this.sayClicks();
    this.send = undefined;
  }
  /** In that frame, at the press of Play: the website said the rest. */
  installPressed() {
    if (!this.send) return;
    this.install(window, false);
    this.touch();
    this.cover({ what: "up" });
    // So the record tells this loading from one that began at the press.
    performance.mark("load:ahead");
  }

  install(page: Window = window, opened = true) {
    if (!this.send) return;
    const touch = (e: globalThis.Event) => e.isTrusted && this.touch();
    for (const type of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"])
      page.addEventListener(type, touch, { passive: true, capture: true });
    // A battle built behind the website has said better by now (src/app/reports.ts), as this begins at the press of Play.
    this.clicks.place ??= () => (placeOf(new URLSearchParams(page.location.search)).kind === "site" ? "site" : "menu");
    this.clicks.watch(page as Window & typeof globalThis);
    watchCover((news) => this.cover(news));
    page.addEventListener("pagehide", () => this.leave());
    page.document?.addEventListener("visibilitychange", () => this.sight(page.document.hidden));
    page.addEventListener("error", (e) => {
      if (!this.gameReports && e.message && !browserScriptError(e)) this.step("error", e.message, onPage);
    });
    page.addEventListener("unhandledrejection", (e) => {
      if (!this.gameReports) this.step("error", String(e.reason), onPage);
    });
    if (opened) this.step("here", page.location.pathname);
  }

  private post(event: VisitEvent) {
    if (!visitProblem(event)) this.send!(JSON.stringify(event));
  }
}

/** This page's visit; silent on the pages that report nothing, and in a browser its owner left out. */
export function openVisit(endpoint: string | undefined, build: string): Visits {
  const allowed =
    fieldReportsAllowed({
      endpoint,
      hostname: location.hostname,
      pathname: location.pathname,
      search: location.search,
      webdriver: navigator.webdriver === true,
      build,
    }) &&
    !new URLSearchParams(location.search).has("draft") &&
    !saveStore.flag(saveKeys.uncounted, false);
  return new Visits(allowed ? beaconSender(endpoint!, visitPath) : undefined, build);
}
