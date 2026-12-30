// The match intro: how every battle opens. A title card names the place, the
// date and the armies; the camera flies the line of objectives from the
// enemy's end back to yours, naming each; then it drops into your soldier's
// eyes while a count runs down, and the whistle hands you the battle.
//
// Everything here is a pure function of the match and the seconds since it
// began, so co-op players see the same shot at the same moment and a player
// who arrives late simply finds it over. Where the match has a zero hour
// bombardment (src/zero-hour.ts) the intro fills that wait; elsewhere the
// match stands to while it plays (Game's standTo option): nobody moves and no
// clock runs until the count ends.
import { factions, factionFor } from "./loadouts";
import { phaseSpawn } from "./offensive";
import { fortLevel, fortLevels } from "./fort-plan";
import { setting } from "./soldier-record";
import type { MapDefinition } from "./map";
import type { V3, Vec } from "./engine/vec";
import type { Game } from "./simulation";
import type { Team } from "./sim-types";
import { introRules, standToSeconds } from "./stand-to";
import { missionBriefs } from "./missions/brief";
import { mapTraits } from "./map-traits";

export { introRules, standToSeconds, flightSeconds } from "./stand-to";

/** A camera at a point, looking at another. */
export interface FilmShot extends V3 {
  tx: number;
  ty: number;
  tz: number;
  fov: number;
}
export type IntroSide = "ours" | "theirs" | "open";
export interface IntroStop extends Vec {
  y?: number;
  label: string;
  side: IntroSide;
  /** A landmark rather than an objective: named with this under it. */
  note?: string;
  /** Where the camera stands to frame it, when not beside it (a fleet at sea). */
  from?: Vec;
}
/** Each battlefield's own moment in its intro. */
export interface IntroSignature {
  /** A star shell over no man's land as the camera crosses it (night). */
  flare?: boolean;
  /** The fort's plan inks itself in over the title card. */
  plan?: boolean;
  /** The title card opens far out on the airship before closing in. */
  wide?: boolean;
  /**
   * The last look comes from this far behind the soldier and this high, over his side's guns: after a flight
   * the picture cuts there, as he waits too far from the objectives to fly to.
   */
  behind?: { back: number; up: number };
}
export interface IntroTitle {
  place: string;
  date?: string;
  ours: string;
  theirs: string;
  mode: string;
}
export interface IntroPlan {
  /** Seconds from the start of the match until the player has control. */
  length: number;
  /** When the drop into the soldier's eyes begins. */
  dropAt: number;
  stops: IntroStop[];
  title: IntroTitle;
  orders: string;
  /** The opening is a zero hour bombardment: the whistle is the simulation's. */
  zeroHour: boolean;
  /** On an attack and defend map: whether the player's side attacks. */
  attacking: boolean | null;
  signature: IntroSignature;
  /** The short intro of a battlefield played often: no flight. */
  short: boolean;
}

/** Where the camera ends: the player's own view at the hand-over. */
export interface IntroHome {
  eye: V3;
  yaw: number;
  pitch: number;
  firstPerson: boolean;
}
export interface IntroScene {
  /** Height of the ground; NaN where there is none (an airship's sky). */
  ground(x: number, z: number): number;
  /** Nearest obstruction between two points, as a fraction of the way. */
  ray(from: V3, to: V3): number;
  /** Half the fought-over rectangle, centred on the origin. */
  extent: { x: number; z: number };
  /** Rooms under a roof (Fort Vaux): no flight over it, a push down the passage. */
  enclosed: boolean;
}

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const smooth = (t: number) => {
  const s = clamp(t, 0, 1);
  return s * s * s * (s * (s * 6 - 15) + 10);
};
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const other = (team: Team): Team => (team === "blue" ? "red" : "blue");

const modeName = (g: Pick<Game, "map" | "offensive" | "orders" | "scoring">, team: Team) =>
  g.map.mission
    ? missionBriefs[g.map.mission.id].name.toUpperCase()
    : g.offensive
      ? g.offensive.attacker === team
        ? "ATTACK"
        : "DEFEND"
      : g.orders
        ? "CHANGING ORDERS"
        : g.scoring === "ctf"
          ? "CAPTURE THE FLAG"
          : g.scoring === "domination"
            ? "DOMINATION"
            : "CAPTURE";

const flagName = (s: { id: string; name?: string }) => s.name ?? `flag ${s.id}`;
function list(names: string[]) {
  const shown = names.slice(0, 3);
  const more = names.length > 3 ? ` and ${names.length - 3} more` : "";
  return shown.length <= 1
    ? shown.join("") + more
    : more
      ? `${shown.join(", ")}${more}`
      : `${shown.slice(0, -1).join(", ")} and ${shown.at(-1)}`;
}

