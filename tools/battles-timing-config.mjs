// The settings of the copy of the battle servers' Worker that "Battle server
// timing" puts up (.github/workflows/room-trial.yml): the same Worker under
// another name, with an address of its own, its own count of servers, and rooms
// in a plain Worker to compare with (worker/battles/timing-door.ts).
import { readFileSync, writeFileSync } from "node:fs";

// Its comments stand on lines of their own.
const config = JSON.parse(readFileSync("worker/battles/wrangler.jsonc", "utf8").replace(/^\s*\/\/.*$/gm, ""));
if (config.name !== "bellum-magnum-battles") throw Error("worker/battles/wrangler.jsonc isn't as expected");
config.name = "bellum-magnum-battles-timing";
config.main = "./timing-door.ts";
config.workers_dev = true;
config.durable_objects.bindings.push({ name: "TIMING_ROOMS", class_name: "TimingRoom" });
config.migrations.push({ tag: "timing", new_sqlite_classes: ["TimingRoom"] });
writeFileSync("worker/battles/timing.jsonc", JSON.stringify(config, null, 2));
