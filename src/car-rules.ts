import { carGunReloadTicks } from "./lmg-rules";
import type { V3, Vec } from "./engine/vec";
import type { Team } from "./sim-types";

// What a patrol car and a motorcycle are: their numbers, their seats and the
// state a match keeps of each. src/sidecar.ts drives them.

export const sidecarRules = {
  // Top speeds, m/s: on a road, across country, in water, in reverse.
  road: 20,
  field: 15,
  water: 3,
  reverse: 6,
  accel: 7,
  brake: 10,
  coast: 1.8,
  // Sideways grip, m/s² the tyres can pull the car round with (on a road,
  // across country, in water), and how much harder they bite as it slides
  // (per m/s of slide). A fast turn asks for more: the tail steps out and the
  // car drifts, scrubbing off speed, like an arena buggy (Cody: "more
  // slippery", "like Halo trial"). Slow turns stay planted.
  grip: { road: 10, field: 8, water: 3 },
  slideBite: 4,
  slideScrub: 0.35,
  // Across a hillside: gravity pulls the car down the slope sideways; the
  // tyres hold it to `holdRoll` (radians of lean) and lose their grip by
  // `slipRoll`, so it slides off a slope too steep to cross instead of
  // driving along it on its side.
  holdRoll: 0.42,
  slipRoll: 0.62,
  // Wheelbase and the steering lock, radians.
  wheelbase: 2.5,
  steer: 0.6,
  steerRate: 3,
  maxYawRate: 1.9,
  // Driving toward the camera: wheel lock per radian off the wanted heading.
  aimSteer: 2.2,
  // Off the ground: gravity, m/s², and a landing harder than this, m/s, shakes the riders.
  gravity: 13,
  hardLanding: 8,
  // Gravity's pull along a slope, and the steepest grade it climbs at all.
  slopePull: 8,
  maxGrade: 0.55,
  // The outline, from the chassis's middle.
  front: 1.8,
  back: 1.8,
  left: 0.8,
  right: 0.8,
  // Half the track, the wheels' distance from the middle line.
  track: 0.7,
  // Low walls and logs it rolls over, metres.
  clearance: 0.3,
  // Caught on something with the throttle held this long, s, it eases out
  // at this speed, m/s, to the nearest clear spot within this reach, m.
  freeAfter: 1.2,
  freeSpeed: 2.5,
  freeReach: 6,
  hp: 240,
  // Share of a round's damage the machine takes.
  bulletShare: 0.4,
  blastWeight: 1.6,
  // A crash harder than this, m/s, damages the machine; harder still, its riders.
  crashSpeed: 6,
  hurtRidersAbove: 8,
  // Running down an enemy: from this speed, damage per m/s.
  runDownSpeed: 5,
  runDownDamage: 10,
  // Jumping off faster than this hurts.
  bailSpeed: 4,
  // A wreck is replaced at the shed after this long; a machine nobody rides
  // this far from its shed is fetched back after the idle time.
  respawnSeconds: 30,
  strandedSeconds: 45,
  strandedMetres: 20,
  boardRange: 2.2,
  // A flag carrier walking this close to a free passenger seat climbs on.
  carrierBoard: 1.3,
  /** A carrier this close to its own drop walks the rest; no climbing back on. */
  carrierHomeClear: 20,
  // The pedestal gun turns all the way round; it lays from this far down to this far up.
  gunDepress: 0.45,
  gunElevate: 0.5,
  // The gunner stands this far behind the pedestal, away from the muzzle.
  gunnerReach: 0.55,
  gunBelt: 97,
  gunReserve: 388,
  gunShotTicks: 3,
  gunReloadTicks: carGunReloadTicks,
};

