// Co-op missions: short scripted jobs for one to four players, laid over a
// battlefield that is already in the game (?mode=mission). A mission is a
// plan (data, on the map as MapDefinition.mission), a state that goes to every
// player's screen (Game.mission) and a script (src/missions/scripts.ts).
import type { V3 } from "../engine/vec";
import type { Sky } from "../flight/clouds";
import type { MapDefinition } from "../map";
import type { Command } from "../command";
import type { AeroplaneKind } from "../flight/model";
import type { Game } from "../simulation";
import type { Soldier, Team } from "../sim-types";

export type MissionId = "airship" | "lights-out" | "eye-in-the-sky" | "dawn-patrol" | "charge";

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
  /** Men of the players' side the script brings on beside them. */
  friends?: number;
  /** What the opening flight names on its way, where the jobs open only later. */
  stops?: { x: number; y: number; z: number; label: string; note: string }[];
  /** Enemy soldiers it can have on the field at once. */
  crew: number;
  /** How much of the usual wounds the players take here, where it is not all of them. */
  hurt?: number;
  /** Everyone carries wire cutters, whatever his kit. */
  cutters?: true;
  /** A raid by night: club in hand, rifle on the back, and so many empty tins to throw (src/missions/raider.ts). */
  raid?: { tins: number };
  /** Where each seat starts. */
  start: Post[];
  /** The longest it can run, in seconds. */
  seconds: number;
  /** One of the players rides over it at the gun of a two-seater (src/missions/eye/plane.ts). */
  gunship?: true;
  /** The battlefield's own linen can be burnt off it (src/render/airship-burning.ts). */
  burns?: true;
  /** Seconds its last scene plays after a win, where it is not the usual few. */
  curtain?: number;
}

