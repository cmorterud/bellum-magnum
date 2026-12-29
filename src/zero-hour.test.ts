import { verdunOffensiveMap } from "./verdun-map";
import { ypresMap } from "./ypres-map";
import { villageOffensiveMap } from "./village-map";

import { ctfMap } from "./ctf";
import { describe, expect, it, vi } from "vitest";
import { gallipoliMap } from "./gallipoli-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { groundHeight } from "./map";
import { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import type { Soldier } from "./sim-types";
import { idle } from "./command";
import { dominationMap, offensiveTicks, phaseSpawn } from "./offensive";
import { OffensiveNotices, offensiveBrief } from "./offensive-hud";
import { spawnLineDistance } from "./spawn-front";
import { BatteryPlan, batteryRules } from "./artillery-battery";
import {
  activeBarrage,
  attackLimit,
  attackSign,
  barrageBand,
  barrageShells,
  barrageTarget,
  upcomingBarrageShells,
  zeroHourBotCommand,
  zeroHourRules,
  spawnClearanceOf,
  shellInterval,
  hastenZeroHour,
} from "./zero-hour";
import { barrageProfileFor } from "./artillery";

vi.setConfig({ testTimeout: 120000 });

function match(map = springOffensiveMap, options: { zeroHour?: boolean; teamSize?: number } = {}) {
  const g = new Game(new WorldCollision(map), true, 3600, 1918, undefined, {
    map,
    humanPlayerIds: [],
    ambientArtillery: false,
    teamSize: options.teamSize ?? 6,
    zeroHour: options.zeroHour,
  });
  g.commandOverride = () => idle();
  return g;
}
const run = (g: Game, ticks: number) => {
  for (let i = 0; i < ticks && g.phase === "playing"; i++) g.step(idle());
};
const place = (g: Game, p: Soldier, x: number, z = 0) => {
  Object.assign(p, { x, z, vx: 0, vz: 0, protectedUntil: 0 });
  p.y = groundHeight(x, z, g.map);
};

describe("zero hour", () => {
  it("opens attack and defend with a bombardment, and starts the clock at the whistle", () => {
    const g = match();
    const z = g.offensive!.zeroHour!;
    expect(z.at).toBe(25 * 30);
    expect(z.barrages.map((b) => b.kind)).toEqual(["bombard", "creep"]);
    expect(g.offensive!.deadline).toBe(offensiveTicks(springOffensiveMap.offensive!, 0) + z.at);
    // The guns are busy until the barrage is fired.
    expect(g.artillery.readyAt.red).toBeGreaterThan(z.at);
    // Gallipoli has the bombardment but no creeping barrage.
    const gp = match(gallipoliMap);
    expect(gp.offensive!.zeroHour!.barrages.map((b) => b.kind)).toEqual(["bombard"]);
  });

  it("can be turned off, and plain domination has none", () => {
    expect(match(springOffensiveMap, { zeroHour: false }).offensive!.zeroHour).toBeUndefined();
    const g = match(springOffensiveMap, { zeroHour: false });
    expect(g.offensive!.deadline).toBe(offensiveTicks(springOffensiveMap.offensive!, 0));
  });

  it("drops every shell on the defender's side of no man's land and never on a spawn line", () => {
    const g = match();
    const o = g.offensive!,
      d = attackSign(o.attacker);
    for (const b of o.zeroHour!.barrages) {
      for (let k = 0; k < barrageShells(b); k++) {
        const t = barrageTarget(g, b, k);
        if (!t) continue;
        for (const team of ["blue", "red"] as const)
          expect(spawnLineDistance(g.map, team, t, phaseSpawn(g.map, 0, team))).toBeGreaterThanOrEqual(zeroHourRules.spawnClearance);
        // Well ahead of the attacker's jump-off line.
        expect(t.x * d).toBeGreaterThan(phaseSpawn(g.map, 0, o.attacker).x * d + 15);
      }
    }
  });

  it("whistles all along the line at zero hour and fires the bombardment before it", () => {
    const g = match();
    let impacts = 0,
      whistle: Extract<(typeof g.events)[number], { type: "zeroHour"; phase: "whistle" }> | undefined;
    for (let i = 0; i < 25 * 30 + 2; i++) {
      g.step(idle());
      for (const e of g.events) {
        if (e.type === "artilleryImpact") impacts++;
        if (e.type === "zeroHour" && e.phase === "whistle") whistle = e;
      }
    }
    expect(impacts).toBeGreaterThan(40);
    expect(whistle?.team).toBe("red");
    expect(whistle!.at.length).toBeGreaterThan(1);
    // From one end of the line to the other.
    const zs = whistle!.at.map((a) => a.z);
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(40);
  });

  it("comes forward when the intro is skipped, with every barrage and clock timed from it", () => {
    const g = match(ypresMap),
      plain = match(ypresMap);
    const z = g.offensive!.zeroHour!,
      was = plain.offensive!.zeroHour!;
    run(g, 60);
    g.shortenStandTo(90);
    expect(z.at).toBe(150);
    const cut = was.at - z.at;
    expect(z.barrages.map((b) => b.end)).toEqual(was.barrages.map((b) => b.end - cut));
    expect(z.barrages.slice(1).map((b) => b.start)).toEqual(was.barrages.slice(1).map((b) => b.start - cut));
    expect(g.offensive!.deadline).toBe(plain.offensive!.deadline - cut);
    expect(g.duration).toBe(plain.duration - cut);
    expect(g.artillery.readyAt.red).toBe(plain.artillery.readyAt.red - cut);
    expect(g.mine!.at).toBe(plain.mine!.at - cut);
    // Never put back, and nothing to bring forward once the whistle has gone.
    hastenZeroHour(g, 600);
    expect(z.at).toBe(150);
    run(g, 95);
    expect(z.whistled).toBe(true);
    hastenZeroHour(g, 0);
    expect(z.at).toBe(150);
  });

  it("walks every creep at a pace the attack can follow without long waits", () => {
    for (const map of [springOffensiveMap, ypresMap, verdunOffensiveMap, villageOffensiveMap]) {
      const g = match(map),
        d = attackSign(g.offensive!.attacker);
      const creep = g.offensive!.zeroHour!.barrages.find((b) => b.kind === "creep")!;
      const spawn = phaseSpawn(map, 0, g.offensive!.attacker).x * d;
      for (const i of g.offensive!.phases[0]) {
        // When the guns let the attack onto the flag's ring, against the ground to cover.
        const ring = g.sectors[i].x * d - 6;
        let t = creep.start;
        while (t < creep.end && barrageBand(creep, t).near - zeroHourRules.followGap < ring) t++;
        expect((t - creep.start) / 30, `${map.id} ${g.sectors[i].id}`).toBeLessThanOrEqual((ring - spawn) / 2.4);
      }
    }
  });

  it("holds attacking bots at their jump-off line until the whistle", () => {
    const g = match();
    const o = g.offensive!,
      d = attackSign(o.attacker);
    const p = g.players.find((q) => q.team === o.attacker)!;
    const limit = attackLimit(g)!;
    expect(limit).toBeCloseTo(phaseSpawn(g.map, 0, o.attacker).x * d + zeroHourRules.jumpOff);
    place(g, p, (limit - 0.2) * d);
    const forward = zeroHourBotCommand(g, p, { ...idle(), x: d, z: 0.1, sprint: true, whistle: true });
    expect(forward.x).toBe(0);
    expect(forward.whistle).toBe(false);
    expect(p.mode).toBe("Waiting for zero hour");
    // Defenders are not held.
    const q = g.players.find((s) => s.team === o.defender)!;
    expect(zeroHourBotCommand(g, q, { ...idle(), x: -d }).x).toBe(-d);
  });

  it("walks the creeping barrage forward in lifts and keeps attacking bots behind it", () => {
    const g = match();
    const o = g.offensive!,
      z = o.zeroHour!,
      d = attackSign(o.attacker);
    const creep = z.barrages.find((b) => b.kind === "creep")!;
    const first = barrageBand(creep, creep.start),
      later = barrageBand(creep, creep.start + creep.liftTicks * 2);
    expect(later.near - first.near).toBe(creep.liftMetres * 2);
    expect(barrageBand(creep, creep.end).near).toBe(creep.to);
    // Its last line stands past the first phase's flags.
    const flags = springOffensiveMap.offensive!.phases[0].flags.map((id) => g.sectors.find((s) => s.id === id)!.x * d);
    expect(creep.to).toBeGreaterThan(Math.max(...flags));
    run(g, z.at + creep.liftTicks * 2 + 1);
    const limit = attackLimit(g)!;
    expect(limit).toBe(barrageBand(creep, g.tick).near - zeroHourRules.followGap);
    const p = g.players.find((q) => q.team === o.attacker && q.hp > 0)!;
    place(g, p, (limit + 5) * d);
    expect(zeroHourBotCommand(g, p, { ...idle(), x: d }).x).toBe(-d);
    place(g, p, (limit - 10) * d);
    expect(zeroHourBotCommand(g, p, { ...idle(), x: d }).x).toBe(d);
  });

  it("kills anyone under it, its own side included, but its own side does not run from it", () => {
    const g = match();
    const o = g.offensive!,
      z = o.zeroHour!,
      d = attackSign(o.attacker);
    const creep = z.barrages.find((b) => b.kind === "creep")!;
    run(g, z.at + 2);
    const band = barrageBand(creep, g.tick);
    const attacker = g.players.find((q) => q.team === o.attacker && q.hp > 0)!;
    // Stand in the open in the middle of the band for the rest of the barrage.
    let hurt = false;
    for (let i = 0; i < creep.liftTicks - 4 && !hurt; i++) {
      place(g, attacker, ((band.near + band.far) / 2) * d, (i % 9) * 8 - 32);
      attacker.hp = 100;
      g.step(idle());
      hurt = attacker.hp < 100;
    }
    expect(hurt).toBe(true);
  });

  it("lifts onto the next line when a phase falls, starting ahead of the leading attackers", () => {
    // Phases that fall whole: with lanes there is no one line to lift onto.
    const g = match({ ...springOffensiveMap, offensive: { ...springOffensiveMap.offensive!, lanes: undefined } });
    // With a lull the guns wait for it to end instead (src/lull.test.ts).
    g.lulls = false;
    const o = g.offensive!,
      z = o.zeroHour!,
      d = attackSign(o.attacker);
    run(g, z.at + 5);
    const lead = g.players.filter((p) => p.team === o.attacker && p.hp > 0)[0];
    // Just past the forward zone's redoubts, short of the battle zone.
    const leadAt = -20;
    place(g, lead, leadAt * d);
    for (const i of o.phases[0]) {
      g.sectors[i].owner = o.attacker;
      g.sectors[i].control = d < 0 ? -1 : 1;
    }
    g.step(idle());
    expect(o.phase).toBe(1);
    const lift = z.barrages.find((b) => b.phase === 1)!;
    expect(lift.kind).toBe("creep");
    expect(lift.start).toBe(g.tick + zeroHourRules.liftDelay);
    expect(lift.from).toBeGreaterThanOrEqual(leadAt + zeroHourRules.followGap);
    // Attackers wait for it to form before going on.
    expect(attackLimit(g)!).toBeLessThanOrEqual(lift.from - zeroHourRules.followGap);
    expect(activeBarrage(g)?.firing).toBe(false);
    expect(g.events.some((e) => e.type === "zeroHour" && e.phase === "barrage")).toBe(true);
  });

  it("lets the batteries fire each barrage shell before it hands off", () => {
    const g = match();
    run(g, 60);
    const ahead = upcomingBarrageShells(g, batteryRules.maxFlightTicks + 2);
    expect(ahead.length).toBeGreaterThan(3);
    const plan = new BatteryPlan();
    const shots = plan.update(g).filter((s) => s.key.startsWith("z"));
    expect(shots.length).toBe(ahead.length);
    for (const shot of shots) expect(shot.fireTick).toBeLessThan(shot.handoffTick);
  });

  it("tells each side what is happening", () => {
    const g = match();
    const notices = new OffensiveNotices();
    notices.tick(g, 0);
    // Soldier 0 is Blue, the defender here.
    expect(notices.text(0)).toMatch(/^TAKE COVER · SHELLING ENDS IN 0:25$/);
    expect(offensiveBrief(springOffensiveMap)[1]).toMatch(/until the shelling stops/);
  });

  it("gets the attack across: bots follow the barrage onto the first line", () => {
    const g = new Game(
      new WorldCollision(springOffensiveMap),
      true,
      3600,
      21,
      { difficulty: "regular" },
      { map: springOffensiveMap, humanPlayerIds: [], ambientArtillery: false, teamSize: 12 },
    );
    const o = g.offensive!,
      d = attackSign(o.attacker),
      z = o.zeroHour!;
    const front = () => Math.max(...g.players.filter((p) => p.team === o.attacker && p.hp > 0).map((p) => p.x * d));
    while (g.tick < z.at - 1) g.step(botCommand(g, g.players[0]));
    const waiting = front();
    expect(waiting).toBeLessThanOrEqual(phaseSpawn(g.map, 0, o.attacker).x * d + zeroHourRules.jumpOff + 2.5);
    while (g.tick < z.at + 40 * 30) g.step(botCommand(g, g.players[0]));
    expect(front()).toBeGreaterThan(waiting + 25);
  });
});

describe("zero hour at Ypres and Verdun", () => {
  for (const map of [ypresMap, verdunOffensiveMap]) {
    it(`${map.id}: opens with a bombardment that has ground to fall on, then a creeping barrage`, () => {
      const g = match(map);
      const o = g.offensive!,
        z = o.zeroHour!,
        d = attackSign(o.attacker);
      expect(z.barrages.map((b) => b.kind).slice(0, 2)).toEqual(["bombard", "creep"]);
      const [bombard, creep] = z.barrages;
      const shells = (b: typeof bombard) =>
        Array.from({ length: barrageShells(b) }, (_, k) => barrageTarget(g, b, k)).filter((t) => t !== null);
      const fallen = shells(bombard);
      // Most of the bombardment is fired, all of it on the first line's flags.
      expect(fallen.length).toBeGreaterThan(barrageShells(bombard) * 0.5);
      const flags = o.phases[0].map((i) => g.sectors[i].x * d);
      for (const t of fallen) expect(t.x * d).toBeGreaterThanOrEqual(Math.min(...flags) - 5);
      // Ypres trenches sit close together, so some creep shells are held back for the trench garrisons.
      expect(shells(creep).length).toBeGreaterThan(barrageShells(creep) * 0.4);
      // The creep walks from in front of the jump-off line onto the first line.
      expect(creep.to).toBeGreaterThan(creep.from + 30);
      expect(creep.to).toBeGreaterThanOrEqual(Math.min(...flags) - zeroHourRules.depth - 4);
      for (const t of [...fallen, ...shells(creep)])
        for (const team of ["blue", "red"] as const)
          expect(spawnLineDistance(g.map, team, t, phaseSpawn(g.map, 0, team))).toBeGreaterThanOrEqual(spawnClearanceOf(g.map));
    });
  }

  it("leaves domination and capture the flag without a barrage", () => {
    for (const map of [ypresMap, verdunOffensiveMap])
      for (const plain of [dominationMap(map), ctfMap(map)]) {
        const g = match(plain);
        expect(g.offensive).toBeUndefined();
      }
  });
});

describe("the box barrage at Ypres", () => {
  it("goes down either side of the flag under attack once the creep stands on the line, never in its lane", () => {
    const g = match(ypresMap);
    const z = g.offensive!.zeroHour!,
      [, creep, box] = z.barrages;
    expect(box.kind).toBe("box");
    expect(box.start).toBe(creep.end - zeroHourRules.holdTicks);
    expect(box.end - box.start).toBe(ypresMap.offensive!.zeroHour!.box! * 30);
    const flag = g.sectors[g.offensive!.phases[0][0]];
    const shells = Array.from({ length: barrageShells(box) }, (_, k) => barrageTarget(g, box, k)).filter((t) => t !== null);
    expect(shells.length).toBeGreaterThan(barrageShells(box) * 0.25);
    for (const t of shells) expect(Math.abs(t.z - flag.z)).toBeGreaterThanOrEqual(zeroHourRules.boxLane);
    expect(shells.some((t) => t.z < flag.z) && shells.some((t) => t.z > flag.z)).toBe(true);
  });

  it("shells the next line at the end of the quiet, then boxes it", () => {
    const g = match(ypresMap);
    const o = g.offensive!,
      z = o.zeroHour!;
    for (const b of z.barrages) b.fired = barrageShells(b);
    g.tick = z.at + 10;
    z.whistled = true;
    const next = () => {
      const phase = o.phase;
      for (const i of o.phases[phase]) g.sectors[i].owner = o.attacker;
      run(g, 2);
      expect(o.phase).toBe(phase + 1);
      return z.barrages.filter((b) => b.phase === phase + 1).map((b) => b.kind);
    };
    // The crater, then Vampir on the front trench, Potsdam along it, and Beck House on the line behind.
    expect(next()).toEqual(["bombard", "box"]);
    const [guns, box] = z.barrages.slice(-2);
    expect(guns.end).toBe(o.lull!.until);
    expect(box.start).toBeGreaterThanOrEqual(guns.end);
    // Without the quiet the second bay is boxed at once, and a creep walks onto the strongpoints.
    g.lulls = false;
    expect(next()).toEqual(["box"]);
    expect(next()).toEqual(["creep", "box"]);
  });
});

describe("Gallipoli's bombardment at every phase", () => {
  it("shells each later phase's flags while the attack forms up, then whistles when the guns lift", () => {
    const g = match(gallipoliMap);
    const o = g.offensive!,
      z = o.zeroHour!,
      d = attackSign(o.attacker);
    for (const b of z.barrages) b.fired = barrageShells(b);
    g.tick = z.at + 10;
    z.whistled = true;
    for (const i of o.phases[0]) g.sectors[i].owner = o.attacker;
    run(g, 2);
    expect(o.phase).toBe(1);
    const b = z.barrages.find((q) => q.phase === 1)!;
    expect(b.kind).toBe("bombard");
    expect(b.end - b.start).toBe(gallipoliMap.offensive!.zeroHour!.phaseBombard! * 30);
    // It ends with the quiet, through which the attack forms its own line (src/ai/wave.ts).
    expect(b.end).toBe(o.lull!.until);
    expect(attackLimit(g)).toBeNull();
    // Every shell falls on the lane of one of the phase's flags.
    const flags = o.phases[1].map((i) => g.sectors[i]);
    for (let k = 0; k < barrageShells(b); k++) {
      const t = barrageTarget(g, b, k);
      if (!t) continue;
      expect(t.x * d).toBeGreaterThanOrEqual(b.from);
      expect(Math.min(...flags.map((f) => Math.abs(f.z - t.z)))).toBeLessThanOrEqual(zeroHourRules.bombardLane + 0.01);
    }
    g.events.length = 0;
    let whistles = 0;
    for (let t = g.tick; t <= b.end + 1; t++) {
      g.step(idle());
      whistles += g.events.filter((e) => e.type === "zeroHour" && e.phase === "whistle").length;
    }
    expect(whistles).toBe(1);
    expect(attackLimit(g)).toBeNull();
  });
});

// Defending Ypres under the full weight of the guns was overwhelming
// (Cody, 2026-12-13): its barrage fires 60% of the shells, each lighter.
describe("Ypres barrage weight", () => {
  it("spaces Ypres barrage shells out and lightens them, other maps keep the full weight", () => {
    expect(shellInterval(ypresMap, zeroHourRules.bombardInterval)).toBe(20);
    expect(shellInterval(ypresMap, zeroHourRules.creepInterval)).toBe(30);
    expect(shellInterval(verdunOffensiveMap, zeroHourRules.creepInterval)).toBe(zeroHourRules.creepInterval);
    expect(barrageProfileFor(ypresMap).damage).toBe(180);
    expect(barrageProfileFor(verdunOffensiveMap).damage).toBe(240);
    const g = new Game(new WorldCollision(ypresMap), true, 5000, 1, undefined, { map: ypresMap });
    for (const b of g.offensive!.zeroHour!.barrages)
      expect(b.interval).toBe(
        shellInterval(
          ypresMap,
          b.kind === "creep" ? zeroHourRules.creepInterval : b.kind === "box" ? zeroHourRules.boxInterval : zeroHourRules.bombardInterval,
        ),
      );
  });
});
