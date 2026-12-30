// Whoever has both hands full can't fight: the flag of capture the flag
// (src/ctf.ts), a man on his back, or what a flag's job has him carry (src/flag-loads.ts).
import { burdenedCommand } from "./movement";
import type { Command } from "./command";
import { ctfCommand } from "./ctf";
import { loadCommand } from "./flag-loads";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export function bothHandsCommand(g: Game, p: Soldier, c: Command) {
  burdenedCommand(p, c);
  ctfCommand(g, p, c);
  loadCommand(g, p, c);
}
