// Hold the Line on the HUD (src/hold-line.ts): the strip under the score, the
// clock, the banners between and during waves, and the line at the end.
// Strings only, so it reads game state without touching the DOM.
import { holdLeft, wavesBeaten } from "./hold-line";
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
  const sub = h.phase === "build" ? `NEXT WAVE IN ${clock(h.until - g.tick).replace(/^0/, "")}` : `${men(left)} LEFT`;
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
    if (e.phase === "wave") return { text: `WAVE ${e.wave} · ${men(e.men)}`, ms: 4000, urgent: true };
    if (e.phase === "beaten" && e.wave < h.waves) return { text: `WAVE ${e.wave} BEATEN · BUILD UP THE LINE`, ms: 4500, urgent: false };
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

/** Briefing paragraph. */
export function holdBrief(g: Pick<Game, "map">): string {
  const lines = g.map.offensive!.phases.length,
    total = g.map.hold!.waves;
  return `You and a handful of men hold ${lines} lines, one behind the other, against ${total} waves, each bigger than the last. Before each wave you have 40 seconds to build: sandbags, wire, a machine gun, a mortar or an aid post, paid for out of the stores you are brought. The enemy takes a line by having its flag to himself for 18 seconds; then you fall back to the next. Lose the last line and it is over. Beat wave ${total} and you have held.`;
}
