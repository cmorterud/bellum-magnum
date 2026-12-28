// A guard of Lights Out called away from his beat for a while: to look at a
// crater, to be relieved, to walk the line. He goes there leg by leg, stays
// until his time is up and then takes up his beat again.
import { dist } from "../map";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { enemies } from "./crew";
import type { MissionState, Post } from "./types";
import { watching } from "./watch";

/** Off he goes, by these legs. `back` is his beat afterwards, his old one where it is not given. */
export function sendOff(g: Game, m: MissionState, p: Soldier, legs: Post[], until: number, runs = false, back?: Post[]) {
  const s = watching(m, p)!,
    [first, ...next] = legs;
  s.errand = { until, runs, next, back: back ?? s.errand?.back ?? s.route };
  delete s.asleep;
  delete s.file;
  Object.assign(s, { route: [first], at: 0, wait: g.tick + 15 + ((p.id * 7) % 12), doubt: 0 });
  delete s.way;
  delete s.arrived;
}

/** Once a tick. */
export function tendErrands(g: Game, m: MissionState) {
  for (const p of enemies(g)) {
    const s = watching(m, p),
      errand = s?.errand;
    if (!s || !errand) continue;
    const over = g.tick >= errand.until;
    if (!over && !(errand.next.length && dist(p, s.route[0]) < 1)) continue;
    if (over) {
      Object.assign(s, { route: errand.back, at: 0, wait: g.tick + ((p.id * 31) % 60) });
      delete s.errand;
    } else Object.assign(s, { route: [errand.next.shift()!], at: 0, wait: 0 });
    delete s.way;
    delete s.arrived;
  }
}
