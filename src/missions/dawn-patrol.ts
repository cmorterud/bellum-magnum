// Dawn Patrol: two players in a Bristol Fighter, and two more in another beside
// it. One flies her and has the gun that fires forward; the other stands behind
// him with a Lewis on its ring, drops the bombs and mends what is shot away. Off
// the grass, over the lines, balloons to burn, an ammunition train to blow up,
// and home again with the enemy's best man behind them. A seat nobody has taken
// has a scripted man in it, and a player can change seats with him
// (src/missions/dawn/seats.ts). The flying is src/flight/model.ts.
import { angleDelta } from "../awareness";
import { idle, type Command } from "../command";
import { eyeHeightOf } from "../crouch";
import type { V3 } from "../engine/vec";
import { aerodrome, airGuns, balloonSites, landHeight, foeField, onAerodrome, railhead } from "../flight/land";
import { heading, toward } from "../flight/model";
import { ringMuzzle } from "../flight/ring-gun";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { weaponProfile } from "../weapons";
import { onDifficulty } from "./crew";
import { aceCount, isAce } from "./dawn/ace";
import { lineUp, runField } from "./dawn/airfield";
import { crewBySelf } from "./dawn/by-self";
import { gunHolds } from "./dawn/gun";
import { runFire } from "./dawn/fire";
import { callScouts, flyFoes, groundFire } from "./dawn/foes";
import { flyCrew, regroup, wear } from "./dawn/crews";
import { apart, burst, crewShot, keepPicture, news, setPlane } from "./dawn/planes";
import { balloonsUp, crewOf, flyingCrews, foes, goal, ours, seenFrom } from "./dawn/state";
import { callCircus, runMelee, scatterCircus } from "./dawn/melee";
import { homecoming, patrolRules as R, plan, rails, slots } from "./dawn/rules";
import { blocked, changeSeats, seats } from "./dawn/seats";
import { drift, flySquadron, musterSquadron, signals } from "./dawn/squadron";
import { bombs, drop, rounds } from "./dawn/targets";
import { makeUpTrain, runTrain } from "./dawn/train";
import { finish, open, reached } from "./flow";
import { lot, pick } from "./variety";
import type { AirState, FlightCrew, MissionGoal, MissionScript, MissionState, MissionStep } from "./types";

// ---- Chapter by chapter --------------------------------------------------------

