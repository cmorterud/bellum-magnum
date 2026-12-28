import { describe, expect, it } from "vitest";
import { bombVerdict } from "./basic-beats";
import { shotVerdict } from "./basic-range";
import { basicReportHTML, firstPosting, postingLink, recommendKit, squadReportHTML } from "./basic-report";
import { basicActs, basicRules, basicTeamSize, sergeantId, shootingGrade } from "./basic-rules";
import { BasicTraining } from "./basic-training";
import { idle, type Command } from "./command";
import type { Vec } from "./engine/vec";
import { eyeHeightOf } from "./crouch";
import { figureArt } from "./figure-art";
import { figureLean } from "./figure-target";
import { groundHeight } from "./map";
import { crewTank } from "./tanks";
import { TrainingSession } from "./training";
import { basicMarks, trainingMap } from "./training-map";
import { trainingCue, trainingMenu } from "./training-ui";
import { WorldCollision } from "./collision-world";
import { Game } from "./simulation";

function course(seed = 12345) {
  const g = new Game(
    new WorldCollision(trainingMap),
    true,
    9000,
    seed,
    { difficulty: "recruit" },
    { map: trainingMap, teamSize: basicTeamSize, ambientArtillery: false, tanks: true },
  );
  const b = new BasicTraining();
  b.begin(g);
  const p = g.players[0];
  let yaw = p.yaw,
    pitch = 0;
  const step = (c: Partial<Command> = {}, ticks = 1) => {
    if (c.yaw !== undefined) yaw = c.yaw;
    if (c.pitch !== undefined) pitch = c.pitch;
    for (let i = 0; i < ticks; i++) {
      const input = { ...idle(), yaw, pitch, crouch: p.crouched, prone: p.prone, ...c };
      g.step(input);
      b.observe(g, input);
    }
  };
  const look = (at: Vec & { y?: number }) => {
    const d = Math.hypot(at.x - p.x, at.z - p.z);
    return {
      yaw: Math.atan2(at.x - p.x, p.z - at.z),
      pitch: Math.atan2((at.y ?? groundHeight(at.x, at.z, g.map) + 1.15) - (p.y + eyeHeightOf(p)), d),
    };
  };
  const toward = (at: Vec) => {
    const d = Math.hypot(at.x - p.x, at.z - p.z) || 1;
    return { x: (at.x - p.x) / d, z: (at.z - p.z) / d, ...look({ ...at, y: p.y + eyeHeightOf(p) }) };
  };
  const walk = (at: Vec, more: Partial<Command> = {}, near = 0.6, limit = 900) => {
    const from = b.beat.id;
    for (let i = 0; i < limit && Math.hypot(at.x - p.x, at.z - p.z) > near; i++) step({ ...toward(at), ...more });
    return from;
  };
  const until = (id: string, act: () => void, limit = 1500) => {
    for (let i = 0; i < limit && b.beat.id !== id && !b.done; i++) act();
    expect(b.beat.id).toBe(id);
  };
  return { g, b, p, step, look, toward, walk, until };
}
type Course = ReturnType<typeof course>;

