// The honours (src/round-honours.ts) as the end-of-battle screen shows them.
import { factionFor, factions } from "./loadouts";
import type { Honour, HonourId, RoundHonours } from "./round-honours";
import { personalPoints } from "./scoreboard";
import type { Game } from "./simulation";
import { shownName } from "./soldier-names";
import { hue } from "./team-colors";

const many = (n: number, one: string, more = `${one}s`) => `${n.toLocaleString("en-GB")} ${n === 1 ? one : more}`;
const wording: Record<HonourId, { title: string; deed: (h: Honour) => string }> = {
  deadliest: { title: "Deadliest soldier", deed: (h) => many(h.value, "kill") },
  ground: { title: "Took the most ground", deed: (h) => many(h.value, "capture") },
  longShot: { title: "Longest shot", deed: (h) => `${h.value} m${h.weapon ? ` · ${h.weapon}` : ""}` },
  run: { title: "Longest run", deed: (h) => `${many(h.value, "kill")} in one life` },
  lifesaver: { title: "Lifesaver", deed: (h) => `${many(h.value, "comrade")} saved` },
  steel: { title: "Cold steel", deed: (h) => `${many(h.value, "kill")} hand to hand` },
  bombs: { title: "Bombs and shells", deed: (h) => `${many(h.value, "kill")} by blast` },
  marksman: { title: "Sharpshooter", deed: (h) => many(h.value, "headshot") },
  supplier: { title: "Kept them firing", deed: (h) => `${many(h.value, "resupply", "resupplies")} given` },
  assists: { title: "Best comrade", deed: (h) => many(h.value, "assist") },
};
// More than this and the scoreboard falls off the screen; yours always show.
const shownHonours = 6;
const places = ["1st", "2nd", "3rd"];
const ordinal = (n: number) => {
  const tens = n % 100;
  return `${n}${tens > 10 && tens < 14 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th")}`;
};
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function honoursHTML(g: Game, r: RoundHonours): string {
  const me = g.localPlayerId;
  const known = (id: number) => g.players[id] !== undefined;
  const top = r.top.filter((t) => known(t.actor)),
    honours = r.honours.filter((h) => known(h.actor));
  if (!top.length) return "";
  const name = (id: number) => `<b class="${hue(g, g.players[id].team)}">${esc(shownName(g, g.players[id]))}</b>`;
  const mine = (id: number) => (id === me ? " mine" : "");
  const podium = top
    .map(({ actor, points }, i) => {
      const p = g.players[actor];
      const tally = `${p.kills} K · ${p.assists ?? 0} A${g.scoring === "eliminations" ? "" : ` · ${p.captures} CAP`}`;
      return `<li class="${mine(actor).trim()}"><small>${places[i]} · ${esc(factions[factionFor(g.map, p.team)].name)}</small>${name(actor)}<span>${points.toLocaleString("en-GB")} points</span><span>${tally}</span></li>`;
    })
    .join("");
  // Yours first in line for a place on the screen, then in their own order.
  const kept = new Set([...honours].sort((a, b) => Number(b.actor === me) - Number(a.actor === me)).slice(0, shownHonours));
  const deeds = honours
    .filter((h) => kept.has(h))
    .map(
      (h) =>
        `<li class="${mine(h.actor).trim()}"><small>${wording[h.id].title}</small>${name(h.actor)}<span>${esc(wording[h.id].deed(h))}</span></li>`,
    )
    .join("");
  const squad = r.squad?.actors.every(known) ? r.squad : undefined;
  const squadLine = squad
    ? `<p class="best-squad${squad.actors.includes(me) ? " mine" : ""}"><small>Best squad</small> ${squad.actors.map(name).join(", ")} · ${squad.points.toLocaleString("en-GB")} points together</p>`
    : "";
  // Where you came, when you aren't already up there.
  const own = g.players[me],
    points = own ? personalPoints(g, own) : 0;
  const place = own ? 1 + g.players.filter((p) => personalPoints(g, p) > points).length : 0;
  const yours =
    own && !top.some((t) => t.actor === me)
      ? `<p class="own-place">You came ${ordinal(place)} of ${g.players.length} with ${points.toLocaleString("en-GB")} points.</p>`
      : "";
  return `<section class="round-honours" aria-label="Honours of the battle"><h2>Honours of the battle</h2><ol class="podium">${podium}</ol>${squadLine}${deeds ? `<ul class="deeds">${deeds}</ul>` : ""}${yours}</section>`;
}
