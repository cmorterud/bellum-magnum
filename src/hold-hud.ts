// Hold the Line on the HUD (src/hold-line.ts): the strip under the score, the
// clock, the banners between and during waves, and the line at the end.
// Strings only, so it reads game state without touching the DOM.
import { holdLeft, wavesBeaten } from "./hold-line";
import { twistsOf, type WaveTwist } from "./hold-waves";
import type { Event } from "./sim-types";
import type { Game } from "./simulation";
import { enemyAhead, hueState, viewerOf } from "./team-colors";

const clock = (ticks: number) => {
  const s = Math.max(0, Math.ceil(ticks / 30));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
};
const men = (n: number) => `${n} ${n === 1 ? "MAN" : "MEN"}`;
const waves = (n: number) => `${n} ${n === 1 ? "wave" : "waves"}`;
const lineNames = ["FRONT LINE", "SECOND LINE", "THIRD LINE", "FOURTH LINE", "FIFTH LINE"];
/** What a line is called: its place from the front, or that it is the last. */
export const lineName = (index: number, lines: number) => (index >= lines - 1 ? "LAST LINE" : (lineNames[index] ?? `LINE ${index + 1}`));
export const holdPlace = (g: Game, index = g.offensive!.phase) => {
  const s = g.sectors[g.offensive!.phases[Math.min(index, g.offensive!.phases.length - 1)][0]];
  return (s.name ?? s.id).toUpperCase();
};

const twistNames: Record<WaveTwist, string> = {
  gas: "GAS",
  storm: "STORM TROOPS",
  charge: "BAYONET CHARGE",
  night: "NIGHT ATTACK",
  bombard: "BOMBARDMENT",
  tank: "TANK",
  iron: "IRON TROOPERS",
};
// What to do about it, as the wave comes on.
const answers: Partial<Record<WaveTwist, string>> = {
  gas: "MASKS ON",
  bombard: "GET UNDER COVER",
  tank: "GRENADES OR A FIELD GUN",
  iron: "GRENADES, OR A BLADE IN THE BACK",
};
/** What the wave brings besides men, or nothing. */
export const waveName = (g: Game, wave = g.hold!.wave) =>
  twistsOf(g.map, wave)
    .map((t) => twistNames[t])
    .join(" AND ");

// Until the next wave, or how long this one has been fought.
export const holdClock = (g: Game) => {
  const h = g.hold!;
  return h.phase === "build" ? clock(h.until - g.tick) : clock(g.tick - h.since);
};

export function holdStrip(g: Game): string {
  const h = g.hold!,
    o = g.offensive!,
    lines = o.phases.length,
    line = Math.min(o.phase, lines - 1);
  const s = g.sectors[o.phases[line][0]];
  const left = holdLeft(g);
  const sub = h.phase === "build" ? `${waveName(g) || "NEXT WAVE"} IN ${clock(h.until - g.tick).replace(/^0/, "")}` : `${men(left)} LEFT`;
  const state = hueState(g, s.contested ? "contested" : (s.owner ?? ""));
  const spent = Array.from({ length: lines }, (_, i) => `<i class="${i < line ? "lost" : i === line ? "now" : ""}"></i>`).join("");
  return `<span class="mode-tag offensive-tag hold-tag">WAVE ${h.wave} / ${h.waves}<small>${sub}</small></span><span class="sector flag-sector ${state} open active" title="${lineName(line, lines)}">${s.id}<div class="bar"><i class="${enemyAhead(s.control, viewerOf(g)) ? "redbar" : ""}" style="width:${Math.abs(s.control) * 100}%"></i></div></span><span class="mode-tag hold-lines">${lineName(line, lines)}<small>${spent}</small></span>`;
}

export type HoldNotice = { text: string; ms: number; urgent: boolean };
export function holdNotice(g: Game, e: Event): HoldNotice | undefined {
  const h = g.hold,
    o = g.offensive;
  if (!h || !o) return undefined;
  if (e.type === "hold") {
    if (e.phase === "wave") {
      const name = waveName(g, e.wave),
        answer = twistsOf(g.map, e.wave)
          .map((t) => answers[t])
          .find(Boolean);
      return {
        text: [`WAVE ${e.wave}`, name || men(e.men), answer].filter(Boolean).join(" · "),
        ms: answer ? 5500 : 4000,
        urgent: true,
      };
    }
    if (e.phase === "beaten" && e.wave < h.waves) {
      const next = waveName(g, e.wave + 1);
      return { text: `WAVE ${e.wave} BEATEN · ${next ? `${next} NEXT` : "BUILD UP THE LINE"}`, ms: 5000, urgent: false };
    }
    return undefined;
  }
  if (e.type !== "offensive" || e.phase !== "taken") return undefined;
  const lines = o.phases.length;
  if (e.next === null) return { text: "THE LAST LINE HAS FALLEN", ms: 6000, urgent: true };
  return {
    text: `${lineName(e.next - 1, lines)} LOST · FALL BACK TO ${holdPlace(g, e.next)}${e.next === lines - 1 ? " · THE LAST LINE" : ""}`,
    ms: 6000,
    urgent: true,
  };
}
/** The last seconds before a wave, counted down. */
export function holdCountdown(g: Game): string {
  const h = g.hold;
  if (h?.phase !== "build") return "";
  const s = Math.ceil((h.until - g.tick) / 30);
  return s > 0 && s <= 5 ? `THEY ARE COMING · ${s}` : "";
}

export function holdSummary(g: Game): string {
  const won = g.winner === g.offensive?.defender,
    beaten = wavesBeaten(g.hold!, won);
  return won ? `Hold the Line · every wave beaten, all ${beaten} of them` : `Hold the Line · ${waves(beaten)} beaten of ${g.hold!.waves}`;
}

/** What the end of a run is called: a lost line is no defeat, only how far it went. */
export const holdHeadline = (g: Game) => (g.winner === g.offensive?.defender ? "The line held" : "The line fell");

/** The end of a run: the waves beaten, large, against the best before it. */
export function holdReport(g: Game, was: { before: number; record: boolean }): string {
  const h = g.hold!,
    o = g.offensive!,
    won = g.winner === o.defender,
    beaten = wavesBeaten(h, won),
    lost = Math.min(o.phase, o.phases.length);
  const best = was.record
    ? was.before
      ? `Your best here yet. It was ${was.before}.`
      : "Your first mark here. Beat it."
    : was.before
      ? `Your best here is ${was.before}.`
      : "";
  const stood = won
    ? lost
      ? `You held on ${lineName(lost, o.phases.length).toLowerCase()} and the enemy has nothing left to send.`
      : "You never gave up the front line."
    : `The last line fell to wave ${h.wave}, ${Math.max(1, Math.round(g.tick / 1800))} min in.`;
  return `<section class="hold-report${was.record ? " record" : ""}" aria-label="Waves beaten"><b>${beaten}<small> / ${h.waves}</small></b><div><small>WAVES BEATEN</small><strong>${best}</strong><p>${stood}</p></div></section>`;
}

/** Briefing paragraph. */
export function holdBrief(g: Pick<Game, "map">): string {
  const lines = g.map.offensive!.phases.length,
    total = g.map.hold!.waves;
  return `You and a handful of men hold ${lines} lines, one behind the other, against ${total} waves, each bigger than the last. Before each wave you have 40 seconds to build: sandbags, wire, a machine gun, a mortar or an aid post, paid for out of the stores you are brought. The enemy takes a line by having its flag to himself for 18 seconds; then you fall back to the next. Lose the last line and it is over. Beat wave ${total} and you have held.`;
}
