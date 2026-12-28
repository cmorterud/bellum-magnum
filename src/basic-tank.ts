// The tank in Basic training: climb in, drive it down a short lane, fire a
// side gun and climb out.
import { type BasicBeat, clamp01, key, me } from "./basic-beat";
import { sergeantId } from "./basic-rules";
import { dist, groundHeight } from "./map";
import type { Game } from "./simulation";
import { crewTank, deployTank, leave, takeCommand } from "./tanks";
import { basicMarks } from "./training-map";

const { tank } = basicMarks;
const myTank = (g: Game) => g.tanks.list.find((t) => t.team === "blue");
/** The Mark IV on its lane; if it is already there, as it stands. */
const bringTank = (g: Game) => myTank(g) ?? deployTank(g, "blue", basicMarks.tank.spawn, Math.PI / 2);
const inTank = (g: Game) => !!crewTank(g, me(g));
const boardKeys = [key("interact")];

export const tankBeats: readonly BasicBeat[] = [
  {
    id: "board",
    act: 6,
    line: "Ever driven a tank? You're about to.",
    label: (_, g) => (dist(me(g), bringTank(g)) < 5 ? "Climb in" : "Run to the tank"),
    keys: (_, g) => (dist(me(g), bringTank(g)) < 5 ? boardKeys : [key("sprint", true), key("forward", true)]),
    hint: "Go up to the side of the tank and press {interact}.",
    marker: (_, g) => ({ at: bringTank(g), label: "Mark IV", height: 3.4 }),
    enter(b, g) {
      bringTank(g);
      b.setCheckpoint({ x: tank.spawn.x - 7, z: tank.spawn.z + 1 }, Math.PI / 2);
      b.march(g, sergeantId, [{ x: tank.spawn.x - 1, z: tank.spawn.z + 4.5, run: true }]);
    },
    tick: (_, g) => inTank(g),
    skip(_, g) {
      bringTank(g);
      takeCommand(g, me(g));
    },
  },
  {
    id: "drive",
    act: 6,
    line: "Easy now. Keep her out of trenches: she'll stick.",
    label: (_, g) => (inTank(g) ? "Drive to the marker" : "Climb back in"),
    keys: (_, g) => (inTank(g) ? [key("forward", true), key("left"), key("right")] : boardKeys),
    hint: "Hold {forward} to drive; tap {left} or {right} to steer. Field guns can still hurt you.",
    marker: (_, g) => (inTank(g) ? { at: tank.bay, label: "Firing bay", radius: 3 } : { at: bringTank(g), label: "Mark IV", height: 3.4 }),
    enter: (b, g) => b.march(g, sergeantId, [{ x: tank.bay.x - 1, z: tank.bay.z + 5.5 }]),
    tick: (_, g) => inTank(g) && dist(bringTank(g), tank.bay) < 2.5,
    progress: (_, g) => clamp01((bringTank(g).x - tank.spawn.x) / (tank.bay.x - 2.5 - tank.spawn.x)),
    skip(_, g) {
      const t = bringTank(g);
      if (!inTank(g)) takeCommand(g, me(g));
      Object.assign(t, { ...tank.bay, y: groundHeight(tank.bay.x, tank.bay.z, g.map), yaw: Math.PI / 2, speed: 0, state: "mobile" });
      t.previous = { x: t.x, y: t.y, z: t.z, yaw: t.yaw, pitch: t.pitch, roll: t.roll };
    },
  },
  {
    id: "cannon",
    act: 6,
    rest: 40,
    line: "The big guns are in her sides. Put a shell in those sandbags.",
    label: (_, g) => (inTank(g) ? "Hit the sandbags" : "Climb back in"),
    keys: (_, g) => (inTank(g) ? [key("look"), key("aim", true)] : boardKeys),
    hint: "Look left at the sandbags and hold {aim}. {fire} is the machine gun.",
    marker: (_, g) => (inTank(g) ? { at: tank.target, label: "Target", height: 2.6 } : { at: bringTank(g), label: "Mark IV", height: 3.4 }),
    tick(b, g, _, events) {
      for (const e of events) {
        // A tank's shell bursts as a grenade with no number of its own.
        if (e.type !== "grenadeExplosion" || e.actor !== 0 || e.grenade >= 0) continue;
        if (dist(e.at, tank.target) < 4) {
          b.coach(g, "Dead on! That's what she's for.", true);
          return true;
        }
        b.coach(g, "Missed. Hold the sight on the sandbags and let her load.");
      }
      return false;
    },
    skip: () => {},
  },
  {
    id: "climbOut",
    act: 6,
    line: "Out you get. A tank can't take a flag. You can.",
    label: "Climb out",
    keys: boardKeys,
    hint: "Press {interact} to leave the tank.",
    tick: (_, g) => !inTank(g),
    skip: (_, g) => leave(g, me(g)),
  },
];
