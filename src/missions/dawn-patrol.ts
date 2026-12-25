// Dawn Patrol: two players in one Bristol Fighter. One flies her and has the
// gun that fires forward; the other stands behind him with a Lewis on its ring,
// drops the bombs and mends what is shot away. Off the grass, over the lines,
// three balloons to burn, an ammunition train to blow up, and home again with
// the enemy's best man behind them. A player alone flies with a scripted
// observer, and can change seats with him. The flying is src/flight/model.ts.
import { angleDelta, turnToward } from "../awareness";
import { idle, type Command } from "../command";
import type { V3 } from "../engine/vec";
import { aerodrome, airGuns, airspace, balloonSites, landHeight, onAerodrome, railhead, trainCars } from "../flight/land";
import { ringMuzzle } from "../flight/ring-gun";
import { fly, handling, heading, toward, type AeroplaneKind, type Flying } from "../flight/model";
import type { Projectile, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { weaponProfile } from "../weapons";
import { onDifficulty, placeAt, sendAway } from "./crew";
import { finish, open } from "./flow";
import type { AirState, MissionGoal, MissionPlan, MissionScript, MissionState, Plane } from "./types";

export const patrolRules = {
  // The seats, from the middle of the machine: the pilot under the wing, the observer behind him with his back to him.
  pilot: { back: 0.55, up: -0.62 },
  gunner: { back: 1.55, up: -0.55 },
  muzzle: 420,
  reach: 520,
  // The pilot's Vickers, through the propeller.
  vickers: { every: 3, rounds: 600, damage: 7, spread: 0.004 },
  // The Lewis on its ring: every round where the sights are, but for the shake of the machine.
  lewis: { damage: 9, reserve: 1100, spread: 0.005 },
  bombs: 10,
  bombEvery: 14,
  bombReach: 17,
  balloonHp: 100,
  // How near the middle of a balloon, or of a machine, a round has to pass.
  balloonSize: 6.2,
  planeSize: 2.7,
  // The balloon's height, and what its crew can haul her down to once they know she is wanted, and how fast.
  balloonUp: 250,
  balloonLow: 95,
  winch: { recruit: 0.8, regular: 1.6, veteran: 2.4 },
  spares: { recruit: 3, regular: 2, veteran: 1 },
  scoutHp: { recruit: 45, regular: 60, veteran: 75 },
  aceHp: { recruit: 120, regular: 160, veteran: 170 },
  // The best man they have beside the rest: his rounds, and how long he is away between his passes.
  aceRound: 1,
  aceRest: 1,
  // Scouts that come after the first balloon, and how many are left to fight before the train.
  scouts: { recruit: 1, regular: 2, veteran: 3 },
  // What one round takes, how true they shoot, and how long they stay away between passes.
  // Veteran sends more of them and is short of spare machines, so a round of theirs takes less.
  foeRound: { recruit: 1.4, regular: 1.9, veteran: 0.65 },
  foeSpread: { recruit: 0.034, regular: 0.026, veteran: 0.028 },
  // How hard they turn beside what their machine can do, and how much faster than she is they come when they have dropped behind.
  foeTurns: { recruit: 0.88, regular: 0.97, veteran: 1.03 },
  foeGain: { recruit: 14, regular: 18, veteran: 22 },
  foeRest: { recruit: 9 * 30, regular: 6.5 * 30, veteran: 8 * 30 },
  gunRound: { recruit: 1, regular: 1.5, veteran: 0.8 },
  archie: { recruit: 3 * 30, regular: 2.2 * 30, veteran: 1.6 * 30 },
  // A holed tank costs her this much a second till it is plugged, which takes this long with nobody on the gun.
  leaks: 0.9,
  plugTicks: 3.5 * 30,
  // Out of trouble the observer can put right what he can reach, so many a second, no further than this.
  mends: 5,
  mended: 75,
  fuelSeconds: { recruit: 900, regular: 780, veteran: 690 },
  swapTicks: 4 * 30,
};
const R = patrolRules;

const plan: MissionPlan = {
  id: "dawn-patrol",
  team: "blue",
  seats: 2,
  crew: 1,
  start: [0, 1].map((i) => ({ x: aerodrome.start.x - i, y: aerodrome.y, z: aerodrome.start.z, yaw: aerodrome.start.yaw })),
  seconds: 17 * 60,
};

const goal = (m: MissionState, id: string) => m.goals.find((q) => q.id === id)!;
const ours = (m: MissionState) => m.planes!.find((p) => p.side === "ours")!;
export const foes = (m: Pick<MissionState, "planes">) => (m.planes ?? []).filter((p) => p.side === "theirs" && p.down === undefined);
const apart = (a: V3, b: V3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z);
const flat = (a: { x: number; z: number }, b: { x: number; z: number }) => Math.hypot(a.x - b.x, a.z - b.z);
export const balloonsUp = (a: AirState) => a.balloons.filter((b) => b.burnt === undefined);
export const wagonsLeft = (a: AirState) => a.train.filter((hp) => hp > 0).length;

/** A round in flight that passed within `size` of a place since the last tick, wherever it is going. */
function struck(b: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, at: V3, size: number) {
  const x = b.vx / 30,
    y = b.vy / 30,
    z = b.vz / 30,
    l = x * x + y * y + z * z || 1;
  const dx = at.x - b.x,
    dy = at.y - b.y,
    dz = at.z - b.z,
    u = Math.max(-1, Math.min(0, (dx * x + dy * y + dz * z) / l));
  return Math.hypot(dx - x * u, dy - y * u, dz - z * u) < size;
}
// ---- What a player's screen showed -------------------------------------------
// A co-op player aims at machines drawn from a moment ago, out of a machine that
// has flown on since: seven metres at a fifth of a second. So the mission keeps
// where they all were for the last half second, and a player's round is judged
// from where his own machine was on his screen, against the enemy as his screen
// had them, all the way along its flight (as src/lag-compensation.ts does on the ground).
type Way = Pick<Plane, "id" | "x" | "y" | "z" | "vx" | "vy" | "vz" | "yaw" | "pitch" | "roll" | "turn">;
type Shown = { tick: number; planes: Way[] };
const pictures = new WeakMap<MissionState, Shown[]>();
const sights = new WeakMap<Projectile, { lag: number; dx: number; dy: number; dz: number }>();
const keptPictures = 20;
function keepPicture(m: MissionState, tick: number) {
  let kept = pictures.get(m);
  if (!kept) pictures.set(m, (kept = []));
  kept.push({
    tick,
    planes: m.planes!.map(({ id, x, y, z, vx, vy, vz, yaw, pitch, roll, turn }) => ({ id, x, y, z, vx, vy, vz, yaw, pitch, roll, turn })),
  });
  if (kept.length > keptPictures) kept.shift();
}
/** A machine as it stood at `tick`, between ticks too, or a tick on from the last one kept. */
function shownAt(m: MissionState, now: Way, tick: number): Way {
  const kept = pictures.get(m) ?? [],
    then = kept.find((q) => q.tick >= tick) ?? kept.at(-1),
    was = then?.planes.find((q) => q.id === now.id);
  if (!then || !was) return now;
  const on = Math.max(-1, Math.min(1, tick - then.tick));
  return { ...was, x: was.x + was.vx * on, y: was.y + was.vy * on, z: was.z + was.vz * on, yaw: was.yaw + was.turn * on };
}
/** Where to shoot so that a round and what it is meant for meet. */
export function lead(from: V3, own: { vx: number; vy: number; vz: number }, to: V3 & { vx: number; vy: number; vz: number }): V3 {
  let t = apart(from, to) / R.muzzle;
  let at = { x: to.x, y: to.y, z: to.z };
  for (let i = 0; i < 2; i++) {
    // Rounds carry the way of the machine that fires them.
    at = { x: to.x + (to.vx - own.vx) * 30 * t, y: to.y + (to.vy - own.vy) * 30 * t, z: to.z + (to.vz - own.vz) * 30 * t };
    t = apart(from, at) / R.muzzle;
  }
  return at;
}
function shoot(
  g: Game,
  from: V3,
  way: { yaw: number; pitch: number },
  spread: number,
  carried: Pick<Plane, "vx" | "vy" | "vz"> | undefined,
  damage: number,
  actor: number,
  weaponId = actor < 0 ? "Machine gun fire" : "Vickers",
) {
  const n = heading({ yaw: way.yaw + (g.random() + g.random() - 1) * spread, pitch: way.pitch + (g.random() + g.random() - 1) * spread }),
    v = {
      vx: n.x * R.muzzle + (carried ? carried.vx * 30 : 0),
      vy: n.y * R.muzzle + (carried ? carried.vy * 30 : 0),
      vz: n.z * R.muzzle + (carried ? carried.vz * 30 : 0),
    };
  const round: Projectile = {
    origin: { ...from },
    weapon: "machineGun",
    weaponId,
    id: ++g.projectileSequence,
    damage,
    actor,
    team: actor < 0 ? "red" : "blue",
    ...from,
    ...v,
    remaining: R.reach,
    bornAt: g.tick,
  };
  g.projectiles.push(round);
  return round;
}
/** One of the crew's own guns: fired from where she is now, judged from where his screen had her. */
function crewShot(
  g: Game,
  m: MissionState,
  p: Soldier,
  own: Plane,
  gun: { damage: number; spread: number; weaponId: string },
  lay: (seen: Way) => { from: V3; way: { yaw: number; pitch: number } },
) {
  const lag = g.viewLag.get(p.id) ?? 0,
    seen = shownAt(m, own, g.tick - lag),
    { from, way } = lay(seen),
    // She has yet to fly this tick; by the time the round is seen she will have.
    at = { x: own.x + own.vx, y: own.y + own.vy, z: own.z + own.vz };
  const round = shoot(g, { x: at.x + from.x, y: at.y + from.y, z: at.z + from.z }, way, gun.spread, seen, gun.damage, p.id, gun.weaponId);
  if (lag) sights.set(round, { lag, dx: seen.x - at.x, dy: seen.y - at.y, dz: seen.z - at.z });
  p.lastShotAt = g.tick;
  return round;
}
const burst = (g: Game, kind: "archie" | "hit" | "bomb" | "wagon" | "crash" | "balloon" | "plane", at: V3) =>
  g.emit({ type: "mission", phase: "burst", kind, at: { x: at.x, y: at.y, z: at.z } });

function newPlane(id: number, side: Plane["side"], kind: AeroplaneKind, at: V3 & { yaw: number }, hp: number, tick: number): Plane {
  return {
    id,
    side,
    kind,
    x: at.x,
    y: at.y,
    z: at.z,
    yaw: at.yaw,
    pitch: 0,
    roll: 0,
    vx: 0,
    vy: 0,
    vz: 0,
    turn: 0,
    nod: 0,
    lean: 0,
    at: tick,
    hp,
  };
}
/** Flies one of the mission's machines a tick on, and notes how it moved so that a screen can draw it in between. */
function advance(
  p: Plane,
  f: Flying,
  aim: { yaw: number; pitch: number },
  kind: AeroplaneKind,
  tick: number,
  as: Partial<(typeof handling)[AeroplaneKind]> = {},
) {
  const was = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, roll: p.roll };
  const met = fly(f, aim, { ...handling[kind], ...as }, landHeight(f.x, f.z), 1 / 30);
  Object.assign(p, { x: f.x, y: f.y, z: f.z, yaw: f.yaw, pitch: f.pitch, roll: f.roll });
  p.vx = p.x - was.x;
  p.vy = p.y - was.y;
  p.vz = p.z - was.z;
  p.turn = angleDelta(was.yaw, p.yaw);
  p.nod = p.pitch - was.pitch;
  p.lean = p.roll - was.roll;
  p.at = tick;
  return met;
}
const flying = (p: Plane, speed: number, throttle: number, ground = false): Flying => ({
  x: p.x,
  y: p.y,
  z: p.z,
  yaw: p.yaw,
  pitch: p.pitch,
  roll: p.roll,
  speed,
  throttle,
  ground,
});

