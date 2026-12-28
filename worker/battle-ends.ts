import { coopTickRate } from "../src/coop/protocol";
import type { BattleListing } from "../src/coop/squads";

// When a public battle's clock runs out, for the landing's battle list: the
// clock its players see (the attack's deadline on attack and defend), or the
// next battle's start between rounds. Rounded to 15 s, so the listing only
// changes, and goes to the lobby, when the clock really moves.
export function battleEnds(
  game: { tick: number; duration: number; offensive?: { deadline: number } | null },
  phase: BattleListing["phase"],
  rematchUntil: number,
  now: number,
): { ends?: number } {
  const round = (at: number) => Math.round(at / 15_000) * 15_000;
  if (phase === "ended") return rematchUntil > now ? { ends: round(rematchUntil) } : {};
  const end = game.offensive ? game.offensive.deadline : game.duration;
  if (!Number.isFinite(end) || end >= Number.MAX_SAFE_INTEGER) return {};
  return { ends: round(now + (Math.max(0, end - game.tick) * 1000) / coopTickRate) };
}
