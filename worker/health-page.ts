import { mapCards } from "../src/maps/cards";
import { saveKeys } from "../src/save-store";
import { surveyQuestion } from "../src/survey";
import { tellingSeconds } from "./battle-stories";
import { linkDays } from "./health-queries";
import { inBackground } from "../src/visit-events";
import { patientSeconds } from "./health-report";
import { websiteReport } from "./survey-mail";

// The owner's page at /health: how many people play, what happens in their
// visits, how the game loads and runs for them, and every error reported.
// Served by the Worker like /health/playing, so nobody gets even the page without
// signing in (worker/owner-only.ts). docs/HEALTH.md says what each part means.
const names = Object.fromEntries(mapCards.map((card) => [card.id, card.name]));
/** When the game first sent visits (src/visits.ts): an empty day before it says nothing. */
const began = Date.UTC(2026, 11, 29);
const repository = "cmorterud/bellum-magnum";

const style = `
:root { color-scheme: dark; --bg: #202c2c; --panel: #152424; --line: #d3dfd333; --text: #edf0e7; --muted: #b8c4c0; --gold: #efd07b; --bar: #338ced; --new: #d95926; --good: #0aac23; --look: #fbb315; --bad: #dc3c3d; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 17px/1.5 Inter, Arial, sans-serif; overflow-wrap: anywhere; }
main { max-width: 760px; margin: 0 auto; padding: 24px 18px 64px; }
header { display: flex; justify-content: space-between; align-items: baseline; gap: 16px; }
a { color: var(--gold); }
h1 { font-size: 17px; font-weight: 600; color: var(--muted); margin: 0; }
h2 { font-size: 22px; margin: 44px 0 6px; }
h3 { font-size: 17px; margin: 26px 0 4px; }
p { margin: 0; color: var(--muted); }
p + p { margin-top: 10px; }
#verdict { font-size: clamp(28px, 7.5vw, 42px); line-height: 1.15; font-weight: 700; margin: 8px 0 14px; }
#problem { margin: 14px 0; padding: 12px 14px; background: var(--panel); color: var(--text); }
ul { list-style: none; margin: 0; padding: 0; }
.checks li { display: flex; gap: 12px; padding: 9px 0; border-top: 1px solid var(--line); }
.mark { flex: none; width: 24px; height: 24px; margin-top: 1px; border-radius: 50%; background: #5c6b68; color: #fff; font: 700 15px/24px Arial, sans-serif; text-align: center; }
.mark.good { background: var(--good); color: #041006; } .mark.look { background: var(--look); color: #1c1300; } .mark.bad { background: var(--bad); }
.tiles { display: grid; grid-template-columns: repeat(4, 1fr); gap: 1px; margin-top: 12px; background: var(--line); border-block: 1px solid var(--line); }
.tiles div { background: var(--bg); padding: 12px 8px 12px 12px; }
.tiles b { display: block; font-size: 34px; line-height: 1.1; }
.tiles span { display: block; color: var(--muted); font-size: 15px; line-height: 1.35; }
@media (max-width: 460px) { .links th, .links td { padding-left: 8px; } .tiles { grid-template-columns: repeat(2, 1fr); } }
.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 4px 16px; margin-top: 24px; }
.head h3 { margin: 0; }
.pick button { min-height: 44px; padding: 0 12px; border: 0; border-bottom: 2px solid transparent; background: none; color: var(--muted); font: inherit; cursor: pointer; }
.pick button[aria-pressed=true] { color: var(--text); border-color: var(--gold); }
#read { min-height: 1.5em; color: var(--text); }
.bars { position: relative; display: flex; align-items: stretch; height: 150px; margin-top: 6px; border-bottom: 1px solid var(--muted); background: linear-gradient(var(--line), var(--line)) 0 0 / 100% 1px no-repeat; }
.bars button { flex: 1; min-width: 0; display: flex; align-items: flex-end; justify-content: center; padding: 0 1px; border: 0; background: none; cursor: pointer; }
.bars i { display: block; width: 100%; max-width: 24px; border-radius: 4px 4px 0 0; background: var(--bar); }
.bars i.new { background: var(--new); }
.bars i + i { margin-top: 2px; border-radius: 0; }
.bars span { display: flex; flex-direction: column; width: 100%; max-width: 24px; }
.key { display: flex; gap: 4px 16px; flex-wrap: wrap; color: var(--muted); font-size: 15px; }
.key i { display: inline-block; width: 12px; height: 12px; margin-right: 6px; border-radius: 2px; background: var(--bar); }
.key i.new { background: var(--new); }
.bars button:hover i, .bars button[aria-pressed=true] i { filter: brightness(1.3); }
.ends { display: flex; justify-content: space-between; color: var(--muted); font-size: 15px; }
.wide { overflow-x: auto; }
table { width: 100%; border-collapse: collapse; margin-top: 8px; font-variant-numeric: tabular-nums; }
#updated { flex: none; }
th, td { white-space: nowrap; text-align: right; padding: 9px 0 9px 14px; font-weight: 400; border-top: 1px solid var(--line); overflow-wrap: normal; }
th { white-space: normal; color: var(--muted); font-size: 15px; border: 0; vertical-align: bottom; }
th:first-child, td:first-child { text-align: left; padding-left: 0; }
.list > li { border-top: 1px solid var(--line); padding: 12px 0; }
.list small, details small { display: block; color: var(--muted); font-size: 15px; }
.tag { display: inline-block; padding: 0 8px; border-radius: 3px; background: var(--panel); color: var(--text); font-size: 15px; }
.tag.playing { background: var(--gold); color: #1d1705; } .tag.here, .tag.loading { background: var(--bar); color: #06121f; } .tag.bad { background: var(--bad); color: #fff; }
summary { cursor: pointer; }
.list > li > details > summary { list-style-position: outside; margin-left: 18px; }
.story { margin: 8px 0 4px 18px; padding-left: 14px; border-left: 2px solid var(--line); }
.story li { display: flex; gap: 12px; padding: 3px 0; font-size: 16px; }
.story time { flex: none; width: 5.2em; color: var(--muted); font-variant-numeric: tabular-nums; }
.table summary { color: var(--muted); padding: 10px 0; }
.said li { display: flex; justify-content: space-between; gap: 16px; }
.said button { flex: none; min-height: 44px; border: 0; background: none; color: var(--muted); font: inherit; text-decoration: underline; cursor: pointer; }
label { display: block; padding: 8px 0; color: var(--text); }
input { width: 18px; height: 18px; margin: 0 8px 0 0; vertical-align: -3px; accent-color: var(--gold); }
:focus-visible { outline: 2px solid var(--gold); outline-offset: 2px; }
/* A laptop or a desktop: side by side, about one screen, and the long lists scroll by themselves. */
@media (min-width: 1000px) {
  body { font-size: 15px; line-height: 1.45; }
  main { max-width: 2200px; padding: 16px 24px 40px; }
  .screen { display: flex; flex-direction: column; min-height: calc(100vh - 32px); }
  .top { display: grid; grid-template-columns: minmax(200px, 1fr) 3fr; gap: 0 24px; align-items: start; margin: 6px 0 14px; }
  #verdict { font-size: 28px; margin: 6px 0 0; }
  #problem { grid-column: 1 / -1; grid-row: 2; margin: 8px 0 0; }
  .top .checks { display: grid; grid-template-columns: repeat(auto-fit, minmax(270px, 1fr)); gap: 0 24px; }
  .checks li { padding: 6px 0; gap: 10px; }
  .top .checks li { border: 0; }
  .mark { width: 20px; height: 20px; font-size: 13px; line-height: 20px; }
  .board { flex: 1; display: grid; gap: 12px; grid-template: "people visits runs" auto "does errors play" auto "does errors releases" auto "does errors links" auto "does errors phone" 1fr; grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .people { grid-area: people; } .play { grid-area: play; } .phone { grid-area: phone; } .runs { grid-area: runs; } .releases { grid-area: releases; } .does { grid-area: does; } .links { grid-area: links; }
  .board section { padding: 12px 16px; background: var(--panel); border-radius: 6px; }
  .board h2 { font-size: 17px; margin: 0 0 4px; }
  .board h3 { font-size: 15px; }
  #bad { margin-top: 6px; }
  /* As tall as their neighbours, whatever is in them. */
  .visits, .errors { display: flex; flex-direction: column; min-height: 220px; }
  .visits { grid-area: visits; } .errors { grid-area: errors; }
  .scroll { flex: 1 1 0; height: 0; margin-top: 6px; overflow-y: auto; scrollbar-width: thin; scrollbar-color: #5c6b68 transparent; }
  .tiles { margin-top: 6px; }
  .tiles div { background: var(--panel); padding: 8px 6px 8px 10px; }
  .tiles div:first-child { padding-left: 0; }
  .tiles b { font-size: 26px; }
  .tiles span, th, .ends, .list small, details small, .tag { font-size: 13px; }
  .head { margin-top: 8px; }
  .pick button { min-height: 32px; padding: 0 8px; }
  .bars { height: 90px; }
  th, td { padding: 5px 0 5px 8px; }
  .board .tag:not(.playing, .here, .loading, .bad) { background: var(--bg); }
  .list > li { padding: 8px 0; }
  .table summary { padding: 6px 0; }
  .story li { font-size: 14px; }
  .said { margin-top: 28px; }
  .said h2 { margin: 0 0 6px; font-size: 17px; }
  .about { columns: 3; column-gap: 32px; margin-top: 28px; }
  .about h2 { margin: 0 0 6px; font-size: 17px; }
  .about p { break-inside: avoid; }
}
/* Room for a fourth column. */
@media (min-width: 1500px) {
  .board { grid-template: "people visits runs errors" auto "does visits play errors" auto "does visits releases errors" auto "does visits links errors" auto "does visits phone errors" 1fr; grid-template-columns: repeat(4, minmax(0, 1fr)); }
}
[hidden] { display: none !important; }`;