export type CarRules = typeof sidecarRules;
// The solo motorcycle: narrower, lighter and quicker than the car on the road
// and off it, turns shorter, carries two and no gun, and stands far less.
export const soloRules: CarRules = {
  ...sidecarRules,
  road: 24,
  field: 18,
  accel: 9,
  grip: { road: 11, field: 9, water: 3 },
  wheelbase: 1.4,
  maxYawRate: 2.4,
  front: 1.05,
  back: 1.05,
  left: 0.38,
  right: 0.38,
  track: 0.3,
  hp: 110,
  blastWeight: 2,
};
/** The machine's own numbers: the patrol car's, or the motorcycle's. */
export const rulesOf = (b: { solo?: boolean }) => (b.solo ? soloRules : sidecarRules);

export type SeatName = "driver" | "gunner" | "pillion";
export const seatNames: SeatName[] = ["driver", "gunner", "pillion"];
const soloSeats: SeatName[] = ["driver", "pillion"];
export const seatsOn = (b: { solo?: boolean }) => (b.solo ? soloSeats : seatNames);
// Where each rider sits (his feet, in the car's frame and above its ground
// point). The pillion is the front passenger; the gunner's place is the
// pedestal's foot, and he stands round it opposite the muzzle (seatAt).
export const seatPlaces: Record<SeatName, { f: number; s: number; y: number }> = {
  driver: { f: 0.05, s: -0.36, y: 0.5 },
  pillion: { f: 0.05, s: 0.36, y: 0.5 },
  gunner: { f: -1.15, s: 0, y: 0.72 },
};
// Astride the motorcycle: the driver over the tank, his passenger behind him.
export const soloPlaces: Record<SeatName, { f: number; s: number; y: number }> = {
  driver: { f: -0.12, s: 0, y: 0.36 },
  pillion: { f: -0.72, s: 0, y: 0.44 },
  gunner: { f: -0.72, s: 0, y: 0.44 },
};
// The gun's pivot atop the pedestal in the back, above the front riders' heads.
export const gunPivot = { f: -1.15, s: 0, y: 2.02 };

export interface MapMotorcycle extends Vec {
  team: Team;
  yaw: number;
  /** A motorcycle for two, not a patrol car. */
  solo?: boolean;
  /** On an attack: where it stands in each phase (src/gun-cars.ts), instead of here all along. */
  posts?: (Vec & { yaw: number })[];
}
export interface Sidecar extends V3 {
  /** A motorcycle for two, not a patrol car. */
  solo?: boolean;
  id: number;
  team: Team;
  name: string;
  // Its shed: an index into MapDefinition.motorcycles.
  shed: number;
  yaw: number;
  pitch: number;
  roll: number;
  previous: { x: number; y: number; z: number; yaw: number; pitch: number; roll: number };
  speed: number;
  steer: number;
  travel: number;
  hp: number;
  state: "ready" | "wreck";
  wreckedAt?: number;
  // Last tick anyone sat on it.
  riddenAt: number;
  seats: Partial<Record<SeatName, number>>;
  // The driver's throttle and steering, applied at the start of the next tick.
  input: { throttle: number; turn: number };
  // Sideways speed, m/s to the right, while it slides (undefined when planted).
  slip?: number;
  // Rising speed off the ground, m/s, while airborne (undefined on its wheels),
  // and the climb it was making along the ground the last tick.
  air?: number;
  climb?: number;
  // Ticks the driver has held the throttle without the car going anywhere,
  // and the clear spot it is easing to when it has come to rest caught on
  // something (sim only, not sent to co-op clients).
  stuck?: number;
  freeing?: { x: number; z: number; yaw: number };
  home: { x: number; z: number; yaw: number };
  aimYaw: number;
  aimPitch: number;
  gun: { ammo: number; reserve: number; nextShot: number; reloadAt: number; weaponId: string; firedAt: number };
  // How hard the engine works, 0 idle to 1 flat out: presentation only.
  effort: number;
  hitAt: number;
}
export type SidecarEvent = {
  type: "sidecar";
  sidecar: number;
  team: Team;
  phase: "spawn" | "board" | "exit" | "crash" | "wreck" | "runDown" | "hit" | "land";
  actor?: number;
  seat?: SeatName;
  at: V3;
  speed?: number;
};
