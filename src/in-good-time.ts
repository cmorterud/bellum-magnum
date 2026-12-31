/** Waits for this, but no longer than a battle's making should be held up by something it can do without. */
export const inGoodTime = (work: Promise<unknown> | undefined, ms = 5000): Promise<unknown> =>
  Promise.race([work, new Promise((late) => setTimeout(late, ms))]);
