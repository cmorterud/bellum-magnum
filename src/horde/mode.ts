// Last Trench as it is run: rushes and the quiet between them, where the dead
// get up, when a line falls and the men go back to the next, who comes back,
// and when it is over. The numbers are in src/horde/plan.ts.
import { crushWire } from "../destruction";
import { standing } from "../downed";
import type { Vec } from "../engine/vec";
import { pistolOnly, switchWeapon } from "../loadouts";
import { bodyBlocked, groundHeight } from "../map";
import { supply, reserveCarried } from "../class-mastery";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { soldierHealth } from "../weapon-stats";
import { weaponProfile } from "../weapons";
import { Crowd, dead, type Prey } from "./crowd";
import { type HordeState, hordeRules, hordeSide } from "./plan";
import { rememberHorde } from "./remember";
import { packCrowd } from "./wire";

const R = hordeRules;
/** Ground measured each tick until all of it is: done within the first quiet. */
const prepareEach = 420;
/** A blow's harm, and how many of them it takes to bring a length of wire down. */
export const clawRules = {
  damage: 8,
  botDamage: 11,
  wireBodies: 26,
  // Out in front of the line a blow does this much more: nobody lives long out there. It starts so far
  // ahead of its foremost post, and not while men are still running back to it.
  open: 4,
  front: 2.5,
  runHome: 12 * 30,
};

/** What only the side that runs the battle keeps. */
interface Behind {
  owed: number;
  still: { x: number; z: number; who: number }[];
  wire: Map<string, number>;
  ready: boolean;
}
const behind = new WeakMap<Game, Behind>();
const kept = (g: Game) => {
  let b = behind.get(g);
  if (!b) behind.set(g, (b = { owed: 0, still: [], wire: new Map(), ready: false }));
  return b;
};

export function createHorde(g: Game): HordeState | undefined {
  if (!g.map.horde) return undefined;
  g.duration = R.longest;
  g.crowd = Crowd.on(g.map, g.seed);
  return {
    phase: "quiet",
    rush: 1,
    since: 0,
    until: 0,
    line: 0,
    lineSince: 0,
    press: 0,
    felled: 0,
    by: {},
    up: 0,
    relief: 0,
    crowd: "",
  };
}
export const hordeLine = (g: Pick<Game, "map" | "horde">) => g.map.horde!.lines[g.horde!.line];

/** How far forward its men stand. */
const frontOf = (g: Game) => hordeLine(g).posts.reduce((x, p) => Math.max(x, p.x), -Infinity);

/** How much bigger for more players than one. */
const squad = (g: Game) => 1 + Math.max(0, g.humanPlayerIds.length - 1) * R.perPlayer;
/** How many may be on their feet at once in this rush. */
export const crowdAt = (g: Game, rush: number) => Math.min(R.crowdMost, Math.round((R.crowd + R.crowdMore * (rush - 1)) * squad(g)));

/** Whether a fallen man may come back now: only while a rush is over, or as a line falls. */
export function hordeReturns(g: Game, p: Soldier) {
  const h = g.horde!;
  // One after another: finding a dozen men their place in one tick would be felt.
  return g.tick < h.relief && Math.floor(g.tick) % 4 === p.id % 4;
}
/** Where he stands as he comes: at his post as it all begins, afterwards behind the line that is held. */
export function hordePlace(g: Game, p: Soldier): Vec | undefined {
  const plan = g.map.horde;
  if (!plan) return undefined;
  const line = plan.lines[g.horde?.line ?? 0];
  if (!g.horde?.until) return line.posts[p.id % line.posts.length];
  for (let n = 0; n < 24; n++) {
    const x = line.x - 8 - (n % 4) * 1.5,
      z = line.z + (((p.id + n) % 11) - 5) * 3;
    if (!bodyBlocked(x, z, groundHeight(x, z, g.map), 0.5, g.map)) return { x, z };
  }
  return { x: line.x - 8, z: line.z };
}

/** Everybody on his feet has his wounds seen to and his pouches filled; the wounded are helped up. */
function refit(g: Game) {
  for (const p of g.players) {
    if (p.hp <= 0) continue;
    if (p.downed) {
      p.downed = null;
      if (p.equippedSlot === "sidearm" && p.inventory && !pistolOnly(p)) switchWeapon(p, "primary", g.tick);
    }
    p.downedThisLife = p.dressed = false;
    p.hp = soldierHealth;
    stock(p);
  }
}
/** Rounds and grenades as he had them when he came. */
function stock(p: Soldier) {
  const full = reserveCarried(p, weaponProfile(p).reserve);
  p.reserve = Math.max(p.reserve, full);
  const own = p.inventory?.[p.equippedSlot ?? "primary"];
  if (own) own.reserve = p.reserve;
  const main = p.inventory?.primary;
  if (main && main !== own) main.reserve = Math.max(main.reserve, weaponProfile({ weapon: main.kind, weaponId: main.id }).reserve);
  supply(p);
  // Everybody builds here, not the engineer alone (src/engineer-works.ts).
  p.supplies = R.supplies;
}

