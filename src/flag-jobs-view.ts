// What a player reads of the flags' jobs (src/flag-jobs.ts): what to do at the
// flag, the mark over the place or over the man already at it, the prompt with
// the key, and the news. A man at work is named with what he is doing and the
// key that helps him, so that watching a bot shows how it is done. Strings
// only, as in src/offensive-hud.ts.
import type { Vec } from "./engine/vec";
import {
  atBomb,
  blockShut,
  flagJobRules,
  flagWork,
  isKind,
  jobAt,
  jobPlan,
  jobStands,
  jobTank,
  onFootBy,
  openJobs,
  ringShut,
  type FlagJob,
} from "./flag-job-state";
import { dist } from "./map";
import { ordersRules } from "./orders";
import { shownName } from "./soldier-names";
import type { Event, Soldier, Team } from "./sim-types";
import type { Game } from "./simulation";
import { viewerOf } from "./team-colors";

export const flagJobViewRules = {
  // The place is marked for a man this near, and the key named from this near.
  near: 90,
  help: 25,
};

/** What a side has to do at this flag, while its job stands. */
export function flagJobTask(g: Game, flag: number, viewer: Team = viewerOf(g)): string | undefined {
  const j = jobAt(g, flag);
  return j && jobStands(g, j) ? task(j, viewer === g.offensive!.attacker) : undefined;
}
function task(j: FlagJob, attacks: boolean) {
  if (j.kind === "road") return attacks ? "CLEAR THE ROAD" : "KEEP THE ROAD SHUT";
  if (j.kind === "tank") return attacks ? "BRING UP THE TANK" : "STOP THE TANK";
  if (j.charge) return attacks ? "GUARD THE BOMB" : "STOP THE BOMB";
  return attacks ? "BLOW UP THE BIG GUN" : "GUARD THE BIG GUN";
}

/** What to do in a ring that takes nothing by itself. */
export function flagJobRingNote(g: Game, p: Soldier, flag: string): string | undefined {
  const i = g.sectors.findIndex((s) => s.id === flag),
    what = flagJobTask(g, i, p.team);
  if (!what || !ringShut(g, i)) return undefined;
  return p.team === g.offensive!.attacker ? `TO TAKE FLAG ${flag} · ${what}` : `DEFEND FLAG ${flag} · ${what}`;
}

const words = {
  clear: { now: "CLEARING THE ROAD", hold: "CLEAR THE ROAD" },
  set: { now: "SETTING THE BOMB", hold: "SET THE BOMB" },
  stop: { now: "STOPPING THE BOMB", hold: "STOP THE BOMB" },
} as const;

/** The prompt of a man who can work here, or who walks with the tank. */
export function flagJobPrompt(g: Game, p: Soldier, key: string): string {
  if (!g.flagJobs || p.hp <= 0 || p.downed) return "";
  const at = flagWork(g, p);
  if (at) {
    const bomb = at.work === "clear" ? undefined : atBomb(g, at.job);
    if (bomb && bomb.by !== p.id && at.work === "set") return "<small><b>COVER THE MAN AT THE BOMB</b></small>";
    const share =
      at.block !== undefined
        ? at.job.blocks![at.block].work / flagJobRules.road
        : bomb?.by === p.id
          ? bomb.ticks / (at.work === "set" ? ordersRules.layTicks : ordersRules.pullTicks)
          : 0;
    const text = p.bagging ? `${words[at.work].now} · KEEP HOLDING ${key}` : `HOLD ${key} · ${words[at.work].hold}`;
    return `<small><b>${text}</b></small>${share ? `<div class="bar"><i style="width:${Math.round(share * 100)}%"></i></div>` : ""}`;
  }
  for (const j of openJobs(g)) {
    if (!isKind(j, "tank") || p.team !== g.offensive!.attacker || p.tank !== undefined) continue;
    const { goal } = jobPlan(g, j),
      t = jobTank(g, goal);
    if (t && dist(p, t) <= flagJobRules.escort && t.state === "immobilized") return `<small><b>STAY NEAR THE TANK TO MEND IT</b></small>`;
    if (t && dist(p, t) <= flagJobRules.escort)
      return `<small><b>STAY NEAR THE TANK</b> · ${Math.max(1, Math.round(dist(t, goal) - flagJobRules.there))} m TO GO</small>`;
  }
  return "";
}

