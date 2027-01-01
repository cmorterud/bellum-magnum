// The script of Basic training: every step the sergeant takes a recruit
// through, in order. Each beat holds his line, the keys that do it, what he
// does to show it, and how the simulation knows the recruit has done it.
// src/basic-training.ts runs it; src/basic-training-view.ts draws it.
import { artilleryRules, launchShell } from "./artillery";
import { type BasicBeat, clamp01, jog, key, standUp, turnTo, up, walkKeys } from "./basic-beat";
import { rangeBeats, returnLewis } from "./basic-range";
import { tankBeats } from "./basic-tank";
import type { BasicTraining } from "./basic-training";
import { casualtyId, sectionIds, sergeantId } from "./basic-rules";
import { flagOccupant } from "./domination";
import { artilleryExplosionProfile, type ExplosionProfile } from "./destruction";
import { bandageProgress, downedRules, putDown } from "./downed";
import type { Vec } from "./engine/vec";
import { gasStrikeSpan, masked } from "./gas";
import { dist, groundHeight } from "./map";
import type { Game } from "./simulation";
import { basicMarks } from "./training-map";

const metres = (v: number) => `${Math.max(1, Math.round(v))} m`;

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

const smokeMark = { x: 48, z: 77 };
/** Smoke nearer than this hides the thrower and nobody else. */
const smokeReach = 10;

// --- The bayonet lane --------------------------------------------------------
/** The sack each recruit runs at; the sergeant has the fourth, and the section whatever is left. */
const recruitSacks = [2, 4, 1, 0];
const ownSack = (b: BasicTraining) => basicMarks.sacks[recruitSacks[b.recruits.indexOf(b.who)] ?? 2];

// --- The guns ----------------------------------------------------------------
const house = { x: 0, z: -8 };
const onHouse = (at: Vec, margin = 16) => dist(at, house) < margin;
const giveGuns = (g: Game) => {
  g.artillery.readyAt.blue = Math.min(g.artillery.readyAt.blue, g.tick);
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
      const caller = b.recruits[0]?.id ?? 0;
      const struck = g.explode(burst, caller, "blue", heavyShell);
      g.emit({
        type: "artilleryImpact",
        actor: caller,
        mission: heavyMission,
        shell: heavyMission,
        at: burst,
        radius: heavyShell.radius,
        hits: struck,
      });
    }),
  );
}

/** Another recruit has his hands on the wounded man already. */
const helped = (b: BasicTraining, g: Game) => b.recruits.some((r) => r !== b.who && g.players[r.id].tending);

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
const inTrench = (b: BasicTraining, g: Game) => {
  const p = b.me(g),
    t = basicMarks.trench;
  return Math.abs(p.x - t.x) < t.w / 2 && p.z < t.z + t.d / 2 && p.z > t.step - 0.6 && p.y < -0.3;
};
const redsLeft = (g: Game) => g.players.filter((q) => q.team === "red" && q.hp > 0 && !q.figureTarget && !q.strawDummy).length;

