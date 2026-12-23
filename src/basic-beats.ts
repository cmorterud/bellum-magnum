// The script of Basic training: every step the sergeant takes a recruit
// through, in order. Each beat holds his line, the keys that do it, what he
// does to show it, and how the simulation knows the recruit has done it.
// src/basic-training.ts runs it; src/basic-training-view.ts draws it.
import { artilleryRules, launchShell } from "./artillery";
import type { BasicTraining, Leg } from "./basic-training";
import { basicRules, casualtyId, sectionIds, sergeantId, shootingGrade } from "./basic-rules";
import type { Command } from "./command";
import type { ControlAction } from "./controls";
import { flagOccupant } from "./domination";
import { artilleryExplosionProfile, type ExplosionProfile } from "./destruction";
import { bandageProgress, putDown } from "./downed";
import type { Vec, V3 } from "./engine/vec";
import { gasStrikeSpan, masked } from "./gas";
import { dist, groundHeight } from "./map";
import type { Event } from "./sim-types";
import type { Game } from "./simulation";
import { basicMarks } from "./training-map";
import { weaponProfile } from "./weapons";

/** A keycap on the prompt: a bound action, or the mouse itself. */
export interface BasicKey {
  key: ControlAction | "look" | "aim" | "fire";
  /** Held rather than tapped. */
  hold?: boolean;
}
/** Parts of the battle HUD that stay hidden until the course reaches them. */
export type BasicHudPart = "ammo" | "health" | "map" | "flags";
type Says<T> = T | ((b: BasicTraining, g: Game) => T);

export interface BasicBeat {
  id: string;
  act: number;
  line: Says<string>;
  label: Says<string>;
  keys: Says<readonly BasicKey[]>;
  hint: string;
  hud?: readonly BasicHudPart[];
  glasses?: boolean;
  /** Ticks the finished step stands before the next opens. */
  rest?: number;
  /** Also runs again if the recruit falls and comes back during this step. */
  enter?(b: BasicTraining, g: Game): void;
  /** True once the recruit has done it. */
  tick(b: BasicTraining, g: Game, input: Command, events: readonly Event[]): boolean;
  progress?(b: BasicTraining, g: Game): number | undefined;
  count?(b: BasicTraining, g: Game): string | undefined;
  marker?(b: BasicTraining, g: Game): { at: Vec & { y?: number }; label: string; radius?: number; height?: number } | undefined;
  /** Leaves the field as if the step had been done. */
  skip?(b: BasicTraining, g: Game): void;
}

const key = (k: BasicKey["key"], hold = false): BasicKey => ({ key: k, hold });
const walkKeys = [key("forward"), key("left"), key("backward"), key("right")];
const me = (g: Game) => g.players[0];
const bearing = (from: Vec, to: Vec) => Math.atan2(to.x - from.x, from.z - to.z);
const turnTo = (from: Vec & { yaw: number }, to: Vec) => {
  const d = bearing(from, to) - from.yaw;
  return Math.abs(Math.atan2(Math.sin(d), Math.cos(d)));
};
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const metres = (v: number) => `${Math.max(1, Math.round(v))} m`;
const up = (g: Game) => me(g).crouched || me(g).prone;
const standUp = (g: Game) => [key(me(g).prone ? "prone" : "crouch")];

/** A walk between two parts of the camp, the sergeant running ahead. */
function jog(
  act: number,
  id: string,
  to: Vec,
  yaw: number,
  legs: Leg[],
  words: { line: string; place: string },
  more: Partial<BasicBeat> = {},
): BasicBeat {
  const reach = 3;
  return {
    id,
    act,
    line: words.line,
    label: (_, g) => (up(g) ? "Get up" : "Run with him"),
    keys: (_, g) => (up(g) ? standUp(g) : [key("sprint", true), key("forward", true)]),
    hint: "Follow the gold marker. Hold {sprint} and {forward} to run.",
    marker: () => ({ at: to, label: words.place, radius: 1.6 }),
    progress: (b, g) => clamp01(1 - (dist(me(g), to) - reach) / Math.max(1, b.count)),
    ...more,
    enter(b, g) {
      // How far he had to go when they set off.
      b.count = dist(me(g), to) - reach;
      b.march(
        g,
        sergeantId,
        legs.map((leg) => ({ run: true, ...leg })),
      );
      more.enter?.(b, g);
    },
    tick(b, g) {
      if (b.arrived()) b.beckon(g);
      if (dist(me(g), to) > reach) return false;
      b.setCheckpoint(to, yaw);
      return true;
    },
    skip(b, g) {
      b.put(g, me(g), to, yaw);
      b.setCheckpoint(to, yaw);
    },
  };
}

// --- The rifle range ---------------------------------------------------------
const figures: Vec[] = [
  { x: 0, z: 57 },
  { x: -3.4, z: 47 },
  { x: 3, z: 38 },
];
const madFigures: Vec[] = [
  { x: 4.5, z: 57 },
  { x: -3, z: 50 },
  { x: 8.5, z: 47 },
  { x: 1, z: 42 },
  { x: -4.5, z: 58 },
  { x: 5, z: 38 },
  { x: 8, z: 55 },
  { x: -2, z: 37 },
];
const madLeadIn = 3 * 30;

