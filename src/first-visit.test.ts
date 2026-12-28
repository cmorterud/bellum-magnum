import { expect, it } from "vitest";
import { FirstVisit, visitSteps } from "./first-visit";
import type { Event } from "./sim-types";

const e = (type: string, actor = 0) => ({ type, actor, tick: 0 }) as unknown as Event;

it("counts each step of a first visit once, in order, and then no more", () => {
  const sent: string[] = [],
    visit = new FirstVisit((path) => void sent.push(path)),
    me = { id: 4, captures: 0 };
  visit.play({ battles: 0 });
  visit.begin(true, { battles: 0 });
  visit.event(e("fire", 9), me);
  expect(sent).toEqual([visitSteps.play, visitSteps.battle]);
  visit.event(e("fire", 4), me);
  visit.event(e("fire", 4), me);
  visit.event(e("capture"), { id: 4, captures: 1 });
  visit.event(e("end"), { id: 4, captures: 1 });
  visit.begin(true, { battles: 1 });
  visit.event(e("fire", 4), me);
  visit.begin(true, { battles: 2 });
  expect(sent).toEqual(Object.values(visitSteps));
});

it("counts nothing for someone who has fought before, or a battle that doesn't count", () => {
  const sent: string[] = [],
    visit = new FirstVisit((path) => void sent.push(path));
  visit.play({ battles: 7 });
  visit.begin(true, { battles: 7 });
  visit.begin(false, { battles: 0 });
  visit.event(e("end"), { id: 0, captures: 0 });
  expect(sent).toEqual([]);
});
