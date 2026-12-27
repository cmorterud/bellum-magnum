// Who sits where in the Dawn Patrol's two-seaters. A player alone has a scripted
// man with him, and a second takes that man's seat. The third takes over another
// machine of the squadron with a scripted man of his own, and the fourth joins him.
import { angleDelta } from "../../awareness";
import type { Game } from "../../simulation";
import { placeAt, sendAway } from "../crew";
import type { FlightCrew, MissionState } from "../types";
import { disband, newCrew } from "./crews";
import { news } from "./planes";
import { patrolRules as R, plan } from "./rules";
import { crewOf } from "./state";

const nobody = -1;
const both = ["pilot", "gunner"] as const;

export function seats(g: Game, m: MissionState) {
  const a = m.air!,
    humans = g.humanPlayerIds.filter((id) => g.players[id] && g.players[id].hp > 0),
    begins = !a.crews.length;
  if (!humans.length && !begins) return;
  let crewmen = (m.crewmen ?? []).filter((id) => !humans.includes(id));
  for (const c of a.crews) for (const seat of both) if (!humans.includes(c[seat]) && !crewmen.includes(c[seat])) c[seat] = nobody;
  for (const id of humans) {
    if (crewOf(m, id)) continue;
    let c = a.crews.find((q) => both.some((seat) => !humans.includes(q[seat])));
    if (!c) {
      c = newCrew(g, m);
      if (!begins) news(g, "joined", undefined, c);
    }
    c[humans.includes(c.pilot) ? "gunner" : "pilot"] = id;
  }
  if (begins && !a.crews.length) newCrew(g, m);
  // A crew nobody plays in flies on as one of the squadron.
  for (const c of [...a.crews]) if (a.crews.length > 1 && !humans.includes(c.pilot) && !humans.includes(c.gunner)) disband(g, m, c);
  // They take turns at the stick from go to go.
  if (begins && (m.attempt ?? 0) % 2) for (const c of a.crews) if (humans.includes(c.gunner)) [c.pilot, c.gunner] = [c.gunner, c.pilot];
  for (const c of a.crews)
    for (const seat of both) {
      if (c[seat] !== nobody) continue;
      const spare = g.players.find(
        (p) => p.team === plan.team && !humans.includes(p.id) && !g.humanPlayerIds.includes(p.id) && !crewmen.includes(p.id),
      );
      if (!spare) continue;
      crewmen.push(spare.id);
      placeAt(g, spare, plan.start[1]);
      c[seat] = spare.id;
    }
  for (const id of crewmen) if (!crewOf(m, id)) sendAway(g.players[id]);
  crewmen = crewmen.filter((id) => crewOf(m, id));
  m.crewmen = crewmen.length ? crewmen : undefined;
  for (const id of a.crews.flatMap((c) => [c.pilot, c.gunner])) {
    const p = g.players[id];
    if (!p || (p.aloft && p.loadout === "support")) continue;
    g.selectLoadout(p, "support");
    placeAt(g, p, plan.start[0]);
    p.aloft = true;
    p.reserve = R.lewis.reserve;
  }
}
export function changeSeats(g: Game, c: FlightCrew) {
  [c.pilot, c.gunner] = [c.gunner, c.pilot];
  c.swap = undefined;
  news(g, "seats", undefined, c);
}

/** Whether his own wings and pilot are in the way of the observer's gun. */
export function blocked(own: { yaw: number; pitch: number }, look: { yaw: number; pitch: number }) {
  return Math.abs(angleDelta(own.yaw, look.yaw)) < 0.5 && look.pitch - own.pitch < 0.42;
}
