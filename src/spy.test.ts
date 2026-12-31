import { expect, it } from "vitest";
import { spyMarks, spyNews, spyPrompt } from "./app/spy-view";
import { targetable } from "./downed";
import { WorldCollision } from "./collision-world";
import { idle, type Command } from "./command";
import { decodeSoldier, localSoldierSnapshot, soldierSnapshot } from "./coop/soldier-snapshot";
import { createFieldGun } from "./field-guns";
import { factionFor } from "./loadouts";
import { groundHeight } from "./map";
import { badgeOf } from "./render/shared";
import { Game } from "./simulation";
import type { Event, Soldier } from "./sim-types";
import { callGunner } from "./gunner-turn";
import { doubtRate, spiesFull, spyRules, spyWork, takeOff } from "./spy";
import { lineCut, telephoneOf, telephoneRules } from "./telephones";
import { trenchMap } from "./ypres-map";

/** A spy on open ground with everybody else far off and standing still. */
function scene(teamSize = 4, stepTicks: 1 | 0.5 = 1) {
  const g = new Game(new WorldCollision(trenchMap), true, 100_000, 5, undefined, {
      map: trenchMap,
      teamSize,
      ambientArtillery: false,
      stepTicks,
    }),
    events: Event[] = [];
  g.commandOverride = () => idle();
  const emit = g.emit.bind(g);
  g.emit = (e: Event) => {
    events.push(e);
    emit(e);
  };
  const p = g.localPlayer;
  g.selectLoadout(p, "spy");
  g.respawn(p);
  g.players.forEach((q, i) => q !== p && put(g, q, 60 + i * 2, q.team === "blue" ? 120 : -120));
  const at = { x: p.x, z: p.z };
  return { g, p, at, events, foes: g.players.filter((q) => q.team !== p.team) };
}
function put(g: Game, q: Soldier, x: number, z: number, yaw = q.yaw) {
  Object.assign(q, { x, z, y: groundHeight(x, z, g.map), vx: 0, vy: 0, vz: 0, yaw, protectedUntil: 0 });
}
const run = (g: Game, ticks: number, c: Partial<Command> = {}) => {
  for (let i = 0; i < ticks; i++) g.step({ ...idle(), yaw: g.localPlayer.yaw, ...c });
};
/** An enemy killed at the spy's feet. */
function body(g: Game, p: Soldier, q: Soldier) {
  put(g, q, p.x + 0.8, p.z);
  g.damage(q, 1000, p.id, p.team, { kind: "bullet", weapon: "x" } as never);
  if (q.hp > 0 || q.downed) g.damage(q, 1000, p.id, p.team, { kind: "bullet", weapon: "x" } as never);
}
const toCoat = (g: Game) => run(g, spyRules.coat.ticks + 1, { interact: true });
function dressed(teamSize?: number) {
  const s = scene(teamSize);
  body(s.g, s.p, s.foes[0]);
  toCoat(s.g);
  expect(s.p.coat).toBeDefined();
  run(s.g, 1);
  return s;
}

it("takes the coat of a fallen enemy in three seconds, and looks like one of them with no blue", () => {
  const { g, p, foes, events } = scene();
  expect(spyWork(g, p)).toBeUndefined();
  body(g, p, foes[0]);
  expect(spyWork(g, p)).toBe("coat");
  expect(spyPrompt(g, p, "E")?.text).toBe("HOLD E · WEAR HIS COAT");
  expect(spyMarks(g, p).some((m) => m.kind === "coat")).toBe(true);
  const far = foes[2];
  far.target = p.id;
  run(g, spyRules.coat.ticks - 1, { interact: true });
  expect(p.coat).toBeUndefined();
  expect(spyPrompt(g, p, "E")?.done).toBeGreaterThan(0.9);
  run(g, 2, { interact: true });
  expect(p.coat).toBeDefined();
  expect(p.faction).toBe(factionFor(g.map, foes[0].team));
  expect(p.loadout).toBe("spy");
  expect(targetable(g, p)).toBe(false);
  expect(far.target).toBe(-1);
  expect(events.find((e) => e.type === "spy")).toMatchObject({ phase: "coat", actor: p.id });
  // The other side sees no badge on him; his own sees blue.
  const page = (team: "blue" | "red") => ({ viewer: { team }, shownTeam: (q: { team: string }) => (q.team === team ? "blue" : "red") });
  expect(badgeOf(page(foes[0].team) as never, p)).toBeUndefined();
});