/** Puts a balloon up over each of these places, with its guns round it. */
function sendUp(m: MissionState, sites: number[]) {
  const a = m.air!;
  for (const id of sites) {
    const s = balloonSites[id];
    a.balloons.push({ id, x: s.x, z: s.z, y: landHeight(s.x, s.z) + R.balloonUp, hp: R.balloonHp });
    airGuns.forEach((q, i) => {
      if (q.site === id) a.guns[i] = 40;
    });
  }
}
/** With two crews over the lines there are more of them. */
function moreBalloons(g: Game, m: MissionState) {
  const { crews, balloons } = m.air!;
  if (crews.length < 2 || balloons.length > 3) return;
  const free = balloonSites.map((_, id) => id).filter((id) => !balloons.some((b) => b.id === id));
  sendUp(
    m,
    Array.from({ length: R.pair.balloons }, () => free.splice(Math.floor(g.random() * free.length), 1)[0]),
  );
}
function toBalloons(g: Game, m: MissionState) {
  goal(m, "balloons").open = true;
  moreBalloons(g, m);
  m.orders = `Shoot down the ${m.air!.balloons.length} enemy balloons`;
  open(g, m, "balloons");
}
function toRaid(g: Game, m: MissionState) {
  const a = m.air!,
    two = a.crews.length > 1;
  goal(m, a.raid).open = true;
  for (const c of a.crews) Object.assign(c, { bombs: R.bombs, rounds: Math.max(c.rounds, 400) });
  if (a.raid === "train") {
    m.orders = "Bomb the train before it reaches the tunnel";
    Object.assign(a, makeUpTrain(g, R.train.cars + (two ? R.pair.cars : 0)));
  } else {
    m.orders = "Bomb the enemy airfield before their planes take off";
    Object.assign(a, lineUp(g, R.field.planes + (two ? R.pair.parked : 0)));
  }
  regroup(g, m, true);
  open(g, m, a.raid);
  reached(g, m, "raid");
}
function toMelee(g: Game, m: MissionState) {
  goal(m, "dogfight").open = true;
  m.orders = "Shoot them down. Help friends with an enemy behind them";
  for (const c of m.air!.crews) c.rounds = R.vickers.rounds;
  regroup(g, m, true);
  open(g, m, "melee");
  reached(g, m, "melee");
  callCircus(g, m, ours(m));
}
function toHome(g: Game, m: MissionState) {
  goal(m, "home").open = true;
  m.orders = "Fly home and land on the big green field";
  for (const c of m.air!.crews) c.rounds = Math.max(c.rounds, 300);
  regroup(g, m, true);
  open(g, m, "home");
  reached(g, m, "home");
  // The man who led them has the players to himself.
  const { ace } = m.air!;
  if (foes(m).some(isAce)) news(g, "ace", 1);
  else if (!m.tally.brother && !m.tally.aceFled) callScouts(g, m, ours(m), aceCount(ace), ace);
  // A pair of them takes a crew each, where there are two.
  const up = flyingCrews(m);
  foes(m)
    .filter(isAce)
    .forEach((p, i) => (m.tally[`for${p.id}`] = up[i % Math.max(1, up.length)]?.own.id ?? 1));
}
// ---- Starting again from a big step (MissionScript.steps) --------------------
/** Everybody up and together at a place, with the take-off and the balloons behind them. */
function aloft(g: Game, m: MissionState, at: V3 & { yaw: number }) {
  const a = m.air!,
    t = m.tally,
    balloons = goal(m, "balloons");
  a.rails = false;
  Object.assign(t, { leg: rails.way.length, freed: g.tick, dived: 1, scouted: 1, raided: 1 });
  balloons.open = balloons.done = true;
  for (const b of a.balloons) b.burnt = g.tick - 900;
  const n = heading({ yaw: at.yaw, pitch: 0 });
  for (const p of m.planes!) {
    const s = slots[p.id];
    setPlane(
      p,
      { x: at.x - n.z * s.right - n.x * s.back, y: at.y + s.up, z: at.z + n.x * s.right - n.z * s.back, yaw: at.yaw, pitch: 0 },
      g.tick,
    );
    Object.assign(p, { vx: (n.x * rails.cruise) / 30, vy: 0, vz: (n.z * rails.cruise) / 30 });
    if (p.side === "friends") Object.assign(t, { [`up${p.id}`]: 1, [`speed${p.id}`]: rails.cruise });
  }
  for (const c of a.crews) Object.assign(c, { ground: false, speed: rails.cruise, throttle: 0.85, aim: { yaw: at.yaw, pitch: 0 } });
}
/** The second job done as well: half of them burned on the airfield, or the whole train. */
function raided(m: MissionState) {
  const a = m.air!,
    job = goal(m, a.raid);
  job.open = job.done = true;
  m.tally[a.raid] = 1;
  if (a.raid === "field") m.tally.burned = m.tally.away = a.parked.length / 2;
  a.train = a.train.map(() => 0);
  a.line.speed = a.line.speed.map(() => 0);
  a.parked = a.parked.map((_, i) => (i % 2 ? 0 : -1));
}
const steps: MissionStep[] = [
  {
    id: "raid",
    label: "the second job",
    set(g, m) {
      aloft(g, m, { x: 620, y: 320, z: 0, yaw: Math.PI / 2 });
      toRaid(g, m);
    },
  },
  {
    id: "melee",
    label: "the dogfight",
    set(g, m) {
      aloft(g, m, { x: 1050, y: 340, z: 0, yaw: -Math.PI / 2 });
      raided(m);
      toMelee(g, m);
    },
  },
  {
    id: "home",
    label: "the way home",
    set(g, m) {
      aloft(g, m, { x: 380, y: 360, z: 0, yaw: -Math.PI / 2 });
      raided(m);
      const fight = goal(m, "dogfight");
      fight.open = fight.done = true;
      toHome(g, m);
    },
  },
];