// What the pilot asks of her, kept inside the air there is: out of the ground, under the cloud, and over the front.
export function safeAim(p: Plane, a: Pick<AirState, "speed" | "throttle" | "ground">, aim: { yaw: number; pitch: number }) {
  const out = { ...aim };
  if (a.ground) return out;
  // With the engine well back he means to land; otherwise she won't be flown into the ground.
  if (a.throttle > 0.35) {
    const ahead = Math.max(
        landHeight(p.x, p.z),
        landHeight(p.x + p.vx * 60, p.z + p.vz * 60),
        landHeight(p.x + p.vx * 110, p.z + p.vz * 110),
      ),
      room = p.y - ahead - 9;
    out.pitch = Math.max(out.pitch, Math.min(0.5, -room / Math.max(30, a.speed * 1.35)));
  }
  const over = p.y - airspace.ceiling;
  if (over > -60) out.pitch = Math.min(out.pitch, Math.max(-0.2, -over / 160));
  if (Math.abs(p.x) > airspace.x || Math.abs(p.z) > airspace.z) out.yaw = Math.atan2(-p.x, p.z);
  return out;
}

// Who sits where. One player has the scripted man with him; a second takes the empty seat.
function seats(g: Game, m: MissionState) {
  const a = m.air!,
    humans = g.humanPlayerIds.filter((id) => g.players[id] && g.players[id].hp > 0);
  if (!humans.length) return;
  if (humans.length === 1 && m.partner === undefined) {
    const spare = g.players.find((p) => p.team === plan.team && !g.humanPlayerIds.includes(p.id));
    if (spare) {
      m.partner = spare.id;
      placeAt(g, spare, plan.start[1]);
    }
  } else if (humans.length > 1 && m.partner !== undefined) {
    const p = g.players[m.partner];
    m.partner = undefined;
    if (!g.humanPlayerIds.includes(p.id)) sendAway(p);
  }
  const crew = m.partner === undefined ? humans : [...humans, m.partner];
  if (!crew.includes(a.pilot) || !crew.includes(a.gunner) || a.pilot === a.gunner) {
    // They take turns at the stick from go to go.
    const first = crew.includes(a.pilot) ? crew.indexOf(a.pilot) : humans.length > 1 ? (m.attempt ?? 0) % 2 : 0;
    a.pilot = crew[first];
    a.gunner = crew.find((id) => id !== a.pilot) ?? a.pilot;
  }
  for (const id of crew) {
    const p = g.players[id];
    if (p.aloft && p.loadout === "support") continue;
    g.selectLoadout(p, "support");
    placeAt(g, p, plan.start[0]);
    p.aloft = true;
    p.reserve = R.lewis.reserve;
  }
}
function changeSeats(g: Game, m: MissionState) {
  const a = m.air!;
  [a.pilot, a.gunner] = [a.gunner, a.pilot];
  a.swap = undefined;
  g.emit({ type: "mission", phase: "air", news: "seats" });
}

