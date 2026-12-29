import { coopSetup, coopStepTicks, encodeState } from "../../src/coop/protocol";
import { CoopRoom } from "../../src/coop/room";
import { loadRoomBattle, prepareRoomBattle } from "../../src/coop/room-battle";

// A new server runs the game's code slowly until the runtime has compiled what
// is used most: a battle's first five to ten seconds ran late there
// (2026-12-29). So it plays a battle against itself while the first player joins.
const spendMs = 5_000,
  longestMs = 12_000;

let begun = false;
/** A battle is about to begin: the server has better things to do. */
export const endWarmUp = () => void (begun = true);

let warming: Promise<void> | undefined;
/** One step at a time, so that whoever joins meanwhile is answered in between. */
export const warmUp = () => (warming ??= play().catch((error) => console.warn("Warm-up stopped", error)));

async function play() {
  const setup = coopSetup("spring-offensive", true, false),
    { map } = await loadRoomBattle(setup.map, setup.mode);
  prepareRoomBattle(map);
  const room = new CoopRoom(["rifleman"], undefined, setup, map, 0, coopStepTicks),
    until = Date.now() + longestMs;
  let spent = 0;
  while (!begun && spent < spendMs && Date.now() < until) {
    const at = Date.now();
    room.step(at);
    encodeState(room.publish().wire);
    room.takeEvents();
    spent += Date.now() - at;
    await new Promise((next) => setTimeout(next, 0));
  }
  console.log(`Warmed up: ${room.game.tick} ticks in ${spent} ms`);
}
