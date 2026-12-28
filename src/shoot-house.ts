// The Training Grounds' timed course: one man, a trench broom and three bombs
// through the shoot house (src/shoot-house-map.ts), against the clock. The
// clock starts as he takes the rope and stops at the bell; figures he left
// standing and stretcher bearers he shot are added on. Nothing here touches the
// page: src/app/shoot-house-page.ts draws the clock and the result.
import { foundWeapon } from "./close-quarters";
import { idle, type Command } from "./command";
import type { V3, Vec } from "./engine/vec";
import { equipLoadout, type WeaponState } from "./loadouts";
import { dist, groundHeight } from "./map";
import {
  houseBell,
  houseBench,
  houseEnemies,
  houseFigures,
  houseGantry,
  housePit,
  housePositions,
  houseRope,
  houseStart,
  houseTower,
  ropeAt,
} from "./shoot-house-map";
import type { Event, Soldier } from "./sim-types";
import type { Game } from "./simulation";
import { strawDummyHp } from "./straw-dummy";
import { ticksPerSecond } from "./weapon-heat";
import { layWeapon } from "./weapon-drops";
import { soldierHealth } from "./weapon-stats";

/** Soldiers a side: enough of the enemy's to stand in for every figure of three positions together. */
export const houseTeamSize = 12;
export const houseRules = {
  missed: 2 * ticksPerSecond,
  friend: 5 * ticksPerSecond,
  // A bomb fells the figures this near it.
  bomb: 3.6,
  fuse: 48,
  // How long the bell rings before the result.
  settle: 48,
  sayTicks: 2.6 * ticksPerSecond,
};
const sergeant = 1;
/** Men off duty who came to watch the finish. */
const onlookers: readonly (Vec & { id: number })[] = [
  { id: 2, x: -16.5, z: -66.6 },
  { id: 3, x: -18.4, z: -66.1 },
  { id: 4, x: -17.2, z: -74.6 },
];
export type HouseSound = "raise" | "fell" | "whistle" | "position" | "wrong" | "bell";

export interface HouseResult {
  /** The time that counts, penalties and all. */
  ticks: number;
  /** Time on the course alone. */
  run: number;
  /** Running time as each position was left; the last holds the penalties too. */
  splits: number[];
  hits: number;
  missed: number;
  friends: number;
  shots: number;
}

export class ShootHouse {
  state: "ready" | "rope" | "running" | "finished" = "ready";
  /** The position he is in: 0 on the tower, 8 in the dash to the bell. */
  position = 0;
  result?: HouseResult;
  /** The result has stood long enough: the page may show the card. */
  done = false;
  sounds: HouseSound[] = [];
  /** Set when he has been stood somewhere else: the page turns its view to match. */
  released = false;
  readonly felled = new Set<number>();
  private startedAt = 0;
  private endedAt = 0;
  private splits: number[] = [];
  private shots = 0;
  private friends = 0;
  private said?: { text: string; until: number; bad?: boolean };
  /** The figure each of the enemy's soldiers stands in for. */
  private cast = new Map<number, number>();
  private waiting: { figure: number; at: number }[] = [];

