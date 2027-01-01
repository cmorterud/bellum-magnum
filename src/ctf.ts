// Capture the flag: an optional mode on the trench maps (?mode=ctf). Each side
// keeps three flags at pickup points spread along its own line, so no single
// spot can be camped; raiders cross no-man's land, take any one of them and
// carry it home to their team's single drop point. A capture scores one.
//
// Plain serializable state on Game.ctf, advanced once a tick after movement
// and damage. Bots get their CTF orders from ctfGoal; see docs/GAME_GUIDE.md.
import { armoured } from "./iron-rules";
import { sectionOf } from "./section-roster";
import { dueOn } from "./ai/scheduler";
import { widenBy, widenedBy } from "./ypres-layout";
import { dist, groundHeight, mantleLanding, playArea, type MapDefinition } from "./map";
import { slideTowards } from "./timber-slides";
import { alongWay, coveredWayHome } from "./covered-ways";
import type { Vec, V3 } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier, Team } from "./sim-types";
import type { Command } from "./command";
import { behind } from "./ai/engage";
import { climbFor, isNest, outOfReach, perchGoal, pickupWaiting } from "./map-armoury";
import { seatAt, seatNames, seatsOn, type SeatName } from "./sidecar";
import { factionFor, factions } from "./loadouts";
import { mapTraits } from "./map-traits";

export const ctfRules = {
  // Touch distances. A pickup is a small dugout stand, so you must reach it;
  // the drop point is a wider depot that a carrier under fire can dive into.
  pickupRadius: 2.2,
  dropRadius: 3.5,
  returnRadius: 2.2,
  heightTolerance: 1.2,
  // A dropped flag left alone goes home by itself after 20 s.
  returnTicks: 20 * 30,
  // A captured flag's pickup point is bare for 30 s: long enough that raiders
  // rotate to another point, short enough that all three stay in play.
  restockTicks: 30 * 30,
  // Five were home in four to seven minutes on Ypres and Verdun at 50 a side,
  // and on Railhead (bot battles, 2027-01-01). A field where a capture is rare
  // sets its own.
  captureLimit: 10,
  // Tied at full time: sudden death until the next capture, for at most two minutes.
  overtimeTicks: 2 * 60 * 30,
  // Bots: orders are reassigned twice a second.
  orderTicks: 15,
  // Teammates this close to a carrier drop what they are doing to escort him.
  escortRange: 40,
};

export interface CtfPoint extends Vec {
  id: string;
  team: Team;
  name: string;
}
export interface CtfLayout {
  pickups: CtfPoint[];
  drops: Record<Team, Vec & { name: string }>;
  // Where each side spawns, where that differs from the map's own spawns.
  spawn?: Record<Team, Vec>;
}
// Blue (west) and red (east) lines. Ypres's pickups stand on the front
// trench floors north of, at and south of the centre, about 33 m apart: closer
// in than the domination flags, since carries die on longer runs.
// Authored on the old, narrower layout; widened with the map's lines.
const trenchLayout = (gap: number): CtfLayout => ({
  pickups: [
    { id: "A", team: "blue" as const, name: "North bay", x: -21, z: -33 },
    { id: "B", team: "blue" as const, name: "Centre bay", x: -21, z: -1 },
    { id: "C", team: "blue" as const, name: "South bay", x: -24, z: 33 },
    { id: "D", team: "red" as const, name: "North bay", x: 22, z: -27 },
    { id: "E", team: "red" as const, name: "Centre bay", x: 21, z: -1 },
    { id: "F", team: "red" as const, name: "South bay", x: 28, z: 31 },
  ].map(widenedBy(gap)),
  // On the classic layout the drop is the support trench's centre bay. On the
  // widened one (90 m of no man's land) it moves up into the front trench's
  // centre bay, a dozen metres along from the centre pickup, so a carry is
  // the crossing and no further (Cody, 2026-12-07).
  drops: gap
    ? {
        blue: { name: "Front trench", x: widenBy(gap)(-21) + 1, z: 11 },
        red: { name: "Front trench", x: widenBy(gap)(21) - 1, z: -13 },
      }
    : {
        blue: { name: "Support trench", x: -37, z: -1 },
        red: { name: "Support trench", x: 37, z: -1 },
      },
});
// Verdun with its depth (2026-12-09): each side's flags stand at its two
// strongpoints in front of its trenches and deep in its rear wood (the glacis
// of Fort Souville, Caillette Wood), so the whole map is raided. The carry
// ends in the raiders' own forward trench, at its centre.
const verdunLayout: CtfLayout = {
  pickups: [
    { id: "A", team: "blue", name: "Souville glacis", x: -130, z: -26 },
    { id: "B", team: "blue", name: "Chapitre Wood", x: -42, z: -31 },
    { id: "C", team: "blue", name: "Fleury", x: -45, z: 25 },
    { id: "D", team: "red", name: "Dame Ravine", x: 44, z: -17 },
    { id: "E", team: "red", name: "Hardaumont Work", x: 49, z: 29 },
    { id: "F", team: "red", name: "Caillette Wood", x: 130, z: 26 },
  ],
  // France has only posts and Germany two trenches, so the Germans carry one
  // line further back. With both drops at the front, Germany won 8 bot matches
  // of 8 (2026-12-23).
  drops: {
    blue: { name: "Forward post", x: -68, z: 2 },
    red: { name: "Support trench", x: 75, z: 2 },
  },
};
// Ypres with its rear (MapDefinition.layoutRear): one of each side's flags
// stands in the village behind its lines, so the whole map is raided (Cody,
// 2026-12-08), and two at outposts in no man's land, 13 m in front of its
// front trench. The carry ends in the raiders' own front trench, as before.
// With the forward pair at the support-line strongpoints, or down in the front
// trench, carriers fell among the garrison and a bot match saw nought to two
// captures more often than not; from the outposts it is five to eight (2026-12-22).
const outposts: CtfPoint[] = [
  { id: "B", team: "blue", name: "North outpost", x: -32, z: -33 },
  { id: "C", team: "blue", name: "South outpost", x: -32, z: 33 },
  { id: "E", team: "red", name: "North outpost", x: 32, z: -31 },
  { id: "F", team: "red", name: "South outpost", x: 32, z: 33 },
];
const depthLayout = (map: Pick<MapDefinition, "layoutWiden" | "landmarks">): CtfLayout | undefined => {
  const village = (id: string, as: string, team: Team): CtfPoint | undefined => {
    const l = map.landmarks?.find((m) => m.id === id);
    return l && { id: as, team, name: l.name, x: l.x, z: l.z };
  };
  const a = village("H", "A", "blue"),
    d = village("G", "D", "red");
  if (!a || !d) return undefined;
  const [b, c, e, f] = outposts;
  return { pickups: [a, b, c, d, e, f], drops: trenchLayout(map.layoutWiden ?? 0).drops };
};
type LayoutSource = Pick<MapDefinition, "layoutWiden" | "layoutRear" | "landmarks">;
const ypresLayout = (map: LayoutSource) => (map.layoutRear && depthLayout(map)) || trenchLayout(map.layoutWiden ?? 0);
const layouts: Partial<Record<MapDefinition["id"], (map: LayoutSource) => CtfLayout>> = {
  trenches: ypresLayout,
  verdun: () => verdunLayout,
};
// A map can also carry its own layout (MapDefinition.ctfLayout), which wins:
// a layout patch (src/map-layout-patch.ts) moves a listed map's stands so.
export const ctfLayout = (
  map: Pick<MapDefinition, "id" | "ctfLayout" | "layoutWiden" | "layoutRear" | "landmarks">,
): CtfLayout | undefined => map.ctfLayout ?? layouts[map.id]?.(map);
// Battlefields laid out for capture the flag alone: their own mode is it.
// By id, so asking never lays an unbuilt battlefield out (src/lazy-map.ts).
export const ctfOnly = (map: Pick<MapDefinition, "id">) => !!mapTraits(map).ctfOnly;
export const supportsCtf = (map: Pick<MapDefinition, "id" | "ctfLayout" | "layoutWiden" | "layoutRear" | "landmarks">) => !!ctfLayout(map);