// Runs in the browser. Everything reported goes in as text, never as HTML:
// anyone who can reach the site can send a report.
const script = `
const names = ${JSON.stringify(names).replaceAll("<", "\\u003c")};
const kinds = { site: "on the site", alone: "alone", practice: "training", coop: "co-op", public: "public battle" };
const browsers = { chrome: "Chrome", safari: "Safari", firefox: "Firefox", edge: "Edge", opera: "Opera", samsung: "Samsung Internet" };
const systems = { ios: "iPhone or iPad", android: "Android", mac: "Mac", windows: "Windows", linux: "Linux", chromeos: "Chromebook" };
const el = (id) => document.getElementById(id);
const make = (tag, text, cls) => { const e = document.createElement(tag); if (text != null) e.textContent = text; if (cls) e.className = cls; return e; };
const put = (tag, cls, ...inside) => { const e = make(tag, null, cls); e.append(...inside); return e; };
const fill = (id, rows, none) => el(id).replaceChildren(...(rows.length ? rows : [make("p", none)]));
const place = (id) => names[id] ?? (id || "");
const device = (r) => [browsers[r.browser] ?? r.browser, systems[r.os] ?? r.os].filter((s) => s && s !== "other").join(" on ") || "Unknown browser";
const plural = (n, one, many) => n.toLocaleString() + " " + (n === 1 ? one : many ?? one + "s");
const fought = (m) => {
  const had = (n, by, what) => what + " in " + n + " of " + m.battles + (by == null ? "" : ", half by " + secs(by));
  const box = make("details"), title = make("summary", place(m.map) + ": " + plural(m.battles, "battle"));
  title.append(make("small", "Half lasted " + secs(m.seconds) + " or more. " + m.stayed + " of " + m.battles + " stayed to the end. " + (m.stopped ? "For " + m.stopped + " the page stopped without a word. " : "") + (m.away ? m.away + " went to another app or tab. " : "") + m.phones + " on a phone."));
  box.append(title,
    make("p", m.kills + " kills and " + m.deaths + " deaths in ten minutes. " + had(m.killed, m.killBy, "A kill") + ". " + had(m.flagged, m.flagBy, "A flag") + "."),
    make("p", m.by.length ? "Killed by " + m.by.map(([k, n]) => k + " (" + n + ")").join(", ") + "." : "Nobody died."));
  if (m.left.length) box.append(make("p", "Those who left before the end, the latest first:"));
  for (const l of m.left) box.append(put("p", "", make("small", systems[l.os] ?? ""), l.story.join(" ")));
  return put("li", "", box);
};
const secs = (s) => s < 10 ? Math.round(s * 10) / 10 + " s" : s < 120 ? Math.round(s) + " s" : Math.round(s / 60) + " min";
const clock = (s) => new Date(s * 1000).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
const ago = (s) => s < 60 ? "just now" : s < 3600 ? plural(Math.floor(s / 60), "minute") + " ago" : s < 172800 ? plural(Math.floor(s / 3600), "hour") + " ago" : Math.floor(s / 86400) + " days ago";
const cannot = "This can't be read just now.";
const marks = { good: ["✓", "Fine"], quiet: ["–", "Nothing to judge"], look: ["!", "Look at this"], bad: ["✕", "Wrong"], unknown: ["?", "Unknown"] };
function mark(level) {
  const m = make("span", marks[level][0], "mark " + level);
  m.setAttribute("role", "img");
  m.setAttribute("aria-label", marks[level][1]);
  return m;
}
let latest, span = "days", chosen;
const slots = () => {
  const out = [];
  if (span === "days") {
    for (let i = 13; i >= 0; i--) {
      const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - i);
      out.push({ at: d.getTime() / 1000, name: d.toLocaleDateString([], { weekday: "short", month: "short", day: "numeric" }), width: 86400 });
    }
  } else {
    const hour = Math.floor(latest.at / 3600000);
    for (let i = 23; i >= 0; i--) out.push({ at: (hour - i) * 3600, name: clock((hour - i) * 3600) + " to " + clock((hour - i + 1) * 3600), width: 3600 });
  }
  // Half a slot of give: the clocks change twice a year.
  return out.map((s) => ({ ...s, people: 0, ...(({ at, ...found }) => found)((latest[span] ?? []).find((k) => Math.abs(k.at - s.at) < s.width / 2) ?? {}) }));
};
function chart() {
  for (const b of document.querySelectorAll("[data-span]")) b.setAttribute("aria-pressed", b.dataset.span === span);
  el("chart").hidden = !latest[span];
  if (!latest[span]) { el("read").textContent = cannot; return; }
  const all = slots(), most = Math.max(1, ...all.map((s) => s.people));
  const split = (s) => s.fresh != null && s.people ? ", " + s.fresh + " new, " + (s.people - s.fresh) + " came back" : "";
  el("key").hidden = span !== "days";
  for (const th of document.querySelectorAll(".split")) th.hidden = span !== "days";
  const say = (i) => { el("read").textContent = all[i] ? all[i].name + ": " + plural(all[i].people, "person", "people") + split(all[i]) : "Tallest: " + plural(Math.max(...all.map((s) => s.people)), "person", "people"); };
  el("bars").replaceChildren(...all.map((s, i) => {
    const b = make("button"), bar = make("span");
    b.type = "button";
    b.setAttribute("aria-label", s.name + ": " + plural(s.people, "person", "people") + split(s));
    b.setAttribute("aria-pressed", chosen === i);
    bar.style.height = s.people ? Math.max(3, (100 * s.people) / most) + "%" : "0";
    // Those who came back stand at the bottom, so that they compare from day to day.
    const fresh = s.fresh ?? 0, back = s.people - fresh;
    for (const [n, cls] of [[fresh, "new"], [back, ""]]) if (n) { const part = make("i", null, cls); part.style.flex = n + " 0 0"; bar.append(part); }
    b.append(bar);
    b.onpointerenter = () => say(i);
    b.onpointerleave = () => say(chosen);
    b.onfocus = () => say(i);
    b.onclick = () => { chosen = chosen === i ? undefined : i; for (const [j, o] of [...el("bars").children].entries()) o.setAttribute("aria-pressed", chosen === j); say(chosen ?? i); };
    return b;
  }));
  say(chosen);
  el("first").textContent = span === "days" ? all[0].name : "24 hours ago";
  el("final").textContent = span === "days" ? "Today" : "Now";
  el("slots").replaceChildren(...[...all].reverse().map((s) => put("tr", "", ...[s.name, s.people, ...(span === "days" ? [s.fresh ?? 0, s.people - (s.fresh ?? 0)] : [])].map((t) => make("td", t)))));
}
const ends = { failed: "Failed", closed: "Gave up", silent: "Went silent", loading: "Still loading", opened: "Opened" };
const load = (l) => {
  const waited = l.end === "silent" ? "no word after " + secs(l.waited) : l.end === "failed" ? "after " + secs(l.waited) : l.end === "closed" ? (l.stage.endsWith("${inBackground}") ? "went to another tab or app after " : "closed the page after ") + secs(l.waited) : secs(l.waited) + " when last heard";
  return put("li", "", make("span", ends[l.end], "tag bad"), " " + (place(l.map) || "Unknown map") + ", " + (kinds[l.kind] ?? l.kind) + ": " + waited,
    make("small", device(l) + ", " + ago(latest.at / 1000 - l.at) + (l.stage ? ". Last said: " + l.stage : "")));
};
const tenths = (ms) => (ms / 1000).toFixed(1) + " s";
const did = {
  here: (e) => "Opened " + (e.text || "the site"),
  press: (e) => "Pressed Play: " + place(e.map),
  link: (e) => "Opened from a link or a refresh: " + place(e.map),
  phone: (e) => ({ play: "Tapped Play on a phone or tablet: " + (place(e.map) || "a battle"), link: "Took the link for a computer", try: "Opened the phone version" })[e.text] ?? "Told that the game needs a computer",
  loading: (e) => "Still loading after " + secs(e.n[0] / 1000) + (e.text ? " (" + e.text + ")" : ""),
  ready: (e) => "Loaded in " + secs(e.n[0] / 1000) + ", waiting for a click" + (e.text ? " (" + e.text + ")" : ""),
  battle: (e) => "Battle opened, " + secs(e.n[0] / 1000) + " to load" + (e.text ? " (" + e.text + ")" : ""),
  screen: (e) => "Lobby or briefing opened, " + secs(e.n[0] / 1000) + " to load",
  failed: (e) => "Did not open: " + e.text,
  minute: (e) => "Playing: " + Math.round(e.n[0]) + " frames a second" + (e.n[4] ? ", " + plural(e.n[4], "freeze") + " (longest " + secs(e.n[2] / 1000) + ")" : "") + (e.n[6] >= 0 ? ", connection uneven " + Math.round(e.n[6]) + "% of the time" + (e.n[5] > 0 ? ", ping " + Math.round(e.n[5]) + " ms" : "") : "") + (e.text ? " (" + e.text + ")" : ""),
  end: (e) => "Battle " + ({ won: "won", lost: "lost", draw: "drawn" }[e.text] ?? "over") + ": " + plural(e.n[0], "kill") + ", " + plural(e.n[1], "death"),
  notes: (e) => (e.story ?? []).join(" "),
  clicks: (e) => {
    const all = e.n[0] + e.n[3], slow = e.n[1] + e.n[4];
    return plural(all, "click") + " on the site and in menus, " + (slow ? slow + " slow, the longest " + tenths(e.n[6]) + (e.text ? " (" + e.text + ")" : "") : "none slow") + (e.n[7] > 0 ? ". The last one before this was slow" : "");
  },
  error: (e) => "Error: " + e.text,
  left: (e) => "Left" + (e.n[0] ? ", " + secs(e.n[0] / 1000) + " into loading" : ""),
};
const states = { playing: "Playing", loading: "Loading", here: "On the site", gone: "Left" };
const openVisits = new Set();
function visit(v) {
  const d = make("details"), s = make("summary");
  d.open = openVisits.has(v.id);
  d.ontoggle = () => (d.open ? openVisits.add(v.id) : openVisits.delete(v.id));
  s.append(make("span", states[v.state], "tag " + v.state), " " + (v.map ? place(v.map) + ", " : "") + (kinds[v.kind] ?? v.kind));
  const how = [];
  if (v.fps != null) how.push(Math.round(v.fps) + " frames a second");
  if (v.minutes) how.push(v.freezes ? plural(v.freezes, "freeze") : "no freezes");
  const o = v.online, line = [];
  if (o?.uneven != null) line.push("uneven " + Math.round(o.uneven) + "%");
  if (o?.ping != null) line.push("ping " + Math.round(o.ping) + " ms");
  if (o?.server) line.push("server in " + o.server);
  if (!o?.earlier) how.push(...line);
  if (v.errors) how.push(plural(v.errors, "error"));
  s.append(make("small", (v.area ? v.area + ", " : "") + device(v) + ", " + clock(v.from) + " to " + clock(v.seen)));
  if (how.length) s.append(make("small", how.join(", ")));
  if (o?.earlier && line.length) s.append(make("small", "Earlier online battle, " + place(o.map) + ": " + line.join(", ")));
  d.append(s, put("ul", "story", ...v.events.map((e) => put("li", "", make("time", clock(e.at)), make("span", (did[e.step] ?? (() => e.step))(e))))));
  const machine = [v.gpu, v.quality && "quality " + v.quality, v.build && "version " + v.build].filter(Boolean).join(", ");
  if (machine) d.append(make("small", machine));
  return put("li", "", d);
}
const sorts = { error: "In the game", lost: "Page crashed", server: "Server", failed: "Did not open", csp: "Blocked by the site's own rules" };
const fromNow = (e) => e.current == null || !e.build ? "" : e.current ? e.current + " from the current version" : "None from the current version";
const error = (e) => put("li", "", make("span", sorts[e.kind] ?? e.kind, "tag"), " " + e.message,
  make("small", plural(e.reports, "report") + " this week, " + e.today + " in the last day, latest " + ago(latest.at / 1000 - e.last)),
  make("small", [place(e.map), e.kind === "server" ? "" : device(e), e.place, ].filter(Boolean).join(", ")),
  make("small", [fromNow(e), e.kind === "lost" ? "A crash is reported on the player's next visit, so it happened before that" : ""].filter(Boolean).join(". ")));
const ask = (path, more, method = "GET") => fetch(path + "?" + new URLSearchParams(more), { method, cache: "no-store", redirect: "manual" }).then((reply) => {
  // Sent to the sign-in page: the sign-in ran out, so go there.
  if (reply.type === "opaqueredirect") location.reload();
  if (!reply.ok) throw Error(reply.status);
  return reply;
});
const answer = (a) => {
  const b = make("button", "Delete");
  b.type = "button";
  b.setAttribute("aria-label", "Delete this answer: " + a.text);
  b.onclick = async () => {
    if (!confirm("Delete this answer for good?")) return;
    b.disabled = true;
    try {
      await ask("/health/forget-answer", { id: a.id }, "POST");
      b.closest("li").remove();
      look();
    } catch { b.disabled = false; b.textContent = "Not deleted, try again"; }
  };
  return put("li", "", put("div", "", make("span", a.text), make("small", [place(a.map), a.mode === ${JSON.stringify(websiteReport)} ? "from the What's new page" : a.mode, a.result, new Date(a.at).toLocaleString([], { month: "short", day: "numeric", hour: "numeric" }), a.build && "version " + a.build].filter(Boolean).join(", "))), b);
};
const pct = (part, all) => all ? Math.round((100 * part) / all) + "%" : "–";
function show(r) {
  latest = r;
  const worst = ["bad", "look", "unknown"].find((l) => r.checks.some((c) => c.level === l));
  el("verdict").textContent = { bad: "Something is wrong", look: "Worth a look", unknown: "Some of this can't be read" }[worst] ?? (r.checks.some((c) => c.id === "loads" && c.level === "quiet") ? "Quiet, nothing wrong" : "All is well");
  el("checks").replaceChildren(...r.checks.map((c) => put("li", "", mark(c.level), make("span", c.text))));
  el("updated").textContent = "Updated " + clock(r.at / 1000);
  const p = r.people, tile = (n, a, b) => put("div", "", make("b", n ?? "?"), make("span", a), make("span", b));
  el("tiles").replaceChildren(
    tile(r.now?.now.length, "playing now", ""),
    ...[["hour", "last hour"], ["day", "last 24 hours"], ["week", "last 7 days"]].map(([k, name]) => tile(p?.played[k], "played, " + name, p ? p.opened[k] + " opened the site" : "")));
  el("began").hidden = r.at > ${began + 14 * 86_400_000};
  chart();
  const l = r.loads;
  el("loads").textContent = !l ? cannot : !l.presses ? "Nobody has pressed Play in the last 24 hours."
    : "Of " + plural(l.presses, "Play press", "Play presses") + " in the last 24 hours, " + l.opened + " opened the game" +
      (l.median != null ? ". Half took " + secs(l.median) + " or less, and the slowest " + secs(l.slowest.waited) + " (" + (place(l.slowest.map) || "unknown map") + ", " + device(l.slowest) + ")" : "") + "." +
      (l.changedMind ? " " + plural(l.changedMind, "person", "people") + " left within ${patientSeconds} seconds." : "") + (l.loading ? " " + l.loading + (l.loading === 1 ? " was" : " were") + " loading when last heard." : "");
  el("phones").replaceChildren(...(!r.phones ? [make("p", cannot)] : [["day", "In the last 24 hours, "], ["week", "In the last 7 days, "]].map(([k, when]) => {
    const n = r.phones[k];
    return make("p", when + (n.all ? plural(n.all, "visitor") + " came on a phone or tablet and " + (n.all === 1 ? "was" : "were") + " told the game needs a computer. " + (n.wanted ? n.wanted + " of them wanted to play" + (n.links ? ", " + n.links + " took the link for a computer" : "") + (n.tried ? ", " + n.tried + " opened the phone version" : "") + "." : "None tapped Play or took the link.") : "nobody came on a phone or tablet."));
  })));
  fill("bad", l ? l.bad.map(load) : [], l?.presses ? "None of them went on forever." : "");
  fill("visits", (r.visits ?? []).map(visit), r.visits ? "No visits in the last 6 hours." : cannot);
  el("maps").hidden = !r.maps?.length;
  el("nomaps").textContent = !r.maps ? cannot : r.maps.length ? "" : "Nobody has played since this began counting.";
  el("maprows").replaceChildren(...(r.maps ?? []).map((m) => put("tr", "", ...[place(m.map), m.minutes, Math.round(m.fps), pct(m.frozen, m.minutes), m.online ? Math.round(m.uneven / m.online) + "%" : "–", m.pings ? Math.round(m.ping / m.pings) + " ms" : "–"].map((t) => make("td", t)))));
  const c = r.clicks, part = (n, of) => n + " of " + of + " (" + (of ? (100 * n / of).toFixed(1) : 0) + "%)";
  el("clicks").replaceChildren(...(!c ? [make("p", cannot)] : !c.visits ? [make("p", "No clicks have been timed yet.")] : [
    make("p", "In the last 7 days, on the site " + part(c.site.slow, c.site.all) + " clicks were slow and " + c.site.verySlow + " very slow. In menus it was " + part(c.menu.slow, c.menu.all) + " and " + c.menu.verySlow + ". " + part(c.slowVisits, c.visits) + " visits had a slow one."),
    make("p", c.left ? "When someone left within 30 seconds of a click, that click was slow in " + part(c.leftSlow, c.left) + " visits. Of all clicks, " + part(c.site.slow + c.menu.slow, c.site.all + c.menu.all) + " were. If the first share stays well above the second, slow clicks go with leaving." : "Nobody has been seen leaving soon after a click yet.")]));
  el("slowest").hidden = !c?.worst.length;
  el("slowrows").replaceChildren(...(c?.worst ?? []).map((w) => put("tr", "", ...[w.what, w.times, tenths(w.worst)].map((t) => make("td", t)))));
  el("places").hidden = !r.places?.length;
  el("placerows").replaceChildren(...(r.places ?? []).map((s) => put("tr", "", ...[ago(latest.at / 1000 - s.at), place(s.map), [s.server.slice(0, 3).toUpperCase() || "?", s.object && s.object !== s.server.slice(0, 3).toUpperCase() ? "by way of " + s.object : ""].filter(Boolean).join(" "), s.entries.join(" ") || "–", s.pings.length ? s.pings.join(" ") + " ms" : "–"].map((t) => make("td", t)))));
  el("links").hidden = !r.links?.length;
  el("nolinks").textContent = !r.links ? cannot : r.links.length ? "" : "Nobody has come by a named link yet. Post bellummagnum.com/?from=ig-40-soldiers with a clip, with a name of its own for each clip and site.";
  const t = r.tests;
  el("tests").textContent = "Our own test runs are left out of everything here. " + (!t ? "How many there were can't be read." : t.visits ? plural(t.visits, "visit") + " in the last 24 hours " + (t.visits === 1 ? "was a test" : "were tests") + ", of which " + t.pressed + " pressed Play and " + t.played + " played." : "There were none in the last 24 hours.");
  el("linkrows").replaceChildren(...(r.links ?? []).map((l) => put("tr", "", ...[l.link === "friend" ? "A friend's invite" : l.link, l.visits, l.phones, l.played, l.minutes < 100 ? l.minutes + " min" : Math.round(l.minutes / 60) + " h"].map((t) => make("td", t)))));
  const b = r.battles;
  el("dids").hidden = !b?.battles;
  el("nodids").textContent = !b ? cannot : b.battles ? "In " + plural(b.battles, "battle") + " of ${tellingSeconds} seconds or more in the last 7 days." : "No battle has been noted yet.";
  el("didrows").replaceChildren(...(b?.did ?? []).filter((d) => d.of).map((d) => put("tr", "", ...[d.what, d.times + " of " + d.of, d.by == null ? "" : secs(d.by)].map((t) => make("td", t)))));
  fill("fought", (r.battleMaps ?? []).map(fought), r.battleMaps ? "No battle has been noted yet." : cannot);
  el("saidhow").textContent = !r.answers ? cannot : r.answers.count ? plural(r.answers.count, "answer") + " in the last three months to “${surveyQuestion}”" + (r.answers.count > r.answers.latest.length ? ". These are the latest " + r.answers.latest.length + "." : "") : "Nobody has answered “${surveyQuestion}” yet.";
  el("said").replaceChildren(...(r.answers?.latest ?? []).map(answer));
  const errors = r.errors && [...r.errors].sort((a, b) => b.last - a.last);
  fill("errors", (errors ?? []).filter((e) => e.kind !== "csp").map(error), errors ? "No errors in the last 7 days." : cannot);
  const blocked = (errors ?? []).filter((e) => e.kind === "csp");
  el("blockedbox").hidden = !blocked.length;
  el("blocked").replaceChildren(...blocked.map(error));
}
let asking = false, missed = false;
async function look() {
  if (asking || document.hidden) return;
  asking = true;
  try {
    const midnight = new Date(); midnight.setHours(0, 0, 0, 0);
    const reply = await ask("/health/data", { since: midnight.getTime() });
    show(await reply.json());
    el("problem").hidden = true;
    missed = false;
  } catch (e) {
    console.error(e);
    // A phone cuts off what was on its way when the page was put aside: ask once more before saying so.
    if (!missed) { missed = true; setTimeout(look, 2000); return; }
    el("problem").hidden = false;
    if (!latest) el("verdict").textContent = "Can't tell";
  } finally { asking = false; }
}
async function github() {
  if (document.hidden) return;
  try {
    const get = async (path) => { const r = await fetch("https://api.github.com/repos/${repository}/" + path); if (!r.ok) throw Error(r.status); return r.json(); };
    const [runs, issues] = await Promise.all([get("actions/workflows/production.yml/runs?branch=main&per_page=6"), get("issues?state=open&creator=" + encodeURIComponent("github-actions[bot]") + "&per_page=10")]);
    const link = (text, href) => { const a = make("a", text); a.href = /^https:[/][/]github[.]com[/]/.test(href) ? href : "https://github.com/${repository}"; a.rel = "noreferrer"; return a; };
    const done = runs.workflow_runs.find((w) => w.status === "completed" && !["cancelled", "skipped"].includes(w.conclusion));
    const rows = [];
    if (done) rows.push(put("li", "", mark(done.conclusion === "success" ? "good" : "bad"), put("span", "", link(done.conclusion === "success" ? "The last release went out" : "The last release failed, so the old version is still live", done.html_url), " " + ago((Date.now() - Date.parse(done.updated_at)) / 1000))));
    for (const i of issues.filter((i) => !i.pull_request)) rows.push(put("li", "", mark("look"), link(i.title, i.html_url)));
    fill("github", rows, "Nothing to report.");
  } catch { fill("github", [], "GitHub can't be read just now."); }
}
for (const b of document.querySelectorAll("[data-span]")) b.onclick = () => { span = b.dataset.span; chosen = undefined; if (latest) chart(); };
const mine = el("mine"), key = ${JSON.stringify(saveKeys.uncounted)};
try {
  mine.checked = localStorage.getItem(key) === "1";
  mine.onchange = () => (mine.checked ? localStorage.setItem(key, "1") : localStorage.removeItem(key));
} catch { mine.disabled = true; }
look(); github();
setInterval(look, 30000); setInterval(github, 600000);
document.addEventListener("visibilitychange", look);`;

