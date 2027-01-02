import { expect, it } from "vitest";
import { machineSays, machineText } from "./visit-machine";
import { textRoom } from "./visit-events";
import { freezeText } from "./visit-minutes";

it("says where a slow minute's time and memory went, in the room an event has", () => {
  const text = machineText({
    workMs: 30.42,
    drawMs: 22.13,
    picture: 0.7,
    chipMs: 141.26,
    battle: 0.456,
    heap: 380 * 2 ** 20,
    graphics: 170 * 2 ** 20,
    cores: 2,
    memory: 4,
  });
  expect(text).toBe("work 30.4 (draw 22.1), picture 70%, chip 141.3, battle 46%, memory 380+170 MB, 2 cores, 4 GB");
  const freeze = freezeText({ ms: 23_100, at: 1204, gameMs: 21_000, pageMs: 23_000, timersMs: 23_000 });
  expect(`${freeze}, ${text}`.length).toBeLessThan(textRoom("minute"));
});

it("leaves out what a browser doesn't tell", () => {
  expect(machineText({ workMs: 7, picture: 1, graphics: 2 ** 20, ...machineSays({} as Navigator, {} as Performance) })).toBe(
    "work 7.0, picture 100%, memory ?+1 MB",
  );
});
