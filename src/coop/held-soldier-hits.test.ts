import { expect, it } from "vitest";
import { CoopRoom } from "./room";
import { loadCoopBattle } from "./maps";
import { allCopies, battleSetup, encodeState, ReceivedCopies, type Snapshot } from "./protocol";
import { relayEvery } from "./soldier-relay";
import { idle } from "../command";
import { hitCentres, hitRadius } from "../crouch";
import { raySphere, type V3 } from "../engine/vec";
import { periscopeEye } from "../periscope";
import type { HitPose } from "../lag-compensation";
import type { SoldierSnapshot } from "./soldier-snapshot";

// Far soldiers reach a page 10 or 5 times a second and are carried on along
// their last velocity in between (src/coop/soldier-relay.ts). A man jinking
// left and right is drawn where his last copy was heading; a round must be
// judged there, where the shooter saw him.

const roundTrip = <T>(value: T): T => JSON.parse(encodeState(value as Snapshot)) as T;

// The page draws the battle 200 ms behind the server: a 120 ms round trip, a
// steady link's playout and an input tick. Six 30 Hz ticks.
const viewLag = 6;
const runSpeed = 5; // m/s
const jinkTicks = 9; // a change of direction every 0.3 s
const ranges = [50, 70, 90, 130, 180, 240];

function hits(eye: V3, at: V3, pose: HitPose | undefined) {
  if (!pose?.alive) return false;
  // On along the sight line well past the mark, as a round flies.
  const far = { x: eye.x + (at.x - eye.x) * 3, y: eye.y + (at.y - eye.y) * 3, z: eye.z + (at.z - eye.z) * 3 };
  return hitCentres(pose).some((centre) => raySphere(eye, far, centre, hitRadius(pose)) < 1);
}

it.each([1, 0.5] as const)(
  "judges shots at jinking far soldiers where the shooter's page drew them (step %s)",
  async (stepTicks) => {
    const setup = battleSetup("spring-offensive");
    const { map } = await loadCoopBattle(setup.map, setup.mode);
    const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, map, 0, stepTicks);
    const g = room.game;
    g.commandOverride = () => idle();
    const me = g.players[0];
    const enemies = g.players.filter((p) => p.team !== me.team && !g.humanPlayerIds.includes(p.id));
    // Everyone out of the way but six enemies spread round the shooter, none
    // where he looks (so none goes every tick for being down his sights).
    for (const p of g.players) if (p !== me) Object.assign(p, { x: me.x + 2000, z: me.z + 2000 });
    const runners = ranges.map((range, i) => {
      const bearing = me.yaw + 0.5 + i * 0.9;
      const p = enemies[i];
      Object.assign(p, { x: me.x + Math.sin(bearing) * range, z: me.z - Math.cos(bearing) * range, y: me.y, hp: 100 });
      return { p, across: { x: Math.cos(bearing), z: Math.sin(bearing) } };
    });
    const view = { sent: new Map<number, number>() },
      page = new ReceivedCopies(),
      drawn = new Map<number, SoldierSnapshot[]>();
    const tally = { mid: { shots: 0, old: 0, now: 0 }, far: { shots: 0, old: 0, now: 0 } };
    let worstGap = 0,
      worstHeld = 0;
    for (let i = 0; i < 300 / stepTicks; i++) {
      // They run on the whole ticks, as bots do.
      const running = Number.isInteger(g.tick + stepTicks);
      // Each runs across the shooter's view, turning back every 0.3 s.
      const sign = Math.floor(g.tick / jinkTicks) % 2 ? -1 : 1;
      for (const { p, across } of runners) {
        Object.assign(p, { vx: across.x * runSpeed * sign, vz: across.z * runSpeed * sign, hp: 100, protectedUntil: g.tick + 100 });
        if (!running) continue;
        p.x += p.vx / 30;
        p.z += p.vz / 30;
      }
      me.hp = 100;
      room.step(i * 33 * stepTicks);
      room.takeEvents();
      const { snapshot, wire } = room.publish();
      if (i === 0) room.holdsAll(view);
      const got = page.read(roundTrip(room.wireFor(wire, 0, view)), i === 0 ? roundTrip(allCopies(snapshot!)) : undefined);
      expect(got).toBeTruthy();
      drawn.set(g.tick, got!.players);
      const shotAt = g.tick - viewLag,
        onPage = drawn.get(shotAt),
        truth = g.hitHistory!.at(shotAt),
        seen = g.hitHistory!.seenBy(0, shotAt);
      if (!onPage || !truth || !seen || i < 20) continue;
      const eye = periscopeEye(me);
      for (const { p } of runners) {
        const target = onPage[p.id];
        expect(relayEvery({ x: me.x, z: me.z, yaw: me.yaw, aim: false }, target)).toBeGreaterThan(1);
        // The server judges the round where the page drew him.
        worstGap = Math.max(worstGap, Math.hypot(seen[p.id].x - target.x, seen[p.id].z - target.z));
        worstHeld = Math.max(worstHeld, Math.hypot(truth[p.id].x - target.x, truth[p.id].z - target.z));
        // Sights on the middle of the soldier as drawn.
        const centres = hitCentres(target as unknown as HitPose),
          mark = centres[Math.floor(centres.length / 2)];
        const band = Math.hypot(target.x - me.x, target.z - me.z) < 100 ? tally.mid : tally.far;
        band.shots++;
        if (hits(eye, mark, truth[p.id])) band.old++;
        if (hits(eye, mark, seen[p.id])) band.now++;
      }
    }
    const rate = (n: number, of: number) => `${((100 * n) / Math.max(1, of)).toFixed(1)}%`;
    console.log(
      `Jinking far soldiers, sights on the soldier as drawn. 40-100 m: ${rate(tally.mid.old, tally.mid.shots)} hit judged where he stood, ` +
        `${rate(tally.mid.now, tally.mid.shots)} as the page drew him (${tally.mid.shots} shots). Past 100 m: ${rate(tally.far.old, tally.far.shots)} -> ` +
        `${rate(tally.far.now, tally.far.shots)} (${tally.far.shots}). Drawn up to ${worstHeld.toFixed(2)} m from where he stood; judged within ${worstGap.toFixed(3)} m of the drawing.`,
    );
    // Where he stood is well off the drawing at times, and shots there missed.
    expect(worstHeld).toBeGreaterThan(1);
    expect(tally.far.old).toBeLessThan(tally.far.shots * 0.9);
    // Only the wire's rounding between the drawing and the judging.
    expect(worstGap).toBeLessThan(0.02);
    expect(tally.mid.now).toBe(tally.mid.shots);
    expect(tally.far.now).toBe(tally.far.shots);
  },
  60_000,
);
