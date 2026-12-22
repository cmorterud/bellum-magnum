// What the crew of an aeroplane sees over the view: the pilot's mark and where
// her nose is, where to aim at a machine that is crossing, what is out there
// and which way, where a bomb would fall, her dials and the state of her, and
// a line on what to do next. Drawn every frame, so nothing trails the view.
import type { HudColumns } from "../hud-layout";
import { bearingTo, edgePoint, offScreen, type Inset } from "../objective-markers";
import type { MissionState } from "../missions/types";
import { balloonsUp, bombFall, foes, lead, patrolRules, wagonsLeft } from "../missions/dawn-patrol";
import type { V3 } from "../engine/vec";
import { aerodrome, airspace, landHeight, railhead } from "./land";
import { handling, heading } from "./model";
import { poseAt } from "./view";
import { fireName, lookName } from "../input-names";

export interface FlightKeys {
  forward: string;
  backward: string;
  left: string;
  right: string;
  grenade: string;
  interact: string;
  reload: string;
  view: string;
  primary: string;
  sidearm: string;
}
type Project = (v: V3) => { x: number; y: number; z: number };
type Seen = { mission: MissionState; id: number; tick: number; keys: FlightKeys; ammo: number; reserve: number; reloading: boolean };

/** One line on what this man should do now, and how far along a job is. */
export function flightPrompt(o: Seen): { text: string; share?: number; urgent?: boolean } {
  const { mission: m, id, tick, keys: k } = o,
    a = m.air!,
    own = m.planes!.find((p) => p.side === "ours")!,
    flies = id === a.pilot,
    alone = m.partner !== undefined;
  if (m.result) return { text: "" };
  if (m.tally.lostAt !== undefined)
    return {
      text:
        a.spares > 0
          ? `SHE IS GOING DOWN · ${a.spares} ${a.spares === 1 ? "MACHINE" : "MACHINES"} LEFT`
          : "SHE IS GOING DOWN · THE LAST MACHINE",
      urgent: true,
    };
  if (a.swap && !alone)
    return a.swap.by === id
      ? { text: "YOU ASKED TO CHANGE SEATS · WAITING FOR HIM" }
      : { text: `HE WANTS TO CHANGE SEATS · ${flies ? k.sidearm : k.primary} TO AGREE` };
  if (a.leak !== undefined) {
    if (!flies)
      return { text: `PETROL TANK HOLED · HOLD ${k.interact} TO PLUG IT`, share: a.mending / patrolRules.plugTicks, urgent: true };
    return { text: "PETROL TANK HOLED · FLY STEADY WHILE HE PLUGS IT", urgent: true };
  }
  if (flies) {
    if (!a.ground && a.speed < handling.brisfit.stall * 1.15) return { text: `STALLING · NOSE DOWN, HOLD ${k.forward}`, urgent: true };
    if (Math.abs(own.x) > airspace.x - 40 || Math.abs(own.z) > airspace.z - 40) return { text: "TOO FAR OUT · SHE IS TURNING BACK" };
    if (m.stage === "takeoff")
      return { text: a.speed > handling.brisfit.stall + 1 ? "LOOK UP · LIFT HER OFF" : `HOLD ${k.forward} · OPEN HER UP` };
    if (m.stage === "home") {
      const d = Math.hypot(own.x - aerodrome.x, own.z - aerodrome.z);
      if (a.ground) return { text: `HOLD ${k.backward} · LET HER RUN TO A STOP` };
      if (d < 420)
        return { text: a.throttle > 0.1 ? `HOLD ${k.backward} · SHUT THE THROTTLE AND LET HER SINK` : "LEVEL HER OUT JUST OVER THE GRASS" };
      if (d < 1100) return { text: "GET DOWN LOW · YOU LAND ON THE BIG GREEN FIELD" };
    }
  }
  if (m.stage === "train" && Math.hypot(own.x - railhead.x, own.z - railhead.z) < 900)
    return {
      text: a.bombs > 0 ? `${k.grenade} · DROP A BOMB WHEN THE MARK IS ON THE TRAIN · ${a.bombs} LEFT` : "NO BOMBS LEFT · SHOOT IT UP",
    };
  if (!flies) {
    if (foes(m).some((q) => Math.hypot(q.x - own.x, q.y - own.y, q.z - own.z) < 260))
      return { text: "SCOUT CLOSING · AIM AT THE RING, NOT AT HIM" };
    if (a.hp < patrolRules.mended) return { text: `HOLD ${k.interact} · MEND WHAT YOU CAN REACH`, share: a.hp / 100 };
  }
  return { text: "" };
}
/** The keys that matter in this seat. */
export function flightHints(flies: boolean, k: FlightKeys) {
  const keys: [string, string][] = flies
    ? [
        [lookName(), "FLY"],
        [`${k.forward} ${k.backward}`, "THROTTLE"],
        [`${k.left} ${k.right}`, "RUDDER"],
        [fireName(), "GUN"],
        [k.grenade, "BOMB"],
        [k.view, "VIEW"],
        [k.sidearm, "REAR GUN"],
      ]
    : [
        [lookName(), "SWING THE GUN"],
        [fireName(), "FIRE"],
        [k.reload, "NEW DRUM"],
        [k.grenade, "BOMB"],
        [k.interact, "MEND"],
        [k.primary, "PILOT'S SEAT"],
      ];
  return keys.map(([key, does]) => `<span><b>${key}</b> ${does}</span>`).join("");
}