/** The one line of orders under the flight. */
export function introOrders(g: Pick<Game, "map" | "offensive" | "orders" | "scoring" | "scoreLimit" | "sectors" | "mission">, team: Team) {
  if (g.mission) return `${g.mission.orders}.`;
  const o = g.offensive;
  if (o) {
    const first = o.phases[o.phase] ?? o.phases[0] ?? [];
    const names = first
      .map((i) => g.sectors[i])
      .filter((s) => !!s)
      .map(flagName);
    const more = o.phases.length - 1 - o.phase > 0;
    return o.attacker === team
      ? `Take ${list(names)}${more ? (o.lanes ? ", then push on wherever you break through" : ", then push on to the next line") : ""}.`
      : `Hold ${list(names)} against the attack.`;
  }
  if (g.orders)
    return `Hold ${flagName(g.sectors[g.orders.flag])} first. Then the orders change. Win ${g.scoreLimit} of ${g.map.orders!.orders.length}.`;
  if (g.scoring === "ctf") return "Bring the enemy's flag home to your own, and keep yours.";
  const names = g.sectors.map(flagName);
  return g.scoring === "domination" ? `Take and hold ${list(names)}.` : `Capture ${list(names)}.`;
}

// Objectives from the enemy's end of the field to yours, thinned to fit. A
// zero hour's flight runs the bombardment's own length whatever it passes,
// so there it names every objective (Cody, 2026-12-08: same length, show
// each objective). Changing Orders names every place it may send you, too.
function objectives(g: Pick<Game, "map" | "offensive" | "orders" | "sectors" | "ctf" | "mission">, team: Team): IntroStop[] {
  const home = phaseSpawn(g.map, g.offensive?.phase ?? 0, team),
    away = phaseSpawn(g.map, g.offensive?.phase ?? 0, other(team));
  const ax = away.x - home.x,
    az = away.z - home.z,
    n = Math.hypot(ax, az) || 1;
  const along = (p: Vec) => ((p.x - home.x) * ax + (p.z - home.z) * az) / n;
  let stops: IntroStop[];
  if (g.mission) {
    const planned = g.map.mission?.stops;
    stops = (planned ?? []).map((q) => ({ ...q, side: "theirs" }));
    if (!planned)
      stops = g.mission.goals.map((q) => ({
        x: q.x,
        y: q.y,
        z: q.z,
        label: q.label.toUpperCase(),
        side: "theirs",
        note: q.place ? "GO HERE" : q.verb,
      }));
  } else if (g.ctf) {
    stops = g.ctf.flags.map((f) => ({
      x: f.home.x,
      y: f.home.y,
      z: f.home.z,
      label: f.team === team ? "YOUR FLAG" : "THEIR FLAG",
      side: f.team === team ? "ours" : "theirs",
    }));
  } else {
    stops = g.sectors.map((s) => {
      const holder = s.owner ?? s.home ?? null;
      return {
        x: s.x,
        y: s.y,
        z: s.z,
        label: (s.name ?? `Flag ${s.id}`).toUpperCase(),
        side: holder === null ? "open" : holder === team ? "ours" : "theirs",
      };
    });
  }
  stops.sort((a, b) => along(b) - along(a));
  stops = untangle(stops, along);
  const room = introRules.maxStops - 1;
  if (!g.offensive?.zeroHour && !g.orders && stops.length > room)
    stops = Array.from({ length: room }, (_, i) => stops[Math.round((i * (stops.length - 1)) / (room - 1))]);
  return stops;
}

// Stops level with each other along the flight (two flags facing each other
// across the field, as on Gallipoli's lanes) go in the order that keeps the
// camera from swinging back and forth: from the one nearest where it comes
// from to the one nearest where it goes next.
const tie = 12;
function untangle(stops: IntroStop[], along: (p: Vec) => number): IntroStop[] {
  const groups: IntroStop[][] = [];
  for (const s of stops) {
    const g = groups.at(-1);
    if (g && along(g[0]) - along(s) < tie && g.length < 4) g.push(s);
    else groups.push([s]);
  }
  const d = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);
  const centre = (g: IntroStop[]) => ({ x: g.reduce((t, s) => t + s.x, 0) / g.length, z: g.reduce((t, s) => t + s.z, 0) / g.length });
  const orders = (g: IntroStop[]): IntroStop[][] =>
    g.length <= 1 ? [g] : g.flatMap((s, i) => orders([...g.slice(0, i), ...g.slice(i + 1)]).map((rest) => [s, ...rest]));
  const out: IntroStop[] = [];
  groups.forEach((g, i) => {
    const prev = out.at(-1),
      next = groups[i + 1] ? centre(groups[i + 1]) : null;
    const cost = (o: IntroStop[]) =>
      (prev ? d(prev, o[0]) : 0) + o.slice(1).reduce((t, s, k) => t + d(o[k], s), 0) + (next ? d(o.at(-1)!, next) : 0);
    out.push(...orders(g).reduce((best, o) => (cost(o) < cost(best) - 1e-6 ? o : best)));
  });
  return out;
}

