import { afterEach, expect, it, vi } from "vitest";
import { VoiceBank, voiceRules } from "./voice-bank";
import type { VoiceTake } from "./voice-takes";

const takes: VoiceTake[] = ["a.mp3", "b.mp3"].flatMap((file) => [
  { sound: "groan" as const, file, from: 0, seconds: 1 },
  { sound: "groan" as const, file, from: 2, seconds: 1.5 },
  { sound: "hit" as const, file, from: 4, seconds: 0.4 },
]);
type Started = { from: number; seconds: number; stopped: boolean; onended: (() => void) | null };
function bench(list = takes) {
  const started: Started[] = [];
  const node = () => ({
    gain: { value: 0 },
    frequency: { value: 0 },
    positionX: {},
    positionY: {},
    positionZ: {},
    connect() {},
    disconnect() {},
  });
  const context = {
    currentTime: 0,
    decodeAudioData: async () => ({}),
    createGain: node,
    createBiquadFilter: node,
    createPanner: node,
    createBufferSource: () => {
      const s = {
        ...node(),
        playbackRate: { value: 1 },
        from: 0,
        seconds: 0,
        stopped: false,
        onended: null,
        start(_: number, from: number, seconds: number) {
          Object.assign(s, { from, seconds });
          started.push(s);
        },
        stop() {
          s.stopped = true;
        },
      };
      return s;
    },
  } as unknown as BaseAudioContext;
  const out = node() as unknown as AudioNode;
  const get = vi.fn(async () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(8) }));
  vi.stubGlobal("fetch", get);
  return { bank: new VoiceBank(context, { own: out, rest: out }, list), started, get };
}
const at = { x: 5, y: 1, z: 0 };
afterEach(() => vi.unstubAllGlobals());

it("fetches each person's file once, and nothing at all when nobody has recorded", async () => {
  const some = bench();
  await Promise.all([some.bank.load(), some.bank.load()]);
  expect(some.get).toHaveBeenCalledTimes(2);
  const none = bench([]);
  await none.bank.load();
  expect(none.get).not.toHaveBeenCalled();
  expect(none.bank.say({ sound: "groan", actor: 1, at, volume: 1 })).toBe(false);
});
it("leaves a sound to its stand-in until it is recorded and loaded", async () => {
  const { bank } = bench();
  expect(bank.say({ sound: "groan", actor: 1, at, volume: 1 })).toBe(false);
  await bank.load();
  expect(bank.has("groan")).toBe(true);
  expect(bank.has("charge")).toBe(false);
});
it("gives a soldier one person's voice, never the same take twice running", async () => {
  const { bank } = bench();
  await bank.load();
  const his = Array.from({ length: 12 }, () => bank.pick("groan", 7)!);
  expect(new Set(his.map((t) => t.file)).size).toBe(1);
  for (let i = 1; i < his.length; i++) expect(his[i]).not.toBe(his[i - 1]);
  expect(new Set(Array.from({ length: 30 }, (_, i) => bank.pick("groan", i)!.file)).size).toBe(2);
});
it("lets a man make one sound at a time: a hit cuts his groan short, a groan waits", async () => {
  const { bank, started } = bench();
  await bank.load();
  bank.say({ sound: "groan", actor: 3, at, volume: 1 });
  bank.say({ sound: "hit", actor: 3, at, volume: 1 });
  bank.say({ sound: "groan", actor: 3, at, volume: 1 });
  expect(started.map((s) => s.stopped)).toEqual([true, false]);
});
it("keeps to its few voices, the nearest men's", async () => {
  const { bank, started } = bench();
  await bank.load();
  for (let i = 0; i < voiceRules.most; i++) bank.say({ sound: "hit", actor: i, at, volume: 1, distance: 10 + i });
  bank.say({ sound: "hit", actor: 50, at, volume: 1, distance: 30 });
  expect(started).toHaveLength(voiceRules.most);
  bank.say({ sound: "hit", actor: 51, at, volume: 1, distance: 2 });
  expect(started).toHaveLength(voiceRules.most + 1);
  expect(started.filter((s) => s.stopped)).toHaveLength(1);
  bank.silence();
  expect(started.every((s) => s.stopped)).toBe(true);
});