/** One whole tick of it, before the men take theirs: the horde moves, and claws. */
export function stepHorde(g: Game) {
  const c = g.crowd,
    h = g.horde;
  if (!c || !h || g.phase !== "playing") return;
  const b = kept(g);
  if (!b.ready) b.ready = c.ground.prepare(prepareEach);
  c.ground.lay(g.map.wireBelts ?? [], g.map.destruction?.wire);
  const men = g.players.filter((p) => p.hp > 0 && !p.aloft);
  c.ground.advance(() => men.map((p) => ({ x: p.x, z: p.z, down: !!p.downed })));
  // A player may be picked up again and again: what ends his run is that nobody reaches him.
  for (const id of g.humanPlayerIds) if (g.players[id]?.hp > 0 && !g.players[id].downed) g.players[id].downedThisLife = false;
  const prey: Prey[] = men.map((p) => ({ id: p.id, x: p.x, y: p.y, z: p.z, down: !!p.downed }));
  c.haste = h.line && g.tick < h.lineSince + R.feast ? R.feastPace : 1;
  c.step(g.tick, prey, (id, by) => {
    const p = g.players[id];
    if (!p || p.hp <= 0 || g.tick < p.protectedUntil) return;
    const hurt = g.humanPlayerIds.includes(id) ? clawRules.damage : clawRules.botDamage;
    g.damage(p, hurt * (g.tick > h.lineSince + clawRules.runHome && p.x > frontOf(g) + clawRules.front ? clawRules.open : 1), -1, "red", {
      kind: "claw",
      weapon: "The horde",
      from: { x: c.x[by], y: c.y[by] + 1.4, z: c.z[by] },
    });
  });
  rememberHorde(g);
}

/** Wire gives way once enough of them are in it. */
function trample(g: Game) {
  const c = g.crowd!,
    b = kept(g),
    cut = g.map.destruction?.wire,
    down: string[] = [];
  for (const w of g.map.wireBelts ?? []) {
    if (w.broken || cut?.[w.id]) continue;
    let n = 0;
    for (let i = 0; i < c.top; i++) if (c.state[i] && Math.abs(c.x[i] - w.x) < w.w / 2 + 0.3 && Math.abs(c.z[i] - w.z) < w.d / 2 + 0.3) n++;
    if (!n) continue;
    const borne = (b.wire.get(w.id) ?? 0) + n;
    b.wire.set(w.id, borne);
    if (borne >= clawRules.wireBodies) down.push(w.id);
  }
  if (!down.length) return;
  const at = g.map.wireBelts!.find((w) => w.id === down[0])!,
    change = crushWire(g.map, down, { x: at.x, y: groundHeight(at.x, at.z, g.map), z: at.z });
  if (change) g.applyDestruction(-1, change);
}

/** Those who have got nowhere for a while, far from anybody, make way for others. */
function clearStuck(g: Game) {
  const c = g.crowd!,
    { still } = kept(g);
  for (let i = 0; i < c.top; i++) {
    const was = still[i];
    if (
      c.state[i] &&
      was?.who === c.who[i] &&
      Math.hypot(c.x[i] - was.x, c.z[i] - was.z) < 1 &&
      !g.players.some((p) => p.hp > 0 && Math.hypot(p.x - c.x[i], p.z - c.z[i]) < 10)
    )
      c.drop(i);
    still[i] = { x: c.x[i], z: c.z[i], who: c.who[i] };
  }
}

function raise(g: Game, most: number, rate: number) {
  const h = g.horde!,
    c = g.crowd!,
    b = kept(g),
    line = hordeLine(g);
  if (g.tick < h.lineSince + R.mercy && h.line) return;
  b.owed += (rate * squad(g)) / 30;
  // In a rush they come in packs, a crowd of them together and then a gap, so that it breaks over the line like water.
  const pack = h.phase === "rush" ? Math.min(R.packMost, R.pack + R.packMore * (h.rush - 1)) : 1;
  if (b.owed < pack && c.up + b.owed < most) return;
  const middle = line.z + (c.random() * 2 - 1) * (R.aside - (pack > 1 ? R.packWide : 0));
  for (; b.owed >= 1; b.owed--) {
    if (c.up >= most) {
      b.owed = 0;
      return;
    }
    for (let n = 0; n < 6; n++) {
      // Always from the far side: they come over no man's land, and never from behind or round the ends.
      const x = line.x + R.ahead[0] + c.random() * (R.ahead[1] - R.ahead[0]),
        z = pack > 1 ? middle + (c.random() + c.random() - 1) * R.packWide : middle;
      if (!c.ground.inside(x, z, 2) || g.players.some((p) => p.hp > 0 && Math.hypot(p.x - x, p.z - z) < 26)) continue;
      if (!Number.isFinite(c.ground.left(c.ground.cell(x, z)))) continue;
      // Later rushes run a little faster.
      c.rise(x, z, Math.min(1.14, 1 + (h.rush - 1) * 0.02));
      break;
    }
  }
}

