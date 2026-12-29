// The numbers of the Dawn Patrol (src/missions/dawn-patrol.ts), and what the game has to know of it beforehand.
import { aerodrome } from "../../flight/land";
import type { MissionPlan } from "../types";

export const patrolRules = {
  // The seats, from the middle of the machine: the pilot under the wing, the observer behind him with his back to him.
  pilot: { back: 0.55, up: -0.62 },
  gunner: { back: 1.55, up: -0.55 },
  muzzle: 420,
  reach: 520,
  // The pilot's Vickers, through the propeller.
  vickers: { every: 3, rounds: 600, damage: 7, spread: 0.004 },
  // The Lewis on its ring: every round where the sights are, but for the shake of the machine.
  lewis: { damage: 9, reserve: 1100, spread: 0.005 },
  // How fast the gun may come round by itself to stay on what the observer looks at (radians a second): all of that
  // for what is this near his sights (radians) and this near him (metres), less and less of it out to the second of
  // the two. So much of the drift that turning with her would give is left in, and the air sways the gun by so much
  // (radians), over so many seconds. The ground under his sights is looked for in steps of so many metres.
  holds: { most: 1.3, cone: [0.22, 0.5], reach: [420, 600], slips: 0.1, sway: 0.007, over: 5.3, step: 12 } as const,
  bombs: 10,
  bombEvery: 14,
  bombReach: 17,
  // More than one pass of the pilot's gun: both guns are wanted, or a second go.
  balloonHp: 190,
  // The lorry whose winch hauls a balloon down; with it smashed she stays up.
  winchHp: 60,
  // How near the middle of a balloon, or of a machine, a round has to pass.
  balloonSize: 6.2,
  planeSize: 2.7,
  // The balloon's height, and what its crew can haul her down to once they know she is wanted, and how fast.
  balloonUp: 250,
  balloonLow: 95,
  winch: { recruit: 0.8, regular: 1.6, veteran: 2.4 },
  spares: { recruit: 3, regular: 2, veteran: 1 },
  scoutHp: { recruit: 45, regular: 60, veteran: 75 },
  aceHp: { recruit: 120, regular: 160, veteran: 170 },
  // The best man they have beside the rest: his rounds, and how long he is away between his passes.
  // Each of those who may lead them, beside that and beside the other scouts: what he can take, what his rounds take,
  // how long he stays away between passes, how much faster he comes on, and how high above he waits.
  aces: {
    triplane: { hp: 1, round: 1, rest: 1, gain: 0, high: 60 },
    black: { hp: 0.85, round: 1.5, rest: 1.15, gain: 8, high: 170 },
    brother: { hp: 0.55, round: 0.7, rest: 1.25, gain: 0, high: 60 },
  },
  // The last of the brothers stays away less long.
  revenge: 0.55,
  // One who has lost them in a cloud looks for them so long before he comes on again.
  loses: 3 * 30,
  // Scouts that come after the first balloon, and how many are left to fight before the train.
  scouts: { recruit: 1, regular: 2, veteran: 3 },
  // The ammunition train: wagons, guns and engine in all, and in the one that follows if it gets away; metres
  // from one to the next; metres a second, and when shot at; how it gathers speed, rolls out and stops as a wreck.
  train: {
    cars: 8,
    second: 5,
    length: 12,
    speed: 14,
    hurried: { recruit: 16, regular: 18, veteran: 20 },
    gathers: 0.8,
    rollsOut: 1.6,
    wreckStops: 7,
    // A bomb on a wagon does for it; its shells going up do the rest to the next, all of it on Easy.
    wagonHp: { recruit: 60, regular: 90, veteran: 110 },
    chain: { recruit: 60, regular: 35, veteran: 25 },
    engineHp: { recruit: 120, regular: 160, veteran: 200 },
    gunHp: { recruit: 60, regular: 85, veteran: 100 },
    // What a round of the crew's guns does to any of it.
    round: 5,
    gunReach: 430,
    gunRound: { recruit: 0.9, regular: 1.5, veteran: 1.1 },
  },
  // Their airfield: how many scouts stand on it; what
  // each takes, and what a round does to it; the petrol, and how far its fire reaches; from how far off they hear
  // the players, ticks till the first of them rolls, and from one to the next.
  field: {
    planes: 8,
    hp: { recruit: 30, regular: 38, veteran: 42 },
    round: 6,
    petrol: 60,
    blaze: 62,
    heard: 600,
    wakes: 12 * 30,
    scramble: { recruit: 14 * 30, regular: 11 * 30, veteran: 9.5 * 30 },
    // Off the ground he climbs away first, so long, before he turns on anybody.
    climbs: 8 * 30,
  },
  // With a second crew of players: so many more balloons, wagons (and in the second train), scouts in the big
  // dogfight, planes and friends to win it, enemies deadly to a friend at once, and machines to spare.
  pair: {
    balloons: 2,
    cars: 3,
    second: 2,
    parked: 4,
    circus: { recruit: 4, regular: 5, veteran: 6 },
    need: { recruit: 3, regular: 4, veteran: 5 },
    deadly: 1,
    spares: 1,
    // Seconds a crew with no spare machine left is away, while the other holds on.
    away: { recruit: 15, regular: 25, veteran: 35 },
  },
  // What comes at the squadron on the way over the lines, and after the second balloon.
  divers: { recruit: 2, regular: 2, veteran: 3 },
  raiders: { recruit: 1, regular: 2, veteran: 2 },
  // Seconds one of ours lasts with an enemy on his tail, and what our gunners' rounds take.
  hunted: { recruit: 22, regular: 17, veteran: 14 },
  mateHp: 100,
  mateRound: 2.4,
  // The big dogfight on the way home: how many meet them beside the triplane, what each can take, how
  // many go for the players at once, how many can be deadly to a friend at once, planes shot down and
  // friends saved to win it, and the seconds after which they have had enough anyway.
  circus: { recruit: 12, regular: 12, veteran: 12 },
  meleeHp: { recruit: 32, regular: 42, veteran: 54 },
  onPlayers: { recruit: 2, regular: 3, veteran: 3 },
  deadly: { recruit: 1, regular: 1, veteran: 2 },
  fightNeed: { recruit: 7, regular: 9, veteran: 10 },
  fightSeconds: 150,
  // Hurt this much the triplane goes off, and is back after so long.
  aceBreaks: 0.5,
  aceBack: 11 * 30,
  // How many of ours go after the enemy at once; the rest keep station over the players.
  helps: { recruit: 3, regular: 2, veteran: 1 },
  // With this much of him left a scout who is shot at by the players lets go of the man he is after.
  letsGo: 0.6,
  // What one round takes, how true they shoot, and how long they stay away between passes.
  // Veteran sends more of them and is short of spare machines, so a round of theirs takes less.
  foeRound: { recruit: 1.4, regular: 1.9, veteran: 0.95 },
  foeSpread: { recruit: 0.034, regular: 0.026, veteran: 0.028 },
  // How hard they turn beside what their machine can do, and how much faster than she is they come when they have dropped behind.
  foeTurns: { recruit: 0.88, regular: 0.97, veteran: 1.03 },
  foeGain: { recruit: 14, regular: 18, veteran: 22 },
  foeRest: { recruit: 9 * 30, regular: 6.5 * 30, veteran: 8 * 30 },
  gunRound: { recruit: 1, regular: 1.5, veteran: 0.8 },
  archie: { recruit: 3 * 30, regular: 2.2 * 30, veteran: 1.6 * 30 },
  // A holed tank costs her this much a second till it is plugged, which takes this long with nobody on the gun.
  leaks: 0.9,
  plugTicks: 3.5 * 30,
  // Out of trouble the observer can put right what he can reach, so many a second, no further than this.
  mends: 5,
  mended: 75,
  fuelSeconds: { recruit: 900, regular: 780, veteran: 690 },
  swapTicks: 4 * 30,
  // The engine catches fire on the way home: where, and how long after the dogfight at the soonest; what is left
  // of her then at the least; seconds to climb out to it and to beat it down with her held straight; what it
  // costs her a second; and how hard she may turn before he can only hold on, radians a second.
  fire: {
    where: 60,
    after: 16 * 30,
    least: 55,
    climbs: 1.6,
    beats: 8,
    burns: { recruit: 0.9, regular: 1.5, veteran: 2.2 },
    holdsOn: 0.32,
    // The engine runs on for a bit, and gives out once she can glide home: metres forward to one down.
    coughs: 75,
    glides: 3.8,
    // With two crews the enemy comes after the burning one: how many beside the triplane, and how much of a hit counts.
    hounds: { recruit: 1, regular: 2, veteran: 2 },
    spared: 0.35,
  },
  // How long a crew that is down waits for the other.
  waits: 90 * 30,
  // How long an enemy the gunner has pointed out stays marked.
  marked: 14 * 30,
};
export const plan: MissionPlan = {
  id: "dawn-patrol",
  team: "blue",
  seats: 4,
  crew: 1,
  start: [0, 1, 2, 3].map((i) => ({ x: aerodrome.start.x - i, y: aerodrome.y, z: aerodrome.start.z, yaw: aerodrome.start.yaw })),
  seconds: 17 * 60,
};