// The same battlefield with the pickup points as its objectives. They are the
// map's sectors so everything that reads objectives (labels, the minimap,
// rings and the squad planner) sees them; Game.scoring "ctf" keeps the
// domination capture rule off them.
export function ctfMap(map: MapDefinition): MapDefinition {
  const layout = ctfLayout(map);
  if (!layout) return map;
  // Capture the flag is played on the battlefield's even layout, where it has one.
  if (map.offensive?.even) return ctfMap(map.offensive.even());
  // Forward deployment follows domination's flags: here a side's flags stand
  // elsewhere, under the same letters.
  const { offensive: _, deployments: __, ...rest } = map;
  return {
    ...rest,
    spawn: layout.spawn ?? rest.spawn,
    scoring: "ctf",
    sectors: layout.pickups.map(({ id, team, name, x, z }) => ({ id, name, x, z, home: team })),
  };
}

export type CtfFlagState = "home" | "carried" | "dropped" | "restocking";
export interface CtfFlag {
  // The pickup point's id; the flag belongs to that point's team.
  id: string;
  team: Team;
  home: V3;
  state: CtfFlagState;
  carrier: number | null;
  at: V3 | null;
  // Tick the flag was dropped (its return timer) or captured (its restock timer).
  since: number;
}
export type CtfRoleKind = "carry" | "escort" | "intercept" | "return" | "recover" | "raid" | "guard" | "man" | "perch" | "ride";
export interface CtfRole {
  kind: CtfRoleKind;
  flag?: string;
  // A map's machine-gun nest to man ("man", by Game.emplacements key) or
  // waiting weapon to take up and hold ("perch", by MapPickup id): src/map-armoury.ts.
  nest?: number;
  pickup?: string;
  // A motorcycle to ride and the seat (src/sidecar.ts, src/bot-sidecar.ts).
  bike?: number;
  seat?: SeatName;
  carrier?: number;
  // An escort's place around its carrier (escortSlots).
  slot?: number;
}
export interface CtfState {
  flags: CtfFlag[];
  drops: Record<Team, V3 & { name: string }>;
  overtime: boolean;
  takes: Record<Team, number>;
  // Bot orders, by soldier id.
  roles: Record<number, CtfRole>;
}
export type CtfAction = "take" | "pickup" | "drop" | "return" | "capture" | "restock" | "overtime";
export interface CtfEvent {
  type: "flag";
  action: CtfAction;
  // The flag's own team; a capture scores for the other.
  team: Team;
  flag: string;
  actor?: number;
  at?: Vec;
  // A return by timeout rather than by touch.
  auto?: boolean;
}