const { muster, beam, wall, wire, range, grenades, chargeLine, sacks, observer, casualty, tank, trench } = basicMarks;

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
    enter: (b, g) => b.setCheckpoint(b.me(g), b.me(g).yaw),
    tick(b, g) {
      if (b.age(g) > 20) b.beckon(g);
      if (turnTo(b.me(g), g.players[sergeantId]) < 0.2) b.count++;
      return b.count > 12;
    },
    skip: () => {},
  },
  {
    id: "walk",
    act: 0,
    line: "The front wants you tonight. I've got you till then. Come here.",
    label: "Walk to him",
    keys: walkKeys,
    hint: "Face him with the mouse and hold {forward}.",
    marker: (_, g) => ({ at: g.players[sergeantId], label: "Sgt. Hobbs", height: 2.15 }),
    tick(b, g) {
      b.beckon(g);
      return dist(b.me(g), g.players[sergeantId]) < 2.8;
    },
    skip: (b, g) => b.stand(g, { x: muster.x - 1.6, z: muster.z + 1.5 }, 0.2),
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
      const p = b.me(g);
      if (events.some((e) => e.type === "dash" && e.actor === b.who.id)) b.flag = 1;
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
    skip: (b, g) => b.stand(g, { x: beam.x - 1, z: 60 }, 0),
  },
  {
    id: "climb",
    act: 0,
    line: "Over the wall. Don't go looking for a gate.",
    label: (b, g) => (up(b, g) ? "Stand up first" : "Climb the wall"),
    keys: (b, g) => (up(b, g) ? standUp(b, g) : [key("mantle")]),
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
      return events.some(
        (e) => e.type === "mantle" && e.actor === b.who.id && e.phase === "end" && e.to.z < 56 && Math.abs(e.to.x + 48) < 5,
      );
    },
    skip: (b, g) => b.stand(g, { x: wall.x, z: 54 }, 0),
  },
  {
    id: "crawl",
    act: 0,
    line: "Wire. On your belly, or it'll hang you up.",
    label: (b, g) => (b.me(g).prone ? "Crawl through" : "Lie down"),
    keys: (b, g) => (b.me(g).prone ? [key("forward", true)] : [key("prone")]),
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
      const p = b.me(g),
        under = Math.abs(p.x - wire.x) < wire.w / 2 && Math.abs(p.z - wire.z) < wire.d / 2;
      if (under) b.flag = 1;
      if (!b.flag) return false;
      if (p.z < wire.z - wire.d / 2) b.flag = 0;
      return p.z > wire.z + wire.d / 2 + 0.3;
    },
    progress: (b, g) => (b.flag ? clamp01((b.me(g).z - wire.z + wire.d / 2) / (wire.d + 0.3)) : 0),
    skip: (b, g) => b.stand(g, { x: wire.x, z: wire.z + wire.d / 2 + 1.4 }, 0.6),
  },

  ...rangeBeats,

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
    { line: "Leave it for the gunners. Bombs next. Keep up!", place: "Grenade bay" },
    { enter: (b, g) => returnLewis(b, g) },
  ),
  {
    id: "grenade",
    act: 2,
    line: (b, g) => (g.grenades.some((q) => q.actor === b.who.id) ? "Wait for it…" : "Three of them behind a bank. One bomb, lobbed high."),
    label: "Throw a grenade onto them",
    keys: [key("grenade")],
    hint: "Face the figures, look a little above their heads and press {grenade}.",
    marker: () => ({ at: { ...bombMark, y: 0 }, label: "21 m", height: 2.3 }),
    enter: (b, g) => {
      b.me(g).grenades = 2;
    },
    // Up again for a friend who has yet to clear them.
    stage(b, g) {
      if (!b.figuresUp(g) && g.tick >= b.field.flag) bombTargets.forEach((at, i) => b.raise(g, i, at));
    },
    tick(b, g, _, events) {
      const p = b.me(g);
      for (const e of events) {
        if (e.type === "grenadeThrow" && e.actor === b.who.id) b.report.bombs++;
        if (e.type !== "grenadeExplosion" || e.actor !== b.who.id) continue;
        const near = Math.min(...bombTargets.map((at) => dist(at, e.at)));
        b.report.bombMiss = Math.min(b.report.bombMiss ?? Infinity, near);
        if (near < 4.5) {
          bombTargets.forEach((_, i) => b.drop(g, i));
          b.field.flag = g.tick + 30;
          b.coach(g, b.report.bombs === 1 ? "First throw! Fritz will hate you." : "That's cleared them.", true);
          return true;
        }
        b.coach(g, bombVerdict(p, bombMark, e.at));
      }
      if (!p.grenades && !p.throwAction && !g.grenades.some((q) => q.actor === b.who.id)) p.grenades = 2;
      return false;
    },
    skip: (b, g) => bombTargets.forEach((_, i) => b.drop(g, i)),
  },
  {
    id: "smoke",
    act: 2,
    rest: 60,
    line: (b, g) =>
      g.grenades.some((q) => q.actor === b.who.id) ? "Give it a moment…" : "Now smoke. They can't aim at what they can't see.",
    label: "Throw smoke in front of you",
    keys: [key("smoke")],
    hint: "Face the marker and press {smoke}. It hides you for twenty seconds, but bullets still come through.",
    marker: () => ({ at: { ...smokeMark, y: 0 }, label: "Smoke here", radius: 2.5 }),
    enter: (b, g) => {
      b.me(g).grenades = 0;
      b.me(g).smokes = 1;
    },
    tick(b, g, _, events) {
      const p = b.me(g);
      for (const e of events) {
        if (e.type !== "smokeBloom" || e.actor !== b.who.id) continue;
        if (dist(e.at, p) >= smokeReach) {
          b.coach(g, "That's a wall they can't see through. Cross behind it.", true);
          return true;
        }
        b.coach(g, "Too close. That only blinds you. Throw it further.");
      }
      if (!p.smokes && !p.throwAction && !g.grenades.some((q) => q.actor === b.who.id)) p.smokes = 1;
      return false;
    },
    skip: () => {},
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
        b.me(g).grenades = b.me(g).smokes = 0;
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
    line: (b) => (b.field.flag ? "Charge! Yell, damn you!" : "Fix bayonets! On my whistle, all together…"),
    label: "Sprint and drive it home",
    keys: [key("sprint", true), key("forward", true), key("melee")],
    hint: "Run straight at a sack. At full sprint press {melee}: the blade strikes when you reach it.",
    marker: (b) => ({ at: ownSack(b), label: "Your sack", height: 2.6 }),
    enter(b, g) {
      if (!b.report.chargeTicks) b.march(g, sergeantId, [{ x: 50, z: 23 }], { face: 0 });
    },
    stage(b, g) {
      if (!b.field.flag && b.age(g) > 80) {
        b.field.flag = g.tick;
        b.sound("whistle");
        // A friend's sack is his own: the man who had it runs past.
        const own = b.recruits.map((_, n) => recruitSacks[n]),
          to = [0, 1, 4].filter((n) => !own.includes(n)).map((n) => sacks[n]);
        b.march(g, sergeantId, [{ x: sacks[3].x, z: sacks[3].z + 1.5, run: true }], { face: 0, thrust: true });
        sectionIds.forEach((id, i) =>
          b.march(g, id, [{ x: to[i]?.x ?? 45.6 + (i - 3) * 3.6, z: to[i] ? to[i].z + 1.5 : 8.6, run: true }], {
            face: 0,
            thrust: !!to[i],
          }),
        );
      }
    },
    tick(b, g, _, events) {
      for (const e of events) {
        if (e.type !== "melee" || e.actor !== b.who.id || e.phase !== "strike") continue;
        if (e.damage && e.target !== null && g.players[e.target]?.strawDummy) {
          if (b.field.flag) b.report.chargeTicks = g.tick - b.field.flag;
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
    id: "salvo",
    act: 4,
    together: true,
    glasses: true,
    rest: 70,
    line: (b) =>
      b.count ? "There! Now watch the rest." : b.flag ? "On its way. One shell, then the lot." : "Put the circle on it and give the word.",
    label: (b) => (b.flag ? "Watch the house" : "Call the guns on the house"),
    keys: (b, g) => (b.me(g).command.observing ? [key("fire")] : [key("glasses"), key("fire")]),
    hint: "Press {glasses}, put the gold circle on the house and left-click. The shells land inside it.",
    marker: (b, g) => (b.me(g).command.observing ? undefined : { at: { ...house, y: 0 }, label: "The house", height: 5 }),
    enter: (_, g) => giveGuns(g),
    tick(b, g, _, events) {
      for (const e of events) {
        if (e.type === "artilleryCall" && e.actor === b.who.id) {
          if (onHouse(e.target)) b.flag = 1;
          else b.coach(g, "Not there! The house, man.");
        }
        if (e.type === "artilleryImpact" && e.actor === b.who.id && e.mission !== heavyMission && b.flag) {
          b.count++;
          if (b.count === 3) finishHouse(b, g);
        }
      }
      if (!b.flag && !g.artillery.missions.some((m) => b.recruits.some((r) => r.id === m.actor))) giveGuns(g);
      return b.count >= artilleryRules.shellCount;
    },
    progress: (b) => (b.flag ? b.count / artilleryRules.shellCount : 0),
    skip: (b, g) => finishHouse(b, g),
  },

  // Act 6: a man down on the road.
  {
    id: "bandage",
    act: 5,
    together: true,
    hud: ["health"],
    line: (b, g) =>
      b.me(g).tending
        ? "Hold it tight. Keep the pressure on."
        : b.age(g) < 60
          ? "Counter-fire! Get down!"
          : "Man down on the road! Get to him!",
    label: (b, g) =>
      helped(b, g) ? "Your friend has him. Stay close." : dist(b.me(g), casualty) < 2.2 ? "Hold to help him" : "Run to the wounded man",
    keys: (b, g) =>
      helped(b, g) ? [] : dist(b.me(g), casualty) < 2.2 ? [key("interact", true)] : [key("sprint", true), key("forward", true)],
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
        p = b.me(g);
      if (events.some((e) => e.type === "revived" && e.actor === casualtyId)) {
        b.coach(g, "He'll fight again, thanks to you.", true);
        return true;
      }
      // He holds on as long as it takes, and nobody else reaches him first.
      if (q.downed) q.downed.bleedUntil = g.tick + 20 * 30;
      if (p.tending?.dragging) b.coach(g, "Don't drag him about. Stand still and bandage.");
      return false;
    },
    progress: (b, g) => (b.me(g).tending ? bandageProgress(b.me(g)) : 0),
    skip(b, g) {
      const q = g.players[casualtyId];
      q.downed = null;
      b.station(g, casualtyId, q);
    },
  },
  {
    id: "dress",
    act: 5,
    line: "You've caught a splinter yourself. It won't mend on its own.",
    label: "Hold to dress your wound",
    keys: [key("interact", true)],
    hint: "Hold {interact} until the bandage is on. You can do it once a life; after that, find an aid post.",
    enter(b, g) {
      const p = b.me(g);
      p.hp = Math.min(p.hp, 50);
      p.dressed = false;
    },
    tick(b, g, _, events) {
      if (!events.some((e) => e.type === "dressed" && e.actor === b.who.id)) return false;
      // He goes into the assault with his own dressing unused.
      b.me(g).dressed = false;
      b.coach(g, "Patched. Do that before you're desperate.", true);
      return true;
    },
    progress: (b, g) => (b.me(g).dressing ?? 0) / downedRules.dressTicks,
    skip: (b, g) => {
      b.me(g).hp = downedRules.dressHp;
    },
  },

  ...tankBeats,
  jog(
    6,
    "toTrench",
    { x: trench.x - 1, z: trench.z },
    0,
    [
      { x: tank.spawn.x - 6, z: tank.spawn.z + 5 },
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

  // Act 8: over the top.
  {
    id: "gas",
    act: 7,
    line: "GAS! GAS! GAS!",
    label: "Put your mask on",
    keys: [key("mask")],
    hint: "Press {mask}. It takes a second to seal. It slows the gas; it doesn't stop it, so don't linger.",
    enter(b, g) {
      b.setCheckpoint({ x: trench.x - 1, z: trench.z }, 0);
      if (g.gas.clouds.length) return;
      b.sound("alarm");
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
      const p = b.me(g);
      if (b.age(g) % 45 === 44 && !p.gasMask?.worn) b.sound("alarm", true);
      if (b.age(g) > 150 && !p.gasMask?.worn && !b.flag) {
        b.flag = 1;
        b.coach(g, "Mask, man! You're breathing it!");
      }
      return masked(p, g.tick);
    },
    skip(b, g) {
      b.me(g).gasMask = { worn: true, since: g.tick - 60, from: 1 };
    },
  },
  {
    id: "zero",
    act: 7,
    rest: 6,
    line(b, g) {
      const left = zeroTicks - b.age(g);
      return left > 6 * 30
        ? "Heads down. Our guns are on their line."
        : g.gas.clouds.length
          ? "Nearly. Keep that mask on."
          : masked(b.me(g), g.tick)
            ? "Gas is clear. Masks off, you can't aim in them."
            : "Wait for the whistle…";
    },
    label: (b, g) => (g.gas.clouds.length ? "Keep your head down" : b.me(g).gasMask?.worn ? "Take your mask off" : "Stand by"),
    keys: (b, g) => (!g.gas.clouds.length && b.me(g).gasMask?.worn ? [key("mask")] : []),
    hint: "Press {mask} to take the mask off.",
    stage(b, g) {
      const t = b.age(g);
      if (t < zeroTicks - 60 && t % 16 === 0) {
        const n = t / 16,
          spread = Math.sin(n * 12.9898) * 43758.5453,
          u = spread - Math.floor(spread);
        launchShell(g, { x: 28 + u * 24, z: -64 - ((n * 7) % 24) }, 9600, -1, "blue", false, false, undefined, "bombard");
      }
      if (t % 30 === 0 && t < zeroTicks) b.sound("tock");
      // The cloud blows through at speed: the wait is for the guns, not the gas.
      for (const cloud of g.gas.clouds) {
        const early = Math.min(3, Math.max(0, cloud.endsAt - g.tick));
        if (g.tick > cloud.landAt + 120) {
          cloud.landAt -= early;
          cloud.endsAt -= early;
        }
      }
    },
    tick: (b, g) => b.age(g) >= zeroTicks && !g.gas.clouds.length && !b.me(g).gasMask?.worn,
    count: (b, g) => `Zero hour · ${Math.max(0, Math.ceil((zeroTicks - b.age(g)) / 30))}`,
    progress: (b, g) => clamp01(b.age(g) / zeroTicks),
    skip(b, g) {
      g.gas.clouds = [];
      b.me(g).gasMask = null;
    },
  },
  {
    id: "over",
    act: 7,
    hud: ["flags"],
    rest: 1,
    line: "Over the top! Come on!",
    label: "Climb out of the trench",
    keys: [key("forward", true), key("mantle")],
    hint: "Step up to the front of the trench, face the enemy and press {mantle}.",
    marker: () => ({ at: { x: trench.x - 1, z: trench.step }, label: "Up and over", height: 1.4 }),
    enter(b, g) {
      if (b.report.assaultTicks === undefined) {
        b.report.assaultTicks = g.tick;
        b.me(g).grenades = 2;
      }
      if (!b.live) {
        b.sound("whistle");
        // Shaken by the barrage, and poor shots: a first assault should be won.
        enemyLine.forEach((at, i) => {
          b.enlist(g, i, at);
          b.red(g, i).suppression = 1;
        });
        const easy = g.settingsOf("red");
        g.sideSettings = { ...g.sideSettings, red: { ...easy, aimError: easy.aimError * 2.2 }, blue: g.settingsOf("blue") };
        b.live = true;
        for (const q of g.players)
          if (q.team === "blue" && q.hp > 0 && !b.recruits.some((r) => r.id === q.id)) q.protectedUntil = g.tick + 90;
        for (const id of [sergeantId, ...sectionIds, casualtyId]) {
          const q = g.players[id];
          if (q.hp > 0) b.march(g, id, [{ x: q.x, z: trench.step - 2.2, climb: true, run: true }]);
        }
      }
    },
    tick: (b, g) => b.me(g).z < trench.step - 0.7 && !b.me(g).mantle,
    skip: (b, g) => b.stand(g, { x: trench.x - 1, z: trench.step - 2 }, 0),
  },
  {
    id: "assault",
    act: 7,
    together: true,
    rest: 60,
    line(b, g) {
      const flag = g.sectors[0];
      // The section can have it before he is there, and the exercise waits for him.
      if (flag.owner === "blue")
        return flagOccupant(g, b.me(g), flag) ? "That's our flag! We've done it!" : "The flag's ours! Come on, join us!";
      if (!inTrench(b, g) && flagOccupant(g, b.me(g), flag))
        return redsLeft(g) ? "Hold it! They want it back." : "Hold it. It's nearly ours.";
      return b.age(g) < 120 ? "Don't bunch up! Make for the flag!" : "Take that flag!";
    },
    label: (b, g) =>
      flagOccupant(g, b.me(g), g.sectors[0]) ? "Stay by the flag" : g.sectors[0].owner === "blue" ? "Run to the flag" : "Take the flag",
    keys: (b, g) =>
      flagOccupant(g, b.me(g), g.sectors[0]) ? [key("aim", true), key("fire")] : [key("sprint", true), key("forward", true), key("fire")],
    hint: "Get to the flag and stand near it. More of your side on it takes it faster.",
    marker: () => ({ at: flagAt, label: "Flag C", height: 4 }),
    enter: () => {},
    tick(b, g) {
      const flag = g.sectors[0];
      // They had one go at it: no second wave, and stragglers don't hold up the end.
      for (const q of g.players) if (q.team === "red" && q.hp <= 0) q.respawnAt = Infinity;
      if (flag.owner !== "blue" || !flagOccupant(g, b.me(g), flag)) return false;
      for (const { report } of b.recruits) report.assaultTicks = g.tick - (report.assaultTicks ?? g.tick);
      b.coach(g, "You're no recruit any more.", true);
      return true;
    },
    progress: (_, g) => clamp01(g.sectors[0].control),
    count: (_, g) => (redsLeft(g) ? `${redsLeft(g)} enemy left` : undefined),
  },
];
