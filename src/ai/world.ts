// What the bot AI needs from a game, and nothing more.
//
// Everything under src/ai is the team AI: the shared picture of where the
// enemy is believed to be (picture.ts), the commander that deals squads to
// objectives (commander.ts), section drills (section.ts), storming a held
// objective (storm.ts), morale (morale.ts), target choice (targets.ts) and the
// per-tick work budget (scheduler.ts). None of it imports game code: it reads
// the world through the interfaces below, so another game with two sides,
// soldiers, objectives and walkable ground can drive the same AI by giving its
// own game object this shape. This game's Game satisfies AiWorld as it stands;
// the few rules the AI asks the game to judge (routes, cover, fire support,
// smoke) are AiHooks, built in src/ai-hooks.ts.
//
// The import rule (.dependency-cruiser.cjs "ai-stands-alone") keeps src/ai
// from reaching anything outside src/ai and src/engine.
import type { Vec } from "../engine/vec";
import type { MoraleState } from "./morale";
import type { Picture } from "./picture";
import type { BotWorkKind } from "./scheduler";

export type Side = "blue" | "red";

// The soldier as the AI sees him. The AI writes mode (a label for debug
// views), target and the fields of the command it returns.
export interface AiSoldier extends Vec {
  readonly id: number;
  readonly team: Side;
  y: number;
  yaw: number;
  hp: number;
  downed?: unknown;
  // How hard he is under fire, 0 to 1.
  suppression: number;
  // The objective (index into AiWorld.sectors) his squad is bound for.
  objective: number;
  // The soldier he is fighting, -1 for none, and since when he has seen him.
  target: number;
  spottedAt: number;
  // A short label of what he is doing, for debug views.
  mode: string;
  // Busy with his body: mid-vault, mid-hop, falling or reloading.
  mantle?: unknown;
  hop?: unknown;
  fall?: unknown;
  reloadAt: number;
  nextGrenade: number;
  command: { aim: boolean };
}

// The orders a soldier's command carries that the AI writes itself. A game's
// command type has these fields and may add its own.
export interface AiCommand {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  sprint: boolean;
  aim: boolean;
  fire: boolean;
  reload: boolean;
  mantle: boolean;
  grenade: boolean;
  crouch?: boolean;
  smoke?: boolean;
}
export const idleCommand = (): AiCommand => ({
  x: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  sprint: false,
  aim: false,
  fire: false,
  reload: false,
  mantle: false,
  grenade: false,
});

// A squad: the unit the commander deals out.
export interface AiSquad {
  readonly id: number;
  readonly team: Side;
  members: number[];
  objective: number;
  // Held back by the commander, and the tick a massed assault began (null for
  // none).
  reserve: boolean;
  assault: number | null;
}

// A point the sides fight over.
export interface AiObjective extends Vec {
  owner: Side | null;
  // Both sides on it; and how far it has swung, -1 (red) to 1 (blue).
  contested: boolean;
  control: number;
  // Set where a side must see for itself: whether it is time to go and look again.
  seenAt?: number;
}

// A building, for where a defence stands; kit marks one worth holding.
export interface AiBuilding {
  x: number;
  z: number;
  w: number;
  d: number;
  kit?: unknown;
}

// The difficulty dials the AI reads.
export interface AiSettings {
  // Scales every morale drain: 1 normal, below 1 steadier.
  nerve: number;
  // Ticks a side remembers a reported enemy, and the ticks a report takes to
  // reach it.
  pictureMemoryTicks: number;
  linkDelayTicks: number;
}

// What the AI hears happened last tick.
export interface AiEvent {
  type: string;
  actor?: number;
  source?: number;
  killer?: number;
  amount?: number;
  from?: Vec;
  // A whistle: whose, and where it was blown.
  team?: Side;
  at?: Vec | readonly Vec[];
}