// The landmark a battlefield's flight frames, with where to frame it from.
export function introLandmark(map: MapDefinition): IntroStop | null {
  const landmark = mapTraits(map).landmark;
  const tallest = (pick: (id: string) => boolean) => {
    const boxes = map.boxes.filter((b) => pick(b.id ?? ""));
    if (!boxes.length) return null;
    const top = boxes.reduce((a, b) => ((b.y ?? 0) + b.h > (a.y ?? 0) + a.h ? b : a));
    return { x: top.x, y: (top.y ?? 0) + top.h * 0.7, z: top.z };
  };
  const at = (point: { x: number; y: number; z: number } | null, label: string) =>
    point ? { ...point, y: point.y - 1.5, label, side: "open" as const, note: "LANDMARK" } : null;
  if (landmark)
    return at(
      tallest((id) => id.startsWith(landmark.boxes)),
      landmark.label,
    );
  if (map.navalGunfire?.guns.length) {
    // The fleet lies far out in the bay: the camera frames it from the shore.
    const guns = map.navalGunfire.guns,
      n = guns.length;
    const fleet = guns.reduce((a, g) => ({ x: a.x + g.x / n, y: a.y + g.y / n, z: a.z + g.z / n }), { x: 0, y: 0, z: 0 });
    const shore = { x: -map.width / 2 + 6, z: fleet.z * 0.25 };
    return { x: fleet.x, y: fleet.y + 6, z: fleet.z, label: "THE FLEET", side: "open", note: "WARSHIPS IN THE BAY", from: shore };
  }
  return null;
}

/** The battlefield's own moment in its intro. */
export function introSignature(map: MapDefinition): IntroSignature {
  return map.night
    ? { flare: true }
    : map.fort
      ? { plan: true }
      : map.sky
        ? { wide: true }
        : mapTraits(map).cavalry
          ? { behind: { back: 74, up: 3.5 } }
          : {};
}

export function planIntro(
  g: Pick<Game, "map" | "offensive" | "orders" | "sectors" | "ctf" | "scoring" | "scoreLimit" | "mission">,
  team: Team,
  options: { short?: boolean } = {},
): IntroPlan {
  const where = setting(g.map);
  const zeroHour = !!g.offensive?.zeroHour;
  // A zero hour's bombardment runs its own length, so it keeps the flight.
  const short = !!options.short && !zeroHour;
  const length = zeroHour ? g.offensive!.zeroHour!.at / 30 : standToSeconds(g.map, short);
  let stops = g.map.fort || short ? [] : objectives(g, team);
  const landmark = stops.length ? introLandmark(g.map) : null;
  if (landmark) {
    // In its place along the way from the enemy's end to the player's.
    const home = phaseSpawn(g.map, g.offensive?.phase ?? 0, team),
      away = phaseSpawn(g.map, g.offensive?.phase ?? 0, other(team));
    const ax = away.x - home.x,
      az = away.z - home.z;
    const along = (p: Vec) => (p.x - home.x) * ax + (p.z - home.z) * az;
    const u = along(landmark.from ?? landmark),
      at = stops.findIndex((s) => along(s) < u);
    stops = at < 0 ? [...stops, landmark] : [...stops.slice(0, at), landmark, ...stops.slice(at)];
  }
  return {
    length,
    dropAt: length - introRules.drop,
    short,
    signature: short && !mapTraits(g.map).cavalry ? {} : introSignature(g.map),
    stops,
    title: {
      place: where.place,
      date: where.date,
      ours: factions[factionFor(g.map, team)].name,
      theirs: factions[factionFor(g.map, other(team))].name,
      mode: modeName(g, team),
    },
    orders: introOrders(g, team),
    zeroHour,
    attacking: g.offensive ? g.offensive.attacker === team : null,
  };
}

/**
 * Which way the soldier faces when the intro hands over: towards the nearest
 * objective his side doesn't hold, or else the enemy's lines, never a wall:
 * where one stands in the way the map says where to look (firstLook).
 */
export function facingYaw(g: Pick<Game, "map" | "offensive" | "orders" | "sectors" | "ctf" | "mission">, team: Team, at: Vec) {
  const wanted =
    (g.ctf ? undefined : g.map.firstLook?.[team]) ??
    objectives(g, team)
      .filter((s) => s.side !== "ours")
      .sort((a, b) => Math.hypot(a.x - at.x, a.z - at.z) - Math.hypot(b.x - at.x, b.z - at.z))[0] ??
    phaseSpawn(g.map, g.offensive?.phase ?? 0, other(team));
  return Math.atan2(wanted.x - at.x, -(wanted.z - at.z));
}

