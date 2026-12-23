// A question to a Durable Object that only reads. Cloudflare asks again by
// itself while the object hasn't been reached, but not once it has: an object
// moved or restarted mid-call fails the caller, though the same question is
// answered a moment later. `ask` must take a new stub each time, as a failure
// breaks the old one, and must be safe to run twice.
export const askAgainMs = 200;

export async function askAgain<T>(ask: () => Promise<T>, what: string): Promise<T> {
  try {
    return await ask();
  } catch (error) {
    const { retryable, overloaded } = (error ?? {}) as { retryable?: boolean; overloaded?: boolean };
    // The log says what failed: the caller only ever sees a 500.
    console.warn(`${what} failed (retryable: ${!!retryable}, overloaded: ${!!overloaded})`, error);
    if (!retryable || overloaded) throw error;
  }
  await new Promise((resolve) => setTimeout(resolve, askAgainMs));
  return ask();
}
