// The map picker's card pictures, rendered by tools/map-previews.mjs.
// view: camera for the shot. ticks: simulation steps before the capture.
// survey: stand at the game's fixed review viewpoint instead of the spawn;
// a string names one of that map's detail viewpoints.
export const previewShots = {
  "fort-vaux": { view: "third", ticks: 420 },
  zeppelin: { view: "third", ticks: 420, survey: "top" },
  training: { view: "third", ticks: 60, survey: true },
  verdun: { view: "third", ticks: 600 },
  // Late enough that the morning fog has mostly lifted off the field. The
  // survey viewpoint stands behind a British trench looking into the ruined
  // village; following the autoplay soldier left the camera against a wall.
  "spring-offensive": { view: "third", ticks: 3300, survey: true },
  trenches: { view: "third", ticks: 540 },
  "night-raid": { view: "third", ticks: 540, survey: "trench-dugout" },
  gallipoli: { view: "third", ticks: 600, survey: "summit" },
  headland: { view: "third", ticks: 540 },
  railhead: { view: "third", ticks: 420, survey: true },
  // From the west knoll down the valley to the sawmill and the far blockhouse.
  sawmill: { view: "third", ticks: 300, survey: true },
  village: { view: "third", ticks: 540, survey: "street" },
  // Not in the picker, but its card shows when ?map=industrial is open.
  industrial: { view: "third", ticks: 540 },
};
