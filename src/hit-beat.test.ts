import { expect, it } from "vitest";
import { HitBeats, hitWeight, ownHit } from "./hit-beat";
import type { Event } from "./sim-types";

const players = [{ team: "alpha" }, { team: "bravo" }, { team: "alpha" }, { team: "bravo" }];
let id = 0;
const damage = (over = {}) =>
  ({ id: ++id, type: "damage", tick: 10, actor: 1, source: 0, amount: 85, kind: "bullet", zone: "chest", ...over }) as unknown as Event;
const impact = (over = {}) =>
  ({
    id: ++id,
    type: "impact",
    tick: 10,
    actor: 0,
    target: 1,
    hit: true,
    projectile: 5,
    at: { x: 1, y: 2, z: 3 },
    ...over,
  }) as unknown as Event;
const told = (type: "death" | "downed", over = {}) => ({ id: ++id, type, tick: 10, actor: 1, ...over }) as unknown as Event;
const hear = (...events: Event[]) => {
  const beats = new HitBeats();
  for (const e of events) beats.event(e, 0, players);
  return beats.take();
};

it("makes one beat of a shotgun's nine pellets", () => {
  const beat = hear(...Array.from({ length: 9 }, () => [damage({ amount: 9 }), impact()]).flat())!;
  expect(beat.men).toHaveLength(1);
  expect(beat.men[0]).toMatchObject({ id: 1, amount: 81, at: { x: 1, y: 2, z: 3 } });
  expect(beat.grade).toBe("hit");
});

it("grades by what the hit did", () => {
  expect(hear(damage({ zone: "head" }))!.grade).toBe("head");
  expect(hear(damage(), told("downed"))!.grade).toBe("down");
  expect(hear(damage({ zone: "head" }), told("death"))!.grade).toBe("kill");
  // Another man's death, or this one's from an older wound, is not this shot's.
  expect(hear(damage(), told("death", { actor: 3 }))!.grade).toBe("hit");
  expect(hear(damage(), told("death", { tick: 12 }))!.grade).toBe("hit");
});

it("beats once, and not for friends, himself, others' shots, gas or bleeding", () => {
  const beats = new HitBeats();
  beats.event(damage(), 0, players);
  expect(beats.take()).toBeDefined();
  expect(beats.take()).toBeUndefined();
  for (const over of [{ actor: 2 }, { actor: 0 }, { source: 3 }, { kind: "gas" }, { kind: "bleed" }])
    expect(hear(damage(over)), JSON.stringify(over)).toBeUndefined();
});

it("skips online what it felt as it arrived, and nothing else", () => {
  const beats = new HitBeats(),
    early = [damage(), impact(), told("death")];
  for (const e of early) expect(beats.event(e, 0, players, true)).toBe(false);
  expect(beats.take()!.grade).toBe("kill");
  for (const e of early) expect(beats.event(e, 0, players)).toBe(true);
  expect(beats.take()).toBeUndefined();
  expect(beats.event(damage(), 0, players)).toBe(false);
  expect(beats.take()).toBeDefined();
});

it("weighs a rifle's round over a pistol's, within bounds", () => {
  expect(hitWeight(85)).toBeGreaterThan(hitWeight(30));
  expect([hitWeight(0), hitWeight(500)]).toEqual([0.6, 1.3]);
});

it("leaves a round in a friend or a wall its own sound", () => {
  const hit = (over = {}) => ownHit(impact(over) as never, 0, players);
  expect([hit(), hit({ target: 2 }), hit({ target: null }), hit({ hit: false }), hit({ actor: 2 })]).toEqual([
    true,
    false,
    false,
    false,
    false,
  ]);
});
