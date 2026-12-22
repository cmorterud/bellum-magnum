// Eye in the Sky: two airmen are down between the lines on the Spring Offensive.
// One player rides the observer's seat of a two-seater circling overhead, with
// a Lewis gun and a rack of small bombs; everyone else goes out on foot, cuts
// the pilot loose, carries him in, and goes back for his observer. A player alone has the gun, and a scripted
// man makes the run (src/missions/stand-in.ts).
import { angleDelta, turnToward } from "../awareness";
import { idle, type Command } from "../command";
import type { V3 } from "../engine/vec";
import { artilleryExplosionProfile } from "../destruction";
import { dist, groundHeight } from "../map";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { weaponProfile } from "../weapons";
import { apart, bringOn, canStandAgain, enemies, goalInReach, hunters, onDifficulty, placeAt, players, sendAway, standing } from "./crew";
import { finish, hearten, open, recover } from "./flow";
import { missionPlayers } from "./stand-in";
import type { MissionGoal, MissionPlan, MissionScript, MissionState, Plane, Post } from "./types";

export const eyeRules = {
  // The two-seater's round: how wide, how high over the ground there, how fast (m/s), and how it leans into it.
  radius: 52,
  height: 30,
  speed: 17,
  bank: 0.3,
  // How fast the middle of the round follows the men on foot, a share a second.
  follows: 0.12,
  // The observer's place, from the middle of the aeroplane: behind the wings, his boots in the floor.
  seat: { back: 1.35, down: 0.6 },
  rounds: 1200,
  kick: 0.6,
  bombs: 8,
  bombEvery: 30,
  // A bomb this near one of his own men hurts him: he has been warned.
  ownReach: 6.5,
  ownHurt: 45,
  // What a machine gunner on the ground takes off the aeroplane a second, and how far he can reach.
  flak: { recruit: 0.4, regular: 0.5, veteran: 0.6 },
  flakReach: 125,
  flakGuns: { recruit: 1, regular: 2, veteran: 2 },
  flakEvery: 40 * 30,
  // Cutting the pilot out of the wreck, and taking him up again where he was let fall.
  cutTicks: 14 * 30,
  // Tying up the second man's leg.
  bindTicks: 8 * 30,
  liftTicks: 45,
  // How far behind his neck the other lies.
  slung: 0.3,
  // How much slower a man goes with another on his back.
  laden: 0.68,
  guards: { recruit: 2, regular: 3, veteran: 3 },
  // Men after the party on foot at once, for one of them and for each more, and how often more come and how many.
  most: { recruit: 4, regular: 5, veteran: 6 },
  mostEach: 1,
  waveEvery: { recruit: 14 * 30, regular: 13 * 30, veteran: 11 * 30 },
  wave: { recruit: 2, regular: 2, veteran: 3 },
  fuelSeconds: { recruit: 420, regular: 360, veteran: 330 },
  home: 4.5,
  // How near an enemy has to be for the scripted man to leave his work for him.
  minds: 14,
  // How long the scripted man lies low when he is badly hit.
  lies: 8 * 30,
  // Veteran: a scout comes for the two-seater. How far off it swings, how hard it bites and how much it takes.
  scoutFirst: 40 * 30,
  scoutEvery: 45 * 30,
  scoutHp: 110,
  scoutBite: 2.6,
  scoutReach: 75,
  scoutSize: 2.4,
};

// The wreck, and beside it the way in to whoever is stuck in it.
const wreck = { x: 29, z: -16.5 },
  stuck = { x: 27, z: -12.5 },
  // Where the pilot's observer crawled to.
  hollow = { x: 24, z: 22 },
  lines = { x: -43, z: -13 };
