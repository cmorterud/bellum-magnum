import type { GunCarPlan } from "../../gun-cars";

// Where each side's machine-gun car stands on the attack, phase by phase (the
// phase of the slowest lane): beside the tank lane at z 42 to 52, the one way
// through every line of trench, a little ahead of where its men come back. The
// last British post is in the lane's gap through the front trench: from farther
// back the way round to the keep is too long to find.
export const springGunCars: GunCarPlan = {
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
};
