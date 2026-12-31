// Writes the plan of the broken bays as numbers, for art/wall_breaks.py to model: art/make.sh runs it.
import { presetPlan } from "../src/wall-presets";

console.log(JSON.stringify(presetPlan));
