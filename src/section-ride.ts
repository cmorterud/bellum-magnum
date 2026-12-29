// Your section in the car with you. When a player gets into his side's patrol
// car, or on its motorcycle, the nearest of his men take the seats left over:
// the wheel first if he hasn't got it, then the gun, then the seat beside the
// driver. They stay as long as he does and get out when he does. One at the
// wheel drives for the flag as any bot does (src/bot-sidecar.ts). An order to
// go somewhere (src/section.ts) comes first: men holding ground stay there,
// and men in the car get out for it once it is slow enough.
//
// Players who share a small side have no section (sectionSize). The bots near
// the car ride along with them instead, by the same rules but without orders.
// Players on foot by the car come first: a seat is kept for each.
import { carriedFlag } from "./ctf";
import { eyeHeightOf } from "./crouch";
import { armoured } from "./iron-rules";
import { inPatrol } from "./job-state";
import { dist } from "./map";
import { sectionOf, type Section } from "./section-roster";
import { board, exitPoint, leave, rideOf, seatAt, seatsOn, type SeatName, type Sidecar } from "./sidecar";
import type { V3 } from "./engine/vec";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const sectionRideRules = {
  // Men this near the car come to it, while it goes no faster than this, m/s.
  reach: 30,
  slow: 3,
  // They swing themselves in from this near the seat.
  board: 3,
  // Each other player on foot this near the car has a seat kept, the wheel first.
  wheel: 15,
  // A man at the wheel waits this long for comrades this near; the screen counts them.
  waitTicks: 5 * 30,
  waitReach: 12,
  // They get out one after another, this many ticks apart.
  outTicks: 8,
  // One who finds no way to his seat leaves it be for this long.
  balkTicks: 8 * 30,
};

export const standing = (p: Soldier | undefined): p is Soldier => !!p && p.hp > 0 && !p.downed;
/** A bot on his feet with nothing else in hand. */
export function free(g: Game, q: Soldier) {
  return (
    standing(q) &&
    !armoured(q) &&
    !g.humanPlayerIds.includes(q.id) &&
    !inPatrol(g, q.id) &&
    q.assaultId === null &&
    q.tank === undefined &&
    q.sidecar === undefined &&
    q.mountedGun === undefined &&
    q.loadout !== "emplacement" &&
    q.loadout !== "mortar" &&
    !carriedFlag(g, q)
  );
}

type Party = { bike: Sidecar; seats: Map<number, SeatName> };
const playersAboard = (g: Game, b: Sidecar) =>
  seatsOn(b).flatMap((s) => {
    const q = b.seats[s] === undefined ? undefined : g.players[b.seats[s]!];
    return q && g.humanPlayerIds.includes(q.id) && standing(q) ? [q] : [];
  });
const hasMen = (g: Game, p: Soldier) => !!g.sections[p.id]?.men.length;

/** The seats left over for bots, and which of these men are to take which. */
function shareSeats(g: Game, bike: Sidecar | undefined, men: () => Soldier[]): Party | undefined {
  const R = sectionRideRules;
  if (!bike || bike.state !== "ready" || bike.air !== undefined || Math.abs(bike.speed) > R.slow) return undefined;
  const open = seatsOn(bike)
    .filter((s) => bike.seats[s] === undefined)
    .slice(playersNear(g, bike));
  if (!open.length) return undefined;
  const near = men()
    .filter((q) => free(g, q) && dist(q, bike) < R.reach)
    .sort((a, b) => dist(a, bike) - dist(b, bike) || a.id - b.id);
  return { bike, seats: new Map(near.slice(0, open.length).map((q, i) => [q.id, open[i]])) };
}
const playersNear = (g: Game, bike: Sidecar) =>
  g.humanPlayerIds.filter((id) => {
    const q = g.players[id];
    return standing(q) && q.team === bike.team && q.sidecar === undefined && !carriedFlag(g, q) && dist(q, bike) < sectionRideRules.wheel;
  }).length;

/** Which of his men are to take which seat of the machine he is on. */
export function rideParty(g: Game, leader: Soldier, section: Section): Party | undefined {
  if (section.order.kind !== "form" || leader.sidecar === undefined || !standing(leader)) return undefined;
  return shareSeats(g, rideOf(g, leader)?.bike, () => section.men.map((m) => g.players[m.id]));
}

/** Players who share a side are on this machine, none with men of his own: any bot may ride along. */
export function takesAnyone(g: Game, b: Sidecar) {
  if (g.humanPlayerIds.filter((id) => g.players[id]?.team === b.team).length < 2) return false;
  const players = playersAboard(g, b);
  return players.length > 0 && !players.some((p) => hasMen(g, p));
}
// Bots with something more pressing in capture the flag than a lift.
const pressing = new Set(["carry", "escort", "intercept", "return", "recover", "man", "perch"]);
const balked = new WeakMap<Soldier, number>();
function alongParty(g: Game, b: Sidecar): Party | undefined {
  if (!takesAnyone(g, b)) return undefined;
  return shareSeats(g, b, () =>
    g.players.filter(
      (q) => q.team === b.team && !sectionOf(g, q.id) && g.tick >= (balked.get(q) ?? 0) && !pressing.has(g.ctf?.roles[q.id]?.kind ?? ""),
    ),
  );
}
/** Where a bot in nobody's section goes to ride along with players. */
export function alongGoal(g: Game, p: Soldier): V3 | undefined {
  for (const b of g.sidecars.list) {
    const goal = b.team === p.team ? rideGoal(g, p, alongParty(g, b)) : undefined;
    if (goal) return goal;
  }
  return undefined;
}
export const alongUnroutable = (g: Game, p: Soldier) => void balked.set(p, g.tick + sectionRideRules.balkTicks);

