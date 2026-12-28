// The rifle range of Basic training: three figures, a reload, the mad minute,
// and the Lewis gun off the bench.
import { type BasicBeat, clamp01, jog, key, turnTo, walkKeys } from "./basic-beat";
import { basicRules, sergeantId, shootingGrade } from "./basic-rules";
import type { BasicTraining } from "./basic-training";
import type { Command } from "./command";
import type { Vec, V3 } from "./engine/vec";
import { equipLoadout } from "./loadouts";
import { dist } from "./map";
import type { Event } from "./sim-types";
import type { Game } from "./simulation";
import { basicMarks } from "./training-map";
import { layWeapon } from "./weapon-drops";
import { weaponProfile } from "./weapons";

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
// The machine gun lies on the bench behind the firing line, as at the weapon range.
const lewisBench = { x: 9, y: 0.55, z: 76 };
/** Where each recruit's own Lewis lies: end to end along the bench, or in the middle for one alone. */
const lewisAt = (b: BasicTraining, who = b.who) => {
  const n = Math.max(0, b.recruits.indexOf(who));
  if (b.recruits.length === 1) return lewisBench;
  return { ...lewisBench, x: lewisBench.x + (n % 2 ? 0.7 : -0.7), z: lewisBench.z + (n > 1 ? 0.2 : 0) };
};
const middle = (points: readonly Vec[]) => ({
  x: points.reduce((sum, p) => sum + p.x, 0) / points.length,
  z: points.reduce((sum, p) => sum + p.z, 0) / points.length,
});
/** Puts this recruit's Lewis on the bench, unless it is there or in his hands. */
function layLewis(b: BasicTraining, g: Game) {
  const p = b.me(g),
    at = lewisAt(b),
    on = (d: (typeof g.weaponDrops.list)[number], mark: Vec) => d.weapon.kind === "machineGun" && dist(middle(d.points), mark) < 0.5;
  if (holdsLewis(b, g) || g.weaponDrops.list.some((d) => on(d, at))) return;
  // One put down off the marks is nobody's, and would only be in the way.
  g.weaponDrops.list = g.weaponDrops.list.filter((d) => b.recruits.some((r) => on(d, lewisAt(b, r))));
  // Built as a gunner's own kit would carry it.
  const gunner = { faction: p.faction } as typeof p;
  equipLoadout(gunner, "support", "service");
  layWeapon(g, { ...gunner.inventory!.primary }, at, Math.PI / 2, { team: p.team, faction: p.faction });
}
const lewisFigures = [0, 3, 5];
const holdsLewis = (b: BasicTraining, g: Game) => b.me(g).loadout === "support";
const issue = (b: BasicTraining, g: Game, kit: "rifleman" | "support") => {
  const p = b.me(g);
  equipLoadout(p, kit, "service");
  p.grenades = p.smokes = p.rifleGrenades = 0;
};
/** Counts a figure for the recruit who dropped it, and for them all. */
const score = (b: BasicTraining) => {
  b.count++;
  b.field.count++;
};
/** The Lewis gun goes back on the bench's books and the rifle back in his hands. */
export function returnLewis(b: BasicTraining, g: Game) {
  g.weaponDrops.list = [];
  if (holdsLewis(b, g)) issue(b, g, "rifleman");
}

const raiseNext = (b: BasicTraining, g: Game) => {
  const n = Math.min(b.field.count, figures.length - 1);
  if (!b.figuresUp(g)) b.raise(g, n, figures[n]);
};