const other = (team: Team): Team => (team === "blue" ? "red" : "blue");
const floor = (map: MapDefinition, v: Vec): V3 => ({ x: v.x, y: groundHeight(v.x, v.z, map), z: v.z });

export function createCtf(map: MapDefinition): CtfState | undefined {
  const layout = map.scoring === "ctf" ? ctfLayout(map) : undefined;
  if (!layout) return undefined;
  return {
    flags: layout.pickups.map((p) => ({ id: p.id, team: p.team, home: floor(map, p), state: "home", carrier: null, at: null, since: 0 })),
    drops: {
      blue: { ...floor(map, layout.drops.blue), name: layout.drops.blue.name },
      red: { ...floor(map, layout.drops.red), name: layout.drops.red.name },
    },
    overtime: false,
    takes: { blue: 0, red: 0 },
    roles: {},
  };
}

export const carriedFlag = (g: Game, p: Pick<Soldier, "id">) => g.ctf?.flags.find((f) => f.state === "carried" && f.carrier === p.id);
// Where a flag is now: on its stand, on the ground, or on a carrier's back.
export function flagPosition(g: Game, f: CtfFlag): V3 | null {
  if (f.state === "home") return f.home;
  if (f.state === "dropped") return f.at;
  if (f.state === "carried" && f.carrier !== null) {
    const q = g.players[f.carrier];
    return { x: q.x, y: q.y, z: q.z };
  }
  return null;
}

// A soldier on their feet within reach, at about the same level, with nothing
// solid between: a flag on the trench floor is not taken from the bank top.
export function touching(g: Game, p: Soldier, at: V3, radius: number) {
  return (
    p.hp > 0 &&
    // Both hands are on the gun.
    !armoured(p) &&
    !p.downed &&
    !p.mantle &&
    p.mountedGun === undefined &&
    p.tank === undefined &&
    dist(p, at) <= radius &&
    Math.abs(p.y - at.y) <= ctfRules.heightTolerance &&
    g.collision.ray({ x: p.x, y: p.y + 0.9, z: p.z }, { x: at.x, y: at.y + 0.9, z: at.z }) > 0.99
  );
}

function take(g: Game, f: CtfFlag, p: Soldier, action: "take" | "pickup") {
  const from = f.state === "home" ? f.home : f.at!;
  f.state = "carried";
  f.carrier = p.id;
  f.at = null;
  p.protectedUntil = Math.min(p.protectedUntil, g.tick);
  // Both hands go to the staff: a reload or a throw under way is abandoned.
  p.reloadAt = 0;
  if (p.throwAction && !p.throwAction.released) {
    p.throwAction = null;
    p.throwUntil = g.tick;
  }
  if (action === "take") g.ctf!.takes[p.team]++;
  g.emit({ type: "flag", action, team: f.team, flag: f.id, actor: p.id, at: { x: from.x, z: from.z } });
}

// The flag comes to rest on the ground, even if its carrier fell mid-climb,
// and one that falls in the dead zone or the boundary wire lands just inside the line.
function landing(g: Game, p: Soldier): V3 {
  const area = playArea(g.map);
  return floor(g.map, {
    x: Math.max(-area.width / 2 + 2, Math.min(area.width / 2 - 2, p.x)),
    z: Math.max(-area.depth / 2 + 2, Math.min(area.depth / 2 - 2, p.z)),
  });
}

export function advanceCtf(g: Game) {
  const ctf = g.ctf;
  if (!ctf || g.phase !== "playing") return;
  for (const f of ctf.flags) {
    if (f.state === "carried") {
      const p = g.players[f.carrier!];
      // A carrier who goes down wounded lets the flag fall too.
      if (p.hp <= 0 || p.downed) {
        f.state = "dropped";
        f.carrier = null;
        f.at = landing(g, p);
        f.since = g.tick;
        g.emit({ type: "flag", action: "drop", team: f.team, flag: f.id, actor: p.id, at: { x: f.at.x, z: f.at.z } });
      } else if (touching(g, p, ctf.drops[p.team], ctfRules.dropRadius)) {
        f.state = "restocking";
        f.carrier = null;
        f.since = g.tick;
        p.captures++;
        g.scores[p.team] = Math.min(g.scoreLimit ?? Infinity, g.scores[p.team] + 1);
        g.emit({ type: "flag", action: "capture", team: f.team, flag: f.id, actor: p.id, at: { x: p.x, z: p.z } });
        g.emit({ type: "score", points: { ...g.scores } });
        // Sudden death ends on the first capture.
        if (ctf.overtime) g.duration = g.tick;
      }
    }
    if (f.state === "dropped") {
      const at = f.at!;
      const near = g.players.filter((q) => touching(g, q, at, ctfRules.returnRadius)).sort((a, b) => dist(a, at) - dist(b, at));
      const owner = near.find((q) => q.team === f.team);
      const enemy = near.find((q) => q.team !== f.team && !carriedFlag(g, q));
      if (owner || g.tick - f.since >= ctfRules.returnTicks) {
        f.state = "home";
        f.at = null;
        g.emit({ type: "flag", action: "return", team: f.team, flag: f.id, actor: owner?.id, at: { x: at.x, z: at.z }, auto: !owner });
      } else if (enemy) take(g, f, enemy, "pickup");
    } else if (f.state === "restocking" && g.tick - f.since >= ctfRules.restockTicks) {
      f.state = "home";
      g.emit({ type: "flag", action: "restock", team: f.team, flag: f.id, at: { x: f.home.x, z: f.home.z } });
    }
    if (f.state === "home") {
      const raider = g.players
        .filter((q) => q.team !== f.team && !carriedFlag(g, q) && touching(g, q, f.home, ctfRules.pickupRadius))
        .sort((a, b) => dist(a, f.home) - dist(b, f.home))[0];
      if (raider) take(g, f, raider, "take");
    }
  }
  // Tied at full time: play on until someone captures.
  if (!ctf.overtime && g.tick >= g.duration && g.scores.blue === g.scores.red) {
    ctf.overtime = true;
    g.duration = g.tick + ctfRules.overtimeTicks;
    g.emit({ type: "flag", action: "overtime", team: "blue", flag: "" });
  }
  if (g.tick % ctfRules.orderTicks === 0) for (const team of ["blue", "red"] as const) orderTeam(g, team);
}

