// The player at this screen in the aeroplane's back seat (src/gunner-turn.ts):
// where he looks as he sits down, how his gun stays on the ground he looks at,
// the enemies he has picked out, and his own view back when he is down again.
import { angleDelta } from "../awareness";
import { eyeHeightOf } from "../crouch";
import { gunHolds, gunshipRules, inHisEye } from "../gunship";
import { turnOf } from "../gunner-turn";
import { groundHeight } from "../map";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";

type Look = { yaw: number; pitch: number };
type Turned = Look & { first: boolean };

/** Down over the side, at the middle of the ground she goes round. */
export function firstLook(g: Game, p: Soldier): Look {
  const at = turnOf(g, p.id)!.course.at,
    far = Math.hypot(at.x - p.x, at.z - p.z),
    pitch = Math.atan2(groundHeight(at.x, at.z, g.map) - p.y, far);
  return { yaw: Math.atan2(at.x - p.x, p.z - at.z), pitch: Math.max(-0.9, Math.min(-0.1, pitch)) };
}
/** How fast his gun comes round by itself. */
export function gunComesRound(g: Game, p: Soldier, look: Look): Look | undefined {
  const t = turnOf(g, p.id);
  return t && gunHolds(g.map, t.course, t.plane, { x: p.x, y: p.y + eyeHeightOf(p), z: p.z }, look, g.tick / 30);
}

/** How he looked about on the ground, kept while he is up. */
let kept: Turned | undefined;
export const keepLook = (look: Turned) => (kept ??= look);
export function takeLook() {
  const look = kept;
  kept = undefined;
  return look;
}

const marked = new Map<number, number>();
let lookedAt = -1;
/** The enemies he has looked at from up there, and for a while after. Worked out here: nobody else needs to know. */
export function pickedOut(g: Game, p: Soldier, look: Look): Soldier[] {
  if (g.tick < lookedAt) marked.clear();
  if (g.tick - lookedAt >= 3 || g.tick < lookedAt) {
    lookedAt = g.tick;
    const foes = g.players.filter(
      (q) => q.team !== p.team && !q.aloft && !q.coat && Math.abs(angleDelta(look.yaw, Math.atan2(q.x - p.x, p.z - q.z))) < 0.6,
    );
    for (const q of inHisEye(g, { x: p.x, y: p.y + eyeHeightOf(p), z: p.z }, look, foes))
      marked.set(q.id, g.tick + gunshipRules.marks.ticks);
    for (const [id, until] of marked) if (until <= g.tick || !g.players[id] || g.players[id].hp <= 0) marked.delete(id);
  }
  return [...marked.keys()].map((id) => g.players[id]);
}
export const forgetMarks = () => marked.clear();

/** A blink between the ground and the seat, both ways: the eye is somewhere else after it. */
export function cutAway() {
  const blink = document.createElement("div");
  blink.className = "gunner-cut";
  blink.setAttribute("aria-hidden", "true");
  document.getElementById("hud")?.append(blink);
  blink.animate([{ opacity: 1 }, { opacity: 1, offset: 0.25 }, { opacity: 0 }], { duration: 450, easing: "ease-out" }).onfinish = () =>
    blink.remove();
}
