// What a spy sees that nobody else does (src/spy.ts): the bots who have doubts
// about him, with a mark over each that fills up; where the enemy's guns and
// telephone are; and beside the fallen, whose coat he can take. And the news
// of his work, worded for his side and for theirs.
import { flagContains } from "../domination";
import { dist, groundHeight } from "../map";
import type { Renderer } from "../rendering";
import { shownName } from "../soldier-names";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { enemyGuns, isSpy, spyRules, spyWork, type SpyWork } from "../spy";
import { lineCut, telephoneOf } from "../telephones";
import { dropCenter } from "../weapon-drops";

export const spyViewRules = {
  /** How near an enemy gun, their telephone and a coat are marked (metres), and how many guns and coats. */
  gun: 60,
  line: 90,
  coat: 30,
  most: 3,
  newsMs: 4000,
  /** Enemies this near a spy who is found out are told. */
  alarm: 45,
};
type Mark = { at: { x: number; y: number; z: number }; kind: "doubt" | SpyWork; text: string; doubt?: number };

/** Everything to mark for him now. */
export function spyMarks(g: Game, p: Soldier): Mark[] {
  if (!isSpy(p) || p.hp <= 0 || p.downed || p.aloft) return [];
  const marks: Mark[] = [],
    { most, gun, line, coat } = spyViewRules,
    metres = (at: { x: number; z: number }) => `${Math.round(dist(at, p))} m`;
  for (const [id, doubt] of p.wary ?? []) {
    const q = g.players[id];
    if (q && doubt > 0.08) marks.push({ at: { x: q.x, y: q.y + 2.15, z: q.z }, kind: "doubt", text: "?", doubt });
  }
  if (!p.coat)
    for (const { at } of g.weaponDrops.list
      .filter((d) => d.fallen && d.team !== p.team)
      .map((d) => ({ at: dropCenter(d) }))
      .filter(({ at }) => dist(at, p) < coat)
      .sort((a, b) => dist(a.at, p) - dist(b.at, p))
      .slice(0, most))
      marks.push({ at: { ...at, y: at.y + 0.7 }, kind: "coat", text: `COAT ${metres(at)}` });
  if (!p.bombed)
    for (const { at } of enemyGuns(g, p)
      .filter((e) => dist(e.at, p) < gun)
      .sort((a, b) => dist(a.at, p) - dist(b.at, p))
      .slice(0, most))
      marks.push({ at: { ...at, y: at.y + 1.7 }, kind: "bomb", text: `GUN ${metres(at)}` });
  const set = g.artillery.enabled ? telephoneOf(g, p.team === "blue" ? "red" : "blue") : undefined;
  if (set && !lineCut(g, set.team) && dist(set, p) < line)
    marks.push({ at: { x: set.x, y: groundHeight(set.x, set.z, g.map) + 3, z: set.z }, kind: "line", text: `TELEPHONE ${metres(set)}` });
  return marks;
}