const guards: { x: number; z: number; yaw: number }[] = [
  { x: 31, z: -9, yaw: -Math.PI / 2 },
  { x: 30, z: -20, yaw: -Math.PI / 2 },
  { x: 20, z: -20, yaw: -Math.PI / 2 },
  { x: 36, z: -14, yaw: -Math.PI / 2 },
  { x: 14, z: -8, yaw: -Math.PI / 2 },
  { x: 22, z: -4, yaw: -Math.PI / 2 },
];
// Where the machine guns that reach for the aeroplane are set up, and where the rest come from.
const flakPits = [
  { x: 44, z: 14 },
  { x: 40, z: -42 },
  { x: 12, z: 28 },
  { x: 8, z: -46 },
];
const doors = [
  { x: 58, z: -24 },
  { x: 60, z: 2 },
  { x: 56, z: -44 },
  { x: 50, z: 26 },
  { x: 16, z: -58 },
  { x: 14, z: 42 },
];
const on = (g: Pick<Game, "map">, s: { x: number; z: number; yaw?: number }): Post => ({ ...s, y: groundHeight(s.x, s.z, g.map) });

const plan: MissionPlan = {
  id: "eye-in-the-sky",
  team: "blue",
  seats: 4,
  crew: 20,
  cutters: true,
  start: [0, 1, 2, 3].map((i) => ({ x: lines.x - (i % 2) * 1.6, y: 0, z: lines.z + (i - 1.5) * 1.8, yaw: Math.PI / 2 })),
  seconds: 10 * 60,
};

/** The players on foot, or the man who makes the run for a player alone. */
const afoot = (g: Game) => players(g).filter((p) => !p.aloft);
const observer = (g: Game) => players(g).find((p) => p.aloft && p.hp > 0);
const goal = (m: MissionState, id: string) => m.goals.find((q) => q.id === id)!;
const carrier = (g: Game, m: MissionState) => (m.tally.pilot === undefined ? undefined : g.players[m.tally.pilot]);

// The aeroplane at this tick of its round.
function fly(g: Game, m: MissionState) {
  const R = eyeRules,
    t = m.tally,
    men = afoot(g).filter((p) => p.hp > 0);
  if (men.length) {
    const x = men.reduce((s, p) => s + p.x, 0) / men.length,
      z = men.reduce((s, p) => s + p.z, 0) / men.length;
    // A little ahead of them, on the enemy's side.
    t.cx += ((x + 12 - t.cx) * R.follows) / 30;
    t.cz += ((z - t.cz) * R.follows) / 30;
  }
  t.round += R.speed / R.radius / 30;
  const was = m.planes?.find((p) => p.id === 1),
    x = t.cx + Math.cos(t.round) * R.radius,
    z = t.cz + Math.sin(t.round) * R.radius,
    y = 2 + R.height + Math.sin(g.tick / 70) * 0.8;
  const own: Plane = {
    id: 1,
    side: "ours",
    x,
    y,
    z,
    yaw: t.round + Math.PI,
    pitch: 0,
    roll: R.bank,
    vx: was ? x - was.x : 0,
    vy: was ? y - was.y : 0,
    vz: was ? z - was.z : 0,
    turn: R.speed / R.radius / 30,
    at: g.tick,
  };
  m.planes = [own, ...(m.planes ?? []).filter((p) => p.id !== 1)];
  return own;
}

