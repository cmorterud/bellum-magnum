// A scripted recruit who goes through Basic training as a player would, from
// what his page knows: the step the course is on and the field round him.
// Tests put two of them in a room; ?coopReview=play puts one at a page's keys.
import { idle, type Command } from "../command";
import { eyeHeightOf } from "../crouch";
import type { Vec } from "../engine/vec";
import { casualtyId, sergeantId } from "../basic-rules";
import { dist, groundHeight } from "../map";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { basicMarks } from "../training-map";

const { beam, wall, wire, range, grenades, chargeLine, sacks, observer, casualty, tank, trench } = basicMarks;
const roads: Record<string, Vec[]> = {
  crawl: [
    { x: -44, z: 53.6 },
    { x: -41.4, z: 52 },
    { x: wire.x, z: 52.4 },
  ],
  toRange: [{ x: -36, z: 70 }, { x: -33, z: 77 }, { x: -18, z: 78.5 }, { x: 0, z: 78 }, { x: 3.5, z: 75 }, range],
  lewis: [{ x: 9, z: 74.6 }],
  toBombs: [{ x: 3.5, z: 77.8 }, { x: 13, z: 78 }, { x: 27, z: 69 }, { x: 32, z: 59.6 }, { x: 42, z: 57.6 }, grenades],
  toLane: [{ x: 54, z: 57.4 }, { x: 61.5, z: 49 }, { x: 63.4, z: 37 }, { x: 58.6, z: 29.4 }, chargeLine],
  toGuns: [{ x: 48.2, z: 21 }, { x: 47, z: 27.6 }, { x: 31, z: 30 }, observer],
  bandage: [{ x: 28, z: 10 }, casualty],
  board: [
    { x: tank.spawn.x - 6, z: tank.spawn.z + 3.2 },
    { x: tank.spawn.x, z: tank.spawn.z + 2.6 },
  ],
  toTrench: [
    { x: 44, z: -12 },
    { x: 32, z: -12 },
    { x: 28, z: -20 },
    { x: 27, z: -32 },
    { x: trench.x - 1, z: trench.z },
  ],
};

export class DrillPilot {
  private step = "";
  private since = 0;
  private leg = 0;

  /** passed: he is through with this step and waits for the others. lead: he drives, calls the guns and bandages. */
  command(g: Game, p: Soldier, step: string, passed: boolean, lead: boolean): Command {
    if (step !== this.step) {
      this.step = step;
      this.since = g.tick;
      this.leg = 0;
    }
    const c: Command = { ...idle(), yaw: p.yaw, pitch: 0, crouch: p.crouched, prone: p.prone, firstPerson: true };
    if (p.hp <= 0) {
      this.leg = 0;
      return c;
    }
    // Within reach is good enough for the sergeant; he goes on to his own place in the row.
    if (!passed || /^to[A-Z]/.test(step)) Object.assign(c, this.play(g, p, step, lead));
    return c;
  }

  private look(g: Game, p: Soldier, at: Vec & { y?: number }): Partial<Command> {
    const y = at.y ?? groundHeight(at.x, at.z, g.map) + 1.15;
    return {
      yaw: Math.atan2(at.x - p.x, p.z - at.z),
      pitch: Math.max(-1.1, Math.atan2(y - p.y - eyeHeightOf(p), Math.hypot(at.x - p.x, at.z - p.z))),
    };
  }
  private toward(p: Soldier, at: Vec, more: Partial<Command> = {}): Partial<Command> {
    const d = Math.hypot(at.x - p.x, at.z - p.z) || 1;
    return {
      x: (at.x - p.x) / d,
      z: (at.z - p.z) / d,
      yaw: Math.atan2(at.x - p.x, p.z - at.z),
      pitch: 0,
      crouch: false,
      prone: false,
      ...more,
    };
  }
  /** The road's next point; at its end friends stand clear of each other. */
  private place(p: Soldier, road: readonly Vec[]) {
    const at = road[this.leg];
    if (road === roads.lewis) return { x: at.x + (p.id % 2 ? 0.7 : -0.7), z: at.z };
    return this.leg < road.length - 1 || road === roads.crawl || road === roads.board ? at : { x: at.x + p.id * 1.3, z: at.z };
  }
  /** Along this step's road; undefined at its end. */
  private follow(p: Soldier, step: string, near: number, more: Partial<Command> = {}) {
    const road = roads[step];
    while (this.leg < road.length && dist(p, this.place(p, road)) < (this.leg < road.length - 1 ? Math.max(near, 0.8) : near)) this.leg++;
    return this.leg < road.length ? this.toward(p, this.place(p, road), more) : undefined;
  }
  private shoot(g: Game, p: Soldier, more: Partial<Command> = {}): Partial<Command> {
    const up = g.players.filter((q) => q.figureTarget?.up).sort((a, b) => dist(a, p) - dist(b, p));
    // Friends take a figure each while there are two.
    const q = up[p.id % Math.max(1, up.length)];
    if (!p.ammo && !p.reloadAt) return { ...more, reload: true };
    if (!q) return { ...more, aim: true };
    const at = this.look(g, p, { x: q.x, y: q.y + 1.15, z: q.z }),
      off = Math.atan2(Math.sin(at.yaw! - p.yaw), Math.cos(at.yaw! - p.yaw));
    const ready = Math.abs(off) < 0.01 && Math.abs(at.pitch! - p.pitch) < 0.01 && g.tick % 12 < 1;
    return { ...more, ...at, aim: true, fire: ready && g.tick >= (p.nextShot ?? 0) && !p.reloadAt };
  }

