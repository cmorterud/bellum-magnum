// What a class can do, shown where he can do it: an engineer sees the enemy's
// wire and broken walls near him outlined, a medic a cross over friends who are hurt. And one
// line that says what the class is for, as he comes in with it.
import { abilityLine, type AbilityKeys } from "../class-ability";
import { masteryOffered, type MasteryId } from "../class-mastery";
import type { Loadout } from "../loadouts";
import { dist, type WireSegment } from "../map";
import { kitName } from "../loadout-picker";
import { isMedic } from "../medic";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { brokenWalls, repairRules } from "../repair";
import { sapperRules, wireInReach } from "../sapper";
import { spiesFull, spyRules } from "../spy";
import { soldierHealth } from "../weapon-stats";
import { outline } from "./hold-view";

export const classViewRules = {
  /** How near the enemy's wire is outlined for an engineer, and how many lengths of it (metres). */
  wire: 18,
  lengths: 5,
  /** How near a broken sandbag wall is outlined where it stood. */
  wall: 12,
  /** How near a hurt friend gets a medic's cross. */
  patient: 30,
  /** The line about a class comes with his first lives in it, this many, and stays this long (ms). */
  lives: 2,
  lineMs: 7000,
};

/** The enemy's uncut wire near him, nearest first. */
export function wireToCut(g: Pick<Game, "map">, p: Soldier): WireSegment[] {
  const cut = g.map.destruction?.wire,
    { wire, lengths } = classViewRules;
  return (g.map.wireBelts ?? [])
    .filter((b) => b.team !== p.team && !cut?.[b.id] && Math.abs(b.x - p.x) < wire + b.w && Math.abs(b.z - p.z) < wire + b.d)
    .map((b) => ({
      b,
      far: Math.hypot(Math.max(0, Math.abs(b.x - p.x) - b.w / 2), Math.max(0, Math.abs(b.z - p.z) - b.d / 2)),
    }))
    .filter(({ far }) => far < wire)
    .sort((a, b) => a.far - b.far)
    .slice(0, lengths)
    .map(({ b }) => b);
}
export const hurtFriends = (g: Pick<Game, "players">, p: Soldier) =>
  g.players.filter(
    (q) =>
      q !== p &&
      q.team === p.team &&
      q.hp > 0 &&
      q.tank === undefined &&
      (!!q.downed || q.hp < soldierHealth) &&
      dist(p, q) < classViewRules.patient,
  );

export class ClassView {
  private readonly svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
  private readonly paths = ["wire", "reach", "hurt"].map((name) => {
    const path = document.createElementNS("http://www.w3.org/2000/svg", "path");
    path.classList.add(name);
    return path;
  });
  constructor(parent: HTMLElement) {
    this.svg.classList.add("build-shape", "class-shape");
    this.svg.setAttribute("aria-hidden", "true");
    this.svg.append(...this.paths);
    this.svg.style.display = "none";
    parent.append(this.svg);
  }
  draw(renderer: Renderer, g: Game, show: boolean) {
    const p = g.localPlayer;
    const drawn = ["", "", ""];
    if (show && p.hp > 0 && !p.downed && p.tank === undefined && p.mountedGun === undefined && !p.aloft) {
      if (p.loadout === "sapper") {
        const near = wireInReach(g, p, sapperRules.reach);
        for (const b of wireToCut(g, p)) drawn[b === near ? 1 : 0] += outline(renderer, g, { ...b, kind: "wire", y: p.y });
        const reach = near ? undefined : brokenWalls(g, p, repairRules.reach)[0]?.wall;
        for (const { wall, site } of brokenWalls(g, p, classViewRules.wall).slice(0, classViewRules.lengths))
          drawn[wall === reach ? 1 : 0] += outline(renderer, g, { ...site, kind: "sandbags" });
      } else if (isMedic(p))
        for (const q of hurtFriends(g, p)) {
          const at = renderer.project({ x: q.x, y: q.y + (q.prone || q.downed ? 0.9 : 2.15), z: q.z });
          if (at.z <= 0) continue;
          const [x, y] = [at.x.toFixed(1), (at.y - 12).toFixed(1)];
          drawn[2] += `M${x},${y}m-3,-9h6v6h6v6h-6v6h-6v-6h-6v-6h6z`;
        }
    }
    this.svg.style.display = drawn.some(Boolean) ? "" : "none";
    this.paths.forEach((path, i) => {
      if (path.getAttribute("d") !== drawn[i]) path.setAttribute("d", drawn[i]);
    });
  }
}

/** Which lives get the line about their class: the first few in each, once a life. */
export class ClassLine {
  private game?: Game;
  private life = "";
  private lives = new Map<Loadout, number>();
  private until = 0;
  private refused = false;
  /** What to say now, if anything. */
  now(g: Game, now: number, keys: AbilityKeys, wanted?: Loadout): string {
    const p = g.localPlayer;
    if (g !== this.game) {
      this.game = g;
      this.life = "";
      this.until = 0;
    }
    if (p.hp <= 0 || p.downed || !p.loadout || g.phase !== "playing" || !masteryOffered(g.map)) return "";
    const life = `${p.deaths} ${p.loadout} ${p.mastery ?? ""}`;
    if (life !== this.life) {
      this.life = life;
      // The room has the last word on who is a spy (src/spy.ts): say why he is not one.
      this.refused = wanted === "spy" && p.loadout !== "spy" && !p.scavenged && !p.aloft && spiesFull(g, p);
      if (this.refused) {
        this.until = now + classViewRules.lineMs;
        return this.say(p.loadout, keys, p.mastery);
      }
      const had = this.lives.get(p.loadout) ?? 0;
      this.lives.set(p.loadout, had + 1);
      this.until = had < classViewRules.lives ? now + classViewRules.lineMs : 0;
    }
    return now < this.until ? this.say(p.loadout, keys, p.mastery) : "";
  }
  private say(loadout: Loadout, keys: AbilityKeys, mastery?: MasteryId) {
    return this.refused
      ? `YOUR SIDE HAS ${spyRules.aSide} SPIES ALREADY · YOU ARE A ${kitName(loadout).toUpperCase()}`
      : abilityLine(loadout, keys, mastery);
  }
}
