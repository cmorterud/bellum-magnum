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
