// What the player did in a battle, for the owner's private health page
// (docs/HEALTH.md, privacy/index.html): how he fought, what he found and used,
// and what came just before he left. Everything here reads the battle and
// changes none of it. src/app/battle-notes.ts feeds it.
import { artilleryReadiness } from "./artillery-prompt";
import { mountedGun } from "./emplacements";
import { wagonDeath } from "./rolling-stock";
import type { Event, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { classOf } from "./soldier-classes";
import type { BattleGear, BattleMoment, BattleNotes } from "./visit-events";

/** How often his own soldier is looked at, in ticks. */
const lookEvery = 6;
const mostMoments = 8,
  mostCauses = 5;
type Mount = "tank" | "car" | "gun" | "mortar" | "fieldGun";

export class BattleNotebook {
  /** The battle being noted. The next one has a game of its own. */
  private game?: Game;
  private id = 0;
  private from = 0;
  private lookedAt = 0;
  private at?: { x: number; z: number };
  private base = { kills: 0, deaths: 0, flags: 0 };
  private had = { kills: 0, flags: 0 };
  private shots = 0;
  private hits = 0;
  private calls = 0;
  private walked = 0;
  private readyTicks = 0;
  private kill = -1;
  private flag = -1;
  private by: Record<string, number> = {};
  private gear: BattleNotes["gear"] = {};
  private last: BattleMoment[] = [];
  private using?: Mount;
  private glasses = false;
  private took = 0;
  private told = "";
  private page: NonNullable<BattleNotes["page"]> = "open";

  /** `send` takes the text and the numbers of src/visit-events.ts battleNumbers. */
  constructor(
    private send: (text: string, n: number[]) => void,
    private seconds: () => number = () => Math.round(Date.now() / 1000),
  ) {}

  begin(g: Game) {
    // Another battle on the same page: he went on from the last one.
    this.tell(false, "closed");
    this.page = "open";
    const p = g.localPlayer;
    this.game = g;
    // Short enough for the Worker's largest number, and its own for 115 days.
    this.id = this.seconds() % 1e7;
    this.from = this.lookedAt = g.tick;
    this.at = undefined;
    // A place taken over in a running battle has a score already.
    this.base = { kills: p.kills, deaths: p.deaths, flags: p.captures };
    this.had = { kills: p.kills, flags: p.captures };
    this.shots = this.hits = this.calls = this.walked = this.readyTicks = 0;
    this.kill = this.flag = -1;
    this.by = {};
    this.gear = {};
    this.last = [];
    this.using = undefined;
    this.glasses = false;
    this.took = 0;
    this.told = "";
  }

  event(g: Game, e: Event) {
    if (!this.game) return;
    const me = g.localPlayerId;
    if (e.type === "fire" && e.actor === me) this.shots++;
    else if (e.type === "damage" && e.source === me && e.actor !== me && e.kind === "bullet") this.hits++;
    else if (e.type === "death" && e.actor === me) {
      const { report } = e;
      if (report?.kind === "redeploy") return this.used("redeploy");
      const cause = (report?.kind === "bullet" ? report.weapon : report?.weapon === wagonDeath ? "wagon" : report?.kind) || "unknown";
      this.note(g, "died", cause.slice(0, 24));
      const known = Object.keys(this.by).length < mostCauses || cause.slice(0, 24) in this.by ? cause.slice(0, 24) : "other";
      this.by[known] = (this.by[known] ?? 0) + 1;
    } else if (e.type === "respawn" && e.actor === me) this.note(g, "back");
    else if ((e.type === "artilleryCall" || (e.type === "gasStrike" && e.phase === "call")) && e.actor === me) {
      this.calls++;
      this.note(g, "called");
    } else if (e.type === "grenadeThrow" && e.actor === me) this.used("grenade");
    else if (e.type === "smokeThrow" && e.actor === me) this.used("smoke");
    else if (e.type === "melee" && e.phase === "strike" && e.actor === me && e.damage) this.used("blade");
    else if (e.type === "revived" && e.rescuer === me) this.used("rescue");
    else if (e.type === "flag" && e.action === "take" && e.actor === me) this.took++;
    else if (e.type === "end") {
      this.tell(true);
      this.game = undefined;
    }
  }

  /** Each frame of the battle. */
  look(g: Game, glasses: boolean) {
    if (!this.game || g.tick - this.lookedAt < lookEvery) return;
    const ticks = g.tick - this.lookedAt,
      p = g.localPlayer;
    this.lookedAt = g.tick;
    if (p.kills > this.had.kills) {
      if (this.kill < 0) this.kill = this.time(g);
      this.note(g, "kill");
    }
    if (p.captures > this.had.flags) {
      if (this.flag < 0) this.flag = this.time(g);
      this.note(g, "flag");
    }
    this.had = { kills: p.kills, flags: p.captures };
    const up = p.hp > 0 && !p.downed;
    if (up && this.at) {
      const metres = Math.hypot(p.x - this.at.x, p.z - this.at.z);
      // More than that is a new place to come back at.
      if (metres < 0.5 * ticks) this.walked += metres;
    }
    this.at = up ? { x: p.x, z: p.z } : undefined;
    if (up && artilleryReadiness(g, p).ready) this.readyTicks += ticks;
    const using = up ? mountOf(g, p) : undefined;
    if (using && using !== this.using) this.used(using);
    this.using = using;
    if (glasses && !this.glasses) this.used("glasses");
    this.glasses = glasses;
  }

  /**
   * What there is so far. Told again and again, so that a page that is closed or crashes leaves its last word; the reader takes the latest.
   * `page` holds until it is said anew: the database keeps whole seconds, so a minute told beside the goodbye must say the same.
   */
  tell(over = false, page = this.page) {
    this.page = page;
    const g = this.game;
    if (!g) return;
    const p = g.localPlayer,
      second = (ticks: number) => Math.round(ticks / 30);
    const notes: BattleNotes = {
      cls: classOf(p),
      ready: second(this.readyTicks),
      walked: Math.round(this.walked),
      kill: this.kill,
      flag: this.flag,
      by: this.by,
      gear: this.gear,
      last: this.last,
      now: over ? "over" : p.hp <= 0 ? "dead" : p.downed ? "down" : "up",
      page,
      ...(this.took ? { took: this.took } : {}),
    };
    const text = JSON.stringify(notes),
      { base } = this;
    const n = [
      this.id,
      this.time(g),
      this.shots,
      this.hits,
      Math.max(0, p.kills - base.kills),
      Math.max(0, p.deaths - base.deaths),
      Math.max(0, p.captures - base.flags),
      this.calls,
    ];
    const told = text + n.join();
    if (told === this.told) return;
    this.told = told;
    this.send(text, n);
  }

  private time = (g: Game) => Math.max(0, Math.round((g.tick - this.from) / 30));
  private used(what: BattleGear) {
    this.gear[what] = (this.gear[what] ?? 0) + 1;
  }
  private note(g: Game, what: BattleMoment[1], how?: string) {
    this.last.push(how ? [this.time(g), what, how] : [this.time(g), what]);
    if (this.last.length > mostMoments) this.last.shift();
  }
}

function mountOf(g: Game, p: Soldier): Mount | undefined {
  if (p.tank !== undefined) return "tank";
  if (p.sidecar !== undefined) return "car";
  const gun = mountedGun(g, p);
  return gun && (gun.field ? "fieldGun" : gun.mortar ? "mortar" : "gun");
}
