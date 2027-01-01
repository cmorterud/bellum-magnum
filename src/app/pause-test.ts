// ?pausetest: finds what makes a browser stand still as a battle is stopped and
// taken up again (Cody, 2027-01-01: Safari on a Mac lags, Chrome doesn't). The
// player stops and resumes ten times as told. Each round leaves out one thing
// that stopping does, and the longest wait of each is shown at the end, to copy.
// Nothing is sent or kept. Fetched only when the address asks for it.
import { buildVersionLabel } from "../build-version";
import { unpause } from "./battle-flow";
import { audio, paused, renderer, setMouseCaptureNeeded, setMouseCapturePending, started } from "./battle-state";
import { longest, report, rounds, watchMs, type Round, type Waits, type Way } from "./pause-test-report";

export function beginPauseTest() {
  const pictures: number[] = [],
    beats: number[] = [],
    drawn: [at: number, ms: number][] = [],
    calls: [at: number, ms: number][] = [],
    seen: [at: number, what: string][] = [];
  const keep = (list: unknown[]) => list.length > 6000 && list.splice(0, 3000);
  const picture = () => {
    pictures.push(performance.now());
    keep(pictures);
    requestAnimationFrame(picture);
  };
  requestAnimationFrame(picture);
  setInterval(() => {
    beats.push(performance.now());
    keep(beats);
  }, 5);
  let begun = 0;
  renderer.app.on("framerender", () => (begun = performance.now()));
  renderer.app.on("frameend", () => {
    drawn.push([performance.now(), performance.now() - begun]);
    keep(drawn);
  });
  for (const [on, name, say] of [
    [window, "blur", () => "window-left"],
    [window, "focus", () => "window-back"],
    [window, "resize", () => `size-${innerWidth}x${innerHeight}`],
    [document, "visibilitychange", () => (document.hidden ? "tab-hidden" : "tab-shown")],
    [document, "pointerlockchange", () => (document.pointerLockElement ? "mouse-taken" : "mouse-free")],
  ] as [EventTarget, string, () => string][])
    on.addEventListener(name, () => seen.push([performance.now(), say()]));

  let way: Way = rounds[0];
  const without = (what: Way) => way === what || way === "all";
  // Each of the browser's own calls that stopping makes is timed, and left out in its rounds.
  const timed = <T>(call: () => T): T => {
    const at = performance.now();
    const answer = call();
    calls.push([performance.now(), performance.now() - at]);
    return answer;
  };
  const wrapped = new WeakSet<AudioContext>();
  const wrapSound = () => {
    const context = audio?.context;
    if (!context || wrapped.has(context)) return;
    wrapped.add(context);
    const suspend = context.suspend.bind(context),
      resume = context.resume.bind(context);
    context.suspend = () => (without("sound") ? Promise.resolve() : timed(suspend));
    context.resume = () => (without("sound") && context.state === "running" ? Promise.resolve() : timed(resume));
  };
  const canvas = renderer.canvas,
    take = canvas.requestPointerLock.bind(canvas),
    free = document.exitPointerLock.bind(document);
  document.exitPointerLock = () => timed(free);
  canvas.requestPointerLock = (options) => {
    if (!without("mouse") || !paused) return timed(() => take(options));
    setMouseCapturePending(false);
    setMouseCaptureNeeded(false);
    unpause();
    return Promise.resolve();
  };
  const style = document.createElement("style");
  document.head.append(style);

  const box = document.createElement("div");
  box.id = "pause-test";
  box.style.cssText =
    "position:fixed;z-index:99;left:50%;top:12px;transform:translateX(-50%);max-width:92vw;padding:12px 18px;background:#101a1a;color:#f4e6b8;font:700 17px/1.35 system-ui;border:2px solid #f4e6b8;pointer-events:none;white-space:pre-wrap";
  document.body.append(box);
  const say = (text: string) => {
    if (box.textContent !== text) box.textContent = text;
  };
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const until = async (ready: () => boolean) => {
    while (!ready()) await wait(20);
  };
  // The press itself, by the browser's clock: a page that stands still hears of it late.
  let pressed = 0;
  for (const type of ["keydown", "click"])
    addEventListener(
      type,
      (e) => e.isTrusted && (type === "click" || (e as KeyboardEvent).code === "Escape") && (pressed = e.timeStamp),
      true,
    );
  // Losing the mouse stops the battle before the key is heard.
  document.addEventListener("pointerlockchange", (e) => !document.pointerLockElement && (pressed = e.timeStamp), true);
  const most = (list: readonly [number, number][], from: number) =>
    Math.round(Math.max(0, ...list.filter(([at]) => at > from).map(([, ms]) => ms)));
  const waits = (from: number): Waits => ({
    picture: longest(pictures, from),
    page: longest(beats, from),
    drawing: most(drawn, from),
    call: most(calls, from),
    pictures: pictures.filter((at) => at > from).length,
  });

  void (async () => {
    say("Pause test. Start the battle to begin.");
    await until(() => started && !paused);
    const list: Round[] = [];
    for (const next of rounds) {
      const title = `Pause test, ${list.length + 1} of ${rounds.length}. `;
      if (!document.pointerLockElement) say(`${title}Click the battlefield.`);
      setMouseCaptureNeeded(!document.pointerLockElement);
      await until(() => !paused && !!document.pointerLockElement);
      way = next;
      wrapSound();
      style.textContent = without("blur") ? "#menu.overlay{backdrop-filter:none!important;-webkit-backdrop-filter:none!important}" : "";
      say(`${title}Wait…`);
      // The mouse being taken has its own wait; it must be over before the next is measured.
      await wait(watchMs);
      const quiet = performance.now();
      await wait(watchMs);
      const before = waits(quiet),
        held = !!document.pointerLockElement;
      say(`${title}Press Esc.`);
      await until(() => paused);
      const stopped = Math.min(pressed || performance.now(), performance.now());
      say(`${title}Wait…`);
      await wait(watchMs);
      const stop = waits(stopped);
      say(`${title}Click Resume.`);
      await until(() => !paused);
      const went = Math.min(pressed, performance.now());
      say(`${title}Wait…`);
      await wait(watchMs);
      const go = waits(went);
      list.push({ way: next, held, before, stop, go, seen: seen.splice(0).map(([at, what]) => `${what}@${Math.round(at - stopped)}`) });
    }
    way = "usual";
    style.textContent = "";
    document.exitPointerLock();
    const text = report(list, `${buildVersionLabel()}, ${innerWidth}x${innerHeight}, ${navigator.userAgent}`);
    say(`Done, thank you. Copy this and send it to Claude:\n\n${text}\n\n`);
    Object.assign(box.style, {
      pointerEvents: "auto",
      font: "12px/1.5 ui-monospace, monospace",
      maxHeight: "80vh",
      overflow: "auto",
      userSelect: "text",
    });
    const copy = document.createElement("button");
    copy.textContent = "Copy";
    copy.onclick = () =>
      navigator.clipboard.writeText(text).then(
        () => (copy.textContent = "Copied"),
        () => (copy.textContent = "Select the text and copy it"),
      );
    box.append(copy);
  })();
}
