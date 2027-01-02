// Home: what the game is, and the three ways to play it. Solo comes first: it
// runs best and is always full. Online is pointed to only while people are there.
import wordmarkURL from "../../docs/brand/wordmark-light.svg?url";
import { armiesHTML, armyFor, startArmies } from "../armies";
import { takeAboutGame } from "../about-game";
import { flashWarningHTML } from "../flash-warning";
import { recordCard } from "../career-ui";
import { warDate, warDayFor } from "../great-war-calendar";
import { toggleKit } from "../kit-unlocks";
import { featureRowsHTML, startFeatureRows } from "../landing-clips";
import { namePickerHTML } from "../name-picker";
import { isNameSeed, playerNameLine } from "../soldier-name";
import { publicAsset } from "../public-assets";
import { sitePath } from "../visit";
import { runWarOffice, warOfficeHTML } from "../war-office-board";
import { TallyClient } from "../war-tally";
import { trainingDone } from "../onboarding";
import { saveStore } from "../save-store";
import { builtNews, updated } from "../whats-new";
import { armyOf, classMatters, fieldById, forces, kitNames, modeOf } from "./catalogue";
import { html, type Page, Stops, escapeHTML } from "./dom";
import { filmReel } from "./film";
import { company, onlineNow, playersNow, squadsNow } from "./online";
import { missionsTeaser } from "./missions-page";
import type { Site } from "./site";
import { newsSection } from "./whats-new-page";
import { showInWarRoom, soloSection } from "./solo";

const base = import.meta.env.BASE_URL;
export const pitch = "A free WW1 shooter. Huge battles, right in your browser.";

function hero(site: Site, stops: Stops) {
  const { choices, online } = site;
  const trained = trainingDone(saveStore);
  const box = html(`<section class="s-hero home-hero">
    <div class="hero-words">
      <h1 class="hero-wordmark"><img src="${wordmarkURL}" alt="Bellum Magnum" width="1413" height="234"></h1>
      <p class="hero-pitch">${pitch}</p>
      <div class="hero-go"><button type="button" class="s-button deploy" id="hero-deploy"><b></b><small></small></button>
        <a class="s-text" href="${base}?map=training">${trained ? "Training" : "New? Learn to play in 8 minutes"}</a></div>
      ${flashWarningHTML}
      <p class="hero-online" role="status" hidden><span></span> <a data-page="pvp" href="${sitePath("pvp", base)}">Join them</a></p>
      ${latestChange()}
    </div>
    <div class="doors" role="group" aria-label="Three ways to play">
      <a class="door solo-door" href="#solo"><span class="door-picture" style="background-image:url('${publicAsset("previews/spring-offensive.jpg")}')"></span><span class="door-words"><small>You and the bots</small><b>Solo</b><span>Pick a map and play.</span><i>Choose a map</i></span></a>
      <a class="door coop-door" data-page="co-op" href="${sitePath("co-op", base)}"><span class="door-picture" style="background-image:url('${publicAsset("clips/wounded.jpg")}')"></span><span class="door-words"><small>Up to 4 players</small><b>Co-op</b><span>Send a link. Fight on the same side.</span><i data-now="squads">Play with friends</i></span></a>
      <a class="door pvp-door" data-page="pvp" href="${sitePath("pvp", base)}"><span class="door-picture" style="background-image:url('${publicAsset("clips/gas.jpg")}')"></span><span class="door-words"><small>Up to 32 players</small><b>PvP</b><span>Real players on both sides. Bots fill the empty places.</span><i data-now="players">Find a battle</i></span></a>
    </div>
  </section>`);
  box.prepend(filmReel(["charge", "zerohour", "tanks", "gas", "collapse", "rain"], stops));
  const deploy = box.querySelector<HTMLButtonElement>("#hero-deploy")!;
  const say = () => {
    const { field, mode, kit, size } = choices.now;
    deploy.querySelector("b")!.textContent =
      site.returning && classMatters(field, mode, true) ? `Play as ${kitNames[kit].name.toLowerCase()}` : "Play now";
    deploy.querySelector("small")!.textContent = `${field.name} · ${forces(modeOf(field, mode), size)}`;
  };
  say();
  stops.add(choices.listen(say));
  deploy.onclick = () => site.deploy();
  const now = box.querySelector<HTMLElement>(".hero-online")!,
    join = now.querySelector("a")!;
  if (online.endpoint)
    stops.add(
      online.watch((front) => {
        if (front.state !== "live") return;
        const text = onlineNow(front),
          { page } = company(front);
        now.hidden = !text;
        if (now.firstElementChild!.textContent !== text) now.firstElementChild!.textContent = text;
        join.dataset.page = page;
        join.href = sitePath(page, base) + (page === "co-op" ? "#squads" : "");
        if (page === "co-op") join.dataset.hash = "squads";
        else delete join.dataset.hash;
        box.querySelector('[data-now="squads"]')!.textContent = squadsNow(front);
        box.querySelector('[data-now="players"]')!.textContent = playersNow(front, "Find a battle");
      }),
    );
  return box;
}

