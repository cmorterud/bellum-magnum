// Every mission's script at once, for code that goes through every mode (tests,
// tools, the map guide). The game itself loads only the one it plays
// (loadMission), so nothing the page or a worker starts with may import this.
import { airship } from "./airship";
import { charge } from "./charge";
import { dawnPatrol } from "./dawn-patrol";
import { eyeInTheSky } from "./eye-in-the-sky";
import { lightsOut } from "./lights-out";
import { addMission } from "./scripts";

addMission("airship", airship);
addMission("lights-out", lightsOut);
addMission("eye-in-the-sky", eyeInTheSky);
addMission("dawn-patrol", dawnPatrol);
addMission("charge", charge);