// ---- The enemy -------------------------------------------------------------

function callScouts(g: Game, m: MissionState, n: number, kind: "albatros" | "triplane" = "albatros") {
  const own = ours(m);
  for (let i = 0; i < n; i++) {
    const id = ++m.tally.planes,
      off = own.yaw + Math.PI * (0.75 + 0.5 * (n > 1 ? i / (n - 1) : 0.5));
    const at = {
      x: own.x + Math.sin(off) * 520,
      z: own.z - Math.cos(off) * 520,
      y: Math.min(airspace.ceiling - 30, own.y + 90 + i * 22),
      yaw: 0,
    };
    at.yaw = toward(at, own).yaw;
    m.planes!.push(newPlane(id, "theirs", kind, at, onDifficulty(g, kind === "triplane" ? R.aceHp : R.scoutHp), g.tick));
    m.tally[`speed${id}`] = 45;
    m.tally[`rest${id}`] = g.tick;
  }
  g.emit({ type: "mission", phase: "air", news: kind === "triplane" ? "ace" : "scouts", count: n });
}
// A scout comes in on her tail from above, shoots while his nose is on her, breaks off underneath and climbs away for another go.
function flyFoes(g: Game, m: MissionState, own: Plane) {
  const t = m.tally,
    a = m.air!;
  for (const p of [...m.planes!]) {
    if (p.side !== "theirs") continue;
    const s = `speed${p.id}`,
      f = flying(p, t[s] ?? 45, 1);
    if (p.down !== undefined) {
      f.throttle = 0.2;
      f.roll += 0.05;
      const met = advance(p, f, { yaw: p.yaw + 1.2, pitch: -0.9 }, p.kind!, g.tick);
      if (met || p.y < landHeight(p.x, p.z) + 3) {
        burst(g, "crash", p);
        m.planes = m.planes!.filter((q) => q !== p);
      }
      continue;
    }
    const d = apart(p, own),
      resting = g.tick < (t[`rest${p.id}`] ?? 0);
    let aim: { yaw: number; pitch: number };
    if (resting) {
      // Away and up, to one side or the other.
      const side = (p.id % 2 ? 1 : -1) * 0.9,
        away = toward(own, p);
      // Far enough off he keeps her company, waiting for his next go, rather than flying out of the fight.
      aim = {
        yaw: d > 260 ? own.yaw - side * 0.3 : away.yaw + side * Math.min(1, 200 / Math.max(80, d)),
        pitch: p.y < own.y + 60 ? 0.3 : 0,
      };
    } else {
      const n = heading(own),
        far = Math.min(90, d * 0.3),
        tail = d > 190 ? { x: own.x - n.x * far, y: own.y + 14, z: own.z - n.z * far } : lead(p, p, own);
      aim = toward(p, tail);
      // Too close: he breaks off before he flies into her.
      if (d < 34)
        t[`rest${p.id}`] = g.tick + onDifficulty(g, R.foeRest) * (0.8 + g.random() * 0.5) * (p.kind === "triplane" ? R.aceRest : 1);
    }
    const floor = landHeight(p.x, p.z) + 45;
    if (p.y < floor) aim.pitch = Math.max(aim.pitch, 0.35);
    if (p.y > airspace.ceiling) aim.pitch = Math.min(aim.pitch, -0.1);
    // Nobody is outrun: the further behind, the harder he comes after her.
    const h = handling[p.kind!],
      behind = Math.max(0, Math.min(1, (d - 130) / 200)),
      top = Math.max(h.top * onDifficulty(g, R.foeTurns), behind ? a.speed + onDifficulty(g, R.foeGain) * behind : 0);
    advance(p, f, aim, p.kind!, g.tick, { top, pull: h.pull * (1 + behind), turns: h.turns * onDifficulty(g, R.foeTurns) });
    // He throttles back behind her rather than running past.
    t[s] = !resting && d < 110 ? Math.max(a.speed + 5, f.speed - 0.5) : f.speed;
    const way = toward(p, lead(p, p, own)),
      off = Math.hypot(angleDelta(p.yaw, way.yaw), way.pitch - p.pitch);
    if (!resting && d < 210 && off < 0.11 && (g.tick + p.id * 11) % 50 < 32 && g.tick % 4 === 0)
      shoot(g, p, way, onDifficulty(g, R.foeSpread), p, onDifficulty(g, R.foeRound) * (p.kind === "triplane" ? R.aceRound : 1), -1);
  }
}
// From the ground: Archie bursting round her when she is high, machine guns when she is low.
function groundFire(g: Game, m: MissionState, own: Plane) {
  const a = m.air!,
    t = m.tally;
  const over = own.x > 60 && !a.ground;
  // The longer she holds one course the better they have her range.
  t.steady =
    Math.abs(own.turn) < 0.006 && Math.abs(own.nod ?? 0) < 0.006 ? Math.min(1, t.steady + 1 / 300) : Math.max(0, t.steady - 1 / 60);
  if (over && own.y > 90 && g.tick >= t.archieAt) {
    t.archieAt = g.tick + Math.round(onDifficulty(g, R.archie) * (0.5 + g.random()));
    const wide = 58 - 40 * t.steady,
      at = {
        x: own.x + own.vx * 8 + (g.random() - 0.5) * wide * 1.6,
        y: own.y + own.vy * 8 + (g.random() - 0.5) * wide,
        z: own.z + own.vz * 8 + (g.random() - 0.5) * wide * 1.6,
      };
    burst(g, "archie", at);
    const near = apart(at, own);
    if (near < 17) hurt(g, m, 9 * (1 - near / 17) + 1);
  }
  airGuns.forEach((q, i) => {
    if (a.guns[i] <= 0 || (g.tick + i * 23) % 110 > 60 || g.tick % 5) return;
    const from = { x: q.x, y: landHeight(q.x, q.z) + 1.5, z: q.z },
      d = apart(from, own);
    if (d > 330 || a.ground) return;
    shoot(g, from, toward(from, lead(from, { vx: 0, vy: 0, vz: 0 }, own)), 0.034, undefined, onDifficulty(g, R.gunRound), -1);
  });
}

