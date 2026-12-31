// Writes the game's own Mark IV as numbers, for art/mark_iv_wreck.py to break: art/make.sh runs it.
import { hullGeometry, tankPalette, trackGeometry } from "../src/tank-geometry";

const c = tankPalette["mark-iv"];
const track = (side: -1 | 1) =>
  trackGeometry("mark-iv", side, 0, { shoe: c.shoe, wheel: c.wheel, hub: c.dark }, { mud: c.mud, mudHeight: 1.7 });
console.log(JSON.stringify({ hull: hullGeometry("mark-iv"), left: track(-1), right: track(1) }));
