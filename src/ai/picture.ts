// The shared picture: what one side, taken together, knows of the battle.
//
// The first layer of the bot brain's "hive mind" (docs: the bot AI revamp
// design). Every soldier of a side reports into one picture and every layer
// above reads from it, so that a section leader and the commander plan from
// the same knowledge instead of each bot knowing only what it sees itself:
//
//  - beliefs: where each enemy was last seen, heard, or shot from, and when.
//    Only what a soldier of the side could know goes in: a sighting it made,
//    a sound it heard, the direction a wound came from. Nothing is read from
//    the enemy's true position, and a belief grows stale until it is dropped.
//  - the tactical map: a coarse grid of the field with the side's own
//    strength and the enemy's believed strength in each cell.
//  - the front: lane by lane across the field, how far forward the side
//    holds, and the strength each side has in that lane.
//
// It is geometry only. No map is named here: the axis of the battle runs
// from one side's spawn to the other's, and the lanes lie across it.
//
// The picture is built when BotSettings.brain is "hive" and costs nothing
// otherwise. Nothing acts on it yet: it reads the battle and changes none of
// it, so a seeded round is the same with it on or off.
import type { AiEvent, AiSoldier, AiWorld, Side } from "./world";
import { dist, type Vec } from "../engine/vec";
import type { IntentBoard } from "./commander";
export const pictureRules = {
  // Side of a tactical map cell, metres.
  cell: 4,
  // Each side's map and front are redrawn this often, the two sides on
  // different ticks.
  refreshTicks: 30,
  // A belief older than this is dropped, unless the side's level says
  // otherwise (BotSettings.pictureMemoryTicks).
  forgetTicks: 20 * 30,
  // A sighting counts in full for this long, then fades to nothing at
  // forgetTicks.
  freshTicks: 3 * 30,
  // A sound places an enemy only roughly; a wound gives the direction it came
  // from. Their weight against a sighting's.
  heardWeight: 0.5,
  shotWeight: 0.7,
  // A soldier's strength reaches this far over the map, falling off evenly.
  reach: 20,
  // An enemy not seen for a while may have moved: its believed strength
  // spreads this much wider for each second of age, up to maxSpread.
  spreadPerSecond: 1.2,
  maxSpread: 16,
  // Width of a lane across the field, metres.
  lane: 12,
  // A cell is held by a side whose strength there is at least this and more
  // than the other's.
  hold: 0.5,
  // Map cells stamped to a unit of bot work (src/ai/scheduler.ts): a stamp
  // is a few arithmetic steps, a unit some 10 µs.
  stampsPerUnit: 1500,
};

export type BeliefKind = "seen" | "heard" | "shot";
export interface Belief {
  enemy: number;
  x: number;
  z: number;
  y?: number;
  tick: number;
  kind: BeliefKind;
  // Who reported it.
  by: number;
  // The tick the report reaches the side (BotSettings.linkDelayTicks): until
  // then only the soldier who made it knows. Unset: at once.
  known?: number;
  // Ticks the side keeps it (BotSettings.pictureMemoryTicks).
  forget?: number;
}
export interface Lane {
  // Offset of the lane's middle across the field, metres from its centre line.
  across: number;
  // How far along the axis, towards the enemy, the side holds in this lane
  // (metres from the field's centre; negative on its own half). Null when it
  // holds nothing there.
  front: number | null;
  own: number;
  foe: number;
}
export interface SidePicture {
  team: Side;
  beliefs: Map<number, Belief>;
  // Strength per cell, own and believed enemy, row-major (index = row * cols + col).
  own: Float32Array;
  foe: Float32Array;
  lanes: Lane[];
  drawnAt: number;
  // The side's plan (src/ai/commander.ts), once its commander has made one.
  board?: IntentBoard;
}
export interface Picture {
  cols: number;
  rows: number;
  minX: number;
  minZ: number;
  // Unit vector from blue's spawn towards red's, and the one across it.
  axis: Vec;
  across: Vec;
  sides: Partial<Record<Side, SidePicture>>;
}

const other = (team: Side): Side => (team === "blue" ? "red" : "blue");
const soldier = (g: AiWorld, id: number | undefined) =>
  id === undefined ? undefined : g.players[id]?.id === id ? g.players[id] : g.players.find((p) => p.id === id);

export function createPicture(g: AiWorld): Picture | undefined {
  const hive = ["blue", "red"] as const;
  if (!g.bots) return undefined;
  const area = g.map.playArea ?? g.map,
    cell = pictureRules.cell;
  const cols = Math.ceil(area.width / cell),
    rows = Math.ceil(area.depth / cell);
  const a = battleAxis(g.map);
  const side = (team: Side): SidePicture => ({
    team,
    beliefs: new Map(),
    own: new Float32Array(cols * rows),
    foe: new Float32Array(cols * rows),
    lanes: [],
    drawnAt: -1,
  });
  return {
    cols,
    rows,
    minX: (-cols * cell) / 2,
    minZ: (-rows * cell) / 2,
    axis: a,
    across: { x: -a.z, z: a.x },
    sides: Object.fromEntries(hive.map((team) => [team, side(team)])),
  };
}

