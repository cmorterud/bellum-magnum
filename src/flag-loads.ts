// Something to carry for a flag (src/flag-jobs.ts): the maps out of the
// manor, and the explosives to the kiln. Walk up to it and it is in your
// arms, both of them: no weapon till it is set down. It falls with whoever
// carries it, and the next man takes it on from there.
import type { Command } from "./command";
import { disarmCarrier } from "./ctf";
import type { Vec } from "./engine/vec";
import { flagJobRules, flagLoad, isKind, jobPlan, leftToPlayer, type FlagJob } from "./flag-job-state";
import { beginFlag, tellFlag } from "./flag-job-steps";
import { dist, groundHeight } from "./map";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export type LoadJob = FlagJob & { kind: "maps" | "kiln" };
const lying = (g: Game, at: Vec) => ({ x: at.x, y: groundHeight(at.x, at.z, g.map), z: at.z });
const free = (p: Soldier) =>
  p.hp > 0 &&
  !p.downed &&
  p.tank === undefined &&
  p.mountedGun === undefined &&
  p.sidecar === undefined &&
  !p.aloft &&
  !p.tending &&
  !p.mantle;

/** With both hands full he can walk, and put it down again with Interact. */
export function loadCommand(g: Game, p: Soldier, c: Command) {
  const j = flagLoad(g, p);
  if (!j) return;
  const down = c.interact && !p.commandInteractHeld && g.humanPlayerIds.includes(p.id);
  disarmCarrier(c);
  c.artillery = c.gasStrike = c.flare = undefined;
  if (down) putDown(g, j, p);
}
function putDown(g: Game, j: FlagJob, p: Soldier) {
  Object.assign(j.load!, { at: { x: p.x, y: p.y, z: p.z }, by: undefined, since: g.tick, from: p.id, back: 0 });
  tellFlag(g, j, "dropped", p.id);
}

/** Once a tick. True when it has come to its end just now. */
export function advanceLoad(g: Game, j: LoadJob): boolean {
  const { from, to } = jobPlan(g, j),
    load = (j.load ??= { at: lying(g, from), since: g.tick, back: 0 });
  if (load.home) return false;
  if (load.by !== undefined) {
    const p = g.players[load.by];
    if (!free(p) && !p.mantle) {
      putDown(g, j, p);
      return false;
    }
    load.at = { x: p.x, y: p.y, z: p.z };
    if (dist(p, to) > flagJobRules.home) return false;
    Object.assign(load, { at: lying(g, to), by: undefined, home: true });
    if (isKind(j, "kiln")) tellFlag(g, j, "home", p.id);
    return true;
  }
  const near = (p: Soldier, reach: number) => free(p) && dist(p, load.at) < reach && Math.abs(p.y - load.at.y) < 1.3,
    ours = g.offensive!.attacker;
  const taker = g.players
    .filter((p) => p.team === ours && near(p, flagJobRules.take) && (p.id !== load.from || g.tick - load.since > flagJobRules.lie))
    // A bot leaves it to a player close by for a while.
    .filter((p) => g.humanPlayerIds.includes(p.id) || !leftToPlayer(g, j, load.at))
    .sort((a, b) => dist(a, load.at) - dist(b, load.at))[0];
  if (taker) {
    Object.assign(load, { by: taker.id, since: g.tick, from: undefined, back: 0 });
    if (j.begun) tellFlag(g, j, "taken", taker.id);
    beginFlag(g, j, taker.id);
    if (!j.by.includes(taker.id)) j.by.push(taker.id);
    return false;
  }
  if (dist(load.at, from) < 1) return false;
  // Only the maps are worth having back; nobody carries explosives home under fire.
  const theirs = isKind(j, "maps") ? g.players.find((p) => p.team !== ours && near(p, flagJobRules.beside)) : undefined;
  if (theirs && !g.players.some((p) => p.team === ours && near(p, flagJobRules.beside))) load.back++;
  if (load.back < flagJobRules.back && g.tick - load.since < flagJobRules.lost) return false;
  j.load = { at: lying(g, from), since: g.tick, back: 0 };
  tellFlag(g, j, "back", load.back >= flagJobRules.back ? theirs!.id : -1);
  return false;
}