// The scout that comes for them on Veteran: long swings past the two-seater, guns
// going whenever its nose is on them.
function scout(g: Game, m: MissionState, own: Plane) {
  const R = eyeRules,
    t = m.tally;
  let s = m.planes!.find((p) => p.side === "theirs");
  if (!s) {
    if (g.botSettings.difficulty !== "veteran" || g.tick < (t.scoutAt ??= g.tick + R.scoutFirst)) return;
    s = {
      id: 2,
      side: "theirs",
      x: own.x + 160,
      y: own.y + 30,
      z: own.z,
      yaw: 0,
      pitch: 0,
      roll: 0,
      vx: 0,
      vy: 0,
      vz: 0,
      turn: 0,
      at: g.tick,
    };
    m.planes!.push(s);
    t.scoutHp = R.scoutHp;
    t.scoutFrom = g.tick;
    g.emit({ type: "mission", phase: "scout" });
  }
  const before = { x: s.x, y: s.y, z: s.z, yaw: s.yaw };
  if (t.scoutHp <= 0) {
    // Going down, turning on itself, till it meets the ground.
    s.yaw += 0.09;
    s.pitch = Math.max(-1.1, s.pitch - 0.02);
    s.x += Math.sin(s.yaw) * 0.5;
    s.z -= Math.cos(s.yaw) * 0.5;
    s.y -= 0.5;
    if (s.y <= groundHeight(s.x, s.z, g.map) + 1) {
      g.explode({ x: s.x, y: groundHeight(s.x, s.z, g.map) + 0.5, z: s.z }, -1, null, artilleryExplosionProfile);
      m.planes = m.planes!.filter((p) => p !== s);
      t.scoutAt = g.tick + R.scoutEvery;
      return;
    }
  } else {
    const a = ((g.tick - t.scoutFrom) / 30) * 0.55,
      far = Math.max(0, 1 - (g.tick - t.scoutFrom) / 120) * 90;
    s.x = own.x + Math.cos(a) * (62 + far);
    s.z = own.z + Math.sin(2 * a) * 26;
    s.y = own.y + 7 + Math.sin(a * 1.7) * 6 + far * 0.3;
    if (dist(s, before) > 0.01) {
      s.yaw = Math.atan2(s.x - before.x, before.z - s.z);
      s.pitch = Math.atan2(s.y - before.y, dist(s, before));
    }
    s.roll = Math.max(-1, Math.min(1, angleDelta(before.yaw, s.yaw) * 14));
    const off = Math.abs(angleDelta(s.yaw, Math.atan2(own.x - s.x, s.z - own.z)));
    if (dist(s, own) < R.scoutReach && off < 0.55) {
      t.plane -= R.scoutBite / 30;
      if (g.tick % 4 === 0) tracer(g, s, own);
    }
    // The observer's rounds that pass close enough go into it.
    const gunner = observer(g);
    for (const b of g.projectiles) {
      if (b.actor !== gunner?.id || Math.hypot(b.x - s.x, b.y - s.y, b.z - s.z) > 12) continue;
      if (passes(b, s) < R.scoutSize) {
        t.scoutHp -= 11;
        b.remaining = 0;
      }
    }
    if (t.scoutHp <= 0) g.emit({ type: "mission", phase: "downedScout" });
  }
  s.vx = s.x - before.x;
  s.vy = s.y - before.y;
  s.vz = s.z - before.z;
  s.turn = angleDelta(before.yaw, s.yaw);
  s.at = g.tick;
}
/** How near a round in flight comes to a point within the last tick's flight. */
export function passes(b: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, at: V3) {
  const x = b.vx / 30,
    y = b.vy / 30,
    z = b.vz / 30,
    l = x * x + y * y + z * z || 1;
  const dx = at.x - b.x,
    dy = at.y - b.y,
    dz = at.z - b.z,
    u = Math.max(-1, Math.min(1, (dx * x + dy * y + dz * z) / l));
  return Math.hypot(dx - x * u, dy - y * u, dz - z * u);
}
// A round to be seen going by, which does no harm of its own: what is coming at the aeroplane is counted, not aimed.
function tracer(g: Game, from: V3, to: V3) {
  const aim = { x: to.x + (g.random() - 0.5) * 7, y: to.y + (g.random() - 0.5) * 5, z: to.z + (g.random() - 0.5) * 7 };
  const l = Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z) || 1,
    speed = 240;
  g.projectiles.push({
    origin: { x: from.x, y: from.y, z: from.z },
    weaponId: "Machine gun fire",
    id: ++g.projectileSequence,
    damage: 0.01,
    actor: -1,
    team: "red",
    x: from.x,
    y: from.y,
    z: from.z,
    vx: ((aim.x - from.x) / l) * speed,
    vy: ((aim.y - from.y) / l) * speed,
    vz: ((aim.z - from.z) / l) * speed,
    remaining: l + 40,
    bornAt: g.tick,
  });
}

