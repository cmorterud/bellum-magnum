// Soldiers by relevance (protocol 34): each player's snapshot carries the
// soldiers near them every tick and the far ones less often. A soldier left
// out of a snapshot is held: the page keeps its last copy and carries it on
// along its last velocity (ReceivedCopies.read) until the next one comes.
//
// Every player is sent the change since the copy they hold, which differs
// player by player. Each soldier's fields are kept with the snapshot each last
// changed at, and each change is put together once per gap, so 64 players
// cost a lookup per soldier each, not a diff.
//
// A room stepping by half ticks (60 Hz) also publishes between whole ticks,
// when only its players have moved: those few go to the pages near them
// (publishHalf), and everyone else is held for half a tick like a far soldier.
import { compactCopy, compactJson, type SentObject } from "../net/delta";
import type { WireSoldier } from "./protocol";
import type { StepTicks } from "../engine/tick";
import type { SoldierSnapshot } from "./soldier-snapshot";

export const relayRules = {
  // Within near a soldier goes every tick (30 Hz, a player at 60): near is
  // where the stand-ins take over from jointed soldiers (src/soldier-standins.ts).
  // Then every 3rd (10 Hz), and past far every 6th (5 Hz).
  near: 40,
  far: 100,
  midEvery: 3,
  farEvery: 6,
  // Seen down the sights in this cone (radians either side), any range: every snapshot.
  sights: 0.1,
  // A player holding a copy older than this many ticks gets the soldier whole.
  kept: 8,
  // Metres moved in one snapshot that only a respawn or teleport covers.
  jump: 3,
};

/** Where a player looks from: their soldier, and whether they are aiming. */
export type Viewer = { x: number; z: number; yaw: number; aim: boolean };
/** A player's copies as last sent: each soldier's snapshot number, and his own soldier's private state (CoopRoom.localFor). */
export type RelayView = { sent: Map<number, number>; everyTick?: boolean; own?: SentObject };

// One field of a soldier: its value as sent, that as JSON after its name
// ("" once the field is gone), and the snapshot it last changed at.
type Field = { value: unknown; text: string; since: number };
type Kept = { first: number; fields: Map<string, Field> };

/** Ticks between sends of a soldier to a viewer: 1 is every tick, and every half tick he moves on. */
export function relayEvery(viewer: Viewer | undefined, soldier: SoldierSnapshot) {
  // Riders move with their vehicle, which goes every snapshot.
  if (!viewer || soldier.sidecar !== undefined || soldier.tank !== undefined || soldier.mountedGun !== undefined) return 1;
  const dx = soldier.x - viewer.x,
    dz = soldier.z - viewer.z,
    d = Math.hypot(dx, dz);
  if (d < relayRules.near) return 1;
  if (viewer.aim) {
    // Forward is (sin yaw, -cos yaw).
    const across = Math.abs(dx * -Math.cos(viewer.yaw) - dz * Math.sin(viewer.yaw)),
      along = dx * Math.sin(viewer.yaw) - dz * Math.cos(viewer.yaw);
    if (along > 0 && across < along * Math.tan(relayRules.sights)) return 1;
  }
  return d < relayRules.far ? relayRules.midEvery : relayRules.farEvery;
}

export class SoldierRelay {
  private n = 0;
  // Whole ticks published: the slower sends take their turns by these.
  private wholes = 0;
  // Snapshots kept, and how many make a tick.
  private readonly perTick: number;
  private readonly kept: number;
  // On a half tick, the soldiers it carries; undefined on a whole one.
  private moved?: ReadonlySet<number>;
  // Each soldier's fields as of the last snapshot, and when each last changed:
  // the change since any earlier copy is the fields newer than it.
  private readonly soldiers = new Map<number, Kept>();
  // The tick of each of the last kept snapshots.
  private readonly ticks: number[] = [];
  private poses: SoldierSnapshot[] = [];
  private hots: WireSoldier[] = [];
  // This snapshot's change for a soldier from a gap back, serialized.
  private readonly changes = new Map<number, string | null>();
  // Where each soldier stood last snapshot, and the snapshot each last jumped
  // (a respawn, a teleport): a held copy can't be carried on to there, so a
  // jump goes to every viewer at once, however far.
  private readonly lastAt = new Map<number, { x: number; z: number }>();
  private readonly jumped = new Map<number, number>();

  constructor(stepTicks: StepTicks = 1) {
    this.perTick = 1 / stepTicks;
    this.kept = relayRules.kept * this.perTick;
  }

  /** The next snapshot's soldiers: whole, and their hot fields as sent. */
  publish(poses: SoldierSnapshot[], hots: WireSoldier[], tick: number) {
    this.wholes++;
    this.moved = undefined;
    this.add(poses, hots, tick);
    if (this.soldiers.size > hots.length) {
      const ids = new Set(hots.map((hot) => hot.id));
      for (const id of this.soldiers.keys()) if (!ids.has(id)) this.soldiers.delete(id);
    }
  }

