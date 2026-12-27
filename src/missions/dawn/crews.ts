// The players' own machines in the Dawn Patrol: one, or two when more than two
// play. Each is taken over from the squadron, flown, lost and replaced here,
// and given back to it when nobody is left to play in it.
import { landHeight } from "../../flight/land";
import { heading } from "../../flight/model";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import { finish } from "../flow";
import type { FlightCrew, MissionState, Plane } from "../types";
import { advance, burst, flying, newPlane, news, safeAim } from "./planes";
import { patrolRules as R } from "./rules";
import { rideRails } from "./squadron";
import { crewPlanes, flyingCrews, foes, planeOf } from "./state";

/** A machine as it leaves the sheds, and nobody in it yet. */
const whole = () => ({
  hp: 100,
  rounds: R.vickers.rounds,
  bombs: R.bombs,
  firedAt: -100,
  bombAt: 0,
  mending: 0,
  drift: { side: 0, up: 0 },
  steady: 0,
  archieAt: 0,
  auto: {},
});
/** The second of them has more to do, and one more machine to do it with. */
function reinforce(g: Game, m: MissionState) {
  if (m.air!.crews.length < 2 || m.tally.reinforced) return;
  m.tally.reinforced = 1;
  m.air!.spares += R.pair.spares;
}
/** Another crew of players: they take over one of the squadron's machines where it is. */
export function newCrew(g: Game, m: MissionState): FlightCrew {
  const a = m.air!,
    id = crewPlanes.find((n) => !a.crews.some((c) => c.id === n))!,
    p = m.planes!.find((q) => q.id === id && q.side === "friends" && q.down === undefined),
    c: FlightCrew = { id, pilot: -1, gunner: -1, speed: 0, throttle: 0, ground: false, aim: { yaw: 0, pitch: 0 }, ...whole() };
  a.crews.push(c);
  a.crews.sort((x, y) => x.id - y.id);
  reinforce(g, m);
  if (!p) {
    fresh(g, m, c);
    return c;
  }
  const t = m.tally;
  c.speed = t[`speed${id}`] ?? 0;
  c.ground = !t[`up${id}`];
  c.throttle = a.rails ? 0 : 0.85;
  c.aim = { yaw: p.yaw, pitch: 0 };
  p.side = "ours";
  p.hp = 100;
  for (const key of ["speed", "up"]) delete t[`${key}${id}`];
  for (const q of foes(m))
    if (q.prey === id) {
      q.prey = q.onTail = undefined;
      t[`for${q.id}`] = id;
    }
  return c;
}
/** The last player has left her: the squadron flies her on, if there is anything to fly. */
export function disband(g: Game, m: MissionState, c: FlightCrew) {
  const a = m.air!,
    p = planeOf(m, c);
  a.crews = a.crews.filter((q) => q !== c);
  if (p && c.lostAt === undefined) {
    p.side = "friends";
    p.hp = R.mateHp;
    m.tally[`speed${p.id}`] = c.speed;
    if (!c.ground) m.tally[`up${p.id}`] = 1;
  } else m.planes = m.planes!.filter((q) => q !== p);
  // Whoever is left had nothing to fly but the sight of them.
  for (const q of a.crews) if (q.out && !flyingCrews(m).length) fresh(g, m, q);
}
/** A new machine, already up and on its way to where the others are. */
export function fresh(g: Game, m: MissionState, c: FlightCrew) {
  const other = flyingCrews(m).find((q) => q.c !== c && !q.c.ground && q.own.y > 150)?.own,
    z = (planeOf(m, c)?.z ?? other?.z ?? 0) * 0.4,
    n = other && heading({ yaw: other.yaw, pitch: 0 }),
    at = other
      ? { x: other.x - n!.x * 180, y: other.y + 40, z: other.z - n!.z * 180, yaw: other.yaw }
      : m.stage === "home"
        ? { x: 420, y: 330, z: 0, yaw: -Math.PI / 2 }
        : m.stage === "melee"
          ? { x: -260, y: 380, z, yaw: Math.PI / 2 }
          : { x: -420, y: 300, z, yaw: Math.PI / 2 };
  const { pilot, gunner, id, archieAt } = c;
  for (const key of Object.keys(c) as (keyof FlightCrew)[]) delete c[key];
  Object.assign(c, { id, pilot, gunner, speed: 44, throttle: 0.85, ground: false, aim: { yaw: at.yaw, pitch: 0 }, ...whole(), archieAt });
  m.planes = [newPlane(id, "ours", "brisfit", at, 100, g.tick), ...m.planes!.filter((q) => q.id !== id)].sort(
    (p, q) => Number(q.side === "ours") - Number(p.side === "ours") || p.id - q.id,
  );
}
/** She is down. Another machine, if there is one, takes it up from here. */
export function lose(g: Game, m: MissionState, c: FlightCrew, own: Plane, how: "hit" | "crash") {
  if (c.lostAt !== undefined) return;
  c.lostAt = g.tick;
  c.hp = 0;
  c.leak = c.fire = undefined;
  if (how === "hit") burst(g, "plane", own);
  news(g, "lost", m.air!.spares, c);
}
/** Down and turning on herself; and what becomes of her crew. */
function fallsWith(g: Game, m: MissionState, c: FlightCrew, own: Plane) {
  const a = m.air!;
  if (!c.wreck) {
    const f = flying(own, c.speed, 0.1);
    const met = advance(own, f, { yaw: own.yaw + 0.9, pitch: -0.75 }, "brisfit", g.tick);
    c.speed = f.speed;
    if (met || own.y < landHeight(own.x, own.z) + 2) {
      c.wreck = true;
      burst(g, "crash", own);
      own.vx = own.vy = own.vz = own.turn = own.nod = own.lean = 0;
    }
  } else own.at = g.tick;
  if (m.result || !((c.wreck && g.tick - c.lostAt! > 75) || g.tick - c.lostAt! > 200)) return;
  const others = a.crews.filter((q) => q !== c && !q.out);
  if (a.spares > 0 && !others.some((q) => q.safe)) {
    a.spares--;
    fresh(g, m, c);
    news(g, "back", a.spares, c);
  } else if (!others.length) finish(g, m, "failed", "You have no planes left");
  else {
    // The other crew holds on without them till somebody brings another machine up.
    c.out = g.tick + onDifficulty(g, R.pair.away) * 30;
    m.planes = m.planes!.filter((q) => q !== own);
    news(g, "sitOut", undefined, c);
  }
}
/** Whoever was left without a machine is back after a while, or with the next job begun, if the other crew is still up. */
export function regroup(g: Game, m: MissionState, begun = false) {
  for (const c of m.air!.crews) {
    if (!c.out || (!begun && (g.tick < c.out || flyingCrews(m).every((q) => q.c.safe)))) continue;
    fresh(g, m, c);
    news(g, "back", m.air!.spares, c);
  }
}
/** One of the players' machines a tick on: falling, in her place in the squadron, or as her pilot asks. */
export function flyCrew(g: Game, m: MissionState, c: FlightCrew) {
  const own = planeOf(m, c);
  if (!own) return;
  if (c.lostAt !== undefined) fallsWith(g, m, c, own);
  else if (m.air!.rails) rideRails(g, m, c, own);
  else {
    const f = flying(own, c.speed, c.safe ? 0 : c.throttle, c.ground),
      met = advance(own, f, safeAim(own, c, c.aim), "brisfit", g.tick);
    c.speed = f.speed;
    c.ground = !!f.ground;
    if (met && !m.result) lose(g, m, c, own, "crash");
  }
  own.hp = c.hp;
}
/** What the holed tank and the enemy have left of her. */
export function wear(g: Game, m: MissionState) {
  for (const { c, own } of flyingCrews(m)) {
    if (c.leak !== undefined) c.hp = Math.max(0, c.hp - R.leaks / 30);
    if (c.hp <= 0) lose(g, m, c, own, "hit");
    if (c.swap && g.tick - c.swap.at > R.swapTicks) c.swap = undefined;
    if (c.mark && !foes(m).some((q) => q.id === c.mark!.id && g.tick - c.mark!.at < R.marked)) c.mark = undefined;
  }
}
