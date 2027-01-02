import { describe, expect, it } from "vitest";
import { angleDelta } from "../awareness";
import { everyField } from "../battlefields";
import { WorldCollision } from "../collision-world";
import { idle, type Command } from "../command";
import { coopSetup } from "../coop/protocol";
import type { StepTicks } from "../engine/tick";
import type { Difficulty, Event } from "../sim-types";
import { Game } from "../simulation";
import { cordPulled, fireBehind, fireLine, fireRules, gapAt } from "./airship-fire";
import { CoopRoom } from "../coop/room";
import { airshipRules } from "./airship";
import { jobRules } from "./airship-jobs";
import { isTask } from "./airship-tasks";
import { heldUp, troublePlaces, troubles, wheelRules } from "./airship-wheel";
import { crashRules, diver, girder, torn } from "./airship-crash";
import { undersideLevel } from "../zeppelin-underside";
import { zeppelinLevels } from "../zeppelin-map";
import { escort, machine, overDeck, rideRules } from "./airship-ride";
import { classCounts, levels, missionBriefs, missionRecords, recordMission, starsHTML } from "./brief";
import { bombFrom } from "../gunship";
import { seenFromAbove } from "./eye/plane";
import { board } from "../sidecar";
import { tankRules } from "../tanks";
import { fogSight } from "../morning-fog";
import { railhead, stop } from "./eye/car";
import { church, on } from "./eye/ground";
import { bombTanks, tanksComing } from "./eye/host";
import { eyeRules } from "./eye/rules";
import { blocked, dist, groundHeight, inWire } from "../map";
import { enemies, players, sendAway } from "./crew";
import { nightLamps, sightLimit } from "../night";
import { pathfind } from "../navigation";
import { boxShell, lightsOutRules } from "./lights-out";
import { raidBeatRules, raidBeats } from "./raid-beats";
import { drainBeats, drains, jumpOff, room, stacks, store } from "./raid-ground";
import { loneFuse, storeRules } from "./raid-store";
import { raidReport } from "./raid-report";
import { sentry, sightOf } from "./watch";
import "./all";
import { playsItself } from "./director";
import { missionMap, missionOf, missionScript, supportsMission } from "./scripts";
import { missionObserver, missionPlayers } from "./stand-in";
import { raidParty } from "./stand-in-raider";
import { bodyInReach } from "./bodies";
import type { MissionId, Sentry } from "./types";

const field = (id: MissionId) => everyField.find((m) => supportsMission(m) && missionOf(m) === id)!;
const airship = missionMap(field("airship"));
function run(map = airship, humans = [0], difficulty: Difficulty = "regular", still = true, stepTicks: StepTicks = 1) {
  const g = new Game(
    new WorldCollision(map),
    true,
    14400,
    7,
    { difficulty },
    { map, humanPlayerIds: humans, humanTeam: map.mission!.team, stepTicks },
  );
  if (still) g.commandOverride = () => idle();
  // The ride in is long over, unless the test is about it.
  if (g.mission?.stage === "ride") g.mission.tally.ride = -1e5;
  if (g.mission?.stage === "in") g.mission.tally.whistle = 1;
  return g;
}
const step = (g: Game, ticks: number, command: Partial<Command> = {}, each?: () => void) => {
  const events: Event[] = [];
  for (let i = 0; i < ticks && g.phase === "playing"; i++) {
    each?.();
    g.stepPlayers(new Map(g.humanPlayerIds.map((id) => [id, { ...idle(), yaw: g.players[id].yaw, ...command }])));
    events.push(...g.events);
  }
  return events;
};
const goal = (g: Game, id: string) => g.mission!.goals.find((q) => q.id === id)!;
const stand = (g: Game, id: string, who = 0) => {
  const q = goal(g, id),
    p = g.players[who];
  Object.assign(p, { x: q.x - 1.2, y: q.y, z: q.z, fall: null, hop: null });
};
const clear = (g: Game) => {
  for (const p of enemies(g)) if (p.hp > 0) g.damage(p, 999, 0, null);
};
/** Does one of the jobs with nobody about. */
const work = (g: Game, id: string) => {
  const q = goal(g, id);
  Object.assign(g.players[0], { x: q.x, y: q.y, z: q.z, fall: null, hop: null });
  return step(g, q.ticks + 2, { interact: true }, () => clear(g));
};
/** Holds the wheel until the two airships meet, and puts right whatever goes wrong. Gives what happened, and what held her up. */
const steer = (g: Game) => {
  const m = g.mission!,
    events: Event[] = [],
    held: string[] = [];
  for (let i = 0; i < 300 && m.stage === "jobs"; i++) {
    const up = heldUp(m);
    if (up) {
      const before = m.tally.ram;
      work(g, up.id);
      // She waited for it, but for the two ticks since.
      expect(m.tally.ram - before).toBeLessThan(0.002);
      held.push(up.id);
    }
    const { x, y } = goal(g, "wheel");
    Object.assign(g.players[0], { x: x - 0.8, y, z: 0, hp: 100, fall: null, hop: null });
    events.push(...step(g, 15, {}, () => clear(g)));
  }
  return { events, held };
};
/** The last seconds of the turn, and the two airships meeting. */
const meet = (g: Game) => {
  for (const q of g.mission!.goals) Object.assign(q, { done: true, until: undefined });
  Object.assign(g.mission!.tally, { racks1: 1, racks2: 1, leap: 1, lurch: 1, ram: 0.9999 });
  step(g, 6);
};

describe("missions", () => {
  it("has words for every mission, and plays each as blue with its squad together", () => {
    for (const id of Object.keys(missionBriefs) as MissionId[]) {
      const map = missionMap(field(id));
      expect(map.mission).toMatchObject({ id, team: "blue" });
      expect(map.mission!.start.length).toBeGreaterThanOrEqual(map.mission!.seats);
      const setup = coopSetup("zeppelin", false, false, "red", "regular", "mission", true);
      expect(setup.side).toBe("blue");
      expect(setup.versus).toBeUndefined();
    }
  });

  it("marks a dugout robbed unseen beside the star, and keeps the mark", () => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    recordMission("lights-out", "recruit", 400, store);
    expect(recordMission("lights-out", "recruit", 500, store, true)).toMatchObject({ best: false, mark: true });
    recordMission("lights-out", "recruit", 300, store);
    recordMission("airship", "regular", 200, store);
    expect(missionRecords(store)["lights-out"]).toEqual({ recruit: 300, unseen: ["recruit"] });
    expect(starsHTML(missionRecords(store)["lights-out"]).match(/◆/g)).toHaveLength(1);
  });
  it("keeps a star and the best time for each level", () => {
    const kept = new Map<string, string>();
    const store = { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) };
    expect(missionRecords(store)).toEqual({});
    expect(recordMission("airship", "regular", 200, store)).toMatchObject({ star: true, best: true });
    expect(recordMission("airship", "regular", 240, store)).toMatchObject({ star: false, best: false, before: 200 });
    expect(recordMission("airship", "regular", 181.26, store)).toMatchObject({ star: false, best: true });
    expect(missionRecords(store)).toEqual({ airship: { regular: 181.3 } });
    kept.set([...kept.keys()][0], "not json");
    expect(missionRecords(store)).toEqual({});
    expect(levels).toHaveLength(3);
  });
});