/** An aeroplane at tick `at`, with how far it goes and turns in a tick, so a screen can draw it between them. */
export interface Plane extends V3 {
  id: number;
  /** One the players fly, the enemy, one that will not fly again, or the rest of the players' squadron. */
  side: "ours" | "theirs" | "wreck" | "friends";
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
  /** The one of the squadron an enemy is after, where it is not the players, and since when he has been on his tail. */
  prey?: number;
  onTail?: number;
}
/** A kite balloon on its cable. */
export interface Balloon extends V3 {
  id: number;
  hp: number;
  /** The tick she caught fire. */
  burnt?: number;
}
/** What the Dawn Patrol (src/missions/dawn-patrol.ts) keeps of one crew and the machine they fly. */
export interface FlightCrew {
  /** Their machine, by its number in the squadron (Plane.id). */
  id: number;
  /** The soldiers in the two seats. */
  pilot: number;
  gunner: number;
  hp: number;
  speed: number;
  throttle: number;
  ground: boolean;
  /** Rounds for the pilot's gun, and bombs in the racks. */
  rounds: number;
  bombs: number;
  firedAt: number;
  bombAt: number;
  /** The petrol tank is holed; and how far the gunner has got with plugging it. */
  leak?: number;
  mending: number;
  /** Where the pilot is asking her to go. */
  aim: { yaw: number; pitch: number };
  /** While they keep their place in the squadron: how far aside and above it the pilot has gone. */
  drift: { side: number; up: number };
  /** The enemy the gunner has pointed out to the pilot. */
  mark?: { id: number; at: number };
  /** The engine is on fire: what is left to put out (nothing while he climbs back in), how far the gunner has climbed out to it, 0 to 1 each, and the tick he last had a hand to it. */
  fire?: { left: number; out: number; beats?: number };
  /** Afterwards it runs badly, from this tick, and then not at all. */
  engine?: "failing" | "dead";
  fireOut?: number;
  /** The tick she came to the grass of home, and whether she is down safely and stopped. */
  landed?: number;
  safe?: true;
  /** Who has asked to change seats, and when. */
  swap?: { by: number; at: number };
  /** The tick she was shot down or broken, and whether she has met the ground since. */
  lostAt?: number;
  wreck?: true;
  /** No machine left for them: they watch the other crew, and are back at this tick or when the next job begins. */
  out?: number;
  /** How long she has held one course, for the guns on the ground, 0 to 1, and when they fire next. */
  steady: number;
  archieAt: number;
  /** What the scripted pilot is in the middle of. */
  auto: { away?: number; run?: true; gliding?: true };
}
/** What the Dawn Patrol keeps of the flight: its crews and what they fly at. */
export interface AirState {
  /** One crew, or two when more than two play. */
  crews: FlightCrew[];
  /** Machines left for whoever loses one. */
  spares: number;
  /** The squadron still keeps together, and the players keep their places in it. */
  rails: boolean;
  balloons: Balloon[];
  /** The train, its gun wagon first and its engine last: what each has left, 0 a wreck and -1 away into the tunnel. */
  train: number[];
  /** How far along the railway each is (src/flight/land.ts railAt), and how fast it goes, metres a second. */
  line: { at: number[]; speed: number[] };
  /** What they are sent to after the balloons: the train, or an airfield. */
  raid: "train" | "field";
  /** The scouts on that airfield (src/missions/dawn/airfield.ts): what each has left, 0 burned and -1 off the ground; and their petrol. */
  parked: number[];
  petrol: number;
  /** What is left of the winch at each place a balloon can stand, by its id. */
  winches: number[];
  /** The weather of this flight (src/flight/clouds.ts), and who leads the enemy (src/missions/dawn/ace.ts). */
  sky: Sky;
  ace: "triplane" | "black" | "brother";
  /** Machine guns on the ground, by src/flight/land.ts airGuns. */
  guns: number[];
  /** Bombs on their way down. */
  falling: (V3 & { id: number; vx: number; vy: number; vz: number })[];
}
/** What Eye in the Sky (src/missions/eye/plane.ts) keeps of the two-seater and its gunner. */
export interface EyeState {
  /** The middle of her round, and until when it stays where the gunner sent it; without that it follows the men on foot. */
  at: { x: number; z: number };
  until?: number;
  /** On her way in, going round, along the gunner's line low down, up out of the ground fire, or driven off alight; and since when. */
  way: "in" | "round" | "pass" | "high" | "away" | "past";
  since: number;
  /** How far along her way in she is. */
  leg?: number;
  line?: { x: number; z: number; yaw: number };
  /** The highest thing on her way. */
  floor?: number;
  /** Enemies the gunner has shown to the men on foot, and until when; and how many in all. */
  seen: [id: number, until: number][];
  marked: number;
  /** The gunner's keys that are down, and when he may ask for something again. */
  held: number;
  orderAt: number;
  /** How often she has been driven off, and what is left of the fire, 1 to 0. */
  lost: number;
  fire: number;
}
/** What Eye in the Sky (src/missions/eye/plane.ts) keeps of the two-seater and its gunner. */
export interface EyeState {
  /** The middle of her round, and until when it stays where the gunner sent it; without that it follows the men on foot. */
  at: { x: number; z: number };
  until?: number;
  /** On her way in, going round, along the gunner's line low down, up out of the ground fire, or driven off alight; and since when. */
  way: "in" | "round" | "pass" | "high" | "away" | "past";
  since: number;
  /** How far along her way in she is. */
  leg?: number;
  line?: { x: number; z: number; yaw: number };
  /** The highest thing on her way. */
  floor?: number;
  /** Enemies the gunner has shown to the men on foot, and until when; and how many in all. */
  seen: [id: number, until: number][];
  marked: number;
  /** The gunner's keys that are down, and when he may ask for something again. */
  held: number;
  orderAt: number;
  /** How often she has been driven off, and what is left of the fire, 1 to 0. */
  lost: number;
  fire: number;
}
/** A horse nobody is on: waiting for his rider, coming up to one, or running off. */
export interface LooseHorse extends V3 {
  id: number;
  yaw: number;
  speed: number;
  run: number;
  coat: number;
  hp: number;
  /** The soldier he has come for. */
  mate?: number;
}
/** What the cavalry charge (src/missions/charge.ts) keeps of its riders. */
export interface RidersState {
  /** The tick of the whistle; none before it. */
  from?: number;
  seed: number;
  /** Started again from beyond the ride: how many seconds of it were gone. */
  early?: number;
  /** For each rider of the lines, the tick he fell; less than 0, the tick he jumped down to fight; 0 while he rides. */
  fell: number[];
  /** The players' horses that were shot, where they went down. */
  shot: (V3 & { at: number; yaw: number; coat: number; speed: number; rider: number })[];
  loose: LooseHorse[];
  /** Wells blown up, and those made safe, by their place in the setting. */
  blown: number[];
  safe: number[];
  /** Men sabred or ridden down, riders who reached the first trench, and the longest jump, metres. */
  cut: number;
  over: number;
  leap: number;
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
  /** The word on its mark while it runs by itself (`until`), where that is not to guard it. */
  wait?: string;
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
  /** It can't wait for the one that is guarded: its mark shows beside that one's. */
  urgent?: true;
  /** Not a job: where to go, and nothing to hold. */
  place?: true;
  /** A job nobody has to do: its mark shows from this near. */
  near?: number;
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
  /** Ticks it took, once it is over, with every go since the first (`before`). */
  took?: number;
  /** The last big step they reached (MissionScript.steps), and when: a squad that fails after it starts again from there. */
  step?: string;
  stepAt?: number;
  /** Started from a step: the ticks spent and the goes made before this one. */
  before?: { spent: number; goes: number };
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
  /** Sentries who half believe they have seen something, and how sure they are, 0 to 1; 2 for one on his way to wake the rest (src/missions/watch.ts). */
  wary?: [id: number, doubt: number][];
  /** Men asleep in their bunks, and men who carry a lantern. */
  asleep?: number[];
  lanterns?: number[];
  /** The man of the players' side who fills in for a player who isn't there. */
  partner?: number;
  /** The same in the seats of the players' aeroplanes, where there can be two of them (src/missions/dawn/seats.ts). */
  crewmen?: number[];
  /** How often this squad has been at it before, so jobs change hands. */
  attempt?: number;
  /** Aeroplanes the mission flies, and one that will not fly again. */
  planes?: Plane[];
  /** The machines the players fly themselves, and what they fly at. */
  air?: AirState;
  /** Morning fog that waits for the mission before it lifts (src/morning-fog.ts). */
  fog?: { since?: number; over: number };
  /** The two-seater overhead, and what its gunner sees. */
  eye?: EyeState;
  /** The lines of horse, and the players' own. */
  ride?: RidersState;
  /** What this go at it draws its differences from (src/missions/variety.ts). */
  seed: number;
  /** How hard it has been for them, and what comes next (src/missions/pacing.ts); stays with the simulation. */
  pace: Pace;
  /** What the enemy's men are doing; stays with the simulation. */
  roles: Record<number, CrewRole>;
}
export interface Pace {
  /** The pressure builds, is at its height, or eases off; or all goes quiet before a beat. */
  mood: "build" | "peak" | "rest" | "hush";
  since: number;
  /** How hard they have been pressed lately, 0 to 1. */
  heat: number;
  /** When the next beat may come; those that have come; and the one under way. */
  next: number;
  told: string[];
  beat?: { id: string; at: number };
  /** What each player had left at the last tick. */
  hp: Record<number, number>;
}
/** Something that may happen in a run, at a time the director picks. */
export interface MissionBeat {
  id: string;
  /** The stages it may come in; any, where unset. It ends with them. */
  during?: string[];
  /** The share of runs that have it at all; every one, where unset. */
  chance?: number;
  seconds: number;
  /** The line across the screen as it begins, and whether it is good news. */
  says?: { text: string; good: boolean };
  /** Whether it could happen now. */
  can?(g: Game, m: MissionState): boolean;
  begin(g: Game, m: MissionState): void;
  /** Once a tick while it lasts, and how many seconds it has. */
  tick?(g: Game, m: MissionState, seconds: number): void;
}
export interface MissionBeats {
  list: MissionBeat[];
  /** Seconds before the first may come, from the mission's beginning; between one and the next; and the most in one run. */
  first?: number;
  apart?: [least: number, most: number];
  most?: number;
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
  /** Asleep: he sees nothing, and a noise close by wakes him. */
  asleep?: true;
  /** He carries a lantern, and sees by it. */
  lantern?: true;
  /** On patrol: behind this man, so many places back. A patrol stands still while a flare burns. */
  file?: { leader: number; place: number };
  /** Called away until this tick, at a run or not: the legs of his way still to come, and the beat he goes back to (src/missions/raid-errands.ts). */
  errand?: { until: number; runs: boolean; back: Post[]; next: Post[] };
}
export type CrewRole =
  | { kind: "post"; at: Post; gun?: number; low?: number; runs?: true }
  | { kind: "storm"; goal: V3 }
  | { kind: "run"; goal: V3; since?: number }
  | { kind: "hunt" }
  // Making for the way off her, with no fight left in him.
  | { kind: "flee" }
  | { kind: "flak" }
  // Beside a prisoner, in this place of his escort (src/missions/eye/captive.ts).
  | { kind: "guard"; place: number }
  // One of the big attack, in this place of a squad on this lane (src/missions/eye/host.ts).
  | { kind: "host"; lane: number; place: number }
  // To the gong, to wake everyone; and the tick he began to beat it.
  | { kind: "gong"; goal: V3; rings?: number; since: number }
  | { kind: "pull"; goal: V3 }
  | Sentry;

