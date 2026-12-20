// The co-op client's playout clock: the net layer's (src/net/playout.ts) at
// the room's tick and snapshot rates.
import { Playout as NetPlayout } from "../net/playout";
import { coopTickRate, snapshotTicks } from "./protocol";

export { bridgeTicks, maxPlayoutDelayMs } from "../net/playout";

export class Playout extends NetPlayout {
  constructor() {
    super(coopTickRate, snapshotTicks);
  }
}
