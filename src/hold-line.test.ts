import { describe, expect, it } from "vitest";
import { WorldCollision } from "./collision-world";
import { idle } from "./command";
import { holdLeft, holdMap, holdRules, holdSide, waveMen, wavesBeaten } from "./hold-line";
import { battlefields } from "./battlefields";
import { objectiveOpen } from "./offensive";
import type { Event, Team } from "./sim-types";
import { Game } from "./simulation";
import { springOffensiveMap } from "./spring-offensive-map";
import { soldierSnapshot } from "./coop/soldier-snapshot";

const map = holdMap(springOffensiveMap);
const side = holdSide(map)!;
function run(players = [0], still = true) {
  const g = new Game(new WorldCollision(map), true, 14400, 12345, undefined, {
    map,
    humanPlayerIds: players,
    humanTeam: side,
    ambientArtillery: false,
    wounds: false,
  });
  g.artillery.enabled = false;
  if (still) g.commandOverride = () => idle();
  return g;
}
const step = (g: Game, ticks: number, each?: () => void) => {
  const events: Event[] = [];
  for (let i = 0; i < ticks && g.phase === "playing"; i++) {
    g.stepPlayers(new Map());
    events.push(...g.events);
    each?.();
  }
  return events;
};
const toWave = (g: Game) => {
  g.hold!.until = g.tick + 1;
  return step(g, 1);
};
// How long a group takes to come up, one man after another.
const comeUp = holdRules.attackers * holdRules.stepTicks + 2;
const attack = (g: Game) => g.players.filter((p) => p.team !== side);
const kill = (g: Game, all = false) => {
  for (const p of attack(g))
    if (p.hp > 0 && (all || g.tick >= p.protectedUntil)) g.damage(p, 500, 0, side, { kind: "bullet", weapon: "SMLE" });
};

