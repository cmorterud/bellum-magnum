// Plays the score (src/music-score.ts) through the battle's own mixer: asks
// the director (src/music-director.ts) for each bar as it comes, and starts
// its notes from the sound bank a moment ahead of time on the audio clock.
// Nothing is a loop, so the band can follow the fight from one bar to the
// next, and nothing is downloaded: the instruments are rendered in the sound
// bank's worker once the battle's guns are done.
import type { SoundBank } from "./sound-bank";
import type { FactionId } from "./loadouts";
import { drumTakes, isPitched, nearest, type Instrument } from "./music-synth";
import { MusicDirector, directorRules, type BarPlan, type Situation } from "./music-director";
import { accent, barSeconds, beatSeconds, fieldInstruments, finale, overTheTop, writeBar, type Accent, type Note } from "./music-score";

export const musicMix = {
  /** The whole band under the battle, at the Music slider's top. */
  level: 0.42,
  hall: 0.42,
  /** Notes start this far ahead of the clock (s), so a slow frame never drops one. */
  ahead: 0.35,
  /** Where each player stands, left to right, and how loud he is among the rest. */
  seats: {
    low: [0.25, 0.9],
    strings: [-0.3, 0.62],
    solo: [0.12, 0.85],
    short: [0.1, 0.8],
    horn: [-0.2, 0.7],
    cornet: [0.2, 0.55],
    pipes: [0.08, 0.5],
    drone: [0.08, 0.5],
    fife: [0.15, 0.5],
    zurna: [0.08, 0.5],
    timpani: [-0.1, 0.55],
    timpaniRoll: [-0.1, 0.5],
    tap: [0.18, 0.4],
    stroke: [0.18, 0.45],
    roll: [0.18, 0.45],
    bassDrum: [0, 0.75],
    cymbal: [-0.25, 0.3],
  } satisfies Record<Instrument, [number, number]>,
};
/** The players every army has; its own field music comes on top. */
const band: Instrument[] = [
  "short",
  "low",
  "timpani",
  "tap",
  "stroke",
  "bassDrum",
  "roll",
  "strings",
  "horn",
  "cornet",
  "timpaniRoll",
  "cymbal",
  "solo",
];

// `call`: part of an accent, which a bigger one on the same beat replaces.
type Queued = Note & { when: number; call?: boolean };

export class BattleMusic {
  readonly director = new MusicDirector();
  private mix?: { out: GainNode; dry: GainNode; hall: ConvolverNode };
  private seats = new Map<Instrument, AudioNode>();
  private queue: Queued[] = [];
  private playing = new Set<{ source: AudioBufferSourceNode; gain: GainNode }>();
  private faction: FactionId = "british";
  private bank?: SoundBank;
  private wanted = false;
  private level = 0;
  /** When the next bar starts on the audio clock; 0 when the band isn't playing. */
  private bar = 0;
  private from = 0;
  private plan: BarPlan = { passage: "silent", strain: 0, bar: 0 };
  private heardAt = 0;
  private waiting = 0;
  private over = false;
  private taken = 0;
  stats = { notes: 0, missing: 0, late: 0, bars: {} as Record<string, number>, peak: 0 };