/** The player's own view, as the renderer puts it (src/rendering.ts). */
export function homeShot(home: IntroHome): FilmShot {
  const dx = Math.sin(home.yaw) * Math.cos(home.pitch),
    dy = Math.sin(home.pitch),
    dz = -Math.cos(home.yaw) * Math.cos(home.pitch);
  const at = home.firstPerson
    ? home.eye
    : {
        x: home.eye.x - dx * 4 + Math.cos(home.yaw) * 0.65,
        y: home.eye.y + 0.85 - dy * 4,
        z: home.eye.z - dz * 4 + Math.sin(home.yaw) * 0.65,
      };
  return { ...at, tx: at.x + dx * 20, ty: at.y + dy * 20, tz: at.z + dz * 20, fov: introRules.eyeFov };
}

// Catmull-Rom through points, at u in [0, points - 1].
function spline(points: readonly V3[], u: number): V3 {
  const i = clamp(Math.floor(u), 0, points.length - 2),
    t = clamp(u - i, 0, 1);
  const p0 = points[Math.max(0, i - 1)],
    p1 = points[i],
    p2 = points[i + 1],
    p3 = points[Math.min(points.length - 1, i + 2)];
  const c = (a: number, b: number, d: number, e: number) =>
    0.5 * (2 * b + (-a + d) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (-a + 3 * b - 3 * d + e) * t * t * t);
  return { x: c(p0.x, p1.x, p2.x, p3.x), y: c(p0.y, p1.y, p2.y, p3.y), z: c(p0.z, p1.z, p2.z, p3.z) };
}

// Keep a shot out of the ground and walls, and in sight of what it frames.
export function clearShot(scene: IntroScene, c: FilmShot, anchor: V3, walls = true, ridges = true): FilmShot {
  const reach = { x: scene.extent.x + 40, z: scene.extent.z + 40 };
  c.x = clamp(c.x, -reach.x, reach.x);
  c.z = clamp(c.z, -reach.z, reach.z);
  const span = Math.hypot(c.x - anchor.x, c.y - anchor.y, c.z - anchor.z);
  if (walls && span > 0.05) {
    const blocked = scene.ray(anchor, c);
    if (blocked < 1) {
      const t = Math.max(0, blocked - 0.45 / span);
      c.x = anchor.x + (c.x - anchor.x) * t;
      c.y = anchor.y + (c.y - anchor.y) * t;
      c.z = anchor.z + (c.z - anchor.z) * t;
    }
  }
  if (scene.enclosed) return c;
  const g = scene.ground(c.x, c.z);
  if (!Number.isFinite(g)) return c;
  c.y = Math.max(c.y, g + 1.4);
  if (!ridges) return c;
  let lift = 0;
  for (let i = 1; i < 8; i++) {
    const s = i / 8,
      x = c.x + (c.tx - c.x) * s,
      z = c.z + (c.tz - c.z) * s;
    const y = c.y + lift * (1 - s) + (c.ty - c.y - lift) * s,
      h = scene.ground(x, z);
    if (Number.isFinite(h) && h + 0.8 > y) lift += (h + 0.8 - y) / (1 - s);
  }
  c.y += Math.min(lift, 25);
  return c;
}

// The camera is sampled this many times a second when the intro is built,
// smoothed, and read back through a Catmull-Rom curve: whatever the frame
// rate, it moves with no step in speed or turn.
const trackRate = 60;
// Seconds of the smoothing kernel's spread at its widest.
const trackSmoothing = 0.4;
const channels = 7;

export class MatchIntro {
  /** Seconds the player skipped ahead. */
  private skipped = 0;
  // The flight's camera and look points, built on the first frame, and the
  // time each point of the path is reached (u along the spline, by second).
  private path?: { eyes: V3[]; looks: V3[]; us: Float64Array; ts: Float64Array };
  // The whole intro, sampled and smoothed: x, y, z, tx, ty, tz, fov per sample.
  private track?: { data: Float64Array; count: number; home: FilmShot };

  constructor(
    readonly plan: IntroPlan,
    private scene: IntroScene,
    readonly motion = true,
  ) {}

  /** Seconds into the intro: the match clock, plus any skip. */
  time(matchSeconds: number) {
    return matchSeconds + this.skipped;
  }
  done(t: number) {
    return t >= this.plan.length;
  }

  /** Jumps to the drop. Returns the seconds still to run, or 0 if there was nothing to skip. */
  skip(matchSeconds: number) {
    const t = this.time(matchSeconds);
    if (t >= this.plan.dropAt) return 0;
    this.skipped += this.plan.dropAt - t;
    return this.plan.length - this.plan.dropAt;
  }

  private get flies() {
    return !this.scene.enclosed && this.plan.stops.length > 0;
  }

