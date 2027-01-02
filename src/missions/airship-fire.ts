// The last act of Burn the Airship: she is alight at one end, the fire runs
// along her after whoever is hindmost, a length of the walkway drops out, her
// crew run for it too, and everyone goes off the far end of the top walk with
// a parachute. src/render/airship-burning.ts draws it.
import { onWreck, shipsOwn, wreckHalf } from "../airship-wreck";
import { idle, type Command } from "../command";
import { setCoverDamage, addDestructible, type CoverShape, type DestructionChange } from "../destruction";
import type { Box, MapDefinition } from "../map";
import { mantleTicks } from "../movement";
import type { V3 } from "../engine/vec";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { gunPlatform, subtract, zeppelinLevels, type Volume } from "../zeppelin-map";
import { enemies, isPlayer, onDifficulty, players } from "./crew";
import { finish, open } from "./flow";
import type { MissionState, MissionView } from "./types";

const { gallery, top } = zeppelinLevels;
// The ends of the top walk, and where her fire starts at the farthest.
const end = 59,
  tip = 64;

export const fireRules = {
  // Metres a second along the hull. A man running for it makes about 4.6 along his whole way out, 7 flat out.
  pace: { recruit: 3, regular: 4, veteran: 4.7 },
  // How far behind the hindmost man it breaks out.
  lead: { recruit: 18, regular: 14, veteran: 11 },
  // Farther behind him than this it comes on faster, up to so many times.
  slack: 17,
  haste: 2.4,
  // While his way still leads back towards it, it only creeps.
  creep: 0.12,
  // It holds back once, the first time someone goes down in front of it.
  mercy: 6 * 30,
  // Each shot that let gas out brings it this much nearer at the start, and on this much faster.
  leakLead: 0.15,
  leakPace: 0.02,
  // Hit points a second in it.
  burn: 40,
  // The walkway goes when a man on the walk is this near it, or the fire is.
  dropAt: 11,
  dropFire: 9,
  // His parachute opens by itself after so long, and answers to his own hand from so long.
  cordFrom: 0.6,
  cordBy: 3.2,
  // Seconds from the last man off to the end of the scene.
  curtain: 21,
};

/** Seconds after the last man is off before her back breaks. */
export const breaksAt = 3.4;

/** The stretch of the top walk that falls in, on the stern half; the bow's is the same turned about the bomb bay. */
export const gapAt = { x0: -38.2, x1: -35.5, floor: top - 1.4 };
const heavy = shipsOwn;

// Both ends of her have the same plan, turned half round. `flip` takes a
// place to the frame of the stern half, where the way off is always at -x.
const flip = (way: number) => (way > 0 ? -1 : 1);
const side = (way: number) => (way > 0 ? "bow" : "stern");

/** How far the fire has come, and which way it runs: 0 before there is one. */
export const fireLine = (m: Pick<MissionState, "tally">) => ({ x: m.tally.fire ?? 0, way: m.tally.way ?? 0 });
/** How far behind him the fire is, metres along the hull. */
export const fireBehind = (m: Pick<MissionState, "tally">, p: { x: number }) => (p.x - fireLine(m).x) * fireLine(m).way;

