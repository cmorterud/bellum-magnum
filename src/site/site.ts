// The website: home, the co-op, missions, PvP and what's new pages, each at an address of
// its own (/, /co-op/, /missions/, /pvp/, /whats-new/) and each a real document for a first visit.
// Between them, and for every choice on them, nothing reloads: pages are
// swapped in place and the choices are shared (src/site/choices.ts). No
// battlefield is built and no game code runs until Deploy (src/site/launch.ts).
import "./site.css";
import { basicComputer } from "../basic-computer";
import { publicAsset } from "../public-assets";
import { inertOthers, wrapTab } from "../engine/ui/focus-trap";
import {
  bindPhoneBanner,
  bindPhoneNotice,
  phoneBannerHTML,
  phoneNoticeHTML,
  playsAnyway,
  readInputSupport,
  touchVisit,
  windowsComputer,
} from "../device-gate";
import { LandingSoundscape } from "../landing-sound";
import { countPage } from "../analytics";
import { loadRecord, nameIsStored, saveRecord, settleOpenBattle, type ServiceRecord } from "../career";
import { saveKeys, saveStore } from "../save-store";
import type { CoverCard } from "../loading-cover";
import { sitePage, sitePath, type SitePage } from "../visit";
import { ChoiceStore, savedPicks } from "./choices";
import { calmMotion, html, type Page, whenIdle } from "./dom";
import { firstVisit } from "../first-visit";
import { coverCard } from "./card";
import { buildAhead } from "./battle-ahead";
import { drawAhead } from "./draw-ahead";
import { firstCover } from "./first-cover";
import { warnIfHeavy } from "./heavy-warning";
import { launch, prefetchGame } from "./launch";
import { loadKitScreen } from "./controls";
import { OnlineFront } from "./online";
import { homePage } from "./home";
import { coopPage } from "./coop-page";
import { missionsPage } from "./missions-page";
import { pvpPage } from "./pvp-page";
import { countDiscord, discordLink } from "../discord";
import { whatsNewPage } from "./whats-new-page";
import { thisVisit } from "../this-visit";

/** What the pages share. */
export interface Site {
  readonly choices: ChoiceStore;
  readonly online: OnlineFront;
  readonly params: URLSearchParams;
  record: ServiceRecord;
  /** Fought here before, or chosen a kit. */
  readonly returning: boolean;
  /** The solo battle picked, at once. */
  deploy(): void;
  /** Any battle, with its loading cover; a phone hears that it needs a computer first. */
  play(query: URLSearchParams, card: CoverCard): void;
  go(page: SitePage, hash?: string): void;
}

const base = import.meta.env.BASE_URL;
const titles: Record<SitePage, string> = {
  home: "Bellum Magnum: free WW1 shooter in your browser",
  "co-op": "WW1 co-op shooter for up to 4 players · Bellum Magnum",
  missions: "WW1 co-op missions for 1 to 4 players · Bellum Magnum",
  pvp: "WW1 multiplayer shooter for 32 players · Bellum Magnum",
  "whats-new": "What's new in the WW1 shooter Bellum Magnum",
};
const pages: Record<SitePage, (site: Site) => Page> = {
  home: homePage,
  "co-op": coopPage,
  missions: missionsPage,
  pvp: pvpPage,
  "whats-new": whatsNewPage,
};

