// "Save that moment": the last seconds of the battle, and the player's best
// run of kills, kept as video in this browser's memory until he saves one to
// his own computer (src/clip/). Never uploaded, and gone with the tab.
//
// The page only hands over each second picture; scaling, encoding and keeping
// happen in a worker. It records nothing where that could slow the battle: on
// phones and basic computers, where the browser can't encode on the graphics
// chip, and in a battle that doesn't keep to 60 frames a second by itself. One
// that slows down while it is recorded is the last of the visit.
import soundURL from "../clip/clip-sound.worklet.ts?worker&url";
import { basicComputer } from "../basic-computer";
import type { BattleAudio } from "../battle-audio";
import { clipSize, type FromClip, type ToClip } from "../clip/clip-messages";
import { BestMoment, type Moment, RoomToRecord } from "../clip/kept-seconds";
import { phoneVisit } from "../phone-visit";
import type { Event } from "../sim-types";
import type { Game } from "../simulation";
import { params } from "./params";

/**
 * Off until a real computer has shown that it doesn't slow the battle: ?clips=1 turns it on, ?clips=soft without a
 * graphics chip too, however slowly the battle runs, and ?clips=copy the same without the encoding, to measure the two apart. */
const asked = params.get("clips"),
  forced = asked === "soft" || asked === "copy",
  offered = asked === "1" || forced;

/** What the browser can encode on the graphics chip, or undefined. */
async function encoderConfig(): Promise<VideoEncoderConfig | undefined> {
  if (typeof VideoEncoder === "undefined" || typeof OffscreenCanvas === "undefined") return undefined;
  const base = { width: clipSize.width, height: clipSize.height, bitrate: clipSize.bitrate, framerate: clipSize.fps };
  // H.264 plays everywhere a clip may be posted. Main profile, level 4.
  const tries: VideoEncoderConfig[] = [
    { ...base, codec: "avc1.4d0028", avc: { format: "avc" }, hardwareAcceleration: "prefer-hardware", latencyMode: "realtime" },
  ];
  if (forced)
    for (const codec of ["avc1.4d0028", "vp8"])
      tries.push({ ...base, codec, ...(codec === "vp8" ? {} : { avc: { format: "avc" as const } }), latencyMode: "realtime" });
  for (const config of tries) if ((await VideoEncoder.isConfigSupported(config).catch(() => undefined))?.supported) return config;
  return undefined;
}

class ClipKeeper {
  private worker?: Worker;
  private sound?: AudioWorkletNode;
  private setUp?: Promise<void>;
  private stopped = !offered;
  private readonly moments = new BestMoment();
  private room = new RoomToRecord();
  /** Seconds of battle recorded, pauses left out. */
  private time = 0;
  private last?: number;
  private recording = false;
  private nextPicture = 0;
  private waiting = 0;
  private recorded = false;
  /** A battle slowed down while it was recorded: no other is, this visit. */
  private slowed = false;
  private answer?: (from: FromClip) => void;

  /** A battle begins. The first one sets the recording up, out of the way of its opening. */
  begin(
    canvas: { on(name: "postrender", heard: () => void): unknown },
    source: HTMLCanvasElement,
    mixer: BattleAudio,
    playing: () => boolean,
  ) {
    if (this.stopped || this.slowed || phoneVisit.on || basicComputer.on) return;
    this.moments.reset();
    this.room = new RoomToRecord();
    this.time = this.nextPicture = 0;
    this.last = undefined;
    this.recording = this.recorded = false;
    this.tell({ do: "clear" });
    this.setUp ??= this.hire(mixer).then(
      () => void canvas.on("postrender", () => this.picture(source, playing())),
      () => this.stop(),
    );
  }