const raid = missionMap(field("lights-out"));
describe("Lights Out", () => {
  // One sentry awake and the rest gone, so a test looks at him alone.
  const alone = (difficulty: Difficulty = "regular", stepTicks: StepTicks = 1) => {
    const g = run(raid, [0], difficulty, false, stepTicks);
    step(g, 1 / stepTicks);
    const [man, ...others] = enemies(g).filter((p) => p.hp > 0);
    for (const p of others) sendAway(p);
    const post = { x: 45, y: 0, z: -10, yaw: Math.PI };
    Object.assign(man, post);
    g.mission!.roles[man.id] = sentry([post]);
    return { g, man };
  };
  // In the trench with him, this far down it: ahead of him, or behind.
  const near = (g: Game, z: number) => Object.assign(g.players[0], { x: 45, y: 0, z, yaw: 0, fall: null, hop: null });
  const alarm = (g: Game) => g.mission!.tally.alarm !== undefined;

  it("sets sentries on their beats, fewer of them on Easy, all on the ground they walk", () => {
    const count = (["recruit", "regular", "veteran"] as const).map((level) => {
      const g = run(raid, [0], level, false);
      step(g, 300);
      expect(alarm(g)).toBe(false);
      const men = enemies(g).filter((p) => p.hp > 0);
      for (const p of men) expect(Math.abs(p.y - groundHeight(p.x, p.z, g.map)), `${p.id}`).toBeLessThan(0.45);
      return men.length;
    });
    expect(count[0]).toBeLessThan(count[1]);
    // On Hard there are no more of them; they see further and are quicker.
    expect(count[1]).toBe(count[2]);
  });

  it("overlooks a man lying in the dark, and is soon sure of one walking up to him", () => {
    const low = alone();
    near(low.g, 0);
    step(low.g, 150, { prone: true });
    expect(alarm(low.g)).toBe(false);
    expect(low.g.mission!.wary).toEqual([]);

    const tall = alone();
    near(tall.g, -4);
    const events = step(tall.g, 200);
    expect(events.some((e) => e.type === "mission" && e.phase === "spotted")).toBe(true);
    expect(events.some((e) => e.type === "mission" && e.phase === "stir")).toBe(true);
    expect(tall.g.mission!.result).toBeUndefined();
  });

  it("comes to look but overlooks a man lying still in the dark close by, and finds him on Veteran", () => {
    for (const level of ["recruit", "regular", "veteran"] as const) {
      const { g, man } = alone(level);
      // Out of the light of any bulb.
      Object.assign(man, { x: 47, z: -34 });
      near(g, -31.3);
      g.players[0].x = 47;
      Object.assign(g.players[0], { prone: true, vx: 0, vz: 0 });
      const seen = sightOf(g, man, g.players[0]);
      if (level === "veteran") expect(seen).toBeGreaterThan(0);
      else expect(seen, level).toBe(0);
      // On top of him there is no overlooking him.
      g.players[0].z = -33.2;
      expect(sightOf(g, man, g.players[0]), level).toBeGreaterThan(0);
    }
  });

  it("hears a man running up behind him and turns, but not one who comes low", () => {
    const quiet = alone();
    near(quiet.g, -20);
    step(quiet.g, 60, { z: 1, crouch: true });
    expect(quiet.g.mission!.wary).toEqual([]);
    const loud = alone();
    near(loud.g, -20);
    step(loud.g, 30, { z: 1, sprint: true });
    expect(loud.g.mission!.wary!.length).toBe(1);
  });

  it("dies without a sound by the knife, and wakes everyone when shot", () => {
    const knife = alone();
    near(knife.g, -11.4);
    knife.g.players[0].yaw = Math.PI;
    step(knife.g, 60, { melee: true, crouch: true });
    expect(knife.man.hp).toBeLessThanOrEqual(0);
    expect(alarm(knife.g)).toBe(false);
    const shot = alone();
    near(shot.g, -25);
    shot.g.players[0].slung = undefined;
    step(shot.g, 3, { fire: true });
    // The shout first, and the gong once the man has run to it.
    step(shot.g, 80);
    expect(shot.g.mission!.tally.shout).toBeDefined();
    expect(alarm(shot.g)).toBe(false);
    step(shot.g, 500, { prone: true }, () => (shot.g.players[0].hp = 100));
    expect(alarm(shot.g)).toBe(true);
    // Flares go up over them and men come.
    step(shot.g, 400);
    expect(shot.g.flares.sequence).toBeGreaterThan(0);
    expect(enemies(shot.g).filter((p) => p.hp > 0).length).toBeGreaterThan(1);
  });

  it("hears a round at 60 Hz whichever step it goes on", () => {
    for (const wait of [0, 1]) {
      const { g } = alone("regular", 0.5);
      near(g, -25);
      g.players[0].slung = undefined;
      step(g, wait);
      // Over his head: only the bang can wake him.
      const shots = step(g, 1, { fire: true, pitch: 1 }).filter((e) => e.type === "fire");
      expect(shots.map((e) => e.tick % 1)).toEqual([wait ? 0 : 0.5]);
      step(g, 200, { prone: true });
      expect(g.mission!.tally.shout).toBeDefined();
    }
  });

  it("gives the party a minute after the alarm on Veteran, before the plans are burned", () => {
    const { g } = alone("veteran");
    near(g, -4);
    const well = () => (g.players[0].hp = 100);
    for (let i = 0; i < 700 && !alarm(g); i++) step(g, 1, {}, well);
    const m = g.mission!,
      burns = m.tally.burns;
    expect(burns).toBe(g.tick + lightsOutRules.burn.clean);
    expect(m).toMatchObject({ deadline: burns, clock: "PLANS BURN IN" });
    expect(m.result).toBeUndefined();
    step(g, burns - g.tick, {}, well);
    expect(m).toMatchObject({ result: "failed", reason: "They burned the plans" });
    const late = alone("veteran").g;
    goal(late, "plans").done = true;
    near(late, -4);
    step(late, 700, {}, () => (late.players[0].hp = 100));
    expect(alarm(late)).toBe(true);
    expect(late.mission!.tally.burns).toBeUndefined();
    expect(late.mission!.result).toBeUndefined();
  });

  /** Two men in the bays of the shell store, and nobody near them. */
  const atStore = () => {
    const g = run(raid, [0, 1], "regular", false);
    step(g, 1);
    for (const p of enemies(g)) if (Math.hypot(p.x - store.x, p.z - store.z) < 30) sendAway(p);
    for (const [i, s] of stacks.entries()) Object.assign(g.players[i], { x: s.fuse.x, z: s.fuse.z, y: 0, fall: null, hop: null });
    return g;
  };
  const light = (g: Game, who: number[], ticks: number) => {
    const events: Event[] = [];
    for (let i = 0; i < ticks; i++) {
      g.stepPlayers(new Map(g.humanPlayerIds.map((id) => [id, { ...idle(), yaw: g.players[id].yaw, interact: who.includes(id) }])));
      events.push(...g.events);
    }
    return events;
  };

  it("lets one fuse of the shell store go out, and blows it up when both burn", () => {
    const g = atStore();
    light(g, [0], storeRules.lightTicks + 2);
    expect(goal(g, "fuse1").done).toBe(true);
    expect(loneFuse(g)?.id).toBe("fuse1");
    const out = light(g, [], storeRules.alone + 2);
    expect(out.some((e) => e.type === "mission" && e.phase === "fuse")).toBe(true);
    expect(goal(g, "fuse1").done).toBe(false);
    const events = light(g, [0, 1], storeRules.lightTicks + 3);
    expect(g.mission!.tally.boom).toBeGreaterThan(g.tick);
    const wire = () => inWire(36.5, -33, g.map);
    expect(wire()).toBe(true);
    for (const p of players(g)) Object.assign(p, { x: 4, z: 0, y: groundHeight(4, 0, g.map) });
    events.push(...light(g, [], g.mission!.tally.boom - g.tick + 300));
    expect(events.filter((e) => e.type === "mine").map((e) => e.type === "mine" && e.phase)).toEqual(["warning", "blow"]);
    expect(groundHeight(store.x, store.z, g.map)).toBeLessThan(0);
    expect(wire()).toBe(false);
    // Those who had heard nothing come to look, and only for a while.
    const gaping = () => enemies(g).filter((p) => p.hp > 0 && (g.mission!.roles[p.id] as Sentry)?.errand?.runs).length;
    expect(gaping()).toBeGreaterThan(3);
    light(g, [], storeRules.gapes + 300);
    expect(gaping()).toBe(0);
  });

  it("has nobody to run for the gong once it is down, and more time before the noise wakes them all", () => {
    const { g } = alone();
    const m = g.mission!;
    Object.assign(g.players[0], { x: 61.2, z: -4.5, y: 0, fall: null, hop: null });
    light(g, [0], lightsOutRules.gongTicks + 2);
    expect(goal(g, "gong").done).toBe(true);
    near(g, -4);
    const heard = step(g, 500, {}, () => (g.players[0].hp = 100));
    expect(heard.some((e) => e.type === "mission" && e.phase === "heard")).toBe(true);
    expect(Object.values(m.roles).some((r) => r?.kind === "gong")).toBe(false);
  });

  it("lets a man on his belly under the wire by either drain, and nobody else", () => {
    for (const d of drains)
      for (const prone of [true, false]) {
        const g = run(raid, [0], "regular", false);
        step(g, 1);
        for (const p of enemies(g)) sendAway(p);
        const x = d.from - 1;
        Object.assign(g.players[0], { x, z: d.z, y: groundHeight(x, d.z, g.map) });
        let caught = false;
        step(g, 500, { yaw: Math.PI / 2, x: 1, prone }, () => (caught ||= inWire(g.players[0].x, g.players[0].z, g.map, "blue")));
        expect(caught).toBe(false);
        if (prone) expect(g.players[0].x).toBeGreaterThan(d.to);
        else expect(g.players[0].x).toBeLessThan(d.x);
      }
  });

  it("watches one of the two drains, not always the same one", () => {
    const watched = (seed: number) => {
      const g = new Game(new WorldCollision(raid), true, 14400, seed, {}, { map: raid, humanPlayerIds: [0], humanTeam: "blue" });
      g.stepPlayers(new Map([[0, idle()]]));
      return drainBeats.map(([at]) => enemies(g).some((p) => p.hp > 0 && dist(p, at) < 0.5));
    };
    const nights = [1, 2, 3, 4, 5, 6].map(watched);
    for (const night of nights) expect(night.filter(Boolean)).toHaveLength(1);
    expect(new Set(nights.map(String)).size).toBe(2);
  });

  /** One beat of the night, begun at once. */
  const beat = (id: string) => {
    const g = run(raid, [0], "regular", false);
    step(g, 60);
    const b = raidBeats.list.find((o) => o.id === id)!;
    expect(b.can?.(g, g.mission!) ?? true).toBe(true);
    b.begin(g, g.mission!);
    return { g, m: g.mission!, b };
  };
  it("changes the guard, and has every man back on his beat afterwards", () => {
    const { g, m } = beat("relief");
    const away = () => enemies(g).filter((p) => p.hp > 0 && (m.roles[p.id] as Sentry)?.errand);
    const men = away();
    expect(men.length).toBeGreaterThan(3);
    const beats = men.map((p) => (m.roles[p.id] as Sentry).errand!.back);
    step(g, 20 * 30);
    // They have gone to the rear or turned their backs on the field.
    for (const p of away()) expect(p.x > 55 || Math.sin(p.yaw) > 0.3, `${p.id} at ${p.x},${p.z}`).toBe(true);
    step(g, 12 * 30);
    expect(away()).toHaveLength(0);
    expect(men.map((p) => (m.roles[p.id] as Sentry).route)).toEqual(beats);
  });
  it("sends the officer down the line with a lantern", () => {
    const { g, m } = beat("round");
    const man = g.players[m.lanterns![0]];
    let west = man.x;
    step(g, raidBeatRules.round * 30, {}, () => (west = Math.min(west, man.x)));
    expect(west).toBeLessThan(46);
    expect(alarm(g)).toBe(false);
  });
  it("makes them deaf and half blind while our shells come over", () => {
    const { g, man } = alone();
    near(g, -14);
    // Running up behind him.
    const listen = () => {
      (g.mission!.roles[man.id] as Sentry).doubt = 0;
      step(g, 20, { x: 0, z: 0, sprint: true, yaw: 0 }, () => Object.assign(g.players[0], { z: -3, x: 45, vz: -5 }));
      return (g.mission!.roles[man.id] as Sentry).doubt;
    };
    man.yaw = Math.PI;
    const plain = listen();
    g.mission!.tally.ducks = g.tick + 300;
    expect(listen()).toBeLessThan(plain * 0.6);
  });

  it("draws other guards for another raid, and the same for the same one", () => {
    const beats = (seed: number) => {
      const g = new Game(new WorldCollision(raid), true, 14400, seed, {}, { map: raid, humanPlayerIds: [0], humanTeam: "blue" });
      g.stepPlayers(new Map([[0, idle()]]));
      return enemies(g)
        .filter((p) => p.hp > 0)
        .map((p) => `${p.x.toFixed(0)},${p.z.toFixed(0)}`)
        .join(" ");
    };
    expect(beats(4)).toBe(beats(4));
    expect(beats(4)).not.toBe(beats(5));
  });

  it("shows a man who moves under a flare from far off, and not one who stands still", () => {
    const { g, man } = alone();
    const p = g.players[0];
    Object.assign(man, { x: 40, z: -5, y: groundHeight(40, -5, g.map), yaw: -Math.PI / 2 });
    Object.assign(p, { x: 5, z: -5, y: groundHeight(5, -5, g.map) });
    g.flares.flares.push({ id: 1, team: "red", actor: man.id, x: 5, z: -5, heading: 0, burstAt: g.tick - 30, endsAt: g.tick + 300 });
    Object.assign(p, { vx: 2, vz: 0 });
    expect(sightOf(g, man, p)).toBeGreaterThan(0);
    Object.assign(p, { vx: 0 });
    expect(sightOf(g, man, p)).toBe(0);
  });

  it("keeps the raid secret when the man running for the gong is stopped", () => {
    const { g, man } = alone();
    near(g, -4);
    const runs = () => g.mission!.roles[man.id]?.kind === "gong";
    const events = step(g, 200, {}, () => {
      g.players[0].hp = 100;
      if (runs()) g.damage(man, 999, 0, null);
    });
    const phases = events.flatMap((e) => (e.type === "mission" ? [e.phase] : []));
    expect(phases).toContain("stir");
    expect(phases).toContain("calm");
    step(g, 900, { prone: true });
    expect(alarm(g)).toBe(false);
  });

  it("sends the guards out of their trench after a man in the open", () => {
    const { g, man } = alone();
    const p = g.players[0];
    Object.assign(p, { x: 30, z: -10, y: groundHeight(30, -10, g.map) });
    g.mission!.roles[man.id] = { kind: "hunt" };
    g.commandOverride = undefined;
    // Out of sight and unarmed, so he has to come up to him.
    let nearest = 99;
    step(g, 600, { prone: true }, () => {
      p.hp = 100;
      man.ammo = man.reserve = 0;
      nearest = Math.min(nearest, dist(p, man));
    });
    expect(nearest).toBeLessThan(8);
  });

  it("blacks out the line from one generator, and brings men with lanterns to look", () => {
    const g = run(raid);
    step(g, 60);
    const lamp = nightLamps(g.map).find((l) => l.kind === "electric")!;
    const under = { x: lamp.x + 0.9, z: lamp.z };
    const before = sightLimit(g, under);
    expect(g.mission!.tally.beamX).toBeDefined();
    stand(g, "power");
    step(g, lightsOutRules.powerTicks + 2, { interact: true, crouch: true }, () => (g.players[0].hp = 100));
    expect(goal(g, "power").done).toBe(true);
    // Not a job that has to be done.
    expect(goal(g, "home").open).toBe(false);
    expect(g.mission!.tally.beamX).toBeUndefined();
    expect(sightLimit(g, under)).toBeLessThan(before / 3);
    expect(g.mission!.lanterns).toHaveLength(2);
    // They get there, going round by the trenches.
    sendAway(g.players[0]);
    const men = g.mission!.lanterns!.map((id) => g.players[id]);
    const from = men.map((p) => dist(p, goal(g, "power")));
    step(g, 1500);
    for (const [i, p] of men.entries()) expect(dist(p, goal(g, "power"))).toBeLessThan(Math.max(8, from[i] / 2));
  });

  it("shows nobody lying flat in the searchlight, and anybody else", () => {
    const { g, man } = alone();
    const p = g.players[0];
    Object.assign(man, { x: 40, z: -5, y: groundHeight(40, -5, g.map), yaw: -Math.PI / 2 });
    Object.assign(p, { x: 26, z: -5, y: groundHeight(26, -5, g.map), vx: 0, vz: 0, crouched: true });
    Object.assign(g.mission!.tally, { beamX: 26, beamZ: -5 });
    expect(sightOf(g, man, p)).toBeGreaterThan(0);
    p.prone = true;
    expect(sightOf(g, man, p)).toBe(0);
  });

  it("has a dugout a man can walk into, whose sleepers wake to steps but not to a man bent low", () => {
    const at = (x: number, z: number) => ({ x, z, y: groundHeight(x, z, raid) });
    const way = pathfind(at(69, -20), at(84, -26), raid, true);
    expect(way.length).toBeGreaterThan(1);
    expect(groundHeight(84, -26, raid)).toBeCloseTo(room.floor);
    for (const crouch of [true, false]) {
      const g = run(raid);
      step(g, 30);
      const m = g.mission!;
      expect(m.asleep).toHaveLength(2);
      for (const p of enemies(g)) if (p.hp > 0 && !m.asleep!.includes(p.id)) sendAway(p);
      Object.assign(g.players[0], at(83, -26), { yaw: 0, fall: null, hop: null });
      let turn = 0;
      step(g, 1, { crouch });
      for (let t = 0; t < 120; t++) {
        if (t % 25 === 0) turn = turn === 1 ? -1 : 1;
        g.stepPlayers(new Map([[0, { ...idle(), x: turn * 0.7, crouch }]]));
      }
      expect(m.asleep!.length, crouch ? "low" : "walking")[crouch ? "toBe" : "toBeLessThan"](2);
    }
  });

  it("leaves no way through the German wire but the patrol's gate and the two drains", () => {
    const gaps: number[] = [];
    for (let z = -44.25; z <= 46; z += 0.5) {
      let shut = false;
      for (let x = 30; x <= 46 && !shut; x += 0.25) shut = inWire(x, z, raid, "blue");
      if (!shut) gaps.push(z);
    }
    expect(gaps.length).toBeGreaterThan(0);
    for (const z of gaps) if (!drains.some((d) => Math.abs(z - d.z) < d.d / 2)) expect(Math.abs(z - 41)).toBeLessThan(4);
  });

  it("gives any kit wire cutters, and is won with the line cut, the plans taken and everyone home", () => {
    const g = run(raid, [0, 1]);
    for (const p of enemies(g)) sendAway(p);
    const p = g.players[0],
      belt = g.map.wireBelts!.find((b) => b.team === "red")!;
    Object.assign(p, { x: belt.x - belt.w / 2 - 0.5, z: belt.z, y: groundHeight(belt.x - 2, belt.z, g.map) });
    step(g, 90, { interact: true });
    expect(g.map.destruction?.wire?.[belt.id]).toBeTruthy();
    for (const id of ["line", "plans"]) {
      expect(goal(g, "home").open).toBe(false);
      stand(g, id);
      step(g, 160, { interact: true });
      expect(goal(g, id).done).toBe(true);
    }
    expect(goal(g, "home").open).toBe(true);
    // Nobody left to be sure of them, in the dugout or out of it.
    expect(g.mission!.tally.unseen).toBeUndefined();
    Object.assign(p, { x: -45, y: groundHeight(-45, 0, g.map), z: 0 });
    Object.assign(g.players[1], { x: 40, y: groundHeight(40, 4, g.map), z: 4 });
    step(g, 5);
    expect(g.mission!.result).toBeUndefined();
    Object.assign(g.players[1], { x: -45, y: groundHeight(-45, -2, g.map), z: -2 });
    step(g, 5);
    expect(g.mission!).toMatchObject({ result: "won", reason: "You were home before they knew" });
    expect(g.mission!.tally.unseen).toBe(1);
    expect(raidReport(g)).toEqual([
      ["Guards who saw you", "None"],
      ["Dugout", "In and out unseen"],
      ["Germans killed", "0"],
      ["Shots fired", "0"],
      ["Home", "2 of 2"],
    ]);
  });

  it("cuts the wire in front of him before he drags off a man who fell beside it", () => {
    const { g, man } = alone();
    const p = g.players[0],
      belt = g.map.wireBelts!.find((b) => b.team === "red" && b.z === -13)!;
    const at = { x: belt.x + belt.w / 2 + 0.5, z: belt.z };
    Object.assign(p, at, { y: groundHeight(at.x, at.z, g.map) });
    Object.assign(man, { x: at.x + 0.6, z: at.z, y: p.y });
    g.damage(man, 999, 0, null);
    step(g, 30);
    expect(bodyInReach(g, p)).toBeUndefined();
    step(g, 90, { interact: true });
    expect(g.map.destruction?.wire?.[belt.id]).toBeTruthy();
    expect(bodyInReach(g, p)).toBe(man);
  });

  it("can be won by a careful party on Easy", () => {
    const g = new Game(
      new WorldCollision(raid),
      true,
      30 * 900,
      2,
      { difficulty: "recruit" },
      { map: raid, humanPlayerIds: [0, 1], humanTeam: "blue" },
    );
    const raider = raidParty({ lane: -3 });
    while (g.phase === "playing" && !g.mission!.result) g.stepPlayers(new Map([0, 1].map((id) => [id, raider(g, g.players[id])])));
    expect(g.mission!).toMatchObject({ result: "won" });
  }, 60_000);

  it("starts a failed raid again in the trench, or with the plans in hand", () => {
    const again = (step: string, seed: number, seats: number[]) =>
      new Game(
        new WorldCollision(raid),
        true,
        30 * 900,
        seed,
        { difficulty: "regular" },
        { map: raid, humanPlayerIds: seats, humanTeam: "blue", missionFrom: { step, seed, spent: 3000, goes: 1 } },
      );
    const seats = [0, 1, 2, 3];
    for (const from of missionScript("lights-out").steps!)
      for (let seed = 1; seed <= 8; seed++) {
        const g = again(from.id, seed, seats),
          m = g.mission!;
        for (let i = 0; i < 90; i++) g.stepPlayers(new Map(seats.map((id) => [id, { ...idle(), crouch: true }])));
        expect(m).toMatchObject({ step: from.id, stage: from.id === "plans" ? "home" : "out" });
        expect(m.result).toBeUndefined();
        // A breath to look round in before anybody is sure of them.
        expect(m.tally.shout, `${from.id}, seed ${seed}`).toBeUndefined();
        for (const p of g.players.slice(0, 4)) {
          expect(p.hp).toBe(100);
          expect(blocked(p.x, p.z, 0.3, g.map), `${from.id}, seat ${p.id}`).toBe(false);
        }
        expect(goal(g, "home").open).toBe(from.id === "plans");
      }
    // And it can be finished from there. The scripted pair bring the plans home in
    // about two raids of three, so they get a few goes: one raid turns on where a shot falls.
    const finish = (seed: number) => {
      const g = again("plans", seed, [0, 1]),
        raider = raidParty({ lane: -3 });
      while (g.phase === "playing" && !g.mission!.result) g.stepPlayers(new Map([0, 1].map((id) => [id, raider(g, g.players[id])])));
      return g.mission!;
    };
    let m = finish(1);
    for (let seed = 2; seed <= 6 && m.result !== "won"; seed++) m = finish(seed);
    expect(m).toMatchObject({ result: "won" });
    expect(m.took).toBeGreaterThan(3000);
  }, 180_000);

  it("gives a latecomer the raider's kit beside a mate, who may be lying in a drain", () => {
    const setup = { ...coopSetup("night-raid", false, false), mode: "mission" as const };
    const room = new CoopRoom(["rifleman"], 907, setup, raid, 0, 0.5, 1, 42);
    let now = 1000;
    for (let i = 0; i < 20; i++) room.step((now += 17));
    const [first, second] = room.game.players,
      d = drains[0];
    Object.assign(first, { x: d.x, z: d.z, y: groundHeight(d.x, d.z, raid), prone: true });
    room.join(1, "marksman");
    for (let i = 0; i < 20; i++) room.step((now += 17));
    expect(second).toMatchObject({ x: first.x, z: first.z, club: true, slung: true, smokes: 5 });
    for (let i = 0; i < 60; i++) {
      room.input(1, { sequence: i + 1, command: { ...idle(), x: 1 } } as Parameters<CoopRoom["input"]>[1], now);
      room.step((now += 17));
    }
    expect(second.x).toBeGreaterThan(d.x + 2);
  });

  it("finds the theft out after a while, later with the telephone dead and soon where a guard has shouted", () => {
    const { clean, cut, messy } = lightsOutRules.found;
    const taken = (before: (g: Game) => void) => {
      const { g, man } = alone();
      Object.assign(man, { x: 60, z: 40, y: groundHeight(60, 40, g.map) });
      before(g);
      stand(g, "plans");
      step(g, lightsOutRules.plansTicks + 1, { interact: true });
      return { g, left: g.mission!.tally.found - g.tick };
    };
    const plain = taken(() => {});
    expect(plain.left).toBeGreaterThan(clean - 5);
    expect(plain.left).toBeLessThanOrEqual(clean);
    expect(plain.g.mission!.deadline).toBe(plain.g.mission!.tally.found);
    expect(taken((g) => (goal(g, "line").done = true)).left).toBeGreaterThan(clean + cut - 5);
    expect(taken((g) => (g.mission!.tally.messy = 1)).left).toBeLessThanOrEqual(messy);
    // The wall of shells goes up behind them once it is.
    const { g } = plain;
    sendAway(enemies(g).find((p) => p.hp > 0)!);
    g.mission!.tally.found = g.tick + 20;
    const events = step(g, 200, {}, () => (g.players[0].hp = 100));
    expect(alarm(g)).toBe(true);
    expect(g.mission!.deadline).toBeUndefined();
    expect(events.filter((e) => e.type === "mission" && e.phase === "burst").length).toBeGreaterThan(5);
  });

  it("keeps the shells of the box off the party and the way home", () => {
    let seed = 1;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (const party of [
      [{ x: 86, z: -27 }],
      [
        { x: 61, z: 4 },
        { x: 20, z: -30 },
      ],
      [{ x: 0, z: 30 }],
    ]) {
      const shells = Array.from({ length: 300 }, () => boxShell({ random, map: raid }, party)).filter((s) => !!s);
      expect(shells.length).toBeGreaterThan(150);
      for (const s of shells)
        for (const p of party)
          for (let t = 0; t <= 1; t += 0.05)
            expect(Math.hypot(p.x + (jumpOff.x - p.x) * t - s.x, p.z + (jumpOff.z - p.z) * t - s.z)).toBeGreaterThan(19.9);
    }
  });

  it("starts with the club in hand and the rifle on the back, without a whistle or flares", () => {
    for (const stepTicks of [1, 0.5] as const) {
      const { g, man } = alone("regular", stepTicks);
      near(g, -11.2);
      const p = g.players[0];
      p.yaw = 0;
      man.yaw = Math.PI;
      expect(p).toMatchObject({ slung: true, club: true, smokes: 5 });
      // Face to face there is no knife: the trigger swings the club.
      Object.assign(p, { z: -9, yaw: 0 });
      const swung = step(g, 20, { fire: true, whistle: true, flare: { x: 0, z: 0 } });
      expect(swung.filter((e) => e.type === "melee" && e.phase === "start")).toMatchObject([{ kind: "club" }]);
      expect(swung.some((e) => e.type === "fire" || e.type === "flare" || e.type === "muster")).toBe(false);
      expect(man.hp).toBeLessThanOrEqual(0);
      // The rifle's key takes it off his back, and puts it back.
      const { ammo } = p;
      step(g, 60);
      step(g, 1 / stepTicks, { equip: "primary" });
      expect(p.slung).toBeUndefined();
      step(g, 60);
      step(g, 3, { fire: true, pitch: 1 });
      expect(p.ammo).toBe(ammo - 1);
      step(g, 60);
      step(g, 1, { equip: "primary" });
      expect(p.slung).toBe(true);
    }
  });

  it("sends a guard to look where an empty tin comes down", () => {
    const { g, man } = alone();
    near(g, 4);
    Object.assign(man, { yaw: 0, z: -10 });
    g.mission!.roles[man.id] = sentry([{ x: 45, y: man.y, z: -10, yaw: 0 }]);
    // Down the trench, over his head.
    const events = step(g, 1, { smoke: true, crouch: true, pitch: 0.35 });
    events.push(...step(g, 75, { prone: true }));
    const tin = events.find((e) => e.type === "mission" && e.phase === "tin");
    expect(tin).toBeDefined();
    expect(g.smokeClouds).toHaveLength(0);
    expect(g.players[0].smokes).toBe(4);
    const role = g.mission!.roles[man.id] as Sentry;
    expect(role.doubt).toBeGreaterThan(0.5);
    expect(role.sureAt).toBeUndefined();
    const at = tin!.type === "mission" && tin!.phase === "tin" ? tin!.at : man;
    const from = dist(man, at);
    step(g, 90, { prone: true });
    if (from > 4) expect(dist(man, at)).toBeLessThan(from - 1);
  });

  it("drags a body out of sight", () => {
    const { g, man } = alone();
    near(g, -11.4);
    const p = g.players[0];
    p.yaw = Math.PI;
    step(g, 60, { melee: true, crouch: true });
    expect(man.hp).toBeLessThanOrEqual(0);
    const from = { x: man.x, z: man.z };
    step(g, 100, { interact: true, z: -1 });
    expect(p.tending).toMatchObject({ target: man.id, body: true });
    expect(dist(man, from)).toBeGreaterThan(3);
    expect(dist(man, p)).toBeLessThan(2);
    step(g, 2);
    expect(p.tending ?? null).toBeNull();
    const there = { x: man.x, z: man.z };
    step(g, 30, { z: -1 });
    expect(dist(man, there)).toBeLessThan(0.01);
  });
});

