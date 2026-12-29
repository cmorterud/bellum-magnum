// What a co-op squad is told of its job (src/squad-job.ts): the offer and the
// news under the score, the mark on the gun or on the way home, the prompt at the
// gun, and the line on the pause page. Strings only, as in src/offensive-hud.ts.
import type { Vec } from "./engine/vec";
import {
  heldFast,
  jobGun,
  jobMan,
  jobPlace,
  jobRules,
  jobRunning,
  jobWork,
  jobWorking,
  nearestHome,
  prizeOver,
  workTicks,
  type JobKind,
} from "./job-state";
import { dist } from "./map";
import { gunChargeProfile } from "./orders";
import type { Event, Soldier } from "./sim-types";
import type { Game } from "./simulation";

import { viewerOf } from "./team-colors";

const seconds = (ticks: number) => Math.max(0, Math.ceil(ticks / 30));
const short = (ticks: number) => {
  const s = seconds(ticks);
  return s >= 60 ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : String(s);
};
const flagName = (g: Pick<Game, "sectors">, id: string) => (g.sectors.find((s) => s.id === id)?.name ?? `Flag ${id}`).toUpperCase();

export const jobViewRules = {
  news: 6000,
  // From here on nobody should be near the bomb.
  clear: 8 * 30,
};

type News = { text: string; urgent: boolean };
// What each job is called when it is offered, what it wins, and the news when that is won and when it is over.
const words: Record<JobKind, { offer: string; win: string; go: string; won: string; back: string; note: string }> = {
  guns: {
    offer: "BLOW UP THEIR BIG GUN",
    win: "they lose their artillery",
    go: "GO TO THEIR BIG GUN",
    won: "THEY HAVE NO ARTILLERY",
    back: "THEY HAVE A NEW GUN · WATCH FOR SHELLS",
    note: "NO ENEMY ARTILLERY",
  },
  officer: {
    offer: "CAPTURE THEIR OFFICER",
    win: "they shoot worse and can't charge",
    go: "GO AND TAKE THEIR OFFICER",
    won: "THEY SHOOT WORSE AND CAN'T CHARGE",
    back: "THEY HAVE A NEW OFFICER",
    note: "ENEMY HAS NO OFFICER",
  },
  patrol: {
    offer: "RESCUE OUR LOST PATROL",
    win: "your map shows their men",
    go: "GO AND FIND OUR PATROL",
    won: "YOUR MAP SHOWS THEIR MEN",
    back: "YOUR MAP NO LONGER SHOWS THEIR MEN",
    note: "MAP SHOWS THEIR MEN",
  },
};
const why = (g: Game, e: Event & { type: "job"; phase: "failed" }) =>
  e.why === "late"
    ? "TOO LATE"
    : e.why === "freed"
      ? "THEY FREED HIM"
      : g.job!.last === "patrol"
        ? "THE PATROL IS LOST"
        : g.job!.last === "officer"
          ? "THE OFFICER IS DEAD"
          : "NOBODY GOT BACK";
export function jobNews(g: Game, e: Event): News | undefined {
  const job = g.job;
  if (!job || e.type !== "job") return undefined;
  const me = g.localPlayer?.id;
  if (e.phase === "taken") return { text: `SQUAD JOB · ${words[job.kind].go}`, urgent: false };
  if (e.phase === "set") return { text: "BOMB SET · KEEP THEM OFF IT", urgent: false };
  if (e.phase === "stopped") return { text: "THEY STOPPED THE BOMB · SET ANOTHER", urgent: true };
  if (e.phase === "blown")
    return { text: job.out.includes(me) ? "THE GUN IS GONE! · GET BACK ALIVE" : "THE GUN IS GONE! · ONE MUST GET BACK", urgent: false };
  if (e.phase === "found")
    return { text: job.kind === "officer" ? "YOU HAVE HIM! · STAY CLOSE TO HIM" : "PATROL FOUND! · LEAD THEM BACK", urgent: false };
  if (e.phase === "won") return { text: `JOB DONE! · ${words[job.kind].won}`, urgent: false };
  // Nothing to add when everybody made it: they have just been told it is done.
  if (e.phase === "done") return e.home < e.sent ? { text: `${e.home} OF ${e.sent} GOT BACK`, urgent: false } : undefined;
  if (e.phase === "failed") return { text: `${why(g, e)} · THEY CHARGE ${flagName(g, e.flag)}`, urgent: true };
  return e.phase === "back" ? { text: words[e.kind].back, urgent: e.kind === "guns" } : undefined;
}

/** The news of the job, or the offer while it stands. */
export class JobNotices {
  private news?: News & { until: number };
  reset() {
    this.news = undefined;
  }
  event(g: Game, e: Event, now: number) {
    const news = jobNews(g, e);
    if (news) this.news = { ...news, until: now + jobViewRules.news };
  }
  /** `use` is the key that takes the job. */
  show(g: Game, key: string, now: number): { html: string; urgent: boolean } | undefined {
    const job = g.job,
      p = g.localPlayer;
    if (!job || !p || g.phase !== "playing") return undefined;
    if (job.stage === "offered" && p.hp > 0)
      return {
        html: `<strong>${key} · ${words[job.kind].offer} · ${seconds(job.until - g.tick)}</strong><small>WIN: ${words[job.kind].win} · LOSE: they charge</small>`,
        urgent: false,
      };
    if (job.stage === "lit" && p.hp > 0 && job.until - g.tick <= jobViewRules.clear && dist(p, jobGun(g)) < gunChargeProfile.radius + 3)
      return { html: `<strong>GET CLEAR · ${seconds(job.until - g.tick)}</strong>`, urgent: true };
    if (!this.news || now >= this.news.until) return undefined;
    return { html: `<strong>${this.news.text}</strong>`, urgent: this.news.urgent };
  }
}