  private async hire(mixer: BattleAudio) {
    const config = await encoderConfig();
    if (!config) return this.stop();
    const worker = new Worker(new URL("../clip/clip.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = ({ data }: MessageEvent<FromClip>) => {
      if (data.said === "took") this.waiting--;
      else if (data.said === "failed") this.stop();
      else this.answer?.(data);
    };
    worker.onerror = () => this.stop();
    const { context, out } = mixer;
    let port: MessagePort | undefined;
    try {
      await context.audioWorklet.addModule(soundURL);
      const listener = new AudioWorkletNode(context, "clip-sound", { numberOfOutputs: 0, channelCount: 2, channelCountMode: "explicit" });
      const line = new MessageChannel();
      listener.port.postMessage({ out: line.port1 }, [line.port1]);
      out.connect(listener);
      this.sound = listener;
      port = line.port2;
    } catch {
      /* the clip is silent */
    }
    this.worker = worker;
    const start: ToClip = { do: "start", config, rate: context.sampleRate, sound: port, site: "bellummagnum.com", dry: asked === "copy" };
    worker.postMessage(start, port ? [port] : []);
  }

  private tell(message: ToClip, transfer: Transferable[] = []) {
    this.worker?.postMessage(message, transfer);
  }

  /** Recording ends for this visit; what was kept goes. */
  private stop() {
    this.stopped = true;
    this.recording = this.recorded = false;
    this.sound?.port.postMessage({ on: false });
    this.sound?.disconnect();
    this.worker?.terminate();
    this.worker = this.sound = undefined;
    this.answer?.({ said: "unsaved", why: "stopped" });
  }

  /** After each frame is drawn, while its picture can still be read. */
  private picture(source: HTMLCanvasElement, playing: boolean) {
    if (this.stopped || !this.worker) return;
    const now = performance.now(),
      on = playing && !document.hidden,
      ms = this.last === undefined ? 0 : now - this.last;
    this.last = on ? now : undefined;
    const before = this.room.state,
      room = (on && this.room.frame(ms)) || forced;
    if (before === "recording" && this.room.state === "none" && !forced) this.slowed = true;
    const fresh = !this.recording;
    if (this.recording !== (on && room)) {
      this.recording = !this.recording;
      this.sound?.port.postMessage({ on: this.recording });
    }
    if (!this.recording) return;
    if (!fresh) this.time += ms / 1000;
    this.putAside(this.moments.due(this.time));
    // Half a frame early is on time: at 60 frames a second every second one is taken.
    if (!fresh && this.time < this.nextPicture - 0.008) return;
    this.nextPicture = Math.max(this.nextPicture + 1 / clipSize.fps, this.time);
    // The worker is behind: it gets the next one instead.
    if (this.waiting > 2) return;
    try {
      const frame = new VideoFrame(source, { timestamp: Math.round(this.time * 1e6) });
      this.waiting++;
      this.tell({ do: "frame", frame, at: this.time, fresh }, [frame]);
      this.recorded = true;
    } catch {
      this.stop();
    }
  }

  private putAside(moment: Moment | undefined) {
    if (moment) this.tell({ do: "keep", from: moment.from, to: moment.to });
  }

  event(game: Game, e: Event) {
    if (!this.recording || e.type !== "death" || e.killer !== game.localPlayerId || e.actor === e.killer) return;
    if (game.players[e.actor]?.team !== game.localPlayer.team) this.moments.kill(this.time);
  }

  /** What there is to save, now that the battle is stopped or over. `last`: its last seconds were recorded too. */
  get offer(): { best?: Moment; last: boolean } | undefined {
    if (this.stopped || !this.recorded) return undefined;
    this.putAside(this.moments.due(this.time, true));
    const { best } = this.moments,
      last = forced || this.room.state === "recording";
    return best || last ? { best, last } : undefined;
  }

  async save(what: "best" | "last"): Promise<{ file: Blob; sound: boolean } | undefined> {
    if (this.stopped) return undefined;
    const answer = new Promise<FromClip>((done) => (this.answer = done));
    this.tell({ do: "save", what });
    const said = await answer;
    this.answer = undefined;
    return said.said === "saved" ? said : undefined;
  }
}
export const clipKeeper = new ClipKeeper();