/** Where each of the squadron keeps, beside the leader: metres to his right, above him and behind him. The players' own is 1, a second crew's 3, the leader 2. */
export const slots: Record<number, { right: number; up: number; back: number }> = {
  1: { right: 26, up: 4, back: 30 },
  2: { right: 0, up: 0, back: 0 },
  3: { right: -26, up: 4, back: 26 },
  4: { right: 52, up: 8, back: 58 },
  5: { right: -52, up: 8, back: 52 },
  6: { right: 6, up: 12, back: 74 },
};
/** The last sight of the flight: when the picture changes, when the first of them touches down and the others after
 * him (seconds), how fast they come in and how long they roll, and where, metres from the players' machine. */
export const homecoming = { cut: 1.6, first: 3.6, apart: 1.5, speed: 27, rolls: 7, touch: 45, lane: 27, wide: 13, curtain: 13 };
/** Off the grass and over the lines the squadron keeps together: the pilot can move about in his place, and no more. */
export const rails = {
  // Seconds from the start: the propeller is swung, the leader's green light, and he rolls. The rest follow him this far apart.
  swing: 3,
  light: 6.5,
  roll: 8,
  apart: 0.35,
  cruise: 42,
  // How far to a side, and up and down, he can go from his place, and how fast.
  side: 15,
  height: 9,
  drift: 8,
  // Where the leader goes, and from which leg on the enemy is about; past the last he lets them go.
  way: [
    { x: -820, y: 130, z: 20 },
    { x: -420, y: 260, z: -330 },
    { x: -40, y: 330, z: -230 },
    { x: 330, y: 335, z: 60 },
  ],
  cross: 1,
  // Nobody is shot down before he has had the stick: this much is always left of her.
  floor: 45,
};
