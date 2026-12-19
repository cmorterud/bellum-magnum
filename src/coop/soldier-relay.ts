// Soldiers by relevance (protocol 34): each player's snapshot carries the
// soldiers near them every tick and the far ones less often. A soldier left
// out of a snapshot is held: the page keeps its last copy and carries it on
// along its last velocity (ReceivedCopies.read) until the next one comes.
//
// Every player is sent the change since the copy they hold, which differs
// player by player. Each soldier's fields are kept for the last few
// snapshots, and each change is worked out and serialized once per gap, so
// 64 players cost a lookup per soldier each, not a diff.
import { compactNumber, type WireSoldier } from "./protocol";
import type { SoldierSnapshot } from "./soldier-snapshot";

export const relayRules = {
  // Within near a soldier goes every snapshot (30 Hz): near is where the
  // stand-ins take over from jointed soldiers (src/soldier-standins.ts).
  // Then every 3rd (10 Hz), and past far every 6th (5 Hz).
  near: 40,
  far: 100,
  midEvery: 3,
  farEvery: 6,
  // Seen down the sights in this cone (radians either side), any range: every snapshot.
  sights: 0.1,
  // Snapshots of each soldier's fields kept for players a few behind.
  kept: 8,
  // Metres moved in one snapshot that only a respawn or teleport covers.
  jump: 3,
};

/** Where a player looks from: their soldier, and whether they are aiming. */
export type Viewer = { x: number; z: number; yaw: number; aim: boolean };
/** A player's copies as last sent: each soldier's snapshot number. */
export type RelayView = { sent: Map<number, number>; everyTick?: boolean };

type Fields = Map<string, unknown>;
const compactValue = (value: unknown) =>
  typeof value === "number"
    ? compactNumber("", value)
    : value !== null && typeof value === "object"
      ? JSON.stringify(value, compactNumber)
      : value;
function fieldsOf(hot: WireSoldier): Fields {
  const fields: Fields = new Map();
  for (const [key, value] of Object.entries(hot)) if (value !== undefined && key !== "id") fields.set(key, compactValue(value));
  return fields;
}

/** Snapshots between sends of a soldier to a viewer: 1 is every snapshot. */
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
  // Each soldier's fields at each of the last kept snapshots, by snapshot number.
  private readonly history: Map<number, Fields>[] = [];
  // The tick of each snapshot in history.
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

  /** The next snapshot's soldiers: whole, and their hot fields as sent. */
  publish(poses: SoldierSnapshot[], hots: WireSoldier[], tick: number) {
    this.n++;
    this.ticks.push(tick);
    if (this.ticks.length > relayRules.kept) this.ticks.shift();
    this.poses = poses;
    this.hots = hots;
    this.changes.clear();
    for (const pose of poses) {
      const was = this.lastAt.get(pose.id);
      if (was && Math.hypot(pose.x - was.x, pose.z - was.z) > relayRules.jump) this.jumped.set(pose.id, this.n);
      this.lastAt.set(pose.id, { x: pose.x, z: pose.z });
    }
    const fields = new Map<number, Fields>();
    for (const hot of hots) fields.set(hot.id, fieldsOf(hot));
    this.history.push(fields);
    if (this.history.length > relayRules.kept) this.history.shift();
  }

  /** The tick of the last snapshot published. */
  get tick() {
    return this.ticks.at(-1) ?? -1;
  }

  /** A view that holds every soldier of this snapshot (it was sent them all whole). */
  holdsAll(view: RelayView) {
    view.sent.clear();
    for (const hot of this.hots) view.sent.set(hot.id, this.n);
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
      // Due on its turn (staggered by id), or once a full gap has passed.
      if (last !== undefined && (this.n + id) % every !== 0 && this.n - last < every && (this.jumped.get(id) ?? -1) <= last) continue;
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
  heldTicks(view: RelayView): Int32Array {
    let size = 0;
    for (const hot of this.hots) size = Math.max(size, hot.id + 1);
    const held = new Int32Array(size).fill(-1);
    for (const hot of this.hots) {
      const sent = view.sent.get(hot.id);
      const back = sent === undefined ? Infinity : this.n - sent;
      if (back < this.ticks.length) held[hot.id] = this.ticks[this.ticks.length - 1 - back];
    }
    return held;
  }

  // null: nothing to send (no change, standing still).
  private change(hot: WireSoldier, gap: number | undefined): string | null {
    const key = hot.id * 64 + (gap ?? 63);
    const cached = this.changes.get(key);
    if (cached !== undefined) return cached;
    const now = this.history.at(-1)!.get(hot.id)!,
      before = gap === undefined || gap > this.history.length - 1 ? undefined : this.history.at(-1 - gap)?.get(hot.id);
    let json: string | null;
    if (!before) {
      // A copy too old or none: the soldier whole, in place of whatever the page holds.
      json = JSON.stringify({ ...hot, "=": 1 }, compactNumber);
    } else {
      const change: Record<string, unknown> = { id: hot.id };
      let changed = false;
      for (const [field, value] of now)
        if (before.get(field) !== value) {
          change[field] = (hot as unknown as Record<string, unknown>)[field];
          changed = true;
        }
      const gone = [...before.keys()].filter((field) => !now.has(field));
      if (gone.length) change["-"] = gone;
      // A moving soldier with nothing new still goes, so the page stops carrying him on.
      json = changed || gone.length || hot.vx || hot.vz ? JSON.stringify(change, compactNumber) : null;
    }
    this.changes.set(key, json);
    return json;
  }
}