export function healthPage(): Response {
  const nonce = crypto.randomUUID();
  const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Game health</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<style nonce="${nonce}">${style}</style>
</head>
<body>
<main>
<div class="screen">
<header><h1>Game health, last 24 hours</h1><p id="updated"></p></header>
<div class="top">
<div id="verdict" aria-live="polite">Reading…</div>
<p id="problem" hidden>The numbers can't be reached. What is shown may be old.</p>
<ul class="checks" id="checks"></ul>
</div>
<div class="board">
<section class="people">
<h2>People</h2>
<div class="tiles" id="tiles"></div>
<div class="head"><h3>People who played</h3><div class="pick"><button type="button" data-span="days">14 days</button><button type="button" data-span="hours">24 hours</button></div></div>
<p id="began" hidden>Counting began on ${new Date(began).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" })}. Nothing is known about the days before, so everyone looked new that day.</p>
<p id="read"></p>
<p class="key" id="key"><span><i class="new"></i>New</span><span><i></i>Came back</span></p>
<div id="chart"><div class="bars" id="bars"></div><div class="ends"><span id="first"></span><span id="final"></span></div>
<details class="table"><summary>Show as a table</summary><table><thead><tr><th>When</th><th>People</th><th class="split">New</th><th class="split">Came back</th></tr></thead><tbody id="slots"></tbody></table></details></div>
</section>
<section class="play">
<h2>Pressing Play</h2>
<p id="loads"></p>
<ul class="list" id="bad"></ul>
</section>
<section class="phone">
<h2>On a phone</h2>
<div id="phones"></div>
</section>
<section class="links">
<h2>Links that brought people</h2>
<p id="nolinks"></p>
<div class="wide" id="links"><table><thead><tr><th>Last ${linkDays} days</th><th>Visits</th><th>On a phone</th><th>Played</th><th>Time played</th></tr></thead><tbody id="linkrows"></tbody></table></div>
</section>
<section class="visits">
<h2>Visits</h2>
<p>The latest 25 of the last 6 hours. Open one to see what happened in it. Where the player is comes from the internet connection, so it can be wrong.</p>
<div class="scroll" tabindex="0" role="region" aria-label="Visits"><ul class="list" id="visits"></ul></div>
</section>
<section class="runs">
<h2>How it runs, by map</h2>
<p id="nomaps"></p>
<div class="wide" id="maps"><table><thead><tr><th>Last 7 days</th><th>Minutes played</th><th>Frames a second</th><th>Minutes with a freeze</th><th>Online uneven</th><th>Ping</th></tr></thead><tbody id="maprows"></tbody></table></div>
<h3>How fast clicks are answered</h3>
<div id="clicks"></div>
<details class="table" id="slowest" hidden><summary>What was slowest</summary><div class="wide"><table><thead><tr><th>Pressed</th><th>Times slowest</th><th>Longest wait</th></tr></thead><tbody id="slowrows"></tbody></table></div></details>
<details class="table" id="places" hidden><summary>Where online battles ran</summary><p>Each place is a Cloudflare data center, named by its nearest airport. The first player is who the server was started for. Pings are from the last look at the battle.</p><div class="wide"><table><thead><tr><th>Ended</th><th>Map</th><th>Server</th><th>Players came in at</th><th>Pings</th></tr></thead><tbody id="placerows"></tbody></table></div></details>
</section>
<section class="does">
<h2>What players do in a battle</h2>
<p id="nodids"></p>
<div class="wide" id="dids"><table><thead><tr><th>They did this</th><th>Battles</th><th>Half had by</th></tr></thead><tbody id="didrows"></tbody></table></div>
<h3>Map by map</h3>
<ul class="list" id="fought"></ul>
</section>
<section class="errors">
<h2>Errors</h2>
<p>Everything reported in the last 7 days, newest first.</p>
<div class="scroll" tabindex="0" role="region" aria-label="Errors"><ul class="list" id="errors"></ul>
<details class="table" id="blockedbox" hidden><summary>Scripts and files the site's own rules blocked, often browser extensions</summary><ul class="list" id="blocked"></ul></details></div>
</section>
<section class="releases">
<h2>Releases and checks</h2>
<ul class="checks" id="github"></ul>
</section>
</div>
</div>
<section class="said">
<h2>What players say</h2>
<p id="saidhow"></p>
<ul class="list" id="said"></ul>
</section>
<div class="about">
<h2>How this counts</h2>
<label><input type="checkbox" id="mine"> Leave this browser out, so my own play isn't counted</label>
<p>A page says nothing until someone touches a key, the mouse or the screen, which keeps search engines and AI crawlers out. "Played" means at least ten seconds in a battle or in training with somebody at the controls.</p>
<p>One browser counts as one person, so someone who plays on a phone and a laptop counts twice, and private windows count each time. A visit is a random number that goes when the tab closes. Nothing links it to the next one: each browser only says roughly how long ago it last played, which is how new players and those who came back are told apart.</p>
<p id="tests"></p>
<p>Someone who opens a shared link and leaves without touching anything is not counted, even if the game never loaded for them. New events take up to a few minutes to show.</p>
<p><a href="/health/playing">Who is playing now</a></p>
</div>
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
      "Content-Security-Policy": `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; connect-src 'self' https://api.github.com; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'`,
    },
  });
}