describe("Burn the Airship", () => {
  it("fields only the players and the crew, and brings no one back up", () => {
    const g = run(airship, [0, 1]);
    step(g, 5);
    expect(players(g).map((p) => p.id)).toEqual([0, 1]);
    expect(g.players.filter((p) => p.team === "blue" && !p.away)).toHaveLength(2);
    expect(enemies(g).filter((p) => p.hp > 0)).toHaveLength(
      Math.round(airshipRules.guards.regular + airshipRules.guardsEach.regular) +
        rideRules.lookouts.regular +
        (g.mission!.tally.officer === undefined ? 0 : 1),
    );
    const guard = enemies(g).find((p) => p.hp > 0)!;
    g.damage(guard, 999, 0, null);
    step(g, 600);
    expect(guard.hp).toBeLessThanOrEqual(0);
  });

  it("starts them on their feet and free to walk", () => {
    const g = run(airship, [0, 1, 2, 3]);
    const from = g.players.slice(0, 4).map((p) => p.x);
    step(g, 60, { x: 1 });
    for (const [i, x] of from.entries()) expect(Math.abs(g.players[i].x - x), `player ${i}`).toBeGreaterThan(2);
  });

  it("is won by the engine car, the bombs, the wheel, a run from the fire and a jump", () => {
    const g = run();
    const m = g.mission!;
    step(g, 2);
    expect(goal(g, "wheel").open).toBe(false);
    work(g, "racks-2");
    work(g, "racks-1");
    expect(m.tally.leap).toBeDefined();
    expect(goal(g, "wheel").open).toBe(false);
    step(g, 2, {}, () => clear(g));
    for (const q of m.goals.filter((q) => isTask(q.id))) work(g, q.id);
    expect(goal(g, "wheel").open).toBe(false);
    work(g, "car");
    // Back along the gangway before it goes.
    step(g, jobRules.fuseTicks + 5, { z: 1 }, () => clear(g));
    expect(g.players[0].hp).toBeGreaterThan(0);
    expect(goal(g, "wheel").open).toBe(true);
    work(g, "wheel");
    // Standing at it he has hold of it, and she comes round the quicker.
    steer(g);
    expect(m.stage).toBe("burning");
    // They met bow to bow, so the way off is the tail.
    expect(goal(g, "jump").x).toBeLessThan(0);
    expect(fireLine(m)).toMatchObject({ way: -1 });
    // No key to hold: he runs on past the end of the walk.
    Object.assign(g.players[0], { x: -56, y: 12.75, z: -0.9, fall: null, hop: null });
    const events = step(g, 60, { x: -1, sprint: true });
    expect(events.some((e) => e.type === "mission" && e.phase === "away")).toBe(true);
    expect(m.result).toBe("won");
    const y = g.players[0].y;
    const end = step(g, fireRules.curtain * 30 + 10);
    expect(g.players[0].y).toBeLessThan(y - 40);
    expect(g.players[0].hp).toBeGreaterThan(0);
    expect(end.some((e) => e.type === "end" && e.winner === "blue")).toBe(true);
  });

  it("holds a man to his work at 60 Hz, and takes as long over it", () => {
    const g = run(airship, [0], "regular", true, 0.5);
    step(g, 4);
    stand(g, "racks-1");
    const { x, z } = g.players[0],
      from = g.tick;
    while (!goal(g, "racks-1").done && g.tick < 400) step(g, 1, { interact: true, z: -1 }, () => clear(g));
    expect(g.tick - from).toBeCloseTo(jobRules.leverTicks, -0.5);
    expect(Math.hypot(g.players[0].x - x, g.players[0].z - z)).toBeLessThan(0.3);
  });

  it("drops the engine car off her, with whoever is still in it", () => {
    const g = run(airship, [0, 1]);
    step(g, 2);
    const boxes = g.map.boxes.length;
    work(g, "car");
    Object.assign(g.players[1], { x: -30, y: 0, z: 0 });
    step(g, jobRules.fuseTicks + 1, {}, () => clear(g));
    expect(g.map.boxes.length).toBeLessThan(boxes - 10);
    // He went with it, and is back beside his friend: a job done brings back whoever was lost.
    expect(g.players[0].lastDeath?.weapon).toBe("The engine car");
    expect(g.players[0].hp).toBeGreaterThan(0);
    expect(g.players[0].z).toBeCloseTo(g.players[1].z, 0);
  });

  it("goes wrong twice on the way round, and waits for an engine or the ropes", () => {
    const seen = new Set<string>();
    for (let first = 0; first < 3; first++) {
      const g = run(),
        m = g.mission!;
      step(g, 2);
      Object.assign(m.tally, { trouble1: first, trouble2: (first + 1) % 3 });
      Object.assign(goal(g, "wheel"), { open: true });
      work(g, "wheel");
      const { events, held } = steer(g);
      const went = events.flatMap((e) => (e.type === "mission" && e.phase === "stage" && e.stage ? [e.stage] : []));
      const wrong = went.filter((s) => (troubles as readonly string[]).includes(s));
      expect(wrong).toEqual([troubles[first], troubles[(first + 1) % 3]]);
      expect(held).toEqual(wrong.filter((s) => s !== "rake"));
      expect(went.filter((s) => s === "rush")).toHaveLength(1);
      expect(m.stage).toBe("burning");
      for (const s of wrong) seen.add(s);
    }
    expect(seen.size).toBe(3);
  });

  it("has a floor and room to stand wherever something has to be put right", () => {
    const g = run();
    step(g, 2);
    for (const { x, y, z } of troublePlaces) {
      Object.assign(g.players[0], { x, y, z, vx: 0, vz: 0, fall: null, hop: null });
      step(g, 20, {}, () => clear(g));
      expect(g.players[0]).toMatchObject({ x: expect.closeTo(x, 0), y: expect.closeTo(y, 1), z: expect.closeTo(z, 0) });
    }
  });

  it("is torn open by an aeroplane once the wheel is open: a drop to the catwalk, or one girder across", () => {
    const g = run();
    const m = g.mission!;
    step(g, 2);
    const p = g.players[0];
    const put = (x: number, y: number, z: number) => Object.assign(p, { x, y, z, vx: 0, vz: 0, fall: null, hop: null, hp: 100 });
    // Whole until then, in every piece.
    put(16, 0, 0);
    step(g, 10, {}, () => clear(g));
    expect(p.y).toBeCloseTo(0, 1);
    goal(g, "wheel").open = true;
    // It waits for him to be clear of the place.
    step(g, 90, {}, () => clear(g));
    expect(m.tally.dive).toBeUndefined();
    put(8, 0, 0);
    const events = step(g, (crashRules.flight + 0.2) * 30, {}, () => clear(g));
    expect(events.flatMap((e) => (e.type === "mission" && e.phase === "stage" ? [e.stage] : []))).toEqual(["dive", "torn"]);
    expect(p.hp).toBe(100);
    // Nothing left to stand on but the girder.
    put(16, 0, 1);
    step(g, 60, {}, () => clear(g));
    expect(p.y).toBeCloseTo(undersideLevel, 1);
    expect(p.hp).toBe(100);
    // Wherever he steps off he lands on the catwalk, and can walk on from there.
    for (const [x, y, z] of [
      [16, 5.1, 0.4],
      [18.3, 0, 0.7],
      [16.5, 0, -1.7],
      [14, 0, -1.9],
      [15, 5.1, -1.4],
      [18.4, 0, 1.4],
    ]) {
      put(x, y, z);
      step(g, 60, {}, () => clear(g));
      expect(p.y, `from ${x}, ${y}, ${z}`).toBeCloseTo(undersideLevel, 1);
      const before = p.x;
      step(g, 30, { x: 1 }, () => clear(g));
      expect(p.x - before, `from ${x}, ${y}, ${z}`).toBeGreaterThan(2);
    }
    put(torn.x0 - 1, 0, girder.z);
    step(g, 90, { x: 1 }, () => clear(g));
    expect(p.x).toBeGreaterThan(torn.x1);
    expect(p.y).toBeCloseTo(0, 1);
  });

  it("starts a failed party again on her back, and later by the hole with only the wheel to take", () => {
    const again = (step: string) =>
      new Game(
        new WorldCollision(airship),
        true,
        14400,
        99,
        { difficulty: "regular" },
        { map: airship, humanPlayerIds: [0, 1], humanTeam: "blue", missionFrom: { step, seed: 7, spent: 3000, goes: 1 } },
      );
    for (const step1 of ["aboard", "wheel"]) {
      const g = again(step1),
        m = g.mission!;
      const at = g.players.slice(0, 2).map(({ x, y }) => ({ x, y }));
      step(g, 60, {}, () => clear(g));
      expect(m.stage).toBe("jobs");
      expect(m.step).toBe(step1);
      for (const [i, p] of g.players.slice(0, 2).entries()) {
        expect(p.hp).toBeGreaterThan(0);
        expect(p.aloft).toBeFalsy();
        expect(p.x).toBeCloseTo(at[i].x, 0);
        expect(p.y).toBeCloseTo(at[i].y, 1);
      }
      expect(goal(g, "wheel").open).toBe(step1 === "wheel");
    }
    const g = again("wheel");
    step(g, 2);
    // The deck is gone already, and so is the engine car; the fight for the wheel can begin.
    Object.assign(g.players[0], { x: 16, y: 0, z: 1, fall: null, hop: null });
    step(g, 60, {}, () => clear(g));
    expect(g.players[0].y).toBeCloseTo(undersideLevel, 1);
    expect(g.map.boxes.some((b) => /^zep-torn-/.test(b.id ?? ""))).toBe(false);
    work(g, "wheel");
    expect(steer(g).events.length).toBeGreaterThan(0);
    expect(g.mission!.stage).toBe("burning");
  });

  it("puts someone who joins half way where he can go on: on a wing, by a friend, or on her back with everyone gone", () => {
    const seat = (g: Game, to: number[]) => g.humanPlayerIds.splice(0, 9, ...to);
    // Gone from the ride once he had jumped, and somebody else in his seat before it is over.
    const g = run(airship, [0, 1]);
    g.mission!.tally.ride = g.tick - 32 * 30;
    step(g, 3);
    expect(g.players[1].aloft).toBe(true);
    seat(g, [0]);
    step(g, 3);
    expect(g.players[1].away).toBe(true);
    seat(g, [0, 1]);
    step(g, 5);
    expect(g.players[1].aloft).toBe(true);
    step(g, 6 * 30, {}, () => clear(g));
    expect(g.mission!.stage).toBe("jobs");
    for (const p of g.players.slice(0, 2)) expect(p).toMatchObject({ hp: 100, y: zeppelinLevels.top });
    // Beside a friend at the wheel, and beside one in the hole's catwalk.
    for (const at of [
      { x: goal(g, "wheel").x - 1, y: goal(g, "wheel").y, z: 0 },
      { x: 16, y: goal(g, "wheel").y, z: 0.8 },
    ]) {
      seat(g, [0]);
      step(g, 3, {}, () => clear(g));
      Object.assign(g.players[0], at, { fall: null, hop: null });
      step(g, 10, {}, () => clear(g));
      seat(g, [0, 1]);
      step(g, 30, {}, () => clear(g));
      const [a, b] = g.players;
      expect(b.hp).toBe(100);
      expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(2);
    }
    // She burns, and his friend has jumped already or is down: he starts by the way off.
    seat(g, [0]);
    meet(g);
    expect(g.mission!.stage).toBe("burning");
    g.damage(g.players[0], 999, -1, null);
    seat(g, [0, 1]);
    step(g, 10);
    expect(g.players[1]).toMatchObject({ hp: 100, y: zeppelinLevels.top });
    expect(fireBehind(g.mission!, g.players[1])).toBeGreaterThan(20);
  });
  it("brings the aeroplane in without a jump, nose first into her side", () => {
    let last = diver(0);
    expect(Math.hypot(last.x, last.z)).toBeGreaterThan(200);
    for (let t = 0; t <= crashRules.flight + 1; t += 1 / 30) {
      const at = diver(t);
      expect(Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z)).toBeLessThan(2.4);
      last = at;
    }
    expect(last.x).toBeGreaterThan(torn.x0);
    expect(last.x).toBeLessThan(torn.x1);
    expect(Math.cos(last.yaw)).toBeLessThan(-0.9);
    expect(last.pitch).toBeLessThan(0);
  });

  it("spares a man who keeps his head down from the next airship's gunners", () => {
    for (const crouched of [false, true]) {
      const g = run();
      const m = g.mission!;
      step(g, 2);
      Object.assign(goal(g, "wheel"), { open: true });
      work(g, "wheel");
      m.tally.rake = g.tick;
      step(g, (wheelRules.rake.warn + wheelRules.rake.burst) * 30, { crouch: crouched }, () => clear(g));
      expect(g.players[0].hp === 100, `crouched ${crouched}`).toBe(crouched);
    }
  });

  it("turns slower with nobody at the wheel, and is cut free by a man left alone with it", () => {
    const g = run();
    step(g, 2);
    Object.assign(goal(g, "wheel"), { open: true });
    work(g, "wheel");
    const turned = (x: number) => {
      const before = g.mission!.tally.ram;
      step(g, 60, {}, () => {
        clear(g);
        Object.assign(g.players[0], { x, y: goal(g, "wheel").y, z: 0, hp: 100 });
      });
      return g.mission!.tally.ram - before;
    };
    expect(turned(54.6) / turned(50)).toBeCloseTo(wheelRules.held, 1);
    const crew = enemies(g)[0];
    const events = step(g, wheelRules.cutTicks + 5, {}, () => {
      Object.assign(g.players[0], { x: -50, y: 0, z: 0 });
      Object.assign(crew, { hp: 100, away: undefined, downed: null, x: 54.6, y: goal(g, "wheel").y, z: 0 });
    });
    expect(events.some((e) => e.type === "mission" && e.phase === "lost")).toBe(true);
    expect(goal(g, "wheel")).toMatchObject({ done: false, open: true, progress: 0 });
    const left = g.mission!.tally.ram;
    expect(left).toBeGreaterThan(0);
    step(g, 60, {}, () => clear(g));
    expect(g.mission!.tally.ram).toBeLessThan(left);
  });

  it("is lost when everyone is down, once the last man can drag himself up no more", () => {
    const alone = run();
    step(alone, 2, {}, () => clear(alone));
    alone.damage(alone.players[0], 150, -1, null);
    expect(alone.players[0].downed).toBeTruthy();
    step(alone, 120, { interact: true }, () => clear(alone));
    expect(alone.players[0].downed).toBeFalsy();
    expect(alone.players[0].hp).toBeGreaterThan(30);

    const pair = run(airship, [0, 1]);
    step(pair, 2);
    pair.damage(pair.players[0], 150, -1, null);
    step(pair, 30, { interact: true }, () => clear(pair));
    expect(pair.mission!.result).toBeUndefined();
    expect(pair.players[0].downed).toBeTruthy();
    pair.mission!.winds = 0;
    pair.damage(pair.players[1], 150, -1, null);
    const end = step(pair, 300, {}, () => clear(pair));
    expect(pair.mission!.result).toBe("failed");
    expect(end.some((e) => e.type === "end" && e.winner === "red")).toBe(true);
  });

  const alight = (humans = [0], difficulty: Difficulty = "regular") => {
    const g = run(airship, humans, difficulty);
    step(g, 2);
    meet(g);
    return g;
  };
  /** From the first tick of the way in. */
  const flying = (humans = [0], difficulty: Difficulty = "regular", still = true, stepTicks: StepTicks = 1) => {
    const g = run(airship, humans, difficulty, still, stepTicks);
    g.mission!.tally.ride = g.tick;
    return g;
  };
  it("flies each player in on a wing, where nothing can hurt him, and puts him on the deck when he jumps", () => {
    const g = flying([0, 1]),
      [a, b] = g.players;
    step(g, 60);
    expect(g.mission!.stage).toBe("ride");
    expect([a, b].map((p) => p.aloft && p.prone)).toEqual([true, true]);
    expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeGreaterThan(10);
    g.damage(a, 500, -1, null);
    expect(a.hp).toBe(100);
    // Too early to jump.
    step(g, 30, { mantle: true });
    expect(a.aloft).toBe(true);
    const shots = step(g, 30 * 20, { fire: true }).filter((e) => e.type === "fire" && e.actor === 0);
    expect(shots.length).toBeGreaterThan(0);
    while (!overDeck(g.mission!, 0, g.tick)) step(g, 1);
    step(g, 1);
    step(g, 1, { mantle: true });
    step(g, Math.ceil(rideRules.drop * 30) + 2);
    expect(a.aloft).toBeUndefined();
    expect(a.y).toBeCloseTo(12.75, 1);
    expect(b.aloft).toBe(true);
    // The other is off whether he jumps or not, and the clock starts then.
    step(g, 30 * 6);
    expect(b.aloft).toBeUndefined();
    expect(g.mission!.stage).toBe("jobs");
    expect(g.tick - g.mission!.began).toBeLessThan(30 * 6);
    step(g, 30);
    for (const p of [a, b]) expect(p.y).toBeCloseTo(12.75, 1);
  });

  it("skips the ride only when everyone still flying asks for it", () => {
    const g = flying([0, 1]);
    for (let i = 0; i < 40; i++)
      g.stepPlayers(
        new Map([
          [0, { ...idle(), interact: true }],
          [1, idle()],
        ]),
      );
    expect(g.mission!.stage).toBe("ride");
    step(g, rideRules.skipTicks + 3, { interact: true });
    expect(g.mission!.stage).toBe("jobs");
    expect(g.players[0].y).toBeCloseTo(12.75, 1);
  });

  it("flies the machines smoothly, clear of the airship and of each other", () => {
    for (let place = 0; place < 4; place++) {
      let last = machine(place, 0);
      for (let t = 1 / 30; t < rideRules.gone; t += 1 / 30) {
        const at = machine(place, t),
          went = Math.hypot(at.x - last.x, at.y - last.y, at.z - last.z);
        expect(went).toBeGreaterThan(0.1);
        expect(went).toBeLessThan(1.4);
        expect(Math.abs(at.roll - last.roll)).toBeLessThan(0.06);
        expect(Math.abs(at.yaw - last.yaw)).toBeLessThan(0.05);
        // Its wheels over the vents on her back, or its wings outside her skin.
        if (Math.abs(at.x) < 80 && Math.hypot(at.z, at.y - 3.4) < 19) expect(at.y - 1.8).toBeGreaterThan(14.6);
        for (let other = 0; other < place; other++) {
          const by = machine(other, t);
          expect(Math.hypot(at.x - by.x, at.y - by.y, at.z - by.z)).toBeGreaterThan(8);
        }
        if (t < rideRules.lost + 9) {
          const e = escort(t);
          expect(Math.hypot(at.x - e.x, at.y - e.y, at.z - e.z)).toBeGreaterThan(8);
        }
        last = at;
      }
    }
  });

  it("burns whoever the fire overtakes, and says it was the fire", () => {
    const g = alight();
    step(g, 60 * 30, {}, () => clear(g));
    expect(g.mission!.result).toBe("failed");
    expect(g.players[0].hp).toBeLessThanOrEqual(0);
    expect(g.players[0].lastDeath?.sourceName).toBe("The fire");
  });

  it("keeps the fire at his heels, slower than he runs, and quicker on the harder levels", () => {
    const speed = (difficulty: Difficulty) => {
      const g = alight([0], difficulty);
      Object.assign(g.players[0], { x: 0, y: 12.75, z: -1.2, fall: null, hop: null });
      const from = (g.mission!.tally.fire = 14);
      step(g, 60, { x: -1 }, () => clear(g));
      return (from - g.mission!.tally.fire) / 2;
    };
    const [easy, normal, hard] = (["recruit", "regular", "veteran"] as const).map(speed);
    expect(easy).toBeLessThan(normal);
    expect(normal).toBeLessThan(hard);
    // A run is 7 m a second.
    expect(hard).toBeLessThan(5.5);
    const g = alight();
    Object.assign(g.players[0], { x: -20, y: 12.75, z: -1.2, fall: null, hop: null });
    g.mission!.tally.fire = 60;
    step(g, 30, {}, () => clear(g));
    // Left far behind, it catches up.
    expect(60 - g.mission!.tally.fire).toBeGreaterThan(fireRules.pace.regular * 1.5);
  });

  it("holds the fire back once for a man who goes down in front of it", () => {
    const g = alight([0, 1]);
    for (const p of g.players.slice(0, 2)) Object.assign(p, { x: -10, y: 12.75, z: -1.2, fall: null, hop: null });
    g.mission!.tally.fire = 6;
    g.damage(g.players[1], 150, -1, null);
    step(g, 5, {}, () => clear(g));
    const from = g.mission!.tally.fire;
    step(g, 60, {}, () => clear(g));
    expect(g.mission!.tally.fire).toBeCloseTo(from, 5);
    step(g, fireRules.mercy, {}, () => clear(g));
    expect(g.mission!.tally.fire).toBeLessThan(from - 2);
  });

  it("drops a length of the walkway in front of him, that a hop clears and a man who misses it climbs out of", () => {
    const g = alight();
    const p = g.players[0];
    Object.assign(p, { x: -22, y: 12.75, z: -1.2, fall: null, hop: null });
    const boxes = g.map.boxes.length;
    step(g, 25, { x: -1 }, () => clear(g));
    expect(g.mission!.tally.walk).toBeDefined();
    expect(g.map.boxes.length).toBeLessThan(boxes);
    g.mission!.tally.fire = 40;
    // Straight on into the hole, and up the far side of it.
    let low = p.y;
    for (let i = 0; i < 200 && p.x > gapAt.x0 - 1; i++) {
      step(g, 1, { x: -1 }, () => clear(g));
      low = Math.min(low, p.y);
    }
    expect(low).toBeCloseTo(gapAt.floor, 1);
    expect(p.y).toBeCloseTo(12.75, 1);
    expect(p.x).toBeLessThan(gapAt.x0);
    // And over it with a run.
    Object.assign(p, { x: -31, y: 12.75, z: -1.2, vx: 0, vz: 0, fall: null, hop: null, mantle: null, nextHop: 0, nextMantle: 0 });
    low = p.y;
    for (let i = 0; i < 60; i++) {
      step(g, 1, { x: -1, sprint: true, mantle: p.x < gapAt.x1 + 0.6 && p.x > gapAt.x1 }, () => clear(g));
      low = Math.min(low, p.y);
    }
    expect(p.x).toBeLessThan(gapAt.x0 - 1);
    expect(low).toBeGreaterThan(12.5);
  });

  it("has the crew throw away the fight and jump too", () => {
    const g = run(airship, [0], "regular", false);
    step(g, 2);
    let shots = 0;
    Object.assign(g.players[0], { x: 40, y: 0, z: 0 });
    meet(g);
    step(g, 60);
    for (let i = 0; i < 25 * 30; i++) {
      // Nothing touches the player, and nobody shoots at him.
      Object.assign(g.players[0], { x: -40, y: 12.75, z: 1.7, hp: 100, downed: null, fall: null });
      shots += step(g, 1).filter((e) => e.type === "fire" && g.players[e.actor]?.team === "red").length;
    }
    expect(shots).toBe(0);
    expect(enemies(g).filter((p) => p.chute !== undefined).length).toBeGreaterThanOrEqual(2);
  });

  it("lets him pull his own cord, and opens by itself if he forgets", () => {
    const falls = (command: Partial<Command>) => {
      const g = alight();
      clear(g);
      Object.assign(g.players[0], { x: -58.5, y: 12.75, z: -0.9, fall: null, hop: null });
      step(g, 25, { x: -1, sprint: true });
      const jumped = g.players[0].chute!;
      step(g, 8 * 30, command);
      return (cordPulled(g.mission!, 0)! - jumped) / 30;
    };
    expect(falls({ interact: true })).toBeLessThan(1.1);
    expect(falls({})).toBeCloseTo(fireRules.cordBy, 0);
  });

  it("can be won by a scripted player from end to end", () => {
    const won = [1, 2, 3, 4].some((seed) => {
      const g = new Game(
        new WorldCollision(airship),
        true,
        14400,
        seed,
        { difficulty: "recruit" },
        {
          map: airship,
          humanPlayerIds: [0],
          humanTeam: "blue",
        },
      );
      const play = missionPlayers(playsItself);
      while (g.phase === "playing" && g.tick < 12000) g.stepPlayers(new Map([[0, play(g, g.players[0])]]));
      return g.mission!.result === "won";
    });
    expect(won).toBe(true);
  }, 60000);
});

