import { expect, it, vi } from "vitest";
import { linkedEnv } from "./links";

it("plays by itself until a battle is about to begin", async () => {
  const { endWarmUp, warmUp } = await import("./warm-up");
  const said = vi.spyOn(console, "log").mockImplementation(() => undefined);
  vi.stubGlobal("fetch", async () => Response.json({ value: "ok" }));
  const env = linkedEnv({}, endWarmUp),
    lobby = env.SQUAD_LOBBY.getByName("lobby");
  const warming = warmUp();
  expect(warmUp()).toBe(warming);
  // Another call of the room's says nothing about a battle.
  await lobby.report("sq-a", null);
  await vi.waitFor(() => expect(warmUp()).toBe(warming));
  expect(said).not.toHaveBeenCalled();
  expect(await lobby.claimRun("sq-a", "runner")).toBe("ok");
  await warming;
  expect(said.mock.calls[0][0]).toMatch(/^Warmed up: [\d.]+ ticks/);
  vi.unstubAllGlobals();
}, 30_000);
