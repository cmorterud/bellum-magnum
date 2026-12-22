// The honours read out at the end of a battle: its three best soldiers, the
// best squad of players in a public battle, and who stood out for one thing
// (the longest shot, the most comrades saved...).
//
// A ledger hears the battle's events and keeps what the scoreboard doesn't. A
// solo battle's page keeps it; online the room does (src/coop/room.ts) and
// sends the result with the final whistle, so everyone reads the same honours,
// whenever they joined.
import type { Event, Soldier, Team } from "./sim-types";
import { personalPoints } from "./scoreboard";
import { playerSquad } from "./player-squads";
import type { Game } from "./simulation";

type Deeds = {
  run: number;
  bestRun: number;
  longest: number;
  longestWith?: string;
  blade: number;
  blasts: number;
  heads: number;
  saved: number;
  supplied: number;
};
const noDeeds = (): Deeds => ({ run: 0, bestRun: 0, longest: 0, blade: 0, blasts: 0, heads: 0, saved: 0, supplied: 0 });

export class RoundLedger {
  private readonly deeds = new Map<number, Deeds>();
  reset() {
    this.deeds.clear();
  }
  of(id: number): Readonly<Deeds> {
    return this.deeds.get(id) ?? noDeeds();
  }
  private at(id: number) {
    let d = this.deeds.get(id);
    if (!d) this.deeds.set(id, (d = noDeeds()));
    return d;
  }
  event(g: Pick<Game, "players">, e: Event) {
    if (e.type === "death") {
      this.at(e.actor).run = 0;
      if (e.killer === undefined || e.killer === e.actor || !g.players[e.killer]) return;
      const d = this.at(e.killer),
        r = e.report;
      d.bestRun = Math.max(d.bestRun, ++d.run);
      if (!r) return;
      if (r.kind === "melee") d.blade++;
      if (r.kind === "grenade" || r.kind === "artillery") d.blasts++;
      if (r.kind === "bullet") {
        if (r.zone === "head") d.heads++;
        if ((r.distance ?? 0) > d.longest) Object.assign(d, { longest: r.distance, longestWith: r.weapon });
      }
    } else if (e.type === "revived" && e.rescuer !== e.actor) this.at(e.rescuer).saved++;
    else if (e.type === "stretcher" && e.phase === "evacuated") for (const id of e.bearers) this.at(id).saved++;
    else if (e.type === "resupplied" && e.by !== e.actor) this.at(e.by).supplied++;
  }
}

export const honourIds = [
  "deadliest",
  "ground",
  "longShot",
  "run",
  "lifesaver",
  "steel",
  "bombs",
  "marksman",
  "supplier",
  "assists",
] as const;
export type HonourId = (typeof honourIds)[number];
export type Honour = { id: HonourId; actor: number; value: number; weapon?: string };
export type RoundHonours = {
  /** The best soldiers of either side by personal points, best first. */
  top: { actor: number; points: number }[];
  /** A public battle's best squad of two players or more. */
  squad?: { team: Team; actors: number[]; points: number };
  honours: Honour[];
};

// What it takes to be named, so a quiet battle doesn't honour one kill.
const deserving: Record<HonourId, number> = {
  deadliest: 3,
  ground: 2,
  longShot: 50,
  run: 4,
  lifesaver: 2,
  steel: 2,
  bombs: 3,
  marksman: 3,
  supplier: 4,
  assists: 4,
};

export function roundHonours(g: Pick<Game, "players" | "scoring" | "humanPlayerIds">, ledger: RoundLedger, squads = false): RoundHonours {
  const points = new Map(g.players.map((p) => [p.id, personalPoints(g, p)]));
  // A tie goes to a player over a bot, then to whoever did more besides.
  const human = (p: Soldier) => Number(g.humanPlayerIds.includes(p.id));
  const order = (a: Soldier, b: Soldier) => human(b) - human(a) || points.get(b.id)! - points.get(a.id)! || a.id - b.id;
  const ranked = [...g.players].sort((a, b) => points.get(b.id)! - points.get(a.id)! || order(a, b));
  const value: Record<HonourId, (p: Soldier) => number> = {
    deadliest: (p) => p.kills,
    ground: (p) => (g.scoring === "eliminations" ? 0 : p.captures),
    longShot: (p) => ledger.of(p.id).longest,
    run: (p) => ledger.of(p.id).bestRun,
    lifesaver: (p) => ledger.of(p.id).saved,
    steel: (p) => ledger.of(p.id).blade,
    bombs: (p) => ledger.of(p.id).blasts,
    marksman: (p) => ledger.of(p.id).heads,
    supplier: (p) => ledger.of(p.id).supplied,
    assists: (p) => p.assists ?? 0,
  };
  const honours = honourIds.flatMap((id): Honour[] => {
    let best: Soldier | undefined,
      most = 0;
    for (const p of g.players) {
      const n = value[id](p);
      if (n > most || (n === most && best && n > 0 && order(p, best) < 0)) [best, most] = [p, n];
    }
    if (!best || most < deserving[id]) return [];
    const weapon = id === "longShot" ? ledger.of(best.id).longestWith : undefined;
    return [{ id, actor: best.id, value: Math.round(most), ...(weapon ? { weapon } : {}) }];
  });
  const top = ranked
    .slice(0, 3)
    .map((p) => ({ actor: p.id, points: points.get(p.id)! }))
    .filter((t) => t.points > 0);
  const squad = squads ? bestSquad(g, points) : undefined;
  return { top, ...(squad ? { squad } : {}), honours };
}

function bestSquad(g: Pick<Game, "players" | "humanPlayerIds">, points: Map<number, number>): RoundHonours["squad"] {
  const squads = new Map<string, { team: Team; actors: number[]; points: number }>();
  for (const id of g.humanPlayerIds) {
    const p = g.players[id];
    if (!p) continue;
    const key = `${p.team}:${playerSquad(id)}`,
      s = squads.get(key) ?? { team: p.team, actors: [], points: 0 };
    s.actors.push(id);
    s.points += points.get(id)!;
    squads.set(key, s);
  }
  const best = [...squads.values()].filter((s) => s.actors.length > 1 && s.points > 0).sort((a, b) => b.points - a.points)[0];
  return best && { ...best, actors: best.actors.sort((a, b) => a - b) };
}