const roads: Record<string, Vec[]> = {
  toRange: [{ x: -36, z: 70 }, { x: -33, z: 77 }, { x: -18, z: 78.5 }, { x: 0, z: 78 }, { x: 3.5, z: 75 }, basicMarks.range],
  toBombs: [{ x: 3.5, z: 77.8 }, { x: 13, z: 78 }, { x: 27, z: 69 }, { x: 32, z: 59.6 }, { x: 42, z: 57.6 }, basicMarks.grenades],
  toLane: [{ x: 54, z: 57.4 }, { x: 61.5, z: 49 }, { x: 63.4, z: 37 }, { x: 58.6, z: 29.4 }, basicMarks.chargeLine],
  toGuns: [{ x: 48.2, z: 21 }, { x: 47, z: 27.6 }, { x: 31, z: 30 }, basicMarks.observer],
  toTrench: [
    { x: 44, z: -12 },
    { x: 32, z: -12 },
    { x: 28, z: -20 },
    { x: 27, z: -32 },
    { x: 40, z: basicMarks.trench.z },
  ],
};
const run = (c: Course, id: string) => {
  expect(c.b.beat.id).toBe(id);
  c.step({ crouch: false, prone: false }, 45);
  for (const at of roads[id]) if (c.b.beat.id === id) c.walk(at, { sprint: true });
  for (let i = 0; i < 60 && c.b.beat.id === id; i++) c.step();
};
/** Lays the rifle on whichever figure is up and fires when it settles. */
const shoot = ({ g, p, step, look }: Course) => {
  const q = g.players.find((q) => q.figureTarget?.up);
  if (!q) return step({ aim: true });
  if (!p.ammo && !p.reloadAt) return step({ reload: true });
  step({ ...look({ x: q.x, y: q.y + 1.2, z: q.z }), aim: true }, 8);
  step({ ...look({ x: q.x, y: q.y + 1.2, z: q.z }), aim: true, fire: g.tick >= p.nextShot && !p.reloadAt });
  step({ aim: true }, 3);
};
const obstacles = (c: Course) => {
  const { g, b, p, step, look, walk, until, toward } = c;
  until("walk", () => step({ ...look(g.players[sergeantId]) }), 60);
  until("slide", () => step(toward(g.players[sergeantId])), 300);
  step({}, 60);
  walk({ x: -43.6, z: 70.4 }, {}, 0.5);
  until("climb", () => step({ ...toward({ x: basicMarks.beam.x, z: 55 }), sprint: true, crouch: p.z < 66 }), 300);
  step({ crouch: false }, 20);
  walk({ x: basicMarks.wall.x, z: 57 }, { crouch: false }, 0.4);
  until("crawl", () => step({ ...toward({ x: p.x, z: 50 }), mantle: true }), 200);
  for (const at of [
    { x: -44, z: 53.6 },
    { x: -41.4, z: 52 },
    { x: -38.5, z: 52.4 },
  ])
    walk(at, {}, 0.3);
  until("toRange", () => step({ ...toward({ x: -38.5, z: 70 }), prone: true }), 900);
};

