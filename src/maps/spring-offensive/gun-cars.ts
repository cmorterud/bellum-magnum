import type { GunCarPlan } from "../../gun-cars";

// Where each side's machine-gun car stands on the attack, phase by phase (the
// phase of the slowest lane): beside the tank lane at z 57 to 67, the one way
// through every line of trench, a little ahead of where its men come back.
export const springGunCars: GunCarPlan = {
  posts: {
    blue: [
      { x: -58, z: 54, yaw: Math.PI / 2 },
      { x: -84, z: 57, yaw: Math.PI / 2 },
      { x: -128, z: 56, yaw: Math.PI / 2 },
    ],
    red: [
      { x: 87, z: 58, yaw: -Math.PI / 2 },
      { x: 62, z: 54, yaw: -Math.PI / 2 },
      { x: -28, z: 54, yaw: -Math.PI / 2 },
    ],
  },
  // The sunken lane lies 1.2 m deep across the tank lane. Tanks climb its
  // banks; a car needs a slope down and up again.
  slopes: [
    { x: 43.2, z: 62, w: 4.6, d: 8, low: 1.2, high: 2.4, direction: -1 },
    { x: 52.4, z: 62, w: 4.6, d: 8, low: 1.2, high: 2.4, direction: 1 },
  ],
};

// The same with the flags farther apart (./layout.ts, `wide`): the tank lane is at
// z 42 to 52 and clear of the sunken lane, so nothing needs a slope there. The north hollow lies between it and
// the north flags: a dip across it, west of the village, lets a car over. The last British post is
// in the lane's gap through the front trench: from farther back the way round to the keep is too long to find.
export const wideSpringGunCars: GunCarPlan = {
  posts: {
    blue: [
      { x: -34, z: 42, yaw: Math.PI / 2 },
      { x: -84, z: 42, yaw: Math.PI / 2 },
      { x: -104, z: 43, yaw: Math.PI / 2 },
    ],
    red: [
      { x: 119, z: 43, yaw: -Math.PI / 2 },
      { x: 62, z: 42, yaw: -Math.PI / 2 },
      { x: -52, z: 43, yaw: -Math.PI / 2 },
    ],
  },
  slopes: [
    { x: -31, z: -32.3, w: 9, d: 7, low: 0.7, high: 2.4, direction: 1, axis: "z" },
    { x: -31, z: -42.7, w: 9, d: 7, low: 0.7, high: 2.4, direction: -1, axis: "z" },
  ],
};