const guns = (g: Game, m: MissionState) => enemies(g).filter((p) => p.hp > 0 && m.roles[p.id]?.kind === "flak");
function flak(g: Game, m: MissionState, own: Plane) {
  const R = eyeRules;
  for (const p of guns(g, m)) {
    if (dist(p, own) > R.flakReach) continue;
    // He has to have his gun round on them.
    if (Math.abs(angleDelta(p.yaw, Math.atan2(own.x - p.x, p.z - own.z))) > 0.25) continue;
    m.tally.plane -= onDifficulty(g, R.flak) / 30;
    if ((g.tick + p.id * 7) % 90 < 55 && g.tick % 4 === 0) tracer(g, { x: p.x, y: p.y + 1.3, z: p.z }, own);
  }
  if (g.tick < m.tally.flakAt || guns(g, m).length >= onDifficulty(g, R.flakGuns)) return;
  m.tally.flakAt = g.tick + R.flakEvery;
  const near = (s: { x: number; z: number }) => Math.min(...afoot(g).map((p) => dist(p, s)));
  const pit = flakPits.filter((s) => near(s) > 18 && !guns(g, m).some((p) => dist(p, s) < 6))[Math.floor(g.random() * 3)] ?? flakPits[0];
  if (near(pit) > 14) bringOn(g, m, on(g, pit), { kind: "flak" });
}

// More of them come over for the men on foot, from whichever side is not too near.
function wave(g: Game, m: MissionState) {
  const R = eyeRules,
    men = afoot(g).filter((p) => p.hp > 0);
  if (!men.length || g.tick < m.tally.next) return;
  // Once the pilot is out they want him back.
  const pressed = m.stage !== "out" ? 0.8 : 1;
  m.tally.next = g.tick + Math.round(onDifficulty(g, R.waveEvery) * pressed);
  const most = onDifficulty(g, R.most) + R.mostEach * (men.length - 1);
  const near = (s: { x: number; z: number }) => Math.min(...men.map((p) => dist(p, s)));
  const door = doors
    .filter((s) => near(s) > 24)
    .sort((a, b) => near(a) - near(b))
    .slice(0, 3)[Math.floor(g.random() * 3)];
  if (!door) return;
  for (let i = 0; i < onDifficulty(g, R.wave) && hunters(g, m).length < most; i++)
    bringOn(g, m, on(g, { x: door.x + i * 1.5, z: door.z + ((i % 2) - 0.5) * 3 }), { kind: "hunt" });
}

// The wounded pilot in the wreck: a man of ours who lies there to be fetched.
function layPilot(g: Game, m: MissionState, at: V3) {
  const spare = g.players.find((p) => p.team === plan.team && !players(g).includes(p) && (p.away || p.id === m.tally.casualty));
  if (!spare) return;
  m.tally.casualty = spare.id;
  placeAt(g, spare, { x: at.x, y: groundHeight(at.x, at.z, g.map), z: at.z, yaw: Math.PI / 2 });
  // Out of the fight: nobody shoots at him, and nothing more can happen to him.
  spare.aloft = true;
  spare.unarmed = true;
  spare.prone = true;
}
// Across the shoulders of whoever has him.
function sling(p: Soldier | undefined, bearer: Soldier) {
  if (!p) return;
  const low = bearer.downed || bearer.prone ? 0.35 : bearer.crouched ? 0.85 : 1.3;
  p.x = bearer.x - Math.sin(bearer.yaw) * eyeRules.slung;
  p.z = bearer.z + Math.cos(bearer.yaw) * eyeRules.slung;
  p.y = bearer.y + low;
  p.yaw = bearer.yaw + Math.PI / 2;
  p.fall = p.hop = null;
  p.vx = p.vz = 0;
}
function dropPilot(g: Game, m: MissionState, at: V3) {
  delete m.tally.pilot;
  delete m.tally.atX;
  delete m.tally.atZ;
  const q = goal(m, "pilot");
  Object.assign(q, { x: at.x, y: at.y, z: at.z, ticks: eyeRules.liftTicks, progress: 0, done: false, open: true, verb: "TAKE HIM UP" });
  goal(m, "home").open = false;
  layPilot(g, m, at);
  m.orders = "He is lying out there. Take him up again";
}

