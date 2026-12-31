import { mapCards } from "../src/maps/cards";
import { saveKeys } from "../src/save-store";
import { stillPlayingMs } from "../src/playing-now";

// The owner's page at /health/playing: who is in a battle now and today's count.
// Served by the Worker, not built with the site, so nobody gets even the
// page without signing in (worker/owner-only.ts).
const names = Object.fromEntries(mapCards.map((card) => [card.id, card.name]));

const style = `
:root { color-scheme: dark; --bg: #202c2c; --panel: #152424; --line: #d3dfd333; --text: #edf0e7; --muted: #b8c4c0; --gold: #efd07b; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 17px/1.5 Inter, Arial, sans-serif; }
main { max-width: 640px; margin: 0 auto; padding: 28px 18px 64px; }
h1 { font-size: 17px; font-weight: 600; color: var(--muted); margin: 0; }
#count { font-size: clamp(34px, 9vw, 52px); line-height: 1.1; font-weight: 700; margin: 6px 0 4px; }
#count.some { color: var(--gold); }
h2 { font-size: 20px; margin: 36px 0 8px; }
p { margin: 0; color: var(--muted); }
p + p { margin-top: 10px; }
label { display: inline-block; padding: 6px 0; color: var(--text); }
input { width: 18px; height: 18px; margin: 0 8px 0 0; vertical-align: -3px; accent-color: var(--gold); }
ul { list-style: none; margin: 18px 0 0; padding: 0; }
li, tr { border-top: 1px solid var(--line); }
li { display: flex; justify-content: space-between; gap: 16px; padding: 12px 0; }
li span, td + td, th + th { font-variant-numeric: tabular-nums; }
li span { color: var(--muted); text-align: right; }
table { width: 100%; border-collapse: collapse; margin-top: 12px; }
th, td { text-align: left; padding: 10px 0; font-weight: 400; }
th { color: var(--muted); font-size: 15px; }
td + td, th + th { text-align: right; width: 5.5em; }
#problem { margin-top: 18px; padding: 12px 14px; background: var(--panel); color: var(--text); }
a { color: var(--gold); }
[hidden] { display: none !important; }`;

// Runs in the browser. Everything from the server goes in as text, never as HTML.
const script = `
const names = ${JSON.stringify(names).replaceAll("<", "\\u003c")};
const kinds = { alone: "playing alone", practice: "in training", coop: "in co-op", public: "in a public battle" };
const el = (id) => document.getElementById(id);
const make = (tag, text) => Object.assign(document.createElement(tag), { textContent: text });
const place = (id) => names[id] ?? id;
const plural = (n, one, many) => n + " " + (n === 1 ? one : many);
const ago = (ms) => {
  const minutes = Math.max(0, Math.floor(ms / 60000));
  if (minutes < 1) return "less than a minute";
  if (minutes < 60) return plural(minutes, "minute", "minutes");
  return plural(Math.floor(minutes / 60), "hour", "hours");
};
function show({ at, now, today, last }) {
  el("count").textContent = now.length ? plural(now.length, "person", "people") : "Nobody";
  el("count").className = now.length ? "some" : "";
  document.title = (now.length ? "(" + now.length + ") " : "") + "Playing now";
  el("last").textContent = now.length ? "" : last ? "Someone last played " + ago(at - last) + " ago." : "Nobody has played in the last two days.";
  el("people").replaceChildren(...now.map((p) => {
    const row = document.createElement("li");
    row.append(make("b", place(p.map)), make("span", kinds[p.kind] + ", " + ago(at - p.since)));
    return row;
  }));
  el("today").textContent = plural(today.people, "person", "people") + " played, " + plural(today.battles, "battle", "battles") + " started.";
  el("maps").hidden = !today.maps.length;
  el("rows").replaceChildren(...today.maps.map((m) => {
    const row = document.createElement("tr");
    row.append(make("td", place(m.map)), make("td", m.people), make("td", m.battles));
    return row;
  }));
}
// The private link's key, when there is one, goes along with every question.
const ask = (path, more, method = "GET") => fetch(path + "?" + new URLSearchParams([...new URLSearchParams(location.search), ...Object.entries(more)]), { method, cache: "no-store", redirect: "manual" }).then((reply) => {
  // Sent to the sign-in page: the sign-in ran out, so go there.
  if (reply.type === "opaqueredirect") location.reload();
  if (!reply.ok) throw Error(reply.status);
  return reply;
});
let asking = false;
async function look() {
  if (asking || document.hidden) return;
  asking = true;
  try {
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    const reply = await ask("/health/playing/data", { since: midnight.getTime() });
    show(await reply.json());
    el("problem").hidden = true;
  } catch {
    el("problem").hidden = false;
  } finally {
    asking = false;
  }
}
el("health").href = "/health" + location.search;
const mine = el("mine"), key = ${JSON.stringify(saveKeys.uncounted)};
try {
  mine.checked = localStorage.getItem(key) === "1";
  mine.addEventListener("change", () => (mine.checked ? localStorage.setItem(key, "1") : localStorage.removeItem(key)));
} catch {
  mine.disabled = true;
}
look();
setInterval(look, 15000);
document.addEventListener("visibilitychange", look);`;

export function playingPage(): Response {
  const nonce = crypto.randomUUID();
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Playing now</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style nonce="${nonce}">${style}</style>
</head>
<body>
<main>
<h1>Playing Bellum Magnum now</h1>
<div id="count" aria-live="polite">…</div>
<p id="last"></p>
<p id="problem" hidden>The count can't be reached. These numbers may be old.</p>
<ul id="people"></ul>
<h2>Today</h2>
<p id="today"></p>
<table id="maps" hidden><thead><tr><th>Map</th><th>People</th><th>Battles</th></tr></thead><tbody id="rows"></tbody></table>
<h2>How this counts</h2>
<p><label><input type="checkbox" id="mine"> Leave this browser out, so my own play isn't counted or emailed to me</label></p>
<p>Someone who pauses or closes the game drops off within ${Math.ceil(stillPlayingMs / 60_000)} minutes. A second tab or a later visit counts as another person. Training counts as people, not battles.</p>
<p><a id="health" href="/health">How the game is doing</a></p>
</main>
<script nonce="${nonce}">${script}</script>
</body>
</html>`;
  return new Response(html, {
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
      "X-Robots-Tag": "noindex",
      "X-Content-Type-Options": "nosniff",
      "Referrer-Policy": "no-referrer",
      "Content-Security-Policy": `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}