describe("basic training", () => {
  it("runs from the first look to the captured flag in one unbroken game", () => {
    const c = course(),
      { g, b, p, step, look, walk, until, toward } = c;
    obstacles(c);
    expect(b.hud.size).toBe(0);
    run(c, "toRange");
    expect(b.hud.has("ammo")).toBe(true);
    until("shoot", () => step({ ...look({ x: 0, z: 57 }), aim: true }), 200);
    until("reload", () => shoot(c), 200);
    until("madMinute", () => step({ reload: !p.reloadAt }), 400);
    until("lewis", () => shoot(c), 400);
    expect(b.report.madHits).toBeGreaterThan(4);
    // The Lewis comes off the bench by hand; its burst stays out of his rifle accuracy.
    const scored = { shots: b.report.shots, hits: b.report.hits };
    walk({ x: 9, z: 74.6 }, {}, 0.5);
    until("burst", () => step({ interact: g.tick % 10 === 0 }), 120);
    expect(p.weaponId).toMatch(/lewis/i);
    step({ prone: true }, 40);
    until(
      "toBombs",
      () => {
        const q = g.players.find((q) => q.figureTarget?.up);
        step({ ...(q ? look({ x: q.x, y: q.y + 1.1, z: q.z }) : {}), aim: true, prone: true, fire: g.tick % 40 > 28, reload: !p.ammo });
      },
      900,
    );
    expect({ shots: b.report.shots, hits: b.report.hits }).toEqual(scored);
    expect(p.loadout).toBe("rifleman");
    expect(g.weaponDrops.list).toHaveLength(0);
    run(c, "toBombs");
    // A flat throw falls short, and he says so; the lob clears them.
    let tries = 0;
    until(
      "smoke",
      () => {
        step({ ...look({ x: 48, z: 85, y: p.y + 1.6 }), pitch: [-0.45, 0, 0.25, 0.35, 0.45][tries % 5], grenade: true });
        tries++;
        step({}, 170);
        // The first is thrown flat: he says how far short it fell.
        if (tries === 1) expect(b.view(g).coach?.text ?? "").toMatch(/short/);
      },
      8,
    );
    expect(b.report.bombs).toBe(tries);
    // Dropped at his feet it hides nobody, and he throws again.
    step({ ...look({ x: 48, z: 77 }), pitch: -1.2, smoke: true });
    step({}, 170);
    expect(b.beat.id).toBe("smoke");
    until("toLane", () => step({ ...look({ x: 48, z: 77 }), pitch: 0.1, smoke: g.tick % 60 === 0 }), 500);
    run(c, "toLane");
    until(
      "toGuns",
      () => step({ ...toward({ x: 48.2, z: 2 }), sprint: b.age(g) > 90, melee: b.age(g) > 90 && Math.hypot(p.vx, p.vz) > 5.5 }),
      400,
    );
    run(c, "toGuns");
    expect(b.glasses).toBe(true);
    until("salvo", () => step({ observing: true }), 60);
    step({ observing: true, artillery: { x: 8, z: -1 } });
    until("bandage", () => step({ observing: true }), 900);
    expect(g.artillery.readyAt.blue).toBe(Number.MAX_SAFE_INTEGER);
    for (const at of [
      { x: 28, z: 10 },
      { x: 29, z: -7 },
    ])
      walk(at, { sprint: true }, 0.8);
    until("dress", () => step({ interact: true }), 300);
    expect(p.hp).toBeLessThanOrEqual(50);
    step({}, 5);
    until("board", () => step({ interact: true }), 200);
    expect(p.hp).toBeGreaterThan(80);
    const { tank } = basicMarks;
    walk({ x: tank.spawn.x - 6, z: tank.spawn.z + 3.2 }, { sprint: true }, 0.8);
    walk({ x: tank.spawn.x, z: tank.spawn.z + 2.6 }, {}, 0.6, 200);
    until("drive", () => step({ interact: g.tick % 10 === 0 }), 100);
    expect(crewTank(g, p)).toBeTruthy();
    until("cannon", () => step({ yaw: Math.PI / 2, drive: { throttle: 1, turn: 0 } }), 900);
    until(
      "climbOut",
      () => {
        const t = crewTank(g, p)!;
        const yaw = Math.atan2(tank.target.x - t.x, t.z - tank.target.z);
        const pitch = Math.atan2(1.2 - t.y - 4.4, Math.hypot(tank.target.x - t.x, tank.target.z - t.z));
        step({ aim: true, yaw, pitch });
      },
      300,
    );
    until("toTrench", () => step({ interact: g.tick % 10 === 0 }), 60);
    expect(crewTank(g, p)).toBeUndefined();
    // The house he shelled is down: most of its walls, and all of its roof.
    const shelled = Object.values(g.map.destruction?.objects ?? {}).filter(
      ({ original: o }) => o.architecture && Math.abs(o.x) < 7.5 && Math.abs(o.z + 8) < 6.5,
    );
    const down = shelled.filter((o) => o.stage === 2).length;
    expect(down / shelled.length, `${down} of ${shelled.length} pieces`).toBeGreaterThan(0.6);
    expect(p.hp).toBeGreaterThan(30);
    run(c, "toTrench");
    step({ gasMask: true });
    until("zero", () => step(), 120);
    until("over", () => step({ gasMask: !g.gas.clouds.length && !!p.gasMask?.worn }), 900);
    walk({ x: 40, z: basicMarks.trench.step }, {}, 0.4, 90);
    until("assault", () => step({ ...toward({ x: p.x, z: -60 }), mantle: g.tick % 12 === 0 }), 300);
    // The recruit goes for the flag and stays; his section does the rest.
    for (let i = 0; i < 3600 && !b.done; i++) {
      const enemy = g.players.find((q) => q.team === "red" && q.hp > 0 && Math.hypot(q.x - p.x, q.z - p.z) < 30);
      if (Math.hypot(p.x - 40, p.z + 65) > 3) step({ ...toward({ x: 40, z: -65 }), sprint: true, mantle: g.tick % 40 === 0 });
      else if (enemy) step({ ...look({ x: enemy.x, z: enemy.z, y: enemy.y + 1.2 }), aim: true, fire: g.tick % 45 === 0 });
      else step();
    }
    expect(b.done).toBe(true);
    expect(g.sectors[0].owner).toBe("blue");
    expect(b.report.skipped).toBe(0);
    // Nobody else has taken his tank into the fight.
    expect(g.tanks.list[0].driver).toBeUndefined();
    expect(g.tick / 30).toBeLessThan(9 * 60);
  }, 60_000);
  it("says what was wrong with a shot, and with a bomb", () => {
    const { g, b } = course();
    b.jump(g, "aim");
    const at = g.players[g.teamSize],
      from = { x: 0, y: 1.6, z: 73 };
    const past = (dx: number, y: number) => {
      const f = 4;
      return { x: from.x + (at.x + dx - from.x) * f, y: from.y + (y - from.y) * f, z: from.z + (at.z - from.z) * f };
    };
    const chest = at.y + 1.15;
    expect(shotVerdict(g, { from, to: past(0, chest) }, false, 0)).toMatch(/hip/);
    expect(shotVerdict(g, { from, to: past(1, chest) }, true, 0)).toMatch(/Wide right/);
    expect(shotVerdict(g, { from, to: past(-1, chest) }, true, 0)).toMatch(/Wide left/);
    expect(shotVerdict(g, { from, to: past(0, chest + 1) }, true, 0)).toMatch(/Over his head/);
    expect(shotVerdict(g, { from, to: past(0, chest - 0.9) }, true, 0)).toMatch(/Low/);
    expect(shotVerdict(g, { from, to: past(0.5, chest) }, true, 3)).toMatch(/Stand still/);
    expect(shotVerdict(g, { from, to: past(30, chest) }, true, 0)).toMatch(/Nowhere near/);

    const thrower = { x: 48, z: 64 },
      target = { x: 48, z: 85 };
    expect(bombVerdict(thrower, target, { x: 48, z: 77 })).toMatch(/^8 m short/);
    expect(bombVerdict(thrower, target, { x: 48, z: 92 })).toMatch(/^7 m long/);
    // Facing +z, his right hand is toward -x.
    expect(bombVerdict(thrower, target, { x: 41, z: 85 })).toMatch(/^7 m too far right/);
    expect(bombVerdict(thrower, target, { x: 54, z: 85 })).toMatch(/^6 m too far left/);
  });
  it("never leaves a recruit stuck: a plainer hint, then Enter moves on", () => {
    const { g, b, p, step } = course();
    b.jump(g, "slide");
    step({}, basicRules.hintAfter - 5);
    expect(b.view(g).hint).toBeUndefined();
    b.skip(g);
    step({}, 10);
    expect(b.beat.id).toBe("slide");
    expect(b.view(g).hint).toBeTruthy();
    step({}, basicRules.skipAfter - basicRules.hintAfter);
    expect(b.view(g).skippable).toBe(true);
    b.skip(g);
    step({}, 1);
    expect(b.released).toBe(true);
    expect(p.z).toBeLessThan(basicMarks.beam.z);
    step({}, basicRules.passTicks + 1);
    expect(b.beat.id).toBe("climb");
    expect(b.report.skipped).toBe(1);
  });
  it("can be skipped from end to end", () => {
    const { g, b, step } = course();
    let steps = 0;
    while (!b.done && steps++ < 50) {
      const id = b.beat.id;
      if (!b.beat.skip) {
        // The mad minute runs out by itself, and the last assault is fought.
        expect(["madMinute", "assault"]).toContain(id);
        if (id === "assault") break;
        step({}, 1100);
      } else {
        step({}, basicRules.skipAfter + 2);
        if (b.beat.id === id) b.skip(g);
        step({}, 90);
      }
      expect(b.beat.id, id).not.toBe(id);
    }
    expect(b.beat.id).toBe("assault");
  }, 60_000);
  it("puts a fallen recruit back in the trench he set out from, without a second enemy line", () => {
    const { g, b, p, step } = course();
    b.jump(g, "assault");
    step({}, 5);
    const reds = g.players.filter((q) => q.team === "red" && q.hp > 0).length;
    expect(reds).toBe(5);
    p.protectedUntil = 0;
    g.damage(p, 500, g.teamSize, "red");
    expect(p.hp).toBeLessThanOrEqual(0);
    step({}, 60);
    expect(p.hp).toBeGreaterThan(0);
    expect(Math.abs(p.z - basicMarks.trench.z)).toBeLessThan(2);
    expect(p.y).toBeLessThan(-0.3);
    expect(g.players.filter((q) => q.team === "red" && q.hp > 0).length).toBeLessThanOrEqual(reds);
    expect(b.report.deaths).toBe(1);
  });
  it("puts a recruit who falls at the tank back beside it, with the same tank waiting", () => {
    const { g, b, p, step } = course();
    b.jump(g, "drive");
    expect(crewTank(g, p)).toBe(g.tanks.list[0]);
    step({ drive: { throttle: 1, turn: 0 }, yaw: Math.PI / 2 }, 60);
    g.damage(p, 500, 0, null, { kind: "fall", weapon: "Fall" });
    step({}, 60);
    expect(p.hp).toBeGreaterThan(0);
    expect(g.tanks.list).toHaveLength(1);
    expect(crewTank(g, p)).toBeUndefined();
    expect(b.view(g).label).toBe("Climb back in");
  });
  it("keeps the section and the sergeant alive until the assault", () => {
    const { g, b, step } = course();
    b.jump(g, "gas");
    for (let i = 0; i < 12; i++) step({}, 30);
    for (const q of g.players) if (q.team === "blue" && (!q.id || q.id >= sergeantId)) expect(q.hp, String(q.id)).toBeGreaterThan(30);
  });
  it("gives every step a short line, a label, a hint and a part to belong to", () => {
    const { g, b } = course();
    const seen = new Set<number>();
    for (const beat of b.beats) {
      b.jump(g, beat.id);
      const v = b.view(g);
      seen.add(v.act);
      expect(v.line.split(/\s+/).length, beat.id).toBeLessThanOrEqual(13);
      expect(v.label.split(/\s+/).length, beat.id).toBeLessThanOrEqual(6);
      expect(beat.hint, beat.id).toBeTruthy();
      expect(v.step).toBeLessThan(v.steps);
    }
    expect(seen.size).toBe(basicActs.length);
    expect([...b.hud].sort()).toEqual(["ammo", "flags", "health", "map"]);
  });
  it("grades the mad minute and picks a kit and a first battle from the report", () => {
    expect([0, 4, 8, 12].map((n) => shootingGrade(n).id)).toEqual(["third", "second", "first", "marksman"]);
    const report = { ticks: 9000, shots: 30, hits: 12, madHits: 6, bombs: 3, bombMiss: 4, deaths: 0, skipped: 0 };
    expect(recommendKit(report).kit).toBe("rifleman");
    expect(recommendKit({ ...report, madHits: 13 }).kit).toBe("marksman");
    expect(recommendKit({ ...report, bombs: 1, bombMiss: 1 }).kit).toBe("sapper");
    // A squad reads its figures side by side; a name is a player's own words.
    const both = squadReportHTML([
      { name: "Pte. Ash", report: { ...report, madHits: 13 }, own: true },
      { name: "<b>Pte. Elm</b>", report, own: false },
    ]);
    expect(both).toMatch(/class="you"><th scope="row">Pte. Ash<\/th><td>13 hits/);
    expect(both).toContain("&lt;b&gt;Pte. Elm");
    const html = basicReportHTML(report, "");
    expect(html).toContain("40% of 30 rounds");
    expect(html).toContain(postingLink());
    expect(postingLink()).toContain(`map=${firstPosting.map}`);
  });
});