// From blue's spawn towards red's. Spawns that coincide (a test map) fall
// back to the x axis.
export function battleAxis(map: Pick<AiWorld["map"], "spawn">): Vec {
  const dx = map.spawn.red.x - map.spawn.blue.x,
    dz = map.spawn.red.z - map.spawn.blue.z,
    d = Math.hypot(dx, dz);
  return d > 1 ? { x: dx / d, z: dz / d } : { x: 1, z: 0 };
}

// --- Reports ----------------------------------------------------------------
function believe(
  g: AiWorld,
  team: Side,
  enemy: AiSoldier | undefined,
  at: { x: number; z: number; y?: number },
  kind: BeliefKind,
  by: number,
) {
  const side = g.picture?.sides[team];
  if (!side || !enemy || enemy.team === team) return;
  const known = side.beliefs.get(enemy.id);
  // A rougher report does not overwrite a sighting that is still fresh.
  if (known && kind !== "seen" && known.kind === "seen" && g.tick - known.tick < pictureRules.freshTicks) return;
  // An enemy the side already knows of stays known: fresh reports of him only
  // move him. A new one takes the level's delay to come up the line.
  const settings = g.settingsOf(team),
    forget = settings.pictureMemoryTicks;
  const tracked = known && g.tick - known.tick < forget;
  side.beliefs.set(enemy.id, {
    enemy: enemy.id,
    x: at.x,
    z: at.z,
    y: at.y,
    tick: g.tick,
    kind,
    by,
    known: tracked ? known.known : g.tick + settings.linkDelayTicks,
    forget,
  });
}
// A soldier sees an enemy (the bot's own look, src/bot-brain.ts).
export function reportSighting(g: AiWorld, p: AiSoldier, q: AiSoldier) {
  believe(g, p.team, q, q, "seen", p.id);
}
// A soldier hears one (src/squads.ts listen).
export function reportHeard(g: AiWorld, p: AiSoldier, q: AiSoldier) {
  believe(g, p.team, q, { x: q.x, z: q.z }, "heard", p.id);
}
// Last tick's public events: a wound tells the victim's side where the shot
// came from, and a kill by the side tells it that enemy is gone.
export function observePicture(g: AiWorld, events: readonly AiEvent[]) {
  const picture = g.picture;
  if (!picture) return;
  for (const e of events) {
    if (e.type === "damage" && e.from) {
      const victim = soldier(g, e.actor),
        source = soldier(g, e.source);
      if (victim && source && source.team !== victim.team) believe(g, victim.team, source, e.from, "shot", victim.id);
    } else if (e.type === "death") {
      const victim = soldier(g, e.actor);
      if (victim) picture.sides[other(victim.team)]?.beliefs.delete(victim.id);
    }
  }
}

// How much a belief still counts: full while fresh, fading to nothing.
export function beliefWeight(b: Belief, tick: number) {
  const age = tick - b.tick,
    kind = b.kind === "seen" ? 1 : b.kind === "heard" ? pictureRules.heardWeight : pictureRules.shotWeight;
  const forget = b.forget ?? pictureRules.forgetTicks;
  if (age >= forget || tick < (b.known ?? 0)) return 0;
  return kind * (age <= pictureRules.freshTicks ? 1 : 1 - (age - pictureRules.freshTicks) / Math.max(1, forget - pictureRules.freshTicks));
}

// --- The map and the front --------------------------------------------------
export function advancePicture(g: AiWorld) {
  const picture = g.picture;
  if (!picture) return;
  const half = pictureRules.refreshTicks / 2;
  const side =
    g.tick % pictureRules.refreshTicks === 0
      ? picture.sides.blue
      : g.tick % pictureRules.refreshTicks === half
        ? picture.sides.red
        : undefined;
  if (side) draw(g, picture, side);
}

function stamp(picture: Picture, into: Float32Array, x: number, z: number, reach: number, weight: number) {
  const cell = pictureRules.cell,
    { cols, rows, minX, minZ } = picture;
  const c0 = Math.max(0, Math.floor((x - reach - minX) / cell)),
    c1 = Math.min(cols - 1, Math.floor((x + reach - minX) / cell));
  const r0 = Math.max(0, Math.floor((z - reach - minZ) / cell)),
    r1 = Math.min(rows - 1, Math.floor((z + reach - minZ) / cell));
  // The same strength in all whether it stands close or is spread wide.
  const scale = weight * (pictureRules.reach / reach) ** 2;
  let n = 0;
  for (let r = r0; r <= r1; r++) {
    const dz = minZ + (r + 0.5) * cell - z;
    for (let c = c0; c <= c1; c++) {
      const dx = minX + (c + 0.5) * cell - x,
        d = Math.hypot(dx, dz);
      n++;
      if (d < reach) into[r * cols + c] += scale * (1 - d / reach);
    }
  }
  return n;
}