it("can't change while an enemy looks on", () => {
  const { g, p, foes } = scene();
  body(g, p, foes[0]);
  // Facing him from six metres.
  put(g, foes[1], p.x, p.z + 6, 0);
  g.commandOverride = () => ({ ...idle(), yaw: 0 });
  run(g, spyRules.coat.ticks + 5, { interact: true });
  expect(p.coat).toBeUndefined();
  expect(p.spying?.watched).toBe(true);
});

it.each<[string, (s: ReturnType<typeof dressed>) => void, string]>([
  ["fires", ({ g }) => run(g, 40, { fire: true }), "own"],
  ["is hit", ({ g, p, foes }) => g.damage(p, 5, foes[1].id, foes[1].team, { kind: "bullet", weapon: "x" } as never), "hit"],
  ["throws a grenade", ({ g }) => run(g, 40, { grenade: true }), "own"],
])("loses the coat when he %s", (_, act, why) => {
  const s = dressed(),
    own = s.p.coat!.own;
  run(s.g, 30);
  act(s);
  run(s.g, 1);
  expect(s.p.coat).toBeUndefined();
  expect(s.p.faction).toBe(own);
  expect(s.events.filter((e) => e.type === "spy").at(-1)).toMatchObject({ phase: "off", why });
  expect(targetable(s.g, s.p)).toBe(true);
});

it("is called out by a bot he stands in front of, slowly at a distance and never by one with his back turned", () => {
  const time = (far: number, facing: boolean) => {
    const { g, p, foes, events } = dressed(),
      q = foes[1];
    g.commandOverride = () => ({ ...idle(), yaw: facing ? 0 : Math.PI });
    for (let t = 0; t < 30 * 20; t++) {
      put(g, q, p.x, p.z + far, facing ? 0 : Math.PI);
      run(g, 1);
      if (!p.coat) {
        expect(events.filter((e) => e.type === "spy").at(-1)).toMatchObject({ phase: "off", why: "caught", by: q.id });
        return t / 30;
      }
    }
    return Infinity;
  };
  const near = time(2, true),
    away = time(8, true);
  expect(near).toBeGreaterThan(1);
  expect(near).toBeLessThan(3.5);
  expect(away).toBeGreaterThan(near * 2.5);
  expect(time(2, false)).toBe(Infinity);
});

it("doubt grows faster when he runs, stoops or aims", () => {
  const { p } = scene(),
    walking = doubtRate(p, 4, false);
  p.crouched = true;
  expect(doubtRate(p, 4, false)).toBeGreaterThan(walking);
  p.crouched = false;
  p.command = { ...idle(), aim: true };
  expect(doubtRate(p, 4, false)).toBeGreaterThan(walking);
  expect(doubtRate(p, 4, true)).toBeLessThan(doubtRate(p, 4, false));
  expect(doubtRate(p, 9, false)).toBeLessThan(doubtRate(p, 3, false));
});

it("bombs an enemy gun, once a life", () => {
  const { g, p, foes, events } = scene(),
    gun = createFieldGun(g, { team: foes[0].team, x: p.x, y: p.y, z: p.z + 2, yaw: 0 } as never, 0);
  g.emplacements.set(gun.owner, gun);
  expect(spyWork(g, p)).toBe("bomb");
  run(g, spyRules.bomb.ticks + 1, { interact: true });
  expect(p.bombed).toBe(true);
  expect(g.grenades.some((b) => b.gun === gun.owner)).toBe(true);
  put(g, p, p.x + 25, p.z);
  run(g, spyRules.bomb.fuse + 2);
  const left = g.emplacements.get(gun.owner);
  expect(!left || left.field?.downUntil !== undefined).toBe(true);
  expect(events.filter((e) => e.type === "spy").map((e) => (e as { phase: string }).phase)).toEqual(["bomb", "gun"]);
  expect(spyNews(g, events.filter((e) => e.type === "spy").at(-1)!)).toBe("ENEMY GUN BLOWN UP");
});