export type MissionEvent =
  | { type: "mission"; phase: "goal"; goal: string; label: string; actor: number }
  | { type: "mission"; phase: "caught" | "lost"; goal: string; label: string }
  | { type: "mission"; phase: "stage"; stage: string }
  | { type: "mission"; phase: "beat"; beat: string }
  | { type: "mission"; phase: "downedScout" }
  // The gunner overhead has shown the others an enemy; and what his aeroplane is doing now.
  | { type: "mission"; phase: "marked"; actor: number }
  | {
      type: "mission";
      phase: "eye";
      news: "circle" | "pass" | "high" | "fire" | "back" | "whistle" | "patrol" | "tank" | "tankDown" | "loaded";
    }
  | {
      type: "mission";
      phase: "burst";
      kind:
        | "archie"
        | "hit"
        | "bomb"
        | "petrol"
        | "wagon"
        | "crash"
        | "balloon"
        | "plane"
        | "shell"
        | "shrapnel"
        | "well"
        | "green"
        | "red";
      at: V3;
    }
  | {
      type: "mission";
      phase: "air";
      news:
        | "scouts"
        | "ace"
        | "aceDown"
        | "leak"
        | "plugged"
        | "lost"
        | "seats"
        | "back"
        | "free"
        | "hunted"
        | "saved"
        | "mateDown"
        | "winch"
        | "fire"
        | "fireOut"
        | "engineStops"
        | "gunWagon"
        | "trainAway"
        | "scramble"
        | "petrol"
        | "melee"
        | "fled"
        | "aceHurt"
        | "joined"
        | "sitOut"
        | "down";
      count?: number;
      /** The players' machine it is about, where it is not about them all. */
      crew?: number;
    }
  | { type: "mission"; phase: "ride"; news: "whistle" | "trot" | "canter" | "gallop" | "guns" | "lift" | "over"; at?: V3 }
  | { type: "mission"; phase: "horse"; news: "up"; actor: number; mate: number; at: V3 }
  | { type: "mission"; phase: "horse"; news: "thrown" | "mount" | "cut" | "trod" | "leap"; actor: number; at: V3 }
  // The last stand at the wells: it begins, a wave comes, a fuse burns again, and they run.
  | { type: "mission"; phase: "stand"; news: "hold" | "wave" | "lit" | "broke"; label?: string }
  // An empty tin has come down.
  | { type: "mission"; phase: "tin"; actor: number; at: V3 }
  | { type: "mission"; phase: "won" | "failed"; reason: string }
  | { type: "mission"; phase: "away" | "up" | "back" | "spotted" | "stir" | "heard" | "calm" | "dark" | "fuse" | "alarm"; actor: number };