describe("Hold the Line", { timeout: 30_000 }, () => {
  it("lays one flag for each line, on every battlefield with an attack", () => {
    const fields = battlefields.filter((m) => m.offensive);
    expect(fields.length).toBeGreaterThanOrEqual(5);
    for (const field of fields) {
      const held = holdMap(field);
      expect(held.offensive!.phases.length).toBe(field.offensive!.phases.length);
      expect(held.offensive!.phases.every((p) => p.flags.length === 1)).toBe(true);
      expect(held.sectors.map((s) => s.id).sort()).toEqual(held.offensive!.phases.flatMap((p) => p.flags).sort());
      expect(holdSide(held)).not.toBe(held.offensive!.attacker);
      // The map itself still plays its own attack.
      expect(field.hold).toBeUndefined();
      // Ypres already goes one flag at a time.
      expect(field.sectors.length).toBeGreaterThanOrEqual(held.sectors.length);
    }
  });

  it("puts a small defence against a field that starts empty", () => {
    const g = run([0, 1]);
    expect(g.players.filter((p) => p.team === side)).toHaveLength(holdRules.defenders);
    expect(attack(g)).toHaveLength(holdRules.attackers);
    expect(g.players[0].team).toBe(side);
    expect(g.players[1].team).toBe(side);
    expect(attack(g).every((p) => p.away && p.hp === 0 && !p.deaths)).toBe(true);
    // A page is told who is off the field.
    expect(soldierSnapshot(attack(g)[0], 0).away).toBe(true);
    step(g, 90);
    expect(attack(g).every((p) => p.away)).toBe(true);
    const line = g.sectors[g.offensive!.phases[0][0]];
    for (const p of g.players.filter((q) => q.team === side)) expect(Math.hypot(p.x - line.x, p.z - line.z)).toBeLessThan(40);
  });

  it("brings the wave on when the time is up, and sooner once every player has called for it", () => {
    const g = run([0, 1]);
    expect(step(g, holdRules.firstBuildTicks - 1).some((e) => e.type === "hold")).toBe(false);
    expect(step(g, 1)).toContainEqual(expect.objectContaining({ type: "hold", phase: "wave", wave: 1 }));
    const early = run([0, 1]);
    early.hold!.ready.push(0);
    step(early, 30);
    expect(early.hold!.phase).toBe("build");
    early.hold!.ready.push(1);
    step(early, 1);
    expect(early.hold!.phase).toBe("wave");
  });

  it("counts a wave down as its men fall, and starts building once they are all beaten", () => {
    const g = run();
    toWave(g);
    step(g, comeUp);
    const men = waveMen(1, 1);
    expect(holdLeft(g)).toBe(men);
    expect(attack(g).filter((p) => p.hp > 0)).toHaveLength(men);
    const events = step(g, 90, () => kill(g, true));
    expect(events).toContainEqual(expect.objectContaining({ type: "hold", phase: "beaten", wave: 1 }));
    expect(g.hold).toMatchObject({ wave: 2, phase: "build" });
    // Nobody comes up between waves.
    step(g, holdRules.buildTicks - 200);
    expect(attack(g).some((p) => p.hp > 0)).toBe(false);
  });

  it("brings a wave up out of the defenders' sight where the ground allows", () => {
    // Gallipoli's third line: 20 of 24 men used to appear in plain view of the trenches.
    const field = holdMap(battlefields.find((m) => m.id === "gallipoli" && m.offensive)!),
      g = new Game(new WorldCollision(field), true, 14400, 12345, undefined, {
        map: field,
        humanPlayerIds: [],
        humanTeam: holdSide(field)!,
        ambientArtillery: false,
        wounds: false,
      });
    g.artillery.enabled = false;
    g.commandOverride = () => idle();
    const enemy = g.offensive!.attacker,
      own = () => g.players.filter((p) => p.team !== enemy && p.hp > 0);
    for (const line of [0, 1]) {
      const s = g.sectors[g.offensive!.phases[line][0]];
      s.owner = enemy;
      s.control = enemy === "blue" ? 1 : -1;
      step(g, 330);
    }
    g.hold!.wave = 6;
    g.hold!.phase = "build";
    toWave(g);
    const up = new Set<number>();
    let seen = 0;
    step(g, comeUp, () => {
      for (const p of g.players.filter((q) => q.team === enemy && q.hp > 0 && !up.has(q.id))) {
        up.add(p.id);
        const head = { x: p.x, y: (p.y ?? 0) + 1.5, z: p.z };
        if (own().some((q) => g.collision.ray({ x: q.x, y: (q.y ?? 0) + 1.6, z: q.z }, head) > 0.99)) seen++;
      }
    });
    expect(up.size).toBe(holdRules.attackers);
    expect(seen).toBeLessThan(up.size / 4);
  });

  it("sends a big wave on in groups, never more men than the field has room for", () => {
    const g = run();
    g.hold!.wave = 9;
    toWave(g);
    const men = waveMen(9, 1);
    expect(men).toBeGreaterThan(holdRules.attackers);
    // Never two in one tick: each needs ground found for him.
    let most = 0,
      up = 0;
    step(g, comeUp, () => {
      const now = attack(g).filter((p) => p.hp > 0).length;
      most = Math.max(most, now - up);
      up = now;
    });
    expect(most).toBe(1);
    expect(attack(g).filter((p) => p.hp > 0)).toHaveLength(holdRules.attackers);
    expect(g.hold!.toCome).toBe(men - holdRules.attackers);
    step(g, 90);
    kill(g);
    const down = attack(g).filter((p) => p.hp <= 0).length;
    expect(down).toBe(holdRules.attackers);
    // The dead wait for the next group rather than coming straight back.
    step(g, 95);
    expect(attack(g).some((p) => p.hp > 0)).toBe(false);
    step(g, holdRules.groupTicks);
    expect(attack(g).filter((p) => p.hp > 0).length).toBe(Math.min(men - holdRules.attackers, holdRules.attackers));
    expect(holdLeft(g)).toBe(men - holdRules.attackers);
  });

  it("brings more men for more players", () => {
    for (let wave = 1; wave <= 10; wave++) {
      expect(waveMen(wave, 4)).toBeGreaterThan(waveMen(wave, 1));
      if (wave > 1) expect(waveMen(wave, 1)).toBeGreaterThan(waveMen(wave - 1, 1));
    }
  });

  it("falls back a line when a flag is lost, and ends the run at the last", () => {
    const g = run();
    const lines = g.offensive!.phases.length;
    toWave(g);
    const take = (i: number) => {
      const s = g.sectors[g.offensive!.phases[i][0]];
      s.owner = g.offensive!.attacker;
      s.control = s.owner === "blue" ? 1 : -1;
    };
    const before = g.sectors[g.offensive!.phases[0][0]];
    take(0);
    step(g, 1);
    expect(g.offensive!.phase).toBe(1);
    expect(objectiveOpen(g, before)).toBe(false);
    // A man who falls now comes back behind the next line.
    const p = g.players[3],
      next = g.sectors[g.offensive!.phases[1][0]];
    g.damage(p, 500, -1, null, { kind: "bullet", weapon: "Gewehr 98" });
    step(g, holdRules.respawnSeconds * 30 + 2);
    expect(p.hp).toBeGreaterThan(0);
    expect(Math.hypot(p.x - next.x, p.z - next.z)).toBeLessThan(40);
    for (let i = 1; i < lines; i++) {
      take(i);
      step(g, 1);
    }
    expect(g.phase).toBe("ended");
    expect(g.winner).toBe(g.offensive!.attacker as Team);
    expect(wavesBeaten(g.hold!)).toBe(0);
  });

  it("is won by beating the last wave", () => {
    const g = run();
    g.hold!.wave = g.hold!.waves;
    toWave(g);
    step(g, 4000, () => kill(g, true));
    expect(g.phase).toBe("ended");
    expect(g.winner).toBe(side);
    expect(wavesBeaten(g.hold!, true)).toBe(10);
  });

  it("marks the last few of a wave, and lets them run rather than be hunted for", () => {
    const g = run();
    toWave(g);
    step(g, 65);
    const men = attack(g).filter((p) => p.hp > 0);
    for (const p of men.slice(2)) g.damage(p, 500, 0, side, { kind: "bullet", weapon: "SMLE" });
    step(g, holdRules.markTicks + 31);
    expect(men[0].marked?.team).toBe(side);
    expect(g.hold!.phase).toBe("wave");
    step(g, holdRules.fleeTicks - holdRules.markTicks);
    expect(g.hold!.phase).toBe("build");
    expect(men[0].away).toBe(true);
  });
});