// The carrier's restrictions, applied to whatever the player or bot asked for:
// the flag takes both hands, so no weapon can be fired, aimed, reloaded or
// swung, nothing is thrown, no gun is mounted and no flame kit shouldered.
// The carrier's own weapon stays slung across the back. No sprint either, and
// no lying flat with a staff that size. Mantling and hopping stay, since the
// trenches cannot be crossed without them.
export function disarmCarrier(c: Command) {
  c.fire = c.aim = c.reload = c.melee = false;
  c.grenade = c.smoke = false;
  c.sprint = false;
  c.prone = false;
  c.interact = false;
  c.deployGun = false;
  c.equip = undefined;
}
export function ctfCommand(g: Game, p: Soldier, c: Command) {
  if (!g.ctf || !carriedFlag(g, p)) return;
  // A carrier riding a motorcycle (src/sidecar.ts) may still climb off.
  const off = p.sidecar !== undefined && c.interact;
  disarmCarrier(c);
  if (off) c.interact = true;
}

// Bots with an order to move keep moving in a fight. An ordinary bot that
// sees an enemy slows to a creep and sidesteps, which in open ground between
// the lines only gets a raiding party shot down. Parties also screen their
// crossing with smoke as they leave their own front trench.
const moving = new Set<CtfRoleKind>(["carry", "escort", "intercept", "return", "recover", "raid", "man", "perch", "ride"]);
export function ctfBotCommand(g: Game, p: Soldier, c: Command): Command {
  if (g.ctf) pressOn(g, p, c);
  return c;
}
const aroundCompass = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [0.71, 0.71],
  [0.71, -0.71],
  [-0.71, 0.71],
  [-0.71, -0.71],
].map(([x, z]) => ({ x, z }));
const sidestep = new WeakMap<Soldier, { x: number; z: number; until: number; turn: number }>();
// Where each party member stood a second ago, to tell a wedged one.
const headway = new WeakMap<Soldier, { x: number; z: number; tick: number }>();
function wedged(g: Game, p: Soldier) {
  const last = headway.get(p);
  if (!last || g.tick - last.tick > 60 || dist(p, last) > 0.6) {
    headway.set(p, { x: p.x, z: p.z, tick: g.tick });
    return false;
  }
  return g.tick - last.tick >= 30;
}
// Metres from the flag he is sent for at which a raider of a small side stands and fights.
const standFight = 40;
function pressOn(g: Game, p: Soldier, c: Command) {
  const role = g.ctf!.roles[p.id];
  const goal = role && moving.has(role.kind) ? ctfGoal(g, p) : undefined;
  if (!goal || p.mantle || p.melee || p.hop || p.fall || g.tick < p.staggerUntil || p.mode === "Evade artillery") return;
  // A handful of raiders at a guarded stand shoot the guards first: whoever
  // ran past them for the flag was shot in the back a few metres on.
  // An escort on his side stops to shoot whoever comes after the flag.
  if (g.teamSize <= 16 && c.aim && p.target >= 0 && (role.kind === "escort" || (role.kind === "raid" && dist(p, goal) < standFight)))
    return;
  // The route planner walks only within one side's trench system: banks
  // can be dropped down but not walked up. With no route, cross the way an
  // assault does, straight for the goal, climbing every bank on the way.
  const direct = !p.path.length;
  const next = p.path[0] ?? goal;
  if (direct && dist(p, goal) < 1) return;
  // A lapse of attention mid-fight ("Scanning") doesn't stop a party either.
  const scanning = p.mode === "Scanning";
  // The carrier cannot fight: both hands are on the staff. He walks for home
  // and leaves the shooting to his escort.
  if (role.kind === "carry") {
    c.aim = c.fire = c.reload = false;
    c.grenade = c.smoke = false;
    p.mode = "Carrying the flag";
  }
  const carrying = role.kind === "carry";
  if (direct || carrying || scanning || p.mode === "Engage" || p.mode === "Reposition") {
    if (scanning) c.sprint = true;
    const d = Math.max(0.1, dist(p, next));
    c.x = (next.x - p.x) / d;
    c.z = (next.z - p.z) / d;
    // An enemy already behind a party on the move is left behind: it keeps
    // going and stops shooting over its shoulder instead of walking on away
    // from the man it is firing at (src/ai/engage.ts).
    const enemy = c.aim && p.target >= 0 ? g.players.find((q) => q.id === p.target && q.hp > 0) : undefined;
    if (enemy && behind(p, enemy, c)) c.aim = c.fire = false;
    if (!c.aim) c.yaw = Math.atan2(c.x, -c.z);
    if (carrying) p.mode = "Carrying the flag";
    else if (!scanning) p.mode = c.aim ? "Engage" : "Crossing";
    // Wedged against a wall with no climb out (a farm ruin's corner): side
    // step along it for a moment, then walk straight on again.
    let step = sidestep.get(p);
    if ((!step || g.tick >= step.until + 30) && wedged(g, p) && !mantleLanding(p, c, g.map)) {
      // Alternate sides each time, so a corner that turns one way is left the other.
      const turn = (step?.turn ?? (p.id % 2 ? 1 : -1)) * -1;
      sidestep.set(p, (step = { x: -c.z * turn, z: c.x * turn, until: g.tick + 45, turn }));
    }
    if (step && g.tick < step.until) {
      c.x = step.x;
      c.z = step.z;
    }
  }
  if (direct && g.tick >= p.nextMantle && dueOn(g.tick, p.id, 6) && !p.crouched) {
    // Straight for the goal first; in a trench corner, where that runs into
    // the angle of two walls, climb a wall square on instead (a party spawned
    // down in its reserve trench can start in one).
    // Wedged there (no headway for a second), a climb out sideways that
    // costs a pace or two is still the way on: from up on the bank the party
    // walks straight again.
    // So is one stepping aside along a wall that gave no climb: a raider
    // who spawned on a fire step at night raid paced the same 7 m of trench
    // for 35 s, the climb out lying a pace past where each sidestep turned.
    const aside = sidestep.get(p);
    const square = wedged(g, p) || (aside && g.tick < aside.until) ? [c, ...aroundCompass] : [c];
    for (const way of square) {
      const landing = mantleLanding(p, way, g.map);
      if (!landing || dist(landing, goal) + (way === c ? 0.3 : -2) >= dist(p, goal)) continue;
      c.mantle = true;
      if (way !== c) {
        c.x = way.x;
        c.z = way.z;
        if (!c.aim) c.yaw = Math.atan2(c.x, -c.z);
      }
      break;
    }
  }
  if (role.kind === "escort") return screenCarrier(g, p, c, role);
  const front = frontLine(g, p.team);
  if (front === undefined || role.kind !== "raid") return;
  const side = p.team === "blue" ? -1 : 1;
  // At the jump-off: in or just in front of our own front trench, heading across.
  const jumpOff = side * (p.x - front) < 3 && side * (p.x - front) > -9 && side * (goal.x - p.x) < -12;
  if (!jumpOff || p.smokes <= 0 || g.tick < p.botSmokeReadyAt || g.tick < p.nextGrenade || p.reloadAt || p.hop || p.fall) return;
  const d = Math.max(1, dist(p, goal));
  const aim = { x: p.x + ((goal.x - p.x) / d) * 14, z: p.z + ((goal.z - p.z) / d) * 14 };
  const screened =
    g.smokeClouds.some((s) => s.expiresAt - g.tick > 150 && dist(s, aim) < 10) ||
    g.grenades.some((s) => s.kind === "smoke" && dist(s, aim) < 10);
  if (screened) return;
  c.smoke = true;
  c.grenade = c.fire = c.aim = false;
  c.yaw = Math.atan2(aim.x - p.x, -(aim.z - p.z));
  c.pitch = 0.38;
  p.mode = "Screening the raid";
}
// An escort walking a carrier home across open ground screens him: smoke
// thrown between the carrier and the enemy's line, when none is there yet.
function screenCarrier(g: Game, p: Soldier, c: Command, role: CtfRole) {
  const carrier = role.carrier !== undefined ? g.players[role.carrier] : undefined;
  if (!carrier || carrier.hp <= 0 || dist(p, carrier) > 14) return;
  const own = frontLine(g, p.team),
    enemy = frontLine(g, other(p.team));
  if (own === undefined || enemy === undefined) return;
  // Only out in no man's land, short of our own line by more than a few metres.
  const side = own < enemy ? 1 : -1;
  if (side * (carrier.x - own) < 4 || side * (enemy - carrier.x) < 0) return;
  if (p.smokes <= 0 || g.tick < p.botSmokeReadyAt || g.tick < p.nextGrenade || p.reloadAt || p.hop || p.fall || p.mantle) return;
  const aim = { x: carrier.x + side * 9, z: carrier.z };
  const screened =
    g.smokeClouds.some((s) => s.expiresAt - g.tick > 150 && dist(s, aim) < 10) ||
    g.grenades.some((s) => s.kind === "smoke" && dist(s, aim) < 10);
  if (screened) return;
  c.smoke = true;
  c.grenade = c.fire = c.aim = false;
  c.yaw = Math.atan2(aim.x - p.x, -(aim.z - p.z));
  c.pitch = 0.3;
  p.mode = "Screening the carrier";
}
const fronts = new WeakMap<MapDefinition, Partial<Record<Team, number>>>();
function frontLine(g: Game, team: Team) {
  let known = fronts.get(g.map);
  if (!known) fronts.set(g.map, (known = {}));
  if (!(team in known)) {
    const line = g.map.terrain?.trenchLines?.find((l) => l.team === team && l.role === "front");
    known[team] = line ? line.sections.reduce((s, v) => s + v.x, 0) / line.sections.length : undefined;
  }
  return known[team];
}

