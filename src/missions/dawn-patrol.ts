// Dawn Patrol: two players in one Bristol Fighter. One flies her and has the
// gun that fires forward; the other stands behind him with a Lewis on its ring,
// drops the bombs and mends what is shot away. Off the grass, over the lines,
// three balloons to burn, an ammunition train to blow up, and home again with
// the enemy's best man behind them. A player alone flies with a scripted
// observer, and can change seats with him. The flying is src/flight/model.ts.
import { angleDelta } from "../awareness";
import { idle, type Command } from "../command";
import type { V3 } from "../engine/vec";
import { aerodrome, airGuns, balloonSites, landHeight, onAerodrome, railhead } from "../flight/land";
import { heading, toward } from "../flight/model";
import { ringMuzzle } from "../flight/ring-gun";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { weaponProfile } from "../weapons";
import { onDifficulty } from "./crew";
import { crewBySelf, flyBySelf, gunBySelf } from "./dawn/by-self";
import { runFire } from "./dawn/fire";
import { callScouts, flyFoes, groundFire } from "./dawn/foes";
import { advance, apart, burst, crewShot, flying, keepPicture, newPlane, news, safeAim } from "./dawn/planes";
import { balloonsUp, foes, goal, ours } from "./dawn/state";
import { callCircus, runMelee, scatterCircus } from "./dawn/melee";
import { homecoming, patrolRules as R, plan, rails } from "./dawn/rules";
import { blocked, changeSeats, seats } from "./dawn/seats";
import { drift, flySquadron, musterSquadron, rideRails, signals } from "./dawn/squadron";
import { bombs, drop, rounds } from "./dawn/targets";
import { makeUpTrain, runTrain } from "./dawn/train";
import { finish, open } from "./flow";
import type { MissionGoal, MissionScript, MissionState } from "./types";

// ---- Chapter by chapter --------------------------------------------------------

function toBalloons(g: Game, m: MissionState) {
  goal(m, "balloons").open = true;
  m.orders = "Shoot down the 3 enemy balloons";
  open(g, m, "balloons");
}
function toTrain(g: Game, m: MissionState) {
  goal(m, "train").open = true;
  m.air!.bombs = R.bombs;
  m.air!.rounds = Math.max(m.air!.rounds, 400);
  m.orders = "Bomb the train before it reaches the tunnel";
  Object.assign(m.air!, makeUpTrain(g, R.train.cars));
  open(g, m, "train");
}
function toMelee(g: Game, m: MissionState) {
  goal(m, "dogfight").open = true;
  m.orders = "Shoot them down. Help friends with an enemy behind them";
  m.air!.rounds = R.vickers.rounds;
  open(g, m, "melee");
  callCircus(g, m, ours(m));
}
function toHome(g: Game, m: MissionState) {
  goal(m, "home").open = true;
  m.orders = "Fly home and land on the big green field";
  m.air!.rounds = Math.max(m.air!.rounds, 300);
  open(g, m, "home");
  // The man who led them has the players to himself.
  if (foes(m).some((p) => p.kind === "triplane")) news(g, "ace", 1);
  else callScouts(g, m, ours(m), 1, "triplane");
}
function fresh(g: Game, m: MissionState, first: boolean) {
  const a = m.air!,
    // A new machine is already up and on its way over the lines.
    at = first
      ? { x: aerodrome.start.x, y: aerodrome.y + 1.75, z: aerodrome.start.z, yaw: aerodrome.start.yaw }
      : m.stage === "home"
        ? { x: 420, y: 330, z: 0, yaw: -Math.PI / 2 }
        : m.stage === "melee"
          ? { x: -260, y: 380, z: ours(m).z * 0.4, yaw: Math.PI / 2 }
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
    mark: undefined,
    rails: first,
    fire: undefined,
    engine: undefined,
    drift: { side: 0, up: 0 },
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
    news(g, "lost", a.spares);
  }
}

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
    const down = 3 - balloonsUp(a).length;
    // After the first they come for the players; after the second for the squadron as well.
    if (down >= 1 && !t.scouted) {
      t.scouted = 1;
      callScouts(g, m, own, onDifficulty(g, R.scouts));
    }
    if (down >= 2 && !t.raided) {
      t.raided = 1;
      callScouts(g, m, own, onDifficulty(g, R.raiders), "albatros", [5, 4]);
    }
    if (down >= 3) {
      goal(m, "balloons").done = true;
      g.emit({ type: "mission", phase: "goal", goal: "balloons", label: "Balloons", actor: a.pilot });
      toTrain(g, m);
    }
  }
  if (m.stage === "train" && runTrain(g, m, own)) {
    // Both of them away: the war goes on, and so does the flight, without it.
    if (t.train) {
      goal(m, "train").done = true;
      g.emit({ type: "mission", phase: "goal", goal: "train", label: "Ammunition train", actor: a.gunner });
    } else goal(m, "train").open = false;
    toMelee(g, m);
  }
  if (m.stage === "melee" && runMelee(g, m, own)) {
    goal(m, "dogfight").done = true;
    g.emit({ type: "mission", phase: "goal", goal: "dogfight", label: "Dogfight", actor: a.pilot });
    scatterCircus(m, g.tick);
    news(g, "fled");
    toHome(g, m);
  }
}
/** The gunner points at an enemy, and the pilot sees which. */
function pointOut(g: Game, m: MissionState, p: Soldier, look: { yaw: number; pitch: number }) {
  const eye = { x: p.x, y: p.y + 1.6, z: p.z },
    off = (q: V3) => {
      const w = toward(eye, q);
      return Math.hypot(angleDelta(look.yaw, w.yaw), w.pitch - look.pitch);
    };
  const near = foes(m)
    .filter((q) => apart(q, eye) < 1200 && off(q) < 0.4)
    .sort((x, y) => off(x) - off(y))[0];
  if (near) m.air!.mark = { id: near.id, at: g.tick };
}

