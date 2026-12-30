// Where things are on the Bristol Fighter, apart from her shape (aircraft.ts): the battle needs the
// gunner's seat and no more of her.
/** Where the crew's eyes are, and what hangs on its own hinge. */
export const brisfit = {
  pilotEye: { x: 0, y: 0.96, z: 0.5 },
  gunnerEye: { x: 0, y: 1.32, z: 1.62 },
  // On the lower wing beside the engine, where he can reach a fire: his feet.
  wing: { x: 1.05, y: -0.62, z: -1.25 },
  ring: { x: 0, y: 0.66, z: 1.62 },
  prop: { x: 0, y: 0.02, z: -3.28 },
  rudder: { x: 0, y: 0.35, z: 4.28 },
  elevator: { x: 0, y: 0.36, z: 4.02 },
  dials: [
    { x: -0.26, y: 0.4, r: 0.075 },
    { x: -0.085, y: 0.43, r: 0.085 },
    { x: 0.1, y: 0.43, r: 0.085 },
    { x: 0.27, y: 0.4, r: 0.07 },
  ],
  dash: -0.14,
};
