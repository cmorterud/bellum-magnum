// Encodes the battle's pictures as they come and keeps the last seconds of
// them in memory. A save puts them in a video file for the player's own
// computer. Nothing here is ever sent anywhere.
import { clipSize, type FromClip, type HeardSound, type ToClip } from "./clip-messages";
import { KeptSeconds, keepRules, type Piece } from "./kept-seconds";

interface Picture extends Piece {
  chunk: EncodedVideoChunk;
  meta?: EncodedVideoChunkMetadata;
}
interface Sound extends Piece {
  samples: Int16Array<ArrayBuffer>;
}

const say = (message: FromClip) => postMessage(message);
const pictures = new KeptSeconds<Picture>(),
  sounds = new KeptSeconds<Sound>();
let best: { pictures: Picture[]; sounds: Sound[]; from: number } | undefined;
let encoder: VideoEncoder | undefined,
  meta: EncodedVideoChunkMetadata | undefined,
  rate = 48_000,
  latest = 0,
  heardTo = 0,
  lastWhole = -Infinity,
  dry = false;
const { width, height, fps } = clipSize;
const canvas = new OffscreenCanvas(width, height),
  draw = canvas.getContext("2d", { alpha: false })!;
let sign: OffscreenCanvas | undefined;

/** The site's name, small in the corner: whoever sees the clip knows where to play. */
function signed(text: string) {
  const plate = new OffscreenCanvas(420, 48),
    c = plate.getContext("2d")!;
  c.font = "600 26px system-ui, sans-serif";
  c.textAlign = "right";
  c.textBaseline = "middle";
  c.shadowColor = "#000c";
  c.shadowBlur = 6;
  c.fillStyle = "#fffd";
  c.fillText(text, 410, 24);
  return plate;
}

function start(config: VideoEncoderConfig) {
  encoder = new VideoEncoder({
    output: (chunk, m) => {
      if (m?.decoderConfig) meta = m;
      const at = chunk.timestamp / 1e6;
      pictures.add({ at, lasts: 1 / fps, whole: chunk.type === "key", chunk, meta });
    },
    error: (error) => {
      encoder = undefined;
      say({ said: "failed", why: String(error) });
    },
  });
  encoder.configure(config);
}

function take(frame: VideoFrame, at: number, fresh: boolean) {
  latest = at;
  try {
    // Behind already: this picture is left out rather than waited for.
    if (!encoder || encoder.state !== "configured" || encoder.encodeQueueSize > 3) return;
    // Filled edge to edge, whatever the window's shape.
    const scale = Math.max(width / frame.displayWidth, height / frame.displayHeight),
      w = frame.displayWidth * scale,
      h = frame.displayHeight * scale;
    draw.drawImage(frame, (width - w) / 2, (height - h) / 2, w, h);
    if (sign) draw.drawImage(sign, width - sign.width - 14, height - sign.height - 12);
    const whole = fresh || at - lastWhole >= keepRules.keyEvery;
    if (whole) lastWhole = at;
    const picture = new VideoFrame(canvas, { timestamp: Math.round(at * 1e6), duration: Math.round(1e6 / fps) });
    if (!dry) encoder.encode(picture, { keyFrame: whole });
    picture.close();
  } finally {
    frame.close();
    say({ said: "took" });
  }
}

function heard({ samples }: HeardSound) {
  const lasts = samples.length / 2 / rate;
  // It follows on from the last, unless the pictures say otherwise: after a pause, or once the two clocks have drifted.
  const at = Math.abs(heardTo + lasts - latest) > 0.12 ? Math.max(0, latest - lasts) : heardTo;
  heardTo = at + lasts;
  sounds.add({ at, lasts, whole: true, samples });
}

const cut = (from: number, to?: number) => ({ pictures: pictures.cut(from, to), sounds: sounds.cut(from, to), from });

async function save(what: "best" | "last") {
  await encoder?.flush();
  const clip = what === "best" && best ? best : cut(Math.max(0, pictures.end - keepRules.longest));
  if (!clip.pictures.length) return say({ said: "unsaved", why: "nothing recorded" });
  const { clipFile } = await import("./clip-file");
  say({ said: "saved", ...(await clipFile(clip.pictures, clip.sounds, rate)) });
}

addEventListener("message", ({ data }: MessageEvent<ToClip>) => {
  if (data.do === "frame") take(data.frame, data.at, data.fresh);
  else if (data.do === "start") {
    ({ rate, dry } = data);
    sign = signed(data.site);
    if (data.sound) data.sound.onmessage = (e: MessageEvent<HeardSound>) => heard(e.data);
    start(data.config);
  } else if (data.do === "keep") {
    // What is still being encoded belongs to it too.
    const { from, to } = data;
    void encoder?.flush().then(
      () => (best = cut(from, to)),
      () => {},
    );
  } else if (data.do === "clear") {
    pictures.clear();
    sounds.clear();
    best = undefined;
    lastWhole = -Infinity;
    latest = heardTo = 0;
  } else save(data.what).catch((error: unknown) => say({ said: "unsaved", why: String(error) }));
});
