// What the gunner over the field and his friends below show each other
// (src/missions/eye/plane.ts), drawn every frame so that nothing trails the
// view: the enemies he has marked, which they see through the fog; his own men
// and the guns shooting at him; where a bomb would fall, and where he sent her.
import { players } from "../missions/crew";
import { bombFrom } from "../gunship";
import { seenFromAbove } from "../missions/eye/plane";
import { eyeRules } from "../missions/eye/rules";
import { overheadOf, turnOf } from "../gunner-turn";
import { groundHeight } from "../map";
import { bearingTo, edgePoint, offScreen, type Inset } from "../objective-markers";
import { shownName } from "../soldier-names";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { pickedOut } from "./gunner-seat";

type V3 = { x: number; y: number; z: number };
type Project = (v: V3) => V3;
interface Pin {
  at: V3;
  kind: "own" | "enemy" | "enemy gun" | "enemy near" | "place";
  text: string;
  /** Pointed to from the edge when he is out of view. */
  edge?: boolean;
}

/** An enemy this near one of ours is marked for the gunner before he has looked at him: he is why the gunner is there. */
const near = 24;
export function eyePins(g: Game, p: Soldier): Pin[] {
  const m = g.mission!,
    head = (q: Soldier, up = 2.1) => ({ x: q.x, y: q.y + (q.prone || q.downed ? 0.9 : up), z: q.z }),
    pins: Pin[] = [];
  if (m.result) return pins;
  const men = players(g).filter((q) => q !== p && !q.aloft && q.hp > 0),
    close = (q: Soldier, reach: number) => men.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < reach);
  for (const q of g.players) {
    if (q.team === p.team || q.hp <= 0) continue;
    const seen = seenFromAbove(m, q.id, g.tick);
    if (!p.aloft) {
      if (seen) pins.push({ at: head(q), kind: "enemy", text: `${Math.round(Math.hypot(q.x - p.x, q.z - p.z))} m` });
    } else if (m.roles[q.id]?.kind === "flak" || q.mode === "Firing at the aeroplane")
      pins.push({ at: head(q), kind: "enemy gun", text: "GUN" });
    else if (seen || close(q, near)) pins.push({ at: head(q), kind: close(q, near) ? "enemy near" : "enemy", text: "" });
  }
  if (!p.aloft) {
    // How far off only the nearest of them are: a hundred numbers in a row say nothing.
    for (const pin of [...pins].sort((a, b) => parseInt(a.text) - parseInt(b.text)).slice(3)) pin.text = "";
    return pins;
  }
  // The one thing on the field only his bombs can stop.
  for (const t of g.tanks.list)
    if (t.team !== p.team && t.state !== "wreck" && t.x < g.map.width / 3)
      pins.push({ at: { x: t.x, y: t.y + 3.2, z: t.z }, kind: "enemy gun", text: "TANK · BOMB IT", edge: true });
  for (const q of men)
    pins.push({
      at: head(q),
      kind: "own",
      text: `${q.id === m.partner ? "YOUR MAN" : shownName(g, q)}${q.downed ? " · DOWN" : m.tally.pilot === q.id ? " · CARRYING" : ""}`,
      edge: true,
    });
  const taken = g.players[m.tally.captive ?? -1];
  if (taken && m.tally.host === undefined)
    pins.push({ at: head(taken), kind: "own", text: m.tally.freed ? "PILOT" : "PRISONER · NO BOMBS", edge: true });
  const e = m.eye;
  if (e?.until !== undefined && e.way === "round")
    pins.push({ at: { ...e.at, y: groundHeight(e.at.x, e.at.z, g.map) + 0.5 }, kind: "place", text: "CIRCLING HERE" });
  return pins;
}

/** At the gun in a battle: the enemies he has picked out, and where he has sent her. */
function turnPins(g: Game, p: Soldier, look: { yaw: number; pitch: number }): Pin[] {
  const { course } = turnOf(g, p.id)!,
    pins: Pin[] = pickedOut(g, p, look).map((q) => ({
      at: { x: q.x, y: q.y + (q.prone || q.downed ? 0.9 : 2.1), z: q.z },
      kind: "enemy",
      text: "",
    }));
  if (course.until !== undefined && course.until > g.tick && course.way === "round")
    pins.push({ at: { ...course.at, y: groundHeight(course.at.x, course.at.z, g.map) + 0.5 }, kind: "place", text: "CIRCLING HERE" });
  return pins;
}

