// Who sits where in the Dawn Patrol's two-seater. One player has the scripted man with him; a second takes the empty seat.
import { angleDelta } from "../../awareness";
import type { Game } from "../../simulation";
import { placeAt, sendAway } from "../crew";
import type { MissionState } from "../types";
import { news } from "./planes";
import { patrolRules as R, plan } from "./rules";

export function seats(g: Game, m: MissionState) {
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
export function changeSeats(g: Game, m: MissionState) {
  const a = m.air!;
  [a.pilot, a.gunner] = [a.gunner, a.pilot];
  a.swap = undefined;
  news(g, "seats");
}

/** Whether his own wings and pilot are in the way of the observer's gun. */
export function blocked(own: { yaw: number; pitch: number }, look: { yaw: number; pitch: number }) {
  return Math.abs(angleDelta(own.yaw, look.yaw)) < 0.5 && look.pitch - own.pitch < 0.42;
}