/** Her decks for the mission: a length of the top walk at each end, and each end rail, that can fall away. */
export function airshipField(map: MapDefinition): MapDefinition {
  const boxes: Box[] = [];
  const cuts = ([-1, 1] as const).map((way) => {
    const f = flip(way),
      [a, b] = [gapAt.x0 * f, gapAt.x1 * f];
    return { name: side(way), x0: Math.min(a, b), x1: Math.max(a, b) };
  });
  const volume = (b: Box): Volume => ({
    x0: b.x - b.w / 2,
    x1: b.x + b.w / 2,
    z0: b.z - b.d / 2,
    z1: b.z + b.d / 2,
    y0: b.baseY ?? 0,
    y1: (b.baseY ?? 0) + b.h,
  });
  const shaped = (b: Box, v: Volume, id: string): Box => ({
    ...b,
    id,
    x: (v.x0 + v.x1) / 2,
    z: (v.z0 + v.z1) / 2,
    w: v.x1 - v.x0,
    d: v.z1 - v.z0,
    h: v.y1 - v.y0,
    baseY: v.y0,
  });
  for (const b of map.boxes) {
    const id = b.id ?? "",
      v = volume(b);
    if (/rail-deck-end$/.test(id)) {
      boxes.push({ ...b, kind: "wood", maxHp: heavy });
      continue;
    }
    const cut = cuts.find((c) => v.x0 < c.x1 && v.x1 > c.x0);
    const deck = /-deck-\d+$/.test(id);
    if (!cut || !(deck || /hull-\d+$/.test(id)) || v.y1 <= gapAt.floor) {
      boxes.push(b);
      continue;
    }
    const hole: Volume = { x0: cut.x0, x1: cut.x1, z0: -9, z1: 9, y0: gapAt.floor, y1: top + 1 };
    subtract(v, hole).forEach((piece, i) => boxes.push(shaped(b, piece, `${id}-${i}`)));
    if (deck)
      boxes.push({
        ...shaped(b, { ...v, x0: cut.x0, x1: cut.x1 }, `zep-walkway-${cut.name}`),
        kind: "wood",
        maxHp: heavy,
      });
  }
  // What a man lands on who doesn't clear it: the netting over the gallery.
  for (const c of cuts)
    boxes.push({
      id: `zep-netting-${c.name}`,
      kind: "bunker",
      x: (c.x0 + c.x1) / 2,
      z: 0,
      w: c.x1 - c.x0,
      d: 3,
      h: 0.2,
      baseY: gapAt.floor - 0.2,
      walkable: true,
    });
  // Here her bombs go in a way of their own (airship-jobs.ts), and her hatches stay shut.
  return { ...map, boxes, moment: undefined };
}

export function change(g: Game, at: V3, objects: DestructionChange["objects"], shapes?: CoverShape[]) {
  const state = g.map.destruction!;
  state.revision++;
  g.applyDestruction(-1, {
    revision: state.revision,
    kind: "wreck",
    at,
    crater: null,
    terrain: [],
    objects,
    patches: [],
    ...(shapes ? { shapes } : {}),
  });
}
/** Lets go of the pieces of her with these ids. */
export function dropAway(g: Game, wanted: (id: string) => boolean) {
  const objects = Object.values(g.map.destruction!.objects).filter((o) => o.stage !== 2 && wanted(o.id));
  if (!objects.length) return;
  const gone = objects.map((o) => ({ id: o.id, hp: 0, stage: 2 }));
  objects.forEach((o, i) => setCoverDamage(g.map, o, gone[i]));
  const { x, z, baseY } = objects[0].original;
  change(g, { x, y: baseY ?? 0, z }, gone);
}
/** Something of hers goes up. It hurts nobody: whatever it does to them the script says. */
export const blast = (g: Game, x: number, y: number, z: number, radius: number) =>
  g.emit({ type: "grenadeExplosion", actor: -1, grenade: -1, at: { x, y, z }, radius, hits: [] });

/** Nobody comes back from this: a first wound may only put him down, the next is the last. */
export function kill(g: Game, p: Soldier, kind: "burn" | "fall", weapon: string) {
  for (let i = 0; i < 2 && p.hp > 0; i++) g.damage(p, 9999, -1, null, { kind, weapon });
}

// The stair tower at the end he makes for comes down inside, so the way out
// is over her back. Its doors shut once nobody stands in them.
const doorways = [
  { id: "keel", y: 0, h: 2.6 },
  { id: "gallery", y: gallery, h: 2.3 },
];
function shutStair(g: Game, m: MissionState) {
  const { way } = fireLine(m),
    f = flip(way),
    x = -51.15 * f,
    z = 2.8 * f;
  for (const door of doorways) {
    const id = `zep-fallen-stair-${side(way)}-${door.id}`;
    if (g.map.destruction!.objects[id]) continue;
    if (g.players.some((p) => p.hp > 0 && Math.abs(p.x - x) < 0.75 && Math.abs(p.z - z) < 2.8 && Math.abs(p.y - door.y) < 2.4)) continue;
    const original: Box = { id, kind: "wood", x, z, w: 0.2, d: 4.6, h: door.h, baseY: door.y, maxHp: heavy };
    addDestructible(g.map.destruction!, { id, original, hp: heavy, maxHp: heavy, stage: 0, lining: false });
    g.map.boxes.push({ ...original });
    change(
      g,
      { x, y: door.y, z },
      [{ id, hp: heavy, stage: 0 }],
      [{ id, kind: "wood", x, z, w: original.w, d: original.d, h: original.h, baseY: door.y, maxHp: heavy }],
    );
  }
}

