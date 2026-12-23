import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { askAgain } from "./ask-again";

beforeEach(() => void vi.spyOn(console, "warn").mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

const failing = (marks: object, times = 1) => {
  let calls = 0;
  return vi.fn(async () => {
    if (calls++ < times) throw Object.assign(new Error("Durable Object reset"), marks);
    return "verdun";
  });
};

it("asks a room once more when Cloudflare says the failure will pass", async () => {
  const ask = failing({ retryable: true });
  expect(await askAgain(ask, "Room setup")).toBe("verdun");
  expect(ask).toHaveBeenCalledTimes(2);
});

it("gives up after the second failure", async () => {
  const ask = failing({ retryable: true }, 2);
  await expect(askAgain(ask, "Room setup")).rejects.toThrow("Durable Object reset");
  expect(ask).toHaveBeenCalledTimes(2);
});

it("leaves a busy room and a fault of our own alone, and logs them", async () => {
  for (const marks of [{ retryable: true, overloaded: true }, {}]) {
    const ask = failing(marks);
    await expect(askAgain(ask, "Room setup")).rejects.toThrow("Durable Object reset");
    expect(ask).toHaveBeenCalledTimes(1);
  }
  expect(console.warn).toHaveBeenCalledTimes(2);
});
