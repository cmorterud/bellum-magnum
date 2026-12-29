// Whether a man is the officer a co-op squad has taken (src/job-men.ts). On its
// own, so that the rules for flags can ask it too: he holds no ground for his side.
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

/** Taken by the squad: he has his hands up, and nobody shoots him. */
export const isPrisoner = (g: Pick<Game, "job">, p: Pick<Soldier, "id" | "team">) =>
  g.job?.kind === "officer" && g.job.stage !== "go" && p.team !== g.job.team && g.job.men.some((m) => m.id === p.id);