// ---- The way out -----------------------------------------------------------

interface Leg {
  /** Where he should go next, in the stern half's frame. */
  x: number;
  y: number;
  z: number;
  /** The nearest his way still takes him to the fire. */
  back: number;
}
/** What lies between him and the open air, for a man at this place in the stern half's frame. */
function leg(x: number, y: number): Leg {
  // From the control car or the catwalk, up the stair he is nearest.
  if (y < -0.6)
    return x > 47
      ? { x: 41, y: 0, z: -1.1, back: x }
      : x > 14
        ? { x: 37, y: 0, z: 9.1, back: Math.max(x, 48) }
        : { x: -23, y: 0, z: 9.1, back: Math.max(x, 2) };
  if (y > top - 0.5) return { x: -end, y: top, z: -0.9, back: x };
  // On a tower's stair he has only to go up.
  const tower = x > 14 ? 24 : x > -7 ? -1.5 : -14,
    wait = tower === 24 ? 24 : 2;
  if (y > gallery + 0.7) return { x: -end, y: top, z: -0.9, back: Math.max(x, wait) };
  if (y > gallery - 0.6)
    // The head of that tower's stair, out on her back.
    return { x: tower === 24 ? 16.4 : tower === -1.5 ? -3.4 : -16.4, y: top, z: tower === 24 ? 3.1 : -3.1, back: Math.max(x, wait) };
  // The head of the stair that brings him out nearest his tower: a station's, or the bomb bay's.
  return x > 14
    ? { x: 25.5, y: gallery, z: -2.4, back: Math.max(x, 37) }
    : x > -10
      ? { x: -0.5, y: gallery, z: 3.4, back: Math.max(x, wait) }
      : { x: -25.5, y: gallery, z: 2.4, back: Math.max(x, wait) };
}
/** Where his mark stands: the next stair up, or the end of the walk. */
export function wayOut(m: MissionState, p: V3): V3 {
  const f = flip(fireLine(m).way),
    next = leg(p.x * f, p.y);
  return { x: next.x * f, y: next.y, z: next.z * f };
}

const aboard = (p: Soldier) => p.hp > 0 && p.chute === undefined;

/** She catches at `at`, and the men run from there to the farther end. */
export function lightHer(g: Game, m: MissionState, at: { x: number }) {
  const way = at.x < 0 ? 1 : -1,
    f = flip(way),
    hindmost = Math.max(
      ...players(g)
        .filter(aboard)
        .map((p) => leg(p.x * f, p.y).back),
      at.x * f,
    );
  const lead = onDifficulty(g, fireRules.lead) - fireRules.leakLead * (m.tally.leaks ?? 0);
  m.tally.way = way;
  m.tally.fire = Math.min(tip + 8, hindmost + lead) * f;
  m.tally.close = 99;
  m.orders = `It's on fire! Get up to the top deck, run to the ${way > 0 ? "front" : "back"} and jump`;
  m.goals.push({
    id: "jump",
    label: way > 0 ? "Front of the top deck" : "Back of the top deck",
    verb: "JUMP",
    mark: "RUN",
    x: way * end,
    y: top,
    z: way * 0.9,
    reach: 2.6,
    ticks: 1,
    progress: 0,
    open: true,
    done: false,
    place: true,
  });
  // Nobody has any fight left in him.
  for (const p of enemies(g)) if (p.hp > 0) m.roles[p.id] = { kind: "flee" };
  open(g, m, "burning");
  dropAway(g, (id) => id === (way > 0 ? "zep-bow-rail-deck-end" : "zep-rail-deck-end"));
  blast(g, m.tally.fire, gallery, 0, 9);
}