  private build(home: IntroHome) {
    const base = (x: number, z: number) => {
      const g = this.scene.ground(x, z);
      return Number.isFinite(g) ? g : home.eye.y - 1.6;
    };
    const stops = this.plan.stops;
    const last = { x: home.eye.x, z: home.eye.z };
    const first = stops[0] ? (stops[0].from ?? stops[0]) : last;
    // Travel runs from the enemy's end to the player; the camera keeps to
    // one side of that line, the side nearer the middle of the field.
    let tx = last.x - first.x,
      tz = last.z - first.z;
    const n = Math.hypot(tx, tz) || 1;
    tx /= n;
    tz /= n;
    let sx = -tz,
      sz = tx;
    const mid = stops
      .map((s) => s.from ?? s)
      .reduce((m, s) => ({ x: m.x + s.x / stops.length, z: m.z + s.z / stops.length }), { x: 0, z: 0 });
    if (stops.length && sx * -mid.x + sz * -mid.z < 0) {
      sx = -sx;
      sz = -sz;
    }
    const points: { x: number; y?: number; z: number }[] = [...stops, last];
    const looks = points.map((p) => ({ x: p.x, y: (p.y ?? base(p.x, p.z)) + 1.5, z: p.z }));
    // The last look is the soldier himself.
    looks[looks.length - 1] = { x: home.eye.x, y: home.eye.y - 0.4, z: home.eye.z };
    const eyes = looks.map((l, k) => {
      const from = points[k] && "from" in points[k] ? (points[k] as IntroStop).from : undefined;
      // A landmark framed from afar: from the shore, low, looking out.
      if (from) return { x: from.x, y: base(from.x, from.z) + 9, z: from.z };
      return {
        x: l.x + sx * introRules.side - tx * introRules.lead,
        y: l.y + introRules.height,
        z: l.z + sz * introRules.side - tz * introRules.lead,
      };
    });
    // Under the title card the camera drifts in on the furthest objective
    // from further back and higher; over the airship it opens far out in
    // the clouds, level with the ship, and closes in.
    eyes.unshift(
      this.plan.signature.wide
        ? { x: eyes[0].x + sx * 70 - tx * 30, y: eyes[0].y - 8, z: eyes[0].z + sz * 70 - tz * 30 }
        : { x: eyes[0].x - tx * 16, y: eyes[0].y + 7, z: eyes[0].z - tz * 16 },
    );
    looks.unshift({ ...looks[0] });
    // Lift each point of the flight clear of the ground and of any ridge
    // between it and what it frames, once, here: lifting frame by frame jumps.
    for (let k = 0; k < eyes.length; k++) {
      const lifted = clearShot(
        this.scene,
        { ...eyes[k], tx: looks[k].x, ty: looks[k].y, tz: looks[k].z, fov: introRules.fov },
        looks[k],
        false,
        true,
      );
      eyes[k] = { x: lifted.x, y: lifted.y, z: lifted.z };
    }
    // Timing by distance flown, so the speed never steps at an objective:
    // the camera slows smoothly into each one (and into the soldier at the
    // end) and gathers pace between. The drift-in under the title card takes
    // the title's seconds; the flight takes the rest.
    const per = 48,
      U = eyes.length - 1,
      total = U * per;
    const us = new Float64Array(total + 1),
      arc = new Float64Array(total + 1);
    let prev = spline(eyes, 0);
    for (let j = 1; j <= total; j++) {
      const u = j / per,
        at = spline(eyes, u);
      us[j] = u;
      arc[j] = arc[j - 1] + Math.hypot(at.x - prev.x, at.y - prev.y, at.z - prev.z);
      prev = at;
    }
    const marks = Array.from({ length: U }, (_, k) => arc[(k + 1) * per]);
    const flown = arc[total] - marks[0],
      spread = Math.max(8, (0.2 * flown) / Math.max(1, U - 1));
    // It also eases away from the start, under the title.
    const density = (s: number) => 1 + 1.1 * [0, ...marks].reduce((sum, m) => sum + Math.exp(-0.5 * ((s - m) / spread) ** 2), 0);
    const cumulative = new Float64Array(total + 1);
    for (let j = 1; j <= total; j++) cumulative[j] = cumulative[j - 1] + (arc[j] - arc[j - 1]) * density((arc[j] + arc[j - 1]) / 2);
    const title = Math.min(introRules.title, this.plan.dropAt / 3),
      joint = per,
      end = cumulative[total];
    const ts = new Float64Array(total + 1);
    for (let j = 0; j <= total; j++)
      ts[j] =
        j <= joint
          ? (title * cumulative[j]) / (cumulative[joint] || 1)
          : title + ((this.plan.dropAt - title) * (cumulative[j] - cumulative[joint])) / (end - cumulative[joint] || 1);
    this.path = { eyes, looks, us, ts };
  }

