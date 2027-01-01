// The missions page: every co-op mission as a picture with its orders, and a
// button that raises a squad straight into it. The home and co-op pages show
// the same missions smaller (missionsTeaser), each leading to its place here.
//
// A mission shows up by itself once a battlefield lists it (src/site/catalogue.ts)
// and its picture is in public/previews/ (tools/map-previews.mjs).
import { flashWarningHTML } from "../flash-warning";
import { difficultyNames, newSquadRoom, pickSquad } from "../coop/squads";
import { missionBriefs, missionOrders, missionRecords, starsHTML } from "../missions/brief";
import type { MissionId } from "../missions/types";
import { sitePath } from "../visit";
import { coverCard } from "./card";
import { fieldInfo, missionPicture, missions, type Mission } from "./catalogue";
import { deployQuery } from "./choices";
import { difficultyTiles, step } from "./controls";
import { escapeHTML, html, type Page, Stops } from "./dom";
import { squadQuery } from "./launch";
import { coopEndpoint, type Front } from "./online";
import { warnIfHeavy } from "./heavy-warning";
import type { Site } from "./site";

const base = import.meta.env.BASE_URL;
/** A mission's place on the page, for links to it. */
const anchor = (id: MissionId) => `mission-${id}`;
const place = ({ field }: Mission) => `${field.name} · ${fieldInfo(field).setting}`;
const picture = (id: MissionId) => `<img src="${missionPicture(id)}" alt="" width="960" height="540" decoding="async">`;

function missionCard(site: Site, stops: Stops, mission: Mission) {
  const { id, field, mode } = mission,
    brief = missionBriefs[id],
    online = !!coopEndpoint();
  const card = html(`<article class="mission-card" id="${anchor(id)}" aria-labelledby="${anchor(id)}-name">
    <div class="mission-picture">${picture(id)}</div>
    <div class="mission-words">
      <small>${escapeHTML(place(mission))}</small>
      <h2 id="${anchor(id)}-name">${escapeHTML(brief.name)}</h2>
      <p>${escapeHTML(brief.line)}</p>
      ${starsHTML(missionRecords()[id])}
      <details><summary>How to play it</summary>${missionOrders(id)}</details>
      <div class="mission-go">${online ? `<button type="button" class="s-button gold" data-raise="${id}">Play with friends</button><button type="button" class="s-button" data-anyone="${id}"><b>Play with anyone</b><small></small></button>` : ""}<button type="button" class="${online ? "s-text" : "s-button gold"}" data-alone="${id}">Play alone</button></div>
    </div>
  </article>`);
  card
    .querySelector<HTMLButtonElement>("[data-raise]")
    ?.addEventListener("click", () =>
      site.play(
        squadQuery(
          { room: newSquadRoom(), field, side: mode.mission.side, mode: mode.id, difficulty: site.choices.now.difficulty },
          site.params,
        ),
        coverCard("Making your squad at", field, mode.id, mode.mission.side),
      ),
    );
  const anyone = card.querySelector<HTMLButtonElement>("[data-anyone]");
  if (anyone) {
    const level = () => site.choices.now.difficulty;
    let front: Front | undefined;
    const say = () => {
      const squad = pickSquad(front?.squads ?? [], field.id, level());
      anyone.querySelector("small")!.textContent = squad
        ? `${squad.players} waiting for you on ${difficultyNames[squad.difficulty ?? "regular"]}`
        : "Others can join you";
    };
    stops.add(site.online.watch((now) => ((front = now), say())));
    stops.add(site.choices.listen(say));
    anyone.addEventListener("click", async () => {
      anyone.disabled = true;
      const squad = await site.online.squadOn(field.id, level());
      if (!card.isConnected) return;
      anyone.disabled = false;
      site.play(
        squadQuery(
          {
            room: squad?.room ?? newSquadRoom(),
            field,
            side: mode.mission.side,
            mode: mode.id,
            difficulty: squad?.difficulty ?? level(),
            anyone: !squad,
          },
          site.params,
        ),
        coverCard(squad ? "Joining a squad at" : "Making your squad at", field, mode.id, mode.mission.side),
      );
    });
  }
  card
    .querySelector<HTMLButtonElement>("[data-alone]")!
    .addEventListener("click", () =>
      warnIfHeavy(site, field, () =>
        site.play(
          deployQuery({ ...site.choices.now, field, mode: mode.id, side: mode.mission.side }, site.params),
          coverCard("Starting at", field, mode.id, mode.mission.side),
        ),
      ),
    );
  return card;
}

/** The missions as a row of pictures, on the home and co-op pages. */
export const missionsTeaser = () =>
  html(`<section class="s-section" id="missions" aria-labelledby="missions-title">
    <div class="landing-section-head"><div class="eyebrow">CO-OP MISSIONS</div><h2 id="missions-title">Short missions</h2><p>For 1 to 4 players. Each takes a few minutes.</p></div>
    <div class="mission-row">${missions
      .map(
        ({ id }) =>
          `<a class="mission-link" data-page="missions" data-hash="${anchor(id)}" href="${sitePath("missions", base)}#${anchor(id)}">${picture(id).replace("<img", `<img loading="lazy"`)}<b>${escapeHTML(missionBriefs[id].name)}</b><span>${escapeHTML(missionBriefs[id].line)}</span></a>`,
      )
      .join("")}</div></section>`);

export function missionsPage(site: Site): Page {
  const stops = new Stops();
  const element = html(`<div class="s-page missions">
    <section class="s-section missions-head" aria-labelledby="missions-page-title">
      <div><div class="eyebrow">Co-op missions · 1 to 4 players</div><h1 id="missions-page-title">Pick a mission</h1>
      <p class="hero-pitch">Short missions for 1 to 4 players.</p>${flashWarningHTML}</div>
      <div class="missions-setup"></div>
    </section>
    <section class="s-section mission-cards" aria-label="Missions"></section>
    <section class="s-section" aria-labelledby="mission-rules-title"><div class="landing-section-head"><h2 id="mission-rules-title">How it works</h2></div>
      <ol class="steps"><li><b>Start</b><p>Play alone, or send friends a link.</p></li><li><b>Stay together</b><p>If a friend goes down, save them. If you're out, you come back after the next job.</p></li><li><b>Earn stars</b><p>Win on Easy, Normal and Hard for three stars.</p></li></ol>
      <p class="missions-more">Want a big battle instead? <a data-page="co-op" href="${sitePath("co-op", base)}">Play co-op on any map</a>.</p></section>
  </div>`);
  const listed = html(
    `<label class="switch"><input type="checkbox"><span class="switch-track" aria-hidden="true"></span><span><b>Let anyone join</b><small>Not only people with the link</small></span></label>`,
  );
  const box = listed.querySelector("input")!;
  box.checked = site.choices.now.open;
  box.onchange = () => site.choices.set({ open: box.checked });
  const setup = step("How hard", difficultyTiles(site.choices, stops, "mission-difficulty"));
  if (coopEndpoint()) setup.append(listed);
  element.querySelector(".missions-setup")!.append(setup);
  element.querySelector(".mission-cards")!.append(...missions.map((m) => missionCard(site, stops, m)));
  return { element, stop: () => stops.run() };
}
