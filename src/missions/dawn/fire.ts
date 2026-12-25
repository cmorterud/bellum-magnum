// The last trouble of the Dawn Patrol: on the way home the engine catches fire.
// The observer climbs out along the wing and beats it down while the pilot
// holds her straight; then the engine gives out, and there is one glide to the
// field. The whole squadron comes in behind them.
import { aerodrome, landHeight } from "../../flight/land";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { MissionState, Plane } from "../types";
import { flat, news, setPlane } from "./planes";
import { foes, mates } from "./state";
import { homecoming, patrolRules as R } from "./rules";

const F = R.fire;
/** Whether she can still reach the field from here with no engine. */
export const inGlide = (own: Pick<Plane, "x" | "y" | "z">) => flat(own, aerodrome) - 180 < (own.y - aerodrome.y) * F.glides;

/** How hard she is being thrown about, for a man out on her wing: over 1 he can only hold on. */
export const rough = (own: Pick<Plane, "turn" | "nod">) => Math.hypot(own.turn * 30, (own.nod ?? 0) * 30) / F.holdsOn;

function catches(g: Game, m: MissionState) {
  const a = m.air!;
  m.tally.burnt = 1;
  a.hp = Math.max(a.hp, F.least);
  a.leak = undefined;
  a.fire = { left: 1, out: 0 };
  m.orders = "Put out the fire. Then land on the big green field";
  news(g, "fire");
  // They think she is done for.
  for (const p of foes(m)) {
    p.prey = p.onTail = undefined;
    m.tally[`flees${p.id}`] = g.tick;
  }
}
/** The way home, a tick at a time: the fire, then the engine. */
export function runFire(g: Game, m: MissionState, own: Plane) {
  const a = m.air!,
    t = m.tally;
  if (t.lostAt !== undefined || a.ground) return;
  if (!t.burnt && own.x < F.where && (g.tick - m.since > F.after || own.x < F.where - 200)) catches(g, m);
  if (a.fire) {
    // `beats` is the tick the gunner last had a hand to it.
    const at = a.fire.left > 0 && g.tick - (t.beats ?? -100) < 3,
      wild = rough(own);
    a.fire.out = Math.max(0, Math.min(1, a.fire.out + (at ? 1 : -1) / (F.climbs * 30)));
    if (a.fire.left > 0) {
      a.hp = Math.max(0, a.hp - (onDifficulty(g, F.burns) * (0.4 + 0.6 * a.fire.left)) / 30);
      if (a.fire.out >= 1 && wild < 1) a.fire.left = Math.max(0, a.fire.left - (1 - 0.6 * wild) / (F.beats * 30));
      if (a.fire.left > 0) return;
      a.engine = "failing";
      news(g, "fireOut");
      t.fireOut = g.tick;
    }
    // Back in along the wing to his gun.
    if (a.fire.out <= 0) a.fire = undefined;
  }
  if (a.engine === "failing" && g.tick - t.fireOut > F.coughs && inGlide(own)) {
    a.engine = "dead";
    m.orders = "No engine. Glide to the big green field";
    news(g, "engineStops");
  }
}

/** With the players down, the others come in over them one behind another; whoever is lost has left his place empty. */
export function comeHome(g: Game, m: MissionState, own: Plane) {
  const H = homecoming,
    s = (g.tick - m.since) / 30;
  if (s < H.cut) return false;
  const side = own.z > aerodrome.z ? -1 : 1;
  for (const p of mates(m)) {
    const down = H.first + (p.id - 2) * H.apart,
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