export class SpyView {
  private readonly root = document.createElement("div");
  private readonly pool: HTMLElement[] = [];
  constructor(parent: HTMLElement) {
    this.root.className = "spy-marks";
    this.root.setAttribute("aria-hidden", "true");
    parent.append(this.root);
  }
  draw(renderer: Renderer, g: Game, show: boolean) {
    let used = 0;
    for (const mark of show ? spyMarks(g, g.localPlayer) : []) {
      const at = renderer.project(mark.at);
      if (at.z <= 0 || at.x < 0 || at.y < 0 || at.x > innerWidth || at.y > innerHeight) continue;
      let el = this.pool[used];
      if (!el) this.root.append((el = this.pool[used] = document.createElement("div")));
      used++;
      const sure = (mark.doubt ?? 0) >= spyRules.doubt.turns,
        look = mark.kind === "doubt" ? `doubt-mark${sure ? " looks" : ""}` : `spy-mark ${mark.kind}`,
        text = mark.kind === "doubt" && sure ? "!" : mark.text;
      if (el.className !== look) el.className = look;
      if (el.textContent !== text) el.innerHTML = `<b>${text}</b>`;
      if (mark.doubt !== undefined) el.style.setProperty("--doubt", `${Math.round(mark.doubt * 100)}%`);
      el.style.display = "";
      el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    for (const el of this.pool.slice(used)) if (el.style.display !== "none") el.style.display = "none";
  }
}

const doing: Record<SpyWork, string> = { coat: "PUTTING ON HIS COAT", bomb: "SETTING THE BOMB", line: "CUTTING THE LINE" },
  offers: Record<SpyWork, string> = { coat: "WEAR HIS COAT", bomb: "SET A BOMB UNDER THE GUN", line: "CUT THEIR TELEPHONE LINE" };
/** The line over the hands of a spy, if there is something for him here. `use` is the Interact key. */
export function spyPrompt(g: Game, p: Soldier, use: string): { text: string; done?: number } | undefined {
  if (!isSpy(p) || p.hp <= 0) return undefined;
  if (p.spying?.watched) return { text: "AN ENEMY IS LOOKING · WAIT", done: 0 };
  if (p.spying) return { text: `${doing[p.spying.kind]} · KEEP HOLDING ${use}`, done: p.spying.ticks / spyRules[p.spying.kind].ticks };
  const work = spyWork(g, p);
  if (work) return { text: `HOLD ${use} · ${offers[work]}` };
  if (p.coat && g.sectors.some((s) => s.owner !== p.team && dist(s, p) < 12 && flagContains(g, p, s)))
    return { text: "YOU CAN'T TAKE FLAGS IN THIS COAT" };
}

/** What a spy did, worded for this page's player. */
export function spyNews(g: Game, e: Event): string | undefined {
  if (e.type !== "spy") return undefined;
  const p = g.localPlayer,
    ours = e.team === p.team;
  if (e.actor === p.id) {
    if (e.phase === "coat") return "YOU'RE IN THEIR COAT · WALK, DON'T RUN";
    if (e.phase === "bomb") return "BOMB SET · GET AWAY FROM IT";
    if (e.phase === "gun") return "ENEMY GUN BLOWN UP";
    if (e.phase === "line") return "LINE CUT · THEIR ARTILLERY COMES LATE";
    return p.hp <= 0
      ? undefined
      : e.why === "caught"
        ? "THEY KNOW YOU · THE COAT IS OFF"
        : e.why === "knife"
          ? "SEEN WITH THE KNIFE · THE COAT IS OFF"
          : e.why === "hit"
            ? "YOU'RE HIT · THE COAT IS OFF"
            : "THE COAT IS OFF";
  }
  const who = () => shownName(g, g.players[e.actor]).toUpperCase();
  // Of a bot in the coat the players he is among are told: a player spy keeps his secret (src/bot-spy.ts).
  if (e.phase === "coat" && !ours && !g.humanPlayerIds.includes(e.actor)) return "A SPY IS AMONG YOU · HE WEARS NO BLUE";
  if (e.phase === "line") return ours ? `${who()} CUT THEIR TELEPHONE LINE` : "A SPY CUT YOUR TELEPHONE LINE · ARTILLERY COMES LATE";
  if (e.phase === "gun") return ours ? `${who()} BLEW UP AN ENEMY GUN` : "A SPY BLEW UP ONE OF YOUR GUNS";
  if (e.phase === "off" && !ours && e.why !== "own" && dist(e.at, p) < spyViewRules.alarm) return "A SPY IS FOUND NEAR YOU";
}
export class SpyNotices {
  private text = "";
  private until = 0;
  event(g: Game, e: Event, now: number) {
    const text = spyNews(g, e);
    if (text) [this.text, this.until] = [text, now + spyViewRules.newsMs];
  }
  now(now: number) {
    return now < this.until ? this.text : "";
  }
}
export const spyNotices = new SpyNotices();