// --- Bot orders -------------------------------------------------------------
// Escort places around a carrier: metres ahead (toward his drop point) and to
// his right. The point man first, then the flanks, then the rear.
export const escortSlots: [number, number][] = [
  [5, 0],
  [2, -4],
  [2, 4],
  [-4, 0],
  [5, -3],
];
// Bots know only public flag state: which flags are home, dropped where, or
// on whose back (the carried flag stands out above the trench line).
function nearestFree(free: Soldier[], at: Vec, n: number, range = Infinity) {
  const picked = free
    .filter((q) => dist(q, at) < range)
    .sort((a, b) => dist(a, at) - dist(b, at) || a.id - b.id)
    .slice(0, n);
  for (const q of picked) free.splice(free.indexOf(q), 1);
  return picked;
}
// Raiding parties: three squads in five. A flag is easier to hold than to
// carry home, so the defence needs fewer soldiers than the attack: the rest
// man the firing steps, or guard their own points where there are none.
const raidGroup = (g: Game, p: Soldier) => {
  const group = Math.floor(p.teamIndex / 5),
    groups = Math.ceil(g.teamSize / 5);
  if (groups < 2) return p.teamIndex % 2 ? group : -1;
  // A small side (a valley skirmish of eight) can't spare whole squads to
  // guard: two in three raid and the rest hold home.
  if (g.teamSize <= 16) return p.teamIndex % 3 ? group : -1;
  return group % 5 !== 0 && group % 5 !== 2 ? group : -1;
};

