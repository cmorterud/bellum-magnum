// Puts encoded pictures and what was heard into an MP4. Fetched at the first save.
import { BufferTarget, EncodedAudioPacketSource, EncodedPacket, EncodedVideoPacketSource, Mp4OutputFormat, Output } from "mediabunny";

interface Pictures {
  at: number;
  chunk: EncodedVideoChunk;
  meta?: EncodedVideoChunkMetadata;
}
interface Sounds {
  at: number;
  samples: Int16Array<ArrayBuffer>;
}

/** The sound's own compression: AAC, which every phone and site plays, or Opus where the browser makes no AAC. */
async function soundConfig(rate: number) {
  if (typeof AudioEncoder === "undefined") return undefined;
  for (const codec of ["mp4a.40.2", "opus"] as const) {
    const config: AudioEncoderConfig = { codec, sampleRate: rate, numberOfChannels: 2, bitrate: 128_000 };
    if ((await AudioEncoder.isConfigSupported(config).catch(() => undefined))?.supported) return config;
  }
  return undefined;
}

async function encodeSound(sounds: Sounds[], begin: number, config: AudioEncoderConfig) {
  const packets: { packet: EncodedPacket; meta?: EncodedAudioChunkMetadata }[] = [];
  let failed: unknown;
  const encoder = new AudioEncoder({
    output: (chunk, meta) => packets.push({ packet: EncodedPacket.fromEncodedChunk(chunk), meta }),
    error: (error) => (failed = error),
  });
  encoder.configure(config);
  const rate = config.sampleRate;
  // One unbroken track: a gap, such as a pause's half second, is silence.
  const last = sounds.at(-1)!,
    track = new Int16Array(Math.ceil((last.at - begin) * rate) * 2 + last.samples.length);
  for (const { at, samples } of sounds) {
    const offset = Math.round((at - begin) * rate) * 2;
    if (offset >= 0) track.set(samples.subarray(0, track.length - offset), offset);
    else if (-offset < samples.length) track.set(samples.subarray(-offset), 0);
  }
  const step = rate & ~1;
  for (let i = 0; i < track.length; i += step) {
    const data = track.slice(i, i + step);
    const audio = new AudioData({
      format: "s16",
      sampleRate: rate,
      numberOfChannels: 2,
      numberOfFrames: data.length / 2,
      timestamp: Math.round(((i / 2) * 1e6) / rate),
      data,
    });
    encoder.encode(audio);
    audio.close();
  }
  await encoder.flush();
  encoder.close();
  if (failed) throw failed;
  return packets;
}

export async function clipFile(pictures: Pictures[], sounds: Sounds[], rate: number): Promise<{ file: Blob; sound: boolean }> {
  const begin = pictures[0].at,
    target = new BufferTarget(),
    output = new Output({ format: new Mp4OutputFormat({ fastStart: "in-memory" }), target }),
    codec = pictures[0].meta?.decoderConfig?.codec ?? "";
  const video = new EncodedVideoPacketSource(codec.startsWith("avc") ? "avc" : codec.startsWith("vp09") ? "vp9" : "vp8");
  output.addVideoTrack(video);
  // A clip without its sound is better than none.
  const config = sounds.length ? await soundConfig(rate) : undefined,
    heard = config ? await encodeSound(sounds, begin, config).catch(() => []) : [];
  const audio = heard.length ? new EncodedAudioPacketSource(config!.codec === "opus" ? "opus" : "aac") : undefined;
  if (audio) output.addAudioTrack(audio);
  await output.start();
  let told = false;
  for (const [i, { at, chunk, meta }] of pictures.entries()) {
    const packet = EncodedPacket.fromEncodedChunk(chunk).clone({
      timestamp: at - begin,
      // To the next picture, so that one left out leaves no hole.
      duration: (pictures[i + 1]?.at ?? at + 1 / 30) - at,
    });
    await video.add(packet, told ? undefined : meta);
    told = true;
  }
  for (const { packet, meta } of heard) await audio!.add(packet, meta);
  await output.finalize();
  return { file: new Blob([target.buffer!], { type: "video/mp4" }), sound: !!audio };
}
