import { expect, it } from "vitest";
import type { HeardSound } from "./clip-messages";

it("hands over what is heard in half seconds, one after another", async () => {
  let made: (new () => { port: MessagePort; process(inputs: Float32Array[][]): boolean }) | undefined;
  Object.assign(globalThis, {
    sampleRate: 1024,
    AudioWorkletProcessor: class {
      port = {} as MessagePort;
    },
    registerProcessor: (_: string, what: typeof made) => (made = what),
  });
  await import("./clip-sound.worklet");
  const ear = new made!(),
    got: Int16Array[] = [];
  // As a real port does: the sender's buffer is empty afterwards.
  const out = { postMessage: (m: HeardSound, transfer: Transferable[]) => got.push(structuredClone(m, { transfer }).samples) };
  const tell = (data: object) => ear.port.onmessage!({ data } as MessageEvent);
  const play = (blocks: number) => {
    for (let i = 0; i < blocks; i++) ear.process([[new Float32Array(128).fill(0.5), new Float32Array(128).fill(-0.5)]]);
  };
  tell({ out });
  play(8);
  expect(got).toHaveLength(0);
  tell({ on: true });
  play(13);
  expect(got.map((g) => g.length)).toEqual([1024, 1024, 1024]);
  expect([...got[2].slice(0, 2)]).toEqual([16383, -16383]);
});