// In a player's section, unless he has the flag: then he runs it home as
// anyone does. A man in plate (src/iron-trooper.ts) goes his own way too.
const answersToPlayer = (g: Game, q: Soldier) => armoured(q) || (!!sectionOf(g, q.id) && !carriedFlag(g, q));

function orderTeam(g: Game, team: Team) {
  const ctf = g.ctf!,
    enemy = other(team);
  const free = g.players.filter((q) => q.team === team && q.hp > 0 && !g.humanPlayerIds.includes(q.id) && !answersToPlayer(g, q));
  // A player's own section answers to him, not to the raid plan.
  for (const q of g.players) if (q.team === team && answersToPlayer(g, q)) delete ctf.roles[q.id];
  const previous = new Map(free.map((q) => [q.id, ctf.roles[q.id]] as const));
  for (const q of free) delete ctf.roles[q.id];
  const give = (qs: Soldier[], role: CtfRole) => {
    for (const q of qs) ctf.roles[q.id] = role;
  };
  for (const f of ctf.flags.filter((f) => f.state === "carried")) {
    const carrier = g.players[f.carrier!];
    if (carrier.team === team && free.includes(carrier)) {
      free.splice(free.indexOf(carrier), 1);
      ctf.roles[carrier.id] = { kind: "carry", flag: f.id };
    }
  }
  // Riders keep their seats before anyone is called to escort or chase:
  // a driver pulled off to escort a carrier who just climbed onto his
  // pillion leaves the carrier sitting on a stopped machine.
  for (const b of g.sidecars.list) {
    if (b.team !== team || b.state !== "ready") continue;
    for (const seat of seatNames) {
      const id = b.seats[seat],
        q = id === undefined ? undefined : g.players[id];
      if (!q || !free.includes(q) || carriedFlag(g, q)) continue;
      free.splice(free.indexOf(q), 1);
      ctf.roles[q.id] = { kind: "ride", bike: b.id, seat };
    }
  }
  // Our flag on an enemy's back: the nearest run it down.
  for (const f of ctf.flags.filter((f) => f.team === team && f.state === "carried"))
    give(nearestFree(free, g.players[f.carrier!], g.teamSize <= 16 ? 2 : 4), { kind: "intercept", flag: f.id, carrier: f.carrier! });
  for (const f of ctf.flags.filter((f) => f.state === "dropped"))
    give(nearestFree(free, f.at!, 3), { kind: f.team === team ? "return" : "recover", flag: f.id });
  // Our carrier, bot or player, has no weapon in hand: the nearest close up
  // round him and fight for him the whole way home.
  for (const f of ctf.flags.filter((f) => f.state === "carried" && f.team === enemy))
    nearestFree(free, g.players[f.carrier!], escortSlots.length, ctfRules.escortRange).forEach((q, slot) => {
      ctf.roles[q.id] = { kind: "escort", flag: f.id, carrier: f.carrier!, slot };
    });
  armouryRoles(g, team, free, previous);
  rideRoles(g, team, free, previous);
  const stocked = ctf.flags.filter((f) => f.team === enemy && f.state === "home");
  // Parties trickling at three points one by one are shot down in the open:
  // they all hit one point together, and every 40 s move on to the next, so
  // the defence cannot settle on one.
  const target = stocked[Math.floor(g.tick / (40 * 30)) % Math.max(1, stocked.length)];
  const stations = !!g.map.terrain?.firingPositions;
  const own = ctf.flags.filter((f) => f.team === team && f.state === "home");
  for (const q of free) {
    if (raidGroup(g, q) >= 0 && target) ctf.roles[q.id] = { kind: "raid", flag: target.id };
    // Without firing steps to man, the rest guard a stocked point of their own.
    else if (!stations && own.length) ctf.roles[q.id] = { kind: "guard", flag: own[q.teamIndex % own.length].id };
  }
}