describe("Eye in the Sky", () => {
  const spring = missionMap(field("eye-in-the-sky"));
  const own = (g: Game) => g.mission!.planes!.find((q) => q.side === "ours")!;

  it("puts a player alone at the gun and sends one of ours on foot, and a second player takes his place", () => {
    const g = run(spring);
    step(g, 5);
    const [gunner, man] = players(g);
    expect(gunner).toMatchObject({ id: 0, aloft: true, loadout: "support" });
    expect(man.id).toBe(g.mission!.partner);
    expect(man.aloft).toBeUndefined();
    const pair = run(spring, [0, 1]);
    step(pair, 5);
    expect(pair.mission!.partner).toBeUndefined();
    expect(pair.humanPlayerIds.map((id) => !!pair.players[id].aloft)).toEqual([true, false]);
  });

  it("has only the enemy's own tank, with no crew of its men and out of reach until it comes", () => {
    const g = new Game(
      new WorldCollision(spring),
      true,
      14400,
      7,
      {},
      { map: spring, humanPlayerIds: [0], humanTeam: "blue", tanks: true },
    );
    g.mission!.tally.whistle = 1;
    g.tanks.list[0].hp = 10;
    step(g, 60);
    expect(g.tanks.list.map((t) => [t.team, t.driver, t.hp])).toEqual([["red", undefined, tankRules.hp]]);
    expect(g.sidecars.list).toHaveLength(0);
    expect(dist(g.players[g.mission!.tally.casualty], goal(g, "pilot"))).toBeLessThan(0.5);
  });

  it("gives the seat to the other one the next time they go", () => {
    const g = new Game(
      new WorldCollision(spring),
      true,
      14400,
      7,
      {},
      { map: spring, humanPlayerIds: [0, 1], humanTeam: "blue", attempt: 1 },
    );
    // Whatever kit he came with, he has the Lewis gun up there.
    g.selectLoadout(g.players[1], "rifleman");
    step(g, 5);
    expect([0, 1].map((id) => !!g.players[id].aloft)).toEqual([false, true]);
    expect(g.players[1].loadout).toBe("support");
  });

  it("carries the gunner round with the aeroplane, where nothing hits him", () => {
    const g = run(spring);
    step(g, 30);
    const p = g.players[0],
      before = { x: p.x, z: p.z };
    g.damage(p, 500, enemies(g)[0].id, "red");
    step(g, 30);
    expect(p.hp).toBe(100);
    expect(dist(p, before)).toBeGreaterThan(10);
    expect(Math.hypot(p.x - own(g).x, p.z - own(g).z)).toBeLessThan(2.5);
  });

  it("carries him along evenly at 60 Hz, and answers his trigger", () => {
    const g = run(spring, [0], "regular", true, 0.5),
      p = g.players[0];
    step(g, 60);
    for (let i = 0; i < 20; i++) {
      const before = { x: p.x, z: p.z };
      step(g, 1);
      expect(dist(p, before)).toBeGreaterThan(0.2);
      expect(dist(p, before)).toBeLessThan(0.36);
    }
    // Pressed on the half step alone, it still fires on the whole one.
    if (!Number.isInteger(g.tick)) step(g, 1);
    const yaw = own(g).yaw + Math.PI,
      shots = [...step(g, 1, { fire: true, yaw }), ...step(g, 1, { yaw })].filter((e) => e.type === "fire" && e.actor === 0);
    expect(shots.length).toBeGreaterThan(0);
  });

  it("drops its bombs one at a time until they are gone", () => {
    const g = run(spring);
    const thrown = step(g, eyeRules.bombEvery * (eyeRules.bombs + 3), { grenade: true }).filter(
      (e) => e.type === "grenadeThrow" && e.actor === 0,
    );
    expect(thrown).toHaveLength(eyeRules.bombs);
    expect(g.mission!.tally.bombs).toBe(0);
  });

  /** The pilot cut out of the wreck and laid down in the church, as if his bearer had walked there. */
  const bringFirst = (g: Game, who = 1) => {
    const man = g.players[who];
    stand(g, "pilot", who);
    step(g, eyeRules.cutTicks + 4, { interact: true }, () => clear(g));
    expect(g.mission!.tally.pilot).toBe(who);
    step(g, 40, {}, () => clear(g));
    expect(man.equippedSlot).toBe("sidearm");
    const pilot = g.players[g.mission!.tally.casualty];
    expect(dist(pilot, man)).toBeLessThan(1);
    expect(pilot.y - man.y).toBeGreaterThan(1);
    stand(g, "church", who);
    Object.assign(g.mission!.tally, { atX: man.x, atZ: man.z });
    step(g, 2);
    expect(g.mission!.stage).toBe("captive");
  };

  it("is won with the pilot carried to the church and the other brought back from his guards", () => {
    const g = run(spring, [0, 1]),
      m = g.mission!;
    bringFirst(g);
    const captive = g.players[m.tally.captive];
    expect(captive.id).not.toBe(m.tally.first);
    expect(goal(g, "captive")).toMatchObject({ open: true, place: true });
    // With his guards about him nobody can cut his rope; with them gone, anyone can.
    step(g, 2, {}, () => clear(g));
    expect(goal(g, "captive").place).toBeUndefined();
    stand(g, "captive", 1);
    step(g, eyeRules.captive.ropeTicks + 4, { interact: true }, () => clear(g));
    expect(m.tally.freed).toBe(1);
    // He comes along by himself.
    Object.assign(g.players[1], { x: captive.x - 9, z: captive.z });
    const before = dist(captive, g.players[1]);
    step(g, 60, {}, () => clear(g));
    expect(dist(captive, g.players[1])).toBeLessThan(before - 4);
    stand(g, "church", 1);
    Object.assign(captive, { x: g.players[1].x + 2, y: g.players[1].y, z: g.players[1].z });
    step(g, 2);
    expect(m).toMatchObject({ stage: "host", clock: "CAR COMING" });
    expect(m.result).toBeUndefined();
  });

  /** Both airmen in the church, however they came there. */
  const bothIn = (g: Game) => {
    bringFirst(g);
    const m = g.mission!;
    clear(g);
    m.tally.freed = 1;
    stand(g, "church", 1);
    Object.assign(g.players[m.tally.captive], on(spring, church));
    step(g, 2);
    expect(m.stage).toBe("host");
  };

  it("keeps the fog down till both are in, and then sends a hundred men and a tank only the bombs can stop", () => {
    const g = run(spring, [0, 1]),
      m = g.mission!,
      sight = () => fogSight(spring, g.tick, undefined, m.fog);
    const thick = sight();
    expect(thick).toBeLessThan(80);
    bothIn(g);
    expect(sight()).toBeLessThan(thick + 1);
    const seen = new Set<string>();
    let most = 0,
      hunting = 0;
    step(g, 45 * 30, {}, () => {
      const out = enemies(g).filter((p) => p.hp > 0);
      most = Math.max(most, out.length);
      hunting = Math.max(hunting, out.filter((p) => m.roles[p.id]?.kind === "hunt").length);
      for (const p of out) seen.add(`${p.id}`);
      stand(g, "church", 1);
      g.players[1].hp = m.tally.plane = 100;
      m.tally.taking = 0;
    });
    expect(sight()).toBe(Infinity);
    expect(most).toBeGreaterThan(40);
    // Most of them only walk.
    expect(hunting).toBeLessThan(16);
    const walk = enemies(g).filter((p) => p.hp > 0 && m.roles[p.id]?.kind === "host");
    expect(Math.min(...walk.map((p) => p.x))).toBeLessThan(50);
    const [tank] = g.tanks.list,
      at = tank.x;
    expect(at).toBeLessThan(75);
    step(g, 60);
    expect(tank.x).toBeLessThan(at - 1);
    for (let i = 0; i < 3; i++) bombTanks(g, m, tank);
    expect(tank.state).toBe("wreck");
    expect(tanksComing(g, m)).toHaveLength(0);
  });

  it("loses them when the enemy stands in the church and nobody of ours is near", () => {
    const g = run(spring, [0, 1]);
    bothIn(g);
    step(g, eyeRules.host.takes + 90, {}, () => {
      if (g.mission!.result) return;
      Object.assign(g.players[1], { x: -40, z: -40, hp: 100 });
      const foe = enemies(g).find((p) => p.hp > 0);
      if (foe) Object.assign(foe, on(spring, church));
    });
    expect(g.mission).toMatchObject({ result: "failed", reason: "They took the church and both pilots" });
  });

  it("drives them home: the car waits for both airmen and whoever is on foot, and is won at the railhead", { timeout: 30_000 }, () => {
    const g = run(spring, [0, 1]),
      m = g.mission!;
    bothIn(g);
    m.deadline = g.tick + 5 * 30;
    m.tally.squads = 99;
    const quiet = () => {
      clear(g);
      if (!m.result) g.players[1].hp = m.tally.plane = 100;
    };
    step(g, 14 * 30, {}, quiet);
    expect(m.stage).toBe("car");
    const car = g.sidecars.list[0];
    expect(dist(car, stop)).toBeLessThan(5);
    expect(car.seats.driver).toBe(m.tally.mate);
    step(g, 20 * 30, {}, quiet);
    // The airmen are in, and it still stands there for the man on foot.
    expect(m.tally.loaded).toBeGreaterThan(0);
    expect([m.stage, dist(car, stop) < 5]).toEqual(["car", true]);
    const men = [m.tally.first, m.tally.captive].map((id) => g.players[id]);
    for (const p of men) expect(dist(p, car)).toBeLessThan(2.2);
    board(g, car, g.players[1], "gunner");
    for (let i = 0; i < 40 * 30 && !m.result; i++) step(g, 1, {}, quiet);
    expect(m).toMatchObject({ result: "won", reason: "You brought both pilots home" });
    expect(dist(car, railhead)).toBeLessThan(eyeRules.car.home + 1);
    for (const p of men) expect(dist(p, car)).toBeLessThan(2.2);
    // Once more over their heads.
    let near = Infinity;
    for (let i = 0; i < 9 * 30 && g.phase === "playing"; i++) {
      step(g, 1);
      near = Math.min(near, dist(own(g), car));
    }
    expect(m.eye!.way).toBe("past");
    expect(near).toBeLessThan(16);
  });

  it("is lost when the guards reach their trench with him, or a bomb of ours finds him", () => {
    const g = run(spring, [0, 1], "veteran");
    bringFirst(g);
    const from = g.tick;
    // Nobody near them.
    step(g, 100 * 30, {}, () => {
      for (const p of enemies(g)) if (p.hp > 0 && g.mission!.roles[p.id]?.kind !== "guard") g.damage(p, 999, 0, null);
      if (g.mission!.result) return;
      Object.assign(g.players[1], { x: -40, z: -40, hp: 100 });
      g.mission!.tally.plane = 100;
    });
    expect(g.mission).toMatchObject({ result: "failed", reason: "They took the pilot into their trench" });
    expect((g.mission!.took! - from + g.mission!.began) / 30).toBeCloseTo(eyeRules.captive.seconds.veteran, -1);
    const h = run(spring, [0, 1]);
    bringFirst(h);
    const man = h.players[h.mission!.tally.captive];
    h.grenades.push({
      id: 9999,
      actor: 0,
      team: "blue",
      x: man.x + 1,
      y: man.y + 0.3,
      z: man.z,
      vx: 0,
      vy: 0,
      vz: 0,
      bornAt: h.tick,
      explodeAt: h.tick + 1,
      kind: "rifle",
    });
    step(h, 3);
    expect(h.mission).toMatchObject({ result: "failed", reason: "Our own bomb killed the pilot" });
  });

  it("comes in low over our own trench, and the whistle sends them over", () => {
    const g = run(spring, [0, 1]);
    g.mission!.tally.whistle = eyeRules.opening.seconds * 30;
    const out = own(g).x;
    const early = step(g, 60, { grenade: true, fire: true });
    expect(early.some((e) => (e.type === "grenadeThrow" && e.actor === 0) || (e.type === "fire" && e.actor === 0))).toBe(false);
    expect(g.players[0].boundaryWarning ?? null).toBeNull();
    let near = Infinity;
    const rest = step(g, eyeRules.opening.seconds * 30, {}, () => {
      near = Math.min(near, Math.hypot(own(g).x + 40, own(g).z + 13));
    });
    expect(out).toBeLessThan(-150);
    expect(near).toBeLessThan(12);
    expect(rest.some((e) => e.type === "mission" && e.phase === "eye" && e.news === "whistle")).toBe(true);
    expect(g.mission!.stage).toBe("wreck");
  });

  it("lets a player alone go down to the ground and back up to the gun", () => {
    const g = run(spring),
      m = g.mission!;
    step(g, 40);
    const man = g.players[m.partner!],
      stood = { x: man.x, z: man.z };
    man.hp = 70;
    step(g, 1, { equip: "sidearm" });
    step(g, 2);
    const p = g.players[0];
    expect([!!p.aloft, !!man.aloft, Math.round(p.hp / 10)]).toEqual([false, true, 7]);
    expect(dist(p, stood)).toBeLessThan(2);
    expect(p.loadout).not.toBe("support");
    step(g, 60);
    expect(dist(man, own(g))).toBeLessThan(3);
    // On foot 1 is his rifle first.
    step(g, 40, { equip: "sidearm" });
    expect(p.equippedSlot).toBe("sidearm");
    step(g, 1, { equip: "primary" });
    step(g, 40);
    expect(p.aloft).toBeFalsy();
    step(g, 1, { equip: "primary" });
    step(g, 2);
    expect([!!p.aloft, !!man.aloft]).toEqual([true, false]);
    // With a friend along there is nobody to change with.
    const pair = run(spring, [0, 1]);
    step(pair, 40);
    step(pair, 3, { equip: "sidearm" });
    expect(!!pair.players[0].aloft).toBe(true);
  });

  it("leaves the pilot where his bearer is lost, to be taken up again", () => {
    const g = run(spring, [0, 1, 2]),
      man = g.players[1];
    stand(g, "pilot", 1);
    step(g, eyeRules.cutTicks + 4, { interact: true }, () => clear(g));
    expect(g.mission!.tally.pilot).toBe(1);
    const fell = { x: man.x, z: man.z };
    sendAway(man);
    step(g, 2);
    expect(g.mission!.tally.pilot).toBeUndefined();
    const lies = goal(g, "pilot");
    expect(lies).toMatchObject({ open: true, done: false, ticks: eyeRules.liftTicks });
    expect(dist(lies, fell)).toBeLessThan(1);
  });

  it("shows the men on foot whoever the gunner looks at, for a while after", () => {
    const g = run(spring, [0, 1]),
      m = g.mission!;
    step(g, 60);
    const foe = enemies(g).find((p) => p.hp > 0)!,
      look = () => {
        const p = g.players[0];
        const d = dist(p, foe);
        return { yaw: Math.atan2(foe.x - p.x, p.z - foe.z), pitch: Math.atan2(foe.y + 1.2 - (p.y + 1.65), d) };
      };
    let told = 0;
    for (let i = 0; i < 400 && !seenFromAbove(m, foe.id, g.tick); i++)
      told += step(g, 1, look()).filter((e) => e.type === "mission" && e.phase === "marked").length;
    expect(seenFromAbove(m, foe.id, g.tick)).toBe(true);
    expect(told).toBeGreaterThan(0);
    // Away over his shoulder: the mark fades by itself.
    m.eye!.seen = m.eye!.seen.map(([id]) => [id, g.tick]);
    step(g, 4, { yaw: look().yaw + Math.PI, pitch: 0.5 });
    expect(seenFromAbove(m, foe.id, g.tick)).toBe(false);
  });

  it("goes where the gunner sends her, low along his line and up out of the fire, and always clear of the roofs", () => {
    const g = run(spring),
      e = g.mission!.eye!;
    step(g, 30);
    const press = (at: { x: number; z: number }, command: (yaw: number) => Partial<Command>) => {
      const p = g.players[0],
        yaw = Math.atan2(at.x - p.x, p.z - at.z),
        pitch = Math.atan2(groundHeight(at.x, at.z, spring) - (p.y + 1.65), dist(p, at));
      step(g, 1, { yaw, pitch, ...command(yaw) });
    };
    const church = { x: 0, z: -19 };
    press(church, () => ({ interact: true }));
    expect(dist(e.at, church)).toBeLessThan(4);
    step(g, 40 * 30);
    expect(Math.abs(dist(own(g), e.at) - eyeRules.round.radius)).toBeLessThan(6);
    let low = Infinity,
      clear = Infinity;
    press(church, (yaw) => ({ x: Math.sin(yaw), z: -Math.cos(yaw) }));
    expect(e.way).toBe("pass");
    step(g, 12 * 30, {}, () => {
      const p = own(g),
        up = p.y - groundHeight(p.x, p.z, spring);
      low = Math.min(low, up);
      clear = Math.min(clear, 1 - g.collision.ray({ x: p.x - p.vx * 3, y: p.y, z: p.z - p.vz * 3 }, { x: p.x, y: p.y - 2, z: p.z }));
    });
    expect(low).toBeLessThan(24);
    expect(clear).toBeCloseTo(0);
    expect(e.way).toBe("round");
    press(church, (yaw) => ({ x: -Math.sin(yaw), z: Math.cos(yaw) }));
    step(g, 10 * 30);
    expect(own(g).y - groundHeight(own(g).x, own(g).z, spring)).toBeGreaterThan(45);
  });

  it("is driven off alight, comes back once the fire is out, sooner by the gunner's hands, and is lost the next time", () => {
    const seconds = (command: Partial<Command>) => {
      const g = run(spring);
      step(g, 30);
      g.mission!.tally.plane = 0;
      step(g, 2);
      expect(g.mission!.eye!.way).toBe("away");
      expect(g.mission!.result).toBeUndefined();
      const from = g.tick;
      while (g.mission!.eye!.way === "away") step(g, 1, command, () => clear(g));
      g.mission!.tally.plane = 0;
      const back = (g.tick - from) / 30;
      g.mission!.eye!.lost = eyeRules.drivenOff.regular;
      step(g, 2);
      expect(g.mission).toMatchObject({ result: "failed", reason: "Your plane was shot down" });
      return back;
    };
    expect(seconds({})).toBeCloseTo(eyeRules.away.burns, 0);
    expect(seconds({ interact: true })).toBeLessThan(eyeRules.away.beats);
  });

  it("lands a bomb where the ring showed it", () => {
    const g = run(spring);
    step(g, 60);
    const p = g.players[0],
      look = { yaw: own(g).yaw + 1.2, pitch: -0.7 },
      { at } = bombFrom(spring, own(g), look.yaw, look.pitch);
    g.players.forEach((q) => q !== p && (q.away = true));
    const burst = step(g, 200, { ...look, grenade: true }).find((e) => e.type === "grenadeExplosion");
    if (burst?.type !== "grenadeExplosion") throw Error("No bomb");
    expect(dist(burst.at, at)).toBeLessThan(5);
  });

  it.each(["church", "attack"])("starts a failed squad again from its last big step: the %s", { timeout: 30_000 }, (at) => {
    for (const ids of [[0], [0, 1, 2]]) {
      const from = { step: at, seed: 7, spent: 3000, goes: 1 };
      const g = new Game(
        new WorldCollision(spring),
        true,
        30000,
        9,
        {},
        {
          map: spring,
          humanPlayerIds: ids,
          humanTeam: "blue",
          missionFrom: from,
        },
      );
      g.standTo = 0;
      step(g, 40);
      const m = g.mission!,
        men = players(g).filter((p) => !p.aloft);
      expect(m).toMatchObject({ step: at, stage: at === "church" ? "captive" : "host" });
      expect(m.result).toBeUndefined();
      expect(players(g).filter((p) => p.aloft)).toHaveLength(1);
      for (const p of men) {
        expect(p.hp).toBeGreaterThan(0);
        expect(dist(p, church)).toBeLessThan(15);
      }
      // One pilot lies in the church; the other is with his guards, or beside him.
      expect(dist(g.players[m.tally.first], church)).toBeLessThan(6);
      expect(dist(g.players[m.tally.captive], church) < 6).toBe(at === "attack");
      const kinds = new Set(g.players.filter((p) => p.team === "red" && p.hp > 0).map((p) => m.roles[p.id]?.kind));
      expect(kinds.has(at === "church" ? "guard" : "host")).toBe(true);
      expect(kinds.has("post")).toBe(false);
    }
  });

  it("keeps the gun near the ground the gunner looks at, with a little drift, all the way round", () => {
    const g = run(spring),
      m = g.mission!;
    while (m.eye!.way !== "round" && g.tick < 3000) step(g, 1);
    step(g, 60);
    const own = m.planes!.find((q) => q.side === "ours")!,
      p = g.players[0],
      gun = missionScript("eye-in-the-sky").view!.gun!;
    // Well off the middle of her round, on every side of it: where the enemy is.
    for (const [dx, dz] of [
      [22, 0],
      [-22, 0],
      [0, 22],
    ]) {
      const at = { x: m.eye!.at.x + dx, z: m.eye!.at.z + dz, y: 0 };
      at.y = groundHeight(at.x, at.z, spring);
      const yaw = () => Math.atan2(at.x - p.x, p.z - at.z),
        pitch = () => Math.atan2(at.y - p.y, dist(at, p)),
        look = { yaw: yaw(), pitch: pitch() };
      let worst = 0,
        withHer = 0,
        turned = look.yaw;
      step(g, 520, {}, () => {
        worst = Math.max(worst, Math.abs(angleDelta(look.yaw, yaw())), Math.abs(look.pitch - pitch()));
        withHer = Math.max(withHer, Math.abs(angleDelta(turned, yaw())));
        const by = gun(g, p, look)!;
        look.yaw += by.yaw / 30;
        look.pitch += by.pitch / 30;
        turned += own.turn;
      });
      // It slips a little, and never far.
      expect(worst).toBeGreaterThan(0.03);
      expect(worst).toBeLessThan(0.42);
      expect(withHer).toBeGreaterThan(0.7);
    }
  });
  it("gives a player who joins half way what the scripted man had, never a pilot's place", { timeout: 60_000 }, () => {
    const from = (step: string, ids: number[]) => {
      const g = new Game(
        new WorldCollision(spring),
        true,
        30000,
        9,
        {},
        {
          map: spring,
          humanPlayerIds: ids,
          humanTeam: "blue",
          missionFrom: { step, seed: 7, spent: 0, goes: 1 },
        },
      );
      go(g, 30);
      return g;
    };
    const go = (g: Game, n: number) => {
      g.standTo = 0;
      step(g, n);
    };
    for (const at of ["church", "attack"])
      for (const seat of [1, 2, 3]) {
        const g = from(at, [0]),
          m = g.mission!,
          was = { ...g.players[m.partner!] };
        expect([m.tally.first, m.tally.captive].every((id) => id > 3)).toBe(true);
        g.humanPlayerIds.push(seat);
        go(g, 3);
        const p = g.players[seat];
        expect(m.partner).toBeUndefined();
        expect(p.aloft).toBeUndefined();
        expect(p.unarmed).toBeFalsy();
        expect(dist(p, was)).toBeLessThan(3);
        expect(g.players.filter((q) => q.id < 4 && !q.away)).toHaveLength(2);
        // A third is put beside him on foot.
        const third = [1, 2, 3].find((id) => id !== seat)!;
        g.humanPlayerIds.push(third);
        go(g, 3);
        expect(g.players[third]).toMatchObject({ aloft: undefined, hp: 100 });
        expect(dist(g.players[third], p)).toBeLessThan(8);
        // The gunner goes: one of the two has the gun. Then one is left, and keeps his place.
        g.humanPlayerIds.splice(0, 1);
        go(g, 3);
        const up = [seat, third].filter((id) => g.players[id].aloft);
        expect(up).toHaveLength(1);
        g.humanPlayerIds.splice(g.humanPlayerIds.indexOf(up[0]), 1);
        go(g, 3);
        const last = g.players[g.humanPlayerIds[0]];
        expect(last.aloft).toBeUndefined();
        expect(g.players[m.partner!].aloft).toBe(true);
        expect(m.result).toBeUndefined();
      }
  });

  it("can be won by a scripted gunner and the man he covers", { timeout: 60_000 }, () => {
    const g = run(spring, [0], "recruit", false),
      gunner = missionObserver();
    while (g.phase === "playing" && !g.mission!.result && g.tick < 14000) g.stepPlayers(new Map([[0, gunner(g, g.players[0])]]));
    expect(g.mission!.result).toBe("won");
    expect(g.players[0].kills).toBeGreaterThan(0);
  });
});

it("gives a player the class he picked, but for the missions that say they hand out their own", () => {
  const ids = Object.keys(missionBriefs) as MissionId[];
  for (const id of ids)
    for (const humans of [[0], [0, 1]]) {
      const g = run(missionMap(field(id)), humans);
      for (const h of humans) g.selectLoadout(g.players[h], "medic");
      step(g, 30);
      // Alone in Eye in the Sky he goes down on foot too, as the man who was there.
      if (id === "eye-in-the-sky" && humans.length === 1) {
        step(g, 2, { equip: "sidearm" });
        expect(g.players[0].aloft).toBeFalsy();
      }
      expect(
        humans.some((h) => g.players[h].loadout === "medic"),
        `${id}, ${humans.length} playing`,
      ).toBe(classCounts(id, humans.length === 1));
    }
}, 120_000);
