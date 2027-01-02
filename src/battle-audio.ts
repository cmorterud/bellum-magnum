import { shotVoice, mechanicalVoice } from "./weapon-sound";
import { bugleFundamental, bugleNotes, type BugleCall } from "./battle-endings";
import { publicAsset } from "./public-assets";
import type { CoopVoiceLine, SoundCue } from "./battlefield";
import { treeLandTime } from "./environment-effects";
import { forestVoice } from "./forest-sound";
import type { V3 } from "./engine/vec";
import { shellVoices } from "./shell-sound";
import type { FortAcoustics } from "./fort-acoustics";
import { AircraftAudio } from "./aircraft-audio";
import { VoiceBank } from "./voice-bank";
import { SoundFocus, dangerOf, emphasis, shotKinds, stepKinds } from "./sound-focus";
import { TankAudio } from "./tank-audio";
import { SoundBank } from "./sound-bank";
import { BattleMusic } from "./battle-music";
import type { FactionId } from "./loadouts";
import { farKey, rangeOf, shotKey, type BlastKey } from "./gun-voices";
import type { Space } from "./gun-synth";

// Shots, blasts, snaps and impacts from the sound bank: how far each is
// heard at full level and how fast it falls away, how many far-off and
// middle-distance voices may sound at once, and the echo's share.
export const sampledRules = {
  shotRef: 12,
  shotRolloff: 0.7,
  blastRef: 22,
  blastRolloff: 0.6,
  maxFar: 8,
  maxMid: 16,
  maxFlames: 3,
  wet: 0.36,
  wetReach: 60,
  // The nearest enemy shots go through the browser's model of the head and
  // ears (HRTF), which tells front from behind as well as left from right on
  // headphones. It costs more than a plain pan, so only this many at once.
  placed: 6,
  placedReach: 150,
  // The echo comes from all round, so close enemy fire sends less to it, and
  // what it does send leans to the gun's side: this share within `clearTo`
  // metres, back to all of it at `clearBy`.
  clearShare: 0.35,
  clearTo: 60,
  clearBy: 120,
};
/** How much of its usual echo an enemy shot keeps at this distance. */
export function shotEcho(distance: number) {
  const { clearShare, clearTo, clearBy } = sampledRules,
    t = Math.max(0, Math.min(1, (distance - clearTo) / (clearBy - clearTo)));
  return clearShare + (1 - clearShare) * t;
}

// Local synthesized effects and two bundled wordless co-op calls; no microphone or speech service.
// Sounds of the place rather than the fight: the Ambience slider's share.
const ambientKinds = new Set<SoundCue["kind"]>([
  "drip",
  "leaves",
  "forestWind",
  "forestCreak",
  "branchSnap",
  "distantBattle",
  "wireWind",
  "distantGun",
  "churchBell",
  "steam",
]);