  private play(g: Game, p: Soldier, step: string, lead: boolean): Partial<Command> {
    const age = g.tick - this.since,
      sergeant = g.players[sergeantId],
      now = (every: number, from = 0) => Math.floor(g.tick) % every === from;
    switch (step) {
      case "look":
        return this.look(g, p, sergeant);
      case "walk":
        return this.toward(p, sergeant);
      case "slide":
        // Friends go under one behind the other.
        if (age < 60 + p.id * 45) return {};
        if (!this.leg && dist(p, { x: -43.6, z: 70.4 }) > 0.5) return this.toward(p, { x: -43.6, z: 70.4 });
        this.leg = 1;
        return this.toward(p, { x: beam.x, z: 55 }, { sprint: true, crouch: p.z < 66 });
      case "climb": {
        const at = { x: wall.x + p.id * 1.2, z: 57 };
        if (!this.leg && dist(p, at) > 0.4) return this.toward(p, at);
        this.leg = 1;
        return this.toward(p, { x: p.x, z: 50 }, { mantle: true });
      }
      case "crawl":
        if (age < p.id * 60) return {};
        return this.follow(p, step, 0.3) ?? this.toward(p, { x: wire.x, z: 70 }, { prone: true });
      case "aim":
        return { ...this.look(g, p, { x: 0, z: 57 }), aim: true };
      case "shoot":
      case "madMinute":
        return this.shoot(g, p);
      case "reload":
        return { reload: !p.reloadAt };
      case "lewis":
        return this.follow(p, step, 0.5) ?? { interact: now(10) };
      case "burst":
        return this.shoot(g, p, { prone: true });
      case "grenade":
        return { ...this.look(g, p, { x: 48, z: 85 }), pitch: 0.35 + (Math.floor(age / 200) % 3) * 0.06, grenade: now(200, 20 + p.id * 9) };
      case "smoke":
        return { ...this.look(g, p, { x: 48, z: 77 }), pitch: 0.1, smoke: now(200, 20 + p.id * 9) };
      case "charge": {
        const line = { x: chargeLine.x + p.id * 1.3, z: chargeLine.z },
          sack = sacks[lead ? 2 : 4];
        if (!this.leg && dist(p, line) > 0.6) return this.toward(p, line);
        this.leg = 1;
        if (age < 90) return {};
        return this.toward(p, sack, { sprint: true, melee: Math.hypot(p.vx, p.vz) > 5.5 && dist(p, sack) < 6 });
      }
      case "glasses":
        return { observing: true };
      case "salvo":
        return lead && now(90) && g.artillery.readyAt.blue <= g.tick
          ? { observing: true, artillery: { x: 8, z: -1 } }
          : { observing: true };
      case "bandage":
        return this.follow(p, step, 1.6, { sprint: true }) ?? (lead ? { ...this.look(g, p, g.players[casualtyId]), interact: true } : {});
      case "dress":
        return { interact: age > 5 };
      case "board":
        if (!lead) return {};
        return this.follow(p, step, 0.6, { sprint: this.leg === 0 }) ?? { interact: now(10) };
      case "drive":
        return p.tank === undefined ? {} : { yaw: Math.PI / 2, drive: { throttle: 1, turn: 0 } };
      case "cannon": {
        const t = g.tanks.list.find((q) => q.id === p.tank);
        if (!t) return {};
        return {
          aim: true,
          yaw: Math.atan2(tank.target.x - t.x, t.z - tank.target.z),
          pitch: Math.atan2(1.2 - t.y - 4.4, Math.hypot(tank.target.x - t.x, tank.target.z - t.z)),
        };
      }
      case "climbOut":
        return { interact: p.tank !== undefined && now(10) };
      case "gas":
        return { gasMask: now(45) && !p.gasMask?.worn };
      case "zero":
        return { gasMask: now(45) && !g.gas.clouds.length && !!p.gasMask?.worn };
      case "over":
        if (!this.leg && Math.abs(p.z - trench.step) > 0.5 && p.y < -0.3 && age < 90)
          return this.toward(p, { x: trench.x - 1 + p.id * 1.4, z: trench.step });
        this.leg = 1;
        return this.toward(p, { x: p.x, z: -60 }, { mantle: now(12) });
      case "assault": {
        const flag = g.sectors[0],
          enemy = g.players.find((q) => q.team === "red" && q.hp > 0 && dist(p, q) < 30);
        if (dist(p, flag) > 3) return this.toward(p, flag, { sprint: true, mantle: now(40) });
        return enemy ? { ...this.look(g, p, { x: enemy.x, z: enemy.z, y: enemy.y + 1.2 }), aim: true, fire: now(45) } : {};
      }
      default:
        return this.follow(p, step, 0.6, { sprint: true }) ?? {};
    }
  }
}