// ---- Rounds, bombs and what they do ------------------------------------------

function hurt(g: Game, m: MissionState, amount: number) {
  const a = m.air!;
  if (m.result || a.hp <= 0) return;
  const was = a.hp;
  a.hp = Math.max(0, a.hp - amount);
  // Every so often something goes into the petrol tank.
  if (a.leak === undefined && Math.floor(was / 28) > Math.floor(a.hp / 28) && a.hp > 0) {
    a.leak = 0;
    g.emit({ type: "mission", phase: "air", news: "leak" });
  }
}
function rounds(g: Game, m: MissionState, own: Plane) {
  const a = m.air!;
  for (const b of g.projectiles) {
    if (b.remaining <= 0) continue;
    if (b.actor < 0) {
      if (a.hp > 0 && struck(b, own, R.planeSize)) {
        hurt(g, m, b.damage ?? 1);
        b.remaining = 0;
        burst(g, "hit", b);
      }
      continue;
    }
    // A round just fired is still at the muzzle.
    if (b.bornAt === g.tick) continue;
    const sight = sights.get(b),
      s = sight ? { x: b.x + sight.dx, y: b.y + sight.dy, z: b.z + sight.dz, vx: b.vx, vy: b.vy, vz: b.vz } : b;
    for (const q of a.balloons)
      if (q.burnt === undefined && struck(s, q, R.balloonSize)) {
        q.hp -= b.damage ?? 5;
        b.remaining = 0;
        burst(g, "hit", b);
        if (q.hp <= 0) burnBalloon(g, m, q);
        break;
      }
    if (b.remaining > 0)
      for (const q of foes(m)) {
        const seen = sight ? shownAt(m, q, g.tick - sight.lag) : q;
        if (!struck(s, seen, R.planeSize)) continue;
        q.hp = (q.hp ?? 0) - (b.damage ?? 5);
        b.remaining = 0;
        // The splinters fly from him, wherever he has got to.
        burst(g, "hit", q);
        if (q.hp <= 0) downed(g, m, q);
        break;
      }
    // Into the ground: a gun crew or a wagon in the way of it has it.
    const floor = landHeight(s.x, s.z);
    if (b.remaining > 0 && s.y < floor + 0.3) {
      b.remaining = 0;
      airGuns.forEach((q, i) => {
        if (a.guns[i] > 0 && flat(q, s) < 4.5) a.guns[i] -= 12;
      });
    } else if (b.remaining > 0 && s.y < floor + 4)
      trainCars.forEach((q, i) => {
        if (b.remaining > 0 && a.train[i] > 0 && Math.abs(s.x - q.x) < 3 && Math.abs(s.z - q.z) < 6) {
          b.remaining = 0;
          hitWagon(g, m, i, 3);
        }
      });
  }
}
function burnBalloon(g: Game, m: MissionState, q: AirState["balloons"][number]) {
  q.hp = 0;
  q.burnt = g.tick;
  burst(g, "balloon", q);
  const up = balloonsUp(m.air!).length;
  m.tally.score += 1;
  if (up === 2) callScouts(g, m, onDifficulty(g, R.scouts));
  if (!up) {
    goal(m, "balloons").done = true;
    g.emit({ type: "mission", phase: "goal", goal: "balloons", label: "Balloons", actor: m.air!.pilot });
    toTrain(g, m);
  }
}
function downed(g: Game, m: MissionState, q: Plane) {
  q.hp = 0;
  q.down = g.tick;
  m.tally.kills++;
  burst(g, "plane", q);
  g.emit(q.kind === "triplane" ? { type: "mission", phase: "air", news: "aceDown" } : { type: "mission", phase: "downedScout" });
}
function hitWagon(g: Game, m: MissionState, i: number, amount: number) {
  const a = m.air!;
  if (a.train[i] <= 0) return;
  a.train[i] -= amount;
  if (a.train[i] > 0) return;
  a.train[i] = 0;
  burst(g, "wagon", trainCars[i]);
  // Shells go up, and take the next wagon with them a moment later.
  if (!trainCars[i].engine) m.tally[`chain${i}`] = g.tick + 20 + Math.floor(g.random() * 25);
}
function bombs(g: Game, m: MissionState) {
  const a = m.air!;
  for (const b of [...a.falling]) {
    b.vy -= 9.81 / 30;
    b.x += b.vx / 30;
    b.y += b.vy / 30;
    b.z += b.vz / 30;
    if (b.y > landHeight(b.x, b.z)) continue;
    a.falling = a.falling.filter((q) => q !== b);
    b.y = landHeight(b.x, b.z);
    burst(g, "bomb", b);
    airGuns.forEach((q, i) => {
      if (flat(q, b) < R.bombReach * 0.8) a.guns[i] = 0;
    });
    trainCars.forEach((q, i) => {
      const d = Math.max(0, Math.hypot(Math.max(0, Math.abs(b.x - q.x) - 1.5), Math.max(0, Math.abs(b.z - q.z) - 5)));
      if (d < R.bombReach) hitWagon(g, m, i, 110 * (1 - d / R.bombReach) + 10);
    });
  }
  for (let i = 0; i < a.train.length; i++)
    if (m.tally[`chain${i}`] && g.tick >= m.tally[`chain${i}`]) {
      delete m.tally[`chain${i}`];
      for (const j of [i - 1, i + 1]) if (a.train[j] > 0) hitWagon(g, m, j, 60);
    }
  if (m.stage === "train" && wagonsLeft(a) <= 2) {
    goal(m, "train").done = true;
    g.emit({ type: "mission", phase: "goal", goal: "train", label: "Ammunition train", actor: a.gunner });
    toHome(g, m);
  }
}

