// Ground-view detail shots tools/render-review.mjs takes after the
// first-person shot, per map. src/render-coverage.test.ts checks that CI's
// render jobs schedule every map's viewpoints.
export const reviewViews = {
  village: ["street", "grand-place", "lane", "nave"],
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
  // A side's own trench and dugout, a crater from its lip, and the great crater from the water in it.
  "st-eloi": ["trench", "dugout", "lip", "bowl", "line"],
  "fort-vaux": ["cistern", "barracks", "casemate", "yard", "barracks-junction", "service-junction", "service-cistern"],
};