interface Pin {
  at: V3;
  kind: "job" | "enemy" | "own";
  label: string;
}
/** What is worth a mark in the sky or on the ground now. */
export function flightPins(m: MissionState, tick: number): Pin[] {
  const a = m.air!,
    pins: Pin[] = [];
  if (m.result) return pins;
  if (m.stage === "takeoff" || m.stage === "balloons")
    for (const b of balloonsUp(a)) pins.push({ at: { x: b.x, y: b.y + 8, z: b.z }, kind: "job", label: "BALLOON" });
  if (m.stage === "train" && wagonsLeft(a))
    pins.push({ at: { x: railhead.x, y: railhead.y + 9, z: railhead.z }, kind: "job", label: "TRAIN" });
  if (m.stage === "home") pins.push({ at: { x: aerodrome.x, y: aerodrome.y + 12, z: aerodrome.z }, kind: "own", label: "AERODROME" });
  for (const p of foes(m)) {
    const q = poseAt(p, tick);
    pins.push({ at: { x: q.x, y: q.y + 3, z: q.z }, kind: "enemy", label: p.kind === "triplane" ? "TRIPLANE" : "SCOUT" });
  }
  return pins;
}
const inset: Inset = { top: 200, right: 60, bottom: 150, left: 60 };
const poolSize = 10;