// What a miss looked like from behind the shooter: judged as the round leaves,
// against the figure nearest the line of the barrel.
const verdicts = new WeakMap<BasicTraining, Map<number, string>>();
function judgeShots(b: BasicTraining, g: Game, input: Command, events: readonly Event[], hit: (figure: number) => void) {
  const shots = verdicts.get(b) ?? new Map<number, string>();
  verdicts.set(b, shots);
  const p = b.me(g);
  for (const e of events) {
    if (e.type === "fire" && e.actor === b.who.id) shots.set(e.projectile, shotVerdict(g, e, !!input.aim, Math.hypot(p.vx, p.vz)));
    if (e.type !== "impact" || e.actor !== b.who.id) continue;
    const said = shots.get(e.projectile);
    shots.delete(e.projectile);
    const target = e.hit && e.target !== null ? g.players[e.target] : undefined;
    if (target?.figureTarget?.up) {
      if (!b.beat.unscored) b.report.hits++;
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
const { range } = basicMarks;

export const rangeBeats: readonly BasicBeat[] = [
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
      const p = b.me(g);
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
        Math.min(2, b.field.count)
      ],
    // Between friends each must have dropped one himself.
    label: "Drop three figures",
    keys: [key("aim", true), key("fire")],
    hint: "Hold {aim} until the sights settle, then click. Work the bolt between shots; he does it for you.",
    marker(b, g) {
      const n = figures.findIndex((_, i) => b.figureUp(g, i));
      return n < 0 ? undefined : { at: { ...figures[n], y: g.players[g.teamSize + n].y }, label: `${[15, 25, 35][n]} m`, height: 2.2 };
    },
    enter(b, g) {
      raiseNext(b, g);
    },
    stage(b, g) {
      if (g.tick >= b.field.flag) raiseNext(b, g);
    },
    tick(b, g, input, events) {
      judgeShots(b, g, input, events, () => {
        score(b);
        b.field.flag = g.tick + 24;
        b.coach(g, ["Hit!", "Down he goes.", "That's shooting."][b.field.count - 1] ?? "Hit!", true);
      });
      return b.field.count >= 3 && b.count > 0;
    },
    progress: (b) => clamp01(b.field.count / 3),
    skip: (b, g) => figures.forEach((_, i) => b.drop(g, i)),
  },
  {
    id: "reload",
    act: 1,
    line: "Never walk about with a half-empty rifle.",
    label: "Reload",
    keys: [key("reload")],
    hint: "Press {reload}. Two five-round clips go in; you can't fire until they have.",
    enter: (b, g) => {
      const p = b.me(g);
      p.ammo = Math.min(p.ammo, 3);
      if (p.inventory) p.inventory.primary.ammo = p.ammo;
    },
    tick(b, g) {
      const p = b.me(g);
      return !p.reloadAt && p.ammo >= weaponProfile(p).magazine;
    },
    progress(b, g) {
      const p = b.me(g);
      return p.reloadAt ? clamp01(1 - (p.reloadAt - g.tick) / weaponProfile(p).reloadTicks) : 0;
    },
    skip(b, g) {
      b.me(g).ammo = weaponProfile(b.me(g)).magazine;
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
      const p = b.me(g);
      p.ammo = weaponProfile(p).magazine;
      b.count = b.flag = 0;
      madFigures.forEach((_, i) => b.drop(g, i, false));
    },
    stage(b, g) {
      const t = b.age(g) - madLeadIn;
      if (t < 0) {
        if (t % 30 === 0) b.sound("tock");
        return;
      }
      if (t === 0 || t === basicRules.madMinuteTicks) b.sound("whistle");
      if (t >= basicRules.madMinuteTicks) return madFigures.forEach((_, i) => b.drop(g, i, false));
      // Two figures stand at a time for each recruit, never the same place twice running.
      if (b.figuresUp(g) < Math.min(2 * b.recruits.length, 5) && t % 9 === 0) {
        const n = (b.field.marked.length * 3) % madFigures.length;
        b.field.marked.push(n);
        if (!b.figureUp(g, n)) b.raise(g, n, madFigures[n]);
      }
    },
    tick(b, g, input, events) {
      const t = b.age(g) - madLeadIn;
      if (t < 0) {
        judgeShots(b, g, input, events, () => {});
        return false;
      }
      if (t >= basicRules.madMinuteTicks) {
        if (b.flag !== 2) {
          b.flag = 2;
          b.report.madHits = b.count;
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
      judgeShots(b, g, input, events, () => score(b));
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

  {
    id: "lewis",
    act: 1,
    line: "Now the Lewis gun. It's on the bench behind you.",
    label: (b, g) => (dist(b.me(g), lewisAt(b)) < 2 ? "Pick it up" : "Go to the bench"),
    keys: (b, g) => (dist(b.me(g), lewisAt(b)) < 2 ? [key("interact")] : walkKeys),
    hint: "Walk up to the marked bench and press {interact}. Any weapon on the ground is taken the same way.",
    marker: (b) => ({ at: lewisAt(b), label: "Lewis gun", height: 1.5 }),
    enter(b, g) {
      b.march(g, sergeantId, [{ x: 5.6, z: 73.6 }]);
      layLewis(b, g);
    },
    tick(b, g) {
      if (!holdsLewis(b, g)) {
        // A friend who pressed twice has taken his as well.
        if (g.tick % 30 === 0) layLewis(b, g);
        return false;
      }
      // His rifle is cleared away, or a friend would pick that up instead.
      g.weaponDrops.list = g.weaponDrops.list.filter((d) => d.weapon.kind === "machineGun");
      return true;
    },
    skip: (b, g) => issue(b, g, "support"),
  },
  {
    id: "burst",
    act: 1,
    unscored: true,
    line: "Lie down and it shoots straight. Short bursts!",
    label: "Drop all three",
    keys: [key("prone"), key("aim", true), key("fire", true)],
    hint: "Press {prone} to lie down, hold {aim}, and fire a few rounds at a time. A long burst climbs over them.",
    marker(b, g) {
      const n = lewisFigures.find((_, i) => b.figureUp(g, i));
      const i = n === undefined ? -1 : lewisFigures.indexOf(n);
      return i < 0 ? undefined : { at: { ...madFigures[n!], y: g.players[g.teamSize + i].y }, label: "Next one", height: 2.2 };
    },
    enter(b, g) {
      if (!holdsLewis(b, g)) issue(b, g, "support");
    },
    // Up again while a recruit has yet to drop one himself.
    stage(b, g) {
      if (!b.figuresUp(g) && g.tick >= b.field.flag) lewisFigures.forEach((n, i) => b.raise(g, i, madFigures[n]));
    },
    tick(b, g, input, events) {
      judgeShots(b, g, input, events, () => {
        score(b);
        b.field.flag = g.tick + 24;
      });
      if (b.field.count < lewisFigures.length || !b.count) return false;
      b.coach(g, "One gun, and nobody crosses that field.", true);
      return true;
    },
    progress: (b) => clamp01(b.field.count / lewisFigures.length),
    skip: (b, g) => lewisFigures.forEach((_, i) => b.drop(g, i)),
  },
];