  /** The soldiers who moved on a half tick; everyone else is as last published, and held. */
  publishHalf(poses: SoldierSnapshot[], hots: WireSoldier[], tick: number) {
    this.moved = new Set(hots.map((hot) => hot.id));
    this.add(poses, hots, tick);
  }

  private add(poses: SoldierSnapshot[], hots: WireSoldier[], tick: number) {
    this.n++;
    this.ticks.push(tick);
    if (this.ticks.length > this.kept) this.ticks.shift();
    this.poses = poses;
    this.hots = hots;
    this.changes.clear();
    for (const pose of poses) {
      const was = this.lastAt.get(pose.id);
      if (was && Math.hypot(pose.x - was.x, pose.z - was.z) > relayRules.jump) this.jumped.set(pose.id, this.n);
      this.lastAt.set(pose.id, { x: pose.x, z: pose.z });
    }
    for (const hot of hots) this.keep(hot);
  }

  private keep(hot: WireSoldier) {
    let kept = this.soldiers.get(hot.id);
    if (!kept) this.soldiers.set(hot.id, (kept = { first: this.n, fields: new Map() }));
    const { fields } = kept,
      values = hot as unknown as Record<string, unknown>;
    for (const key in values) {
      const value = values[key];
      if (value === undefined || key === "id") continue;
      const sent =
        value !== null && typeof value === "object" ? compactJson(value) : typeof value === "number" ? compactCopy(value) : value;
      const field = fields.get(key);
      if (field?.text && field.value === sent) continue;
      const text = `"${key}":${typeof value === "object" ? sent : JSON.stringify(sent)}`;
      if (field) {
        field.value = sent;
        field.text = text;
        field.since = this.n;
      } else fields.set(key, { value: sent, text, since: this.n });
    }
    for (const [key, field] of fields)
      if (field.text && values[key] === undefined) {
        field.text = "";
        field.value = undefined;
        field.since = this.n;
      }
  }

  /** The tick of the last snapshot published. */
  get tick() {
    return this.ticks.at(-1) ?? -1;
  }

  /** A view that holds every soldier of this snapshot (it was sent them all whole). */
  holdsAll(view: RelayView) {
    view.sent.clear();
    for (const id of this.soldiers.keys()) view.sent.set(id, this.n);
    // His own soldier goes whole with it.
    view.own = undefined;
  }

  /**
   * The soldiers due to this viewer, as the inside of a JSON list: each the
   * change since the copy the view holds. Soldiers left out are held.
   */
  json(view: RelayView, viewer: Viewer | undefined): string {
    const out: string[] = [];
    for (let i = 0; i < this.hots.length; i++) {
      const hot = this.hots[i],
        id = hot.id,
        last = view.sent.get(id);
      const every = relayEvery(viewer, this.poses[i]);
      // Due on its turn (staggered by id), or once a full gap has passed. A half tick is no far soldier's turn.
      const due = this.moved ? every === 1 : (this.wholes + id) % every === 0 || this.n - (last ?? 0) >= every * this.perTick;
      if (last !== undefined && !due && (this.jumped.get(id) ?? -1) <= last) continue;
      const change = this.change(hot, last === undefined ? undefined : this.n - last);
      view.sent.set(id, this.n);
      if (change !== null) out.push(change);
    }
    return out.join(",");
  }

  /**
   * After json: the tick of the copy of each soldier (by id) the view's page
   * now holds, -1 where that copy is older than the snapshots kept. The room
   * judges that player's rounds against these (HitHistory.pageHeld).
   */
  heldTicks(view: RelayView): Float64Array {
    let size = 0;
    for (const id of view.sent.keys()) size = Math.max(size, id + 1);
    const held = new Float64Array(size).fill(-1);
    for (const id of this.soldiers.keys()) {
      const sent = view.sent.get(id);
      const back = sent === undefined ? Infinity : this.n - sent;
      if (back < this.ticks.length) held[id] = this.ticks[this.ticks.length - 1 - back];
    }
    return held;
  }

  // null: nothing to send (no change, standing still).
  private change(hot: WireSoldier, gap: number | undefined): string | null {
    const key = hot.id * 64 + (gap ?? 63);
    const cached = this.changes.get(key);
    if (cached !== undefined) return cached;
    const { first, fields } = this.soldiers.get(hot.id)!;
    // Too old a copy, or none: the soldier whole, in place of whatever the page holds.
    const whole = gap === undefined || gap >= this.kept || this.n - gap < first,
      since = whole ? -1 : this.n - gap;
    let json: string | null = '{"id":' + hot.id,
      changed = whole;
    const gone: string[] = [];
    for (const [field, { text, since: at }] of fields) {
      if (at <= since) continue;
      if (text) json += "," + text;
      else if (!whole) gone.push(field);
      changed = true;
    }
    if (gone.length) json += ',"-":' + JSON.stringify(gone);
    // A moving soldier with nothing new still goes, so the page stops carrying him on.
    json = changed || hot.vx || hot.vz ? json + (whole ? ',"=":1}' : "}") : null;
    this.changes.set(key, json);
    return json;
  }
}
