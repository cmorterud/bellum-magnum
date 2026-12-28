// The numbers of Eye in the Sky (src/missions/eye-in-the-sky.ts).
export const eyeRules = {
  // The two-seater's round: how wide, how high over the ground there and how fast (m/s).
  round: { radius: 46, height: 28, speed: 17 },
  // Pulled up out of the ground fire, and a low pass along the gunner's line.
  high: { radius: 62, height: 52, speed: 18 },
  pass: { height: 12, speed: 25, aside: 11, beyond: 34, seconds: 12, clear: 5 },
  past: { height: 9, speed: 25 },
  // Driven off with her engine alight: she makes for home till the fire is out.
  away: { height: 40, speed: 24, burns: 24, beats: 9, back: 60 },
  // Going home and coming back, no farther than this from the middle of the field.
  farthest: 175,
  // How fast she turns (radians a second), how quickly she gets into it, and how far she leans for it.
  turns: 0.8,
  eases: 0.05,
  leans: 0.85,
  climbs: 7,
  // How fast the middle of the round follows the men on foot, a share a second, and for how long it stays
  // where the gunner sent it, or till they are this far from it.
  follows: 0.12,
  // And how fast while they ride home.
  chases: 0.9,
  stays: 45 * 30,
  strays: 85,
  // Where he can send her: this far off, and once in so many ticks.
  reach: 190,
  orders: 12,
  // What he looks at his friends see: this near his line of sight, this far off, and for how long after.
  marks: { cone: 0.13, reach: 170, ticks: 12 * 30 },
  // How fast his gun may come round by itself to stay on what he looks at (radians a second), how near the car
  // on its way home he looks for it to keep up with that, and what is too near to be held on the low flight in.
  // He is not nailed to it, though: this much of the drift that turning with her would give is left in, and the
  // air sways the gun by so much (radians), over so many seconds.
  holds: { most: 1.3, car: 24, near: 35, slips: 0.1, sway: 0.007, over: 5.3 },
  rounds: 1200,
  kick: 0.45,
  bombs: 8,
  bombEvery: 30,
  // How fast a bomb leaves the rack, and how far to the side it can be thrown.
  falls: 6,
  throws: 30,
  // A bomb this near one of his own men hurts him: he has been warned.
  ownReach: 6.5,
  ownHurt: 45,
  // What a machine gunner on the ground takes off the aeroplane a second, how far he can reach, and how
  // much more or less of it she gets low down and high up.
  flak: { recruit: 0.35, regular: 0.4, veteran: 0.45 },
  flakReach: 125,
  flakShare: { pass: 1.7, high: 0.3 },
  flakGuns: { recruit: 1, regular: 2, veteran: 3 },
  flakEvery: 40 * 30,
  // How often she can be driven off before she is lost.
  drivenOff: { recruit: 2, regular: 1, veteran: 1 },
  // The way in over our own trench, and how much of it a squad sees that has been before; how low and fast.
  opening: { seconds: 17, again: 8, height: 13, speed: 19 },
  // Cutting the pilot out of the wreck, and taking him up again where he was let fall.
  cutTicks: 16 * 30,
  // So far into it a patrol comes for them, this many.
  patrolAt: 0.3,
  patrol: { recruit: 2, regular: 3, veteran: 4 },
  captive: {
    // Who walks him off, and how long they need to their own trench if nobody stops them.
    guards: { recruit: 3, regular: 4, veteran: 5 },
    seconds: { recruit: 100, regular: 75, veteran: 60 },
    // They see the party this far off and turn on it, for so long; the one who has hold of him, only this near.
    sees: 40,
    fights: 6 * 30,
    holds: 15,
    // His rope can be cut with none of them this near.
    by: 6,
    ropeTicks: 2.5 * 30,
    // How far off he still sees a friend to run after.
    follows: 45,
    // A bomb of ours this near kills him.
    bomb: 5.5,
  },
  host: {
    // How many come in all, in squads, one so many ticks after another, and how fast they walk (a share of a run).
    men: { recruit: 70, regular: 100, veteran: 120 },
    squad: 5,
    apart: 4 * 30,
    pace: 0.38,
    // How long the church has to be held, and how long the fog takes to go up.
    seconds: 90,
    lifts: 14,
    // This near they may turn on the party, so many of them at once; the rest go no nearer than this and shoot from
    // there: one shot in so many ticks each, and how wide.
    near: 36,
    // (and more of them toward the end)
    fight: { recruit: 4, regular: 6, veteran: 8 },
    swells: 0.8,
    halts: 25,
    shoots: 110,
    wild: 0.05,
    stuck: 3 * 30,
    ends: { x: 10, z: -16 },
    // Tanks; when the first comes and how long after it the second, and what they shell.
    tanks: { recruit: 1, regular: 1, veteran: 2 },
    tankAt: 9 * 30,
    tankApart: 20 * 30,
    shells: { reach: 62, wide: 5, every: { recruit: 8 * 30, regular: 7 * 30, veteran: 6 * 30 } },
    bomb: { reach: 6, share: 0.42 },
    // They have the church when they stand in it and nobody of the party is near, for so long.
    church: 6,
    party: 18,
    takes: 10 * 30,
    bombs: 6,
    most: 12,
    winds: 2,
    // What is left of the aeroplane at least when it begins.
    plane: 85,
    // Most of their machine guns are on the move with the rest.
    flakGuns: { recruit: 1, regular: 1, veteran: 2 },
  },
  car: {
    // What a hit takes of it, against a battle.
    takes: { recruit: 0.25, regular: 0.35, veteran: 0.45 },
    speed: 14,
    bends: 6,
    // How long the airmen have to walk to it, and how long it waits for the last of the party.
    lifts: 14 * 30,
    waits: 25 * 30,
    blocks: { recruit: 3, regular: 5, veteran: 6 },
    home: 11,
    curtain: 9,
    seconds: 120,
  },
  liftTicks: 45,
  // How far behind his neck the other lies.
  slung: 0.3,
  watch: { recruit: 2, regular: 3, veteran: 4 },
  // Men after the party on foot at once and how often more come and how many.
  most: { recruit: 4, regular: 4, veteran: 5 },
  waveEvery: { recruit: 16 * 30, regular: 15 * 30, veteran: 14 * 30 },
  wave: { recruit: 2, regular: 2, veteran: 2 },
  // How many more times than in other missions they can get up: a man alone on foot has nobody to help him.
  // And how many more he has when the first is in.
  alone: { recruit: 2, regular: 3, veteran: 7 },
  together: { recruit: 3, regular: 4, veteran: 6 },
  aloneAgain: 2,
  fuelSeconds: { recruit: 600, regular: 510, veteran: 450 },
  home: 5,
  // How near an enemy has to be for the scripted man to leave his work for him.
  minds: 14,
  // How far off he goes to a friend who is down, and how near the job those stand who guard him who does it.
  helps: 9,
  guards: 4.5,
  // How long the scripted man lies low when he is badly hit.
  lies: 8 * 30,
};