// Flames kept burning along the last few metres of the front, on every deck.
export function flames(g: Game, x: number, y: number, z: number) {
  const f = g.fires,
    id = ++f.sequence;
  f.list.push({ id, x, y, z, object: `mission-${id}`, bornAt: g.tick, flamesUntil: g.tick + 14 * 30, outAt: g.tick + 18 * 30 });
  while (f.list.length > 14) f.list.shift();
}

function pace(g: Game, m: MissionState) {
  const { x, way } = fireLine(m),
    f = flip(way),
    men = players(g).filter(aboard);
  if (!men.length) return 9;
  if (men.some((p) => p.downed) && !m.tally.mercy) m.tally.mercy = g.tick + fireRules.mercy;
  if (g.tick < (m.tally.mercy ?? 0)) return 0;
  const base = onDifficulty(g, fireRules.pace) + fireRules.leakPace * (m.tally.leaks ?? 0),
    gap = x * f - Math.max(...men.map((p) => leg(p.x * f, p.y).back)),
    near = x * f - Math.max(...men.map((p) => p.x * f));
  if (gap < 2 && near > 2) return base * fireRules.creep;
  return base * Math.min(fireRules.haste, 1 + Math.max(0, gap - fireRules.slack) / 8);
}

/**
 * A man at the far side of the hole takes hold and climbs out. The game's own
 * climb goes over things, to stand beyond them, and the walk is too long for it.
 */
function climbOut(g: Game, p: Soldier, way: number) {
  const f = flip(way),
    off = p.x * f - gapAt.x0;
  if (off < 0 || off > 0.75 || Math.abs(p.y - gapAt.floor) > 0.1 || p.mantle || p.fall || p.downed || g.tick < p.nextMantle) return;
  const from = { x: p.x, y: p.y, z: p.z },
    to = { x: (gapAt.x0 - 0.7) * f, y: top, z: p.z },
    ticks = mantleTicks(from, to);
  p.hop = null;
  p.crouched = p.prone = false;
  p.mantle = {
    from,
    to,
    edge: { x: gapAt.x0 * f, y: top, z: p.z },
    entry: { x: 0, z: 0 },
    exit: { x: way * 2, z: 0 },
    yaw: Math.atan2(way, 0),
    startTick: g.tick,
    endTick: g.tick + ticks,
  };
  p.nextMantle = g.tick + ticks + 6;
  p.vx = p.vz = 0;
  g.emit({ type: "mantle", actor: p.id, phase: "start", from, to });
}

/** Once a tick while she burns. */
export function burnOn(g: Game, m: MissionState) {
  const { way } = fireLine(m),
    f = flip(way),
    before = m.tally.fire;
  shutStair(g, m);
  m.tally.fire += (way * pace(g, m)) / 30;
  const x = m.tally.fire;
  if (g.tick % 20 === 0 && Math.abs(x) < 58)
    flames(g, x - way * (1 + g.random() * 3), [0.1, gallery + 0.1, top + 0.1][(g.tick / 20) % 3], (g.random() - 0.5) * 3);
  // Her gas cells go up one after another.
  if (Math.floor(x / 14) !== Math.floor(before / 14) && Math.abs(x) < 60) blast(g, x, gallery + 2, 0, 6);
  if (m.tally.walk === undefined) {
    const lip = gapAt.x1;
    const near = players(g).some((p) => aboard(p) && p.y > top - 0.6 && p.x * f - lip < fireRules.dropAt && p.x * f > lip + 1);
    const over = g.players.some((p) => aboard(p) && p.y > top - 0.6 && Math.abs(p.x * f - (gapAt.x0 + lip) / 2) < 1.8);
    if ((near && !over) || x * f - lip < fireRules.dropFire) {
      m.tally.walk = g.tick;
      dropAway(g, (id) => id === `zep-walkway-${side(way)}`);
      blast(g, ((gapAt.x0 + lip) / 2) * f, gapAt.floor, 0, 3);
    }
  }
  for (const p of g.players) {
    if (!aboard(p)) continue;
    // Off the end of the walk, or clear of her any other way: he has a parachute.
    if ((p.x * f < -end - 0.15 && p.y > gallery) || p.y < -7) {
      leap(g, m, p);
      continue;
    }
    const behind = fireBehind(m, p);
    if (isPlayer(g, p)) m.tally.close = Math.min(m.tally.close, Math.max(0, behind));
    climbOut(g, p, way);
    if (behind >= 0) continue;
    if (p.hp <= fireRules.burn / 30 && !isPlayer(g, p)) m.tally.burnt = (m.tally.burnt ?? 0) + 1;
    g.damage(p, fireRules.burn / 30, -1, null, {
      kind: "burn",
      weapon: "The burning airship",
      from: { x: x - way * 2, y: p.y + 1, z: p.z },
    });
  }
  if (m.result || x * way < end + 2) return;
  for (let at = -48; at <= 48; at += 16) blast(g, at, gallery + 2, 0, 9);
  for (const p of g.players) if (aboard(p)) kill(g, p, "burn", "The burning airship");
  const out = players(g).some((p) => p.chute !== undefined);
  finish(g, m, out ? "won" : "failed", out ? "The airship burned" : "You didn't jump in time");
}