// ---- Chapter by chapter --------------------------------------------------------

function toTrain(g: Game, m: MissionState) {
  goal(m, "train").open = true;
  m.air!.bombs = R.bombs;
  m.air!.rounds = Math.max(m.air!.rounds, 400);
  m.orders = "Bomb the train. Fly along it and drop your bombs";
  open(g, m, "train");
}
function toHome(g: Game, m: MissionState) {
  goal(m, "home").open = true;
  m.orders = "Fly home and land on the big green field";
  m.air!.rounds = Math.max(m.air!.rounds, 300);
  open(g, m, "home");
  callScouts(g, m, 1, "triplane");
}
function fresh(g: Game, m: MissionState, first: boolean) {
  const a = m.air!,
    // A new machine is already up and on its way over the lines.
    at = first
      ? { x: aerodrome.start.x, y: aerodrome.y + 1.75, z: aerodrome.start.z, yaw: aerodrome.start.yaw }
      : m.stage === "home"
        ? { x: 420, y: 330, z: 0, yaw: -Math.PI / 2 }
        : { x: -420, y: 300, z: ours(m).z * 0.4, yaw: Math.PI / 2 };
  const p = newPlane(1, "ours", "brisfit", at, 100, g.tick);
  m.planes = [p, ...(m.planes ?? []).filter((q) => q.side !== "ours")];
  Object.assign(a, {
    hp: 100,
    speed: first ? 0 : 44,
    throttle: first ? 0 : 0.85,
    ground: first,
    rounds: R.vickers.rounds,
    bombs: R.bombs,
    leak: undefined,
    mending: 0,
    aim: { yaw: at.yaw, pitch: 0 },
  });
  m.tally.steady = 0;
  delete m.tally.lostAt;
}
/** She is down. Another machine, if there is one, takes it up from here. */
function lose(g: Game, m: MissionState, how: "hit" | "crash") {
  const a = m.air!,
    t = m.tally;
  if (t.lostAt === undefined) {
    t.lostAt = g.tick;
    a.hp = 0;
    a.leak = undefined;
    if (how === "hit") burst(g, "plane", ours(m));
    g.emit({ type: "mission", phase: "air", news: "lost", count: a.spares });
  }
}