type Mark = { at: Vec; text: string };
/** Whoever of this side has his hands on this job, the nearest to the player first. */
function atWork(g: Game, j: FlagJob, p: Soldier, block?: number) {
  return g.players
    .filter((q) => q.team === p.team && q.id !== p.id && q.bagging)
    .filter((q) => {
      const at = flagWork(g, q);
      return at?.job === j && at.block === block;
    })
    .sort((a, b) => dist(a, p) - dist(b, p))[0];
}
/** The mark in the field for this player: the nearest job's place, or the man of his at work there. */
export function flagJobMark(g: Game, key: string): Mark | undefined {
  const p = g.localPlayer;
  if (!g.flagJobs || !p || p.hp <= 0 || p.downed || g.phase !== "playing" || flagWork(g, p)) return undefined;
  const marks = openJobs(g).flatMap((j) => markOf(g, j, p, key) ?? []);
  return marks.filter((m) => dist(m.at, p) < flagJobViewRules.near).sort((a, b) => dist(a.at, p) - dist(b.at, p))[0];
}
function markOf(g: Game, j: FlagJob, p: Soldier, key: string): Mark | undefined {
  const attacks = p.team === g.offensive!.attacker,
    metres = (at: Vec) => `${Math.round(dist(p, at))} m`;
  if (isKind(j, "road")) {
    const { blocks } = jobPlan(g, j),
      n = blocks.map((b, i) => ({ i, d: dist(b, p) })).filter(({ i }) => blockShut(j, i));
    const next = n.sort((a, b) => a.d - b.d)[0];
    if (!next) return undefined;
    const at = blocks[next.i];
    if (!attacks) return { at, text: `KEEP THEM OFF THE BARRICADE · ${metres(at)}` };
    const man = atWork(g, j, p, next.i);
    return man ? doing(g, man, p, "clear", `HOLD ${key} THERE TO HELP`) : { at, text: `CLEAR THE ROAD · ${metres(at)}` };
  }
  if (isKind(j, "tank")) {
    const t = jobTank(g, jobPlan(g, j).goal);
    // Where the enemy's tank is, he has to see for himself.
    if (!t || !attacks || p.tank !== undefined || dist(p, t) <= flagJobRules.escort) return undefined;
    return {
      at: { x: t.x, z: t.z },
      text:
        t.state === "immobilized"
          ? `STAND BY THE TANK TO MEND IT · ${metres(t)}`
          : onFootBy(g, t).length
            ? `WALK WITH THE TANK · ${metres(t)}`
            : `THE TANK NEEDS MEN BESIDE IT · ${metres(t)}`,
    };
  }
  const { x, z } = g.sectors[j.flag],
    at = { x, z };
  if (j.charge)
    return { at, text: `${attacks ? "BOMB" : "STOP THE BOMB"} · ${metres(at)} · ${Math.max(0, Math.ceil((j.charge.at - g.tick) / 30))}` };
  if (!attacks) return undefined;
  const man = atWork(g, j, p);
  return man ? doing(g, man, p, "set", "COVER THEM") : { at, text: `SET THE BOMB · ${metres(at)}` };
}
function doing(g: Game, man: Soldier, p: Soldier, work: keyof typeof words, then: string): Mark {
  const near = dist(man, p) <= flagJobViewRules.help;
  return {
    at: { x: man.x, z: man.z },
    text: `${shownName(g, man).toUpperCase()} IS ${words[work].now}${near ? ` · ${then}` : ` · ${Math.round(dist(man, p))} m`}`,
  };
}