function leap(g: Game, m: MissionState, p: Soldier) {
  p.chute = g.tick;
  p.mantle = p.hop = p.fall = p.melee = null;
  p.reloadAt = 0;
  p.downed = null;
  p.crouched = p.prone = false;
  if (!isPlayer(g, p)) return;
  m.out[p.id] = g.tick;
  m.tally.last = p.id;
  g.emit({ type: "mission", phase: "away", actor: p.id });
  if (!players(g).some(aboard)) finish(g, m, "won", "The airship burned");
}

/** When he pulled the cord, as a key of the mission's numbers. */
export const cord = (id: number) => `cord${id}`;
/** The tick his canopy began to open; none while he still falls. */
export const cordPulled = (m: Pick<MissionState, "tally"> | undefined, id: number): number | undefined => m?.tally[cord(id)];

/** How fast a man falls, metres a second, `t` seconds after he jumped; `open` seconds since he pulled the cord. */
export function fallSpeed(t: number, open?: number) {
  const free = (s: number) => Math.min(17, 10.5 * s);
  // The silk streams for a moment before it bites.
  return open === undefined ? free(t) : 3.2 + (free(t - open) - 3.2) * Math.exp(-Math.max(0, open - 0.15) * 5);
}

/** A man in the air: he leaps clear of her, falls until his canopy opens, and hangs in the slipstream. */
export function comeDown(g: Game, m: MissionState, p: Soldier, c: Command) {
  const t = (g.tick - p.chute!) / 30,
    way = fireLine(m).way,
    seat = p.id;
  let pulled = cordPulled(m, p.id);
  if (pulled === undefined && t > fireRules.cordFrom) {
    const asked = isPlayer(g, p) ? c.interact || c.mantle : t > 1 + (p.id % 5) * 0.3;
    if (asked || t > fireRules.cordBy) pulled = m.tally[cord(p.id)] = g.tick;
  }
  const drop = fallSpeed(t, pulled === undefined ? undefined : (g.tick - pulled) / 30);
  // Clear of the hull swelling out below the walk, and then drifting slowly off from her.
  const clear = t < 1 ? 8.5 : Math.max(1.5, 8.5 - (t - 1) * 5),
    along = way * (t < 1.4 ? 4.5 : 1.4);
  p.x += along / 30;
  p.z += ((seat % 2 ? 1 : -1) * (clear + (seat % 5) * 0.2)) / 30;
  p.y -= drop / 30;
  p.vx = along;
  p.vz = 0;
}

/** Whether the hole in the walkway is just in front of him, still to be jumped. */
function gapAhead(m: Pick<MissionState, "tally" | "stage" | "result">, p: Pick<Soldier, "x" | "y">) {
  const { way } = fireLine(m);
  if (!way || m.result || m.tally.walk === undefined || p.y < top - 0.6) return false;
  const left = p.x * flip(way) - gapAt.x1;
  return left > 0 && left < 9;
}