export const dawnPatrol: MissionScript = {
  plan,
  bySelf: (g, _m, p) => crewBySelf(g, p),
  begin(g, m) {
    m.stage = "takeoff";
    const place = (id: string, label: string, at: V3, isOpen: boolean): MissionGoal => ({
      id,
      label,
      verb: "",
      ...at,
      reach: 1,
      ticks: 1,
      progress: 0,
      open: isOpen,
      done: false,
    });
    m.goals = [
      { ...place("balloons", "Balloons", { ...balloonSites[1], y: R.balloonUp }, false), said: "ALL THREE BURNING · NOW THE TRAIN" },
      { ...place("train", "Ammunition train", railhead, false), said: "THE TRAIN IS GOING UP · TURN FOR HOME" },
      place("home", "Home", aerodrome, false),
    ];
    m.orders = "Speed up, then look up to take off";
    Object.assign(m.tally, { planes: 1, score: 0, kills: 0, steady: 0, archieAt: 0 });
    m.air = {
      pilot: -1,
      gunner: -1,
      hp: 100,
      speed: 0,
      throttle: 0,
      ground: true,
      rounds: R.vickers.rounds,
      bombs: R.bombs,
      spares: onDifficulty(g, R.spares),
      firedAt: -100,
      mending: 0,
      aim: { yaw: aerodrome.start.yaw, pitch: 0 },
      balloons: balloonSites.map((s, i) => ({ id: i, x: s.x, z: s.z, y: landHeight(s.x, s.z) + R.balloonUp, hp: R.balloonHp })),
      train: trainCars.map((q) => (q.engine ? 90 : 60)),
      guns: airGuns.map(() => 40),
      falling: [],
    };
    fresh(g, m, true);
    seats(g, m);
  },
  tick(g, m) {
    const a = m.air!,
      t = m.tally;
    if (!m.result) seats(g, m);
    const own = ours(m);
    // Down and turning on herself, or flying as the pilot asks.
    const f = flying(own, a.speed, a.throttle, a.ground);
    if (t.lostAt !== undefined) {
      if (!t.wreck) {
        f.throttle = 0.1;
        f.ground = false;
        const met = advance(own, f, { yaw: own.yaw + 0.9, pitch: -0.75 }, "brisfit", g.tick);
        a.speed = f.speed;
        if (met || own.y < landHeight(own.x, own.z) + 2) {
          t.wreck = 1;
          burst(g, "crash", own);
          own.vx = own.vy = own.vz = own.turn = own.nod = own.lean = 0;
        }
      } else own.at = g.tick;
      if ((t.wreck && g.tick - t.lostAt > 75) || g.tick - t.lostAt > 200) {
        delete t.wreck;
        if (a.spares <= 0) finish(g, m, "failed", "You have no planes left");
        else {
          a.spares--;
          fresh(g, m, m.stage === "takeoff");
          g.emit({ type: "mission", phase: "air", news: "back", count: a.spares });
        }
        if (m.result) return;
      }
    } else {
      const met = advance(own, f, safeAim(own, a, a.aim), "brisfit", g.tick);
      a.speed = f.speed;
      a.ground = !!f.ground;
      if (met && !m.result) lose(g, m, "crash");
    }
    own.hp = a.hp;
    flyFoes(g, m, own);
    keepPicture(m, g.tick);
    bombs(g, m);
    rounds(g, m, own);
    // The balloons sway on their cables; once one has been shot at the crews haul the others down.
    const warned = a.balloons.some((q) => q.hp < R.balloonHp);
    for (const q of a.balloons) {
      const s = balloonSites[q.id];
      if (q.burnt !== undefined) {
        const age = (g.tick - q.burnt) / 30;
        q.y = Math.max(landHeight(q.x, q.z), q.y - Math.min(30, age * 5) / 30);
        continue;
      }
      q.x = s.x + Math.sin(g.tick / 190 + q.id) * 7;
      q.z = s.z + Math.cos(g.tick / 160 + q.id * 2) * 5;
      if (warned) q.y = Math.max(landHeight(s.x, s.z) + R.balloonLow, q.y - onDifficulty(g, R.winch) / 30);
    }
    if (m.result) return;
    if (t.lostAt === undefined) groundFire(g, m, own);
    if (a.leak !== undefined && t.lostAt === undefined) a.hp = Math.max(0, a.hp - R.leaks / 30);
    if (a.hp <= 0) lose(g, m, "hit");
    m.clock = "FUEL";
    m.deadline ??= g.tick + onDifficulty(g, R.fuelSeconds) * 30;
    if (a.swap && g.tick - a.swap.at > R.swapTicks) a.swap = undefined;
    if (g.tick >= m.deadline) return finish(g, m, "failed", "You ran out of fuel");
    if (m.stage === "takeoff" && !a.ground && own.y > landHeight(own.x, own.z) + 25) {
      goal(m, "balloons").open = true;
      m.orders = "Shoot down the 3 enemy balloons";
      open(g, m, "balloons");
    }
    // Home: on the grass and all but stopped.
    if (m.stage === "home" && a.ground && a.speed < 5 && onAerodrome(own) && t.lostAt === undefined) {
      goal(m, "home").done = true;
      finish(g, m, "won", t.kills ? `You landed safely and shot down ${t.kills}` : "You landed safely", 7);
    }
  },
  done() {},
  carry(g, m, p, c) {
    const a = m.air!,
      own = ours(m);
    if (p.id !== a.pilot && p.id !== a.gunner) return true;
    const flies = p.id === a.pilot,
      seat = flies ? R.pilot : R.gunner,
      n = heading(own);
    p.x = own.x - n.x * seat.back;
    p.y = own.y - n.y * seat.back + seat.up;
    p.z = own.z - n.z * seat.back;
    p.vx = p.vz = 0;
    p.hp = 100;
    p.downed = null;
    p.crouched = p.prone = false;
    p.fall = p.hop = p.mantle = p.melee = null;
    const idleHands = m.result || m.tally.lostAt !== undefined;
    // 1 is the stick and 2 the rear gun. The other man agrees by asking for his; the scripted one always does.
    if (c.equip && !idleHands && (c.equip === "primary") !== flies) {
      if (m.partner !== undefined || (a.swap && a.swap.by !== p.id)) {
        changeSeats(g, m);
        return true;
      }
      a.swap = { by: p.id, at: g.tick };
    }
    if (flies) {
      p.triggerPressed = p.triggerHeld = false;
      if (idleHands && !(m.result === "won")) return true;
      a.aim = { yaw: c.yaw, pitch: Math.max(-1, Math.min(1, c.pitch)) };
      // The stick keys are the soldier's own forward and back, turned by where he looks.
      const push = c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw);
      if (Math.abs(push) > 0.2) a.throttle = Math.max(0, Math.min(1, a.throttle + Math.sign(push) * 0.7 * (1 / 30)));
      if (m.result) a.throttle = 0;
      if (c.fire && !idleHands && !a.ground && a.rounds > 0 && g.tick - a.firedAt >= R.vickers.every) {
        a.firedAt = g.tick;
        a.rounds--;
        crewShot(g, m, p, own, { ...R.vickers, weaponId: "Vickers" }, (seen) => {
          // The sight is set so that the rounds go where the nose points; within a hair of the mark they go to the mark.
          const near = Math.abs(angleDelta(seen.yaw, c.yaw)) < 0.07 && Math.abs(c.pitch - seen.pitch) < 0.07;
          return {
            from: { x: n.x * 2.6, y: n.y * 2.6 + 0.45, z: n.z * 2.6 },
            way: near ? { yaw: c.yaw, pitch: c.pitch } : { yaw: seen.yaw, pitch: seen.pitch },
          };
        });
      }
      if (c.grenade && !idleHands) drop(g, m, own);
      return true;
    }
    // The observer: his gun, the bombs, and his hands.
    // The ring takes the kick: the sights stay where he holds them.
    p.recoilPitch = p.recoilYaw = 0;
    const mend = !!c.interact && !idleHands && (a.leak !== undefined || a.hp < R.mended);
    if (mend) {
      if (a.leak !== undefined) {
        a.mending++;
        if (a.mending >= R.plugTicks) {
          a.leak = undefined;
          a.mending = 0;
          g.emit({ type: "mission", phase: "air", news: "plugged" });
        }
      } else a.hp = Math.min(R.mended, a.hp + R.mends / 30);
    } else a.mending = Math.max(0, a.mending - 2);
    // The gun is the machine's, not one he carries, so its rounds are fired here and never from his shoulder.
    p.triggerPressed = false;
    p.triggerHeld = c.fire;
    const profile = weaponProfile(p);
    if (c.fire && !idleHands && !mend && !p.reloadAt && p.ammo > 0 && g.tick >= p.nextShot && !blocked(own, c)) {
      p.ammo--;
      p.nextShot = g.tick + profile.shotTicks;
      p.recoilShots++;
      const look = { yaw: c.yaw, pitch: Math.max(-1.1, Math.min(1.1, c.pitch)) },
        b = crewShot(g, m, p, own, { ...R.lewis, weaponId: p.weaponId ?? "Lewis" }, () => ringMuzzle(own, look)),
        far = R.reach / R.muzzle;
      g.emit({
        type: "fire",
        weapon: "machineGun",
        weaponId: b.weaponId,
        actor: p.id,
        projectile: b.id,
        recoil: { pitch: 0, yaw: 0 },
        heat: 0,
        from: { x: b.x, y: b.y, z: b.z },
        to: { x: b.x + b.vx * far, y: b.y + b.vy * far, z: b.z + b.vz * far },
      });
    }
    if (p.reloadAt && g.tick >= p.reloadAt) {
      const k = Math.min(profile.magazine - p.ammo, p.reserve);
      p.ammo += k;
      p.reserve -= k;
      p.reloadAt = 0;
    } else if (!p.reloadAt && p.ammo < profile.magazine && p.reserve > 0 && (c.reload || p.ammo === 0)) {
      p.reloadAt = g.tick + profile.reloadTicks;
      g.emit({ type: "reload", actor: p.id });
    }
    if (c.grenade && !idleHands) drop(g, m, own);
    return true;
  },
  play(g, m, p): Command | undefined {
    // Whoever else is down on the roll stands by: there are no flags up here to send him to.
    if (p.id !== m.partner) return { ...idle(), yaw: p.yaw };
    return p.id === m.air!.pilot ? flyBySelf(g, m, p) : gunBySelf(g, m, p);
  },
};

