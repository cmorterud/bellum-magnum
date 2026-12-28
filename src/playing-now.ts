// Who is playing now: a page in a battle says so once a minute, alone or
// online, and the Worker (worker/playing-now.ts) counts them for the owner's
// private page. A beat carries the battlefield, the mode and whether the
// player is alone, training, in co-op or in a public battle, with two random
// ids: one for this tab's visit, one for the battle. Neither says who the
// player is; the visit's goes when the tab closes, and the Worker forgets
// both after two days (privacy/index.html says so).

export const playingKinds = ["alone", "practice", "coop", "public"] as const;
export type PlayingKind = (typeof playingKinds)[number];

export const playingPath = "/playing-now";
/** How often a page in a battle says it is still there. */
export const beatMs = 60_000;
/** Someone unheard of for this long has stopped: two beats and some slack. */
export const stillPlayingMs = 150_000;
/** How long the Worker keeps a battle: enough for "today" anywhere in the world. */
export const keepPlayingMs = 48 * 60 * 60_000;
export const maxBeatBytes = 512;

export interface PlayingBeat {
  v: 1;
  visit: string;
  battle: string;
  kind: PlayingKind;
  map: string;
  mode: string;
  /** The page is closing. */
  gone?: true;
}

/** What the private page is told. */
export interface PlayingReply {
  at: number;
  now: { kind: PlayingKind; map: string; mode: string; since: number }[];
  /** Battles leave training out; people count everyone. */
  today: { people: number; battles: number; maps: { map: string; people: number; battles: number }[] };
  /** When anyone was last heard from, in the two days kept. */
  last: number | null;
}

const idPattern = /^[0-9a-f]{16}$/;
const namePattern = /^[a-z0-9-]{1,40}$/;

/** Why the Worker refuses a beat, or null when it counts. */
export function beatProblem(b: unknown): string | null {
  if (!b || typeof b !== "object") return "Not a beat";
  const x = b as Record<string, unknown>;
  if (x.v !== 1) return "Old game version";
  for (const key of ["visit", "battle"] as const) if (typeof x[key] !== "string" || !idPattern.test(x[key])) return `Bad ${key}`;
  for (const key of ["map", "mode"] as const) if (typeof x[key] !== "string" || !namePattern.test(x[key])) return `Bad ${key}`;
  if (!(playingKinds as readonly unknown[]).includes(x.kind)) return "Bad kind";
  if (x.gone !== undefined && x.gone !== true) return "Bad gone";
  return null;
}

export const newPlayingId = (): string =>
  [...crypto.getRandomValues(new Uint8Array(8))].map((byte) => byte.toString(16).padStart(2, "0")).join("");

const visitKey = "bellum-magnum.visit";
/** This tab's visit: one person moving between battlefields (each a new page) counts once. */
export function visitId(storage: () => Pick<Storage, "getItem" | "setItem"> = () => sessionStorage): string {
  try {
    const kept = storage().getItem(visitKey);
    if (kept && idPattern.test(kept)) return kept;
    const id = newPlayingId();
    storage().setItem(visitKey, id);
    return id;
  } catch {
    return newPlayingId();
  }
}

/** Says this page is in a battle while it is. Never throws, never waits on the network. */
export class PlayingBeacon {
  private battle?: string;
  private sentAt?: number;
  constructor(
    private send: ((body: string) => void) | undefined,
    private where: () => Pick<PlayingBeat, "kind" | "map" | "mode">,
    private visit: () => string = visitId,
  ) {}

  /** A battle starts. Training restarts on every retry and stays one. */
  begin() {
    if (this.battle && this.where().kind === "practice") return;
    this.battle = newPlayingId();
    this.sentAt = undefined;
  }

  /** Each frame; `playing` is false while paused, hidden or over. */
  frame(playing: boolean, now: number) {
    if (!this.send || !playing || !this.battle || (this.sentAt !== undefined && now - this.sentAt < beatMs)) return;
    this.sentAt = now;
    this.post();
  }

  /** The page is closing: whoever was playing has stopped. A page brought back says so again. */
  leave() {
    if (this.sentAt === undefined) return;
    this.sentAt = undefined;
    this.post(true);
  }

  private post(gone?: true) {
    try {
      const beat: PlayingBeat = { v: 1, visit: this.visit(), battle: this.battle!, ...this.where(), ...(gone && { gone }) };
      if (!beatProblem(beat)) this.send!(JSON.stringify(beat));
    } catch {
      /* counting must never disturb the game */
    }
  }
}
