import "./missions/all";
import { missionMap } from "./missions/scripts";
import { beershebaMap } from "./beersheba-map";
import { expect, it } from "vitest";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { groundHeight, playArea, type MapDefinition } from "./map";
import { verdunMap } from "./verdun-map";
import { trenchMap } from "./ypres-map";
import { fortVauxMap } from "./fort-vaux-map";
import { springOffensiveMap } from "./spring-offensive-map";
import { gallipoliMap } from "./gallipoli-map";
import {
  MatchIntro,
  facingYaw,
  fortPlanSVG,
  homeShot,
  introOrders,
  introRules,
  planIntro,
  standToSeconds,
  type IntroHome,
} from "./match-intro";
import { villageMap } from "./village-map";
import { zeppelinMap } from "./zeppelin-map";
import { nightRaidMap } from "./night-map";
import { stEloiMap } from "./st-eloi-map";
import { flareRules } from "./flares";
import { sawmillMap } from "./sawmill-map";

function setUp(map: MapDefinition, humanTeam: "blue" | "red" = "blue", short = false) {
  const collision = new WorldCollision(map);
  const g = new Game(collision, true, 480 * 30, 7, undefined, {
    map,
    humanPlayerIds: [0],
    ambientArtillery: false,
    humanTeam,
    teamSize: 6,
    standTo: standToSeconds(map, short) * 30,
  });
  const area = playArea(g.map);
  const scene = {
    ground: (x: number, z: number) => (g.map.sky ? Number.NaN : groundHeight(x, z, g.map)),
    ray: (a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }) => collision.ray(a, b),
    extent: { x: area.width / 2, z: area.depth / 2 },
    enclosed: !!g.map.fort,
  };
  const p = g.localPlayer;
  const home: IntroHome = { eye: { x: p.x, y: p.y + 1.65, z: p.z }, yaw: p.yaw, pitch: 0, firstPerson: true };
  const plan = planIntro(g, p.team, { short });
  return { g, plan, intro: new MatchIntro(plan, scene), home, scene };
}

it("stands a match to for exactly as long as its intro runs, or not at all behind a zero hour", () => {
  for (const map of [verdunMap, trenchMap, fortVauxMap]) {
    const { g, plan } = setUp(map);
    expect(g.standTo).toBe(plan.length * 30);
    expect(plan.length).toBeGreaterThanOrEqual(introRules.flyMin + introRules.drop);
    expect(plan.length).toBeLessThanOrEqual(introRules.flyMax + introRules.drop);
  }
  const { g, plan } = setUp(springOffensiveMap);
  expect(g.standTo).toBe(0);
  expect(plan.zeroHour).toBe(true);
  // The intro fills the bombardment and ends on the whistle.
  expect(plan.length * 30).toBe(g.offensive!.zeroHour!.at);
});

it("names the place, the armies and the job", () => {
  const { plan } = setUp(gallipoliMap, "red");
  expect(plan.title.ours).toBe("Ottoman Empire");
  expect(plan.title.theirs).toBe("ANZAC");
  expect(plan.title.mode).toBe("DEFEND");
  expect(plan.attacking).toBe(false);
  expect(plan.orders).toMatch(/^Hold /);
  const attack = setUp(gallipoliMap, "blue").plan;
  expect(attack.orders).toMatch(/^Take /);
  expect(introOrders(setUp(verdunMap).g, "blue")).toMatch(/^Take and hold /);
});

// Scripted, so it should be smooth at any frame rate: sampled at 120 Hz, the
// camera's speed and turn never step, only ramp (no cut, no jolt at an
// objective, the title card or the drop).
function smoothness(map: MapDefinition, team: string, intro: MatchIntro, home: IntroHome, length: number) {
  const hz = 120,
    look = (c: { x: number; y: number; z: number; tx: number; ty: number; tz: number }) => {
      const dx = c.tx - c.x,
        dy = c.ty - c.y,
        dz = c.tz - c.z,
        l = Math.hypot(dx, dy, dz);
      return [dx / l, dy / l, dz / l];
    };
  let prev = intro.shot(0, home)!,
    velocity = [0, 0, 0],
    turn = 0,
    worstAcceleration = 0,
    worstTurn = 0,
    fastest = 0;
  for (let i = 1; i < length * hz - 1; i++) {
    const c = intro.shot(i / hz, home)!;
    const v = [(c.x - prev.x) * hz, (c.y - prev.y) * hz, (c.z - prev.z) * hz];
    const a = look(prev),
      b = look(c),
      w = ((Math.acos(Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])) * 180) / Math.PI) * hz;
    if (i > 2) {
      worstAcceleration = Math.max(worstAcceleration, Math.hypot(v[0] - velocity[0], v[1] - velocity[1], v[2] - velocity[2]) * hz);
      worstTurn = Math.max(worstTurn, Math.abs(w - turn) * hz);
    }
    fastest = Math.max(fastest, Math.hypot(...v));
    prev = c;
    velocity = v;
    turn = w;
  }
  expect(worstAcceleration, `${map.id} ${team}: m/s²`).toBeLessThan(90);
  expect(worstTurn, `${map.id} ${team}: degrees/s²`).toBeLessThan(400);
  // Spring Offensive is 352 m long, in the same 25 seconds.
  expect(fastest, `${map.id} ${team}: m/s`).toBeLessThan(70);
  return { last: prev };
}

