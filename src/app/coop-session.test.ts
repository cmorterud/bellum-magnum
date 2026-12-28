import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { coopSetup, type CoopSetup } from "../coop/protocol";
import { bindMatch, showBriefingMuster, type CoopSessionHost } from "./coop-session";
import { coopState } from "./coop-state";

// The leader's match picker outside a browser: only the elements it touches.
type Part = {
  value: string;
  hidden: boolean;
  disabled: boolean;
  textContent: string;
  options: never[];
  onclick?: () => void;
  onchange?: () => void;
};
const part = (value = ""): Part => ({ value, hidden: false, disabled: false, textContent: "", options: [] });

function picker(last: CoopSetup, pick: string) {
  const parts: Record<string, Part> = {
    "coop-next-map": part(pick),
    "coop-next-mode": part("map"),
    "coop-next-side": part(last.side),
    "coop-next-difficulty": part(last.difficulty),
    "coop-next-split": part("together"),
    "coop-next-fields": Object.assign(part(), { classList: { toggle: () => false } }),
  };
  const left: URLSearchParams[] = [];
  const host = {
    el: (id: string) => (parts[id] ??= part()),
    coopMapFor: (id: string) => ({ id }),
    musterMaps: () => [{ id: pick, size: 32 }],
    musterLast: { setup: last },
    params: new URLSearchParams("coop=sq-abcdefghjkmn&map=railhead&join=1"),
    leaveFor: (query: URLSearchParams) => left.push(query),
    tanksOn: false,
    rainOn: false,
  } as unknown as CoopSessionHost;
  bindMatch(host);
  return { parts, left, go: parts["coop-next-go"], note: () => parts["coop-next-note"]?.textContent };
}

describe("the leader's Go there button", () => {
  const last = coopSetup("railhead", false, false);
  beforeEach(() => vi.stubGlobal("document", { getElementById: () => null }));
  afterEach(() => {
    vi.unstubAllGlobals();
    coopState.client = undefined;
    coopState.movingSquad = false;
  });
  const connected = (sent: boolean) => {
    const next = vi.fn((_: CoopSetup) => sent);
    coopState.client = { next } as unknown as typeof coopState.client;
    return next;
  };

  it("tells the room while the squad is connected", () => {
    const next = connected(true);
    const { go, note, left } = picker(last, "night-raid");
    expect(go.hidden).toBe(false);
    expect(go.textContent).toBe("Go to Ypres at night");
    go.onclick!();
    expect(next.mock.calls[0][0].map).toBe("night-raid");
    expect(note()).toBe("Telling the squad…");
    expect(left).toHaveLength(0);
  });

  // The room closed a minute after the battle and the button stayed up, doing
  // nothing at all (Cody's friend, 2026-12-23).
  it("opens the squad's room again on the new battlefield after it closed", () => {
    const { go, left } = picker(last, "night-raid");
    go.onclick!();
    expect(left).toHaveLength(1);
    expect(left[0].get("coop")).toBe("sq-abcdefghjkmn");
    expect(left[0].get("map")).toBe("night-raid");
    // squadNext joins by itself once the battlefield is built.
    expect(left[0].get("squadNext")).toBe("1");
  });

  it("says so, and can be pressed again, when the connection is down for a moment", () => {
    connected(false);
    const { go, note, left } = picker(last, "night-raid");
    go.onclick!();
    expect(note()).toMatch(/Try again/);
    expect(go.disabled).toBe(false);
    expect(left).toHaveLength(0);
  });
});

// "Raise squad" on the website takes the mouse for the battle, and the lobby
// opened with the pointer still captured (Cody, 2026-12-23).
describe("the squad's lobby", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("gives the mouse back when it opens", () => {
    const exitPointerLock = vi.fn();
    vi.stubGlobal("document", { getElementById: () => ({}), pointerLockElement: {}, exitPointerLock });
    expect(showBriefingMuster({} as CoopSessionHost, "muster")).toBe(true);
    expect(exitPointerLock).toHaveBeenCalledOnce();
  });
});