/** What comes next, and who turns up on the way. */
function chapters(g: Game, m: MissionState) {
  const a = m.air!,
    t = m.tally,
    own = ours(m);
  if (m.stage === "takeoff" && (t.leg ?? 0) >= rails.cross) {
    m.orders = "Cross the front with the squadron";
    open(g, m, "cross");
  }
  // At the last man and at the players, behind them where the gunner has his whole field of fire.
  if (m.stage === "cross" && !t.dived && g.tick - m.since > 150) {
    t.dived = 1;
    callScouts(g, m, own, onDifficulty(g, R.divers), "albatros", [6], {
      back: 340,
      // Out of the sun, up from under them, or from one side: never the same way twice running.
      ...[{ up: 130 }, { up: -70 }, { up: 60, side: 0.55 }, { up: 60, side: -0.55 }][Math.floor(g.random() * 4)],
    });
    burst(g, "red", own);
  }
  if ((m.stage === "takeoff" || m.stage === "cross") && !a.rails) toBalloons(g, m);
  if (m.stage === "balloons") {
    const left = balloonsUp(a).length,
      down = a.balloons.length - left;
    // After the first they come for the players; after the second for the squadron as well.
    if (down >= 1 && !t.scouted) {
      t.scouted = 1;
      for (const q of flyingCrews(m)) callScouts(g, m, q.own, onDifficulty(g, R.scouts));
    }
    if (down >= 2 && !t.raided) {
      t.raided = 1;
      callScouts(g, m, own, onDifficulty(g, R.raiders), "albatros", [5, 4]);
    }
    if (!left) {
      goal(m, "balloons").done = true;
      g.emit({ type: "mission", phase: "goal", goal: "balloons", label: "Balloons", actor: a.crews[0].pilot });
      toRaid(g, m);
    }
  }
  if (m.stage === a.raid && (a.raid === "train" ? runTrain(g, m) : runField(g, m))) {
    const job = goal(m, a.raid);
    // Both trains away, or most of the planes: the war goes on, and so does the flight, without it.
    if (t[a.raid]) {
      job.done = true;
      g.emit({ type: "mission", phase: "goal", goal: job.id, label: job.label, actor: a.crews[0].gunner });
    } else job.open = false;
    toMelee(g, m);
  }
  if (m.stage === "melee" && runMelee(g, m)) {
    goal(m, "dogfight").done = true;
    g.emit({ type: "mission", phase: "goal", goal: "dogfight", label: "Dogfight", actor: a.crews[0].pilot });
    scatterCircus(m, g.tick);
    news(g, "fled");
    toHome(g, m);
  }
}
// The balloons sway on their cables; once one has been shot at the crews haul the others down.
function sway(g: Game, a: AirState) {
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
    if (warned && a.winches[q.id] > 0) q.y = Math.max(landHeight(s.x, s.z) + R.balloonLow, q.y - onDifficulty(g, R.winch) / 30);
  }
}
/** The last leg: each crew down in one piece, on the grass of home or, with no engine, in any field this side of the lines. */
function bringHome(g: Game, m: MissionState) {
  const { crews } = m.air!;
  for (const { c, own } of flyingCrews(m)) {
    if (c.safe) continue;
    runFire(g, m, c, own);
    if (c.engine === "dead") c.throttle = 0;
    const home = onAerodrome(own);
    if (c.ground && home) c.landed ??= g.tick;
    if (!c.ground || c.speed >= 5 || !(home || (c.engine === "dead" && own.x < 0))) continue;
    c.safe = true;
    if (crews.length > 1) news(g, "down", undefined, c);
  }
  const down = crews.filter((c) => c.safe),
    first = Math.min(...down.map((c) => c.landed ?? g.tick));
  if (!down.length || (crews.some((c) => !c.safe && !c.out) && g.tick - first < R.waits)) return;
  goal(m, "home").done = true;
  const shot = m.tally.kills ? ` and shot down ${m.tally.kills}` : "";
  if (!down.some((c) => c.landed)) finish(g, m, "won", "You came down in a field, short of home", 7);
  else if (crews.length === 1) finish(g, m, "won", `You landed safely${shot}`, homecoming.curtain);
  else
    finish(g, m, "won", down.length > 1 ? `Both planes landed safely${shot}` : `One of your two planes landed safely`, homecoming.curtain);
}
/** The gunner points at an enemy, and the pilot sees which. */
function pointOut(g: Game, m: MissionState, c: FlightCrew, p: Soldier, look: { yaw: number; pitch: number }) {
  const eye = { x: p.x, y: p.y + 1.6, z: p.z },
    off = (q: V3) => {
      const w = toward(eye, q);
      return Math.hypot(angleDelta(look.yaw, w.yaw), w.pitch - look.pitch);
    };
  const near = foes(m)
    .filter((q) => apart(q, eye) < 1200 && off(q) < 0.4)
    .sort((x, y) => off(x) - off(y))[0];
  if (near) c.mark = { id: near.id, at: g.tick };
}