it("flies the objectives from the enemy's end to the player's, then drops into his eyes", () => {
  for (const [map, team] of [
    [verdunMap, "blue"],
    [trenchMap, "blue"],
    [springOffensiveMap, "blue"],
    [springOffensiveMap, "red"],
    [gallipoliMap, "blue"],
    [gallipoliMap, "red"],
    [villageMap, "red"],
    [zeppelinMap, "blue"],
    [nightRaidMap, "blue"],
  ] as const) {
    const { plan, intro, home, scene, g } = setUp(map, team);
    expect(plan.stops.length).toBeGreaterThan(1);
    const objectives = plan.stops.filter((s) => !s.note);
    // Thinned to fit a stand-to's flight; behind a zero hour, every flag.
    if (g.offensive?.zeroHour) expect(objectives.length, map.id).toBe(g.sectors.length);
    else expect(objectives.length).toBeLessThanOrEqual(introRules.maxStops - 1);
    // Ordered away from the player's own spawn, the furthest first.
    const own = g.localPlayer,
      away = (s: { x: number; z: number }) => Math.hypot(s.x - own.x, s.z - own.z);
    expect(away(objectives[0])).toBeGreaterThan(away(objectives.at(-1)!));
    const { last } = smoothness(map, team, intro, home, plan.length);
    for (let t = 0; t < plan.length; t += 1 / 30) {
      const c = intro.shot(t, home)!,
        ground = scene.ground(c.x, c.z);
      if (Number.isFinite(ground)) expect(c.y, `${map.id} at ${t.toFixed(2)} s`).toBeGreaterThan(ground + 0.5);
    }
    // It ends on the player's own view, ready to hand over.
    const end = homeShot(home);
    expect(Math.hypot(last.x - end.x, last.y - end.y, last.z - end.z)).toBeLessThan(0.3);
    expect(intro.shot(plan.length, home)).toBeNull();
    // Each objective is named as the camera passes it.
    const named = new Set<number>();
    for (let t = 0; t < plan.dropAt; t += 0.1) {
      const n = intro.naming(t);
      if (n && n.alpha > 0.8) named.add(n.index);
    }
    expect(named.size, map.id).toBeGreaterThanOrEqual(plan.stops.length - 1);
  }
}, 15_000);

it("pushes down the passage in the fort rather than flying over its roof", () => {
  const { plan, intro, home } = setUp(fortVauxMap);
  expect(plan.stops).toEqual([]);
  smoothness(fortVauxMap, "blue", intro, home, plan.length);
  const start = intro.shot(0, home)!;
  expect(start.y).toBeLessThan(home.eye.y + 1.5);
  expect(Math.hypot(start.x - home.eye.x, start.z - home.eye.z)).toBeLessThan(7);
});

it("skips to the drop and counts down to the hand-over", () => {
  const { plan, intro } = setUp(verdunMap);
  expect(intro.count(1)).toBe(0);
  expect(intro.skip(1)).toBe(introRules.drop);
  expect(intro.time(1)).toBeCloseTo(plan.dropAt);
  expect(intro.count(intro.time(1))).toBe(introRules.drop);
  // Nothing more to skip once the drop has begun.
  expect(intro.skip(1.5)).toBe(0);
  expect(intro.done(intro.time(1 + introRules.drop))).toBe(true);
});