  begin(g: Game) {
    const p = g.players[0];
    this.state = "ready";
    this.position = 0;
    this.result = undefined;
    this.done = false;
    this.released = true;
    this.felled.clear();
    this.splits = [];
    this.shots = this.friends = 0;
    this.said = undefined;
    this.cast.clear();
    this.waiting = [];
    for (const q of g.players.slice(1)) {
      q.hp = 0;
      q.respawnAt = Infinity;
      q.command = idle();
      delete q.unarmed;
      delete q.strawDummy;
      delete q.figureTarget;
    }
    Object.assign(g.sectors[0], { x: 40, z: -85, owner: null, control: 0, contested: false });
    g.artillery.readyAt.blue = g.artillery.readyAt.red = Number.MAX_SAFE_INTEGER;
    for (const kit of g.flames.kits) {
      kit.at = null;
      kit.readyAt = Infinity;
    }
    g.tanks.fillAt.blue = Infinity;
    p.faction = "british";
    equipLoadout(p, "rifleman", "service");
    const broom = foundWeapon("smg");
    const rifle = { ...p.inventory!.primary };
    p.inventory!.primary = broom;
    Object.assign(p, { weapon: broom.kind, weaponId: broom.id, ammo: broom.ammo, reserve: broom.reserve, nextShot: 0, lastShotAt: -1000 });
    p.grenades = 3;
    p.smokes = p.rifleGrenades = 0;
    p.hp = soldierHealth;
    put(p, houseStart, houseStart.yaw, houseTower.floor);
    p.protectedUntil = Infinity;
    g.weaponDrops.list = [];
    g.grenades = g.grenades.filter((b) => b.actor !== 0);
    const lay = (weapon: WeaponState, dx: number) =>
      layWeapon(g, weapon, { x: houseBench.x + dx, y: houseTower.floor + houseBench.h, z: houseBench.z }, Math.PI / 2, {
        team: p.team,
        faction: "british",
      });
    lay(foundWeapon("shotgun"), -0.7);
    lay(rifle, 0.65);
    this.stand(g, sergeant, { x: houseGantry.x1 - 0.8, z: houseGantry.z }, houseGantry.floor);
    for (const o of onlookers) this.stand(g, o.id, o);
    g.commandOverride = (_, q) => this.command(g, q);
  }

  private stand(g: Game, id: number, at: Vec, y = groundHeight(at.x, at.z, g.map)) {
    const q = g.players[id],
      p = g.players[0];
    q.hp = soldierHealth;
    q.faction = "british";
    q.downed = null;
    equipLoadout(q, "rifleman", "service");
    put(q, at, Math.atan2(p.x - at.x, at.z - p.z), y);
    q.protectedUntil = Infinity;
  }

  command(g: Game, q: Soldier): Command {
    const p = g.players[0];
    if (q.figureTarget || q.hp <= 0 || q.team !== p.team) return { ...idle(), yaw: q.yaw };
    const to = Math.atan2(p.x - q.x, q.z - p.z),
      turn = Math.atan2(Math.sin(to - q.yaw), Math.cos(to - q.yaw)),
      c = { ...idle(), yaw: q.yaw + Math.max(-0.14, Math.min(0.14, turn)) };
    if (q.id !== sergeant || this.state === "ready") return c;
    // He keeps level with the man below, along his gantry.
    const want = Math.max(houseGantry.x0 + 0.8, Math.min(houseGantry.x1 - 0.8, p.x)),
      gap = want - q.x;
    if (Math.abs(gap) > 0.8) {
      c.x = Math.sign(gap);
      c.sprint = Math.abs(gap) > 5;
      c.yaw =
        q.yaw + Math.max(-0.3, Math.min(0.3, Math.atan2(Math.sin((Math.PI / 2) * c.x - q.yaw), Math.cos((Math.PI / 2) * c.x - q.yaw))));
    }
    c.z = Math.max(-0.3, Math.min(0.3, houseGantry.z - q.z));
    return c;
  }

  // --- Figures ---------------------------------------------------------------
  /** The next of the enemy's soldiers in turn: whoever he stood in for is three positions back. */
  private raise(g: Game, n: number) {
    const f = houseFigures[n],
      q = g.players[g.teamSize + (n % g.teamSize)],
      p = g.players[0],
      yaw = Math.atan2(p.x - f.x, f.z - p.z);
    q.hp = strawDummyHp;
    q.protectedUntil = 0;
    put(q, f, yaw, f.y ?? groundHeight(f.x, f.z, g.map));
    q.figureTarget = { up: true, at: g.tick, ...(f.friend ? { friend: true } : {}) };
    this.cast.set(q.id, n);
    this.sounds.push("raise");
  }
  private fell(g: Game, q: Soldier) {
    const n = this.cast.get(q.id);
    if (n === undefined || !q.figureTarget?.up) return;
    const friend = !!houseFigures[n].friend;
    q.hp = 0;
    q.respawnAt = Infinity;
    q.figureTarget = { up: false, at: g.tick, ...(friend ? { friend } : {}) };
    this.felled.add(n);
    if (friend) {
      this.friends++;
      this.say(g, "That was a stretcher bearer!", true);
      this.sounds.push("wrong");
    } else this.sounds.push("fell");
  }
  /** Figures up or still to come at a position. */
  left(position = this.position) {
    return houseFigures.filter((f, n) => f.at === position && !f.friend && !this.felled.has(n)).length;
  }
  get hits() {
    return [...this.felled].filter((n) => !houseFigures[n].friend).length;
  }

