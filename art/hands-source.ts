// Writes how the game bends each hand pose, for art/hands.py to bend the same way: art/make.sh runs it.
import { skeleton, type ViewHandPose } from "../src/view-hand";

const poses: ViewHandPose[] = ["trigger", "cradle", "pinch", "press", "grip", "fist", "plant", "grenade", "beckon"];
console.log(JSON.stringify(Object.fromEntries(poses.map((p) => [p, skeleton(p).digits.map((d) => d.map(({ a, b, back }) => ({ a, b, back })))]))));
