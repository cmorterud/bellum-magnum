// What's new: the latest changes day by day, and a way to say that something
// is wrong. What people write goes where the answers after a battle go
// (src/survey.ts, worker/survey.ts), with no battle named.
import { countEvent, eventName } from "../analytics";
import { buildVersionLabel } from "../build-version";
import { countDiscord, discordLink } from "../discord";
import { cleanAnswer, longestAnswer, saysSomething, type SurveyAnswer, surveyPath } from "../survey";
import { sitePath } from "../visit";
import { builtNews, byDay, dayName, isFresh, nearDay, type NewLine } from "../whats-new";
import { escapeHTML, html, type Page } from "./dom";
import type { Site } from "./site";

const base = import.meta.env.BASE_URL;
const contact = "contact@bellummagnum.com";
const lines = (of: NewLine[]) =>
  `<ul>${of.map((l) => `<li>${escapeHTML(l.text)}${l.asked ? ` <span class="news-asked">A player asked for this</span>` : ""}</li>`).join("")}</ul>`;

/** The latest days on the home page; nothing once they are old. */
export function newsSection() {
  const news = builtNews();
  if (!news.length || !isFresh(news[0].date)) return;
  return html(`<section class="s-section" id="news" aria-labelledby="news-title"><div class="landing-section-head"><div class="eyebrow">NEWS</div><h2 id="news-title">What's new</h2><p>The game changes most days. These are the latest updates.</p></div>
    <div class="news-cards">${byDay(news)
      .slice(0, 3)
      .map(
        (day) => `<article class="news-card"><h3>${nearDay(day.date) ?? dayName(day.date)}</h3>${lines(day.lines.slice(0, 4))}</article>`,
      )
      .join("")}</div>
    <a class="s-text" data-page="whats-new" href="${sitePath("whats-new", base)}">See everything new, or tell us what's wrong</a></section>`);
}

function tellForm(endpoint: string) {
  const form = html<HTMLFormElement>(`<form class="tell-form">
    <label for="tell-text">What went wrong, or what would you change?</label>
    <textarea id="tell-text" rows="4" maxlength="${longestAnswer}" aria-describedby="tell-note" placeholder="For example: I got stuck in a wall on Ypres"></textarea>
    <button type="submit" class="s-button">Send</button>
    <small id="tell-note">Only the developer reads it. Please leave out names and contact details. <a href="${base}privacy/#survey">Privacy</a></small>
    <p class="tell-status" role="status"></p>
  </form>`);
  const text = form.querySelector("textarea")!,
    send = form.querySelector("button")!,
    status = form.querySelector<HTMLElement>(".tell-status")!;
  form.onsubmit = async (e) => {
    e.preventDefault();
    const report: SurveyAnswer = {
      v: 1,
      text: cleanAnswer(text.value),
      map: "",
      mode: "website-report",
      result: "",
      build: (buildVersionLabel() || "dev").slice(0, 64),
    };
    if (!saysSomething(report.text)) {
      status.textContent = "Write a word or two first.";
      return text.focus();
    }
    send.disabled = true;
    status.textContent = "Sending…";
    try {
      const reply = await fetch(new URL(surveyPath, endpoint), {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(report),
        signal: AbortSignal.timeout(8000),
      });
      if (!reply.ok) throw Error(String(reply.status));
      countEvent(eventName("report", "sent"));
      text.value = "";
      status.textContent = "Thank you. The developer will read it.";
    } catch {
      status.textContent = "That didn't go through. You can try again, or send an email.";
    }
    send.disabled = false;
  };
  return form;
}

export function whatsNewPage(site: Site): Page {
  const discord = discordLink("talk to us on Discord");
  const element = html(`<div class="s-page whats-new">
    <section class="s-section news-page" aria-labelledby="whats-new-title">
      <div class="news-days"><h1 id="whats-new-title">What's new</h1>
        <p class="hero-pitch">The latest changes to the game. <a class="tell-jump" href="#tell">Something wrong? Tell us</a></p>
        ${byDay(builtNews())
          .map((day) => {
            const near = nearDay(day.date);
            return `<section class="news-day"><h2>${dayName(day.date)}${near ? ` <small>${near}</small>` : ""}</h2>${lines(day.lines)}</section>`;
          })
          .join("")}
        <p class="news-more"><a href="https://github.com/cmorterud/bellum-magnum/commits/main" rel="noopener">See every change to the code on GitHub</a></p></div>
      <aside class="tell" id="tell" aria-labelledby="tell-title"><h2 id="tell-title">Something wrong? Tell us</h2>
        <p>One developer makes this game and reads every message.</p>
        <p class="tell-mail">Want an answer? Email <a href="mailto:${contact}">${contact}</a>.</p>${discord && `<p class="tell-mail">Or ${discord}, where other players are too.</p>`}</aside>
    </section>
  </div>`);
  if (site.online.endpoint) element.querySelector(".tell-mail")!.before(tellForm(site.online.endpoint));
  countDiscord(element, "site");
  return { element, stop() {} };
}
