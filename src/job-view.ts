// What a co-op squad is told of its job (src/squad-job.ts): the offer and the
// news under the score, the mark on the gun or on the way home, the prompt at the
// gun, and the line on the pause page. Strings only, as in src/offensive-hud.ts.
import type { Vec } from "./engine/vec";
import { dist } from "./map";
import { gunChargeProfile } from "./orders";
import type { Event, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { gunsSilent, jobGun, jobRules, jobRunning, jobWork, jobWorking, nearestHome } from "./squad-job";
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
export function jobNews(g: Game, e: Event): News | undefined {
  const job = g.job;
  if (!job || e.type !== "job") return undefined;
  const me = g.localPlayer?.id;
  if (e.phase === "taken") return { text: "SQUAD JOB · GO TO THEIR BIG GUN", urgent: false };
  if (e.phase === "set") return { text: "BOMB SET · KEEP THEM OFF IT", urgent: false };
  if (e.phase === "stopped") return { text: "THEY STOPPED THE BOMB · SET ANOTHER", urgent: true };
  if (e.phase === "blown")
    return { text: job.out.includes(me) ? "THE GUN IS GONE! · GET BACK ALIVE" : "THE GUN IS GONE! · ONE MUST GET BACK", urgent: false };
  if (e.phase === "won") return { text: "JOB DONE! · THEY HAVE NO ARTILLERY", urgent: false };
  // Nothing to add when everybody made it: they have just been told it is done.
  if (e.phase === "done") return e.home < e.sent ? { text: `${e.home} OF ${e.sent} GOT BACK`, urgent: false } : undefined;
  if (e.phase === "failed")
    return { text: `${e.why === "late" ? "TOO LATE" : "NOBODY GOT BACK"} · THEY CHARGE ${flagName(g, e.flag)}`, urgent: true };
  return e.phase === "back" ? { text: "THEY HAVE A NEW GUN · WATCH FOR SHELLS", urgent: true } : undefined;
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
        html: `<strong>${key} · BLOW UP THEIR BIG GUN · ${seconds(job.until - g.tick)}</strong><small>WIN: they lose their artillery · LOSE: they charge</small>`,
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
  g: Pick<Game, "map" | "job" | "sectors" | "offensive" | "tick" | "phase" | "localPlayer">,
): { at: Vec; text: string; home: boolean } | undefined {
  const job = g.job,
    p = g.localPlayer;
  if (!job || !p || p.hp <= 0 || g.phase !== "playing" || p.team !== job.team) return undefined;
  const left = short(job.until - g.tick);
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
/** Where the maps mark it: the gun, until it is gone. */
export const jobOnMap = (g: Pick<Game, "map" | "job">, team: Soldier["team"]): Vec | undefined =>
  jobRunning(g) && g.job!.team === team ? jobGun(g) : undefined;

/** The prompt at the gun: hold the key, and how far he is. */
export function jobPrompt(g: Game, p: Soldier, key: string): string {
  const work = jobWork(g, p);
  if (!work) return "";
  const now = jobWorking(g),
    share = now?.by === p.id ? Math.round((now.ticks / (work === "set" ? jobRules.setTicks : jobRules.stopTicks)) * 100) : 0;
  return `<small><b>HOLD ${key} · ${work === "set" ? "SET THE BOMB" : "STOP THE BOMB"}</b></small>${share ? `<div class="bar"><i style="width:${share}%"></i></div>` : ""}`;
}

/** Under the score while his guns are silent. */
export const silenceNote = (g: Game) => (g.job && gunsSilent(g, viewerOf(g) === "blue" ? "red" : "blue") ? "NO ENEMY ARTILLERY" : "");

/** The squad's job in a sentence (the pause page). */
export function jobLine(g: Game): string {
  const job = g.job;
  if (!job) return "";
  if (job.stage === "offered")
    return "Your squad can go and blow up their big gun: say yes with the co-op regroup key. If one of you gets back, they lose their artillery. If nobody does, they charge.";
  if (jobRunning(g)) return "Squad job: set a bomb on their big gun, and guard it until it goes off.";
  if (job.stage === "home") return "Squad job: get one of you back to a flag your side holds.";
  return job.silent ? "The enemy has no artillery until the next flag falls." : "";
}