/** Where the maps mark it: the nearest job to him that he may know of. */
export function flagJobOnMap(g: Game): Vec | undefined {
  const p = g.localPlayer;
  if (!g.flagJobs || !p) return undefined;
  const attacks = p.team === g.offensive!.attacker,
    places = openJobs(g).flatMap((j): Vec[] => {
      if (isKind(j, "road")) return jobPlan(g, j).blocks.filter((_, n) => blockShut(j, n));
      if (isKind(j, "tank")) {
        const t = attacks ? jobTank(g, jobPlan(g, j).goal) : undefined;
        return t ? [t] : [];
      }
      // The flag itself stands at the gun.
      return [];
    });
  return places.sort((a, b) => dist(a, p) - dist(b, p))[0];
}

/** The news of a job, worded from the player's side. */
export function flagJobNews(g: Game, e: Event): { text: string; ms: number; urgent: boolean } | undefined {
  if (e.type !== "flagJob" || !g.flagJobs) return undefined;
  const p = g.localPlayer,
    attacks = p.team === g.offensive!.attacker,
    flag = g.sectors.findIndex((s) => s.id === e.flag),
    place = (g.sectors[flag].name ?? `Flag ${e.flag}`).toUpperCase(),
    left = Math.round(ordersRules.fuseTicks / 30);
  const news = (ours: string, theirs: string, bad = !attacks) => ({ text: attacks ? ours : theirs, ms: 5000, urgent: bad });
  if (e.phase === "begun") {
    if (e.actor === p.id && e.kind !== "tank") return undefined;
    const who = e.actor === p.id ? "" : shownName(g, g.players[e.actor]).toUpperCase();
    if (e.kind === "road") return news(`${who} IS CLEARING THE ROAD · YOU CAN HELP`, "THEY ARE CLEARING THE ROAD · STOP THEM");
    if (e.kind === "tank") return news("THE TANK IS MOVING · STAY NEAR IT", "THEIR TANK IS COMING · STOP IT");
    return news(`${who} IS SETTING THE BOMB · COVER THEM`, "THEY ARE AT THE BIG GUN · STOP THEM");
  }
  if (e.phase === "cleared") {
    const shut = jobAt(g, flag)?.blocks?.filter((_, n) => blockShut(jobAt(g, flag)!, n)).length ?? 0;
    return shut ? news(`BARRICADE CLEARED · ${shut} TO GO`, `THEY CLEARED A BARRICADE · ${shut} LEFT`) : undefined;
  }
  if (e.phase === "set") return news(`BOMB SET · KEEP THEM AWAY FOR ${left} SECONDS`, `BOMB ON THE BIG GUN · STOP IT IN ${left} SECONDS`);
  if (e.phase === "stopped") return news("THEY STOPPED THE BOMB · SET ANOTHER", "BOMB STOPPED · KEEP THEM OFF THE GUN", attacks);
  if (e.phase === "ring")
    return news(
      e.kind === "tank" && !jobTank(g, g.sectors[flag])
        ? `NO TANK · TAKE ${place} BY STANDING ON IT`
        : `YOU CAN TAKE ${place} BY STANDING ON IT TOO`,
      `THEY CAN TAKE ${place} BY STANDING ON IT NOW`,
    );
  return undefined;
}
/** What comes next in the lane that has just moved on. */
export const flagJobNext = (g: Game, flag: string): string | undefined => {
  const j = jobAt(
    g,
    g.sectors.findIndex((s) => s.id === flag),
  );
  return j && !j.done ? task(j, viewerOf(g) === g.offensive!.attacker) : undefined;
};
/** The jobs in a sentence, for the pause page. */
export function flagJobLine(g: Game): string {
  const now = openJobs(g).map((j) => {
    const text = task(j, viewerOf(g) === g.offensive!.attacker);
    return `At ${g.sectors[j.flag].name}: ${text.toLowerCase()}.`;
  });
  return now.join(" ");
}