export const dawnPatrol: MissionScript = {
  plan,
  bySelf: (g, _m, p) => crewBySelf(g, p),
  begin(g, m) {
    m.stage = "takeoff";
    // One of each pair of places has its balloon up today.
    const up = [0, 2, 4].map((k) => k + Math.floor(g.random() * 2));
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
      { ...place("balloons", "Balloons", { ...balloonSites[up[1]], y: R.balloonUp }, false), said: "ALL THREE BURNING · NOW THE TRAIN" },
      { ...place("train", "Ammunition train", railhead, false), said: "THE TRAIN IS GOING UP · TURN FOR HOME" },
      place("dogfight", "Dogfight", { x: 330, y: 380, z: 0 }, false),
      place("home", "Home", aerodrome, false),
    ];
    m.orders = "Take off with the squadron";
    Object.assign(m.tally, { planes: 10, score: 0, kills: 0, steady: 0, archieAt: 0 });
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
      balloons: up.map((id) => {
        const s = balloonSites[id];
        return { id, x: s.x, z: s.z, y: landHeight(s.x, s.z) + R.balloonUp, hp: R.balloonHp };
      }),
      sky: Math.floor(g.random() * 3) as 0 | 1 | 2,
      ...makeUpTrain(g, R.train.cars),
      winches: balloonSites.map(() => R.winchHp),
      drift: { side: 0, up: 0 },
      guns: airGuns.map((q) => (q.site === undefined || up.includes(q.site) ? 40 : 0)),
      falling: [],
    };
    fresh(g, m, true);
    musterSquadron(g, m);
    seats(g, m);
  },
  tick(g, m) {
    const a = m.air!,
      t = m.tally;
    if (!m.result) seats(g, m);
    const own = ours(m);
    signals(g, m);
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
          fresh(g, m, false);
          news(g, "back", a.spares);
        }
        if (m.result) return;
      }
    } else if (a.rails) rideRails(g, m, own);
    else {
      const met = advance(own, f, safeAim(own, a, a.aim), "brisfit", g.tick);
      a.speed = f.speed;
      a.ground = !!f.ground;
      if (met && !m.result) lose(g, m, "crash");
    }
    own.hp = a.hp;
    flySquadron(g, m, own);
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
      if (warned && a.winches[q.id] > 0) q.y = Math.max(landHeight(s.x, s.z) + R.balloonLow, q.y - onDifficulty(g, R.winch) / 30);
    }
    if (m.result) return;
    if (t.lostAt === undefined) groundFire(g, m, own);
    if (a.leak !== undefined && t.lostAt === undefined) a.hp = Math.max(0, a.hp - R.leaks / 30);
    if (a.hp <= 0) lose(g, m, "hit");
    m.clock = "FUEL";
    m.deadline ??= g.tick + onDifficulty(g, R.fuelSeconds) * 30;
    if (a.swap && g.tick - a.swap.at > R.swapTicks) a.swap = undefined;
    if (g.tick >= m.deadline) return finish(g, m, "failed", "You ran out of fuel");
    if (a.mark && !foes(m).some((q) => q.id === a.mark!.id && g.tick - a.mark!.at < R.marked)) a.mark = undefined;
    chapters(g, m);
    if (m.stage !== "home") return;
    runFire(g, m, own);
    if (a.engine === "dead") a.throttle = 0;
    // Home: on the grass and all but stopped. With no engine any field this side of the lines will do.
    if (a.ground && onAerodrome(own)) a.landed ??= g.tick;
    if (!a.ground || a.speed >= 5 || t.lostAt !== undefined) return;
    if (onAerodrome(own)) {
      goal(m, "home").done = true;
      finish(g, m, "won", t.kills ? `You landed safely and shot down ${t.kills}` : "You landed safely", homecoming.curtain);
    } else if (a.engine === "dead" && own.x < 0) {
      goal(m, "home").done = true;
      finish(g, m, "won", "You came down in a field, short of home", 7);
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
      if (a.rails) drift(a, own, c);
      else a.aim = { yaw: c.yaw, pitch: Math.max(-1, Math.min(1, c.pitch)) };
      // The stick keys are the soldier's own forward and back, turned by where he looks.
      const push = c.x * Math.sin(c.yaw) - c.z * Math.cos(c.yaw);
      if (!a.rails && Math.abs(push) > 0.2) a.throttle = Math.max(0, Math.min(1, a.throttle + Math.sign(push) * 0.7 * (1 / 30)));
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
    if (a.fire && c.interact && !idleHands) m.tally.beats = g.tick;
    const busy = !!a.fire && a.fire.out > 0,
      mend = !!c.interact && !idleHands && !a.fire && (a.leak !== undefined || a.hp < R.mended);
    if (mend) {
      if (a.leak !== undefined) {
        a.mending++;
        if (a.mending >= R.plugTicks) {
          a.leak = undefined;
          a.mending = 0;
          news(g, "plugged");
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
    if (c.order && !idleHands) pointOut(g, m, p, c);
    if (c.grenade && !idleHands) drop(g, m, own);
    return true;
  },
  play(g, m, p): Command | undefined {
    // Whoever else is down on the roll stands by: there are no flags up here to send him to.
    if (p.id !== m.partner) return { ...idle(), yaw: p.yaw };
    return p.id === m.air!.pilot ? flyBySelf(g, m, p) : gunBySelf(g, m, p);
  },
};
