import { expect, it } from "vitest";
import { PlayingBeacon, beatMs, beatProblem, visitId, type PlayingBeat, type PlayingKind } from "./playing-now";

function page(kind: PlayingKind = "alone") {
  const sent: PlayingBeat[] = [];
  const beacon = new PlayingBeacon(
    (body) => sent.push(JSON.parse(body)),
    () => ({ kind, map: "verdun", mode: "offensive" }),
    () => "0123456789abcdef",
  );
  return { sent, beacon };
}

it("says so at once and then once a minute, only while playing", () => {
  const { sent, beacon } = page();
  beacon.frame(true, 0);
  expect(sent).toHaveLength(0);
  beacon.begin();
  for (let t = 0; t < beatMs * 2; t += 1000) beacon.frame(true, t);
  expect(sent).toHaveLength(2);
  for (let t = beatMs * 2; t < beatMs * 6; t += 1000) beacon.frame(false, t);
  expect(sent).toHaveLength(2);
  expect(sent.every((beat) => beatProblem(beat) === null)).toBe(true);
  expect(sent[0].battle).toBe(sent[1].battle);
});

it("counts each battle, but a lesson tried again as one", () => {
  for (const [kind, battles] of [
    ["alone", 2],
    ["practice", 1],
  ] as const) {
    const { sent, beacon } = page(kind);
    beacon.begin();
    beacon.frame(true, 0);
    beacon.begin();
    beacon.frame(true, beatMs);
    expect(new Set(sent.map((beat) => beat.battle)).size).toBe(battles);
  }
});

it("says goodbye as the page closes, once, and only if it was playing", () => {
  const { sent, beacon } = page();
  beacon.begin();
  beacon.leave();
  expect(sent).toHaveLength(0);
  beacon.frame(true, 0);
  beacon.leave();
  beacon.leave();
  expect(sent.map((beat) => beat.gone)).toEqual([undefined, true]);
  // Back from the browser's page cache.
  beacon.frame(true, 100);
  expect(sent[2].gone).toBeUndefined();
});

it("keeps one visit for the tab, and does without storage", () => {
  const kept = new Map<string, string>();
  const storage = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) };
  expect(visitId(() => storage)).toBe(visitId(() => storage));
  const blocked = () => {
    throw Error("blocked");
  };
  expect(visitId(blocked)).toMatch(/^[0-9a-f]{16}$/);
});

it("refuses anything but a beat", () => {
  const good = { v: 1, visit: "0123456789abcdef", battle: "0123456789abcdef", kind: "alone", map: "verdun", mode: "ctf" };
  expect(beatProblem(good)).toBeNull();
  for (const bad of [{ v: 2 }, { visit: "me" }, { battle: 4 }, { kind: "bot" }, { map: "<b>" }, { mode: "x".repeat(41) }, { gone: "yes" }])
    expect(beatProblem({ ...good, ...bad })).not.toBeNull();
  expect(beatProblem(null)).not.toBeNull();
});
