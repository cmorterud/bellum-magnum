// Everything a man does by holding Interact beside it, in the order that
// decides when two are in reach. True while his hands are full.
import { workBarricade } from "./barricades";
import type { Command } from "./command";
import { workFlagJob } from "./flag-jobs";
import { workMoment } from "./moments";
import { workGun } from "./orders";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { workSpy } from "./spy";
import { workJob } from "./squad-job";

/** In the middle of work that is counted in whole ticks: he stands, or walks along the wire he cuts, and holds his fire. */
export const busyHands = (p: Soldier) => !!(p.dressing || p.wireCut || p.bagging || p.mending || p.spying);

export const handWork = (g: Game, p: Soldier, c: Command) =>
  workSpy(g, p, c) || workGun(g, p, c) || workFlagJob(g, p, c) || workJob(g, p, c) || workBarricade(g, p, c) || workMoment(g, p, c);