  // Along the flight: 0 to 1 drifting in under the title card, then 1 at the
  // furthest objective to (stops + 1) at the soldier.
  private along(t: number) {
    const { us, ts } = this.path!;
    if (t <= 0) return 0;
    if (t >= ts[ts.length - 1]) return us[us.length - 1];
    let lo = 0,
      hi = ts.length - 1;
    while (hi - lo > 1) {
      const m = (lo + hi) >> 1;
      if (ts[m] <= t) lo = m;
      else hi = m;
    }
    return lerp(us[lo], us[hi], (t - ts[lo]) / (ts[hi] - ts[lo] || 1));
  }

  /** The first sample after the picture cuts to the soldier's own lines, if it does. */
  private get cut() {
    return this.flies && this.plan.signature.behind ? Math.ceil(this.plan.dropAt * trackRate) : undefined;
  }
  private rear(home: IntroHome): FilmShot {
    const { back, up } = this.plan.signature.behind!,
      dx = Math.sin(home.yaw),
      dz = -Math.cos(home.yaw),
      { x, y, z } = home.eye;
    return { x: x - dx * back, y: y + up, z: z - dz * back, tx: x + dx * 25, ty: y - 1, tz: z + dz * 25, fov: introRules.fov };
  }
  // The camera as scripted, before smoothing.
  private raw(t: number, home: IntroHome): FilmShot {
    if (t >= this.plan.dropAt) {
      const to = homeShot(home),
        from = this.cut === undefined ? this.raw(this.plan.dropAt - 1e-6, home) : this.rear(home);
      const s = (t - this.plan.dropAt) / (this.plan.length - this.plan.dropAt),
        k = smooth(s);
      // Over the soldier first, then down into him: the height comes off late,
      // so the camera drops in from above rather than skimming through cover.
      const ky = smooth((s - 0.2) / 0.8);
      const c: FilmShot = {
        x: lerp(from.x, to.x, k),
        y: lerp(from.y, to.y, ky),
        z: lerp(from.z, to.z, k),
        tx: lerp(from.tx, to.tx, k),
        ty: lerp(from.ty, to.ty, k),
        tz: lerp(from.tz, to.tz, k),
        fov: lerp(from.fov, to.fov, k),
      };
      return this.scene.enclosed ? clearShot(this.scene, c, to) : c;
    }
    if (!this.flies) {
      // Down the passage towards the soldier, from behind him; in the open
      // (the short intro) from higher over his shoulder.
      const h = homeShot({ ...home, firstPerson: true }),
        k = smooth(t / this.plan.dropAt),
        open = !this.scene.enclosed,
        far = this.plan.signature.behind;
      const dx = Math.sin(home.yaw),
        dz = -Math.cos(home.yaw),
        back = lerp(far?.back ?? (open ? 9 : 6), 2.2, k),
        up = lerp(far?.up ?? (open ? 3.5 : 0.5), 0.5, k);
      const c = {
        x: h.x - dx * back - dz * 0.5,
        y: h.y + up,
        z: h.z - dz * back + dx * 0.5,
        tx: h.tx,
        ty: h.ty,
        tz: h.tz,
        fov: introRules.fov,
      };
      return open ? c : clearShot(this.scene, c, home.eye);
    }
    const u = this.along(t),
      eye = spline(this.path!.eyes, u),
      look = spline(this.path!.looks, u);
    const reach = { x: this.scene.extent.x + 40, z: this.scene.extent.z + 40 };
    return {
      x: clamp(eye.x, -reach.x, reach.x),
      y: eye.y,
      z: clamp(eye.z, -reach.z, reach.z),
      tx: look.x,
      ty: look.y,
      tz: look.z,
      fov: introRules.fov,
    };
  }