/** The mark that shows him where to go, if there is one for him. */
export function jobMark(
  g: Pick<Game, "map" | "job" | "sectors" | "offensive" | "tick" | "phase" | "localPlayer" | "players" | "humanPlayerIds">,
): { at: Vec; text: string; home: boolean } | undefined {
  const job = g.job,
    p = g.localPlayer;
  if (!job || !p || p.hp <= 0 || g.phase !== "playing" || p.team !== job.team) return undefined;
  const left = short(job.until - g.tick);
  if (job.kind !== "guns") return menMark(g, p, left);
  if (jobRunning(g)) {
    const at = jobGun(g),
      away = dist(p, at);
    if (job.stage === "go")
      return away <= jobRules.reach ? undefined : { at, text: `SET THE BOMB · ${Math.round(away)} m · ${left}`, home: false };
    return { at, text: `BOMB · ${Math.round(away)} m · ${left}`, home: false };
  }
  if (job.stage !== "home" || !job.out.includes(p.id)) return undefined;
  const at = nearestHome(g, p);
  return { at, text: `GET BACK HERE · ${Math.round(dist(p, at))} m · ${left}`, home: true };
}
// The officer or the patrol: where they are, and home for whoever leads them.
function menMark(g: Parameters<typeof jobMark>[0], p: Soldier, left: string): ReturnType<typeof jobMark> {
  const job = g.job!,
    officer = job.kind === "officer",
    far = (at: Vec) => `${Math.round(dist(p, at))} m · ${left}`;
  if (job.stage === "go") {
    const at = jobPlace(g);
    return officer && dist(p, at) <= jobRules.reach
      ? undefined
      : { at, text: `${officer ? "THEIR OFFICER" : "OUR PATROL"} · ${far(at)}`, home: false };
  }
  const men = job.stage === "home" ? job.men.filter((m) => m.home === undefined) : [];
  if (!men.length) return undefined;
  const man = g.players[(men.find((m) => m.by === p.id) ?? men[0]).id],
    led = jobMan(g, man.id)!.by,
    at = nearestHome(g, man);
  if (officer && !heldFast(g, man))
    return { at: man, text: `${jobWorking(g) ? "THEY ARE FREEING HIM" : "GO BACK TO HIM"} · ${far(man)}`, home: false };
  if (led < 0) return { at: man, text: `OUR PATROL · ${far(man)}`, home: false };
  if (led === p.id || dist(p, man) < 12) return { at, text: `BRING ${officer ? "HIM" : "THEM"} HERE · ${far(at)}`, home: true };
  return { at: man, text: `${officer ? "THE OFFICER" : "OUR PATROL"} · ${far(man)}`, home: false };
}
/** Where the maps mark it: the gun until it is gone, and the men until they are found. */
export const jobOnMap = (g: Pick<Game, "map" | "job">, team: Soldier["team"]): Vec | undefined =>
  jobRunning(g) && g.job!.team === team ? jobPlace(g) : undefined;

const prompts = { set: "SET THE BOMB", stop: "STOP THE BOMB", take: "TAKE THE OFFICER", free: "FREE THE OFFICER" };
/** The prompt at the gun or the officer: hold the key, and how far he is. */
export function jobPrompt(g: Game, p: Soldier, key: string): string {
  const work = jobWork(g, p);
  if (!work) return "";
  const now = jobWorking(g),
    share = now?.by === p.id ? Math.round((now.ticks / workTicks(work)) * 100) : 0;
  return `<small><b>HOLD ${key} · ${prompts[work]}</b></small>${share ? `<div class="bar"><i style="width:${share}%"></i></div>` : ""}`;
}

/** Under the score while what the squad won lasts. */
export function prizeNote(g: Game) {
  const kind = g.job && prizeOver(g, viewerOf(g) === "blue" ? "red" : "blue");
  return kind ? words[kind].note : "";
}
const offers: Record<JobKind, string> = {
  guns: "Your squad can go and blow up their big gun: say yes with the co-op regroup key. If one of you gets back, they lose their artillery. If nobody does, they charge.",
  officer:
    "Your squad can go and capture their officer: say yes with the co-op regroup key. Bring him back, and their men shoot worse and can't charge. If you don't, they charge.",
  patrol:
    "Some of our men are cut off behind their lines. Your squad can go and fetch them: say yes with the co-op regroup key. Bring one back, and your map shows the enemy's men. If you don't, they charge.",
};
/** The squad's job in a sentence (the pause page). */
export function jobLine(g: Game): string {
  const job = g.job;
  if (!job) return "";
  if (job.stage === "offered") return offers[job.kind];
  if (job.kind === "guns") {
    if (jobRunning(g)) return "Squad job: set a bomb on their big gun, and guard it until it goes off.";
    if (job.stage === "home") return "Squad job: get one of you back to a flag your side holds.";
  } else {
    const officer = job.kind === "officer";
    if (job.stage === "go")
      return officer ? "Squad job: go to their officer and take him prisoner." : "Squad job: find our men behind the enemy's lines.";
    if (job.stage === "home")
      return officer
        ? "Squad job: walk their officer back to a flag your side holds. His men won't shoot at whoever is beside him from far off. Left alone, they free him."
        : "Squad job: lead our men back to a flag your side holds. One is enough.";
  }
  if (!job.prize) return "";
  return {
    guns: "The enemy has no artillery until the next flag falls.",
    officer: "The enemy has no officer until the next flag falls: his men shoot worse and can't charge.",
    patrol: "Your map shows the enemy's men until the next flag falls.",
  }[job.prize.kind];
}