function head(eyebrow: string, title: string, lead: string, id: string) {
  return `<div class="landing-section-head"><div class="eyebrow">${eyebrow}</div><h2 id="${id}">${escapeHTML(title)}</h2>${lead ? `<p>${lead}</p>` : ""}</div>`;
}

/** The War Office's communiqué: the day in the Great War, and the tally of this war. */
function frontSection(site: Site) {
  const { day, when } = warDayFor(new Date());
  const field = fieldById(day.map);
  const box =
    html(`<section class="s-section" id="front" aria-labelledby="front-title">${head("THE WAR SO FAR", "Every battle, by every player", "What everyone has done so far, and what happened on this day in WW1.", "front-title")}
    <article class="communique" aria-label="War Office communiqué"><div class="communique-head"><div class="communique-crest">WAR OFFICE</div><div class="communique-title">COMMUNIQUÉ</div><div class="communique-date">${new Date().toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</div></div>
    <div class="communique-body"><div class="communique-day"><div class="eyebrow">${when === "today" ? "ON THIS DAY IN WW1" : when === "season" ? "THIS SEASON IN WW1" : "FROM THE CALENDAR OF WW1"}</div><h3>${escapeHTML(warDate(day))}</h3><p>${escapeHTML(day.text)}</p>${field ? `<button type="button" class="communique-go">Play ${escapeHTML(field.name)}</button>` : ""}</div>${warOfficeHTML()}</div></article></section>`);
  const go = box.querySelector<HTMLButtonElement>(".communique-go");
  if (go) go.onclick = () => showInWarRoom(site, day.map);
  return box;
}

