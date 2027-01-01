// The messages between a solo battle's page and the worker that runs its
// simulation (?simworker). The page draws a copy of the battle fed from the
// worker's snapshots, the way a co-op page draws the server's
// (src/coop/client.ts applyCoopSnapshot).
import type { PlayerPick } from "../class-mastery";
import type { Command } from "../command";
import type { CoopMapId, CoopMode, Snapshot } from "../coop/protocol";
import type { LocalSoldierSnapshot, SoldierSnapshot } from "../coop/soldier-snapshot";
import type { FieldSurvey, PatchJob } from "../field-survey";
import type { Loadout } from "../loadouts";
import type { Flare } from "../flares";
import type { StepTicks } from "../engine/tick";
import type { MissionResume } from "../missions/types";
import type { BotSettings, Event, Team } from "../sim-types";
import type { PackedSoldiers } from "./packed-soldiers";

/** The Game constructor's arguments a solo page uses, as plain data. */
export type SimBattle = {
  map: CoopMapId;
  mode: CoopMode;
  /** On trial: a job at every flag (src/flag-jobs.ts). */
  allJobs?: boolean;
  bots: boolean;
  durationTicks: number;
  seed: number;
  botSettings?: Partial<BotSettings>;
  teamSize: number;
  humanPlayerIds: readonly number[];
  humanTeam: Team;
  greenSide?: Team;
  noBotGasTicks?: number;
  ambientArtillery?: boolean;
  tanks: boolean;
  rain: boolean;
  zeroHour: boolean;
  scenes?: boolean;
  lulls?: boolean;
  /** On trial: brick walls break in ways made ahead (src/wall-presets.ts). */
  presetWalls?: boolean;
  standTo: number;
  /** How long the battle plays out once it is decided (src/battle-close.ts). */
  closingTicks?: number;
  missionFrom?: MissionResume;
  wounds?: boolean;
  loadout: Loadout;
  masteries: PlayerPick[];
  /** ?tank=1: the player begins in command of their side's tank. */
  tank: boolean;
  /** Milliseconds of navigation rebuild each batch of ticks may spend. */
  navigationMs: number;
  /** How far each input steps the battle (src/engine/tick.ts): half a tick runs it at 60 Hz. */
  stepTicks: StepTicks;
};

/**
 * One step's input. bot: an autoplaying soldier, whose bot decides in the
 * worker (where the battle is) and keeps the page's view and redeploy.
 * walks: the player's own command, with the walking filled in there (src/auto-walk.ts).
 * screen: the tick the page was drawing when it was given.
 */
export type SimInput = { command: Command; bot?: boolean; walks?: boolean; screen?: number };

export type PageMessage =
  /** The battlefield a start will name: laid out, with its routes, while the page is still building it. */
  | { type: "prepare"; map: CoopMapId; mode: CoopMode; allJobs?: boolean }
  /** No battle: only what its ground is made from, for the website's workers (src/site/draw-ahead.ts). */
  | { type: "survey"; map: CoopMapId; mode: CoopMode }
  | { type: "start"; battle: SimBattle }
  | { type: "step"; inputs: SimInput[] }
  | { type: "loadout"; kit: Loadout; masteries: PlayerPick[] }
  | { type: "shortenStandTo"; ticks: number }
  | { type: "skipScene" }
  | { type: "skipClose" }
  | { type: "flare"; flare: Omit<Flare, "id"> };

/**
 * What a half tick moved, for the page to lay over the whole tick before it:
 * the soldiers it touched, and where everyone stands. Bots move on whole ticks
 * only, so between two of them each goes on by half his last tick's step.
 */
export type SimHalfTick = Pick<Snapshot, "tick" | "projectiles" | "grenades"> & {
  soldiers: SoldierSnapshot[];
  /** x, y, z and yaw of every soldier, in id order. */
  poses: Float64Array;
};

/** A batch of steps: each step's events, then the state after the last. */
export type SimResult = {
  events: Event[][];
  /** The battle's tick after the batch. */
  tick: number;
  /** The state after the batch's last whole tick, if it had one. */
  snapshot?: Snapshot;
  /** The half tick after that, when the batch ended on one. */
  half?: SimHalfTick;
  local: LocalSoldierSnapshot;
  /** The newest destruction revision, after the last step. */
  world: number;
  /** Milliseconds the worker spent stepping the batch. */
  ms: number;
};

/** The batch as it travels: of its soldiers, only what is new since the last one. */
export type PackedResult = Omit<SimResult, "snapshot"> & { snapshot?: Omit<Snapshot, "players"> & { players: PackedSoldiers } };

export type WorkerMessage =
  /** The start reached the worker's code, which now builds the battle: slow, but alive. */
  | { type: "building" }
  | { type: "surveyed"; field: FieldSurvey; patches: PatchJob[] }
  | { type: "ready"; ok: true; snapshot: Snapshot; local: LocalSoldierSnapshot }
  | { type: "ready"; ok: false; reason: string }
  | ({ type: "result" } & PackedResult)
  | { type: "error"; message: string };