describe("the camp's three ways to train", () => {
  it("runs Basic training until a station, the shoot house or free practice is chosen", () => {
    const session = new TrainingSession();
    expect(session.basic).toBeUndefined();
    session.startBasic();
    const g = new Game(new WorldCollision(trainingMap), true, 9000, 1, undefined, { map: trainingMap, teamSize: basicTeamSize });
    session.begin(g);
    expect(trainingCue(session, g)?.label).toBe("Sgt. Hobbs");
    expect(session.combat).toBe(false);
    expect(session.advanceRoute(g)).toBeNull();
    expect(trainingMenu(session, false)).toMatch(/value="basic" checked/);
    session.select(2);
    expect(session.basic).toBeUndefined();
    session.startBasic();
    session.practice = true;
    expect(session.basic).toBeUndefined();
    session.startBasic();
    expect(session.free).toBe(false);
    session.restartCourse();
    expect(session.basic).toBeUndefined();
    expect(trainingMenu(session, false)).toMatch(/value="course" checked/);
  });
});

describe("pop-up figures", () => {
  it("swing up, stand and fall flat", () => {
    expect(figureLean(true, 0)).toBeGreaterThan(1.4);
    expect(Math.abs(figureLean(true, 60))).toBeLessThan(0.01);
    expect(figureLean(false, 0)).toBe(0);
    expect(figureLean(false, 60)).toBeGreaterThan(1.4);
    // An enemy and a stretcher bearer both stand as tall as the man whose place they take.
    for (const friend of [false, true]) {
      const top = Math.max(
        ...figureArt(friend)
          .board.meshes()
          .flatMap((m) => m.positions.filter((_, i) => i % 3 === 1)),
      );
      expect(top).toBeGreaterThan(1.7);
      expect(top).toBeLessThan(1.85);
    }
  });
});