// A map's nests and waiting weapons (src/map-armoury.ts): a gunner stays at a
// nest he holds, and the nearest raider passing a free one takes it over; one
// home guard climbs to his side's hide for its scoped rifle and holds the
// ridge with it.
export const armouryRoleRules = { nestReach: 40, perchHold: 4 };
function armouryRoles(g: Game, team: Team, free: Soldier[], previous: Map<number, CtfRole | undefined>) {
  const ctf = g.ctf!;
  const keep = (q: Soldier, role: CtfRole) => {
    free.splice(free.indexOf(q), 1);
    ctf.roles[q.id] = role;
  };
  for (const gun of g.emplacements.values()) {
    if (!isNest(gun) || nestRested(g, gun.owner, team)) continue;
    const gunner = gun.operator === undefined ? undefined : g.players[gun.operator];
    if (gunner) {
      if (gunner.team === team && free.includes(gunner)) keep(gunner, { kind: "man", nest: gun.owner });
      continue;
    }
    // A nest up on a roof with no steps up is left to players.
    const spot = g.map.nests?.[-100 - gun.owner];
    if (spot && outOfReach(spot, g.map)) continue;
    const was = free.find((q) => previous.get(q.id)?.kind === "man" && previous.get(q.id)?.nest === gun.owner);
    const taker =
      was ??
      nearestFree(
        free.filter((q) => raidGroup(g, q) >= 0),
        gun.seat,
        1,
        armouryRoleRules.nestReach,
      )[0];
    if (taker) keep(taker, { kind: "man", nest: gun.owner });
  }
  for (const spot of g.map.weaponPickups ?? []) {
    if (spot.team !== team) continue;
    // Whoever holds the spot's weapon already keeps the ridge.
    const holder = free.find((q) => q.weaponId === factions[factionFor(g.map, team)].scoped && q.equippedSlot !== "sidearm" && q.scavenged);
    if (holder) {
      keep(holder, { kind: "perch", pickup: spot.id });
      continue;
    }
    if (!pickupWaiting(g, spot) || outOfReach(spot, g.map)) continue;
    const was = free.find((q) => previous.get(q.id)?.kind === "perch");
    const guards = free.filter((q) => raidGroup(g, q) < 0).sort((a, b) => b.teamIndex - a.teamIndex);
    const climber = was ?? guards[0];
    if (climber) keep(climber, { kind: "perch", pickup: spot.id });
  }
}
// The side's motorcycle (src/bot-sidecar.ts): whoever rides it keeps his
// seat; while it stands at its shed with nobody at the bars and an enemy flag
// to take, the nearest raiders climb on as driver, sidecar gunner and pillion.
export const rideRoleRules = { reach: 45, chase: 60, shed: 30 };
function rideRoles(g: Game, team: Team, free: Soldier[], previous: Map<number, CtfRole | undefined>) {
  const ctf = g.ctf!;
  for (const b of g.sidecars.list) {
    if (b.team !== team || b.state !== "ready") continue;
    const keep = (q: Soldier, seat: SeatName) => {
      free.splice(free.indexOf(q), 1);
      ctf.roles[q.id] = { kind: "ride", bike: b.id, seat };
    };
    for (const seat of seatNames) {
      const id = b.seats[seat],
        q = id === undefined ? undefined : g.players[id];
      if (q && free.includes(q) && !carriedFlag(g, q)) keep(q, seat);
    }
    // With players aboard, who gets in is settled there (src/section-ride.ts), players first.
    if (seatNames.some((seat) => b.seats[seat] !== undefined && g.humanPlayerIds.includes(b.seats[seat]!))) continue;
    // The car raids; the motorcycle waits for our own flag to be carried off, and goes after it.
    const target = ctf.flags.some((f) => (b.solo ? f.team === team && f.state === "carried" : f.team !== team && f.state === "home"));
    // A car still at home when a comrade has the flag goes out to bring him in: one man, to drive.
    const fetch = !b.solo && ctf.flags.some((f) => f.team !== team && f.state === "carried");
    if (!(target || fetch) || dist(b, b.home) > rideRoleRules.shed) continue;
    for (const seat of seatsOn(b)) {
      if (b.seats[seat] !== undefined || (!target && seat !== "driver")) continue;
      if (
        seat !== "driver" &&
        b.seats.driver === undefined &&
        !Object.values(ctf.roles).some((r) => r.kind === "ride" && r.bike === b.id && r.seat === "driver")
      )
        continue;
      const was = free.find(
        (q) => previous.get(q.id)?.kind === "ride" && previous.get(q.id)?.bike === b.id && previous.get(q.id)?.seat === seat,
      );
      const rider =
        was ??
        nearestFree(
          free.filter((q) => b.solo || fetch || raidGroup(g, q) >= 0),
          seatAt(b, seat),
          1,
          b.solo || fetch ? rideRoleRules.chase : rideRoleRules.reach,
        )[0];
      if (rider) keep(rider, seat);
    }
  }
}
// Nests a side's gunner walked away from rest a while before it sends another.
const nestRest = new WeakMap<Game, Map<string, number>>();
export function restNest(g: Game, owner: number, team: Team) {
  let m = nestRest.get(g);
  if (!m) nestRest.set(g, (m = new Map()));
  m.set(`${team}:${owner}`, g.tick + 30 * 30);
}
const nestRested = (g: Game, owner: number, team: Team) => (nestRest.get(g)?.get(`${team}:${owner}`) ?? 0) > g.tick;

