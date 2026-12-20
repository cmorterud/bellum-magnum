import { describe, expect, it } from "vitest";
import { defaultMaxRooms, maxRooms, maxRoomsPerAddress, runExpiryMs, runRefusal, runVerdict, type RunRow } from "./room-cap";

const now = 10_000_000;
const rows = (n: number, runner = (i: number) => `r${i}`): RunRow[] =>
  Array.from({ length: n }, (_, i) => ({ room: `sq-${i}`, runner: runner(i), updated: now - 1000 }));

describe("room cap", () => {
  it("lets a room start while the front has space", () => {
    expect(runVerdict([], "sq-new", "a", now)).toBe("ok");
    expect(runVerdict(rows(defaultMaxRooms - 1), "sq-new", "a", now)).toBe("ok");
  });

  it("refuses a new room once the cap is reached, but never one already running", () => {
    const full = rows(defaultMaxRooms);
    expect(runVerdict(full, "sq-new", "a", now)).toBe("full");
    expect(runVerdict(full, "sq-3", "r3", now)).toBe("ok");
    expect(runVerdict(rows(5), "sq-new", "a", now, 5)).toBe("full");
  });

  it("limits how many running rooms one address leads", () => {
    const mine = rows(maxRoomsPerAddress, () => "me");
    expect(runVerdict(mine, "sq-new", "me", now)).toBe("address");
    expect(runVerdict(mine, "sq-new", "someone-else", now)).toBe("ok");
    expect(runVerdict(mine, "sq-0", "me", now)).toBe("ok");
    // A room with no known address only meets the overall cap.
    expect(
      runVerdict(
        rows(3, () => ""),
        "sq-new",
        "",
        now,
      ),
    ).toBe("ok");
  });

  it("forgets rooms that stopped renewing", () => {
    const stale = rows(defaultMaxRooms).map((r) => ({ ...r, updated: now - runExpiryMs }));
    expect(runVerdict(stale, "sq-new", "a", now)).toBe("ok");
  });

  it("reads COOP_MAX_ROOMS, falling back to the default", () => {
    expect(maxRooms("40")).toBe(40);
    for (const bad of [undefined, "", "0", "-3", "2.5", "lots", "5000"]) expect(maxRooms(bad)).toBe(defaultMaxRooms);
  });

  it("tells the squad why", () => {
    expect(runRefusal("full")).toMatch(/too many battles/);
    expect(runRefusal("address")).toMatch(/already leads/);
  });
});