export function startSite(params: URLSearchParams) {
  const scroller = document.documentElement;
  scroller.classList.add("site-open");
  // The address's choices are taken once; a battlefield picked later is not in it.
  const choices = new ChoiceStore(params),
    online = new OnlineFront();
  // Known at once from the second visit on.
  const lighten = () => basicComputer.on && !choices.now.light && choices.lighten();
  lighten();
  void basicComputer.known.then(lighten);
  let record = loadRecord(saveStore);
  // A new soldier gets his drawn name kept now, and a battle left unfinished goes on the record.
  if (!nameIsStored(saveStore)) saveRecord(record, saveStore);
  const settled = settleOpenBattle(record, saveStore);
  if (settled !== record) saveRecord((record = settled), saveStore);

  const root = html(`<div class="site landing-page" id="site">
    <a class="skip-link" href="#site-main">Skip to the page</a>
    <div class="site-nav" role="navigation" aria-label="Site">
      <a class="nav-mark" data-page="home" href="${sitePath("home", base)}"><img src="${publicAsset("favicon.svg")}" alt="" width="34" height="34"><span>Bellum Magnum</span></a>
      <div class="nav-links" data-pad-tabs>
        <a data-page="home" data-hash="solo" href="${sitePath("home", base)}#solo">Solo</a>
        <a data-page="co-op" href="${sitePath("co-op", base)}">Co-op</a>
        <a data-page="missions" href="${sitePath("missions", base)}">Missions</a>
        <a data-page="pvp" href="${sitePath("pvp", base)}">PvP</a>
        <a class="nav-extra" href="${base}?map=training">Training</a>
        <a class="nav-extra armory-link" href="${base}armory/" target="_blank" rel="noopener">Weapons</a>
      </div>
      <button type="button" class="s-button nav-play"></button>
    </div>
    <main id="site-main" tabindex="-1"></main>
    <div class="site-footer" role="contentinfo">
      <img src="${publicAsset("favicon.svg")}" alt="" width="40" height="40"><span>Bellum Magnum · a First World War shooter in your browser, free and open source</span>
      <a data-page="home" href="${sitePath("home", base)}">Home</a><a data-page="co-op" href="${sitePath("co-op", base)}">Co-op</a><a data-page="missions" href="${sitePath("missions", base)}">Missions</a><a data-page="pvp" href="${sitePath("pvp", base)}">PvP</a><a data-page="whats-new" href="${sitePath("whats-new", base)}">What's new</a>
      <a href="${base}?map=training">Training Grounds</a><a class="armory-link" href="${base}armory/" target="_blank" rel="noopener">Weapons</a>
      <a href="${base}map-guide/" target="_blank" rel="noopener">Map guide</a><a href="https://github.com/cmorterud/bellum-magnum" rel="noopener">Source on GitHub</a>${discordLink("Discord")}<a href="${base}privacy/">Privacy and contact</a>
    </div>
  </div>`);
  countDiscord(root.querySelector(".site-footer")!, "site");
  let foundMouse = false;
  const main = root.querySelector<HTMLElement>("main")!,
    nav = root.querySelector<HTMLElement>(".site-nav")!,
    play = root.querySelector<HTMLButtonElement>(".nav-play")!;
  // A phone is told to play on a computer before anything else, on every page.
  if (touchVisit.notice) {
    const banner = html(phoneBannerHTML(typeof navigator.share === "function", hasTouch()));
    bindPhoneBanner(banner);
    main.before(banner);
    root.classList.add("phone-visit");
    // He has a mouse after all: the browser didn't say so, or he has just plugged it in.
    const mouse = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || !readInputSupport().pointerLock) return;
      root.removeEventListener("pointermove", mouse);
      if (!touchVisit.notice) return;
      touchVisit.notice = false;
      foundMouse = true;
      banner.remove();
      root.classList.remove("phone-visit");
    };
    root.addEventListener("pointermove", mouse);
  }
  const sound = new LandingSoundscape(!navigator.webdriver);
  play.before(sound.button("nav-sound"));
  sound.listen(root);

  let page: Page | undefined, here: SitePage | undefined;
  const cameBack = () => {
    record = loadRecord(saveStore);
    choices.set({ masteries: savedPicks() });
    if (here) draw(here);
  };
  addEventListener("progress-back", cameBack);

  const putAway = () => {
    page?.stop();
    page = undefined;
    sound.leave();
    root.remove();
    scroller.classList.remove("site-open");
    removeEventListener("popstate", travelled);
    removeEventListener("progress-back", cameBack);
    removeEventListener("scroll", scrolled);
    scrollTo(0, 0);
  };
  const site: Site = {
    choices,
    online,
    params,
    get record() {
      return record;
    },
    set record(next) {
      record = next;
      saveRecord(record, saveStore);
    },
    returning: record.battles > 0 || saveStore.get(saveKeys.loadout) !== null,
    deploy() {
      const c = choices.now;
      void warnIfHeavy(site, c.field, () => {
        firstVisit.play(record);
        site.play(choices.query(params), {
          ...coverCard("Now loading", c.field, c.mode, c.side, c.size),
          first: firstCover(saveStore, c.field, c.mode, c.side),
        });
      });
    },
    play(query, card) {
      if (touchVisit.notice) {
        thisVisit.phone("play", query);
        // The link it offers to send opens this battlefield on the computer.
        const map = query.get("map"),
          mode = query.get("mode");
        if (query.has("play") && map)
          history.replaceState(history.state, "", `${base}?${new URLSearchParams({ map, ...(mode ? { mode } : {}) })}`);
        return phoneDialog(root, () => {
          touchVisit.notice = false;
          query.set(playsAnyway, "1");
          launch(query, card, putAway);
        });
      }
      if (foundMouse) query.set(playsAnyway, "1");
      launch(query, card, putAway);
    },
    go(to, hash) {
      history.pushState(null, "", sitePath(to, base) + (hash ? `#${hash}` : ""));
      turnTo(to, hash);
    },
  };

  const toHash = (hash: string | undefined, smooth: boolean) => {
    const target = hash ? document.getElementById(hash) : null;
    if (target) target.scrollIntoView({ behavior: smooth && !calmMotion() ? "smooth" : "auto", block: "start" });
    else if (!hash) scrollTo({ top: 0, behavior: smooth && !calmMotion() ? "smooth" : "instant" });
  };
  const draw = (to: SitePage) => {
    page?.stop();
    here = to;
    page = pages[to](site);
    main.replaceChildren(page.element);
    root.dataset.page = to;
    document.title = titles[to];
    for (const link of Array.from(root.querySelectorAll<HTMLAnchorElement>("a[data-page]")))
      if (link.dataset.page === to && (to !== "home" || link.dataset.hash)) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    // Each mission has its own way in.
    play.hidden = to === "missions";
    play.textContent = to === "co-op" ? "Make a squad" : to === "pvp" ? "Quick match" : "Play";
    scrolled();
  };
  /** Swaps the page in place, with the browser's own cross-fade where it has one. */
  function turnTo(to: SitePage, hash?: string) {
    if (to === here) return toHash(hash, true);
    const swap = () => {
      draw(to);
      toHash(hash, false);
    };
    const doc = document as Document & { startViewTransition?: (update: () => void) => { finished: Promise<void> } };
    if (doc.startViewTransition && !calmMotion()) void doc.startViewTransition(swap).finished.catch(() => {});
    else swap();
    main.focus({ preventScroll: true });
    countPage(sitePath(to, base), titles[to]);
  }
  const travelled = () => turnTo(sitePage(location.pathname, base), location.hash.slice(1));
  const scrolled = () => nav.classList.toggle("solid", scrollY > 40);
  addEventListener("popstate", travelled);
  addEventListener("scroll", scrolled, { passive: true });

  root.addEventListener("click", (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const link = (e.target as Element).closest?.<HTMLAnchorElement>("a[href]");
    if (!link || link.target === "_blank") return;
    const to = link.dataset.page as SitePage | undefined;
    if (to) {
      e.preventDefault();
      const hash = link.dataset.hash;
      if (to === here) {
        toHash(hash, true);
        history.replaceState(null, "", sitePath(to, base) + (hash ? `#${hash}` : ""));
      } else site.go(to, hash);
    } else if (link.getAttribute("href")!.startsWith("#")) {
      e.preventDefault();
      toHash(link.getAttribute("href")!.slice(1), true);
    }
  });
  /** Where the bar's Play starts the solo battle picked. */
  const playsSolo = () => here === "home" || here === "whats-new";
  play.onclick = () =>
    playsSolo() ? site.deploy() : root.querySelector<HTMLButtonElement>(here === "pvp" ? "#quick-match" : "#raise-squad")?.click();

  // The lobby and the old invite links open on the co-op page, whatever address they came by.
  const first = params.has("coop") || location.hash === "#coop" ? "co-op" : sitePage(location.pathname, base);
  // The co-op, missions and PvP pages carry their facts as plain text for readers without scripts.
  document.querySelector(".static-article")?.remove();
  document.body.append(root);
  draw(first);
  if (location.hash.length > 1) requestAnimationFrame(() => toHash(location.hash.slice(1), false));
  // Then, in quiet moments: the kit screen's code, and the game's files for Deploy.
  const later = () =>
    whenIdle(
      () =>
        void loadKitScreen()
          .catch(() => {})
          .then(
            () =>
              !touchVisit.notice &&
              whenIdle(() => {
                prefetchGame();
                void drawAhead(choices);
                // Play means another battle, or a squad, on the other pages.
                void buildAhead(choices, () => (playsSolo() ? choices.query(params) : undefined), params);
              }, 4000),
          ),
      2500,
    );
  if (document.readyState === "complete") later();
  else addEventListener("load", later, { once: true });
  if (touchVisit.notice) {
    thisVisit.phone("told");
    // The link for his computer, from the warning on the page or the one on Play (src/device-gate.ts).
    root.addEventListener("click", (e) => {
      const at = e.target as Element;
      if (at.closest("[data-send-link], #phone-notice-link")) thisVisit.phone("link");
      else if (at.closest(".phone-try")) thisVisit.phone("try");
    });
  }
  if (import.meta.env.DEV || navigator.webdriver) Object.assign(window, { __site: { choices } });
  return site;
}

const hasTouch = () => readInputSupport().touchPoints > 0;

/** A phone's Deploy: this needs a computer, with the link to take there. */
function phoneDialog(root: HTMLElement, anyway: () => void) {
  const dialog = html(`<div class="site-dialog" role="dialog" aria-modal="true" aria-label="Play on a computer">
    <div class="dialog-scrim" data-close></div><div class="dialog-card">${phoneNoticeHTML(typeof navigator.share === "function", hasTouch(), !hasTouch() || windowsComputer(navigator.userAgent))}<button type="button" class="s-text" data-close>Keep looking around</button></div></div>`);
  root.append(dialog);
  const restore = inertOthers(root, dialog);
  const before = document.activeElement as HTMLElement | null;
  const close = () => {
    restore();
    dialog.remove();
    before?.focus?.({ preventScroll: true });
  };
  dialog.addEventListener("click", (e) => (e.target as Element).closest("[data-close]") && close());
  dialog.addEventListener("keydown", (e) => (e.key === "Escape" ? close() : wrapTab(dialog, e)));
  void bindPhoneNotice(dialog).then(() => {
    close();
    anyway();
  });
  dialog.querySelector<HTMLElement>("#phone-notice-link")!.focus({ preventScroll: true });
}