  constructor(
    private context: BaseAudioContext,
    private destination: AudioNode,
  ) {}
  // The hall and the band's own level, built the first time there is a battle to play for.
  private room() {
    if (this.mix) return this.mix;
    const c = this.context,
      out = c.createGain(),
      dry = c.createGain(),
      hall = c.createConvolver(),
      wet = c.createGain();
    out.gain.value = this.level * musicMix.level;
    wet.gain.value = musicMix.hall;
    hall.normalize = false;
    dry.connect(out).connect(this.destination);
    dry.connect(hall).connect(wet).connect(out);
    return (this.mix = { out, dry, hall });
  }
  /** The Music slider, 0..1. Silent, the band isn't even rendered. */
  volume(level: number) {
    this.level = Math.max(0, Math.min(1, level));
    this.mix?.out.gain.setTargetAtTime(this.level * musicMix.level, this.context.currentTime, 0.08);
    if (this.level > 0) this.fetch();
    else this.hush(0.1);
  }
  /** A battle is about to start for a soldier of this army. */
  prepare(bank: SoundBank, faction: FactionId) {
    this.bank = bank;
    this.faction = faction;
    this.wanted = true;
    if (this.level > 0) this.fetch();
  }
  private fetch() {
    if (!this.bank || !this.wanted) return;
    this.bank.want(...[...fieldInstruments(this.faction), ...band].map((i) => `music:${i}`), `music:hall:${this.context.sampleRate}`);
  }
  /** Stops everything and forgets the battle. */
  reset() {
    this.hush(0.25);
    this.director.reset();
    this.wanted = this.over = false;
    this.waiting = this.heardAt = 0;
    this.stats = { notes: 0, missing: 0, late: 0, bars: {}, peak: 0 };
  }
  private hush(seconds: number) {
    const t = this.context.currentTime;
    this.queue = [];
    this.bar = 0;
    for (const { source, gain } of this.playing) {
      gain.gain.cancelScheduledValues(t);
      gain.gain.setTargetAtTime(0, t, seconds / 3);
      source.stop(t + seconds * 1.5);
    }
  }
  /** Something happened that quickens the pulse. */
  stir(amount: number) {
    if (amount > 0) this.director.stir(amount);
  }
  /** A flag won or lost: a call over the top, on the next beat. */
  accent(kind: Accent) {
    if (!this.live || this.over || this.plan.passage === "muster") return;
    const now = this.context.currentTime + 0.03,
      beat = Math.max(0, Math.ceil((now - this.from) / beatSeconds));
    this.queue = this.queue.filter((n) => !n.call);
    this.put(accent(kind, this.plan.strain, this.plan.bar), this.bar ? this.from + beat * beatSeconds : now, true);
  }
  /** The battle is over. Its last notes are all set down at once, since nothing calls update() behind the results. */
  finish(result: "won" | "lost" | "drawn") {
    if (!this.live || this.over) return;
    this.hush(0.5);
    this.over = true;
    this.put(finale(result, this.faction), this.context.currentTime + 0.35);
    this.start(Infinity);
  }
  /** The battle is over and something else has the last word (a bugle). */
  stop() {
    this.hush(1.2);
    this.over = true;
  }
  /** Every frame of the battle. */
  update(now: Situation) {
    const t = this.context.currentTime;
    if (this.heardAt) this.director.cool(Math.max(0, t - this.heardAt));
    this.heardAt = t;
    if (!this.live || this.over) return;
    if (this.waiting > 0 && now.waiting === 0) {
      // The whistle: drop the waiting where it stands and come in together.
      this.hush(0.12);
      this.director.charge();
      this.put(overTheTop(), t + 0.05);
      this.bar = t + 0.05;
    }
    this.waiting = now.waiting;
    // Starting up, or back from a tab nobody was looking at.
    if (!this.bar || this.bar < t - 0.2) this.bar = t + 0.05;
    while (this.bar < t + musicMix.ahead) {
      this.plan = this.director.next(now);
      const { passage } = this.plan;
      this.stats.bars[passage] = (this.stats.bars[passage] ?? 0) + 1;
      this.from = this.bar;
      this.put(
        writeBar({ ...this.plan, faction: this.faction, near: 1 - Math.max(0, now.waiting - barSeconds / 2) / directorRules.muster }),
        this.bar,
      );
      this.bar += barSeconds;
    }
    this.start(t + musicMix.ahead);
  }
  private get live() {
    return this.level > 0 && !!this.bank && this.wanted;
  }
  private put(notes: Note[], at: number, call = false) {
    for (const n of notes) this.queue.push({ ...n, when: at + n.at * beatSeconds, call });
  }
  private start(until: number) {
    const later: Queued[] = [];
    for (const n of this.queue) {
      if (n.when > until) later.push(n);
      else this.sound(n);
    }
    this.queue = later;
  }
  private seat(instrument: Instrument) {
    let node = this.seats.get(instrument);
    if (!node) {
      const c = this.context,
        [pan, level] = musicMix.seats[instrument],
        gain = c.createGain(),
        side = c.createStereoPanner();
      gain.gain.value = level;
      side.pan.value = pan;
      gain.connect(side).connect(this.room().dry);
      this.seats.set(instrument, (node = gain));
    }
    return node;
  }
  private sound(n: Queued) {
    const c = this.context,
      bank = this.bank!;
    const { hall } = this.room();
    if (!hall.buffer) hall.buffer = bank.take("music:hall", 0) ?? null;
    let buffer: AudioBuffer | undefined,
      bend = 1;
    if (isPitched(n.instrument)) {
      const { pitch, bend: by } = nearest(n.instrument, n.pitch!);
      buffer = bank.take(`music:${n.instrument}:${pitch}`, 0);
      bend = by;
    } else buffer = bank.take(`music:${n.instrument}`, this.taken++ % drumTakes[n.instrument]);
    // Still being rendered: the band comes in as its players arrive.
    if (!buffer) {
      this.stats.missing++;
      return;
    }
    const when = Math.max(n.when, c.currentTime);
    if (when > n.when + 0.05) {
      this.stats.late++;
      return;
    }
    const source = c.createBufferSource(),
      gain = c.createGain(),
      ring = buffer.duration / bend;
    source.buffer = buffer;
    source.playbackRate.value = bend;
    gain.gain.value = n.level;
    source.connect(gain).connect(this.seat(n.instrument));
    source.start(when);
    // Held notes let go; struck ones ring out.
    if (isPitched(n.instrument) && n.instrument !== "timpani" && n.instrument !== "short") {
      const release =
          n.instrument === "pipes" || n.instrument === "zurna" ? 0.012 : n.instrument === "low" || n.instrument === "strings" ? 0.16 : 0.07,
        end = when + Math.min(n.beats * beatSeconds, ring - release * 4);
      gain.gain.setValueAtTime(n.level, when);
      gain.gain.setTargetAtTime(0, end - release * 0.5, release);
      source.stop(end + release * 6);
    }
    const voice = { source, gain };
    this.playing.add(voice);
    this.stats.notes++;
    this.stats.peak = Math.max(this.stats.peak, this.playing.size);
    source.onended = () => {
      this.playing.delete(voice);
      source.disconnect();
      gain.disconnect();
    };
  }
}