export const dawnPatrol: MissionScript = {
  plan,
  steps,
  bySelf: (g, _m, p) => crewBySelf(g, p),
  begin(g, m) {
    m.stage = "takeoff";
    // One of each pair of places has its balloon up today.
    const up = [0, 2, 4].map((k) => k + Math.floor(lot(m, `balloon${k}`) * 2)),
      raid = pick(m, "raid", ["train", "field"] as const);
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
      {
        ...place("balloons", "Balloons", { ...balloonSites[up[1]], y: R.balloonUp }, false),
        said: `ALL OF THEM BURNING · NOW THE ${raid === "train" ? "TRAIN" : "AIRFIELD"}`,
      },
      raid === "train"
        ? { ...place("train", "Ammunition train", railhead, false), said: "THE TRAIN IS GOING UP · TURN FOR HOME" }
        : { ...place("field", "Airfield", foeField, false), said: "THEIR AIRFIELD IS BURNING · TURN FOR HOME" },
      place("dogfight", "Dogfight", { x: 330, y: 380, z: 0 }, false),
      place("home", "Home", aerodrome, false),
    ];
    m.orders = "Take off with the squadron";
    Object.assign(m.tally, { planes: 10, score: 0, kills: 0 });
    m.air = {
      crews: [],
      spares: onDifficulty(g, R.spares),
      rails: true,
      balloons: [],
      sky: pick(m, "sky", [0, 1, 2] as const),
      raid,
      ace: pick(m, "ace", ["triplane", "black", "brother"] as const),
      ...(raid === "train" ? makeUpTrain(g, R.train.cars) : { train: [], line: { at: [], speed: [] } }),
      ...(raid === "field" ? lineUp(g, R.field.planes) : { parked: [], petrol: 0 }),
      winches: balloonSites.map(() => R.winchHp),
      guns: airGuns.map((q) => (q.site === undefined && (!q.field || raid === "field") ? 40 : 0)),
      falling: [],
    };
    sendUp(m, up);
    m.planes = [];
    musterSquadron(g, m);
    seats(g, m);
    moreBalloons(g, m);
  },
  tick(g, m) {
    const a = m.air!;
    if (!m.result) seats(g, m);
    signals(g, m);
    for (const c of a.crews) flyCrew(g, m, c);
    // Nobody left to fly: the last of it plays without them.
    flySquadron(g, m);
    if (!m.result) regroup(g, m);
    flyFoes(g, m);
    keepPicture(m, g.tick);
    bombs(g, m);
    rounds(g, m);
    sway(g, a);
    if (m.result) return;
    groundFire(g, m);
    wear(g, m);
    m.clock = "FUEL";
    m.deadline ??= g.tick + onDifficulty(g, R.fuelSeconds) * 30;
    if (g.tick >= m.deadline) return finish(g, m, "failed", "You ran out of fuel");
    chapters(g, m);
    if (m.stage === "home") bringHome(g, m);
  },
  halfway(_g, m, p) {
    const own = p.aloft && p.hp > 0 && seenFrom(m, p.id)?.own;
    if (!own) return false;
    p.x += own.vx / 2;
    p.y += own.vy / 2;
    p.z += own.vz / 2;
    return true;
  },
  done() {},
  carry(g, m, p, c) {
    const a = crewOf(m, p.id),
      seen = a && seenFrom(m, p.id);
    if (!a || !seen) return true;
    const { own } = seen,
      rails = m.air!.rails,
      flies = p.id === a.pilot,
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
    const idleHands = !!m.result || a.lostAt !== undefined || !!a.out || !!a.safe;
    // 1 is the stick and 2 the rear gun. The other man agrees by asking for his; the scripted one always does.
    if (c.equip && !idleHands && (c.equip === "primary") !== flies) {
      if (m.crewmen?.includes(flies ? a.gunner : a.pilot) || (a.swap && a.swap.by !== p.id)) {
        changeSeats(g, a);
        return true;
      }
      a.swap = { by: p.id, at: g.tick };
    }
    if (flies) {
      p.triggerPressed = p.triggerHeld = false;
      if (idleHands && !(m.result === "won") && !a.safe) return true;
      if (rails) drift(a, own, c);
      else a.aim = { yaw: c.yaw, pitch: Math.max(-1, Math.min(1, c.pitch)) };
      // The stick keys are the soldier's own forward and back, turned by where he looks.
      const push = c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw);
      if (!rails && Math.abs(push) > 0.2) a.throttle = Math.max(0, Math.min(1, a.throttle + Math.sign(push) * 0.7 * (1 / 30)));
      if (m.result || a.safe) a.throttle = 0;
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
      if (c.grenade && !idleHands) drop(g, m, a, own);
      return true;
    }
    // The observer: his gun, the bombs, and his hands.
    // The ring takes the kick: the sights stay where he holds them.
    p.recoilPitch = p.recoilYaw = 0;
    if (a.fire && c.interact && !idleHands) a.fire.beats = g.tick;
    const busy = !!a.fire && a.fire.out > 0,
      mend = !!c.interact && !idleHands && !a.fire && (a.leak !== undefined || a.hp < R.mended);
    if (mend) {
      if (a.leak !== undefined) {
        a.mending++;
        if (a.mending >= R.plugTicks) {
          a.leak = undefined;
          a.mending = 0;
          news(g, "plugged", undefined, a);
        }
      } else a.hp = Math.min(R.mended, a.hp + R.mends / 30);
    } else a.mending = Math.max(0, a.mending - 2);
    // The gun is the machine's, not one he carries, so its rounds are fired here and never from his shoulder.
    p.triggerPressed = false;
    p.triggerHeld = c.fire;
    const profile = weaponProfile(p);
    if (c.fire && !idleHands && !mend && !busy && !p.reloadAt && p.ammo > 0 && g.tick >= p.nextShot && !blocked(own, c)) {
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
    if (c.order && !idleHands) pointOut(g, m, a, p, c);
    if (c.grenade && !idleHands) drop(g, m, a, own);
    return true;
  },
  play(g, m, p): Command | undefined {
    // Whoever else is down on the roll stands by: there are no flags up here to send him to.
    return (m.crewmen?.includes(p.id) && crewBySelf(g, p)) || { ...idle(), yaw: p.yaw };
  },
  view: { gun: (g, p, look) => gunHolds(g.mission!, p.id, { x: p.x, y: p.y + eyeHeightOf(), z: p.z }, look, g.tick / 30) },
};
