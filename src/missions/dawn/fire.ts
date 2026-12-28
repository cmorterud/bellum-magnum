// The last trouble of the Dawn Patrol: on the way home the engine catches fire.
// The observer climbs out along the wing and beats it down while the pilot
// holds her straight; then the engine gives out, and there is one glide to the
// field. The whole squadron comes in behind them.
import { aerodrome, landHeight } from "../../flight/land";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { FlightCrew, MissionState, Plane } from "../types";
import { flat, news, setPlane } from "./planes";
import { isAce } from "./ace";
import { callScouts } from "./foes";
import { flyingCrews, foes, mates } from "./state";
import { homecoming, patrolRules as R } from "./rules";

const F = R.fire;
/** Whether she can still reach the field from here with no engine. */
export const inGlide = (own: Pick<Plane, "x" | "y" | "z">) => flat(own, aerodrome) - 180 < (own.y - aerodrome.y) * F.glides;

/** How hard she is being thrown about, for a man out on her wing: over 1 he can only hold on. */
export const rough = (own: Pick<Plane, "turn" | "nod">) => Math.hypot(own.turn * 30, (own.nod ?? 0) * 30) / F.holdsOn;

function catches(g: Game, m: MissionState, c: FlightCrew, own: Plane) {
  m.tally.burnt = 1;
  c.hp = Math.max(c.hp, F.least);
  c.leak = undefined;
  c.fire = { left: 1, out: 0 };
  const watched = flyingCrews(m).some((q) => q.c !== c && !q.c.safe);
  m.orders = watched ? "One plane is on fire. The other keeps the enemy off it" : "Put out the fire. Then land on the big green field";
  news(g, "fire", undefined, c);
  // They think she is done for; or, with somebody there to stop them, they come to make sure of her.
  for (const p of foes(m)) {
    if (watched && isAce(p)) {
      m.tally[`for${p.id}`] = c.id;
      continue;
    }
    p.prey = p.onTail = undefined;
    m.tally[`flees${p.id}`] = g.tick;
  }
  if (watched) callScouts(g, m, own, onDifficulty(g, F.hounds));
}
/** The way home, a tick at a time: the fire, then the engine. */
export function runFire(g: Game, m: MissionState, a: FlightCrew, own: Plane) {
  if (a.ground) return;
  // Of two that are over the lines it is the one that has been hit the most.
  const worst = flyingCrews(m).every((q) => q.own.x >= F.where || q.c.hp >= a.hp);
  if (!m.tally.burnt && worst && own.x < F.where && (g.tick - m.since > F.after || own.x < F.where - 200)) catches(g, m, a, own);
  if (a.fire) {
    const at = a.fire.left > 0 && g.tick - (a.fire.beats ?? -100) < 3,
      wild = rough(own);
    a.fire.out = Math.max(0, Math.min(1, a.fire.out + (at ? 1 : -1) / (F.climbs * 30)));
    if (a.fire.left > 0) {
      a.hp = Math.max(0, a.hp - (onDifficulty(g, F.burns) * (0.4 + 0.6 * a.fire.left)) / 30);
      if (a.fire.out >= 1 && wild < 1) a.fire.left = Math.max(0, a.fire.left - (1 - 0.6 * wild) / (F.beats * 30));
      if (a.fire.left > 0) return;
      a.engine = "failing";
      m.orders = "Land on the big green field";
      news(g, "fireOut", undefined, a);
      a.fireOut = g.tick;
    }
    // Back in along the wing to his gun.
    if (a.fire.out <= 0) a.fire = undefined;
  }
  if (a.engine === "failing" && g.tick - (a.fireOut ?? 0) > F.coughs && inGlide(own)) {
    a.engine = "dead";
    if (m.air!.crews.length === 1) m.orders = "No engine. Glide to the big green field";
    news(g, "engineStops", undefined, a);
  }
}

/** With the players down, the others come in over them one behind another; whoever is lost has left his place empty. */
export function comeHome(g: Game, m: MissionState, own: Plane) {
  const H = homecoming,
    s = (g.tick - m.since) / 30;
  if (s < H.cut) return false;
  // On the open side of her, and clear of the players' other machine.
  const by = m.planes!.find((p) => p.side === "ours" && p !== own && flat(p, own) < 120),
    side = (by ? by.z > own.z : own.z > aerodrome.z) ? -1 : 1;
  for (const p of mates(m)) {
    // A crew's old machine with nobody left to play in it comes in where the other crew's would have.
    const down = H.first + ((p.id === 1 ? 3 : p.id) - 2) * H.apart,
      to = down - s,
      rolls = Math.min(H.rolls, -to),
      x = own.x + H.touch + (to > 0 ? H.speed * to : -(H.speed * rolls - (H.speed * rolls * rolls) / (2 * H.rolls))),
      z = own.z + side * (H.lane + (p.id % 2) * H.wide);
    setPlane(
      p,
      {
        x,
        y: landHeight(x, z) + 1.75 + (to > 0 ? 3.4 * to * Math.min(1, to / 1.5) : 0),
        z,
        yaw: -Math.PI / 2,
        pitch: to > 0 ? -0.06 : 0.1,
      },
      g.tick,
    );
  }
  return true;
}
