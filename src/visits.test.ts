import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type Freeze, freezeText, type Link, VisitMinutes } from "./visit-minutes";
import { placeOf, roughly, Visits } from "./visits";
import { visitProblem, type VisitEvent } from "./visit-events";

function visit() {
  const sent: VisitEvent[] = [],
    kept = new Map<string, string>();
  const time = { now: 0 };
  const store = { get: (k: string) => kept.get(k) ?? null, set: (k: string, v: string) => void kept.set(k, v) };
  const visits = new Visits(
    (body) => {
      const event = JSON.parse(body);
      expect(visitProblem(event)).toBeNull();
      sent.push(event);
    },
    "abc1234",
    store as never,
    () => "0123456789abcdef",
    { now: () => time.now, date: () => 1_800_000_000_000 + time.now },
  );
  const wait = (ms: number) => {
    for (const end = time.now + ms; time.now < end; ) {
      time.now += 1000;
      vi.advanceTimersByTime(1000);
    }
  };
  return { visits, sent, kept, wait };
}
beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());
const steps = (sent: VisitEvent[]) => sent.map((e) => e.step);

describe("visits", () => {
  it("says nothing until somebody touches the page, then says how long ago it was", () => {
    const { visits, sent, wait } = visit();
    visits.step("here", "/");
    wait(12_000);
    expect(sent).toEqual([]);
    visits.touch();
    expect(sent).toMatchObject([{ step: "here", ago: 12, text: "/", kind: "site" }]);
  });

  it("leaves out presses in a battle that was built behind the website", () => {
    const { visits, sent } = visit(),
      page = { addEventListener: vi.fn(), location: { pathname: "/", search: "?map=railhead&play=1" } } as unknown as Window;
    vi.stubGlobal("window", page);
    // The game is up before Play is pressed, and only then does its page begin to listen.
    visits.clicks.place = () => "battle";
    visits.installPressed();
    visits.clicks.press(500, "page");
    visits.leave();
    expect(steps(sent)).toEqual(["press", "left"]);
    vi.unstubAllGlobals();
  });

  it("says how clicks were answered as he goes, before its goodbye", () => {
    const { visits, sent, wait } = visit();
    visits.touch();
    visits.clicks.press(0, "hero-deploy");
    visits.clicks.timed({ startTime: 0, duration: 640, interactionId: 1 });
    wait(1000);
    visits.sight(true);
    visits.sight(true);
    visits.leave();
    expect(steps(sent)).toEqual(["clicks", "clicks", "left"]);
    expect(sent[0]).toMatchObject({ text: "site: hero-deploy", n: [1, 1, 1, 0, 0, 0, 640, -1] });
    expect(sent[1].n).toEqual([0, 0, 0, 0, 0, 0, 0, 1]);
  });

  it("tells of a loading that never ends", () => {
    const { visits, sent, wait } = visit();
    visits.touch();
    visits.cover({ what: "up" });
    visits.cover({ what: "stage", text: "Digging the trenches" });
    wait(130_000);
    visits.leave();
    expect(steps(sent)).toEqual(["press", "loading", "loading", "loading", "loading", "loading", "left"]);
    expect(sent[1]).toMatchObject({ text: "Digging the trenches", n: [10_000], load: 1_800_000_000 });
    expect(sent.at(-1)).toMatchObject({ text: "Digging the trenches", n: [130_000], load: 1_800_000_000 });
  });

  it("a battle built behind the website speaks up at the press of Play, and the website then stops", () => {
    const site = visit(),
      frame = visit(),
      page = { addEventListener: vi.fn(), location: { pathname: "/" } } as unknown as Window;
    vi.stubGlobal("window", page);
    site.visits.install(page);
    site.visits.touch();
    frame.wait(20_000);
    expect(frame.sent).toEqual([]);
    site.visits.hush();
    frame.visits.installPressed();
    frame.wait(1000);
    frame.visits.cover({ what: "battle" });
    site.visits.leave();
    expect(steps(site.sent)).toEqual(["here"]);
    expect(steps(frame.sent)).toEqual(["press", "battle"]);
    expect(frame.sent[1].n).toEqual([1000]);
    vi.unstubAllGlobals();
  });

  it("measures a loading up to the battle, without the wait for a click", () => {
    const { visits, sent, wait } = visit();
    visits.touch();
    wait(5000);
    visits.cover({ what: "up" });
    wait(4000);
    visits.cover({ what: "ready" });
    wait(60_000);
    visits.cover({ what: "battle" });
    wait(60_000);
    visits.leave();
    expect(steps(sent)).toEqual(["link", "ready", "battle", "left"]);
    expect(sent[2].n).toEqual([4000]);
    // Named, so that its battle counts as opened even if "ready" and "battle" got lost.
    expect(sent[3]).toMatchObject({ load: sent[2].load, text: "", n: [] });
  });

  it("names the loading a battle came from, and not the next one", () => {
    const { visits, sent, wait } = visit();
    visits.touch();
    visits.cover({ what: "up" });
    wait(4000);
    visits.cover({ what: "battle" });
    wait(10_000);
    visits.step("minute");
    visits.cover({ what: "up" });
    visits.step("notes", "{}");
    const [press, , minute, next, notes] = sent;
    expect([minute.load, notes.load]).toEqual([press.load, press.load]);
    expect(next.load).not.toBe(press.load);
  });

  it("says when a loading page goes out of sight, but not one that closes or has loaded", () => {
    const { visits, sent, wait } = visit();
    visits.touch();
    visits.sight(true);
    visits.cover({ what: "up" });
    wait(3000);
    visits.sight(true);
    visits.sight(false);
    expect(sent.slice(1)).toMatchObject([
      { step: "loading", text: "Fetching the game (tab in the background)", n: [3000] },
      { step: "loading", text: "Fetching the game" },
    ]);
    visits.leave();
    visits.sight(true);
    expect(steps(sent)).toEqual(["press", "loading", "loading", "left"]);
  });

  it("a page kept for the Back button loads no longer", () => {
    const { visits, sent, wait } = visit();
    visits.touch();
    visits.cover({ what: "up" });
    wait(1000);
    visits.leave();
    wait(3_340_000);
    visits.leave();
    expect(steps(sent)).toEqual(["press", "left", "left"]);
    expect(sent[1].n).toEqual([1000]);
    expect(sent[2]).toMatchObject({ text: "", n: [] });
  });

  it("says that it failed", () => {
    const { visits, sent, wait } = visit();
    visits.touch();
    visits.cover({ what: "up" });
    wait(3000);
    visits.cover({ what: "failed", text: "No connection" });
    wait(60_000);
    expect(steps(sent)).toEqual(["press", "failed"]);
  });

  it("says roughly how long ago this browser last played", () => {
    const { visits, sent, wait } = visit();
    visits.touch();
    visits.step("minute");
    wait(3 * 3600_000 + 5000);
    visits.step("minute");
    expect(sent.map((e) => e.since)).toEqual([-1, 4 * 3600]);
    expect([roughly(20), roughly(90_000), roughly(300_000)]).toEqual([300, 90_000, 345_600]);
  });

  it("tells of a Play tap on a phone, which stays on the site", () => {
    const { visits, sent } = visit();
    visits.touch();
    visits.phone("told");
    visits.phone("play", new URLSearchParams("map=verdun&mode=ctf&play=1"));
    visits.step("left");
    expect(sent).toMatchObject([
      { step: "phone", text: "told", kind: "site" },
      { step: "phone", text: "play", map: "verdun", load: 0 },
      { step: "left", kind: "site", map: "" },
    ]);
  });

  it("lets the game have its last word before the page says that it closes", () => {
    const { visits, sent } = visit();
    visits.touch();
    visits.lastWord = () => visits.step("notes", "{}");
    visits.leave();
    expect(steps(sent)).toEqual(["notes", "left"]);
  });

  it("knows where an address leads", () => {
    const of = (query: string) => placeOf(new URLSearchParams(query));
    expect(of("")).toEqual({ kind: "site", map: "", mode: "" });
    expect(of("map=verdun&mode=ctf&play=1")).toEqual({ kind: "alone", map: "verdun", mode: "ctf" });
    expect(of("map=training").kind).toBe("practice");
    expect(of("map=verdun&coop=secret-room").kind).toBe("coop");
    expect(JSON.stringify(of("map=verdun&coop=secret-room"))).not.toContain("secret");
  });
});