function draw(g: AiWorld, picture: Picture, side: SidePicture) {
  side.own.fill(0);
  side.foe.fill(0);
  let stamps = 0;
  for (const p of g.players)
    if (p.team === side.team && p.hp > 0 && !p.downed) stamps += stamp(picture, side.own, p.x, p.z, pictureRules.reach, 1);
  for (const [id, b] of side.beliefs) {
    const weight = beliefWeight(b, g.tick);
    if (weight <= 0) {
      // One still on its way up the line is kept.
      if (g.tick >= (b.known ?? 0)) side.beliefs.delete(id);
      continue;
    }
    const spread = Math.min(pictureRules.maxSpread, ((g.tick - b.tick) / 30) * pictureRules.spreadPerSecond);
    stamps += stamp(picture, side.foe, b.x, b.z, pictureRules.reach + spread, weight);
  }
  side.lanes = lanes(picture, side);
  side.drawnAt = g.tick;
  g.scheduler.charge(g.tick, "picture", (stamps + picture.cols * picture.rows) / pictureRules.stampsPerUnit);
}

// Lane by lane across the field: the strength each side has there, and the
// farthest cell towards the enemy that this side holds.
function lanes(picture: Picture, side: SidePicture): Lane[] {
  const { cols, rows, minX, minZ, axis, across } = picture,
    cell = pictureRules.cell;
  const forward = side.team === "blue" ? 1 : -1;
  const halfAcross = ((Math.abs(across.x) * cols + Math.abs(across.z) * rows) * cell) / 2;
  const count = Math.max(1, Math.ceil((2 * halfAcross) / pictureRules.lane));
  const out: Lane[] = Array.from({ length: count }, (_, i) => ({
    across: -halfAcross + (i + 0.5) * ((2 * halfAcross) / count),
    front: null,
    own: 0,
    foe: 0,
  }));
  for (let r = 0; r < rows; r++) {
    const z = minZ + (r + 0.5) * cell;
    for (let c = 0; c < cols; c++) {
      const i = r * cols + c,
        own = side.own[i],
        foe = side.foe[i];
      if (!own && !foe) continue;
      const x = minX + (c + 0.5) * cell;
      const lane =
        out[Math.min(count - 1, Math.max(0, Math.floor((x * across.x + z * across.z + halfAcross) / ((2 * halfAcross) / count))))];
      lane.own += own;
      lane.foe += foe;
      if (own >= pictureRules.hold && own > foe) {
        const along = (x * axis.x + z * axis.z) * forward;
        if (lane.front === null || along > lane.front) lane.front = along;
      }
    }
  }
  return out;
}

// --- Reading it -------------------------------------------------------------
export function cellAt(picture: Picture, x: number, z: number): number | undefined {
  const c = Math.floor((x - picture.minX) / pictureRules.cell),
    r = Math.floor((z - picture.minZ) / pictureRules.cell);
  return c < 0 || r < 0 || c >= picture.cols || r >= picture.rows ? undefined : r * picture.cols + c;
}
// Own strength less the enemy's believed strength at a spot, as `team` sees it.
export function control(g: AiWorld, team: Side, x: number, z: number): number {
  const picture = g.picture,
    i = picture && cellAt(picture, x, z);
  if (!picture || i === undefined) return 0;
  const side = picture.sides[team];
  return side ? side.own[i] - side.foe[i] : 0;
}
// Enemies the side believes are near a spot, each counted by how much its
// report still holds.
export function believedStrength(side: SidePicture, tick: number, at: Vec, radius: number) {
  let n = 0;
  for (const b of side.beliefs.values()) if (dist(b, at) < radius) n += beliefWeight(b, tick);
  return n;
}
// The enemies `team` believes are near a spot, freshest first.
export function believedNear(g: AiWorld, team: Side, at: Vec, radius: number): Belief[] {
  const side = g.picture?.sides[team];
  if (!side) return [];
  return [...side.beliefs.values()]
    .filter((b) => beliefWeight(b, g.tick) > 0 && dist(b, at) < radius)
    .sort((a, b) => b.tick - a.tick || a.enemy - b.enemy);
}

// A text drawing of one side's map, north (negative z) at the top: its own
// ground as letters, the enemy's believed ground as digits, each by strength,
// "." where neither stands. For the picture tool and for tests.
export function drawPicture(g: AiWorld, team: Side): string {
  const picture = g.picture;
  if (!picture) return "";
  const side = picture.sides[team],
    { cols, rows } = picture,
    lines: string[] = [];
  if (!side) return "";
  const level = (v: number) => Math.min(3, Math.floor(Math.log2(1 + v)));
  for (let r = 0; r < rows; r++) {
    let line = "";
    for (let c = 0; c < cols; c++) {
      const own = side.own[r * cols + c],
        foe = side.foe[r * cols + c];
      line += own < 0.1 && foe < 0.1 ? "." : own >= foe ? "abcd"[level(own)] : "1234"[level(foe)];
    }
    lines.push(line);
  }
  return lines.join("\n");
}