// The rules the AI asks the game to judge.
export interface AiHooks {
  // Ground: whether a body of this radius fits here, a straight walk is clear,
  // the walking route between two points (empty for none), and whether any
  // route joins a point to one of the goals (undefined when not yet known).
  blocked(x: number, z: number, radius: number): boolean;
  walkable(from: Vec, to: Vec): boolean;
  route(from: Vec, to: Vec): Vec[];
  reaches(from: Vec, goals: readonly Vec[]): boolean | undefined;
  // Objectives: whether one can be taken now (an offensive opens them in
  // phases), how a side believes they stand, and whether a soldier stands on it.
  objectiveOpen(index: number): boolean;
  objectives(team: Side): readonly AiObjective[];
  onObjective(p: AiSoldier, objective: AiObjective): boolean;
  // Soldiers: whether he carries a weapon worth killing first, whether a
  // morale break can touch him (a person playing never), whether he has smoke
  // to throw now, and drop whatever plan he is on so he decides afresh within
  // a few ticks (spread, so a whole squad's route searches do not land on one
  // tick).
  heavyWeapon(p: AiSoldier): boolean;
  hasNerves(p: AiSoldier): boolean;
  // Busy with an order that is not his squad's: in a player's section, crewing
  // or riding something, being carried.
  spokenFor(p: AiSoldier): boolean;
  smokeReady(p: AiSoldier): boolean;
  rethinkSoon(p: AiSoldier): void;
  // Fire support: why a mission on this point cannot be called (null when it
  // can) and how near it own men must not stand.
  // Whether a side's bots may call at all: beside a player the strike is his first.
  mayCallGuns(team: Side): boolean;
  fireMissionRefused(p: AiSoldier, at: Vec & { area?: boolean }): string | null;
  readonly fireMissionDanger: number;
  // Whether a man standing at `at` is in plain sight from a point, and whether
  // a strongpoint (a pillbox) stands within `radius` of it.
  inSight(from: Vec, at: Vec): boolean;
  strongpoint(at: Vec, radius: number): boolean;
  // How well a man standing at `at` is covered from a point: 1 behind cover he
  // can fire over, less behind cover he can't, 0 in the open.
  cover(at: Vec, from: Vec): number;
}

// The world the AI plays in.
export interface AiWorld {
  readonly tick: number;
  // Whether this match has AI soldiers at all.
  readonly bots: boolean;
  readonly players: readonly AiSoldier[];
  readonly sectors: readonly AiObjective[];
  readonly map: {
    readonly spawn: Readonly<Record<Side, Vec>>;
    readonly width: number;
    readonly depth: number;
    readonly playArea?: { width: number; depth: number };
    readonly buildings?: readonly AiBuilding[];
    // Hidden ways across the map.
    readonly coveredWays?: readonly (readonly Vec[])[];
    // Whether the attack of an offensive goes in waves (src/ai/wave.ts).
    readonly offensive?: {
      readonly waves?: boolean;
      // and whether its defenders take a line at each flag (src/ai/stand.ts).
      // A number is the most men in a line.
      readonly stand?: true | number;
      // One attacking squad in this many goes round by a covered way.
      readonly goRound?: number;
      // and, in a phase with this, not until it has stood so many seconds.
      readonly phases?: readonly { readonly roundAfter?: number }[];
    };
  };
  // An offensive: one side attacks, the other defends. With lanes, each flag
  // that falls opens the one behind it, apart from the rest.
  readonly offensive?: {
    readonly attacker: Side;
    // The open phase, and when it opened.
    readonly phase: number;
    readonly since: number;
    readonly lanes?: readonly unknown[];
    readonly lull?: { readonly at: number; readonly until: number };
  };
  // One objective after another for the whole side (Changing Orders): who
  // attacks the one that stands now, in waves; null when both are after it.
  readonly orders?: { readonly attacker: Side | null };
  // The game's squads, by soldier id.
  readonly tactics?: { readonly squadOf: Record<number, number> };
  readonly artillery: {
    readonly readyAt: Readonly<Record<Side, number>>;
    readonly missions: readonly { readonly team: Side; readonly target: Vec; readonly endsAt: number }[];
  };
  // The AI's own state for this match.
  picture?: Picture;
  readonly scheduler: { charge(tick: number, kind: BotWorkKind, units: number): void };
  settingsOf(team: Side): AiSettings;
  emit(
    e:
      | { type: "morale"; actor: number; state: MoraleState; nerve: number }
      // A wave goes over: its men, and where the whistles blow along the line.
      | { type: "wave"; team: Side; flag: number; men: number[]; big?: true; at: (Vec & { y: number })[] },
  ): void;
  readonly ai: AiHooks;
}