export class FlightHud {
  readonly root = document.createElement("div");
  private part(name: string, html = "") {
    const e = document.createElement("div");
    e.className = `fl-${name}`;
    e.innerHTML = html;
    this.root.append(e);
    return e;
  }
  private aim = this.part("aim");
  private nose = this.part("nose");
  private mark = this.part("bomb");
  private lead = [0, 1, 2, 3].map(() => this.part("lead"));
  private pins = Array.from({ length: poolSize }, () => {
    const e = this.part("pin", "<i></i><b></b><small></small>");
    return {
      e,
      arrow: e.children[0] as HTMLElement,
      name: e.children[1] as HTMLElement,
      far: e.children[2] as HTMLElement,
      said: "",
      away: "",
    };
  });
  private dials = this.part(
    "dials",
    `<div><small>SPEED</small><strong></strong><em>km/h</em></div><div><small>HEIGHT</small><strong></strong><em>m</em></div><div class="fl-bar throttle"><small>THROTTLE</small><i><u></u></i></div><div class="fl-bar state"><small>MACHINE</small><i><u></u></i></div>`,
  );
  private guns = this.part("guns", "<div></div><div></div>");
  private prompt = this.part("prompt", "<b></b><i><u></u></i>");
  private hints = this.part("hints");
  private hurt = this.part("hurt");
  private text = new Map<HTMLElement, string>();
  private hp = 100;
  private flash = 0;
  // What stands in the HUD's own columns (src/hud-layout.ts), among whatever else is said there.
  private stands = [this.dials, this.guns, this.prompt, this.hints];
  constructor(parent: HTMLElement, columns: HudColumns) {
    this.root.id = "flight-hud";
    parent.append(this.root);
    parent.querySelector("footer")!.prepend(this.dials);
    columns.corner.append(this.guns);
    columns.foot.append(this.hints);
    // Up with the news, not under the crosshair: that is where they look for him.
    columns.news.prepend(this.prompt);
    this.rest();
  }
  /** Nobody is in the air: nothing of it shows. */
  rest() {
    if (this.root.hidden) return;
    this.root.hidden = true;
    for (const e of this.stands) e.hidden = true;
  }
  private say(e: HTMLElement, html: string) {
    if (this.text.get(e) === html) return;
    this.text.set(e, html);
    e.innerHTML = html;
  }
  private put(e: HTMLElement, at: { x: number; y: number } | undefined) {
    e.hidden = !at;
    if (at) e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
  }
  draw(o: Seen & { project: Project; eye: V3; forward: V3; show: boolean; dt: number }) {
    const { mission: m, id, tick, project, show } = o,
      a = m.air,
      own = m.planes?.find((p) => p.side === "ours");
    if (!show || !a || !own) return this.rest();
    this.root.hidden = this.dials.hidden = this.guns.hidden = this.hints.hidden = false;
    const flies = id === a.pilot,
      gone = m.tally.lostAt !== undefined,
      pose = poseAt(own, tick),
      n = heading(pose),
      wide = innerWidth,
      high = innerHeight;
    const on = (v: V3) => {
      const s = project(v);
      return s.z > 0 && s.x > -40 && s.x < wide + 40 && s.y > -40 && s.y < high + 40 ? s : undefined;
    };
    this.aim.className = `fl-aim${flies ? "" : " gunner"}`;
    this.put(this.aim, { x: wide / 2, y: high / 2 });
    this.put(
      this.nose,
      flies && !gone && !a.ground ? on({ x: pose.x + n.x * 400, y: pose.y + n.y * 400 + 0.4, z: pose.z + n.z * 400 }) : undefined,
    );
    // Where to shoot at each machine in reach.
    const near = foes(m)
      .map((q) => ({ q, at: poseAt(q, tick) }))
      .map((f) => ({ ...f, d: Math.hypot(f.at.x - pose.x, f.at.y - pose.y, f.at.z - pose.z) }))
      .filter((f) => f.d < 420);
    this.lead.forEach((e, i) => {
      const f = near[i],
        at = f && !gone ? on(lead(o.eye, own, { ...f.at, vx: f.q.vx, vy: f.q.vy, vz: f.q.vz })) : undefined;
      this.put(e, at);
    });
    const down =
      pose.y - landHeight(pose.x, pose.z) < 420 && a.bombs > 0 && !a.ground && !gone && (m.stage === "train" || !flies)
        ? bombFall({ ...own, ...pose })
        : undefined;
    this.put(this.mark, down && on(down));
    const pins = flightPins(m, tick);
    this.pins.forEach((p, i) => {
      const q = pins[i];
      p.e.hidden = !q;
      if (!q) return;
      const v = project(q.at),
        away = offScreen(v, wide, high, inset),
        at = away ? edgePoint(bearingTo(o.eye, o.forward, q.at), wide, high, inset) : v,
        d = Math.hypot(q.at.x - pose.x, q.at.y - pose.y, q.at.z - pose.z),
        // Close to, the thing itself says what it is.
        said = `fl-pin ${q.kind}${away ? " away" : d < 230 ? " close" : ""}`,
        far = `${Math.round(d / 10) * 10} m`;
      if (p.e.className !== said) p.e.className = said;
      if (p.said !== q.label) p.name.textContent = p.said = q.label;
      if (p.away !== far) p.far.textContent = p.away = far;
      p.e.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
      if (away) p.arrow.style.transform = `rotate(${(at as { angle: number }).angle.toFixed(3)}rad)`;
      else p.arrow.style.transform = "";
    });
    const [speed, height, throttle, state] = this.dials.children as unknown as HTMLElement[];
    this.say(speed.children[1] as HTMLElement, String(Math.round((a.speed * 3.6) / 2) * 2));
    this.say(height.children[1] as HTMLElement, String(Math.max(0, Math.round((pose.y - landHeight(pose.x, pose.z) - 1.7) / 2) * 2)));
    (throttle.querySelector("u") as HTMLElement).style.width = `${Math.round(a.throttle * 100)}%`;
    const left = state.querySelector("u") as HTMLElement;
    left.style.width = `${Math.round(a.hp)}%`;
    state.classList.toggle("bad", a.hp < 35);
    speed.classList.toggle("bad", !a.ground && a.speed < handling.brisfit.stall * 1.15);
    this.say(
      this.guns.children[0] as HTMLElement,
      flies
        ? `<small>VICKERS</small><strong>${a.rounds}</strong>`
        : `<small>${o.reloading ? "CHANGING THE DRUM" : "LEWIS"}</small><strong>${o.reloading ? "—" : o.ammo}<em> / ${o.reserve}</em></strong>`,
    );
    this.say(this.guns.children[1] as HTMLElement, `<small>BOMBS</small><strong>${a.bombs}</strong>`);
    const told = flightPrompt(o);
    this.prompt.hidden = !told.text;
    this.prompt.classList.toggle("urgent", !!told.urgent);
    this.say(this.prompt.children[0] as HTMLElement, told.text);
    const bar = this.prompt.children[1] as HTMLElement;
    bar.hidden = told.share === undefined;
    if (told.share !== undefined) (bar.firstElementChild as HTMLElement).style.width = `${Math.round(told.share * 100)}%`;
    this.say(this.hints, flightHints(flies, o.keys));
    // A blink of red at the edges when she is hit.
    if (a.hp < this.hp - 0.5) this.flash = Math.min(1, this.flash + (this.hp - a.hp) / 9);
    this.hp = a.hp;
    this.flash *= Math.exp(-4 * o.dt);
    this.hurt.style.opacity = this.flash.toFixed(2);
  }
}