// One of them is in: back out for the other, or home for good.
function home(g: Game, m: MissionState) {
  delete m.tally.pilot;
  delete m.tally.atX;
  delete m.tally.atZ;
  const casualty = g.players[m.tally.casualty];
  if (casualty) sendAway(casualty);
  if (m.tally.saved) return finish(g, m, "won", "Both of them are in", 6);
  m.tally.saved = 1;
  // One in gives them the heart to get up once more.
  m.winds++;
  const at = on(g, hollow);
  Object.assign(goal(m, "pilot"), {
    label: "His observer",
    verb: "TIE UP HIS LEG",
    x: at.x,
    y: at.y,
    z: at.z,
    ticks: eyeRules.bindTicks,
    progress: 0,
    done: false,
    open: true,
  });
  goal(m, "home").open = false;
  layPilot(g, m, at);
  m.orders = "The pilot says his observer crawled off to the right. Go back for him";
  m.tally.bombs = Math.min(eyeRules.bombs, m.tally.bombs + 4);
  hearten(g);
  open(g, m, "again");
}

function seat(g: Game, m: MissionState) {
  const humans = g.humanPlayerIds.map((id) => g.players[id]).filter((p) => p && p.hp > 0);
  let gunner = humans.find((p) => p.aloft);
  if (!gunner && humans.length) {
    // One man flies, turn about from go to go; the rest walk.
    gunner = humans[(m.attempt ?? 0) % humans.length];
    if (g.tick > 1 && humans.length > 1) gunner = humans.find((p) => p.downed) ?? gunner;
  }
  // Whatever kit he picked, he has the Lewis gun up there.
  if (gunner && (!gunner.aloft || gunner.loadout !== "support")) {
    g.selectLoadout(gunner, "support");
    placeAt(g, gunner, { x: gunner.x, y: gunner.y, z: gunner.z, yaw: gunner.aloft ? gunner.yaw : Math.PI / 2 });
    gunner.aloft = true;
    gunner.reserve = eyeRules.rounds;
  }
  // With nobody on foot, a man of ours makes the run.
  if (humans.length === 1 && m.partner === undefined) {
    const spare = g.players.find((p) => p.team === plan.team && p.away && !g.humanPlayerIds.includes(p.id));
    if (spare) {
      m.partner = spare.id;
      placeAt(g, spare, on(g, plan.start[1]));
    }
  } else if (humans.length > 1 && m.partner !== undefined) {
    // A second player has come: the run is his.
    const p = g.players[m.partner];
    m.partner = undefined;
    if (m.tally.pilot === p.id) dropPilot(g, m, on(g, p));
    sendAway(p);
  }
}

// The scripted man's own head, one for each battle.
const brains = new WeakMap<Game, ReturnType<typeof missionPlayers>>();

