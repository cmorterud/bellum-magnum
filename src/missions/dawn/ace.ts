// The man who leads the enemy's circus in the Dawn Patrol and comes after the
// players on the way home. Who he is changes from flight to flight, and so does
// how he has to be fought: the red triplane turns inside everybody and comes
// back once; the black Albatros drops on them from high above and runs for home
// when he is hurt; the blue brothers come in pairs, and the last one is angry.
import type { AeroplaneKind } from "../../flight/model";
import type { Game } from "../../simulation";
import { onDifficulty } from "../crew";
import type { MissionState, Plane } from "../types";
import type { Hunter } from "./foes";
import { news } from "./planes";
import { patrolRules as R } from "./rules";
import { foes } from "./state";

export type Ace = "triplane" | "black" | "brother";
export const isAce = (p: Pick<Plane, "kind">) => p.kind === "triplane" || p.kind === "black" || p.kind === "brother";
export const aceCount = (ace: Ace) => (ace === "brother" ? 2 : 1);
export const aceHp = (g: Game, kind: AeroplaneKind | undefined) => onDifficulty(g, R.aceHp) * R.aces[kind as Ace].hp;

/** How he goes about it, beside the other scouts. */
export function aceHunts(m: MissionState, p: Plane, skill: Hunter): Hunter {
  const k = R.aces[p.kind as Ace],
    angry = m.tally.brother ? R.revenge : 1;
  return { ...skill, damage: skill.damage * k.round, rest: skill.rest * k.rest * angry, gain: skill.gain + k.gain, high: k.high };
}
/** Hurt: whether that is enough to send him off, for now or for good. */
export function aceHurt(g: Game, m: MissionState, p: Plane) {
  if (p.kind === "brother" || m.tally.aceFled || p.hp! <= 0 || p.hp! >= aceHp(g, p.kind) * R.aceBreaks) return;
  m.tally.aceFled = 1;
  if (p.kind === "black") m.tally[`flees${p.id}`] = g.tick;
  else m.tally[`rest${p.id}`] = g.tick + R.aceBack;
  news(g, "aceHurt");
}
export function aceDown(g: Game, m: MissionState) {
  const left = foes(m).filter(isAce).length;
  if (left) m.tally.brother = 1;
  news(g, "aceDown", left);
}