// Guards whose spot on the ring had no route, by the point they guard: they
// stand at the point itself instead (the bot progress tests found Verdun
// guards waiting at their spawn for a ring spot on a bank they could not reach).
const guardAtPoint = new WeakMap<Soldier, string>();
export function ctfGoalUnroutable(g: Game, p: Soldier) {
  const role = g.ctf?.roles[p.id];
  if (role?.kind === "guard" && role.flag) guardAtPoint.set(p, role.flag);
}
// A spot up on a roof is reached by its steps: the route goes to their foot
// and the bot climbs from there (src/bot-nest.ts). A spot under a roof keeps
// its own height, or the route is planned to the roof over it.
function upTo(g: Game, p: Soldier, at: Vec & { y: number }): Vec & { y?: number } {
  const climb = climbFor(g.map, at);
  return climb && p.y < at.y - 1 ? { x: climb.points[0].x, z: climb.points[0].z } : { x: at.x, z: at.z, y: at.y };
}
// By the stand he goes for the guard he can hear about it before the flag,
// which takes the weapon out of his hands; not for ever, though.
const clearRules = { stand: 30, hears: 22, patience: 10 * 30 };
const clearingSince = new WeakMap<Soldier, number>();
function guardToClear(g: Game, p: Soldier, f: CtfFlag) {
  const r = clearRules;
  if (g.teamSize > 16 || dist(p, f.home) > r.stand) {
    clearingSince.delete(p);
    return undefined;
  }
  const since = clearingSince.get(p) ?? g.tick;
  clearingSince.set(p, since);
  if (g.tick - since > r.patience) return undefined;
  let near: Soldier | undefined;
  for (const q of g.players)
    if (q.team !== p.team && q.hp > 0 && !q.downed && !q.coat && dist(p, q) < (near ? dist(p, near) : r.hears) && Math.abs(q.y - p.y) < 2.5)
      near = q;
  return near;
}
// Where a bot's CTF order sends it; undefined leaves it to its usual post.
export function ctfGoal(g: Game, p: Soldier): Vec | undefined {
  const ctf = g.ctf;
  const role = ctf?.roles[p.id];
  if (!ctf || !role) return undefined;
  const f = ctf.flags.find((f) => f.id === role.flag);
  if (role.kind === "carry") {
    if (!carriedFlag(g, p)) return undefined;
    // A teammate's motorcycle come to fetch him: to its free passenger seat.
    if (p.sidecar === undefined) {
      const lift = g.sidecars.list.find(
        (b) =>
          b.team === p.team &&
          b.state === "ready" &&
          b.seats.driver !== undefined &&
          dist(b, p) < 30 &&
          Math.abs(b.speed) < 3 &&
          seatsOn(b).some((seat) => b.seats[seat] === undefined),
      );
      if (lift) return seatAt(lift, lift.seats.pillion === undefined ? "pillion" : "gunner");
    }
    const home = ctf.drops[p.team],
      slide = p.sidecar === undefined && !p.slide ? slideTowards(g.map, p, home) : undefined;
    if (slide !== undefined) {
      const { approach, points } = g.map.slides![slide];
      return (approach && alongWay(approach, p, 12)) ?? { x: points[0].x, z: points[0].z };
    }
    return (p.sidecar === undefined && coveredWayHome(g.map, p.team, p, home)) || home;
  }
  if (role.kind === "ride") {
    const b = g.sidecars.list.find((o) => o.id === role.bike && o.state === "ready");
    return b && p.sidecar === undefined && role.seat && dist(b, b.home) <= rideRoleRules.shed ? seatAt(b, role.seat) : undefined;
  }
  if (role.kind === "man") {
    const gun = g.emplacements.get(role.nest!);
    return gun && gun.operator === undefined ? upTo(g, p, gun.seat) : undefined;
  }
  if (role.kind === "perch") {
    const spot = perchGoal(g, role.pickup!);
    return spot && upTo(g, p, spot);
  }
  if (!f) return undefined;
  if (role.kind === "intercept" || role.kind === "escort") {
    if (f.state !== "carried") return undefined;
    const q = g.players[f.carrier!];
    // Escorts close up round the carrier in a diamond facing home: the
    // point clears the way, two flank him and one covers the rear.
    if (role.kind === "escort") {
      const home = ctf.drops[q.team],
        d = Math.max(1, dist(q, home));
      const ax = (home.x - q.x) / d,
        az = (home.z - q.z) / d;
      const [ahead, right] = escortSlots[(role.slot ?? 0) % escortSlots.length];
      // Within the last few metres the drop point itself is the place to be.
      const reach = Math.min(1, d / 6);
      return { x: q.x + (ax * ahead - az * right) * reach, z: q.z + (az * ahead + ax * right) * reach };
    }
    return { x: q.x, z: q.z };
  }
  if (role.kind === "return" || role.kind === "recover") return f.state === "dropped" ? f.at! : undefined;
  if (role.kind === "raid") {
    if (f.state !== "home") return undefined;
    const guard = guardToClear(g, p, f);
    return guard ? { x: guard.x, z: guard.z } : f.home;
  }
  // Guards spread on a ring around their point.
  if (guardAtPoint.get(p) === f.id) return { x: f.home.x, z: f.home.z };
  // The same places for both sides, each facing the other.
  const a = ((p.teamIndex * 2.39996) % (Math.PI * 2)) + (p.team === "red" ? Math.PI : 0),
    r = 6 + (p.teamIndex % 3) * 4;
  return { x: f.home.x + Math.cos(a) * r, z: f.home.z + Math.sin(a) * r };
}
