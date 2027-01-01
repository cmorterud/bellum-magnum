import { type ScreenDevice, setScreenSamples } from "./screen-samples";

// A browser can take the graphics card away in the middle of a battle (a driver
// update, a laptop waking, another page using too much) and give it back a
// moment later. The engine then forgets what it had there and sends everything
// again. But the battle goes on in between, and a buffer filled in that gap gets
// a handle that is worth nothing once the card is back: the engine takes it for
// a buffer already sent, and floors, soldiers and effects stayed black or
// missing until the page was loaded again.

// It also gives the screen back the samples it had at the start of the page. With
// post-processing the battle draws it with one (screen-samples.ts): the finished
// picture was then drawn where nobody saw it, and the screen stayed black.

type Resettable = { loseContext(): void; restoreContext(): void };

/** Forgets what was made while the card was away before everything is sent again. */
export function installGraphicsReset(device: unknown) {
  const resettable = device as Partial<Resettable> & ScreenDevice,
    restore = resettable.restoreContext;
  if (!restore) return;
  resettable.restoreContext = function (this: Resettable) {
    const { samples } = resettable;
    this.loseContext();
    restore.call(this);
    if (samples) setScreenSamples(resettable, samples);
  };
}