/** A flare of nobody's over the ground they come across, so that they are seen. */
function light(g: Game) {
  const line = hordeLine(g),
    c = g.crowd!,
    id = ++g.flares.sequence,
    at = { x: line.x + 24 + c.random() * 20, z: line.z + (c.random() * 2 - 1) * 26 },
    flare = { id, team: hordeSide, actor: -1, ...at, heading: Math.PI / 2, burstAt: g.tick + 45, endsAt: g.tick + 45 + 17 * 30 };
  g.flares.flares.push(flare);
  g.emit({ type: "flare", phase: "call", flare: id, actor: -1, team: hordeSide, at, burstAt: flare.burstAt, endsAt: flare.endsAt });
}

function fallBack(g: Game) {
  const h = g.horde!,
    lost = g.sectors[h.line];
  if (lost) {
    lost.owner = "red";
    lost.control = -1;
  }
  h.line++;
  h.lineSince = g.tick;
  h.press = 0;
  h.relief = g.tick + R.relief;
  for (const p of g.players) p.path = [];
  // A player who lies wounded is carried back with them.
  for (const id of g.humanPlayerIds) if (g.players[id]?.downed) g.evacuate(g.players[id]);
  g.emit({ type: "horde", phase: "fallBack", line: h.line });
}

/** After the men's tick: the state of the line, the rush, and whether it is over. */
export function advanceHorde(g: Game): "red" | undefined {
  const h = g.horde,
    c = g.crowd;
  if (!h || !c || g.phase !== "playing") return undefined;
  for (const p of g.players) if (p.hp > 0 && p.supplies === undefined) p.supplies = R.supplies;
  if (!h.until) {
    h.since = g.tick;
    h.until = g.tick + R.firstQuiet;
    for (const s of g.sectors) Object.assign(s, { owner: hordeSide, control: 1 });
  }
  if (g.tick % R.flareEvery === 60) light(g);
  if (g.tick % 15 === 0) trample(g);
  if (g.tick % 300 === 0) clearStuck(g);
  if (h.phase === "quiet" && g.tick >= h.until) {
    h.phase = "rush";
    h.since = g.tick;
    h.until = g.tick + R.rush + R.rushMore * (h.rush - 1);
    h.began ??= g.tick;
    g.emit({ type: "horde", phase: "rush", rush: h.rush });
  } else if (h.phase === "quiet") {
    // It never quite stops: a few still come between two rushes.
    if (h.began !== undefined) raise(g, R.stragglers * (h.rush - 1), R.straggle);
  } else if (h.phase === "rush") {
    if (g.tick < h.until) raise(g, crowdAt(g, h.rush), R.rate + R.rateMore * (h.rush - 1));
    else if (c.up <= 8 + R.stragglers * (h.rush - 1) || g.tick > h.until + R.linger) {
      h.phase = "quiet";
      h.since = g.tick;
      h.until = g.tick + R.quiet;
      h.relief = g.tick + R.relief;
      h.rush++;
      refit(g);
      g.emit({ type: "horde", phase: "quiet", rush: h.rush });
    }
  }
  const line = hordeLine(g),
    men = g.players.filter(standing);
  if (h.line < g.map.horde!.lines.length - 1) {
    let inside = 0;
    for (let i = 0; i < c.top; i++)
      if (c.state[i] !== dead.none && c.x[i] < line.x + R.reach.across && Math.abs(c.z[i] - line.z) < R.reach.along) inside++;
    const holding = men.filter((p) => Math.abs(p.x - line.x) < 12).length,
      pressed = inside >= R.inside && inside > holding * R.insidePerMan;
    h.press = Math.max(0, Math.min(1, h.press + (pressed ? 1 : -0.5) / R.breakTicks));
    if (h.press >= 1 || (h.phase === "rush" && men.length < R.tooFew && g.tick > h.lineSince + R.stand)) fallBack(g);
  } else h.press = 0;
  h.up = c.up;
  // Online a page has every second tick of them, and draws between.
  if (g.humanPlayerIds.length < 2 || g.tick % 2 === 0) h.crowd = packCrowd(c, g.tick);
  // Bots never hold it alone once every player is dead.
  const seats = g.humanPlayerIds,
    left = seats.length ? seats.some((id) => (g.players[id]?.hp ?? 0) > 0) : men.length > 0;
  if (left) return undefined;
  h.ended = g.tick;
  h.crowd = packCrowd(c, g.tick);
  g.emit({ type: "horde", phase: "over", ticks: h.began === undefined ? 0 : g.tick - h.began });
  return "red";
}