/** Where he goes to get in: the clear ground beside his seat. */
export function rideGoal(g: Game, p: Soldier, party: Party | undefined): V3 | undefined {
  const seat = party?.seats.get(p.id);
  return seat && exitPoint(g, party!.bike, seat);
}

// Bots who have ridden with players, until they are out.
const along = new WeakSet<Soldier>();
/** Whether he rides with the players he follows, or has no reason to be aboard any more (undefined: nobody's man). */
export function ridesWithLeader(g: Game, p: Soldier): boolean | undefined {
  if (carriedFlag(g, p)) return undefined;
  const mine = sectionOf(g, p.id);
  if (!mine) {
    const bike = rideOf(g, p)?.bike;
    return bike && takesAnyone(g, bike) ? true : along.has(p) ? false : undefined;
  }
  const leader = g.players[mine.leader];
  return mine.section.order.kind === "form" && standing(leader) && leader.sidecar === p.sidecar;
}

const onTheirWay = (g: Game, party: Party | undefined) =>
  party ? [...party.seats.keys()].filter((id) => dist(g.players[id], party.bike) < sectionRideRules.waitReach).length : 0;
/** How many bots are close by and on their way to a seat beside this player. */
export function comingAboard(g: Game, p: Soldier) {
  if (hasMen(g, p)) return onTheirWay(g, rideParty(g, p, g.sections[p.id]));
  const bike = rideOf(g, p)?.bike;
  return bike ? onTheirWay(g, alongParty(g, bike)) : 0;
}

const wheelSince = new WeakMap<Soldier, number>();
/** A man at the wheel gives players and comrades on their way a moment to get in. */
export function waitsForParty(g: Game, p: Soldier) {
  if (g.tick - (wheelSince.get(p) ?? -Infinity) > sectionRideRules.waitTicks) return false;
  const bike = rideOf(g, p)?.bike,
    mine = sectionOf(g, p.id);
  if (!bike) return false;
  return playersNear(g, bike) > 0 || (mine ? comingAboard(g, g.players[mine.leader]) : onTheirWay(g, alongParty(g, bike))) > 0;
}

function getOut(g: Game, q: Soldier, i: number) {
  const R = sectionRideRules,
    bike = rideOf(g, q)?.bike;
  if (bike && bike.air === undefined && Math.abs(bike.speed) < 1.5 && g.tick % (R.outTicks * 5) === i * R.outTicks) {
    leave(g, q);
    // Or the seat he was ordered to in capture the flag would have him straight back in.
    if (g.ctf) delete g.ctf.roles[q.id];
  }
}
function getIn(g: Game, party: Party) {
  for (const [id, seat] of party.seats) {
    const q = g.players[id],
      at = seatAt(party.bike, seat);
    if (dist(q, at) > sectionRideRules.board || Math.abs(q.y - party.bike.y) > 1.2 || q.mantle || q.fall) continue;
    // Not through the shed's wall.
    const eye = { x: q.x, y: q.y + eyeHeightOf(q), z: q.z };
    if (g.collision.ray(eye, { ...at, y: at.y + 0.9 }) < 0.98) continue;
    board(g, party.bike, q, seat);
    if (seat === "driver") wheelSince.set(q, g.tick);
  }
}
/** Once a tick for each player with a section: his men get in with him and out after him. */
export function advanceRide(g: Game, leader: Soldier, section: Section) {
  section.men.forEach((m, i) => {
    const q = g.players[m.id];
    if (q.sidecar !== undefined && ridesWithLeader(g, q) === false) getOut(g, q, i);
  });
  const party = rideParty(g, leader, section);
  if (party) getIn(g, party);
}
// Who was last sent to a seat, so that each looks up as he is.
const sent = new WeakMap<Sidecar, ReadonlySet<number>>();
/** Once a tick: bots in nobody's section get in with players who have none, and out after them. */
export function advanceAlong(g: Game) {
  for (const b of g.sidecars.list) {
    const open = takesAnyone(g, b);
    seatsOn(b).forEach((s, i) => {
      const q = b.seats[s] === undefined ? undefined : g.players[b.seats[s]!];
      if (!q || g.humanPlayerIds.includes(q.id) || sectionOf(g, q.id)) return;
      if (open) along.add(q);
      else if (ridesWithLeader(g, q) === false) getOut(g, q, i);
    });
    const party = open ? alongParty(g, b) : undefined,
      before = sent.get(b);
    if (party) {
      for (const id of party.seats.keys()) if (!before?.has(id)) g.players[id].nextThink = 0;
      getIn(g, party);
    }
    sent.set(b, new Set(party?.seats.keys()));
  }
  // Out by whatever way (hit, thrown, out of his seat for a player), he is his own man again.
  for (const q of g.players) if (q.sidecar === undefined) along.delete(q);
}
