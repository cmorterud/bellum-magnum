// The rhythm of a mission: the pressure builds until the party has had about
// enough, then eases off for a while so they can bandage, reload and look
// round, and builds again. A script asks `resting` before it sends more men.
// It can also give the director a list of beats (MissionScript.beats): things
// that may happen in a run, drawn afresh each time. A hush comes before each
// one and a rest after it.
import type { Game } from "../simulation";
import { dist } from "../map";
import { enemies, onDifficulty, players, standing } from "./crew";
import { deal, lot } from "./variety";
import type { MissionBeat, MissionBeats, MissionState, Pace } from "./types";

export const paceRules = {
  // What fills the measure, for a party of one: this many hit points lost, a man down, an enemy killed close by.
  wounds: 160,
  down: 0.45,
  kill: 0.05,
  // Enemies this near keep it from cooling. Left alone it runs out in so many seconds.
  near: 22,
  cools: 26,
  // Full, it stays at the height this long before the rest, so that the men already on their way arrive.
  crest: 5,
  // The rest, in seconds, and how far the measure must have fallen by its end; it never lasts longer than twice that.
  rest: { recruit: 16, regular: 12, veteran: 9 },
  calm: 0.4,
  // Nobody new comes for so many seconds before a beat.
  hush: 6,
  // A new stage is left to itself for this long before anything else happens in it.
  settles: 8,
};

export const newPace = (): Pace => ({ mood: "build", since: 0, heat: 0, next: 0, told: [], hp: {} });

/** Whether no more men should be sent for now: a rest, or the hush before something. */
export const resting = (m: MissionState) => m.pace.mood === "rest" || m.pace.mood === "hush";
/** The beat that is under way. */
export const onBeat = (m: MissionState) => m.pace.beat?.id;

const turn = (g: Game, pace: Pace, mood: Pace["mood"]) => {
  pace.mood = mood;
  pace.since = g.tick;
};

/** The beats this go may bring, in the order they are tried. */
export const dealtBeats = (m: MissionState, beats: MissionBeats): MissionBeat[] =>
  deal(m, "beats", beats.list).filter((b) => lot(m, `beat ${b.id}`) < (b.chance ?? 1));

function measure(g: Game, m: MissionState) {
  const R = paceRules,
    pace = m.pace,
    party = players(g),
    share = 1 / Math.max(1, party.length);
  let more = 0;
  for (const p of party) {
    const hp = p.downed ? 0 : Math.max(0, p.hp),
      was = pace.hp[p.id] ?? hp;
    if (hp < was) more += ((was - hp) / R.wounds) * share + (hp === 0 ? R.down * share : 0);
    pace.hp[p.id] = hp;
  }
  const up = party.filter(standing),
    close = (at: { x: number; z: number }) => up.some((p) => dist(p, at) < R.near);
  for (const e of [...g.earlier, ...g.events])
    if (e.type === "death" && !party.some((p) => p.id === e.actor) && close(g.players[e.actor])) more += R.kill * share;
  if (more) pace.heat = Math.min(1, pace.heat + more);
  else if (!enemies(g).some((q) => q.hp > 0 && close(q))) pace.heat = Math.max(0, pace.heat - 1 / (R.cools * 30));
}

/** Once a tick, before the script's own: how hard it has been, and what comes next. */
export function stepPace(g: Game, m: MissionState, beats?: MissionBeats) {
  const R = paceRules,
    pace = m.pace,
    age = () => (g.tick - pace.since) / 30;
  measure(g, m);
  if (pace.beat) {
    const beat = beats?.list.find((b) => b.id === pace.beat!.id),
      seconds = (g.tick - pace.beat.at) / 30;
    if (!beat || seconds >= beat.seconds || !here(m, beat)) {
      pace.beat = undefined;
      pace.next = g.tick + gap(m, beats, pace.told.length) * 30;
      turn(g, pace, "rest");
    } else beat.tick?.(g, m, seconds);
    return;
  }
  if (pace.mood === "build") {
    if (pace.heat >= 1) turn(g, pace, "peak");
    else if (beats) {
      pace.next ||= g.tick + (beats.first ?? 0) * 30;
      if (g.tick >= Math.max(pace.next, m.since + R.settles * 30) && pace.told.length < (beats.most ?? Infinity) && ready(g, m, beats))
        turn(g, pace, "hush");
    }
  } else if (pace.mood === "peak") {
    if (age() >= R.crest) turn(g, pace, "rest");
  } else if (pace.mood === "rest") {
    const rest = onDifficulty(g, R.rest);
    if (age() >= rest * 2 || (age() >= rest && pace.heat <= R.calm)) turn(g, pace, "build");
  } else if (age() >= R.hush) {
    const beat = beats && ready(g, m, beats);
    turn(g, pace, beat ? "peak" : "build");
    if (!beat) return;
    pace.told.push(beat.id);
    pace.beat = { id: beat.id, at: g.tick };
    g.emit({ type: "mission", phase: "beat", beat: beat.id });
    beat.begin(g, m);
  }
}
const here = (m: MissionState, b: MissionBeat) => !b.during || b.during.includes(m.stage);
const ready = (g: Game, m: MissionState, beats: MissionBeats) =>
  dealtBeats(m, beats).find((b) => !m.pace.told.includes(b.id) && here(m, b) && (b.can?.(g, m) ?? true));
const gap = (m: MissionState, beats: MissionBeats | undefined, n: number) => {
  const [least, most] = beats?.apart ?? [20, 35];
  return least + (most - least) * lot(m, `gap ${n}`);
};