/** The mission's own lines on the page (src/app/mission-view.ts), fetched with its script. */
export interface MissionView {
  /** A chip in the strip, and whether it is urgent. */
  chip?(g: Game, p: Soldier): { text: string; urgent: boolean } | undefined;
  /** What a key would do for him now, already marked up; nothing where the usual prompts apply. */
  prompt?(g: Game, p: Soldier, key: { interact: string; jump: string }): string | undefined;
  /** Numbers for the page at the end. */
  numbers?(g: Game, name: (p: Soldier) => string): [string, string][];
  /** Which way his eye is turned unless he looks elsewhere himself. */
  look?(g: Game, p: Soldier): { yaw: number; pitch: number } | undefined;
  /** At a gun in the air: how fast it comes round by itself for where he looks, in radians a second. */
  gun?(g: Game, p: Soldier, look: { yaw: number; pitch: number }): { yaw: number; pitch: number } | undefined;
}
/** A place a failed squad may start again from. */
export interface MissionStep {
  id: string;
  /** How the page names it, after "from": "the wells". */
  label: string;
  /** Lays the field out as it stands when a squad gets here, after `begin` has set the whole mission. */
  set(g: Game, m: MissionState): void;
}
/** What a failed go leaves for the next (resumeOf, src/missions/flow.ts). */
export interface MissionResume {
  step: string;
  seed: number;
  spent: number;
  goes: number;
}
export interface MissionScript {
  plan: MissionPlan;
  /** Its big steps, first to last; the script calls `reached` (src/missions/flow.ts) at each. */
  steps?: MissionStep[];
  /** The battlefield changed for it, where the mission needs something there that a battle doesn't have. */
  field?(map: MapDefinition): MapDefinition;
  /** Where a goal's mark stands for this man, where that is not at the goal: the next step of his way there. */
  mark?(m: MissionState, goal: MissionGoal, p: Soldier): V3 | undefined;
  /** What may happen in a run beside the jobs (src/missions/pacing.ts). */
  beats?: MissionBeats;
  begin(g: Game, m: MissionState): void;
  /** Once a tick, after everyone has moved. */
  tick(g: Game, m: MissionState): void;
  /** A goal has just been finished by this man. */
  done(g: Game, m: MissionState, goal: MissionGoal, by: Soldier): void;
  /** The whole of a player's tick when he is no longer on his feet in the ordinary way; true when it was. */
  carry?(g: Game, m: MissionState, p: Soldier, c: Command): boolean;
  /** An enemy's whole command, where the script plays him itself. */
  play?(g: Game, m: MissionState, p: Soldier): Command | undefined;
  /** What he would do as a player with nobody at the keys: for tests, and for a page that plays itself. */
  bySelf?(g: Game, m: MissionState, p: Soldier): Command | undefined;
  /** What only this mission has to say on the screen. */
  view?: MissionView;
  /** The step between two whole ticks for a player the script carries; true when it took it. */
  halfway?(g: Game, m: MissionState, p: Soldier, c: Command): boolean;
}
