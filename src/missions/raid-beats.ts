// What may happen on one night of Lights Out and not on the next, before
// anyone is found (src/missions/pacing.ts picks when): the guard is changed,
// our guns keep the Germans' heads down, an officer walks the line, or they are
// jumpy and send up one flare after another.
import { groundHeight } from "../map";
import { pathfind } from "../navigation";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { enemies } from "./crew";
import { dugout, inDugout, wayOut } from "./raid-ground";
import { sendOff } from "./raid-errands";
import type { MissionBeats, MissionState, Post } from "./types";
import { between, pick } from "./variety";
import { watching } from "./watch";

export const raidBeatRules = {
  relief: 26,
  // Shells over their support trench, one every so many ticks.
  shelling: { seconds: 15, every: 14 },
  round: 55,
  jumpy: 24,
};
const R = raidBeatRules;
const quiet = ["out", "blown"];

const post = (g: Game, x: number, z: number, yaw = 0): Post => ({ x, z, y: groundHeight(x, z, g.map), yaw });
/** Guards who have noticed nothing and have nowhere else to be. */
const idlers = (g: Game, m: MissionState) =>
  enemies(g).filter((p) => {
    const s = p.hp > 0 && watching(m, p);
    return s && s.sureAt === undefined && s.doubt < 0.3 && !s.file && !s.asleep && !s.errand && !s.lantern;
  });
/** The officer of the dugout, while he is in it. */
const officer = (g: Game, m: MissionState): Soldier | undefined => idlers(g, m).find(inDugout);

export const raidBeats: MissionBeats = {
  first: 50,
  apart: [18, 34],
  most: 3,
  list: [
    {
      id: "relief",
      during: quiet,
      chance: 0.7,
      seconds: R.relief,
      says: { text: "THEY ARE CHANGING THE GUARD · GO NOW", good: true },
      can: (g, m) => idlers(g, m).filter((p) => p.x < 57).length > 1,
      begin(g, m) {
        const until = g.tick + R.relief * 30;
        // Those in the trenches meet their reliefs in the support trench; those up top turn round to see who is coming.
        for (const [i, p] of idlers(g, m)
          .filter((o) => o.x < 57)
          .entries()) {
          const to = post(g, 61, -14 + i * 4, Math.PI / 2);
          const there = p.y < 1 && pathfind(p, to, g.map, true).length > 0;
          sendOff(g, m, p, [there ? to : { x: p.x, y: p.y, z: p.z, yaw: Math.PI / 2 }], until + ((p.id * 23) % 60));
        }
      },
    },
    {
      id: "shelling",
      during: quiet,
      chance: 0.6,
      seconds: R.shelling.seconds,
      says: { text: "OUR GUNS ARE FIRING · THEY KEEP THEIR HEADS DOWN", good: true },
      begin(g, m) {
        m.tally.ducks = g.tick + R.shelling.seconds * 30;
      },
      tick(g, m, seconds) {
        if (g.tick % R.shelling.every) return;
        // Behind their lines, where no player has gone yet; these hurt nobody.
        const x = 92 - 24 * ((seconds * 7.31) % 1) ** 2,
          z = between(m, "shelling", -20, 20) + Math.sin(seconds * 9.7) * 38;
        if (Math.hypot(x - dugout.x, z - dugout.z) > 12)
          g.emit({ type: "mission", phase: "burst", kind: "shell", at: { x, y: groundHeight(x, z, g.map), z } });
      },
    },
    {
      id: "round",
      during: quiet,
      chance: 0.6,
      seconds: R.round,
      says: { text: "AN OFFICER IS WALKING THE LINE", good: false },
      can: (g, m) => !m.lanterns && !!officer(g, m),
      begin(g, m) {
        const p = officer(g, m);
        if (!p) return;
        const south = pick(m, "round", [true, false]),
          line = [post(g, 61, -14), post(g, 53, -6), post(g, 45, -6), post(g, south ? 45 : 47, south ? 13 : -26)];
        sendOff(g, m, p, [...wayOut(g.map, p), ...line, post(g, 53, -6), post(g, 61, -14)], g.tick + R.round * 30, false, [
          post(g, 68.6, -21, -Math.PI / 2),
        ]);
        // His lantern gives him away as much as anybody it shines on.
        const s = watching(m, p)!;
        s.lantern = true;
        m.lanterns = [p.id];
      },
    },
    {
      id: "jumpy",
      during: ["out"],
      chance: 0.5,
      seconds: R.jumpy,
      says: { text: "THEY ARE JUMPY · FLARES COMING", good: false },
      begin(g, m) {
        m.tally.flare = g.tick;
      },
      tick(g, m) {
        m.tally.flare = Math.min(m.tally.flare, g.tick + 6 * 30);
      },
    },
  ],
};