/** Whether his own wings and pilot are in the way of the observer's gun. */
export function blocked(own: { yaw: number; pitch: number }, look: { yaw: number; pitch: number }) {
  return Math.abs(angleDelta(own.yaw, look.yaw)) < 0.5 && look.pitch - own.pitch < 0.42;
}
function drop(g: Game, m: MissionState, own: Plane) {
  const a = m.air!;
  if (a.bombs <= 0 || a.ground || g.tick < (m.tally.bombAt ?? 0)) return;
  a.bombs--;
  m.tally.bombAt = g.tick + R.bombEvery;
  a.falling.push({
    id: ++m.tally.dropped || (m.tally.dropped = 1),
    x: own.x,
    y: own.y - 1.4,
    z: own.z,
    vx: own.vx * 30,
    vy: own.vy * 30,
    vz: own.vz * 30,
  });
}
/** Where a bomb let go now would fall. */
export function bombFall(own: Pick<Plane, "x" | "y" | "z" | "vx" | "vy" | "vz">): V3 {
  let y = own.y - 1.4,
    vy = own.vy * 30;
  let x = own.x,
    z = own.z;
  for (let i = 0; i < 400 && y > landHeight(x, z); i++) {
    vy -= 9.81 / 15;
    x += own.vx * 2;
    y += vy / 15;
    z += own.vz * 2;
  }
  return { x, y: landHeight(x, z), z };
}

// ---- The scripted man, in either seat -----------------------------------------

/** What the scripted man would do in this one's seat: for tests, and for a page that plays itself. */
export function crewBySelf(g: Game, p: Soldier): Command | undefined {
  const m = g.mission,
    a = m?.air;
  if (!m || !a || !p.aloft) return undefined;
  return p.id === a.pilot ? flyBySelf(g, m, p) : p.id === a.gunner ? gunBySelf(g, m, p) : undefined;
}