  /** The running time as he left position n. */
  splitAt(n: number): number | undefined {
    return this.splits[n - 1];
  }
  private say(g: Game, text: string, bad = false) {
    this.said = { text, until: g.tick + houseRules.sayTicks, bad };
  }
  line(g: Game) {
    return this.said && g.tick < this.said.until ? this.said : undefined;
  }

  // --- The run ---------------------------------------------------------------
  time(g: Game) {
    if (this.state === "ready") return 0;
    return Math.round((this.state === "finished" ? this.endedAt : g.tick) - this.startedAt);
  }
  private open(g: Game, position: number) {
    if (position > 1) this.splits.push(this.time(g));
    const left = this.left();
    this.position = position;
    houseFigures.forEach((f, n) => {
      if (f.at === position) this.waiting.push({ figure: n, at: g.tick + f.wait });
    });
    const { call } = housePositions[position - 1];
    this.say(g, position > 1 && left ? `${left} left standing! ${call}` : call, position > 1 && left > 0);
    this.sounds.push(position === 1 ? "whistle" : "position");
  }

  /** Stands him in a later position with the ones before it cleared, for reviews and tests. */
  jump(g: Game, position: number) {
    if (!position) return;
    this.state = "running";
    g.players[0].protectedUntil = 0;
    houseFigures.forEach((f, n) => {
      if (f.at < position && !f.friend) this.felled.add(n);
    });
    this.startedAt = g.tick - (position - 1) * 5 * ticksPerSecond;
    this.splits = Array.from({ length: Math.max(0, position - 2) }, (_, i) => (i + 1) * 5 * ticksPerSecond);
    this.position = position - 1;
    const { opens } = housePositions[position - 1];
    put(g.players[0], { x: (opens.x0 + opens.x1) / 2, z: (opens.z0 + opens.z1) / 2 }, -Math.PI / 2, 0);
    this.open(g, position);
  }