  // Samples the whole intro, smooths it, and keeps it clear of the ground.
  private sample(home: IntroHome) {
    if (this.flies && !this.path) this.build(home);
    const length = this.plan.length,
      count = Math.ceil(length * trackRate) + 1;
    const raw = new Float64Array(count * channels);
    for (let i = 0; i < count; i++) {
      const c = this.raw(Math.min(length, i / trackRate), home);
      raw.set([c.x, c.y, c.z, c.tx, c.ty, c.tz, c.fov], i * channels);
    }
    // A Gaussian over time, narrowing to nothing at both ends so the intro
    // starts where it was scripted to and hands over exactly at the eye.
    const data = new Float64Array(raw.length);
    for (let i = 0; i < count; i++) {
      const t = i / trackRate,
        sigma = trackSmoothing * smooth(Math.min(t / 0.8, (length - t) / 1.2)) * trackRate;
      if (sigma < 0.5) {
        for (let c = 0; c < channels; c++) data[i * channels + c] = raw[i * channels + c];
        continue;
      }
      const reach = Math.ceil(sigma * 3),
        cut = this.cut ?? 0;
      let weights = 0;
      for (let j = Math.max(i < cut ? 0 : cut, i - reach); j <= Math.min(i < cut ? cut - 1 : count - 1, i + reach); j++) {
        const w = Math.exp(-0.5 * ((j - i) / sigma) ** 2);
        weights += w;
        for (let c = 0; c < channels; c++) data[i * channels + c] += raw[j * channels + c] * w;
      }
      for (let c = 0; c < channels; c++) data[i * channels + c] /= weights;
    }
    // Clear of the ground: how far each sample sits too low, spread out and
    // smoothed, so the camera rises ahead of a ridge rather than bumping over it.
    if (!this.scene.enclosed) {
      const short = new Float64Array(count);
      for (let i = 0; i < count; i++) {
        const t = i / trackRate,
          x = data[i * channels],
          z = data[i * channels + 2],
          g = this.scene.ground(x, z);
        if (!Number.isFinite(g)) continue;
        const margin =
          t < this.plan.dropAt
            ? this.flies
              ? 5
              : 1.4
            : lerp(this.flies ? 5 : 1.4, 0.5, smooth((t - this.plan.dropAt) / (length - this.plan.dropAt) / 0.3));
        short[i] = Math.max(0, g + margin - data[i * channels + 1]);
      }
      // Spread over the smoothing's whole reach, so the smoothed lift still meets each peak.
      const sigma = 0.25 * trackRate,
        spread = Math.ceil(sigma * 3),
        reach = spread,
        wide = new Float64Array(count);
      for (let i = 0; i < count; i++)
        for (let j = Math.max(0, i - reach); j <= Math.min(count - 1, i + reach); j++) wide[i] = Math.max(wide[i], short[j]);
      for (let i = 0; i < count; i++) {
        let sum = 0,
          weights = 0;
        for (let j = Math.max(0, i - spread); j <= Math.min(count - 1, i + spread); j++) {
          const w = Math.exp(-0.5 * ((j - i) / sigma) ** 2);
          sum += wide[j] * w;
          weights += w;
        }
        // The last moments are the soldier's own eye, wherever it is.
        const t = i / trackRate,
          keep = clamp((length - t) / 0.5, 0, 1);
        data[i * channels + 1] += (sum / weights) * keep;
      }
    }
    this.track = { data, count, home: homeShot(home) };
  }

  /** The camera at t seconds, or null once the player's own view takes over. */
  shot(t: number, home: IntroHome): FilmShot | null {
    if (this.done(t) || !this.motion) return null;
    if (!this.track) this.sample(home);
    const { data, count } = this.track!,
      f = clamp(t * trackRate, 0, count - 1),
      i = Math.min(count - 2, Math.floor(f)),
      u = f - i;
    // Past either end the curve runs straight on, so it starts and ends without a kink. Nothing is drawn between two sides of a cut.
    const cut = this.cut ?? 0,
      at = (sample: number, c: number) => {
        const k = i < cut ? Math.min(sample, cut - 1) : cut ? Math.max(sample, cut) : sample;
        return k < 0
          ? 2 * data[c] - data[channels + c]
          : k >= count
            ? 2 * data[(count - 1) * channels + c] - data[(count - 2) * channels + c]
            : data[k * channels + c];
      };
    const v: number[] = [];
    for (let c = 0; c < channels; c++) {
      const p0 = at(i - 1, c),
        p1 = at(i, c),
        p2 = at(i + 1, c),
        p3 = at(i + 2, c);
      v.push(0.5 * (2 * p1 + (-p0 + p2) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (-p0 + 3 * p1 - 3 * p2 + p3) * u * u * u));
    }
    const shot: FilmShot = { x: v[0], y: v[1], z: v[2], tx: v[3], ty: v[4], tz: v[5], fov: v[6] };
    // The player may look about while the intro runs: the drop comes down
    // into the view they have now, not the one they had when it began.
    if (t > this.plan.dropAt) {
      const now = homeShot(home),
        then = this.track!.home,
        k = smooth((t - this.plan.dropAt) / (this.plan.length - this.plan.dropAt));
      shot.x += (now.x - then.x) * k;
      shot.y += (now.y - then.y) * k;
      shot.z += (now.z - then.z) * k;
      shot.tx += (now.tx - then.tx) * k;
      shot.ty += (now.ty - then.ty) * k;
      shot.tz += (now.tz - then.tz) * k;
    }
    return shot;
  }

  /** The objective being named at t, and how far it has faded in (0 to 1). */
  naming(t: number): { stop: IntroStop; index: number; alpha: number } | null {
    if (!this.motion || !this.path || t < introRules.title || t >= this.plan.dropAt) return null;
    const u = this.along(t),
      index = Math.round(u) - 1;
    const stop = this.plan.stops[index];
    if (!stop) return null;
    return { stop, index, alpha: clamp(1 - Math.abs(u - 1 - index) / 0.42, 0, 1) };
  }

  /** Seconds into the intro when the camera reaches stop `index`, or null. */
  reaches(index: number, home: IntroHome) {
    if (!this.motion || !this.flies) return null;
    if (!this.path) this.build(home);
    for (let t = 0; t < this.plan.dropAt; t += 0.05) if (this.along(t) >= index + 1) return t;
    return null;
  }

