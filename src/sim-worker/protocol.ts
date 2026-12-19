// The messages between a solo battle's page and the worker that runs its
// simulation (?simworker). The page draws a copy of the battle fed from the
// worker's snapshots, the way a co-op page draws the server's
// (src/coop/client.ts applyCoopSnapshot).
import type { Command } from "../command";
import type { CoopMapId, CoopMode, Snapshot } from "../coop/protocol";
import type { LocalSoldierSnapshot } from "../coop/soldier-snapshot";
import type { Loadout } from "../loadouts";
import type { Flare } from "../flares";
import type { BotSettings, Event, Team } from "../sim-types";

/** The Game constructor's arguments a solo page uses, as plain data. */
export type SimBattle = {
  map: CoopMapId;
  mode: CoopMode;
  /** coopMapRevision of the page's map: the worker refuses a different one. */
  revision: string;
  bots: boolean;
  durationTicks: number;
  seed: number;
  botSettings?: Partial<BotSettings>;
  teamSize: number;
  humanPlayerIds: readonly number[];
  humanTeam: Team;
  ambientArtillery?: boolean;
  tanks: boolean;
  rain: boolean;
  zeroHour: boolean;
  standTo: number;
  wounds?: boolean;
  loadout: Loadout;
  /** ?tank=1: the player begins in command of their side's tank. */
  tank: boolean;
  /** Milliseconds of navigation rebuild each batch of ticks may spend. */
  navigationMs: number;
};

/**
 * One tick's input. bot: an autoplaying soldier, whose bot decides in the
 * worker (where the battle is) and keeps the page's view and redeploy.
 */
export type SimInput = { command: Command; bot?: boolean };

export type PageMessage =
  | { type: "start"; battle: SimBattle }
  | { type: "step"; inputs: SimInput[] }
  | { type: "loadout"; kit: Loadout }
  | { type: "shortenStandTo"; ticks: number }
  | { type: "flare"; flare: Omit<Flare, "id"> };

/** A batch of ticks: each tick's events, then the state after the last. */
export type SimResult = {
  events: Event[][];
  snapshot: Snapshot;
  local: LocalSoldierSnapshot;
  /** Milliseconds the worker spent stepping the batch. */
  ms: number;
};

export type WorkerMessage =
  | { type: "ready"; ok: true; snapshot: Snapshot; local: LocalSoldierSnapshot }
  | { type: "ready"; ok: false; reason: string }
  | ({ type: "result" } & SimResult)
  | { type: "error"; message: string };