const inset: Inset = { top: 150, right: 40, bottom: 150, left: 40 };
export class EyeHud {
  private pins: { root: HTMLElement; text: HTMLElement; said: string; kind: string }[] = [];
  private ring = document.createElement("div");
  constructor(private parent: HTMLElement) {
    this.ring.className = "bomb-ring";
    this.ring.hidden = true;
    parent.append(this.ring);
  }
  draw(
    g: Game,
    p: Soldier,
    o: { project: Project; eye: V3; forward: V3; look: { yaw: number; pitch: number }; plane?: V3 & { yaw: number }; show: boolean },
  ) {
    const m = g.mission,
      pins = !o.show || p.hp <= 0 ? [] : m?.eye ? eyePins(g, p) : turnOf(g, p.id) ? turnPins(g, p, o.look) : [];
    let n = 0;
    for (const pin of pins) {
      let at = o.project(pin.at),
        away = false;
      if (offScreen(at, innerWidth, innerHeight, pin.edge ? inset : { top: 0, right: 0, bottom: 0, left: 0 })) {
        if (!pin.edge) continue;
        away = true;
        at = { ...edgePoint(bearingTo(o.eye, o.forward, pin.at), innerWidth, innerHeight, inset), z: 1 };
      }
      const q = (this.pins[n] ??= this.make());
      n++;
      q.root.hidden = false;
      const kind = `eye-pin ${pin.kind}${away ? " away" : ""}`;
      if (q.kind !== kind) q.root.className = q.kind = kind;
      if (q.said !== pin.text) q.text.textContent = q.said = pin.text;
      q.root.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, ${away ? "-50%" : "-100%"})`;
    }
    for (; n < this.pins.length; n++) this.pins[n].root.hidden = true;
    this.drawRing(g, p, o);
  }
  private make() {
    const root = document.createElement("div"),
      text = document.createElement("b");
    root.append(text, document.createElement("i"));
    this.parent.append(root);
    return { root, text, said: "", kind: "" };
  }
  // Where a bomb let go now would fall, as wide as it is dangerous to his own men.
  private drawRing(g: Game, p: Soldier, o: Parameters<EyeHud["draw"]>[2]) {
    const m = g.mission,
      over = overheadOf(g, p.id),
      armed = o.show && !!p.aloft && !!over && (!m || (!!m.eye && !m.result)) && over.bombs > 0 && over.way !== "away" && over.way !== "in";
    this.ring.hidden = !armed;
    if (!armed) return;
    const { at } = bombFrom(g.map, { ...over!.plane, ...o.plane }, o.look.yaw, o.look.pitch),
      r = eyeRules.ownReach,
      c = o.project(at),
      s = { x: Math.cos(o.look.yaw) * r, z: Math.sin(o.look.yaw) * r },
      side = o.project({ x: at.x + s.x, y: at.y, z: at.z + s.z }),
      far = o.project({ x: at.x + s.z, y: at.y, z: at.z - s.x }),
      back = o.project({ x: at.x - s.z, y: at.y, z: at.z + s.x });
    if (c.z <= 0 || side.z <= 0 || far.z <= 0 || back.z <= 0) {
      this.ring.hidden = true;
      return;
    }
    const wide = Math.max(12, 2 * Math.abs(side.x - c.x)),
      high = Math.max(6, Math.abs(far.y - back.y)),
      taken = g.players[m?.tally.captive ?? -1],
      // In a battle his bombs spare his own side, as every grenade does.
      men =
        !!m &&
        [...players(g).filter((q) => !q.aloft), ...(taken ? [taken] : [])].some(
          (q) => q.hp > 0 && Math.hypot(q.x - at.x, q.z - at.z) < r + 1,
        );
    this.ring.classList.toggle("ours", men);
    this.ring.classList.toggle(
      "on",
      !men && g.players.some((q) => q.team !== p.team && q.hp > 0 && Math.hypot(q.x - at.x, q.z - at.z) < 5),
    );
    this.ring.style.width = `${wide.toFixed(1)}px`;
    this.ring.style.height = `${high.toFixed(1)}px`;
    this.ring.style.transform = `translate(${c.x.toFixed(1)}px, ${((far.y + back.y) / 2).toFixed(1)}px) translate(-50%, -50%)`;
  }
}
