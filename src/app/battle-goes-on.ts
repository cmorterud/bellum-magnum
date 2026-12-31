// What an online battle does to this page while its player isn't playing: in the
// menu, or in another tab. The battle goes on, so its smoke, flying earth and
// bodies must go on clearing too. They stood still behind the menu and kept
// piling up until every pool was full, and all of it was drawn and moved at
// once on the way back in (Cody, 2026-12-30: "extremely slow" after Escape).
import type { Event } from "../sim-types";

/** Seconds the battle's effects move on in a frame. Only a battle that is really stopped stands still. */
export const effectSeconds = (dt: number, paused: boolean, online: boolean) => (paused && !online ? 0 : dt);

// Seen for a few seconds and then gone. Everything else an event does to the picture lasts, or somebody waits for it.
const passing = new Set<Event["type"]>(["fire", "impact", "grenadeExplosion", "artilleryImpact"]);
/** With no picture drawn for this long nobody is looking: a hidden tab gets no frames, and its shots would all be waiting in it. */
export const unseenMs = 1000;
/** Whether an event's flash and smoke would be over before anybody saw them. */
export const overUnseen = (type: Event["type"], sinceFrameMs: number) => sinceFrameMs > unseenMs && passing.has(type);
