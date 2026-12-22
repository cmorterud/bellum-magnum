// Co-op missions: short scripted jobs for one to four players, laid over a
// battlefield that is already in the game (?mode=mission). A mission is a
// plan (data, on the map as MapDefinition.mission), a state that goes to every
// player's screen (Game.mission) and a script (src/missions/scripts.ts).
import type { V3 } from "../engine/vec";
import type { Command } from "../command";
import type { AeroplaneKind } from "../flight/model";
import type { Game } from "../simulation";
import type { Soldier, Team } from "../sim-types";

export type MissionId = "airship" | "lights-out" | "eye-in-the-sky" | "dawn-patrol";

/** A place to stand, and the way to look from it. */
export interface Post extends V3 {
  yaw?: number;
}
export interface MissionPlan {
  id: MissionId;
  /** The side the players fight for. */
  team: Team;
  /** The most players, one soldier each: a seat nobody has taken stays empty. */
  seats: number;
  /** Players it takes to begin; one when unset. */
  needs?: number;
  /** Enemy soldiers it can have on the field at once. */
  crew: number;
  /** Everyone carries wire cutters, whatever his kit. */
  cutters?: true;
  /** Where each seat starts. */
  start: Post[];
  /** The longest it can run, in seconds. */
  seconds: number;
}

/** An aeroplane at tick `at`, with how far it goes and turns in a tick, so a screen can draw it between them. */
export interface Plane extends V3 {
  id: number;
  side: "ours" | "theirs" | "wreck";
  yaw: number;
  pitch: number;
  roll: number;
  vx: number;
  vy: number;
  vz: number;
  turn: number;
  at: number;
  /** How fast the nose comes up and she rolls, in a tick, for one that is really flown (src/flight/model.ts). */
  nod?: number;
  lean?: number;
  kind?: AeroplaneKind;
  /** What is left of her out of 100, and the tick she was shot down. */
  hp?: number;
  down?: number;
}
/** A kite balloon on its cable. */
export interface Balloon extends V3 {
  id: number;
  hp: number;
  /** The tick she caught fire. */
  burnt?: number;
}
/** What the Dawn Patrol (src/missions/dawn-patrol.ts) keeps of the machine the players fly. */
export interface AirState {
  /** The soldiers in the two seats. */
  pilot: number;
  gunner: number;
  hp: number;
  speed: number;
  throttle: number;
  ground: boolean;
  /** Rounds for the pilot's gun, bombs in the racks, and machines left if this one is lost. */
  rounds: number;
  bombs: number;
  spares: number;
  firedAt: number;
  /** The petrol tank is holed; and how far the gunner has got with plugging it. */
  leak?: number;
  mending: number;
  /** Where the pilot is asking her to go. */
  aim: { yaw: number; pitch: number };
  balloons: Balloon[];
  /** Ammunition wagons and the engine: what each has left. */
  train: number[];
  /** Machine guns on the ground, by src/flight/land.ts airGuns. */
  guns: number[];
  /** Bombs on their way down. */
  falling: (V3 & { id: number; vx: number; vy: number; vz: number })[];
  /** Who has asked to change seats, and when. */
  swap?: { by: number; at: number };
}
/** Something to do somewhere: hold Interact there until it is done. */
export interface MissionGoal extends V3 {
  id: string;
  label: string;
  /** What holding Interact does, for the prompt. */
  verb: string;
  /** The word on its mark on the screen, and what is said when it is done. */
  mark?: string;
  said?: string;
  /** How near he must be, and how long he must hold. */
  reach: number;
  ticks: number;
  progress: number;
  /** Whether it can be worked on now; a closed goal waits its turn. */
  open: boolean;
  done: boolean;
  /** Done, but not safe until this tick; and how far the enemy has got at undoing it. */
  until?: number;
  pull?: number;
  /** Not a job: where to go, and nothing to hold. */
  place?: true;
}
export interface MissionState {
  id: MissionId;
  /** The script's own chapter. */
  stage: string;
  since: number;
  began: number;
  goals: MissionGoal[];
  /** One line of what to do now. */
  orders: string;
  /** A clock the players race, as the tick it runs out. */
  deadline?: number;
  clock?: string;
  result?: "won" | "failed";
  reason?: string;
  /** Ticks it took, once it is over. */
  took?: number;
  /** When the curtain falls after the result. */
  curtain?: number;
  /** How often a man on his own may still get himself back up. */
  winds: number;
  /** Ticks a downed man has worked at getting himself up, by soldier. */
  rising: Record<number, number>;
  /** Players who have got away, and when. */
  out: Record<number, number>;
  /** Numbers only this mission keeps. */
  tally: Record<string, number>;
  /** Sentries who half believe they have seen something, and how sure they are, 0 to 1 (src/missions/watch.ts). */
  wary?: [id: number, doubt: number][];
  /** The man of the players' side who fills in for a player who isn't there. */
  partner?: number;
  /** How often this squad has been at it before, so jobs change hands. */
  attempt?: number;
  /** Aeroplanes the mission flies, and one that will not fly again. */
  planes?: Plane[];
  /** The machine the players fly themselves, and what they fly at. */
  air?: AirState;
  /** What the enemy's men are doing; stays with the simulation. */
  roles: Record<number, CrewRole>;
}
/** A sentry who doesn't know anyone is there (src/missions/watch.ts). */
export interface Sentry {
  kind: "watch";
  /** His beat, where he is on it, and until when he stands there. */
  route: Post[];
  at: number;
  arrived?: number;
  wait: number;
  way?: V3;
  /** How sure he is that someone is there, what he last noticed and when, and when he became certain. */
  doubt: number;
  sign?: V3;
  signAt: number;
  sureAt?: number;
}
export type CrewRole = { kind: "post"; at: Post } | { kind: "hunt" } | { kind: "flak" } | { kind: "pull"; goal: V3 } | Sentry;

export type MissionEvent =
  | { type: "mission"; phase: "goal"; goal: string; label: string; actor: number }
  | { type: "mission"; phase: "caught" | "lost"; goal: string; label: string }
  | { type: "mission"; phase: "stage"; stage: string }
  | { type: "mission"; phase: "scout" | "downedScout" }
  | { type: "mission"; phase: "burst"; kind: "archie" | "hit" | "bomb" | "wagon" | "crash" | "balloon" | "plane"; at: V3 }
  | { type: "mission"; phase: "air"; news: "scouts" | "ace" | "aceDown" | "leak" | "plugged" | "lost" | "seats" | "back"; count?: number }
  | { type: "mission"; phase: "won" | "failed"; reason: string }
  | { type: "mission"; phase: "away" | "up" | "back" | "spotted" | "alarm"; actor: number };

export interface MissionScript {
  plan: MissionPlan;
  begin(g: Game, m: MissionState): void;
  /** Once a tick, after everyone has moved. */
  tick(g: Game, m: MissionState): void;
  /** A goal has just been finished by this man. */
  done(g: Game, m: MissionState, goal: MissionGoal, by: Soldier): void;
  /** The whole of a player's tick when he is no longer on his feet in the ordinary way; true when it was. */
  carry?(g: Game, m: MissionState, p: Soldier, c: Command): boolean;
  /** An enemy's whole command, where the script plays him itself. */
  play?(g: Game, m: MissionState, p: Soldier): Command | undefined;
}