it("cuts the telephone line, and their artillery comes late", () => {
  const { g, p, foes, events } = scene(),
    theirs = foes[0].team,
    set = telephoneOf(g, theirs)!;
  put(g, p, set.x + 1, set.z);
  expect(spyWork(g, p)).toBe("line");
  run(g, spyRules.line.ticks + 1, { interact: true });
  expect(lineCut(g, theirs)).toBe(true);
  expect(g.artillery.readyAt[theirs]).toBeGreaterThanOrEqual(g.tick + telephoneRules.late - 5);
  expect(events.some((e) => e.type === "spy" && e.phase === "line")).toBe(true);
  expect(spyWork(g, p)).toBeUndefined();
});

it("lets a side have two spies and no more", () => {
  const { g, p } = scene(4),
    mates = g.players.filter((q) => q.team === p.team && q !== p).slice(0, 2);
  g.humanPlayerIds.push(...mates.map((q) => q.id));
  expect(spiesFull(g, mates[0])).toBe(false);
  g.selectLoadout(mates[0], "spy");
  g.respawn(mates[0]);
  expect(mates[0].loadout).toBe("spy");
  expect(spiesFull(g, mates[1])).toBe(true);
  g.selectLoadout(mates[1], "spy");
  g.respawn(mates[1]);
  expect(mates[1].loadout).not.toBe("spy");
  expect(spiesFull(g, p)).toBe(false);
  // One who has picked another class for his next life is a spy until he falls.
  run(g, 1);
  g.selectLoadout(mates[0], "medic");
  expect(spiesFull(g, mates[1])).toBe(true);
  // Up at the aeroplane's gun he is a spy still: he comes down as one.
  mates[0].pendingLoadout = undefined;
  callGunner(g, mates[0]);
  expect(mates[0].loadout).not.toBe("spy");
  expect(spiesFull(g, mates[1])).toBe(true);
});

// Online and on the page a player steps twice a tick: the half steps let him walk, stand up and
// fire in the middle of his work (2026-12-31).
it("holds him still and crouched at his work at sixty steps a second", () => {
  const { g, p, foes } = scene(4, 0.5);
  body(g, p, foes[0]);
  run(g, 10, { interact: true });
  const from = { x: p.x, z: p.z },
    rounds = p.ammo;
  for (let i = 0; i < 120; i++) {
    run(g, 1, { interact: true, x: 1, fire: true });
    expect(p.spying).toBeDefined();
    expect(p.crouched).toBe(true);
  }
  expect(Math.hypot(p.x - from.x, p.z - from.z)).toBeLessThan(0.02);
  expect(p.ammo).toBe(rounds);
});

it("comes down from the aeroplane's gun in his own army's coat", () => {
  const { g, p } = dressed(),
    own = p.coat!.own;
  callGunner(g, p);
  run(g, 1);
  expect(p.aloft).toBe(true);
  for (let i = 0; i < 4000 && p.aloft; i++) run(g, 1);
  expect(p.aloft).toBeFalsy();
  expect(p.coat).toBeUndefined();
  expect(p.faction).toBe(own);
});

it("sends the coat to everybody and the doubts only to him", () => {
  const { g, p } = dressed();
  p.wary = [[3, 0.5, g.tick]];
  const shared = soldierSnapshot(p, g.tick);
  expect(JSON.stringify(shared)).not.toContain("wary");
  const back = decodeSoldier(shared, localSoldierSnapshot(p));
  expect(back.coat).toEqual(p.coat);
  expect(back.wary).toEqual(p.wary);
  takeOff(g, p, "own");
  expect(p.wary).toBeUndefined();
});
