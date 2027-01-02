// The men's voices: wordless sounds recorded by real people (project rule: no
// computer-generated voices), fetched once and decoded off the page's thread.
// Each soldier keeps one person's voice, pitched a little his own way.
import type { V3 } from "./engine/vec";
import { publicAsset } from "./public-assets";
import { type VoiceSound, type VoiceTake, voiceTakes } from "./voice-takes";

export const voiceRules = {
  // Voices heard at once; past it a nearer man takes the farthest one's place.
  most: 6,
  // How far a soldier's pitch may sit from the person recorded.
  pitch: 0.07,
  // Metres at which a voice is at its full level.
  reference: 5,
};
export type VoiceCall = {
  sound: VoiceSound;
  // Whose voice: the soldier's id.
  actor: number;
  // Null for the player's own.
  at: V3 | null;
  volume: number;
  distance?: number;
  occluded?: boolean;
  masked?: boolean;
  // Seconds from now.
  delay?: number;
  // Played this much slower and lower than it was recorded: the horde (src/horde/sound.ts).
  deep?: number;
};
const spread = (n: number) => (Math.imul(Math.abs(Math.floor(n)) + 1, 2654435761) >>> 0) / 2 ** 32;

export class VoiceBank {
  private files = new Map<string, AudioBuffer>();
  private loading?: Promise<void>;
  private playing = new Map<() => void, { far: number; who: number }>();
  private last = new Map<string, VoiceTake>();
  constructor(
    private context: BaseAudioContext,
    // Where voices go: behind the danger, but for the player's own.
    private out: { own: AudioNode; rest: AudioNode },
    private takes: VoiceTake[] = voiceTakes,
  ) {}
  load() {
    this.loading ??= (async () => {
      for (const file of new Set(this.takes.map((t) => t.file))) {
        try {
          const response = await fetch(publicAsset(`audio/voices/${file}`));
          if (response.ok) this.files.set(file, await this.context.decodeAudioData(await response.arrayBuffer()));
        } catch {
          /* A voice that does not come leaves the man silent. */
        }
      }
    })();
    return this.loading;
  }
  /** Whether anyone's recording of this sound is ready to play. */
  has(sound: VoiceSound) {
    return this.takes.some((t) => t.sound === sound && this.files.has(t.file));
  }
  /** The take a soldier uses: always the same person's, and not the one that person's voice just gave. */
  pick(sound: VoiceSound, actor: number, turn = Math.random()) {
    const ready = this.takes.filter((t) => t.sound === sound && this.files.has(t.file));
    if (!ready.length) return undefined;
    const people = [...new Set(ready.map((t) => t.file))],
      file = people[Math.floor(spread(actor) * people.length)],
      his = ready.filter((t) => t.file === file),
      fresh = his.length > 1 ? his.filter((t) => t !== this.last.get(file + sound)) : his,
      take = fresh[Math.min(fresh.length - 1, Math.floor(turn * fresh.length))];
    this.last.set(file + sound, take);
    return take;
  }
  /** Play it; false only when nobody has recorded the sound. A man has one voice, and nearer men drown farther ones. */
  say(call: VoiceCall) {
    if (!this.has(call.sound)) return false;
    const distance = call.at ? (call.distance ?? 0) : 0,
      who = call.actor;
    for (const [stop, voice] of this.playing) {
      if (voice.who !== who) continue;
      if (call.sound === "breath" || call.sound === "groan") return true;
      stop();
    }
    if (this.playing.size >= voiceRules.most) {
      const [stop, { far }] = [...this.playing].reduce((a, b) => (b[1].far > a[1].far ? b : a));
      if (far <= distance) return true;
      stop();
    }
    const take = this.pick(call.sound, call.actor)!;
    const c = this.context,
      start = c.currentTime + (call.delay ?? 0) + distance / 343,
      rate = (call.deep ?? 1) * (1 + (spread(call.actor * 7 + 3) * 2 - 1) * voiceRules.pitch);
    const source = c.createBufferSource(),
      gain = c.createGain(),
      nodes: AudioNode[] = [source, gain];
    source.buffer = this.files.get(take.file)!;
    source.playbackRate.value = rate;
    gain.gain.value = call.volume;
    source.connect(gain);
    let end: AudioNode = gain;
    if (call.occluded || call.masked) {
      const dull = c.createBiquadFilter();
      dull.type = "lowpass";
      dull.frequency.value = call.masked ? 750 : 1500;
      end.connect(dull);
      nodes.push((end = dull));
    }
    if (call.at) {
      const pan = c.createPanner();
      pan.panningModel = "equalpower";
      pan.distanceModel = "inverse";
      pan.refDistance = voiceRules.reference;
      pan.positionX.value = call.at.x;
      pan.positionY.value = call.at.y;
      pan.positionZ.value = call.at.z;
      end.connect(pan);
      nodes.push((end = pan));
    }
    end.connect(call.at ? this.out.rest : this.out.own);
    let done = false;
    const stop = () => {
      if (done) return;
      done = true;
      this.playing.delete(stop);
      source.onended = null;
      try {
        source.stop();
      } catch {
        /* Already over. */
      }
      for (const n of nodes) n.disconnect();
    };
    source.onended = stop;
    source.start(start, take.from, take.seconds);
    this.playing.set(stop, { far: distance, who });
    return true;
  }
  silence() {
    for (const stop of [...this.playing.keys()]) stop();
  }
}