/** Which way a man in the air is turned to look unless he looks elsewhere himself: at her, and then at what is left of her as it falls. */
function fallingLook(g: Pick<Game, "tick" | "mission">, p: Soldier) {
  const m = g.mission,
    { way } = m ? fireLine(m) : { way: 0 },
    t = (g.tick - (p.chute ?? g.tick)) / 30;
  if (!m || !way || t < 0.9) return undefined;
  const half = wreckHalf(-way as -1 | 1, m.result ? (g.tick - m.since) / 30 - breaksAt : 0, way),
    at = onWreck(half, 6, 0),
    dx = at.x - p.x * 0.75,
    dz = at.z - p.z,
    dy = at.y + 2 - (p.y + 2);
  return { yaw: Math.atan2(dx, -dz), pitch: Math.max(-0.75, Math.min(0.75, Math.atan2(dy, Math.hypot(dx, dz)) * 0.85)) };
}

export const fireView: MissionView = {
  chip(g, p) {
    const m = g.mission!;
    if (m.stage !== "burning" || p.chute !== undefined || p.hp <= 0) return undefined;
    const behind = Math.max(0, fireBehind(m, p));
    return { text: `FIRE ${Math.round(behind)} M BEHIND YOU`, urgent: behind < 9 };
  },
  prompt(g, p, key) {
    const m = g.mission!;
    // He falls until he pulls the cord himself, or it goes by itself.
    if (p.chute !== undefined)
      return cordPulled(m, p.id) === undefined
        ? `<small><b>${key.interact} · PULL THE CORD</b></small>`
        : m.result
          ? ""
          : "<small>YOU JUMPED</small>";
    return gapAhead(m, p) && p.hp > 0 && !p.downed ? `<small><b>${key.jump} · JUMP THE GAP</b></small>` : undefined;
  },
  numbers(g, name) {
    const m = g.mission!,
      near = m.tally.close ?? 0,
      party = players(g),
      last = m.tally.last === undefined ? undefined : g.players[m.tally.last],
      left = party.filter((p) => m.out[p.id] === undefined).length;
    return [
      ["Closest the fire came", near < 1 ? "It touched you" : `${Math.round(near)} m`],
      ...(party.length > 1 && last ? [["Last to jump", last.id === g.localPlayerId ? "You" : name(last)] as [string, string]] : []),
      ...(left ? [["Left behind", `${left}`] as [string, string]] : []),
      ["Crew who jumped too", `${enemies(g).filter((p) => p.chute !== undefined && p.hp > 0).length}`],
    ];
  },
  look: fallingLook,
};

// ---- Men who play themselves -------------------------------------------------

const lane = -1.2;
/** Running for it along her back, over the hole and off the end: the crew's command there, and a scripted player's. */
export function runForIt(g: Game, m: MissionState, p: Soldier): Command | undefined {
  const { way } = fireLine(m),
    f = flip(way),
    x = p.x * f,
    z = p.z * f;
  if (!way || p.downed || p.chute !== undefined || p.y < gapAt.floor - 0.3) return undefined;
  const pit = p.y < top - 0.5;
  // Still on a tower's last steps: the stair takes him the rest of the way.
  if (pit && !(x < gapAt.x1 + 0.4 && x > gapAt.x0 - 0.4)) return undefined;
  let dx = -1,
    dz = Math.max(-0.8, Math.min(0.8, (lane + ((p.id % 3) - 1) * 0.15 - z) * 1.5));
  // The coaming of the hatch he came up by stands between him and the walk.
  for (const [from, to] of [
    [gunPlatform.x0 + 1.4, -16.4],
    [-10, -3.4],
  ])
    if (z < -1.6 && x > from && x < to) [dx, dz] = [1, 0];
    else if (z < -1.6 && x >= to && x < to + 1.4) [dx, dz] = [0, 1];
  const open = m.tally.walk !== undefined;
  const c: Command = {
    ...idle(),
    x: dx * f,
    z: dz * f,
    yaw: Math.atan2(dx * f, -dz * f),
    pitch: 0,
    sprint: true,
    firstPerson: true,
  };
  c.mantle = pit || (open && x < gapAt.x1 + 0.7 && x > gapAt.x1 - 0.5);
  return c;
}

/** How far down she is by the burning end, degrees: she is lifted by what gas she has left. */
export const settle = (m: Pick<MissionState, "tally">) => {
  const { x, way } = fireLine(m);
  return way ? Math.max(0, Math.min(1, (x * way + tip) / (2 * tip))) * 13 + 1.5 : 0;
};
