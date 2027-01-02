// The shared front on the solo section's map (src/shared-front.ts): what moved
// since the visitor last looked, today's big push and his own week above it,
// the line where it stands on it, and the week so far below. It is fetched
// once the page is up; with the server out of reach the map stays as it was.
import "../front.css";
import { eastFrontSVG, frontLegend, platesSVG, westFrontSVG } from "../front-map";
import { openFront } from "../front-client";
import { partOf, teamSide } from "../front-place";
import { lookedAt, ownWeek } from "../front-record";
import { news, ownWords, pushWords, weekResult, weekSoFar, worthWords, type Seen, type Words } from "../front-words";
import { weekStarts, type FrontReply } from "../shared-front";
import { fields, sideIn } from "./catalogue";
import { calmMotion, escapeHTML, html, type Stops } from "./dom";
import type { Site } from "./site";

/** How often a page left open asks again. */
const againMs = 2 * 60_000;
const card = (eyebrow: string, { title, text }: Words, more = "") =>
  `<article class="front-card"><div class="eyebrow">${eyebrow}</div><h3>${escapeHTML(title)}</h3><p>${escapeHTML(text)}</p>${more}</article>`;
const monday = (week: number) => new Date(weekStarts(week)).toLocaleDateString("en-GB", { day: "numeric", month: "long", timeZone: "UTC" });

export async function showFront(kind: "live" | "demo", endpoint: string | undefined, section: HTMLElement, site: Site, stops: Stops) {
  const source = await openFront(kind, endpoint),
    sheet = section.querySelector<SVGSVGElement>(".fronts-svg")!,
    cards = html(`<div class="front-cards" role="group" aria-label="The shared front"></div>`),
    foot = html(`<div class="front-week"></div>`),
    worth = html(`<p class="front-worth"></p>`),
    plates = document.createElementNS("http://www.w3.org/2000/svg", "g");
  let reply: FrontReply | undefined, before: Seen | undefined;
  plates.setAttribute("class", "fm-plates");

  const sayWorth = () => {
    const { field, mode, side } = site.choices.now,
      part = partOf(field),
      own = teamSide(field, sideIn(field, mode, side));
    worth.textContent = reply && part && own ? worthWords(reply, part, own) : "";
  };
  const draw = (now: FrontReply) => {
    const first = !reply,
      at = now.at;
    reply = now;
    before = first ? lookedAt(now) : before;
    // The biggest of its maps, in the website's order.
    const own = ownWeek(now.week),
      pushField = fields.find((f) => partOf(f) === now.push);
    cards.innerHTML =
      card(before ? "Since you last looked" : "The shared front", news(now, before)) +
      card(
        "Today's big push",
        pushWords(now, at),
        pushField ? `<button type="button" class="front-go" data-field="${pushField.id}">Pick ${escapeHTML(pushField.name)}</button>` : "",
      ) +
      (own.wins ? card("Your week", ownWords(own)) : "");
    sheet.querySelector(".fm-line")!.innerHTML = westFrontSVG(now.line);
    sheet.querySelector(".fm-east")!.innerHTML = eastFrontSVG(now.line);
    plates.innerHTML = platesSVG(now);
    const words = frontLegend(at);
    for (const [name, text] of Object.entries(words)) sheet.querySelector(`[data-legend="${name}"]`)!.textContent = text;
    foot.innerHTML =
      `<p>${escapeHTML(weekSoFar(now, at))}</p>` +
      (now.past.length
        ? `<details><summary>Past weeks</summary><ul>${now.past.map((w) => `<li><b>${monday(w.week)}:</b> ${escapeHTML(weekResult(w))}</li>`).join("")}</ul></details>`
        : "");
    sayWorth();
    if (!first) return;
    section.querySelector(".fm-pins")!.before(plates);
    section.querySelector(".solo-map")!.before(cards);
    section.querySelector(".fronts-sheet")!.after(foot);
    section.querySelector(".fronts-dossier-body")!.append(worth);
    section.querySelector(".fronts")!.classList.add("moving", ...(calmMotion() ? [] : ["fresh"]));
  };
  const ask = async () => {
    const now = await source.read();
    if (now && section.isConnected) draw(now);
  };
  cards.addEventListener("click", (e) => {
    const field = (e.target as Element).closest<HTMLElement>("[data-field]")?.dataset.field;
    if (field) site.choices.set({ field });
  });
  stops.add(site.choices.listen(sayWorth));
  const timer = setInterval(() => document.visibilityState === "visible" && void ask(), againMs);
  stops.add(() => clearInterval(timer));
  await ask();
}