describe("minutes of play", () => {
  const play = (touched: boolean, link?: Link, ms = 20) => {
    const sent: number[][] = [],
      work: number[] = [];
    const minutes = new VisitMinutes(
      (n, workMs, _seconds, _freeze, drawMs) => {
        sent.push(n);
        work.push(workMs, drawMs!);
      },
      () => touched,
    );
    minutes.begin(0);
    for (let t = 0; t < 70_000; t += ms) minutes.frame(ms, true, t, link, 7, 2);
    return { sent, minutes, work };
  };
  it("sends the first after ten seconds and then one a minute", () => {
    const { sent, minutes, work } = play(true);
    expect(sent).toHaveLength(2);
    expect(work).toEqual([7, 2, 7, 2]);
    expect(sent[0][0]).toBeCloseTo(50);
    expect(sent[0].slice(3)).toEqual([0, 0, -1, -1, -1]);
    minutes.frame(1500, true, 70_000);
    for (let i = 0; i < 300; i++) minutes.frame(20, true, 70_000);
    minutes.end(80_000);
    expect(sent[2][2]).toBe(1500);
    expect(sent[2][4]).toBe(1);
  });
  it("says how long each covers, and what the longest freeze was made of", () => {
    const told: [number, Freeze | undefined][] = [];
    const windows: number[][] = [];
    const minutes = new VisitMinutes(
      (_n, _work, seconds, freeze) => told.push([seconds, freeze]),
      () => true,
      { between: (from, to) => (windows.push([from, to]), 150), timersStill: () => 3000 },
    );
    let t = 0;
    const frames = (count: number, ms = 20, work = 7) => {
      for (let i = 0; i < count; i++) minutes.frame(ms, true, (t += ms), undefined, work);
    };
    minutes.begin(0);
    frames(200);
    frames(1, 3100, 12);
    frames(3150);
    expect(told[0]).toEqual([10, { ms: 3100, at: 4, gameMs: 12, pageMs: 150, timersMs: 3000 }]);
    expect(windows).toEqual([[4000, 7100]]);
    expect(told[1]).toEqual([60, undefined]);
    // In a later minute, and another battle: from that battle's beginning.
    minutes.begin(t);
    frames(500);
    frames(100);
    frames(1, 1500, 1400);
    frames(300);
    minutes.end(t);
    expect(told.at(-1)![1]).toMatchObject({ at: 12, gameMs: 1400 });
    expect(freezeText(told[0][1]!)).toBe("froze 3.1 s at 4 s: game 0.0 s, page 0.1 s, timers 3.0 s");
    expect(freezeText({ ms: 1500, at: 12, gameMs: 1400 })).toBe("froze 1.5 s at 12 s: game 1.4 s");
    // A shorter stop is told too, to the hundredth.
    minutes.begin(t);
    frames(20);
    frames(1, 333, 190);
    frames(500);
    minutes.end(t);
    expect(freezeText(told.at(-1)![1]!)).toBe("froze 0.33 s at 0 s: game 0.19 s, page 0.15 s, timers 3.00 s");
  });
  it("leaves out a battle nobody is at", () => expect(play(false).sent).toEqual([]));
  it("measures an uneven connection, but not while the page itself stood still", () => {
    const link = { latencyMs: 40, jitterMs: 120, silentMs: 300, pageHeld: false };
    expect(play(true, link).sent[0].slice(5)).toEqual([40, 100, 300]);
    expect(play(true, { ...link, pageHeld: true }).sent[0].slice(5)).toEqual([-1, -1, -1]);
  });
});