function gunBySelf(g: Game, m: MissionState, p: Soldier): Command {
  const a = m.air!,
    own = ours(m),
    c: Command = { ...idle(), yaw: p.yaw + own.turn, pitch: p.pitch, firstPerson: true };
  const eye = { x: p.x, y: p.y + 1.6, z: p.z },
    near = foes(m)
      .map((q) => ({ q, d: apart(q, eye) }))
      .filter(({ d }) => d < 300)
      .sort((x, y) => x.d - y.d)[0];
  const up = balloonsUp(a)
    .map((q) => ({ q, d: apart(q, eye) }))
    .filter(({ d }) => d < 230)
    .sort((x, y) => x.d - y.d)[0];
  // The hole in the tank comes first unless there is somebody right on them.
  if (a.leak !== undefined && !(near && near.d < 110)) return { ...c, interact: true };
  if (!near && !up && a.hp < R.mended) return { ...c, interact: true };
  const still = { vx: 0, vy: 0, vz: 0 },
    target = near ? lead(eye, own, near.q) : up ? lead(eye, own, { ...up.q, ...still }) : undefined;
  if (!target) {
    // Nothing about: he watches the sky behind.
    c.yaw = turnToward(p.yaw + own.turn, own.yaw + Math.PI + Math.sin(g.tick / 80) * 0.9, 0.05);
    c.pitch = 0.12;
    return c;
  }
  const way = toward(eye, target),
    miss = onDifficulty(g, { recruit: 0.012, regular: 0.018, veteran: 0.022 });
  c.yaw = turnToward(p.yaw + own.turn, way.yaw + Math.sin(g.tick / 13) * miss, 0.09);
  c.pitch = p.pitch + Math.max(-0.06, Math.min(0.06, way.pitch + Math.sin(g.tick / 9) * miss - p.pitch));
  c.aim = true;
  c.fire =
    Math.abs(angleDelta(c.yaw, way.yaw)) < 0.05 && Math.abs(c.pitch - way.pitch) < 0.05 && !blocked(own, way) && (g.tick + p.id) % 45 < 26;
  return c;
}
const along = (from: V3, to: V3, drop = 0) => {
  const w = toward(from, to);
  return { yaw: w.yaw, pitch: Math.max(-0.55, Math.min(0.45, w.pitch + drop)) };
};
/** Flies her well enough to get the job done, for a player who has taken the gun, and to try the mission out. */
export function flyBySelf(g: Game, m: MissionState, p: Soldier): Command {
  const a = m.air!,
    own = ours(m),
    c: Command = { ...idle(), yaw: a.aim.yaw, pitch: a.aim.pitch, firstPerson: true };
  const throttle = (to: number) => {
    const push = Math.abs(to - a.throttle) < 0.03 ? 0 : Math.sign(to - a.throttle);
    c.x = Math.sin(c.yaw) * push;
    c.z = -Math.cos(c.yaw) * push;
  };
  const look = (w: { yaw: number; pitch: number }) => {
    c.yaw = w.yaw;
    c.pitch = w.pitch;
  };
  if (a.ground && m.stage !== "home") {
    look({ yaw: aerodrome.start.yaw, pitch: a.speed > 23 ? 0.2 : 0 });
    throttle(1);
    return c;
  }
  const other = m.partner === undefined || !g.humanPlayerIds.length ? undefined : g.players[a.gunner],
    human = !!other && g.humanPlayerIds.includes(other.id);
  if (m.stage === "takeoff") {
    look({ yaw: aerodrome.start.yaw, pitch: 0.28 });
    throttle(1);
  } else if (m.stage === "balloons") {
    const q = balloonsUp(a).sort((x, y) => flat(x, own) - flat(y, own))[0];
    if (!q) return c;
    const d = flat(q, own),
      way = toward(own, q);
    if (human && d < 260) {
      // Round it at a distance the gun can use, and a little above.
      const out = Math.max(-0.7, Math.min(0.7, (120 - d) / 60));
      look({ yaw: way.yaw - Math.PI / 2 + -out, pitch: Math.max(-0.3, Math.min(0.3, (q.y + 18 - own.y) / 90)) });
      throttle(0.6);
    } else if (m.tally.away) {
      // Past it: out again before he comes round for another go.
      look({ yaw: own.yaw, pitch: Math.max(-0.2, Math.min(0.3, (q.y + 40 - own.y) / 100)) });
      if (d > 330 || g.tick - m.tally.away > 240) delete m.tally.away;
      throttle(1);
    } else {
      look(along(own, q));
      if (d < 55) {
        m.tally.away = g.tick;
        c.yaw = way.yaw + 0.6;
        c.pitch = 0.3;
      }
      c.fire = d < 330 && Math.abs(angleDelta(own.yaw, way.yaw)) < 0.045 && Math.abs(own.pitch - way.pitch) < 0.05;
      throttle(0.9);
    }
  } else if (m.stage === "train") {
    // In along the siding from the north or the south, low and level, and away.
    const left = trainCars.filter((_, i) => a.train[i] > 0),
      mid = left.reduce((s, q) => s + q.z, 0) / Math.max(1, left.length),
      height = railhead.y + 105;
    const run = m.tally.run ?? 0;
    if (!run) {
      const from = own.z > mid ? 1 : -1,
        gate = { x: railhead.x, y: height, z: mid + from * 420 };
      look(along(own, gate));
      if (flat(own, gate) < 90) m.tally.run = -from;
    } else {
      const at = { x: railhead.x, y: height, z: mid + run * 500 };
      look(along(own, { ...at, z: own.z + run * 160 }));
      const fall = bombFall(own);
      c.grenade = Math.abs(fall.x - railhead.x) < 9 && left.some((q) => Math.abs(q.z - fall.z) < 7);
      if ((own.z - mid) * run > 330) m.tally.run = 0;
      if (!a.bombs) a.bombs = human ? 0 : a.bombs;
    }
    throttle(0.8);
  } else if (m.stage === "home") {
    // Round to the west of the field if need be, then in over the grass with the engine shut.
    const d = flat(own, aerodrome),
      glide = own.y - aerodrome.y;
    if (a.ground) {
      look({ yaw: own.yaw, pitch: 0 });
      throttle(0);
    } else if (d < 760 || m.tally.gliding) {
      m.tally.gliding = 1;
      const edge = { x: aerodrome.x + 150, y: aerodrome.y + 2, z: aerodrome.z },
        past = own.x < edge.x + 20;
      look(past ? { yaw: -Math.PI / 2, pitch: glide > 9 ? -0.16 : -0.05 } : along(own, edge));
      throttle(glide < 60 ? 0 : 0.3);
      // Come in too high: round again.
      if (own.x < aerodrome.x - 200) delete m.tally.gliding;
    } else {
      look(along(own, { x: aerodrome.x + 700, y: aerodrome.y + 150, z: aerodrome.z }));
      if (own.x < aerodrome.x + 400) look(along(own, { x: aerodrome.x + 900, y: aerodrome.y + 160, z: aerodrome.z + 500 }));
      throttle(0.9);
    }
  }
  return c;
}