  /**
   * Night: where and when a star shell bursts over no man's land, as the
   * camera crosses between the enemy's objectives and the player's.
   */
  flare(home: IntroHome): { t: number; x: number; z: number } | null {
    const stops = this.plan.stops.filter((s) => !s.note);
    if (!this.plan.signature.flare || stops.length < 2) return null;
    const near = stops.findIndex((s) => s.side === "ours"),
      k = near > 0 ? near - 1 : Math.floor((stops.length - 1) / 2);
    const a = stops[k],
      b = stops[k + 1] ?? home.eye;
    const t = this.reaches(this.plan.stops.indexOf(a), home);
    // Up as the camera reaches the last enemy objective: it bursts as it crosses.
    return t === null ? null : { t: Math.max(introRules.title, t - 1.5), x: (a.x + b.x) / 2, z: (a.z + b.z) / 2 };
  }

  /** The point in the world a named objective's label sits on. */
  stopPoint(index: number): V3 | null {
    const l = this.path?.looks[index + 1];
    return l ? { x: l.x, y: l.y + 2.5, z: l.z } : null;
  }

  /** Whole seconds left on the count, during the drop; 0 otherwise. */
  count(t: number) {
    return t >= this.plan.dropAt && t < this.plan.length ? Math.ceil(this.plan.length - t) : 0;
  }
}

/**
 * Fort Vaux's plan, inked in over the title card: the rooms and passages as
 * a trench map would draw them, and the flags in your side's colours.
 */
export function fortPlanSVG(
  map: MapDefinition,
  sectors: readonly { id: string; name?: string; x: number; z: number; y?: number; owner: Team | null; home?: Team }[],
  team: Team,
) {
  const fort = map.fort;
  if (!fort) return "";
  const rects = [...fort.passages, fort.yard, ...fort.rooms];
  const x0 = Math.min(...rects.map((r) => r.x0)) - 4,
    x1 = Math.max(...rects.map((r) => r.x1)) + 4;
  const z0 = Math.min(...rects.map((r) => r.z0)) - 4,
    z1 = Math.max(...rects.map((r) => r.z1)) + 6;
  const rect = (r: { x0: number; x1: number; z0: number; z1: number }, cls: string, i: number) =>
    `<rect class="${cls}" style="--i:${i}" x="${r.x0}" y="${r.z0}" width="${r.x1 - r.x0}" height="${r.z1 - r.z0}" pathLength="100"/>`;
  const label = (x: number, y: number, text: string) => `<text class="plan-room" x="${x}" y="${y}">${escape(text.toUpperCase())}</text>`;
  // Flags on the roof and in the Cistern are named with their level.
  const names =
    fort.rooms
      .filter((r) => r.id !== "central")
      .map((r) => label((r.x0 + r.x1) / 2, r.z1 + 2.6, r.name))
      .join("") +
    sectors
      .flatMap((s) => {
        const level = fortLevel(s.y ?? fortLevels.gallery);
        const name = s.name ?? s.id;
        if (level === "gallery") return [];
        // A flag on the roof stands over a room with a name of its own: a line lower.
        return [level === "roof" ? label(s.x, s.z + 12.4, `${name} (roof)`) : label(s.x, s.z + 9.6, `${name} (below)`)];
      })
      .join("");
  const flags = sectors
    .map((s) => {
      const holder = s.owner ?? s.home ?? null,
        side = holder === null ? "open" : holder === team ? "ours" : "theirs";
      return `<g class="plan-flag ${side}" transform="translate(${s.x} ${s.z})"><circle r="2.6"/><text y="1">${escape(s.id)}</text></g>`;
    })
    .join("");
  return (
    `<svg class="intro-plan" viewBox="${x0} ${z0} ${x1 - x0} ${z1 - z0}" aria-hidden="true">` +
    rects.map((r, i) => rect(r, i < fort.passages.length ? "plan-passage" : "plan-room-wall", i)).join("") +
    names +
    flags +
    `</svg>`
  );
}

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** The title card's markup: place and date, the armies, the mode, the soldier. */
export function introTitleHTML(plan: IntroPlan, soldier?: { title: string; unit: string }) {
  const t = plan.title;
  return (
    `<div class="intro-place">${escape(t.place.toUpperCase())}</div>${t.date ? `<div class="intro-date">${escape(t.date.toUpperCase())}</div>` : ""}` +
    `<div class="intro-armies"><span class="ours">${escape(t.ours)}</span><i>against</i><span class="theirs">${escape(t.theirs)}</span></div>` +
    `<div class="intro-mode">${escape(t.mode)}</div>` +
    (soldier ? `<div class="intro-soldier"><b>${escape(soldier.title)}</b><span>${escape(soldier.unit)}</span></div>` : "")
  );
}
export const introText = escape;