it("hands over facing the nearest objective the player's side doesn't hold", () => {
  const { g } = setUp(trenchMap);
  const p = g.localPlayer,
    yaw = facingYaw(g, p.team, p);
  const ahead = { x: p.x + Math.sin(yaw) * 10, z: p.z - Math.cos(yaw) * 10 };
  const enemy = g.map.spawn[p.team === "blue" ? "red" : "blue"];
  expect(Math.hypot(ahead.x - enemy.x, ahead.z - enemy.z)).toBeLessThan(Math.hypot(p.x - enemy.x, p.z - enemy.z));
});

it("frames each battlefield's landmark on the way, the fleet from the shore", () => {
  expect(setUp(villageMap).plan.stops.some((s) => s.label === "THE CHURCH")).toBe(true);
  const fleet = setUp(gallipoliMap, "red").plan.stops.find((s) => s.note)!;
  expect(fleet.label).toBe("THE FLEET");
  expect(fleet.from).toBeDefined();
  // Seen from the Ottoman side the fleet is at the enemy's end: it opens the flight.
  expect(setUp(gallipoliMap, "red").plan.stops[0].label).toBe("THE FLEET");
  expect(setUp(verdunMap).plan.stops.some((s) => s.note)).toBe(false);
  expect(setUp(sawmillMap).plan.stops.some((s) => s.label === "THE SAWMILL")).toBe(true);
});

it("gives a battlefield fought often a short intro: title card, push in, drop", () => {
  const { plan, intro, home, g } = setUp(trenchMap, "blue", true);
  expect(plan.short).toBe(true);
  expect(plan.stops).toEqual([]);
  expect(plan.length).toBeCloseTo(introRules.title + introRules.shortPush + introRules.drop);
  expect(g.standTo).toBe(Math.round(plan.length * 30));
  const start = intro.shot(0, home)!;
  expect(start.y).toBeGreaterThan(home.eye.y + 2);
  expect(Math.hypot(start.x - home.eye.x, start.z - home.eye.z)).toBeLessThan(10);
  smoothness(trenchMap, "short", intro, home, plan.length);
  // A zero hour keeps its whole bombardment, and the flight with it.
  expect(setUp(springOffensiveMap, "blue", true).plan.short).toBe(false);
});

it("lights the camera's way by night from the title on, and leaves a day battle alone", () => {
  for (const map of [nightRaidMap, stEloiMap]) {
    const { intro, home, plan } = setUp(map),
      shells = intro.flares(home);
    expect(shells[0].t).toBe(0);
    for (const s of shells) expect(s.t).toBeLessThan(plan.dropAt);
    // No objective is named in the dark.
    for (const s of plan.stops.filter((s) => !s.note)) {
      const near = Math.min(...shells.map((f) => Math.hypot(f.x - s.x, f.z - s.z)));
      expect(near).toBeLessThan(flareRules.radius);
    }
  }
  expect(setUp(trenchMap).intro.flares(setUp(trenchMap).home)).toEqual([]);
});

it("inks Fort Vaux's plan with its rooms and flags in your side's colours", () => {
  const { g, plan } = setUp(fortVauxMap);
  expect(plan.signature.plan).toBe(true);
  const svg = fortPlanSVG(g.map, g.sectors, g.localPlayer.team);
  expect((svg.match(/<rect /g) ?? []).length).toBe(g.map.fort!.rooms.length + g.map.fort!.passages.length + 1);
  expect(svg).toContain("CISTERN");
  expect((svg.match(/plan-flag/g) ?? []).length).toBe(g.sectors.length);
});

it("ends the charge's flight with a cut to the rider's own lines, and comes in on him over the guns", () => {
  const { plan, intro, home, scene, g } = setUp(missionMap(beershebaMap), "blue");
  // He is on his horse, on the ground he stands on, from the start.
  expect(g.localPlayer.horse?.tied).toBe(true);
  expect(plan.stops.length).toBeGreaterThan(1);
  const { back } = plan.signature.behind!;
  let before = intro.shot(plan.dropAt - 0.02, home)!;
  expect(Math.abs(before.x - home.eye.x)).toBeGreaterThan(400);
  for (let t = plan.dropAt; t < plan.length; t += 1 / 60) {
    const c = intro.shot(t, home)!;
    expect(Math.hypot(c.x - home.eye.x, c.z - home.eye.z)).toBeLessThan(back + 3);
    expect(c.y).toBeGreaterThan(scene.ground(c.x, c.z) + 1.5);
    if (t > plan.dropAt) expect(Math.hypot(c.x - before.x, c.z - before.z) * 60).toBeLessThan(65);
    before = c;
  }
});
