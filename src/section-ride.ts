// Your section in the car with you. When a player gets into his side's patrol
// car, or on its motorcycle, the nearest of his men take the seats left over:
// the wheel first if he hasn't got it, then the gun, then the seat beside the
// driver. They stay as long as he does and get out when he does. One at the
// wheel drives for the flag as any bot does (src/bot-sidecar.ts). An order to
// go somewhere (src/section.ts) comes first: men holding ground stay there,
// and men in the car get out for it once it is slow enough.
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
  // Another player this near the car has the first call on the wheel.
  wheel: 15,
  // A man at the wheel waits this long for comrades this near; the screen counts them.
  waitTicks: 5 * 30,
  waitReach: 12,
  // They get out one after another, this many ticks apart.
  outTicks: 8,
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
/** Which of his men are to take which seat of the machine he is on. */
export function rideParty(g: Game, leader: Soldier, section: Section): Party | undefined {
  const R = sectionRideRules;
  if (section.order.kind !== "form" || leader.sidecar === undefined || !standing(leader)) return undefined;
  const bike = rideOf(g, leader)?.bike;
  if (!bike || bike.state !== "ready" || bike.air !== undefined || Math.abs(bike.speed) > R.slow) return undefined;
  const open = seatsOn(bike).filter(
    (s) =>
      bike.seats[s] === undefined &&
      !(
        s === "driver" &&
        g.humanPlayerIds.some((id) => {
          const q = g.players[id];
          return standing(q) && q.team === bike.team && q.sidecar === undefined && !carriedFlag(g, q) && dist(q, bike) < R.wheel;
        })
      ),
  );
  if (!open.length) return undefined;
  const men = section.men
    .map((m) => g.players[m.id])
    .filter((q) => free(g, q) && dist(q, bike) < R.reach)
    .sort((a, b) => dist(a, bike) - dist(b, bike) || a.id - b.id);
  return { bike, seats: new Map(men.slice(0, open.length).map((q, i) => [q.id, open[i]])) };
}
/** Where he goes to get in: the clear ground beside his seat. */
export function rideGoal(g: Game, p: Soldier, party: Party | undefined): V3 | undefined {
  const seat = party?.seats.get(p.id);
  return seat && exitPoint(g, party!.bike, seat);
}

/** Whether he rides with the player he follows, or has no reason to be aboard any more (undefined: nobody's man). */
export function ridesWithLeader(g: Game, p: Soldier): boolean | undefined {
  const mine = sectionOf(g, p.id);
  if (!mine || carriedFlag(g, p)) return undefined;
  const leader = g.players[mine.leader];
  return mine.section.order.kind === "form" && standing(leader) && leader.sidecar === p.sidecar;
}

/** How many of his men are close by and on their way to a seat. */
export function comingAboard(g: Game, leader: Soldier) {
  const section = g.sections[leader.id],
    party = section && rideParty(g, leader, section);
  return party ? [...party.seats.keys()].filter((id) => dist(g.players[id], party.bike) < sectionRideRules.waitReach).length : 0;
}

const wheelSince = new WeakMap<Soldier, number>();
/** A man at the wheel gives comrades on their way a moment to get in. */
export function waitsForParty(g: Game, p: Soldier) {
  const mine = sectionOf(g, p.id);
  if (!mine || g.tick - (wheelSince.get(p) ?? -Infinity) > sectionRideRules.waitTicks) return false;
  return comingAboard(g, g.players[mine.leader]) > 0;
}

/** Once a tick for each player with a section: his men get in with him and out after him. */
export function advanceRide(g: Game, leader: Soldier, section: Section) {
  const R = sectionRideRules;
  section.men.forEach((m, i) => {
    const q = g.players[m.id];
    if (q.sidecar === undefined || ridesWithLeader(g, q) !== false) return;
    const bike = rideOf(g, q)?.bike;
    if (bike && bike.air === undefined && Math.abs(bike.speed) < 1.5 && g.tick % (R.outTicks * 5) === i * R.outTicks) leave(g, q);
  });
  const party = rideParty(g, leader, section);
  if (!party) return;
  for (const [id, seat] of party.seats) {
    const q = g.players[id],
      at = seatAt(party.bike, seat);
    if (dist(q, at) > R.board || Math.abs(q.y - party.bike.y) > 1.2 || q.mantle || q.fall) continue;
    // Not through the shed's wall.
    const eye = { x: q.x, y: q.y + eyeHeightOf(q), z: q.z };
    if (g.collision.ray(eye, { ...at, y: at.y + 0.9 }) < 0.98) continue;
    board(g, party.bike, q, seat);
    if (seat === "driver") wheelSince.set(q, g.tick);
  }
}
