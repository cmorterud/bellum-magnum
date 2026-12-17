// Ground-view detail shots tools/render-review.mjs takes after the
// first-person shot, per map. src/render-coverage.test.ts checks that CI's
// render jobs schedule every map's viewpoints.
export const reviewViews = {
  village: ["school", "inn", "street", "manor-room"],
  // Each level of the airship, a flag room on two of them and the view from an engine car.
  zeppelin: ["keel", "station", "gallery", "bomb-bay", "top", "engine-car"],
  trenches: ["boundary-wire", "trench-block", "trench-dugout", "trench-sign", "no-mans-land", "firing-step"],
  verdun: [
    "boundary-wire",
    "dead-zone-woods",
    "west-horizon",
    "east-horizon",
    "south-front",
    "woods",
    "relay",
    "front-trench",
    "trench-dugout",
    "trench-sign",
    "no-mans-land",
  ],
  // By lamplight at a dugout, in the dark of no-man's land, and from a firing step.
  "night-raid": ["trench-dugout", "no-mans-land", "firing-step"],
  "fort-vaux": ["cistern", "barracks", "casemate", "yard", "barracks-junction", "service-junction", "service-cistern"],
};