export const eyeInTheSky: MissionScript = {
  plan,
  begin(g, m) {
    m.stage = "out";
    const at = on(g, wreck);
    m.goals = [
      {
        id: "pilot",
        label: "Pilot",
        verb: "CUT HIM LOOSE",
        mark: "FETCH",
        said: "HE IS OUT · BRING HIM IN",
        ...on(g, stuck),
        reach: 2.6,
        ticks: eyeRules.cutTicks,
        progress: 0,
        open: true,
        done: false,
      },
      {
        id: "home",
        label: "Your line",
        verb: "",
        mark: "HOME",
        ...on(g, lines),
        reach: 3,
        ticks: 1,
        progress: 0,
        open: false,
        done: false,
        place: true,
      },
    ] satisfies MissionGoal[];
    for (const p of players(g)) p.y = groundHeight(p.x, p.z, g.map);
    m.orders = "Two airmen are down in the open. One of you covers from the air, the rest bring them in";
    Object.assign(m.tally, { plane: 100, bombs: eyeRules.bombs, round: 2.4, cx: -14, cz: -13, next: 12 * 30, flakAt: 20 * 30, bombAt: 0 });
    m.planes = [
      {
        id: 3,
        side: "wreck",
        x: at.x,
        y: at.y + 0.75,
        z: at.z,
        yaw: 1.2,
        pitch: -0.3,
        roll: 0.32,
        vx: 0,
        vy: 0,
        vz: 0,
        turn: 0,
        at: 0,
      },
    ];
    seat(g, m);
    layPilot(g, m, goal(m, "pilot"));
    for (const s of guards.slice(0, onDifficulty(g, eyeRules.guards))) bringOn(g, m, on(g, s), { kind: "post", at: on(g, s) });
  },
  tick(g, m) {
    if (!m.result) seat(g, m);
    const own = fly(g, m);
    if (m.result) return;
    m.clock = "FUEL";
    m.deadline ??= g.tick + onDifficulty(g, eyeRules.fuelSeconds) * 30;
    recover(g);
    flak(g, m, own);
    scout(g, m, own);
    wave(g, m);
    const gunner = observer(g);
    for (const e of g.events)
      if (e.type === "grenadeExplosion" && gunner && e.actor === gunner.id)
        for (const p of afoot(g)) {
          const d = Math.hypot(p.x - e.at.x, p.z - e.at.z);
          if (p.hp > 0 && d < eyeRules.ownReach)
            g.damage(p, eyeRules.ownHurt * (1 - d / eyeRules.ownReach) + 8, -1, null, {
              kind: "grenade",
              weapon: "Our own bomb",
              from: e.at,
            });
        }
    const bearer = carrier(g, m);
    if (bearer) {
      const t = m.tally,
        last = { x: t.atX ?? bearer.x, z: t.atZ ?? bearer.z };
      // Lost, gone, or back beside a friend as another man: the airman stays where he last had him.
      if (bearer.hp <= 0 || bearer.away || dist(bearer, last) > 3) dropPilot(g, m, on(g, last));
      else if (standing(bearer) && dist(bearer, goal(m, "home")) < eyeRules.home) home(g, m);
      else {
        t.atX = bearer.x;
        t.atZ = bearer.z;
        sling(g.players[t.casualty], bearer);
      }
    }
    if (m.result) return;
    if (m.tally.plane <= 0) finish(g, m, "failed", "They shot the aeroplane down");
    else if (g.tick >= m.deadline) finish(g, m, "failed", "The fuel ran out");
    else if (!afoot(g).some((p) => standing(p) || canStandAgain(g, p))) finish(g, m, "failed", "Nobody is left to bring them in");
  },
  done(g, m, q, by) {
    if (q.id !== "pilot") return;
    m.tally.pilot = by.id;
    goal(m, "home").open = true;
    m.orders = "Bring him in to your line, and keep them off the man who has him";
    // Taken up again after a fall: nothing new.
    if (m.stage === "home" || m.stage === "home again") return;
    hearten(g);
    open(g, m, m.stage === "again" ? "home again" : "home");
  },
  carry(g, m, p, c) {
    if (!p.aloft) {
      // With a man on his back he can't run, climb fast or use a rifle.
      if (m.tally.pilot === p.id && !p.downed) {
        c.sprint = c.prone = c.grenade = c.smoke = c.melee = false;
        c.x *= eyeRules.laden;
        c.z *= eyeRules.laden;
        if (p.equippedSlot !== "sidearm") c.equip = "sidearm";
        else c.equip = undefined;
      }
      return false;
    }
    const own = m.planes!.find((q) => q.id === 1);
    if (!own) return true;
    p.x = own.x - Math.sin(own.yaw) * eyeRules.seat.back;
    p.z = own.z + Math.cos(own.yaw) * eyeRules.seat.back;
    p.y = own.y - eyeRules.seat.down;
    p.vx = p.vz = 0;
    p.hp = 100;
    p.crouched = p.prone = false;
    p.fall = p.hop = p.mantle = p.melee = null;
    // The gun's ring takes most of its kick.
    p.recoilPitch *= eyeRules.kick;
    p.recoilYaw *= eyeRules.kick;
    p.triggerPressed = c.fire && !m.result;
    p.triggerHeld = c.fire;
    const profile = weaponProfile(p);
    if (p.reloadAt && g.tick >= p.reloadAt) {
      const n = Math.min(profile.magazine - p.ammo, p.reserve);
      p.ammo += n;
      p.reserve -= n;
      p.reloadAt = 0;
    } else if (!p.reloadAt && p.ammo < profile.magazine && p.reserve > 0 && (c.reload || p.ammo === 0)) {
      p.reloadAt = g.tick + profile.reloadTicks;
      g.emit({ type: "reload", actor: p.id });
    }
    if (c.grenade && !m.result && m.tally.bombs > 0 && g.tick >= m.tally.bombAt) {
      m.tally.bombs--;
      m.tally.bombAt = g.tick + eyeRules.bombEvery;
      const bomb = {
        id: ++g.grenadeSequence,
        actor: p.id,
        team: p.team,
        x: own.x,
        y: own.y - 1.6,
        z: own.z,
        // It leaves with some of the aeroplane's way on it, and is thrown toward where he looks.
        vx: own.vx * 12 + Math.sin(c.yaw) * 14 * Math.cos(c.pitch),
        vy: -6,
        vz: own.vz * 12 - Math.cos(c.yaw) * 14 * Math.cos(c.pitch),
        bornAt: g.tick,
        explodeAt: g.tick + 8 * 30,
        kind: "rifle" as const,
      };
      g.grenades.push(bomb);
      g.emit({
        type: "grenadeThrow",
        actor: p.id,
        grenade: bomb.id,
        from: { x: bomb.x, y: bomb.y, z: bomb.z },
        velocity: { x: bomb.vx, y: bomb.vy, z: bomb.vz },
        explodeAt: bomb.explodeAt,
        launched: true,
      });
    }
    return true;
  },
  play(g, m, p): Command | undefined {
    if (p.id === m.partner) {
      let brain = brains.get(g);
      if (!brain) brains.set(g, (brain = missionPlayers()));
      const c = brain(g, p);
      // At the job he leaves anyone not on top of him to the gun overhead.
      const close = enemies(g).some((q) => q.hp > 0 && dist(q, p) < eyeRules.minds);
      if (!p.downed && !close && goalInReach(g, p)) {
        c.x = c.z = 0;
        c.fire = c.aim = c.sprint = false;
        c.interact = c.crouch = true;
      }
      // Badly hit, he goes to ground till the gun overhead has seen to it, but not for ever.
      if (p.hp < 40 && !m.tally.lowAt) m.tally.lowAt = g.tick;
      if (p.hp > 85) m.tally.lowAt = 0;
      if (m.tally.lowAt && !p.downed && g.tick - m.tally.lowAt < eyeRules.lies && !c.interact) {
        c.x = c.z = 0;
        c.sprint = false;
        c.prone = m.tally.pilot !== p.id;
        c.crouch = true;
      }
      return c;
    }
    if (p.id === m.tally.casualty) return { ...idle(), yaw: p.yaw, prone: true };
    const role = m.roles[p.id],
      own = m.planes?.find((q) => q.id === 1);
    if (role?.kind !== "flak" || !own) return undefined;
    // Anyone who gets close on foot matters more than the aeroplane.
    if (afoot(g).some((q) => standing(q) && apart(q, p) < 16)) return undefined;
    p.target = -1;
    p.mode = "Firing at the aeroplane";
    return {
      ...idle(),
      yaw: turnToward(p.yaw, Math.atan2(own.x - p.x, p.z - own.z), 0.07),
      pitch: Math.min(1, Math.atan2(own.y - p.y, dist(own, p))),
      aim: true,
      crouch: true,
    };
  },
};
