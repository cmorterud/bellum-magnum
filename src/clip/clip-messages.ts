// What the page, the clip's worker and the sound's listener say to each other.
export type ToClip =
  /** `dry`: every step but the encoding, to measure what the rest costs. */
  | { do: "start"; config: VideoEncoderConfig; rate: number; sound?: MessagePort; site: string; dry: boolean }
  /** `fresh`: the first after a pause, which begins with a whole picture. */
  | { do: "frame"; frame: VideoFrame; at: number; fresh: boolean }
  /** Puts these seconds aside before they are let go. */
  | { do: "keep"; from: number; to: number }
  | { do: "clear" }
  | { do: "save"; what: "best" | "last" };
export type FromClip =
  | { said: "took" }
  /** The browser gave up encoding: no more clips this visit. */
  | { said: "failed"; why: string }
  | { said: "saved"; file: Blob; sound: boolean }
  | { said: "unsaved"; why: string };
/** Half a second of what the player heard: left and right by turns. */
export interface HeardSound {
  samples: Int16Array<ArrayBuffer>;
}
export const clipSize = { width: 1280, height: 720, fps: 30, bitrate: 8_000_000 };
