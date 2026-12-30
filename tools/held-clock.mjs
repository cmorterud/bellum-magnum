// Plays a solo battle by the check's own clock instead of the wall's, so the
// same code always gives the same battle. The page's timers and frames move
// only when the check says so, a frame at a time, and each frame waits until
// the simulation's worker has answered the one before. A slow machine then
// takes longer over the battle and changes nothing in it.
import { setTimeout as delay } from "node:timers/promises";

// Fifteen pictures a second: at thirty a release's slowest Mac took 19 minutes over the battle (2026-12-30).
const frameMs = 1000 / 15;

/** Before the page's own scripts: nothing in a battle may depend on how fast this machine is, or on chance. */
function settle(chance) {
  // Paths are searched for a few milliseconds a frame, so a slow machine found them later. Here a search always ends in its step.
  const post = Worker.prototype.postMessage;
  Worker.prototype.postMessage = function (message, ...rest) {
    if (message?.type === "start" && message.battle)
      message = { ...message, battle: { ...message.battle, navigationMs: Infinity, ...(chance ? { seed: chance } : {}) } };
    return post.call(this, message, ...rest);
  };
  let seed = 20261230 + chance;
  Math.random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

/** `chance` picks another battle to play; 0 is the one the game itself deals. */
export async function heldClock(page, chance = 0) {
  await page.addInitScript(settle, chance);
  await page.clock.install();
  let held = false;
  const answered = async () => {
    for (let waited = 0; ; waited++) {
      const inFlight = await page.evaluate(() => window.__matchState?.().inFlight ?? 0);
      if (!inFlight) return;
      if (waited > 6000) throw Error("the simulation's worker stopped answering");
      await delay(waited < 20 ? 1 : 10);
    }
  };
  return {
    get held() {
      return held;
    },
    /** From here on the page's time stands still between calls of pass(). */
    async hold() {
      if (held) return;
      held = true;
      // The clock can only be stopped at a time still to come, and a busy machine may pass the first one before it hears of it.
      for (const ahead of [500, 1000, 2000, 4000, 8000, 16_000])
        try {
          return await page.clock.pauseAt(await page.evaluate((ahead) => Date.now() + ahead, ahead));
        } catch (error) {
          if (!/to the past/.test(error.message) || ahead === 16_000) throw error;
        }
    },
    /** Lets the clock run by itself again. */
    async free() {
      if (held) await page.clock.resume();
      held = false;
    },
    /** Lets this much of the battle go by. */
    async pass(ms) {
      if (!held) return delay(ms);
      for (let left = Math.max(1, Math.round(ms / frameMs)); left > 0; left--) {
        await page.clock.fastForward(frameMs);
        await answered();
      }
    },
  };
}
