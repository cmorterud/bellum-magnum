// This page's side of a co-op match: the connection, the seats and what the
// last snapshot said about them (who is in, pings, salutes, rallies, spots),
// the squad board and the HUD's co-op notice. One object instead of module
// variables in src/main.ts, so the page's parts share it directly.
import type { CoopClient } from "../coop/client";
import type { VoteView } from "../coop/fair-play";
import { coopSeats, type Pings, type Presence, type Snapshot } from "../coop/protocol";
import type { Command } from "../command";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import type { SquadCourse } from "../coop/drill-view";
import type { SpotMark } from "../spotting";
import type { SquadMark } from "../coop/squad-marks";

export const coopState = {
  client: undefined as CoopClient | undefined,
  // The squad leader moved the squad here after a round: this page joins its
  // seat on its own once the battlefield is built (followSquad). &join=1
  // (Raise squad, or Join on the open squads list) goes straight into the
  // squad with the last kit used, the same way.
  movingSquad: false,
  connected: coopSeats.map(() => false) as Presence,
  // A short co-op notice that wins the HUD status line until noticeUntil (performance.now ms).
  notice: "",
  noticeUntil: 0,
  // A public battle's running vote on removing a player.
  vote: undefined as VoteView | undefined,
  pings: coopSeats.map(() => null) as Pings,
  // The seats with a player in them; the rest of the soldiers are bots.
  humans: [] as readonly number[],
  salutes: coopSeats.map(() => -1) as Snapshot["salutes"],
  rallies: coopSeats.map(() => null) as Snapshot["rallies"],
  rallyTicks: coopSeats.map(() => -1) as Snapshot["salutes"],
  // Each seat's spot as the last snapshot had it (src/spotting.ts).
  spots: [] as readonly (SpotMark | null)[],
  // Those of this player's squad as his screen shows them, for the battle and both maps.
  marks: [] as readonly SquadMark[],
  // Basic training as the room last sent it, for a squad at the camp.
  drill: undefined as SquadCourse | undefined,
  // ?coopReview=play: a scripted player at the controls (src/app/review-hooks.ts).
  pilot: undefined as ((g: Game, p: Soldier) => Command) | undefined,
};