// What a miss looked like from behind the shooter: judged as the round leaves,
// against the figure nearest the line of the barrel.
const verdicts = new WeakMap<BasicTraining, Map<number, string>>();
function judgeShots(b: BasicTraining, g: Game, input: Command, events: readonly Event[], hit: (figure: number) => void) {
  const shots = verdicts.get(b) ?? new Map<number, string>();
  verdicts.set(b, shots);
  const p = me(g);
  for (const e of events) {
    if (e.type === "fire" && e.actor === 0) shots.set(e.projectile, shotVerdict(g, e, !!input.aim, Math.hypot(p.vx, p.vz)));
    if (e.type !== "impact" || e.actor !== 0) continue;
    const said = shots.get(e.projectile);
    shots.delete(e.projectile);
    const target = e.hit && e.target !== null ? g.players[e.target] : undefined;
    if (target?.figureTarget?.up) {
      b.report.hits++;
      const n = target.id - g.teamSize;
      b.drop(g, n);
      hit(n);
    } else if (said) b.coach(g, said);
  }
}
export function shotVerdict(g: Game, e: { from: V3; to: V3 }, aimed: boolean, speed: number) {
  if (!aimed) return "Not from the hip. Hold {aim}, then fire.";
  const dir = { x: e.to.x - e.from.x, y: e.to.y - e.from.y, z: e.to.z - e.from.z },
    l = Math.hypot(dir.x, dir.y, dir.z) || 1;
  let best: { off: number; right: number; above: number; far: number } | undefined;
  for (const q of g.players) {
    if (!q.figureTarget?.up) continue;
    const to = { x: q.x - e.from.x, y: q.y + 1.15 - e.from.y, z: q.z - e.from.z },
      far = Math.hypot(to.x, to.z);
    const flat = Math.hypot(dir.x, dir.z) || 1,
      along = (to.x * dir.x + to.z * dir.z) / flat;
    if (along <= 0) continue;
    // Where the round passed the figure: metres to its right, metres above its chest.
    const right = -(to.x * -dir.z + to.z * dir.x) / flat,
      above = e.from.y + (dir.y / flat) * along - (q.y + 1.15),
      off = Math.hypot(right, above) / far;
    if (!best || off < best.off) best = { off, right, above, far };
  }
  if (!best || best.off > 0.35 || l < 0.1) return "Nowhere near. Put the front sight on the figure first.";
  if (speed > 1) return "Stand still when you fire.";
  if (Math.abs(best.right) > Math.max(0.3, Math.abs(best.above) * 0.7))
    return best.right > 0 ? "Wide right. Come left." : "Wide left. Come right.";
  return best.above > 0 ? "Over his head. Aim at the chest." : "Low. Raise your sights to the chest.";
}

// --- The grenade bay ---------------------------------------------------------
const bombTargets: Vec[] = [
  { x: 48, z: 84 },
  { x: 45.8, z: 85.6 },
  { x: 50.2, z: 85.6 },
];
const bombMark = { x: 48, z: 85 };
/** How a bomb fell from the figures, along the thrower's own line. */
export function bombVerdict(from: Vec, target: Vec, burst: Vec) {
  const l = dist(from, target) || 1,
    ux = (target.x - from.x) / l,
    uz = (target.z - from.z) / l;
  const dx = burst.x - target.x,
    dz = burst.z - target.z,
    along = dx * ux + dz * uz,
    across = -dx * uz + dz * ux;
  if (Math.abs(along) >= Math.abs(across))
    return along < 0 ? `${metres(-along)} short. Aim higher above them.` : `${metres(along)} long. Bring it down.`;
  return `${metres(Math.abs(across))} too far ${across > 0 ? "right" : "left"}. Square up to them.`;
}

// --- The guns ----------------------------------------------------------------
const house = { x: 0, z: -8 };
const onHouse = (at: Vec, margin = 16) => dist(at, house) < margin;
const giveGuns = (g: Game) => {
  g.artillery.readyAt.blue = Math.min(g.artillery.readyAt.blue, g.tick);
  if (g.artillery.spotting) delete g.artillery.spotting.blue;
};
/** A siege battery's shell: too heavy for a wall to stand up to, as an ordinary splash lets it. */
const heavyShell: ExplosionProfile = {
  ...artilleryExplosionProfile,
  kind: "heavy-shell",
  structuralRadius: 7.5,
  structuralDamage: 520,
  label: "Artillery strike",
};
/** Marks the shells that finish the house, so they aren't counted as the recruit's salvo. */
const heavyMission = -1;
/**
 * The battery's last word: heavy shells through the roof, one after another,
 * so the house comes down whatever the recruit's own salvo hit.
 */
function finishHouse(b: BasicTraining, g: Game) {
  const hits: Vec[] = [
    { x: 3.5, z: -4.5 },
    { x: -3.5, z: -11 },
    { x: 3.5, z: -11 },
    { x: -3.5, z: -4.5 },
    { x: 0, z: -8 },
    { x: 6, z: -8 },
    { x: -6, z: -8 },
  ];
  hits.forEach((at, i) =>
    b.later(g, 4 + i * 8, () => {
      const burst = { ...at, y: groundHeight(at.x, at.z, g.map) + 1.2 };
      const struck = g.explode(burst, 0, "blue", heavyShell);
      g.emit({
        type: "artilleryImpact",
        actor: 0,
        mission: heavyMission,
        shell: heavyMission,
        at: burst,
        radius: heavyShell.radius,
        hits: struck,
      });
    }),
  );
}

