// What this browser remembers of the shared front (src/shared-front.ts): the
// player's own week, and how the line stood when he last looked, so that the
// website can say what has moved since.
import { frontParts, isFrontSide, type FrontLine, type FrontReply } from "./shared-front";
import type { OwnWeek, Seen } from "./front-words";
import { saveKeys, saveStore, type SaveStore } from "./save-store";

interface FrontRecord extends OwnWeek {
  week: number;
  /** The line at his last look, and at the one before. */
  seen?: Seen;
  before?: Seen;
}
/** Looks nearer together than this are one visit, and hear the same news. */
export const sameVisitMs = 3 * 3_600_000;

const isLine = (v: unknown): v is FrontLine =>
  !!v &&
  frontParts.every((p) => {
    const part = (v as FrontLine)[p];
    return Number.isFinite(part?.km) && (part.owner === undefined || isFrontSide(part.owner));
  });
const isSeen = (v: unknown): v is Seen => {
  const s = v as Seen | undefined;
  return !!s && Number.isFinite(s.at) && Number.isInteger(s.week) && isLine(s.line);
};

function read(store: SaveStore): FrontRecord {
  const kept = store.json<FrontRecord>(saveKeys.front),
    whole = (v: unknown) => (typeof v === "number" && Number.isFinite(v) && v > 0 ? v : 0);
  return {
    week: whole(kept?.week),
    wins: whole(kept?.wins),
    km: whole(kept?.km),
    ...(isSeen(kept?.seen) ? { seen: kept.seen } : {}),
    ...(isSeen(kept?.before) ? { before: kept.before } : {}),
  };
}

export function ownWeek(week: number, store = saveStore): OwnWeek {
  const { week: kept, wins, km } = read(store);
  return kept === week ? { wins, km } : { wins: 0, km: 0 };
}
export function addOwnWin(week: number, km: number, store = saveStore) {
  const own = ownWeek(week, store);
  store.setJson(saveKeys.front, { ...read(store), week, wins: own.wins + 1, km: own.km + km });
}

/** He looks at the line: how it stood before this visit, if he has seen it before. */
export function lookedAt({ at, week, line }: Pick<FrontReply, "at" | "week" | "line">, store = saveStore): Seen | undefined {
  const record = read(store),
    { seen } = record,
    // His last look was this visit's: what he saw before it still counts.
    before = seen && at - seen.at < sameVisitMs ? record.before : seen;
  // A visit lasts from its first look.
  if (before === seen || !seen) store.setJson(saveKeys.front, { ...record, seen: { at, week, line }, before });
  return before;
}