export class BattleAudio {
  readonly context: AudioContext;
  readonly capture: MediaStreamAudioDestinationNode;
  /** Everything the player hears, on its way to him: a clip listens here (src/app/clip-keeper.ts). */
  readonly out: AudioNode;
  private world: BiquadFilterNode;
  private worldGain: GainNode;
  private bank?: SoundBank;
  // Enemy shots sounding now through HRTF.
  private placed = 0;
  private spaces?: {
    send: GainNode;
    outdoor: ConvolverNode;
    outdoorOut: GainNode;
    trench: ConvolverNode;
    trenchOut: GainNode;
    kind: Space;
    loaded: Space | "";
    trenchLoaded: boolean;
  };
  private ringing?: { gain: GainNode; oscillators: OscillatorNode[] };
  private flames = new Map<number, { source: AudioBufferSourceNode; gain: GainNode; pan: PannerNode; last: number }>();
  private tiers: Record<"far" | "mid", (() => void)[]> = { far: [], mid: [] };
  private master: GainNode;
  /** Eight seconds of it, for effects made elsewhere (src/horde/sound.ts). */
  readonly noise: AudioBuffer;
  private voices = new Map<() => void, number>();
  private running = false;
  private speech = new Map<string, () => void>();
  private speechBuffers = new Map<string, AudioBuffer>();
  private coopSpeechLoading?: Promise<void>;
  private fort?: { send: GainNode; passage: GainNode; cistern: GainNode; wind: GainNode; mix: FortAcoustics };
  stats = {
    stolen: 0,
    played: 0,
    dropped: 0,
    peakVoices: 0,
    spatial: 0,
    occluded: 0,
    byKind: {} as Record<string, number>,
    voiceMissing: 0,
    sampled: 0,
    tierStolen: 0,
  };
  constructor() {
    const c = (this.context = new AudioContext());
    this.world = c.createBiquadFilter();
    this.world.type = "lowpass";
    this.world.frequency.value = 18000;
    this.worldGain = c.createGain();
    this.master = c.createGain();
    this.master.gain.value = 0.65;
    const limiter = c.createDynamicsCompressor();
    limiter.threshold.value = -18;
    limiter.knee.value = 12;
    limiter.ratio.value = 12;
    limiter.attack.value = 0.003;
    limiter.release.value = 0.15;
    this.world.connect(this.worldGain).connect(this.master).connect(limiter);
    // Weather, wind, the distant front and bells: their own level (Controls, "Ambience").
    this.ambient = c.createGain();
    this.battle = c.createGain();
    this.battle.connect(this.world);
    // What drops back while the nearest danger is heard, the ambience with it (src/sound-focus.ts).
    this.focus = new SoundFocus(c, this.battle, c.createGain());
    this.men = new VoiceBank(c, { own: this.battle, rest: this.focus.rest });
    this.ambient.connect(this.focus.ambience).connect(this.world);
    limiter.connect(c.destination);
    this.out = limiter;
    // An offline render (the listening-clip harness) has no stream to capture.
    this.capture =
      typeof (c as Partial<AudioContext>).createMediaStreamDestination === "function"
        ? c.createMediaStreamDestination()
        : ((c as BaseAudioContext).createGain() as unknown as MediaStreamAudioDestinationNode);
    limiter.connect(this.capture);
    this.noise = c.createBuffer(1, c.sampleRate * 8, c.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    this.tanks = new TankAudio(c, this.battle, this.noise);
    this.motorcycles = new TankAudio(c, this.battle, this.noise);
    this.planes = new AircraftAudio(c, this.ambient, this.noise);
    // Beside the world, not in it: a blast that deafens the soldier doesn't muffle the band.
    this.music = new BattleMusic(c, this.master);
  }
  // The score (src/battle-music.ts), under its own slider and outside the voice budget.
  readonly music: BattleMusic;
  // Patrol cars (src/sidecar.ts): the same engine beds tuned to a light
  // four-cylinder (sidecarEngineVoice).
  readonly motorcycles: TankAudio;
  // Tank engines and tracks (src/tank-audio.ts), outside the voice budget.
  readonly tanks: TankAudio;
  private readonly planes: AircraftAudio;
  // Rain: a steady bed of noise outside the voice budget, a high hiss of
  // drops on mud and water over a low drumming on helmets and groundsheets.
  // `level` follows the shower (src/weather.ts rainIntensity).
  private rainBed?: { sources: AudioBufferSourceNode[]; gain: GainNode; hiss: GainNode };
  rain(on: boolean, level = 1) {
    const c = this.context;
    if (!on) {
      if (this.rainBed) {
        const bed = this.rainBed;
        this.rainBed = undefined;
        bed.gain.gain.setTargetAtTime(0, c.currentTime, 0.2);
        for (const source of bed.sources) source.stop(c.currentTime + 1.2);
      }
      return;
    }
    if (!this.rainBed) {
      const gain = c.createGain(),
        hiss = c.createGain();
      gain.gain.value = 0;
      const voice = (rate: number, type: BiquadFilterType, frequency: number, q: number, level: number, out: AudioNode) => {
        const source = c.createBufferSource(),
          filter = c.createBiquadFilter(),
          g = c.createGain();
        source.buffer = this.noise;
        source.loop = true;
        source.playbackRate.value = rate;
        filter.type = type;
        filter.frequency.value = frequency;
        filter.Q.value = q;
        g.gain.value = level;
        source.connect(filter).connect(g).connect(out);
        source.start(c.currentTime, Math.random() * 7);
        return source;
      };
      hiss.connect(gain);
      const sources = [
        voice(1, "bandpass", 5200, 0.35, 0.55, hiss),
        voice(0.83, "highpass", 2400, 0.5, 0.28, hiss),
        voice(0.61, "lowpass", 700, 0.6, 0.6, gain),
      ];
      gain.connect(this.ambient);
      this.rainBed = { sources, gain, hiss };
    }
    const t = c.currentTime;
    this.rainBed.gain.gain.setTargetAtTime(0.015 + 0.105 * level, t, 0.6);
    this.rainBed.hiss.gain.setTargetAtTime(0.7 + 0.5 * level, t, 0.6);
  }
  /** Aircraft overhead: `level` 0..1 from distance, `pitch` the Doppler ratio. */
  aircraft(level: number, pitch = 1) {
    this.planes.hear(level, pitch);
  }
  // Start building the sound bank for a battle: the core sounds, the space
  // it is heard in, the voices of the weapons its soldiers carry, and last
  // the band that plays for `army`, where there is to be music.
  prepare(space: Space, weaponIds: Iterable<string | undefined> = [], foleyPitches: Iterable<number> = [], army?: FactionId) {
    this.bank ??= new SoundBank(this.context);
    const rate = this.context.sampleRate;
    this.bank.want(`space:${space}:${rate}`, `space:trench:${rate}`);
    this.bank.core();
    const groups = new Set<string>();
    for (const id of weaponIds) {
      if (!id) continue;
      const key = shotKey("rifle", id);
      groups.add(`shot:${key}`);
      groups.add(`far:${farKey(key)}`);
    }
    for (const pitch of foleyPitches) groups.add(`foley:${pitch.toFixed(2)}`);
    this.bank.want(...groups);
    this.setupSpaces(space);
    if (army) this.music.prepare(this.bank, army);
    return this.bank.ready();
  }
  get bankStats() {
    return this.bank?.stats;
  }
  // How shut in the listener is (0 open ground .. 1 deep in a trench or a
  // crater): the trench's slap-back fades in and the open echo thins a little.
  surroundings(enclosed: number) {
    const s = this.spaces;
    if (!s) return;
    this.loadSpaces();
    const t = this.context.currentTime,
      e = Math.max(0, Math.min(1, enclosed));
    s.trenchOut.gain.setTargetAtTime(e * 0.9, t, 0.25);
    s.outdoorOut.gain.setTargetAtTime(1 - e * 0.35, t, 0.25);
  }
  private setupSpaces(kind: Space) {
    const c = this.context;
    if (!this.spaces) {
      const send = c.createGain(),
        outdoor = c.createConvolver(),
        trench = c.createConvolver();
      const outdoorOut = c.createGain(),
        trenchOut = c.createGain();
      outdoor.normalize = trench.normalize = false;
      trenchOut.gain.value = 0;
      this.focus.restEcho.connect(send);
      send.connect(outdoor).connect(outdoorOut).connect(this.world);
      send.connect(trench).connect(trenchOut).connect(this.world);
      this.spaces = { send, outdoor, outdoorOut, trench, trenchOut, kind, loaded: "", trenchLoaded: false };
    }
    this.spaces.kind = kind;
    this.loadSpaces();
  }
  // Hand the convolvers their impulse responses once the bank has them, one a
  // call: the browser works each out at once, 22 ms for the pair in the first second.
  private loadSpaces() {
    const s = this.spaces,
      bank = this.bank;
    if (!s || !bank) return;
    if (s.loaded !== s.kind) {
      const ir = bank.take(`space:${s.kind}`, 0);
      if (ir) {
        s.outdoor.buffer = ir;
        s.loaded = s.kind;
        return;
      }
    }
    if (!s.trenchLoaded) {
      const ir = bank.take("space:trench", 0);
      if (ir) {
        s.trench.buffer = ir;
        s.trenchLoaded = true;
      }
    }
  }
  // For effects synthesized elsewhere (src/charge-audio.ts): the spatial mix
  // bus, and whether the battle is running.
  get bus(): AudioNode {
    return this.battle;
  }
  get live() {
    return this.running;
  }
  /** How far from the listener a place is (m). */
  far(at: V3) {
    return Math.hypot(at.x - this.heard.x, at.y - this.heard.y, at.z - this.heard.z);
  }
  prepareCoopVoices() {
    this.coopSpeechLoading ??= Promise.all([this.loadVoice("hold-line"), this.loadVoice("on-me")]).then(() => {});
    return this.coopSpeechLoading;
  }
  private async loadVoice(line: CoopVoiceLine) {
    await Promise.all(
      [0, 1].map(async (variant) => {
        const key = `${line}-${variant}`;
        try {
          const response = await fetch(publicAsset(`audio/voices/${key}.wav`));
          if (response.ok) this.speechBuffers.set(key, await this.context.decodeAudioData(await response.arrayBuffer()));
        } catch {
          /* Missing speech must not interrupt the game or replay late. */
        }
      }),
    );
  }
  // The two mixes under the battlefield volume (Controls): the fighting, and the ambience.
  private readonly ambient: GainNode;
  private readonly battle: GainNode;
  private readonly focus: SoundFocus;
  /** The recorded voices of the soldiers. */
  readonly men: VoiceBank;
  private mixBus(cue: SoundCue) {
    return ambientKinds.has(cue.kind) ? this.ambient : this.focus.back(cue) ? this.focus.rest : this.battle;
  }
  mix(levels: { battle: number; ambience: number; music?: number }) {
    const t = this.context.currentTime,
      clamp = (v: number) => Math.max(0, Math.min(1.5, v));
    this.battle.gain.setTargetAtTime(clamp(levels.battle), t, 0.02);
    this.ambient.gain.setTargetAtTime(clamp(levels.ambience), t, 0.02);
    if (levels.music !== undefined) this.music.volume(levels.music);
  }
  volume(value: number) {
    this.master.gain.setTargetAtTime(Math.max(0, Math.min(1, value)), this.context.currentTime, 0.02);
  }
  resume() {
    this.running = true;
    void this.men.load();
    this.start();
  }
  /** An iPhone refuses while a call or another app has the sound; the next touch asks again (`wake`). */
  private start() {
    this.context.resume().catch(() => {});
  }
  /** The browser is keeping the battle silent until a click or a key. */
  get heldBack() {
    return this.running && this.context.state !== "running";
  }
  /** Sound the browser held back until the player did something (a controller's first press, in some browsers). */
  wake() {
    if (this.heldBack) this.start();
  }
  pause() {
    this.running = false;
    for (const stop of [...this.voices.keys()]) stop();
    this.men.silence();
    void this.context.suspend();
  }
  reset() {
    for (const stop of [...this.voices.keys()]) stop();
    this.planes.silence();
    this.men.silence();
    this.focus.reset();
    this.tanks.silence();
    this.music.reset();
    this.stats = {
      stolen: 0,
      played: 0,
      dropped: 0,
      peakVoices: 0,
      spatial: 0,
      occluded: 0,
      byKind: {},
      voiceMissing: 0,
      sampled: 0,
      tierStolen: 0,
    };
    for (const id of [...this.flames.keys()]) this.endFlame(id, 0);
    this.muffle(0);
    if (this.fort) {
      const { passage, cistern, wind } = this.fort;
      const time = this.context.currentTime;
      for (const gain of [passage, cistern, wind]) {
        gain.gain.cancelScheduledValues(time);
        gain.gain.setValueAtTime(0, time);
      }
      this.fort.mix = { passage: 0, cistern: 0, yard: 0 };
    }
  }
  listener(at: V3, yaw: number, pitch: number) {
    const l = this.context.listener,
      t = this.context.currentTime;
    for (const [id, flame] of this.flames) if (t - flame.last > 0.22) this.endFlame(id, t);
    const fx = Math.sin(yaw) * Math.cos(pitch),
      fy = Math.sin(pitch),
      fz = -Math.cos(yaw) * Math.cos(pitch),
      ux = -Math.sin(yaw) * Math.sin(pitch),
      uy = Math.cos(pitch),
      uz = Math.cos(yaw) * Math.sin(pitch);
    this.heard = { x: at.x, y: at.y, z: at.z };
    // Firefox's listener has no AudioParams (positionX is undefined), only the
    // older setPosition/setOrientation: reaching for them threw every frame
    // and froze the battle at its countdown (2026-12-19).
    if (!l.positionX) {
      l.setPosition(at.x, at.y, at.z);
      l.setOrientation(fx, fy, fz, ux, uy, uz);
      return;
    }
    l.positionX.setValueAtTime(at.x, t);
    l.positionY.setValueAtTime(at.y, t);
    l.positionZ.setValueAtTime(at.z, t);
    l.forwardX.setValueAtTime(fx, t);
    l.forwardY.setValueAtTime(fy, t);
    l.forwardZ.setValueAtTime(fz, t);
    l.upX.setValueAtTime(ux, t);
    l.upY.setValueAtTime(uy, t);
    l.upZ.setValueAtTime(uz, t);
  }
  /** Where the listener was last put (Firefox can't be asked). */
  private heard = { x: 0, y: 0, z: 0 };
  muffle(amount: number) {
    const t = this.context.currentTime;
    this.world.frequency.setTargetAtTime(18000 * Math.pow(0.065, amount), t, 0.035);
    this.worldGain.gain.setTargetAtTime(1 - amount * 0.28, t, 0.035);
    this.ring(amount);
  }
  // The ears ringing after a close blast: two high tones beating against each
  // other, in the head rather than the world, so the muffling never dulls them.
  private ring(amount: number) {
    const c = this.context;
    if (amount < 0.04 && !this.ringing) return;
    if (!this.ringing) {
      const gain = c.createGain();
      gain.gain.value = 0;
      gain.connect(this.master);
      const oscillators = [3920, 3933, 7850].map((f, i) => {
        const o = c.createOscillator(),
          g = c.createGain();
        o.type = "sine";
        o.frequency.value = f;
        g.gain.value = i === 2 ? 0.15 : 0.5;
        o.connect(g).connect(gain);
        o.start();
        return o;
      });
      this.ringing = { gain, oscillators };
    }
    this.ringing.gain.gain.setTargetAtTime(Math.pow(Math.max(0, amount - 0.03), 1.6) * 0.03, c.currentTime, amount > 0.5 ? 0.02 : 0.35);
  }
  fortRoom(mix: FortAcoustics) {
    const c = this.context;
    if (!this.fort) {
      const send = c.createGain();
      const reflection = (seconds: number, firstTap: number, cutoff: number) => {
        const length = Math.round(c.sampleRate * seconds);
        const impulse = c.createBuffer(2, length, c.sampleRate);
        const noise = this.noise.getChannelData(0);
        for (let channel = 0; channel < 2; channel++) {
          const data = impulse.getChannelData(channel);
          const lead = Math.round(c.sampleRate * (firstTap + channel * 0.004));
          const scale = 1 / Math.sqrt(c.sampleRate * 0.025);
          data[lead] = 0.24;
          for (let i = lead + 1; i < length; i++) {
            const decay = (1 - (i - lead) / (length - lead)) ** 4;
            data[i] = noise[(i + channel * c.sampleRate) % noise.length] * decay * scale;
          }
        }
        const room = c.createConvolver();
        room.normalize = false;
        room.buffer = impulse;
        const damp = c.createBiquadFilter(),
          gain = c.createGain();
        damp.type = "lowpass";
        damp.frequency.value = cutoff;
        gain.gain.value = 0;
        send.connect(room).connect(damp).connect(gain).connect(this.world);
        return gain;
      };
      const passage = reflection(0.27, 0.026, 2600),
        cistern = reflection(0.88, 0.047, 4200);
      const wind = c.createGain(),
        windBand = c.createBiquadFilter(),
        air = c.createBufferSource();
      wind.gain.value = 0;
      windBand.type = "bandpass";
      windBand.frequency.value = 440;
      windBand.Q.value = 0.7;
      air.buffer = this.noise;
      air.loop = true;
      air.playbackRate.value = 0.62;
      air.connect(windBand).connect(wind).connect(this.ambient);
      air.start();
      this.fort = { send, passage, cistern, wind, mix: { passage: 0, cistern: 0, yard: 0 } };
    }
    const fort = this.fort;
    const levels = { passage: [fort.passage, 0.2], cistern: [fort.cistern, 0.29], yard: [fort.wind, 0.045] } as const;
    for (const zone of ["passage", "cistern", "yard"] as const) {
      const level = mix[zone];
      const previous = fort.mix[zone];
      if (level === previous || (level > 0 && level < 1 && Math.abs(level - previous) < 0.01)) continue;
      fort.mix[zone] = level;
      const [gain, volume] = levels[zone];
      gain.gain.setTargetAtTime(level * volume, c.currentTime, 0.12);
    }
  }
  play(cue: SoundCue) {
    if (!this.running) return;
    const danger = dangerOf(cue),
      instant = cue.local || cue.arrived || cue.kind === "crack" || cue.kind === "incoming" || stepKinds.has(cue.kind);
    if (danger) this.focus.hear(cue, this.context.currentTime + (cue.delay ?? 0) + (instant ? 0 : cue.distance / 343));
    cue = { ...cue, volume: cue.volume * emphasis(cue) };
    if (cue.kind === "incoming") return this.incoming(cue);
    // A comrade's "Hold the line" is a man's own shout, once one is recorded.
    if (cue.line === "hold-line") {
      const { distance, occluded, volume } = cue;
      if (this.men.say({ sound: "shout", actor: cue.seed, at: cue.local ? null : cue.at, distance, occluded, volume })) return;
    }
    if (this.bank && this.sampled(cue)) return;
    // Until the bank has them, the new voices borrow the old synthesis.
    if (cue.kind === "impact" || cue.kind === "ricochet") return;
    if (cue.kind === "fieldGun" || cue.kind === "tankGun") cue = { ...cue, kind: "artillery" };
    else if (cue.kind === "gasShell") cue = { ...cue, kind: "grenade" };
    else if (cue.kind === "mortarLaunch") cue = { ...cue, kind: "grenade", volume: cue.volume * 0.4 };
    if (cue.kind === "churchBell") return this.churchBell(cue);
    const speech = cue.kind === "voice";
    const voiceVariant = Math.abs(cue.seed) % 2;
    // Each seat's voice can overlap the others when a teammate answers immediately.
    const channel = `coop-${Math.abs(cue.seed) % 4}`;
    const background = ["forestWind", "forestCreak", "distantBattle", "wireWind", "distantGun"].includes(cue.kind);
    const forest = forestVoice(cue.kind);
    if (speech && this.speech.has(channel)) return;
    const spoken = speech ? this.speechBuffers.get(`${cue.line}-${voiceVariant}`) : undefined;
    if (speech && !spoken) {
      this.stats.voiceMissing++;
      return;
    }
    // Seats 3 and 4 reuse the two recorded voices, pitched down and up.
    const seat = Math.abs(cue.seed) % 4;
    const speechRate = 0.97 + (Math.abs(cue.seed) % 5) * 0.012 + (speech && seat >= 2 ? (seat === 2 ? -0.09 : 0.09) : 0);
    const important =
      speech || danger || (cue.local && !background) || ["crack", "artillery", "grenade", "whistle", "timber"].includes(cue.kind);
    const priority = ["artillery", "grenade"].includes(cue.kind)
      ? 3
      : speech || danger || (cue.local && !background)
        ? 2
        : ["whistle", "timber"].includes(cue.kind)
          ? 1
          : 0;
    // The player's own gunfire must never drop out of a long burst.
    const ownShot = !!cue.local && ["rifle", "serviceRifle", "machineGun", "pistol", "heavyGun"].includes(cue.kind);
    if (this.voices.size >= (important ? 40 : 28)) {
      const victim = [...this.voices.entries()].sort((a, b) => a[1] - b[1]).find(([, rank]) => rank < priority);
      if (victim && (priority === 3 || speech || danger || ownShot)) {
        victim[0]();
        this.stats.stolen++;
      } else {
        this.stats.dropped++;
        return;
      }
    }
    this.stats.played++;
    this.stats.byKind[cue.kind] = (this.stats.byKind[cue.kind] ?? 0) + 1;
    this.stats.spatial += Number(!cue.local);
    this.stats.occluded += Number(!!cue.occluded);
    const c = this.context;
    const explosion = cue.kind === "artillery" || cue.kind === "grenade";
    const wet = cue.kind === "splash" || cue.kind === "drip";
    // A stride through rain-soaked mud: a heavy squelch, then the boot sucked free.
    const sludge = cue.kind === "sludge";
    const foot = wet || sludge || ["mud", "wood", "concrete", "leaves"].includes(cue.kind);
    const heavy = cue.kind === "heavyGun";
    const rifle = cue.kind === "rifle" || cue.kind === "serviceRifle" || cue.kind === "machineGun" || cue.kind === "pistol" || heavy;
    const brass = cue.kind === "brass",
      steam = cue.kind === "steam";
    const melee = cue.kind === "meleeSwing" || cue.kind === "meleeHit";
    const mechanism = ["bolt", "clip", "equip", "magazine"].includes(cue.kind);
    const mechanical = mechanism ? mechanicalVoice(cue.kind, cue.action, cue.weaponId) : undefined;
    const shotPitch = shotVoice(cue.weaponId);
    const whistle = cue.kind === "whistle";
    const crack = cue.kind === "crack";
    const distant = Math.min(1, cue.distance / 100);
    const length =
      forest?.length ??
      (mechanical
        ? mechanical.length
        : brass
          ? 0.26
          : steam
            ? 1.4
            : heavy
              ? 0.2 + distant * 0.4
              : cue.kind === "flame"
                ? 0.14
                : melee
                  ? cue.kind === "meleeSwing"
                    ? 0.17
                    : 0.11
                  : speech
                    ? spoken!.duration / speechRate
                    : explosion
                      ? cue.kind === "artillery"
                        ? 2.4
                        : 1.6
                      : mechanism
                        ? cue.kind === "clip"
                          ? 0.16
                          : 0.09
                        : whistle
                          ? 0.75
                          : rifle
                            ? cue.kind === "machineGun"
                              ? 0.11 + distant * 0.25
                              : 0.16 + distant * 0.42
                            : crack
                              ? 0.065
                              : foot
                                ? wet
                                  ? 0.23
                                  : sludge
                                    ? 0.3
                                    : 0.16
                                : cue.kind === "timber"
                                  ? treeLandTime + 0.55
                                  : 0.65);
    const delay = (cue.delay ?? 0) + (cue.local || crack || foot || whistle || cue.arrived ? 0 : Math.min(0.35, cue.distance / 343));
    const start = c.currentTime + delay;
    const end = start + length;
    const filter = c.createBiquadFilter();
    filter.type = forest
      ? forest.band
        ? "bandpass"
        : "lowpass"
      : crack || whistle || mechanism || brass || steam
        ? "bandpass"
        : "lowpass";
    filter.Q.value = brass ? 9 : steam ? 0.6 : whistle ? 7 : cue.kind === "wireWind" ? 9 : cue.kind === "wireSnag" ? 6 : crack ? 0.8 : 0.5;
    filter.frequency.value =
      forest?.frequency ??
      (mechanical
        ? mechanical.frequency
        : brass
          ? 4600 + (Math.abs(cue.seed * 37) % 7) * 160
          : steam
            ? 5200
            : heavy
              ? 9000 * shotPitch * (1 - distant * 0.85)
              : cue.kind === "flame"
                ? 1500
                : melee
                  ? cue.kind === "meleeSwing"
                    ? 2400
                    : 650
                  : mechanism
                    ? cue.kind === "clip"
                      ? 2800
                      : 1800
                    : cue.kind === "serviceRifle"
                      ? 13000 * (1 - distant * 0.85)
                      : whistle
                        ? 1700
                        : crack
                          ? 2800
                          : explosion
                            ? cue.kind === "artillery"
                              ? 12000
                              : 8500
                            : cue.kind === "mud"
                              ? 420
                              : sludge
                                ? 360
                                : cue.kind === "wood"
                                  ? 1900
                                  : wet
                                    ? 3700
                                    : foot
                                      ? 2400
                                      : cue.kind === "timber"
                                        ? 1700
                                        : speech
                                          ? 4600 * (1 - distant * 0.5)
                                          : 8500 * (1 - distant * 0.85));
    if (cue.occluded) filter.frequency.value = Math.min(filter.frequency.value, explosion ? 2200 : 1100);
    if (explosion) filter.frequency.exponentialRampToValueAtTime(380, start + 0.22);
    if (whistle) filter.frequency.exponentialRampToValueAtTime(420, end);
    const envelope = c.createGain();
    envelope.gain.setValueAtTime(0.0001, start);
    // Mud is the default ground on trench maps, so it is heard on nearly every
    // stride: keep it a soft, dull squelch that sits under the battle.
    const mud = cue.kind === "mud";
    const volume = cue.volume * (mechanical?.volume ?? 1) * (cue.occluded ? 0.48 : 1) * (mud ? 0.5 : sludge ? 0.62 : 1);
    envelope.gain.exponentialRampToValueAtTime(
      Math.max(0.0002, volume),
      start + (forest?.attack ?? (whistle ? 0.1 : steam ? 0.04 : explosion ? 0.001 : mud ? 0.014 : sludge ? 0.022 : 0.004)),
    );
    if (explosion) {
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.35), start + 0.075);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.1), start + 0.45);
    }
    if (rifle && !heavy) {
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.025), start + 0.055);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * (0.08 + distant * 0.18)), start + 0.09);
    }
    if (heavy) {
      // A fuller report that holds, then the slap-back off the trench walls.
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.22), start + 0.05);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.05), start + 0.085);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * (0.2 + distant * 0.2)), start + 0.11);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.06), start + 0.16);
    }
    if (cue.kind === "timber") {
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.12), start + 0.12);
      // The trunk creaks and groans in pulses as it hangs and leans.
      for (const [offset, level] of [
        [0.22, 0.32],
        [0.3, 0.08],
        [0.45, 0.4],
        [0.55, 0.1],
        [0.66, 0.28],
        [0.8, 0.1],
      ])
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), start + offset);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.1), start + treeLandTime - 0.03);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.85), start + treeLandTime + 0.005);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.15), start + treeLandTime + 0.14);
      filter.frequency.setTargetAtTime(cue.occluded ? 300 : 550, start + treeLandTime - 0.02, 0.015);
    }
    if (mud) envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.3), start + 0.06);
    if (sludge) {
      for (const [offset, level] of [
        [0.075, 0.22],
        [0.17, 0.5],
        [0.23, 0.1],
      ])
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), start + offset);
      filter.frequency.exponentialRampToValueAtTime(cue.occluded ? 140 : 190, end);
    }
    // A case rings on landing, bounces once and rattles to rest.
    if (brass)
      for (const [offset, level] of [
        [0.03, 0.08],
        [0.07, 0.7],
        [0.1, 0.06],
        [0.15, 0.35],
        [0.2, 0.03],
      ])
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), start + offset);
    if (steam) {
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.8), start + 0.25);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.35), start + 0.9);
    }
    if (cue.kind === "leaves") {
      for (const [offset, level] of [
        [0.045, 0.28],
        [0.08, 0.7],
        [0.15, 0.18],
      ])
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), start + offset);
    }
    if (wet) {
      for (const [offset, level] of [
        [0.028, 0.3],
        [0.057, 0.6],
        [0.13, 0.1],
      ])
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), start + offset);
      filter.frequency.exponentialRampToValueAtTime(cue.occluded ? 400 : 750, end);
    }
    if (cue.kind === "forestWind") envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.55), start + 3.8);
    if (cue.kind === "forestCreak") {
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.22), start + 0.45);
      envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.65), start + 0.9);
      filter.frequency.exponentialRampToValueAtTime(cue.occluded ? 160 : 240, end);
    }
    if (cue.kind === "wireWind") envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.4), start + 3.2);
    if (cue.kind === "distantGun")
      for (let k = 0; k < 8; k++) {
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume), start + 0.01 + k * 0.12);
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.06), start + 0.07 + k * 0.12);
      }
    if (cue.kind === "distantBattle") {
      for (const [offset, level] of [
        [0.12, 0.12],
        [0.24, 0.6],
        [0.4, 0.08],
        [0.64, 0.3],
        [1, 0.035],
      ])
        envelope.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * level), start + offset);
    }
    if (speech) envelope.gain.setValueAtTime(Math.max(0.0001, volume), end - 0.045);
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    filter.connect(envelope);
    const nodes: AudioNode[] = [filter, envelope];
    let output: AudioNode = this.world;
    if (!cue.local) {
      const pan = c.createPanner();
      pan.panningModel = "equalpower";
      pan.distanceModel = "inverse";
      pan.refDistance = explosion ? 12 : whistle ? 30 : crack ? 2 : speech ? 7 : 5;
      pan.rolloffFactor = 1;
      pan.maxDistance = 160;
      pan.positionX.value = cue.at.x;
      pan.positionY.value = cue.at.y;
      pan.positionZ.value = cue.at.z;
      envelope.connect(pan).connect(this.mixBus(cue));
      nodes.push(pan);
      output = pan;
    } else envelope.connect(this.mixBus(cue));
    // Keep the positional dry cue. Critical warnings and speech stay clear
    // while footsteps, reports, and their impacts pick up room reflections.
    if (this.fort && (this.fort.mix.passage || this.fort.mix.cistern) && (rifle || explosion || foot || mechanism || cue.kind === "debris"))
      (cue.local ? envelope : output).connect(this.fort.send);
    if (speech) {
      const source = c.createBufferSource();
      source.buffer = spoken!;
      source.playbackRate.value = speechRate;
      source.connect(filter);
      let cleaned = false;
      const stop = () => {
        if (cleaned) return;
        cleaned = true;
        source.onended = null;
        source.stop();
        source.disconnect();
        for (const n of nodes) n.disconnect();
        this.voices.delete(stop);
        this.speech.delete(channel);
      };
      source.onended = stop;
      this.speech.set(channel, stop);
      this.voices.set(stop, priority);
      this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
      source.start(start);
      source.stop(end);
      return;
    }
    const noise = c.createBufferSource();
    noise.buffer = this.noise;
    noise.playbackRate.value =
      forest?.rate ??
      mechanical?.rate ??
      ((cue.kind === "serviceRifle" ? 0.78 : 0.92) + Math.abs(Math.sin(cue.seed * 2.4)) * 0.16) * shotPitch;
    noise.loop = true;
    noise.connect(filter);
    noise.start(start, Math.abs(Math.sin(cue.seed)) * 0.15);
    noise.stop(end);
    const sources: AudioScheduledSourceNode[] = [noise];
    if (explosion) {
      // Broadband concussion and a separate unpitched low rumble; no tonal "ping".
      const rumble = c.createBufferSource(),
        low = c.createBiquadFilter(),
        gain = c.createGain();
      rumble.buffer = this.noise;
      rumble.loop = true;
      rumble.playbackRate.value = 0.7;
      low.type = "lowpass";
      low.frequency.value = 180;
      low.Q.value = 0.6;
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(volume * 0.85, start + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      rumble.connect(low).connect(gain).connect(output);
      rumble.start(start, 0.2);
      rumble.stop(end);
      sources.push(rumble);
      nodes.push(rumble, low, gain);
    }
    if (rifle || cue.kind === "wood" || whistle) {
      const body = c.createOscillator(),
        gain = c.createGain();
      body.type = whistle ? "sine" : "triangle";
      body.frequency.setValueAtTime(
        whistle
          ? 1600
          : heavy
            ? 72 * shotPitch
            : cue.kind === "machineGun"
              ? 115
              : explosion
                ? 95
                : rifle
                  ? cue.kind === "serviceRifle"
                    ? 95
                    : 155
                  : 260,
        start,
      );
      body.frequency.exponentialRampToValueAtTime(whistle ? 380 : explosion || heavy ? 32 : 70, end);
      gain.gain.setValueAtTime(Math.max(0.0001, volume * (whistle ? 0.12 : explosion ? 0.6 : heavy ? 0.62 : 0.3)), start);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      body.connect(gain).connect(filter);
      body.start(start);
      body.stop(end);
      sources.push(body);
      nodes.push(gain, body);
    }
    if (heavy && cue.local) {
      // The operator also hears the lock work and the belt jerk through.
      const clatter = c.createBufferSource(),
        band = c.createBiquadFilter(),
        gain = c.createGain();
      clatter.buffer = this.noise;
      clatter.loop = true;
      clatter.playbackRate.value = 1.3 * shotPitch;
      band.type = "bandpass";
      band.frequency.value = 3100 * shotPitch;
      band.Q.value = 3.5;
      gain.gain.setValueAtTime(0.0001, start + 0.035);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.32), start + 0.045);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.04), start + 0.075);
      gain.gain.exponentialRampToValueAtTime(Math.max(0.0001, volume * 0.18), start + 0.09);
      gain.gain.exponentialRampToValueAtTime(0.0001, end);
      clatter.connect(band).connect(gain).connect(output);
      clatter.start(start, Math.abs(Math.sin(cue.seed * 3.1)) * 0.2);
      clatter.stop(end);
      sources.push(clatter);
      nodes.push(clatter, band, gain);
    }
    nodes.push(noise);
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      for (const source of sources) {
        source.onended = null;
        source.stop();
      }
      for (const node of nodes) node.disconnect();
      this.voices.delete(stop);
    };
    noise.onended = stop;
    this.voices.set(stop, priority);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
  }
  // Which bank sound a cue plays, or undefined to leave it to the old synthesis.
  private bankSound(cue: SoundCue):
    | {
        key: string;
        want?: string;
        tier: "near" | "mid" | "far";
        blast: boolean;
        ref: number;
        rolloff: number;
        wet: number;
        priority: number;
      }
    | undefined {
    const bank = this.bank!,
      k = cue.kind;
    const range = cue.local ? "near" : rangeOf(cue.distance);
    const r = sampledRules;
    const pick = (keys: string[]) => keys.find((key) => bank.has(key));
    if (k === "rifle" || k === "serviceRifle" || k === "machineGun" || k === "pistol" || k === "heavyGun") {
      const own = shotKey(k, cue.weaponId),
        general = shotKey(k);
      const key =
        range === "far"
          ? pick([`shot:${farKey(own)}:far`, `shot:${farKey(general)}:far`])
          : pick([`shot:${own}:${range}`, `shot:${general}:${range}`]);
      if (!key) return undefined;
      return {
        key,
        want: range === "far" ? `far:${farKey(own)}` : `shot:${own}`,
        tier: range,
        blast: false,
        ref: r.shotRef,
        rolloff: r.shotRolloff,
        wet: 1,
        priority: cue.local || dangerOf(cue) ? 2 : range === "near" ? 1 : 0,
      };
    }
    if (k === "fieldGun" || k === "tankGun") {
      const key = pick([`shot:${k}:${range}`]);
      return key ? { key, tier: range, blast: true, ref: r.blastRef, rolloff: r.blastRolloff, wet: 1.2, priority: 2 } : undefined;
    }
    if (k === "artillery" || k === "grenade" || k === "gasShell") {
      const kind: BlastKey = k === "gasShell" ? "gas" : (cue.blast ?? (k === "artillery" ? "field" : "grenade"));
      const key = pick([`blast:${kind}:${range}`, `blast:${k === "artillery" ? "field" : "grenade"}:${range}`]);
      return key
        ? { key, tier: range === "far" ? "far" : "near", blast: true, ref: r.blastRef, rolloff: r.blastRolloff, wet: 1.3, priority: 3 }
        : undefined;
    }
    if (k === "mortarLaunch") {
      const key = pick([`launch:${cue.heavy ? 1 : 0}:${range}`]);
      return key ? { key, tier: range, blast: true, ref: r.blastRef * 0.6, rolloff: r.blastRolloff, wet: 1, priority: 1 } : undefined;
    }
    if (k === "crack") {
      const key = pick([cue.subsonic ? "whizz" : "crack", "crack"]);
      return key ? { key, tier: "near", blast: false, ref: 2, rolloff: 1, wet: 0.25, priority: 2 } : undefined;
    }
    if (k === "impact") {
      const key = pick([`impact:${cue.surface ?? "earth"}`]);
      return key ? { key, tier: "near", blast: false, ref: 3, rolloff: 1, wet: 0.5, priority: 0 } : undefined;
    }
    if (k === "ricochet") {
      const key = pick(["ricochet"]);
      return key ? { key, tier: "near", blast: false, ref: 5, rolloff: 1, wet: 0.7, priority: 0 } : undefined;
    }
    if (k === "brass") {
      const key = pick([cue.soft ? "brass:soft" : "brass:hard"]);
      return key ? { key, tier: "near", blast: false, ref: 2, rolloff: 1, wet: 0.2, priority: 0 } : undefined;
    }
    if (k === "bolt" || k === "clip" || k === "equip" || k === "magazine") {
      const pitch = shotVoice(cue.weaponId).toFixed(2);
      const action = cue.action ?? (k === "bolt" ? "boltClose" : k === "equip" ? "draw" : k === "magazine" ? "magazineIn" : "clip");
      const key = pick([`foley:${pitch}:${action}`, `foley:1.00:${action}`, `foley:1:${action}`]);
      if (!bank.has(`foley:${pitch}:${action}`)) bank.want(`foley:${pitch}`);
      return key ? { key, tier: "near", blast: false, ref: 2, rolloff: 1, wet: 0.3, priority: cue.local ? 2 : 0 } : undefined;
    }
    return undefined;
  }
  // Play a cue from the sound bank: one buffer through its level, the air's
  // dulling, its place in the world and a send to the space it is heard in.
  // Returns false to leave the cue to the old synthesis.
  private sampled(cue: SoundCue): boolean {
    if (cue.kind === "flame") return this.flame(cue);
    const sound = this.bankSound(cue);
    if (!sound) return false;
    const bank = this.bank!;
    if (sound.want) bank.want(sound.want);
    const buffer = bank.take(sound.key, cue.seed);
    if (!buffer) return false;
    const ownShot = !!cue.local && shotKinds.has(cue.kind);
    const enemyShot = !cue.local && !!cue.hostile && shotKinds.has(cue.kind);
    // Far and middle-distance reports have their own budget, so a battle
    // raging out on the flanks never crowds out what is close. A new report
    // cuts short the oldest one's roll rather than going unheard, so a
    // distant gun's burst keeps its rhythm.
    const tier = cue.local || sound.priority >= 3 ? undefined : sound.tier === "far" ? "far" : sound.tier === "mid" ? "mid" : undefined;
    if (tier && this.tiers[tier].length >= (tier === "far" ? sampledRules.maxFar : sampledRules.maxMid)) {
      this.tiers[tier].shift()!();
      this.stats.tierStolen++;
    }
    if (this.voices.size >= (sound.priority >= 2 ? 40 : 28)) {
      const victim = [...this.voices.entries()].sort((a, b) => a[1] - b[1]).find(([, rank]) => rank < sound.priority);
      if (victim && (sound.priority >= 2 || ownShot)) {
        victim[0]();
        this.stats.stolen++;
      } else {
        this.stats.dropped++;
        return true;
      }
    }
    this.stats.played++;
    this.stats.sampled++;
    this.stats.byKind[cue.kind] = (this.stats.byKind[cue.kind] ?? 0) + 1;
    this.stats.spatial += Number(!cue.local);
    this.stats.occluded += Number(!!cue.occluded);
    const c = this.context;
    const instant = cue.local || cue.arrived || cue.kind === "crack" || cue.kind === "brass";
    const start = c.currentTime + (cue.delay ?? 0) + (instant ? 0 : cue.distance / 343);
    const source = c.createBufferSource(),
      gain = c.createGain();
    source.buffer = buffer;
    // No two reports alike: each take is played a shade higher or lower.
    source.playbackRate.value = 0.955 + (Math.abs(Math.sin(cue.seed * 12.9898)) % 1) * 0.09;
    const volume = cue.volume * (cue.occluded ? 0.55 : 1) * (sound.blast ? 1 : 1.15);
    gain.gain.value = volume;
    source.connect(gain);
    const nodes: AudioNode[] = [source, gain];
    let output: AudioNode = gain,
      placed = false;
    if (!cue.local) {
      // The air takes the top off with distance, and a wall or a bank more.
      if (sound.tier !== "far" || cue.occluded) {
        const air = c.createBiquadFilter();
        air.type = "lowpass";
        air.Q.value = 0.5;
        air.frequency.value = Math.min(18000 * Math.exp(-cue.distance / 110) + 1400, cue.occluded ? (sound.blast ? 1800 : 1200) : 20000);
        output.connect(air);
        output = air;
        nodes.push(air);
      }
      const pan = c.createPanner();
      placed = enemyShot && cue.distance < sampledRules.placedReach && this.placed < sampledRules.placed;
      this.placed += Number(placed);
      pan.panningModel = placed ? "HRTF" : "equalpower";
      pan.distanceModel = "inverse";
      pan.refDistance = sound.ref;
      pan.rolloffFactor = sound.rolloff;
      pan.maxDistance = 1000;
      pan.positionX.value = cue.at.x;
      pan.positionY.value = cue.at.y;
      pan.positionZ.value = cue.at.z;
      output.connect(pan).connect(this.mixBus(cue));
      nodes.push(pan);
    } else output.connect(this.mixBus(cue));
    // The echo falls away far slower than the direct sound, which is most of
    // what makes a far report sound far.
    if (this.spaces && sound.wet > 0) {
      const send = c.createGain(),
        echo = this.focus.back(cue) ? this.focus.restEcho : this.spaces.send;
      send.gain.value =
        sampledRules.wet *
        sound.wet *
        Math.sqrt(sampledRules.wetReach / (sampledRules.wetReach + cue.distance)) *
        (cue.occluded ? 0.8 : 1) *
        (enemyShot ? shotEcho(cue.distance) : 1);
      gain.connect(send);
      nodes.push(send);
      if (enemyShot) {
        // Turned towards the gun, at the same level however far off it is.
        const lean = c.createPanner();
        lean.panningModel = "equalpower";
        lean.rolloffFactor = 0;
        lean.positionX.value = cue.at.x;
        lean.positionY.value = cue.at.y;
        lean.positionZ.value = cue.at.z;
        send.connect(lean).connect(echo);
        nodes.push(lean);
      } else send.connect(echo);
    }
    if (this.fort && cue.kind !== "crack" && (this.fort.mix.passage || this.fort.mix.cistern)) gain.connect(this.fort.send);
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      this.placed -= Number(placed);
      source.onended = null;
      try {
        source.stop();
      } catch {
        /* not started */
      }
      for (const node of nodes) node.disconnect();
      this.voices.delete(stop);
      if (tier) {
        const list = this.tiers[tier],
          i = list.indexOf(fade);
        if (i >= 0) list.splice(i, 1);
      }
    };
    // Cut short without a click: a fast fade, then stop.
    const fade = () => {
      if (cleaned) return;
      const now = c.currentTime;
      if (now < start) return stop();
      gain.gain.setTargetAtTime(0, now, 0.015);
      source.onended = stop;
      try {
        source.stop(now + 0.08);
      } catch {
        stop();
      }
      if (tier) {
        const list = this.tiers[tier],
          i = list.indexOf(fade);
        if (i >= 0) list.splice(i, 1);
      }
    };
    if (tier) this.tiers[tier].push(fade);
    source.onended = stop;
    source.start(start);
    this.voices.set(stop, sound.priority);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
    return true;
  }
  // A flamethrower's roar, one looping voice per burning jet, kept going while
  // its flame events keep coming and let die away a moment after they stop.
  private flame(cue: SoundCue): boolean {
    const bank = this.bank!,
      loop = bank.take("flame:loop", 0);
    if (!loop) return false;
    const c = this.context,
      t = c.currentTime,
      id = cue.actor ?? -1;
    let flame = this.flames.get(id);
    if (!flame) {
      if (this.flames.size >= sampledRules.maxFlames) return true;
      const source = c.createBufferSource(),
        gain = c.createGain(),
        pan = c.createPanner();
      source.buffer = loop;
      source.loop = true;
      source.playbackRate.value = 0.94 + (Math.abs(id) % 5) * 0.03;
      pan.panningModel = "equalpower";
      pan.distanceModel = "inverse";
      pan.refDistance = 4;
      pan.rolloffFactor = 1;
      gain.gain.value = 0;
      source.connect(gain).connect(pan).connect(this.mixBus(cue));
      if (this.spaces) {
        const send = c.createGain();
        send.gain.value = 0.25;
        gain.connect(send).connect(this.spaces.send);
      }
      source.start(t, Math.abs(id * 0.37) % 1.2);
      flame = { source, gain, pan, last: t };
      this.flames.set(id, flame);
      const ignite = bank.take("flame:ignite", cue.seed);
      if (ignite) this.sampledOneShot(ignite, cue, 1.1);
    }
    flame.last = t;
    const at = cue.local ? this.listenerAt() : cue.at;
    flame.pan.positionX.setTargetAtTime(at.x, t, 0.03);
    flame.pan.positionY.setTargetAtTime(at.y, t, 0.03);
    flame.pan.positionZ.setTargetAtTime(at.z, t, 0.03);
    flame.gain.gain.setTargetAtTime(cue.volume * (cue.local ? 2.2 : 2.6), t, 0.05);
    return true;
  }
  private listenerAt() {
    return { ...this.heard };
  }
  private endFlame(id: number, t: number) {
    const flame = this.flames.get(id);
    if (!flame) return;
    this.flames.delete(id);
    flame.gain.gain.setTargetAtTime(0, t, 0.08);
    try {
      flame.source.stop(t + 0.5);
    } catch {
      /* already stopped */
    }
    flame.source.onended = () => {
      flame.source.disconnect();
      flame.gain.disconnect();
      flame.pan.disconnect();
    };
  }
  private sampledOneShot(buffer: AudioBuffer, cue: SoundCue, level: number) {
    const c = this.context,
      source = c.createBufferSource(),
      gain = c.createGain(),
      pan = c.createPanner();
    source.buffer = buffer;
    gain.gain.value = cue.volume * level;
    pan.panningModel = "equalpower";
    pan.refDistance = 4;
    const at = cue.local ? this.listenerAt() : cue.at;
    pan.positionX.value = at.x;
    pan.positionY.value = at.y;
    pan.positionZ.value = at.z;
    source.connect(gain).connect(pan).connect(this.mixBus(cue));
    source.onended = () => {
      source.disconnect();
      gain.disconnect();
      pan.disconnect();
    };
    source.start();
  }
  // A shell or bomb on its way in (src/shell-sound.ts): a sweeping band of
  // torn air, a whistle or wail over it, a throb for tumbling bombs and a
  // heavy's low roar, swelling as it comes and moving along its real path.
  private incoming(cue: SoundCue) {
    const voice = shellVoices[cue.shell ?? "field"];
    const path = cue.path?.length
      ? cue.path
      : [
          { t: 0, at: cue.at },
          { t: voice.lead, at: cue.at },
        ];
    if (this.voices.size >= 40) {
      const victim = [...this.voices.entries()].sort((a, b) => a[1] - b[1]).find(([, rank]) => rank < 3);
      if (!victim) {
        this.stats.dropped++;
        return;
      }
      victim[0]();
      this.stats.stolen++;
    }
    this.stats.played++;
    this.stats.byKind[cue.kind] = (this.stats.byKind[cue.kind] ?? 0) + 1;
    this.stats.spatial++;
    const c = this.context,
      start = c.currentTime + (cue.delay ?? 0);
    const length = Math.max(0.12, path.at(-1)!.t),
      end = start + length + 0.035;
    const sources: AudioScheduledSourceNode[] = [],
      nodes: AudioNode[] = [];
    // The swell, as a run of ramps: built to the burst, or up and away.
    // (Ramps rather than a value curve: a curve whose start Chrome has
    // clamped to a later current time refuses any event inside it.)
    const envelope = c.createGain(),
      steps = 16;
    envelope.gain.setValueAtTime(0.0001, start);
    for (let i = 1; i <= steps; i++) {
      const f = i / steps;
      const shape = voice.pass ? Math.pow(Math.sin(f * Math.PI), 1.5) : Math.pow(f, voice.swell);
      envelope.gain.linearRampToValueAtTime(Math.max(0.0001, cue.volume * (0.015 + 0.985 * shape)), start + length * f);
    }
    envelope.gain.exponentialRampToValueAtTime(0.0001, end);
    nodes.push(envelope);
    let into: AudioNode = envelope;
    if (voice.flutter) {
      const throb = c.createGain(),
        lfo = c.createOscillator(),
        depth = c.createGain();
      throb.gain.value = 1 - voice.flutter.depth / 2;
      lfo.frequency.value = voice.flutter.rate * (0.94 + (Math.abs(cue.seed) % 7) * 0.02);
      depth.gain.value = voice.flutter.depth / 2;
      lfo.connect(depth).connect(throb.gain);
      envelope.connect(throb);
      into = throb;
      lfo.start(start);
      lfo.stop(end);
      sources.push(lfo);
      nodes.push(throb, depth, lfo);
    }
    const pan = c.createPanner();
    pan.panningModel = "equalpower";
    pan.distanceModel = "inverse";
    pan.refDistance = voice.reach >= 150 ? 45 : voice.reach <= 45 ? 14 : 30;
    pan.rolloffFactor = 1;
    pan.maxDistance = Math.max(160, voice.reach * 2);
    const [first] = path;
    pan.positionX.setValueAtTime(first.at.x, start);
    pan.positionY.setValueAtTime(first.at.y, start);
    pan.positionZ.setValueAtTime(first.at.z, start);
    for (const point of path.slice(1)) {
      pan.positionX.linearRampToValueAtTime(point.at.x, start + point.t);
      pan.positionY.linearRampToValueAtTime(point.at.y, start + point.t);
      pan.positionZ.linearRampToValueAtTime(point.at.z, start + point.t);
    }
    into.connect(pan).connect(this.mixBus(cue));
    nodes.push(pan);
    const noise = (rate: number, type: BiquadFilterType, from: number, to: number, q: number, level: number) => {
      const source = c.createBufferSource(),
        filter = c.createBiquadFilter(),
        gain = c.createGain();
      source.buffer = this.noise;
      source.loop = true;
      source.playbackRate.value = rate;
      filter.type = type;
      filter.Q.value = q;
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(to, start + length);
      gain.gain.value = level;
      source.connect(filter).connect(gain).connect(envelope);
      source.start(start, Math.abs(Math.sin(cue.seed * 1.7)) * 6);
      source.stop(end);
      sources.push(source);
      nodes.push(source, filter, gain);
    };
    const { rush, tone } = voice;
    noise(1, "bandpass", rush.from, rush.to, rush.q, rush.level);
    if (voice.rumble) noise(0.6, "lowpass", 220, 110, 0.6, voice.rumble);
    if (tone)
      for (const [ratio, level] of tone.interval
        ? [
            [1, 1],
            [tone.interval, 0.6],
          ]
        : [[1, 1]]) {
        const o = c.createOscillator(),
          gain = c.createGain();
        o.type = tone.type;
        o.frequency.setValueAtTime(tone.from * ratio, start);
        o.frequency.exponentialRampToValueAtTime(tone.to * ratio, start + length);
        gain.gain.value = tone.level * level;
        o.connect(gain).connect(envelope);
        o.start(start);
        o.stop(end);
        sources.push(o);
        nodes.push(o, gain);
      }
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      for (const source of sources) {
        source.onended = null;
        source.stop();
      }
      for (const node of nodes) node.disconnect();
      this.voices.delete(stop);
    };
    sources[0].onended = stop;
    this.voices.set(stop, 3);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
  }
  // A bugle call sounded down the line at the end of the battle
  // (src/battle-endings.ts): brassy sawtooth notes on the bugle's harmonics,
  // each tongued, with a little lip vibrato, heard from some way off.
  bugle(call: BugleCall, volume = 0.05) {
    if (!this.running || this.voices.size >= 36) return;
    const c = this.context,
      now = c.currentTime + 0.05;
    const out = c.createGain(),
      tone = c.createBiquadFilter();
    out.gain.value = volume;
    tone.type = "lowpass";
    tone.frequency.value = 2200;
    tone.Q.value = 1.4;
    tone.connect(out).connect(this.battle);
    const parts: AudioScheduledSourceNode[] = [],
      nodes: AudioNode[] = [out, tone];
    for (const [harmonic, at, length] of bugleNotes[call]) {
      const start = now + at,
        end = start + length;
      const o = c.createOscillator(),
        g = c.createGain(),
        lfo = c.createOscillator(),
        wobble = c.createGain();
      o.type = "sawtooth";
      o.frequency.value = bugleFundamental * harmonic;
      lfo.frequency.value = 5.2;
      wobble.gain.value = bugleFundamental * harmonic * 0.004;
      lfo.connect(wobble).connect(o.frequency);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(1, start + 0.035);
      g.gain.setValueAtTime(0.8, end - 0.06);
      g.gain.exponentialRampToValueAtTime(0.0001, end + 0.08);
      o.connect(g).connect(tone);
      for (const s of [o, lfo]) {
        s.start(start);
        s.stop(end + 0.1);
        parts.push(s);
      }
      nodes.push(g, wobble);
    }
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      for (const p of parts) {
        p.onended = null;
        try {
          p.stop();
        } catch {
          /* already stopped */
        }
        p.disconnect();
      }
      for (const n of nodes) n.disconnect();
      this.voices.delete(stop);
    };
    parts[parts.length - 1].onended = stop;
    this.voices.set(stop, 2);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
  }
  // One stroke of a church bell (Nimy's Sunday peal): the bell's own partials
  // (hum an octave below, prime, minor-third tierce, quint, nominal and two
  // upper partials), each dying away at its own rate, the hum longest. The
  // six bells of the ring are a descending major scale from the treble.
  churchBell(cue: SoundCue) {
    if (!this.running || this.voices.size >= 36) return;
    const c = this.context,
      start = c.currentTime + 0.01;
    const scale = [1, 0.891, 0.794, 0.749, 0.667, 0.595];
    const note = 620 * scale[Math.abs(cue.seed) % scale.length];
    const pan = c.createPanner();
    pan.panningModel = "equalpower";
    pan.distanceModel = "inverse";
    pan.refDistance = 30;
    pan.rolloffFactor = 0.8;
    pan.maxDistance = 400;
    pan.positionX.value = cue.at.x;
    pan.positionY.value = cue.at.y;
    pan.positionZ.value = cue.at.z;
    const out = c.createGain();
    out.gain.value = cue.volume * (cue.occluded ? 0.7 : 1);
    out.connect(pan).connect(this.mixBus(cue));
    const parts: AudioScheduledSourceNode[] = [],
      nodes: AudioNode[] = [out, pan];
    const partials: [number, number, number][] = [
      [0.5, 0.35, 4.5],
      [1, 0.5, 3],
      [1.19, 0.32, 2.4],
      [1.5, 0.14, 1.8],
      [2, 0.4, 2],
      [2.52, 0.12, 1.2],
      [3.01, 0.08, 0.9],
    ];
    for (const [ratio, level, decay] of partials) {
      const o = c.createOscillator(),
        g = c.createGain();
      o.type = "sine";
      o.frequency.value = note * ratio;
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(level, start + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, start + decay);
      o.connect(g).connect(out);
      o.start(start);
      o.stop(start + decay + 0.05);
      parts.push(o);
      nodes.push(g);
    }
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      for (const p of parts) {
        p.onended = null;
        try {
          p.stop();
        } catch {
          /* already stopped */
        }
        p.disconnect();
      }
      for (const n of nodes) n.disconnect();
      this.voices.delete(stop);
    };
    parts[0].onended = stop;
    this.voices.set(stop, 1);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
  }
  // The battery's field telephone, wordless: a double ring of its bell when the
  // guns have reloaded, a short ring and the click of the handset when a
  // fire mission is taken.
  fieldTelephone(kind: "ready" | "confirm", volume = 0.05) {
    if (!this.running || this.voices.size >= 38) return;
    const c = this.context,
      now = c.currentTime;
    const rings =
      kind === "ready"
        ? [
            [0, 0.32],
            [0.48, 0.32],
          ]
        : [[0, 0.16]];
    const out = c.createGain();
    out.gain.value = volume;
    out.connect(this.master);
    const parts: AudioScheduledSourceNode[] = [];
    const nodes: AudioNode[] = [out];
    for (const [at, length] of rings) {
      const start = now + at,
        end = start + length;
      // Two clapper bells a little apart in pitch, struck about twenty times a second.
      const clapper = c.createOscillator(),
        depth = c.createGain(),
        bell = c.createGain();
      clapper.type = "square";
      clapper.frequency.value = 21;
      depth.gain.value = 0.5;
      bell.gain.setValueAtTime(0.5, start);
      bell.gain.setValueAtTime(0.5, end - 0.04);
      bell.gain.linearRampToValueAtTime(0, end + 0.12);
      clapper.connect(depth).connect(bell.gain);
      for (const freq of [1180, 1745, 2630]) {
        const o = c.createOscillator(),
          g = c.createGain();
        o.type = "sine";
        o.frequency.value = freq;
        g.gain.value = freq > 2000 ? 0.18 : 0.42;
        o.connect(g).connect(bell);
        o.start(start);
        o.stop(end + 0.15);
        parts.push(o);
        nodes.push(g);
      }
      bell.connect(out);
      clapper.start(start);
      clapper.stop(end + 0.15);
      parts.push(clapper);
      nodes.push(depth, bell);
    }
    if (kind === "confirm") {
      // The handset going back on its hook.
      const click = c.createBufferSource(),
        band = c.createBiquadFilter(),
        g = c.createGain(),
        at = now + 0.32;
      click.buffer = this.noise;
      band.type = "bandpass";
      band.frequency.value = 2400;
      band.Q.value = 3;
      g.gain.setValueAtTime(0.9, at);
      g.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
      click.connect(band).connect(g).connect(out);
      click.start(at, Math.random() * 6, 0.06);
      parts.push(click);
      nodes.push(band, g);
    }
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      for (const p of parts) {
        p.onended = null;
        try {
          p.stop();
        } catch {
          /* already stopped */
        }
        p.disconnect();
      }
      for (const n of nodes) n.disconnect();
      this.voices.delete(stop);
    };
    parts[parts.length - 1].onended = stop;
    this.voices.set(stop, 2);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
  }
  // The player's own death (src/death-sequence.ts), heard inside the head so
  // the world's muffling never dulls it. A heartbeat: a low "lub" and a
  // softer "dub" a fifth of a second later, each a falling sine thump.
  heartbeat(volume = 0.32) {
    this.innerThumps(
      [
        [0, 62, 38, 0.11, 1],
        [0.19, 54, 34, 0.09, 0.62],
      ],
      volume,
      0,
    );
  }
  // Earth thrown up by a near burst coming down on the helmet: a few hollow
  // knocks on the steel and a patter of grit.
  helmetGrit(volume = 0.3) {
    const knocks: [number, number, number, number, number][] = [];
    for (let i = 0; i < 3; i++) {
      const at = i * (0.05 + Math.random() * 0.09),
        pitch = 520 + Math.random() * 380;
      knocks.push([at, pitch, pitch * 0.7, 0.05, i ? 0.4 : 0.8]);
    }
    this.innerThumps(knocks, volume * 0.5, 0.7);
  }
  // Earth from a close burst coming down all round (src/earth-rain.ts):
  // `delay` seconds on, a hiss of grit swelling and dying over a second or
  // two, with dull knocks of clods landing through it.
  earthPatter(delay: number, strength: number) {
    if (!this.running || this.voices.size >= 40 || strength <= 0) return;
    const length = 1.1 + strength * 1.2;
    this.grit(delay, length, 1600, 0.22 * strength, 0.25);
    // Clods thudding down through the grit.
    const knocks: [number, number, number, number, number][] = [];
    for (let i = 0, n = 2 + Math.round(strength * 5); i < n; i++) {
      const pitch = 70 + Math.random() * 90;
      knocks.push([delay + Math.random() * length * 0.8, pitch, pitch * 0.6, 0.09, 0.4 + Math.random() * 0.6]);
    }
    this.innerThumps(knocks, 0.35 * strength, 0);
  }
  // A mine going up (src/mine.ts), `delay` seconds from here: a crack, then a
  // roar that sinks for eight seconds with the ground heaving under it, and
  // the earth coming down after.
  mineBlast(delay: number, level: number) {
    if (!this.running) return;
    this.rumble(delay, 8.5, [420, 55], 1.5 * level, 0.05);
    this.rumble(delay + 0.12, 5, [1500, 140], 0.6 * level, 0.15);
    this.grit(delay, 0.5, 1800, 0.9 * level, 0.006);
    this.innerThumps(
      [
        [delay, 78, 24, 1.6, 1],
        [delay + 0.18, 46, 20, 3.4, 0.9],
        [delay + 0.9, 38, 19, 3.6, 0.55],
      ],
      1.1 * level,
      0,
    );
    this.earthPatter(delay + 3, 0.9 * level);
    this.earthPatter(delay + 5, 0.6 * level);
  }
  // The ground growling in the seconds before it.
  mineTremble(seconds: number, level: number) {
    this.rumble(0, seconds, [70, 120], level, seconds * 0.9);
  }
  // A siege gun's report (src/siege-guns.ts), `delay` seconds from here: a flat
  // slam, the long roll of it round the horizon, and the ground's own thump.
  siegeGun(delay: number, level: number) {
    if (!this.running) return;
    this.rumble(delay, 0.7, [1900, 160], 1.1 * level, 0.008);
    this.rumble(delay + 0.05, 3.4, [340, 50], 0.9 * level, 0.09);
    this.innerThumps(
      [
        [delay, 92, 27, 0.7, 1],
        [delay + 0.1, 44, 21, 1.5, 0.7],
      ],
      0.9 * level,
      0,
    );
  }
  // Low noise through a filter sweeping from one pitch to another, dying away after its attack.
  private rumble(delay: number, length: number, [from, to]: [number, number], level: number, attack: number) {
    if (!this.running) return;
    const c = this.context,
      start = c.currentTime + delay,
      noise = c.createBufferSource(),
      low = c.createBiquadFilter(),
      gain = c.createGain();
    noise.buffer = this.noise;
    noise.loop = true;
    low.type = "lowpass";
    low.frequency.setValueAtTime(from, start);
    low.frequency.exponentialRampToValueAtTime(to, start + length);
    gain.gain.setValueAtTime(0.0001, c.currentTime);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, level), start + attack);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    noise.connect(low).connect(gain).connect(this.master);
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      noise.onended = null;
      try {
        noise.stop();
      } catch {
        /* already stopped */
      }
      for (const n of [noise, low, gain]) n.disconnect();
      this.voices.delete(stop);
    };
    noise.onended = stop;
    this.voices.set(stop, 3);
    noise.start(start, Math.random() * 3);
    noise.stop(start + length + 0.05);
  }
  // Sliding on one hip (src/dash.ts): cloth and boot scouring the ground,
  // dying away as he slows.
  slideScrape() {
    this.grit(0, 0.75, 750, 0.3, 0.06);
    this.grit(0.02, 0.45, 2600, 0.08, 0.04);
  }
  // Loose earth moving: a band of noise swelling over `attack` seconds and dying away.
  private grit(delay: number, length: number, pitch: number, level: number, attack: number) {
    if (!this.running || this.voices.size >= 40) return;
    const c = this.context,
      start = c.currentTime + delay;
    const out = c.createGain(),
      dirt = c.createBufferSource(),
      band = c.createBiquadFilter(),
      g = c.createGain();
    out.gain.value = level;
    out.connect(this.master);
    dirt.buffer = this.noise;
    band.type = "bandpass";
    band.frequency.value = pitch;
    band.Q.value = 0.7;
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(1, start + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, start + length);
    dirt.connect(band).connect(g).connect(out);
    dirt.start(start, Math.random() * 4, length + 0.05);
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      dirt.onended = null;
      try {
        dirt.stop();
      } catch {
        /* already stopped */
      }
      for (const n of [dirt, band, g, out]) n.disconnect();
      this.voices.delete(stop);
    };
    dirt.onended = stop;
    this.voices.set(stop, 2);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
  }
  // The body hitting the ground: a dull thump with a scuff of earth.
  bodyFall(volume = 0.4) {
    this.innerThumps(
      [
        [0, 88, 42, 0.16, 1],
        [0.07, 70, 40, 0.12, 0.45],
      ],
      volume,
      0.5,
    );
  }
  private innerThumps(beats: [number, number, number, number, number][], volume: number, scuff: number) {
    if (!this.running || this.voices.size >= 40) return;
    const c = this.context,
      now = c.currentTime;
    const out = c.createGain();
    out.gain.value = volume;
    out.connect(this.master);
    const parts: AudioScheduledSourceNode[] = [],
      nodes: AudioNode[] = [out],
      ends: number[] = [];
    for (const [at, from, to, length, level] of beats) {
      const o = c.createOscillator(),
        g = c.createGain(),
        start = now + at;
      o.type = "sine";
      o.frequency.setValueAtTime(from, start);
      o.frequency.exponentialRampToValueAtTime(to, start + length);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(level, start + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, start + length);
      o.connect(g).connect(out);
      o.start(start);
      o.stop(start + length + 0.02);
      parts.push(o);
      nodes.push(g);
      ends.push(at + length);
    }
    if (scuff > 0) {
      const dirt = c.createBufferSource(),
        band = c.createBiquadFilter(),
        g = c.createGain();
      dirt.buffer = this.noise;
      band.type = "lowpass";
      band.frequency.value = 900;
      g.gain.setValueAtTime(scuff, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.22);
      dirt.connect(band).connect(g).connect(out);
      dirt.start(now, Math.random() * 6, 0.24);
      parts.push(dirt);
      nodes.push(band, g);
      ends.push(0.24);
    }
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      for (const p of parts) {
        p.onended = null;
        try {
          p.stop();
        } catch {
          /* already stopped */
        }
        p.disconnect();
      }
      for (const n of nodes) n.disconnect();
      this.voices.delete(stop);
    };
    parts[ends.indexOf(Math.max(...ends))].onended = stop;
    this.voices.set(stop, 2);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
  }
  tone(freq: number, length = 0.08, volume = 0.04) {
    if (!this.running || this.voices.size >= 40) return;
    const c = this.context,
      o = c.createOscillator(),
      gain = c.createGain(),
      end = c.currentTime + length;
    o.type = "triangle";
    o.frequency.setValueAtTime(freq, c.currentTime);
    o.frequency.exponentialRampToValueAtTime(Math.max(30, freq / 3), end);
    gain.gain.setValueAtTime(volume, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    o.connect(gain).connect(this.master);
    let cleaned = false;
    const stop = () => {
      if (cleaned) return;
      cleaned = true;
      o.onended = null;
      o.stop();
      o.disconnect();
      gain.disconnect();
      this.voices.delete(stop);
    };
    o.onended = stop;
    this.voices.set(stop, 2);
    this.stats.peakVoices = Math.max(this.stats.peakVoices, this.voices.size);
    o.start();
    o.stop(end);
  }
}
