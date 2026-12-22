// The co-op client's playout clock: the net layer's (src/net/playout.ts) at
// the room's clock, with a snapshot after each of its steps.
import { Playout as NetPlayout } from "../net/playout";
import type { StepTicks } from "../engine/tick";
import { coopTickRate } from "./protocol";

export { bridgeTicks, maxPlayoutDelayMs } from "../net/playout";

export class Playout extends NetPlayout {
  constructor(readonly stepTicks: StepTicks = 1) {
    super(coopTickRate, stepTicks);
  }
}
