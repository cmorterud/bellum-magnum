// One side of a simulated co-op match (tools/coop-sim.ts): everything the
// Worker's room or one player's page runs. tools/coop-sim.mjs bundles this
// file once, and the driver imports that bundle once per participant under a
// different query string, so the server and each page get their own copy of
// every module, maps included, as separate machines would. (Sharing one map
// object, a page would find each crater already dug by the server and skip it.)
export { battlePerformance } from "../src/engine/battle-performance";
export { battlefields } from "../src/battlefields";
export { Game } from "../src/simulation";
export { WorldCollision } from "../src/collision-world";
export { botCommand } from "../src/bot-brain";
export { idle } from "../src/command";
export { standToSeconds } from "../src/stand-to";
export { CoopClient, applyCoopDestruction, applyCoopSnapshot } from "../src/coop/client";
export { loadCoopMap } from "../src/coop/maps";
export {
  allCopies,
  coopMapIds,
  coopProtocol,
  coopSeats,
  coopSetup,
  coopStepTicks,
  coopTickRate,
  encodeState,
  readClientMessage,
  wireEvents,
  withSoldiers,
} from "../src/coop/protocol";
export { CoopRoom } from "../src/coop/room";