// --- The last assault --------------------------------------------------------
const flagAt = { x: 40, z: -65 };
const enemyLine: Vec[] = [
  { x: 34, z: -72 },
  { x: 38, z: -78 },
  { x: 43, z: -75 },
  { x: 47, z: -80 },
  { x: 40, z: -84 },
];
const zeroTicks = 12 * 30;
const trenchMan = (i: number) => ({ x: [36, 38, 42.5, 45.9, 47.2][i], z: basicMarks.trench.z - 0.5 });
const inTrench = (g: Game) => {
  const p = me(g),
    t = basicMarks.trench;
  return Math.abs(p.x - t.x) < t.w / 2 && p.z < t.z + t.d / 2 && p.z > t.step - 0.6 && p.y < -0.3;
};
const redsLeft = (g: Game) => g.players.filter((q) => q.team === "red" && q.hp > 0 && !q.figureTarget && !q.strawDummy).length;

const { muster, beam, wall, wire, range, grenades, chargeLine, sacks, observer, casualty, trench } = basicMarks;

export const basicBeats: readonly BasicBeat[] = [
  // Act 1: the obstacle course.
  {
    id: "look",
    act: 0,
    line: "Morning, recruit. Sergeant Hobbs. Eyes on me.",
    label: "Look at the sergeant",
    keys: [key("look")],
    hint: "Move the mouse to turn your head.",
    marker: (_, g) => ({ at: g.players[sergeantId], label: "Sgt. Hobbs", height: 2.15 }),
    enter: (b, g) => b.setCheckpoint(me(g), me(g).yaw),
    tick(b, g) {
      if (b.age(g) > 20) b.beckon(g);
      if (turnTo(me(g), g.players[sergeantId]) < 0.2) b.count++;
      return b.count > 12;
    },
    skip: () => {},
  },
  {
    id: "walk",
    act: 0,
    line: "Good. Now get over here.",
    label: "Walk to him",
    keys: walkKeys,
    hint: "Face him with the mouse and hold {forward}.",
    marker: (_, g) => ({ at: g.players[sergeantId], label: "Sgt. Hobbs", height: 2.15 }),
    tick(b, g) {
      b.beckon(g);
      return dist(me(g), g.players[sergeantId]) < 2.8;
    },
    skip: (b, g) => b.put(g, me(g), { x: muster.x - 1.6, z: muster.z + 1.5 }, 0.2),
  },
  {
    id: "slide",
    act: 0,
    line: "Low beam, no time to stop. Watch, then do it.",
    label: "Sprint, then slide under",
    keys: [key("sprint", true), key("forward", true), key("crouch")],
    hint: "Take a run at the beam. Press {crouch} at full sprint, just before you reach it.",
    marker: () => ({ at: { x: beam.x, z: beam.z }, label: "Slide under", height: 1.9 }),
    enter: (b, g) =>
      b.march(g, sergeantId, [
        { x: muster.x + 0.4, z: 71.2 },
        { x: -42.7, z: 68.8, run: true },
        { x: beam.x, z: 59.6, slide: true },
      ]),
    tick(b, g, _, events) {
      if (b.arrived()) b.beckon(g);
      const p = me(g);
      if (events.some((e) => e.type === "dash" && e.actor === 0)) b.flag = 1;
      const under = Math.abs(p.x - beam.x) < beam.w / 2 + 0.1;
      if (under && Math.abs(p.z - beam.z) < 0.5) b.count = 1;
      if (p.z > beam.z - 0.6) return false;
      if (!b.count) {
        // Round the end of it.
        if (!b.marked.length) b.coach(g, "Under it, not round it. Come back and slide.");
        b.marked = [1];
        return false;
      }
      b.coach(g, b.flag ? "That's how you cross a gap." : "You're through. At a sprint you'd have slid.", !!b.flag);
      return true;
    },
    skip: (b, g) => b.put(g, me(g), { x: beam.x - 1, z: 60 }, 0),
  },
  {
    id: "climb",
    act: 0,
    line: "Over the wall. Don't go looking for a gate.",
    label: (_, g) => (up(g) ? "Stand up first" : "Climb the wall"),
    keys: (_, g) => (up(g) ? standUp(g) : [key("mantle")]),
    hint: "Walk right up to the wall, face it and press {mantle}.",
    marker: () => ({ at: wall, label: "Climb here", height: 1.6 }),
    enter: (b, g) =>
      b.march(g, sergeantId, [
        { x: wall.x + 0.6, z: 58.6 },
        { x: wall.x, z: 54.6, climb: true },
        { x: -43.6, z: 53.4 },
      ]),
    tick(b, g, _, events) {
      if (b.arrived()) b.beckon(g);
      return events.some((e) => e.type === "mantle" && e.actor === 0 && e.phase === "end" && e.to.z < 56 && Math.abs(e.to.x + 48) < 5);
    },
    skip: (b, g) => b.put(g, me(g), { x: wall.x, z: 54 }, 0),
  },
  {
    id: "crawl",
    act: 0,
    line: "Wire. On your belly, or it'll hang you up.",
    label: (_, g) => (me(g).prone ? "Crawl through" : "Lie down"),
    keys: (_, g) => (me(g).prone ? [key("forward", true)] : [key("prone")]),
    hint: "Go to the marker, turn to face the wire, press {prone} and hold {forward}.",
    marker: (b) =>
      b.flag
        ? { at: { x: wire.x, z: wire.z + wire.d / 2 + 1 }, label: "Out of the wire", radius: 0.9 }
        : { at: { x: wire.x, z: wire.z - wire.d / 2 - 0.9 }, label: "Crawl from here", radius: 0.9 },
    enter: (b, g) =>
      b.march(g, sergeantId, [
        { x: -41.4, z: 52 },
        { x: wire.x, z: 52.3 },
        { x: wire.x, z: wire.z + wire.d / 2 + 1.6, crawl: true },
      ]),
    tick(b, g) {
      if (b.arrived()) b.beckon(g);
      const p = me(g),
        under = Math.abs(p.x - wire.x) < wire.w / 2 && Math.abs(p.z - wire.z) < wire.d / 2;
      if (under) b.flag = 1;
      if (!b.flag) return false;
      if (p.z < wire.z - wire.d / 2) b.flag = 0;
      return p.z > wire.z + wire.d / 2 + 0.3;
    },
    progress: (b, g) => (b.flag ? clamp01((me(g).z - wire.z + wire.d / 2) / (wire.d + 0.3)) : 0),
    skip: (b, g) => b.put(g, me(g), { x: wire.x, z: wire.z + wire.d / 2 + 1.4 }, 0.6),
  },

  // Act 2: the rifle range.
  jog(
    1,
    "toRange",
    range,
    0,
    [
      { x: -37.6, z: 66 },
      { x: -35, z: 74 },
      { x: -20, z: 77.8 },
      { x: 3.6, z: 77.8 },
      { x: 2.4, z: 73.4 },
    ],
    { line: "You'll do. Up! Rifle range, at the double.", place: "Rifle range" },
  ),
  {
    id: "aim",
    act: 1,
    hud: ["ammo"],
    line: "That's your enemy: half-inch plywood. Take aim.",
    label: "Aim at the figure",
    keys: [key("aim", true)],
    hint: "Hold {aim} and put the front sight on the figure's chest.",
    marker: (_, g) => ({ at: { ...figures[0], y: g.players[g.teamSize].y }, label: "15 m", height: 2.2 }),
    enter(b, g) {
      b.march(g, sergeantId, [{ x: 2.4, z: 73.4 }]);
      if (!b.figureUp(g, 0)) b.raise(g, 0, figures[0]);
    },
    tick(b, g, input) {
      const p = me(g);
      const steady = !!input.aim && turnTo(p, figures[0]) < 0.045;
      b.count = steady ? b.count + 1 : 0;
      return b.count > 10;
    },
    skip: () => {},
  },
  {
    id: "shoot",
    act: 1,
    line: (b) =>
      ["Breathe out. Squeeze, don't snatch.", "Next one's further. Same again.", "Thirty-five yards. Take your time."][
        Math.min(2, b.count)
      ],
    label: "Drop three figures",
    keys: [key("aim", true), key("fire")],
    hint: "Hold {aim} until the sights settle, then click. Work the bolt between shots; he does it for you.",
    marker(b, g) {
      const n = figures.findIndex((_, i) => b.figureUp(g, i));
      return n < 0 ? undefined : { at: { ...figures[n], y: g.players[g.teamSize + n].y }, label: `${[15, 25, 35][n]} m`, height: 2.2 };
    },
    enter(b, g) {
      if (!b.figuresUp(g)) b.raise(g, b.count, figures[b.count]);
    },
    tick(b, g, input, events) {
      judgeShots(b, g, input, events, () => {
        b.count++;
        b.flag = g.tick + 24;
        b.coach(g, ["Hit!", "Down he goes.", "That's shooting."][b.count - 1] ?? "Hit!", true);
      });
      if (b.count >= 3) return true;
      if (b.flag && g.tick >= b.flag && !b.figuresUp(g)) b.raise(g, b.count, figures[b.count]);
      return false;
    },
    progress: (b) => b.count / 3,
    skip: (b, g) => figures.forEach((_, i) => b.drop(g, i)),
  },
  {
    id: "reload",
    act: 1,
    line: "Never walk about with a half-empty rifle.",
    label: "Reload",
    keys: [key("reload")],
    hint: "Press {reload}. Two five-round clips go in; you can't fire until they have.",
    enter: (_, g) => {
      const p = me(g);
      p.ammo = Math.min(p.ammo, 3);
      if (p.inventory) p.inventory.primary.ammo = p.ammo;
    },
    tick(_, g) {
      const p = me(g);
      return !p.reloadAt && p.ammo >= weaponProfile(p).magazine;
    },
    progress(_, g) {
      const p = me(g);
      return p.reloadAt ? clamp01(1 - (p.reloadAt - g.tick) / weaponProfile(p).reloadTicks) : 0;
    },
    skip(_, g) {
      me(g).ammo = weaponProfile(me(g)).magazine;
    },
  },
  {
    id: "madMinute",
    act: 1,
    rest: 75,
    line: (b) =>
      b.flag === 1
        ? "Rapid fire!"
        : b.flag === 2
          ? `Cease fire! ${b.count} down.`
          : "The mad minute. Every figure you see, fast as you can.",
    label: (b) => (b.flag === 2 ? shootingGrade(b.count).name : "Hit all you can"),
    keys: [key("aim", true), key("fire"), key("reload")],
    hint: "Keep the sights up between shots and swing to the next figure.",
    enter(b, g) {
      const p = me(g);
      p.ammo = weaponProfile(p).magazine;
      b.count = b.flag = 0;
      madFigures.forEach((_, i) => b.drop(g, i, false));
    },
    tick(b, g, input, events) {
      const t = b.age(g) - madLeadIn;
      if (t < 0) {
        if (t % 30 === 0) b.sounds.push("tock");
        judgeShots(b, g, input, events, () => {});
        return false;
      }
      if (t === 0) b.sounds.push("whistle");
      if (t >= basicRules.madMinuteTicks) {
        if (b.flag !== 2) {
          b.flag = 2;
          b.sounds.push("whistle");
          b.report.madHits = b.count;
          madFigures.forEach((_, i) => b.drop(g, i, false));
          const grade = shootingGrade(b.count);
          b.coach(
            g,
            grade.id === "marksman"
              ? "Marksman. They'll think it's a machine gun."
              : grade.id === "third"
                ? "Third class. It'll come."
                : `${grade.name}. Good enough for the line.`,
            grade.id !== "third",
          );
        }
        return true;
      }
      b.flag = 1;
      judgeShots(b, g, input, events, () => {
        b.count++;
      });
      // Two figures stand at a time, never the same place twice running.
      if (b.figuresUp(g) < 2 && t % 9 === 0) {
        const n = (b.marked.length * 3) % madFigures.length;
        b.marked.push(n);
        if (!b.figureUp(g, n)) b.raise(g, n, madFigures[n]);
      }
      return false;
    },
    progress: (b, g) => clamp01((b.age(g) - madLeadIn) / basicRules.madMinuteTicks),
    count(b, g) {
      const t = b.age(g) - madLeadIn;
      if (b.flag === 2) return `${b.count} hits`;
      return t < 0
        ? `Ready · ${Math.ceil(-t / 30)}`
        : `${Math.ceil((basicRules.madMinuteTicks - t) / 30)} s · ${b.count} hit${b.count === 1 ? "" : "s"}`;
    },
  },

  // Act 3: the grenade bay.
  jog(
    2,
    "toBombs",
    grenades,
    Math.PI,
    [
      { x: 3.6, z: 77.8 },
      { x: 13, z: 78 },
      { x: 27, z: 69 },
      { x: 32, z: 59.6 },
      { x: 42, z: 57.6 },
      { x: 50.2, z: 63 },
    ],
    { line: "Bombs next. Keep up, keep up!", place: "Grenade bay" },
  ),
  {
    id: "grenade",
    act: 2,
    line: (_, g) => (g.grenades.some((q) => q.actor === 0) ? "Wait for it…" : "Three of them behind a bank. One bomb, lobbed high."),
    label: "Throw a grenade onto them",
    keys: [key("grenade")],
    hint: "Face the figures, look a little above their heads and press {grenade}.",
    marker: () => ({ at: { ...bombMark, y: 0 }, label: "21 m", height: 2.3 }),
    enter(b, g) {
      me(g).grenades = 2;
      bombTargets.forEach((at, i) => {
        if (!b.figureUp(g, i)) b.raise(g, i, at);
      });
    },
    tick(b, g, _, events) {
      const p = me(g);
      for (const e of events) {
        if (e.type === "grenadeThrow" && e.actor === 0) b.report.bombs++;
        if (e.type !== "grenadeExplosion" || e.actor !== 0) continue;
        const near = Math.min(...bombTargets.map((at) => dist(at, e.at)));
        b.report.bombMiss = Math.min(b.report.bombMiss ?? Infinity, near);
        if (near < 4.5) {
          bombTargets.forEach((_, i) => b.drop(g, i));
          b.coach(g, b.report.bombs === 1 ? "First throw! Fritz will hate you." : "That's cleared them.", true);
          return true;
        }
        b.coach(g, bombVerdict(p, bombMark, e.at));
      }
      if (!p.grenades && !p.throwAction && !g.grenades.some((q) => q.actor === 0)) p.grenades = 2;
      return false;
    },
    skip: (b, g) => bombTargets.forEach((_, i) => b.drop(g, i)),
  },

  // Act 4: the bayonet lane.
  jog(
    3,
    "toLane",
    chargeLine,
    0,
    [
      { x: 54, z: 57.4 },
      { x: 61.5, z: 49 },
      { x: 63.4, z: 37 },
      { x: 58.6, z: 29.4 },
      { x: 50, z: 27.6 },
      { x: 50, z: 23 },
    ],
    { line: "Your section's waiting at the bayonet lane.", place: "Bayonet lane" },
    {
      enter(b, g) {
        me(g).grenades = 0;
        b.clearReds(g);
        sacks.forEach((at, i) => b.hangSack(g, i, at));
        sectionIds.forEach((id, i) =>
          b.station(g, id, { x: [sacks[0].x, sacks[1].x, sacks[4].x, 45.6, 49.2][i], z: chargeLine.z - (i < 3 ? 2 : 0.6) }, 0),
        );
      },
    },
  ),
  {
    id: "charge",
    act: 3,
    rest: 50,
    line: (b) => (b.flag ? "Charge! Yell, damn you!" : "Fix bayonets! On my whistle, all together…"),
    label: "Sprint and drive it home",
    keys: [key("sprint", true), key("forward", true), key("melee")],
    hint: "Run straight at a sack. At full sprint press {melee}: the blade strikes when you reach it.",
    marker: () => ({ at: sacks[2], label: "Your sack", height: 2.6 }),
    enter(b, g) {
      if (!b.report.chargeTicks) b.march(g, sergeantId, [{ x: 50, z: 23 }], { face: 0 });
    },
    tick(b, g, _, events) {
      if (!b.flag && b.age(g) > 80) {
        b.flag = g.tick;
        b.sounds.push("whistle");
        const to = [sacks[0], sacks[1], sacks[4]];
        b.march(g, sergeantId, [{ x: sacks[3].x, z: sacks[3].z + 1.5, run: true }], { face: 0, thrust: true });
        sectionIds.forEach((id, i) =>
          b.march(g, id, [{ x: to[i]?.x ?? 45.6 + (i - 3) * 3.6, z: i < 3 ? to[i].z + 1.5 : 8.6, run: true }], { face: 0, thrust: i < 3 }),
        );
      }
      for (const e of events) {
        if (e.type !== "melee" || e.actor !== 0 || e.phase !== "strike") continue;
        if (e.damage && e.target !== null && g.players[e.target]?.strawDummy) {
          if (b.flag) b.report.chargeTicks = g.tick - b.flag;
          b.coach(g, e.kind === "charge" ? "Straight through him!" : "In, twist, out. At a run it kills outright.", true);
          return true;
        }
        b.coach(g, "You stabbed the air. Keep running until it lands.");
      }
      return false;
    },
    skip: () => {},
  },

  // Act 5: the guns.
  jog(
    4,
    "toGuns",
    observer,
    -0.76,
    [
      { x: 48.2, z: 21 },
      { x: 47, z: 27.6 },
      { x: 31, z: 30 },
      { x: 25, z: 21.4 },
    ],
    { line: "Rifles don't win battles. Guns do. Come and see.", place: "Observation post" },
    { hud: ["map"] },
  ),
  {
    id: "glasses",
    act: 4,
    glasses: true,
    line: "There's a machine gun in that house. Have a look.",
    label: "Raise your binoculars",
    keys: [key("glasses")],
    hint: "Press {glasses} to look through the binoculars. Press it again to put them away.",
    marker: () => ({ at: { ...house, y: 0 }, label: "The house", height: 5 }),
    enter: (b, g) => b.clearReds(g),
    tick(b, _, input) {
      if (input.observing) b.count++;
      return b.count > 10;
    },
    skip: () => {},
  },
  {
    id: "ranging",
    act: 4,
    glasses: true,
    // The battery takes no new call until the round's mission is over.
    rest: 40,
    line: (_, g) =>
      g.artillery.missions.some((m) => m.actor === 0) ? "On its way. Watch where it bursts." : "One round first, to find the range.",
    label: (_, g) => (g.artillery.missions.some((m) => m.actor === 0) ? "Watch the house" : "Call one shell on the house"),
    keys: (_, g) => (me(g).command.observing ? [key("fire")] : [key("glasses"), key("fire")]),
    hint: "With the binoculars up, put the cross on the house and left-click.",
    marker: (_, g) => (me(g).command.observing ? undefined : { at: { ...house, y: 0 }, label: "The house", height: 5 }),
    enter: (_, g) => giveGuns(g),
    tick(b, g, _, events) {
      for (const e of events) {
        if (e.type === "artilleryCall" && e.actor === 0) {
          b.flag = onHouse(e.target) ? 1 : 2;
          // Straight to the salvo: he can have it.
          if (!e.ranging && b.flag === 1) return true;
        }
        if (e.type === "artilleryImpact" && e.actor === 0) {
          if (b.flag === 1) {
            b.coach(g, "There. The battery has the range now.", true);
            return true;
          }
          b.coach(g, "That's a field. Put the cross on the house.");
          giveGuns(g);
        }
      }
      return false;
    },
    skip: () => {},
  },
  {
    id: "salvo",
    act: 4,
    glasses: true,
    rest: 70,
    line: (b) => (b.flag ? "Shot out! Watch this." : "Same mark. Now give them the whole battery."),
    label: (b) => (b.flag ? "Watch the house" : "Fire all guns"),
    keys: (_, g) => (me(g).command.observing ? [key("aim")] : [key("glasses"), key("aim")]),
    hint: "Glasses up, cross on the house, then right-click for all the guns at once.",
    marker: (_, g) => (me(g).command.observing ? undefined : { at: { ...house, y: 0 }, label: "The house", height: 5 }),
    enter(b, g) {
      if (g.artillery.missions.some((m) => m.actor === 0 && !m.ranging)) b.flag = 1;
      else g.artillery.readyAt.blue = Math.min(g.artillery.readyAt.blue, g.tick);
    },
    tick(b, g, _, events) {
      for (const e of events) {
        if (e.type === "artilleryCall" && e.actor === 0 && !e.ranging) {
          if (onHouse(e.target)) b.flag = 1;
          else b.coach(g, "Not there! The house, man.");
        }
        if (e.type === "artilleryImpact" && e.actor === 0 && e.mission !== heavyMission && b.flag) {
          b.count++;
          if (b.count === 3) finishHouse(b, g);
        }
      }
      if (!b.flag && !g.artillery.missions.some((m) => m.actor === 0))
        g.artillery.readyAt.blue = Math.min(g.artillery.readyAt.blue, g.tick);
      return b.count >= artilleryRules.shellCount;
    },
    progress: (b) => (b.flag ? b.count / artilleryRules.shellCount : 0),
    skip: (b, g) => finishHouse(b, g),
  },

  // Act 6: a man down on the road.
  {
    id: "bandage",
    act: 5,
    hud: ["health"],
    line: (b, g) =>
      me(g).tending
        ? "Hold it tight. Keep the pressure on."
        : b.age(g) < 60
          ? "Counter-fire! Get down!"
          : "Man down on the road! Get to him!",
    label: (_, g) => (dist(me(g), casualty) < 2.2 ? "Hold to help him" : "Run to the wounded man"),
    keys: (_, g) => (dist(me(g), casualty) < 2.2 ? [key("interact", true)] : [key("sprint", true), key("forward", true)]),
    hint: "Stand over him, stay still and hold {interact} until the bandage is on.",
    marker: (_, g) => ({ at: g.players[casualtyId], label: "Wounded", height: 1.3 }),
    enter(b, g) {
      b.lockGuns(g);
      const q = g.players[casualtyId];
      if (q.downed) return;
      b.station(g, casualtyId, casualty, 2.2);
      b.march(g, casualtyId, [], { face: 2.2 });
      launchShell(g, { x: casualty.x + 9, z: casualty.z - 8 }, 9500, -1, "red", true);
      putDown(g, q, { source: -1, tick: g.tick, damage: 80, kind: "artillery", weapon: "Shell splinter" }, "red");
      b.march(g, sergeantId, [
        { x: 28, z: 10, run: true },
        { x: casualty.x + 1.6, z: casualty.z - 1.6, run: true },
      ]);
    },
    tick(b, g, _, events) {
      const q = g.players[casualtyId],
        p = me(g);
      if (events.some((e) => e.type === "revived" && e.actor === casualtyId)) {
        b.coach(g, "He'll fight again, thanks to you.", true);
        return true;
      }
      // He holds on as long as it takes, and nobody else reaches him first.
      if (q.downed) q.downed.bleedUntil = g.tick + 20 * 30;
      if (p.tending?.dragging) b.coach(g, "Don't drag him about. Stand still and bandage.");
      return false;
    },
    progress: (_, g) => (me(g).tending ? bandageProgress(me(g)) : 0),
    skip(b, g) {
      const q = g.players[casualtyId];
      q.downed = null;
      b.station(g, casualtyId, q);
    },
  },
  jog(
    5,
    "toTrench",
    { x: trench.x - 1, z: trench.z },
    0,
    [
      { x: 28, z: -20 },
      { x: 26.5, z: -31.6 },
      { x: 33, z: trench.z },
      { x: trench.x + 0.8, z: trench.z },
    ],
    { line: "Now the real thing. Into the jump-off trench.", place: "Jump-off trench" },
    {
      enter(b, g) {
        sectionIds.forEach((id, i) => b.station(g, id, trenchMan(i), 0));
        b.march(g, casualtyId, [
          { x: 28, z: -20, run: true },
          { x: 26.5, z: -31.6, run: true },
          { x: 35, z: trench.z, run: true },
        ]);
      },
    },
  ),

  // Act 7: over the top.
  {
    id: "gas",
    act: 6,
    line: "GAS! GAS! GAS!",
    label: "Put your mask on",
    keys: [key("mask")],
    hint: "Press {mask}. It takes a second to seal; hold your breath.",
    enter(b, g) {
      b.setCheckpoint({ x: trench.x - 1, z: trench.z }, 0);
      b.sounds.push("alarm");
      if (g.gas.clouds.length) return;
      const landAt = g.tick + artilleryRules.flightTicks + 24;
      g.gas.clouds.push({
        id: ++g.gas.sequence,
        team: "red",
        actor: -1,
        x: trench.x,
        z: trench.z - 9,
        heading: Math.PI / 2,
        landAt,
        endsAt: landAt + gasStrikeSpan(),
        launched: 0,
        bursts: [],
      });
    },
    tick(b, g) {
      const p = me(g);
      if (b.age(g) % 45 === 44 && !p.gasMask?.worn) b.sounds.push("alarm");
      if (b.age(g) > 150 && !p.gasMask?.worn && !b.flag) {
        b.flag = 1;
        b.coach(g, "Mask, man! You're breathing it!");
      }
      return masked(p, g.tick);
    },
    skip(_, g) {
      me(g).gasMask = { worn: true, since: g.tick - 60, from: 1 };
    },
  },
  {
    id: "zero",
    act: 6,
    rest: 6,
    line(b, g) {
      const left = zeroTicks - b.age(g);
      return left > 6 * 30
        ? "Heads down. Our guns are on their line."
        : g.gas.clouds.length
          ? "Nearly. Keep that mask on."
          : masked(me(g), g.tick)
            ? "Gas is clear. Masks off, you can't aim in them."
            : "Wait for the whistle…";
    },
    label: (_, g) => (g.gas.clouds.length ? "Keep your head down" : me(g).gasMask?.worn ? "Take your mask off" : "Stand by"),
    keys: (_, g) => (!g.gas.clouds.length && me(g).gasMask?.worn ? [key("mask")] : []),
    hint: "Press {mask} to take the mask off.",
    tick(b, g) {
      const t = b.age(g);
      if (t < zeroTicks - 60 && t % 16 === 0) {
        const n = t / 16,
          spread = Math.sin(n * 12.9898) * 43758.5453,
          u = spread - Math.floor(spread);
        launchShell(g, { x: 28 + u * 24, z: -64 - ((n * 7) % 24) }, 9600, -1, "blue", false, false, undefined, "bombard");
      }
      if (t % 30 === 0 && t < zeroTicks) b.sounds.push("tock");
      // The cloud blows through at speed: the wait is for the guns, not the gas.
      for (const cloud of g.gas.clouds) {
        const early = Math.min(3, Math.max(0, cloud.endsAt - g.tick));
        if (g.tick > cloud.landAt + 120) {
          cloud.landAt -= early;
          cloud.endsAt -= early;
        }
      }
      return t >= zeroTicks && !g.gas.clouds.length && !me(g).gasMask?.worn;
    },
    count: (b, g) => `Zero hour · ${Math.max(0, Math.ceil((zeroTicks - b.age(g)) / 30))}`,
    progress: (b, g) => clamp01(b.age(g) / zeroTicks),
    skip(_, g) {
      g.gas.clouds = [];
      me(g).gasMask = null;
    },
  },
  {
    id: "over",
    act: 6,
    hud: ["flags"],
    rest: 1,
    line: "Over the top! Come on!",
    label: "Climb out of the trench",
    keys: [key("forward", true), key("mantle")],
    hint: "Step up to the front of the trench, face the enemy and press {mantle}.",
    marker: () => ({ at: { x: trench.x - 1, z: trench.step }, label: "Up and over", height: 1.4 }),
    enter(b, g) {
      if (!b.live) {
        b.sounds.push("whistle");
        b.report.assaultTicks = g.tick;
        const p = me(g);
        p.grenades = 2;
        // Shaken by the barrage, and poor shots: a first assault should be won.
        enemyLine.forEach((at, i) => {
          b.enlist(g, i, at);
          b.red(g, i).suppression = 1;
        });
        const easy = g.settingsOf("red");
        g.sideSettings = { ...g.sideSettings, red: { ...easy, aimError: easy.aimError * 2.2 }, blue: g.settingsOf("blue") };
        b.live = true;
        for (const q of g.players) if (q.team === "blue" && q.hp > 0 && q.id) q.protectedUntil = g.tick + 90;
        for (const id of [sergeantId, ...sectionIds, casualtyId]) {
          const q = g.players[id];
          if (q.hp > 0) b.march(g, id, [{ x: q.x, z: trench.step - 2.2, climb: true, run: true }]);
        }
      }
    },
    tick: (_, g) => me(g).z < trench.step - 0.7 && !me(g).mantle,
    skip: (b, g) => b.put(g, me(g), { x: trench.x - 1, z: trench.step - 2 }, 0),
  },
  {
    id: "assault",
    act: 6,
    rest: 60,
    line(b, g) {
      const flag = g.sectors[0];
      if (flag.owner === "blue") return "That's our flag! We've done it!";
      if (!inTrench(g) && flagOccupant(g, me(g), flag)) return redsLeft(g) ? "Hold it! They want it back." : "Hold it. It's nearly ours.";
      return b.age(g) < 120 ? "Don't bunch up! Make for the flag!" : "Take that flag!";
    },
    label: (_, g) => (flagOccupant(g, me(g), g.sectors[0]) ? "Stay by the flag" : "Take the flag"),
    keys: (_, g) =>
      flagOccupant(g, me(g), g.sectors[0]) ? [key("aim", true), key("fire")] : [key("sprint", true), key("forward", true), key("fire")],
    hint: "Get to the flag and stand near it. More of your side on it takes it faster.",
    marker: () => ({ at: flagAt, label: "Flag C", height: 4 }),
    enter: () => {},
    tick(b, g) {
      const flag = g.sectors[0];
      // They had one go at it: no second wave, and stragglers don't hold up the end.
      for (const q of g.players) if (q.team === "red" && q.hp <= 0) q.respawnAt = Infinity;
      if (flag.owner !== "blue" || !flagOccupant(g, me(g), flag)) return false;
      b.report.assaultTicks = g.tick - (b.report.assaultTicks ?? g.tick);
      b.coach(g, "You're no recruit any more.", true);
      return true;
    },
    progress: (_, g) => clamp01(g.sectors[0].control),
    count: (_, g) => (redsLeft(g) ? `${redsLeft(g)} enemy left` : undefined),
  },
];