/** The soldier's record, his name and the kit he has earned. */
function serviceSection(site: Site, stops: Stops) {
  const box =
    html(`<section class="s-section" id="service" aria-labelledby="service-title">${head("YOUR RECORD", "Your progress", "Saved in this browser. No account needed.", "service-title")}<div class="service-card"></div>
    <div class="soldier-name"><button type="button" class="name-change" data-name-change aria-expanded="false" aria-controls="name-picker">Change your soldier's name</button><div id="name-picker" class="name-picker" hidden></div></div></section>`);
  const army = () => armyOf(site.choices.now.field, "blue"),
    card = box.querySelector(".service-card")!,
    picker = box.querySelector<HTMLElement>("#name-picker")!,
    change = box.querySelector<HTMLButtonElement>("[data-name-change]")!;
  const paint = () => (card.innerHTML = recordCard(site.record, army(), true, site.record.name));
  paint();
  stops.add(
    site.choices.listen((changed) => {
      if (!changed.has("field")) return;
      paint();
      for (const b of Array.from(picker.querySelectorAll<HTMLElement>("[data-name-seed]")))
        b.textContent = playerNameLine(Number(b.dataset.nameSeed), army());
    }),
  );
  box.addEventListener("click", (e) => {
    const button = (e.target as Element).closest<HTMLButtonElement>("button");
    if (!button) return;
    if (button === change) {
      picker.hidden = !picker.hidden;
      change.setAttribute("aria-expanded", String(!picker.hidden));
      if (!picker.hidden) picker.innerHTML = namePickerHTML(site.record.name, army());
    } else if (button.hasAttribute("data-name-more")) {
      picker.innerHTML = namePickerHTML(site.record.name, army());
      picker.querySelector<HTMLButtonElement>("[data-name-more]")?.focus();
    } else if (button.dataset.nameSeed) {
      const seed = Number(button.dataset.nameSeed);
      if (!isNameSeed(seed)) return;
      site.record = { ...site.record, name: seed };
      for (const b of Array.from(picker.querySelectorAll<HTMLElement>("[data-name-seed]"))) {
        b.classList.toggle("chosen", b === button);
        b.setAttribute("aria-pressed", String(b === button));
      }
      paint();
    } else if (button.dataset.kit) {
      site.record = toggleKit(site.record, button.dataset.kit);
      paint();
    }
  });
  return box;
}

/** Beside Play: when the game last changed, and what. The date goes when it is old. */
function latestChange() {
  const [latest] = builtNews();
  if (!latest) return "";
  return `<p class="hero-new"><b>${updated(latest.date) ?? "New"}:</b> ${escapeHTML(latest.text)} <a data-page="whats-new" href="${sitePath("whats-new", base)}">See what's new</a></p>`;
}

/** The page's own article (index.html). A visit that began on another page fetches it from there. */
function aboutSection() {
  const box = html(
    `<section class="s-section" id="about" aria-labelledby="about-title" hidden>${head("ABOUT THE GAME", "About", "", "about-title")}<div class="landing-about-text"></div></section>`,
  );
  const fill = ({ title, body }: { title: string; body: string }) => {
    if (!body) return;
    box.querySelector("h2")!.textContent = title;
    box.querySelector(".landing-about-text")!.innerHTML = body;
    box.hidden = false;
  };
  const own = takeAboutGame();
  if (own.body) fill(own);
  else
    void fetch(base)
      .then((r) => r.text())
      .then((text) => fill(takeAboutGame(new DOMParser().parseFromString(text, "text/html"))))
      .catch(() => {});
  return box;
}

export function homePage(site: Site): Page {
  const stops = new Stops();
  const element = html(`<div class="s-page home"></div>`);
  const clips = html(featureRowsHTML()),
    armies = html(armiesHTML(armyFor(site.choices.now.field, site.choices.now.side)));
  for (const section of [clips, armies]) section.classList.add("s-section");
  element.append(
    hero(site, stops),
    soloSection(site, stops),
    missionsTeaser(),
    clips,
    armies,
    frontSection(site),
    serviceSection(site, stops),
  );
  const news = newsSection();
  if (news) element.append(news);
  element.append(aboutSection());
  // The address keeps up with the battlefield, so the page can be shared or refreshed as it stands.
  stops.add(
    site.choices.listen((changed) => {
      if (!changed.has("field") && !changed.has("mode")) return;
      const { field, mode } = site.choices.now,
        query = new URLSearchParams(site.params);
      query.set("map", field.id);
      if (mode === "default") query.delete("mode");
      else query.set("mode", mode);
      try {
        history.replaceState(history.state, "", `${base}?${query}${location.hash}`);
      } catch {
        /* some browsers limit how often; the next change catches up */
      }
    }),
  );
  // These watch the page they are in, so they start once it is there.
  requestAnimationFrame(() => {
    if (!element.isConnected) return;
    startFeatureRows(element);
    startArmies(element);
    if (site.online.allowed) runWarOffice(element, new TallyClient(site.online.endpoint));
  });
  return { element, stop: () => stops.run() };
}
