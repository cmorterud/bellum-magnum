// The missions page: every co-op mission as a picture with its orders, and a
// button that raises a squad straight into it. The home and co-op pages show
// the same missions smaller (missionsTeaser), each leading to its place here.
//
// A mission shows up by itself once a battlefield lists it (src/site/catalogue.ts)
// and its picture is in public/previews/ (tools/map-previews.mjs).
import { newSquadRoom } from "../coop/squads";
import { missionBriefs, missionOrders, missionRecords, starsHTML } from "../missions/brief";
import type { MissionId } from "../missions/types";
import { sitePath } from "../visit";
import { coverCard } from "./card";
import { fieldInfo, missionPicture, missions, type Mission } from "./catalogue";
import { deployQuery } from "./choices";
import { difficultyTiles, step } from "./controls";
import { escapeHTML, html, type Page, Stops } from "./dom";
import { squadQuery } from "./launch";
import { coopEndpoint } from "./online";
import type { Site } from "./site";

const base = import.meta.env.BASE_URL;
/** A mission's place on the page, for links to it. */
const anchor = (id: MissionId) => `mission-${id}`;
const place = ({ field }: Mission) => `${field.name} · ${fieldInfo(field).setting}`;
const picture = (id: MissionId) => `<img src="${missionPicture(id)}" alt="" width="960" height="540" decoding="async">`;

function missionCard(site: Site, mission: Mission) {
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
      <details><summary>Read the orders</summary>${missionOrders(id)}</details>
      <div class="mission-go">${online ? `<button type="button" class="s-button gold" data-raise="${id}">Raise a squad</button>` : ""}<button type="button" class="${online ? "s-text" : "s-button gold"}" data-alone="${id}">Play alone</button></div>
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
        coverCard("Raising your squad at", field, mode.id, mode.mission.side),
      ),
    );
  card
    .querySelector<HTMLButtonElement>("[data-alone]")!
    .addEventListener("click", () =>
      site.play(
        deployQuery({ ...site.choices.now, field, mode: mode.id, side: mode.mission.side }, site.params),
        coverCard("Setting out at", field, mode.id, mode.mission.side),
      ),
    );
  return card;
}

/** The missions as a row of pictures, on the home and co-op pages. */
export const missionsTeaser = () =>
  html(`<section class="s-section" id="missions" aria-labelledby="missions-title">
    <div class="landing-section-head"><div class="eyebrow">CO-OP MISSIONS</div><h2 id="missions-title">One squad, one job</h2><p>Short missions for one to four players, over in a few minutes when they go well.</p></div>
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
      <div><div class="eyebrow">Co-op missions · one to four players</div><h1 id="missions-page-title">One squad, one job</h1>
      <p class="hero-pitch">Pick a mission and your squad forms at once, with a link to send your friends. Each takes a few minutes, and beating it on each level earns a star.</p></div>
      <div class="missions-setup"></div>
    </section>
    <section class="s-section mission-cards" aria-label="Missions"></section>
    <section class="s-section" aria-labelledby="mission-rules-title"><div class="landing-section-head"><h2 id="mission-rules-title">What to expect</h2></div>
      <ol class="steps"><li><b>Get in</b><p>Raise a squad and send its link. Alone is fine too: every mission can be done by one player.</p></li><li><b>Stay together</b><p>Nobody replaces the fallen. A downed player waits for a friend's bandage, and anyone lost is back when the next job is done.</p></li><li><b>Go again</b><p>Three levels, three stars, and your best time for each, kept in this browser.</p></li></ol>
      <p class="missions-more">Want a full battle instead? <a data-page="co-op" href="${sitePath("co-op", base)}">Take a squad to any battlefield</a>.</p></section>
  </div>`);
  const listed = html(
    `<label class="switch"><input type="checkbox"><span class="switch-track" aria-hidden="true"></span><span><b>Open squad</b><small>Listed on the co-op page, so anyone can fill a place</small></span></label>`,
  );
  const box = listed.querySelector("input")!;
  box.checked = site.choices.now.open;
  box.onchange = () => site.choices.set({ open: box.checked });
  const setup = step("How hard", difficultyTiles(site.choices, stops, "mission-difficulty"));
  if (coopEndpoint()) setup.append(listed);
  element.querySelector(".missions-setup")!.append(setup);
  element.querySelector(".mission-cards")!.append(...missions.map((m) => missionCard(site, m)));
  return { element, stop: () => stops.run() };
}
