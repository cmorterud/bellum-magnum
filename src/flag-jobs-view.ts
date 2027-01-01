// What a player reads of the flags' jobs (src/flag-jobs.ts): what to do at the
// flag, the mark over the place or over the man already at it, the prompt with
// the key, and the news. A man at work is named with what he is doing and the
// key that helps him, so that watching a bot shows how it is done. Strings
// only, as in src/offensive-hud.ts.
import type { Vec } from "./engine/vec";
import {
  atBomb,
  blockShut,
  blockWork,
  flagJobRules,
  flagLoad,
  flagWork,
  houseTaken,
  inHouse,
  isBomb,
  isDig,
  isKind,
  isLoad,
  jobAt,
  jobPlan,
  jobStands,
  jobTank,
  onFootBy,
  openJobs,
  ringShut,
  type FlagJob,
  type FlagWork,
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
  // Grenades reach the pillbox from this near.
  bombing: 22,
};

/** What a side has to do at this flag, while its job stands. */
export function flagJobTask(g: Game, flag: number, viewer: Team = viewerOf(g)): string | undefined {
  const j = jobAt(g, flag);
  return j && jobStands(g, j) ? task(j, viewer === g.offensive!.attacker) : undefined;
}
function task(j: FlagJob, attacks: boolean) {
  if (j.kind === "road") return attacks ? "CLEAR THE ROAD" : "KEEP THE ROAD SHUT";
  if (j.kind === "tank") return attacks ? "BRING UP THE TANK" : "STOP THE TANK";
  if (j.kind === "cable") return attacks ? "CUT THE PHONE CABLE" : "GUARD THE PHONE CABLE";
  if (j.kind === "houses") {
    const all = j.houses!.length,
      taken = j.houses!.filter((_, n) => houseTaken(j, n)).length;
    return attacks ? `CLEAR THE HOUSES · ${taken} OF ${all}` : `HOLD THE HOUSES · ${all - taken} LEFT`;
  }
  if (j.kind === "maps") {
    if (attacks) return j.load?.by === undefined ? "STEAL THE MAPS" : "BRING THE MAPS BACK";
    return j.load?.by === undefined ? "GUARD THE MAPS" : "STOP THE MAN WITH THE MAPS";
  }
  if (j.kind === "pillbox") return attacks ? "BREAK OPEN THE PILLBOX" : "HOLD THE PILLBOX";
  if (j.kind === "kiln") {
    if (j.charge) return attacks ? "GUARD THE FUSE" : "PUT OUT THE FUSE";
    if (!j.load?.home) return attacks ? "BRING UP THE EXPLOSIVES" : "STOP THE EXPLOSIVES";
    return attacks ? "BLOW UP THE KILN" : "GUARD THE KILN";
  }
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
const cableWords = { now: "CUTTING THE PHONE CABLE", hold: "CUT THE PHONE CABLE" },
  fuseWords = {
    set: { now: "LIGHTING THE FUSE", hold: "LIGHT THE FUSE" },
    stop: { now: "PUTTING OUT THE FUSE", hold: "PUT OUT THE FUSE" },
  };
const wordsFor = (j: FlagJob, work: FlagWork) =>
  j.kind === "cable" ? cableWords : j.kind === "kiln" && work !== "clear" ? fuseWords[work] : words[work];
const loads = { maps: "THE MAPS", kiln: "THE EXPLOSIVES" };
const bar = (share: number) => (share ? `<div class="bar"><i style="width:${Math.round(share * 100)}%"></i></div>` : "");

/** The prompt of a man who can work here, or who walks with the tank. */
export function flagJobPrompt(g: Game, p: Soldier, key: string): string {
  if (!g.flagJobs || p.hp <= 0 || p.downed) return "";
  const load = flagLoad(g, p);
  if (load && isLoad(load))
    return `<small><b>CARRY ${loads[load.kind]} TO THE MARK</b> · ${Math.round(dist(p, jobPlan(g, load).to))} m · ${key} PUTS THEM DOWN</small>`;
  const at = flagWork(g, p);
  if (at) {
    const bomb = at.work === "clear" ? undefined : atBomb(g, at.job);
    if (bomb && bomb.by !== p.id && at.work === "set")
      return `<small><b>COVER ${shownName(g, g.players[bomb.by]).toUpperCase()}</b></small>`;
    const share =
      at.block !== undefined
        ? at.job.blocks![at.block].work / blockWork(at.job)
        : bomb?.by === p.id
          ? bomb.ticks / (at.work === "set" ? ordersRules.layTicks : ordersRules.pullTicks)
          : 0;
    const say = wordsFor(at.job, at.work),
      text = p.bagging ? `${say.now} · KEEP HOLDING ${key}` : `HOLD ${key} · ${say.hold}`;
    return `<small><b>${text}</b></small>${bar(share)}`;
  }
  for (const j of openJobs(g)) {
    const standing = standingPrompt(g, j, p);
    if (standing) return standing;
    if (!isKind(j, "tank") || p.team !== g.offensive!.attacker || p.tank !== undefined) continue;
    const { goal } = jobPlan(g, j),
      t = jobTank(g, goal);
    if (t && dist(p, t) <= flagJobRules.escort && t.state === "immobilized") return `<small><b>STAY NEAR THE TANK TO MEND IT</b></small>`;
    if (t && dist(p, t) <= flagJobRules.escort)
      return `<small><b>STAY NEAR THE TANK</b> · ${Math.max(1, Math.round(dist(t, goal) - flagJobRules.there))} m TO GO</small>`;
  }
  return "";
}

/** In one of the houses, or in throwing range of the pillbox. */
function standingPrompt(g: Game, j: FlagJob, p: Soldier): string {
  if (p.team !== g.offensive!.attacker) return "";
  if (isKind(j, "houses")) {
    const { houses } = jobPlan(g, j),
      n = houses.findIndex((h, i) => !houseTaken(j, i) && inHouse(g, h, p));
    if (n < 0) return "";
    const name = houses[n].name.toUpperCase(),
      held = g.players.some((q) => q.team !== p.team && inHouse(g, houses[n], q));
    return held
      ? `<small><b>CLEAR THE ENEMY OUT OF THE ${name}</b></small>`
      : `<small><b>STAY TO TAKE THE ${name}</b></small>${bar(j.houses![n] / flagJobRules.house)}`;
  }
  if (isKind(j, "pillbox") && dist(p, jobPlan(g, j).at) < flagJobViewRules.bombing)
    return `<small><b>${p.grenades > 0 ? "THROW GRENADES AT THE PILLBOX" : "THE PILLBOX NEEDS GRENADES OR SHELLS"}</b></small>${bar(j.broken!)}`;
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
export function flagJobMark(g: Game, key: string): (Mark & { flag: number }) | undefined {
  const p = g.localPlayer;
  if (!g.flagJobs || !p || p.hp <= 0 || p.downed || g.phase !== "playing" || flagWork(g, p)) return undefined;
  const marks = openJobs(g).flatMap((j) => {
    const mark = markOf(g, j, p, key);
    return mark ? { ...mark, flag: j.flag } : [];
  });
  return marks.filter((m) => dist(m.at, p) < flagJobViewRules.near).sort((a, b) => dist(a.at, p) - dist(b.at, p))[0];
}
function markOf(g: Game, j: FlagJob, p: Soldier, key: string): Mark | undefined {
  const attacks = p.team === g.offensive!.attacker,
    metres = (at: Vec) => `${Math.round(dist(p, at))} m`;
  if (isDig(j)) {
    const { blocks } = jobPlan(g, j),
      n = blocks.map((b, i) => ({ i, d: dist(b, p) })).filter(({ i }) => blockShut(j, i));
    const next = n.sort((a, b) => a.d - b.d)[0];
    if (!next) return undefined;
    const at = blocks[next.i];
    if (!attacks) return { at, text: `KEEP THEM OFF THE ${j.kind === "cable" ? "PHONE CABLE" : "BARRICADE"} · ${metres(at)}` };
    const man = atWork(g, j, p, next.i);
    return man ? doing(g, j, man, p, "clear", `HOLD ${key} THERE TO HELP`) : { at, text: `${wordsFor(j, "clear").hold} · ${metres(at)}` };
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
  if (isKind(j, "houses")) {
    const { houses } = jobPlan(g, j),
      next = houses.filter((_, n) => !houseTaken(j, n)).sort((a, b) => dist(a, p) - dist(b, p))[0];
    if (!next || inHouse(g, next, p)) return undefined;
    return { at: { x: next.x, z: next.z }, text: `${attacks ? "CLEAR" : "HOLD"} THE ${next.name.toUpperCase()} · ${metres(next)}` };
  }
  if (isKind(j, "pillbox")) {
    const { at } = jobPlan(g, j);
    if (!attacks) return { at, text: `HOLD THE PILLBOX · ${metres(at)}` };
    const what = dist(p, at) < flagJobViewRules.bombing ? "THROW GRENADES HERE" : "BREAK OPEN THE PILLBOX · GRENADES OR CHARGES";
    return { at, text: `${what} · ${metres(at)}` };
  }
  if (isLoad(j) && !isBomb(j)) return loadMark(g, j, p, attacks);
  const { x, z } = isKind(j, "kiln") ? j.load!.at : g.sectors[j.flag],
    at = { x, z };
  if (j.charge)
    return {
      at,
      text: `${attacks ? (j.kind === "kiln" ? "FUSE" : "BOMB") : wordsFor(j, "stop").hold} · ${metres(at)} · ${Math.max(0, Math.ceil((j.charge.at - g.tick) / 30))}`,
    };
  if (!attacks) return undefined;
  const man = atWork(g, j, p);
  return man ? doing(g, j, man, p, "set", "COVER THEM") : { at, text: `${wordsFor(j, "set").hold} · ${metres(at)}` };
}
/** What is to be carried: where it lies, who has it, or where he has to take it. */
function loadMark(g: Game, j: FlagJob & { kind: "maps" | "kiln" }, p: Soldier, attacks: boolean): Mark | undefined {
  const load = j.load,
    what = loads[j.kind],
    { from, to } = jobPlan(g, j),
    metres = (at: Vec) => `${Math.round(dist(p, at))} m`;
  if (!load) return undefined;
  if (load.by === p.id) return { at: to, text: `BRING ${what} HERE · ${metres(to)}` };
  const at = { x: load.at.x, z: load.at.z };
  if (load.by !== undefined)
    // The enemy has to see for himself who has it.
    return attacks ? { at, text: `COVER ${shownName(g, g.players[load.by]).toUpperCase()} · CARRYING ${what} · ${metres(at)}` } : undefined;
  if (attacks) return { at, text: `PICK UP ${what} · ${metres(at)}` };
  if (j.kind === "maps")
    return { at, text: dist(at, from) > 1 ? `STAND BY THE MAPS TO GET THEM BACK · ${metres(at)}` : `GUARD THE MAPS · ${metres(at)}` };
  return undefined;
}
function doing(g: Game, j: FlagJob, man: Soldier, p: Soldier, work: FlagWork, then: string): Mark {
  const near = dist(man, p) <= flagJobViewRules.help;
  return {
    at: { x: man.x, z: man.z },
    text: `${shownName(g, man).toUpperCase()} IS ${wordsFor(j, work).now}${near ? ` · ${then}` : ` · ${Math.round(dist(man, p))} m`}`,
  };
}

/** Where the maps mark it: the nearest job to him that he may know of. */
export function flagJobOnMap(g: Game): Vec | undefined {
  const p = g.localPlayer;
  if (!g.flagJobs || !p) return undefined;
  const attacks = p.team === g.offensive!.attacker,
    places = openJobs(g).flatMap((j): Vec[] => {
      if (isDig(j)) return jobPlan(g, j).blocks.filter((_, n) => blockShut(j, n));
      if (isKind(j, "tank")) {
        const t = attacks ? jobTank(g, jobPlan(g, j).goal) : undefined;
        return t ? [t] : [];
      }
      if (isKind(j, "houses")) return jobPlan(g, j).houses.filter((_, n) => !houseTaken(j, n));
      if (isKind(j, "pillbox")) return [jobPlan(g, j).at];
      if (isLoad(j) && j.load && (attacks || (j.kind === "maps" && j.load.by === undefined)))
        return [j.load.by === p.id ? jobPlan(g, j).to : j.load.at];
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
    if (e.kind === "cable") return news(`${who} IS CUTTING THE PHONE CABLE · YOU CAN HELP`, "THEY ARE AT THE PHONE CABLE · STOP THEM");
    if (e.kind === "houses") return news(`${who} IS IN THE FIRST HOUSE · CLEAR ALL THREE`, "THEY ARE IN THE HOUSES · DRIVE THEM OUT");
    if (e.kind === "pillbox") return news("THE PILLBOX IS CRACKING · MORE GRENADES", "THEY ARE BREAKING THE PILLBOX · STOP THEM");
    if (e.kind === "maps" || e.kind === "kiln")
      return news(`${who} HAS ${loads[e.kind]} · COVER THEM`, `THEY HAVE ${loads[e.kind]} · SHOOT THE CARRIER`);
    return news(`${who} IS SETTING THE BOMB · COVER THEM`, "THEY ARE AT THE BIG GUN · STOP THEM");
  }
  if (e.kind === "maps" || e.kind === "kiln") {
    const what = loads[e.kind];
    if (e.phase === "dropped" && e.actor !== p.id) return news(`${what} DROPPED · PICK THEM UP`, `THEY DROPPED ${what}`, false);
    if (e.phase === "back") return news(`${what} ARE BACK WHERE THEY WERE · FETCH THEM AGAIN`, `${what} ARE BACK`, attacks);
    if (e.phase === "home") return news("EXPLOSIVES AT THE KILN · LIGHT THE FUSE", "EXPLOSIVES AT THE KILN · KEEP THEM OFF");
  }
  if (e.phase === "cleared" && e.kind === "houses") {
    const house = houseNear(g, flag, e.at!),
      shut = jobAt(g, flag)!.houses!.filter((_, n) => !houseTaken(jobAt(g, flag)!, n)).length;
    return shut ? news(`${house} TAKEN · ${shut} TO GO`, `THEY TOOK THE ${house} · ${shut} LEFT`) : undefined;
  }
  if (e.phase === "done" && e.kind === "cable")
    return news(
      `CABLE CUT · NO ENEMY ARTILLERY FOR ${flagJobRules.silence / 30} SECONDS`,
      `CABLE CUT · NO ARTILLERY FOR ${flagJobRules.silence / 30} SECONDS`,
    );
  if (e.phase === "cleared") {
    const shut = jobAt(g, flag)?.blocks?.filter((_, n) => blockShut(jobAt(g, flag)!, n)).length ?? 0;
    return shut ? news(`BARRICADE CLEARED · ${shut} TO GO`, `THEY CLEARED A BARRICADE · ${shut} LEFT`) : undefined;
  }
  if (e.kind === "kiln" && e.phase === "set")
    return news(`FUSE LIT · KEEP THEM AWAY FOR ${left} SECONDS`, `FUSE LIT AT THE KILN · PUT IT OUT IN ${left} SECONDS`);
  if (e.kind === "kiln" && e.phase === "stopped")
    return news("THEY PUT OUT THE FUSE · LIGHT IT AGAIN", "FUSE OUT · KEEP THEM OFF THE KILN", attacks);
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
const houseNear = (g: Game, flag: number, at: Vec) => {
  const j = jobAt(g, flag)!,
    houses = isKind(j, "houses") ? jobPlan(g, j).houses : [];
  return [...houses].sort((a, b) => dist(a, at) - dist(b, at))[0].name.toUpperCase();
};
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