  observe(g: Game, _input: Command, events: readonly Event[] = g.events) {
    const p = g.players[0];
    for (const e of events) {
      if (e.type === "respawn" && e.actor === 0) {
        this.begin(g);
        return;
      }
      if (this.state === "finished") continue;
      if (e.type === "fire" && e.actor === 0 && this.state !== "ready") this.shots++;
      if (e.type === "impact" && e.actor === 0 && e.hit && e.target !== null) this.fell(g, g.players[e.target]);
      if (e.type === "melee" && e.actor === 0 && e.phase === "strike" && e.target !== null) this.fell(g, g.players[e.target]);
      if (e.type === "grenadeExplosion" && e.actor === 0) this.bombed(g, e.at);
    }
    if (p.hp <= 0) p.respawnAt = Math.min(p.respawnAt, g.tick + 45);
    this.keep(g);
    this.bombs(g);
    if (p.hp <= 0) return;
    if (this.state === "finished") {
      if (g.tick - this.endedAt >= houseRules.settle) this.done = true;
      return;
    }
    if (this.state === "ready") {
      // Off the open side of the tower: he has the rope.
      if (p.x < houseRope.grab) {
        this.state = "rope";
        this.startedAt = g.tick;
        p.protectedUntil = 0;
        this.open(g, 1);
      } else return;
    }
    if (this.state === "rope") {
      const at = ropeAt(g.tick - this.startedAt);
      // Hand over hand from where he took hold.
      const k = Math.min(1, (g.tick - this.startedAt) / 7);
      Object.assign(p, {
        x: p.x + (at.x - p.x) * k,
        z: p.z + (at.z - p.z) * k,
        y: at.y,
        vx: 0,
        vz: 0,
        fall: null,
        hop: null,
        mantle: null,
        crouched: false,
        prone: false,
      });
      p.dash = undefined;
      if (at.down) this.state = "running";
    }
    for (const w of this.waiting) if (w.at <= g.tick) this.raise(g, w.figure);
    this.waiting = this.waiting.filter((w) => w.at > g.tick);
    const next = housePositions[this.position];
    if (this.state === "running" && next && inside(p, next.opens)) this.open(g, this.position + 1);
    if (this.position === housePositions.length && (dist(p, houseBell) < houseBell.radius || p.x < houseBell.x)) this.finish(g);
  }
  /** Practice bombs: a short fuse, and the net behind the gun pit drops them in. */
  private bombs(g: Game) {
    for (const b of g.grenades) {
      if (b.actor !== 0) continue;
      b.explodeAt = Math.min(b.explodeAt, b.bornAt + houseRules.fuse);
      if (overPit(b, 0.5) && b.y < 2.4) {
        const kept = 0.55 ** g.stepTicks;
        b.vx *= kept;
        b.vz *= kept;
      }
    }
  }
  private bombed(g: Game, at: V3) {
    for (const id of this.cast.keys()) {
      const q = g.players[id],
        reach = dist(q, at);
      if (reach > houseRules.bomb) continue;
      // Planks and brick between them save a figure; the pit's own bags don't.
      const open = g.collision.ray({ x: at.x, y: at.y + 0.5, z: at.z }, { x: q.x, y: q.y + 1.2, z: q.z }) >= 1;
      if (open || (overPit(q, 0) && overPit(at, 0.8))) this.fell(g, q);
    }
  }
  private finish(g: Game) {
    this.endedAt = g.tick;
    this.state = "finished";
    this.waiting = [];
    const run = this.time(g),
      missed = houseEnemies - this.hits,
      ticks = run + missed * houseRules.missed + this.friends * houseRules.friend;
    this.result = { ticks, run, splits: [...this.splits, ticks], hits: this.hits, missed, friends: this.friends, shots: this.shots };
    this.sounds.push("bell");
    this.say(g, missed || this.friends ? "Time! Now let's see what you left behind." : "Time! Not a figure left standing.", missed > 0);
  }
  /** Figures stand where they are put, whatever hits them, and a man comes to no harm but from his own bombs. */
  private keep(g: Game) {
    for (const [id, n] of this.cast) {
      const q = g.players[id];
      if (!q.figureTarget?.up) continue;
      const f = houseFigures[n];
      Object.assign(q, { x: f.x, z: f.z, vx: 0, vz: 0, hp: strawDummyHp, staggerUntil: 0, lastHit: null, fall: null });
      if (f.y !== undefined) q.y = f.y;
      q.downed = undefined;
    }
  }

  /** Where the marker points: the rope, the pit to bomb, or the bell. */
  marker(): { at: Vec & { y?: number }; label: string; height?: number; radius?: number } | undefined {
    if (this.state === "ready") return { at: { ...houseRope, y: houseTower.floor }, label: "Take the rope", height: 1.4 };
    if (this.position === 3 && this.left()) return { at: housePit, label: "Bomb the pit", height: 1.6 };
    if (this.position === housePositions.length && this.state === "running")
      return { at: houseBell, label: "The bell", height: 2.6, radius: houseBell.radius };
  }
}
const overPit = (p: Vec, over: number) =>
  Math.abs(p.x - housePit.x) < housePit.w / 2 + over && Math.abs(p.z - housePit.z) < housePit.d / 2 + over;
const inside = (p: Vec, r: { x0: number; x1: number; z0: number; z1: number }) => p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;
function put(p: Soldier, at: Vec, yaw: number, y: number) {
  Object.assign(p, {
    x: at.x,
    z: at.z,
    y,
    yaw,
    pitch: 0,
    vx: 0,
    vz: 0,
    path: [],
    target: -1,
    hop: null,
    mantle: null,
    fall: null,
    melee: null,
    crouched: false,
    prone: false,
    reloadAt: 0,
    throwAction: null,
    throwUntil: 0,
    command: { ...idle(), yaw },
  });
  p.dash = undefined;
}
