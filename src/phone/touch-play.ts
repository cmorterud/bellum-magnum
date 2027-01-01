// The battle played by touch. The left thumb walks from wherever it lands, the
// right one looks round, and buttons on the glass press the keys and mouse
// buttons of what they do, as a game controller's do (src/app/pad-play.ts), so
// the page's own rules hold for them too. Only ever loaded on ?phone=1.
import type { buttons as Buttons } from "../app/buttons";
import type { PadHost, PadPlay } from "../app/pad-play";
import type { ControlAction } from "../controls";
import type { mapCalls } from "../artillery-map";
import type { gasMap } from "../gas";
import type { crewOf } from "../missions/dawn/state";
import type { canDraw } from "../loadouts";
import type { setsUpKit } from "../emplacements";
import type { inputNames } from "../input-names";
import type { weaponProfile } from "../weapons";
import type { planMantle } from "../movement";
import type { Soldier } from "../sim-types";
import { ClimbAhead, comeRound, dragged, followRules, promptNames, push, thumbRules, turnFor } from "./thumbs";
import { takeWholeScreen } from "./whole-screen";
import "./touch-play.css";

type Press = ControlAction | "fire" | "aim" | "pause" | "swap" | "hop";
/** What the battle's code lends these controls. Handed over, not imported: shared, it would leave the game in smaller, worse packed files. */
export interface TouchTools {
  buttons: typeof Buttons;
  inputNames: typeof inputNames;
  setsUpKit: typeof setsUpKit;
  gasMap: typeof gasMap;
  mapCalls: typeof mapCalls;
  planMantle: typeof planMantle;
  crewOf: typeof crewOf;
  canDraw: typeof canDraw;
  weaponProfile: typeof weaponProfile;
  /** The switch for walking by himself starts on. */
  autoMove: boolean;
}
interface Button {
  id: Press;
  name: string;
  /** Only while this holds. `asked`: a prompt on screen names the button. */
  when?: (host: PadHost, tools: TouchTools, asked: boolean) => boolean;
}
/** On his own two feet, with nothing to get off, out of or up from. */
const afoot = (p: Soldier) =>
  p.mountedGun === undefined && p.sidecar === undefined && p.tank === undefined && p.flameKit === undefined && !p.downed && !p.slide;
/** The glass is crowded (Cody, 2026-12-31): what does nothing at the moment isn't there, and each keeps its place for when it is. */
const main: readonly Button[] = [
  { id: "fire", name: "FIRE" },
  { id: "aim", name: "AIM" },
  {
    id: "reload",
    name: "RELOAD",
    when: ({ game: { localPlayer: p } }, { weaponProfile }) =>
      !afoot(p) || (!p.slung && !p.reloadAt && p.reserve > 0 && p.ammo < weaponProfile(p).magazine),
  },
  // He climbs what he is pushed against by himself (ClimbAhead); to jump on open ground is under More.
  { id: "mantle", name: "JUMP", when: ({ game: { localPlayer: p } }, _, asked) => asked || !afoot(p) },
  { id: "crouch", name: "CROUCH" },
  { id: "melee", name: "STAB" },
  { id: "grenade", name: "BOMB" },
  { id: "interact", name: "USE", when: ({ game: { localPlayer: p } }, _, asked) => asked || !afoot(p) },
  // Half the kits carry no pistol (src/soldier-classes.ts).
  { id: "swap", name: "SWAP", when: (h, { canDraw }) => !!h.game.localPlayer.slung || canDraw(h.game.localPlayer, h.other) },
];
const more: readonly Button[] = [
  { id: "prone", name: "LIE DOWN" },
  { id: "hop", name: "JUMP" },
  { id: "smoke", name: "SMOKE" },
  { id: "whistle", name: "WHISTLE" },
  { id: "order", name: "ORDER" },
  { id: "emplace", name: "SET UP", when: (h, { setsUpKit }) => setsUpKit(h.game.localPlayer) },
  { id: "mask", name: "MASK", when: (h, { gasMap }) => gasMap(h.game.map) },
  { id: "glasses", name: "CALL GUNS", when: (h) => h.game.artillery.enabled || !!h.game.map.night },
  { id: "tactical", name: "MAP" },
  { id: "scoreboard", name: "SCORES" },
];
/** What there is for the hands in an aeroplane, by seat; hanging on under one, on the way to a mission; and behind the field glasses. */
const seats: Record<Exclude<Seat, "">, readonly Press[]> = {
  pilot: ["fire", "grenade", "swap"],
  gunner: ["fire", "grenade", "swap", "reload", "interact"],
  aloft: ["fire", "aim", "reload", "mantle", "interact", "swap"],
  // On his feet, but with the field glasses in both hands.
  glasses: ["fire", "aim", "swap"],
};
type Seat = "" | "pilot" | "gunner" | "aloft" | "glasses";
/** Down for as long as the thumb is; the others are pressed once. */
const heldDown: readonly Press[] = ["fire", "interact"];
/** Pressed as the thumb lands. The others wait for it to lift without having slid: the view is turned from there too, and a thumb that only came to look must not throw a grenade. */
const atOnce: readonly Press[] = ["fire", "aim"];

interface Touch {
  kind: "walk" | "look" | "button";
  x: number;
  y: number;
  fromX: number;
  fromY: number;
  since: number;
  far: number;
  button?: Button;
  /** The button has been pressed. */
  done?: boolean;
}

export class TouchPlay {
  private readonly layer = document.createElement("div");
  private readonly touches = new Map<number, Touch>();
  private readonly shown = new Map<Press, HTMLElement>();
  private readonly stick: HTMLElement;
  private readonly rate: HTMLElement;
  private wasPlaying = false;
  private frames = { count: 0, since: 0 };
  private checked = 0;
  /** Where he sits, when not on his feet. */
  private seat: Seat = "";
  /** The switch, and when a thumb last walked, and last turned the view or pressed a button. */
  private auto = false;
  private walkedAt = -Infinity;
  private busyAt = -Infinity;
  private drawn = 0;
  /** Where he stood when last looked at. */
  private stood = { x: 0, z: 0 };
  private readonly climb = new ClimbAhead();

  constructor(
    private readonly host: PadHost,
    private readonly walk: Pick<PadPlay, "move" | "sprinting" | "walksItself" | "autoMove" | "nameButtons" | "nearEnemy">,
    private readonly tools: TouchTools,
  ) {
    const face = (b: Button) => `<button type="button" tabindex="-1" class="touch-button" data-press="${b.id}">${b.name}</button>`;
    this.layer.className = "touch-play";
    this.layer.hidden = true;
    this.layer.innerHTML = `<div class="touch-stick" hidden><i></i></div>
      <div class="touch-main">${main.map(face).join("")}</div>
      <div class="touch-top"><button type="button" tabindex="-1" class="touch-button" data-press="pause">PAUSE</button><button type="button" tabindex="-1" class="touch-button" data-more aria-expanded="false">MORE</button><span class="touch-rate"></span></div>
      <button type="button" tabindex="-1" class="touch-button touch-auto" data-auto></button>
      <div class="touch-auto-on" hidden><i></i><b>AUTO MOVE ON</b><span>Push here to walk yourself</span></div>
      <div class="touch-more" hidden>${more.map(face).join("")}</div>`;
    document.body.append(this.layer);
    this.stick = this.layer.querySelector(".touch-stick")!;
    this.rate = this.layer.querySelector(".touch-rate")!;
    for (const el of Array.from(this.layer.querySelectorAll<HTMLElement>("[data-press]"))) this.shown.set(el.dataset.press as Press, el);
    this.setAuto(tools.autoMove);
    this.nameButtons();
    // Without this the browser follows each touch with a mouse click of its own, and swipes and zooms the page.
    this.layer.addEventListener("touchstart", (e) => e.preventDefault(), { passive: false });
    this.layer.addEventListener("pointerdown", (e) => this.down(e));
    this.layer.addEventListener("pointermove", (e) => this.moved(e));
    for (const type of ["pointerup", "pointercancel"] as const) this.layer.addEventListener(type, (e) => this.up(e, type === "pointerup"));
    const loop = (now: number) => {
      requestAnimationFrame(loop);
      this.frame(now);
    };
    requestAnimationFrame(loop);
  }

  /** Prompts name the buttons on the glass. */
  private nameButtons() {
    const { bindings } = this.host.settings,
      keys = new Map<string, string>();
    for (const b of [...main, ...more])
      if (b.id === "hop") continue;
      else if (b.id === "swap") for (const slot of ["primary", "sidearm"] as const) keys.set(bindings[slot], b.name);
      else if (b.id in bindings) keys.set(bindings[b.id as ControlAction], b.name);
    const flying = this.seat === "pilot";
    keys.set(bindings.forward, flying ? "LEFT THUMB UP" : "LEFT THUMB");
    keys.set(bindings.backward, flying ? "LEFT THUMB DOWN" : "LEFT THUMB");
    keys.set(bindings.left, "LEFT THUMB");
    // Prompts name left and right one after the other.
    keys.set(bindings.right, flying ? "" : "LEFT THUMB");
    keys.set(bindings.sprint, "PUSH FURTHER");
    this.tools.inputNames.touch = {
      keys,
      fire: "FIRE",
      aim: "AIM",
      pause: "PAUSE",
      call: "NEXT",
      ownGun: "",
      again: "SWAP",
      look: "RIGHT THUMB",
      next: "TAP",
    };
    this.walk.nameButtons();
  }

  private frame(now: number) {
    const playing = this.host.playing;
    if (playing !== this.wasPlaying) {
      this.wasPlaying = playing;
      this.layer.hidden = !playing;
      this.letGo();
      this.frames = { count: 0, since: now };
    }
    if (!playing) {
      this.walk.walksItself = false;
      return;
    }
    this.walkItself(now);
    for (const t of this.touches.values())
      if (t.button?.id === "interact" && !t.done && t.far < thumbRules.slid && now - t.since > thumbRules.hold) {
        t.done = true;
        this.press("interact");
      }
    this.frames.count++;
    if (now - this.frames.since >= 1000) {
      this.rate.textContent = `${Math.round((this.frames.count * 1000) / (now - this.frames.since))} FPS`;
      this.frames = { count: 0, since: now };
    }
    if (now - this.checked < 150) return;
    const p = this.host.game.localPlayer,
      // His own speed figure is the one he wants, also against a wall.
      speed = (Math.hypot(p.x - this.stood.x, p.z - this.stood.z) * 1000) / (now - this.checked);
    this.checked = now;
    this.sit();
    this.stood = { x: p.x, z: p.z };
    this.layer.classList.toggle("map-open", this.host.map.open);
    this.layer.classList.toggle("down", p.hp <= 0);
    if (p.hp <= 0 && this.tools.buttons.aim) this.aim(false);
    this.light("aim", this.tools.buttons.aim);
    // A button the game is asking for lights up.
    const asked = promptText();
    for (const b of main) if (b.id !== "fire" && b.id !== "aim") this.light(b.id, promptNames(asked, b.name));
    // Giving up is there for him to find, not to be asked for.
    if (/HOLD USE · GIVE UP/.test(asked)) this.light("interact", false);
    // The line that says how to get off is too long for a phone's screen.
    const riding = p.hp > 0 && p.sidecar !== undefined;
    if (riding) this.light("interact", true);
    // Dressing his own wound is what a newcomer most needs that button for.
    const use = riding ? "GET OFF" : /HOLD USE · HEAL/.test(asked) ? "HEAL" : "USE",
      face = this.shown.get("interact")!;
    if (face.textContent !== use) face.textContent = use;
    // Down stays down until pressed again, so the buttons say so.
    this.light("crouch", p.hp > 0 && p.crouched && !p.prone);
    this.light("prone", p.hp > 0 && !!p.prone);
    if (this.climb.step(now, Math.hypot(this.walk.move.x, this.walk.move.z), speed, () => this.ledgeAhead())) this.press("mantle");
    this.layer.classList.toggle("reading", this.host.held("scoreboard"));
    // In an aeroplane the seat settles it (sit).
    for (const b of this.seat ? more : [...main, ...more])
      if (b.when) this.shown.get(b.id)!.hidden = !this.holds(b) && !b.when(this.host, this.tools, promptNames(asked, b.name));
  }
  /** A button under a thumb stays until it lifts. */
  private holds(b: Button) {
    for (const t of this.touches.values()) if (t.button === b) return true;
    return false;
  }
  /** Only the buttons that do something where he sits. */
  private sit() {
    const { game } = this.host,
      p = game.localPlayer,
      crew = this.tools.crewOf(game.mission, p.id),
      seat: Seat = crew ? (crew.pilot === p.id ? "pilot" : "gunner") : p.aloft ? "aloft" : this.host.glasses ? "glasses" : "";
    // Missions have no flags to walk to (src/auto-walk.ts); the switch keeps its place for the next battle.
    this.layer.classList.toggle("on-mission", !!game.mission);
    const guns = this.shown.get("glasses")!,
      sends = game.artillery.enabled ? "CALL GUNS" : "FLARE";
    if (guns.textContent !== sends) guns.textContent = sends;
    if (seat === this.seat) return;
    this.seat = seat;
    this.layer.classList.toggle("in-plane", !!crew);
    document.documentElement.classList.toggle("phone-flying", !!crew);
    for (const b of main) this.shown.get(b.id)!.hidden = !!seat && !seats[seat].includes(b.id);
    const through = seat === "glasses";
    this.shown.get("aim")!.textContent = through ? "PUT AWAY" : "AIM";
    this.shown.get("swap")!.textContent = through ? "NEXT" : "SWAP";
    // What to send is a choice only where there are two.
    if (through && this.tools.mapCalls(game.map).length < 2) this.shown.get("swap")!.hidden = true;
    this.nameButtons();
  }
  private setAuto(on: boolean) {
    this.auto = this.walk.autoMove = on;
    const face = this.layer.querySelector<HTMLElement>("[data-auto]")!;
    face.setAttribute("aria-pressed", String(on));
    face.innerHTML = `<span>AUTO MOVE <b>${on ? "ON" : "OFF"}</b></span>`;
    // Its sign by the left thumb follows with the next frame (walkItself): a battle that starts with it on sets it here before there is a battle to ask.
  }
  /** While he walks by himself, where the left thumb would be says so. */
  private signAuto() {
    const sign = this.layer.querySelector<HTMLElement>(".touch-auto-on")!,
      hide = !this.auto || !this.stick.hidden || !!this.host.game.mission;
    if (sign.hidden !== hide) sign.hidden = hide;
  }
  /** With the switch on and no thumb on the stick he goes by himself, and the view comes round to where he goes while it is left alone. */
  private walkItself(now: number) {
    const seconds = Math.min(0.1, (now - this.drawn) / 1000),
      p = this.host.game.localPlayer;
    this.drawn = now;
    this.signAuto();
    if (!this.auto || this.host.game.mission) return void (this.walk.walksItself = false);
    for (const t of this.touches.values())
      if (t.kind === "walk") this.walkedAt = now;
      else this.busyAt = now;
    this.walk.walksItself = now - this.walkedAt > 350 && !this.host.map.open && !this.host.glasses;
    if (!this.walk.walksItself || now - this.busyAt < followRules.quiet || p.hp <= 0 || p.downed || p.mantle) return;
    if (this.tools.buttons.aim || Math.hypot(p.vx, p.vz) < 1.5 || this.walk.nearEnemy(now)) return;
    const { look } = this.host;
    this.host.turn(comeRound(Math.atan2(p.vx, -p.vz) - look.yaw, seconds), -look.pitch * Math.min(1, seconds * 1.5));
  }
  /** Whether what he is pushed against can be climbed. Lying down, or with something on, he stays as he is. */
  private ledgeAhead() {
    const { game, look } = this.host,
      p = game.localPlayer,
      { x, z } = this.walk.move;
    if (p.hp <= 0 || p.downed || p.prone || p.mantle || p.hop || p.fall || p.mountedGun !== undefined || p.sidecar !== undefined)
      return false;
    if (this.seat) return false;
    // Aiming over a wall, he means to stay behind it.
    if (this.tools.buttons.aim || this.host.map.open) return false;
    const way = {
      ...game.localPlayer.command,
      x: x * Math.cos(look.yaw) + z * Math.sin(look.yaw),
      z: x * Math.sin(look.yaw) - z * Math.cos(look.yaw),
    };
    return !!this.tools.planMantle(game, p, way);
  }
  private light(id: Press, on: boolean) {
    this.shown.get(id)!.classList.toggle("lit", on);
  }

  private down(e: PointerEvent) {
    this.host.wake();
    try {
      // The thumb may slide off the button it pressed, or off the glass.
      this.layer.setPointerCapture(e.pointerId);
    } catch {
      /* a scripted touch has none to take */
    }
    const el = (e.target as Element).closest<HTMLElement>(".touch-button"),
      at = { x: e.clientX, y: e.clientY, fromX: e.clientX, fromY: e.clientY, since: e.timeStamp, far: 0 };
    if (el && "more" in el.dataset) return this.openMore();
    if (el && "auto" in el.dataset) {
      return this.setAuto(!this.auto);
    }
    if (el) {
      const id = el.dataset.press as Press,
        button = [...main, ...more].find((b) => b.id === id) ?? { id, name: "" };
      const done = atOnce.includes(id);
      this.touches.set(e.pointerId, { kind: "button", button, done, ...at });
      el.classList.add("pressed");
      if (done) this.press(id);
      return;
    }
    this.openMore(false);
    if (this.host.held("scoreboard")) this.key("scoreboard", false);
    const walking = e.clientX < innerWidth * 0.42 && ![...this.touches.values()].some((t) => t.kind === "walk");
    this.touches.set(e.pointerId, { kind: walking ? "walk" : "look", ...at });
    if (!walking) return;
    this.stick.hidden = false;
    this.place(e.clientX, e.clientY);
    this.walkTo(0, 0);
  }
  private moved(e: PointerEvent) {
    const t = this.touches.get(e.pointerId);
    if (!t) return;
    const dx = e.clientX - t.x,
      dy = e.clientY - t.y;
    t.x = e.clientX;
    t.y = e.clientY;
    t.far = Math.max(t.far, Math.hypot(t.x - t.fromX, t.y - t.fromY));
    if (t.kind === "walk") {
      const middle = dragged({ x: t.fromX, y: t.fromY }, t);
      t.fromX = middle.x;
      t.fromY = middle.y;
      this.place(middle.x, middle.y);
      return this.walkTo(t.x - t.fromX, t.y - t.fromY);
    }
    // The thumb on a button turns the view as well, once it clearly slides.
    if (t.kind === "button") {
      if (t.far < thumbRules.slid) return;
      if (!t.done) this.shown.get(t.button!.id)!.classList.remove("pressed");
    }
    const { settings } = this.host;
    const by = turnFor(dx, dy, {
      aiming: this.tools.buttons.aim || this.host.glasses,
      scoped: this.host.scoped,
      steady: this.walk.nearEnemy(performance.now()),
      speed: settings.lookSpeed,
      invert: settings.invertY,
    });
    this.host.turn(by.yaw, by.pitch);
  }
  private up(e: PointerEvent, whole: boolean) {
    const t = this.touches.get(e.pointerId);
    if (!t) return;
    this.touches.delete(e.pointerId);
    // Safari lets sound start only as a finger lifts.
    if (whole) this.host.wake();
    // A thumb from the edge is Android's way back, which leaves the whole screen first.
    if (whole) takeWholeScreen();
    if (t.kind === "walk") {
      this.stick.hidden = true;
      this.walkTo(0, 0);
    } else if (t.kind === "button") {
      const { id } = t.button!;
      this.shown.get(id)!.classList.remove("pressed");
      if (!t.done && whole && t.far < thumbRules.slid) {
        this.press(id);
        t.done = true;
      }
      if (t.done && heldDown.includes(id)) this.let(id);
    }
    if (whole && t.kind !== "button" && e.timeStamp - t.since < thumbRules.tap.ms && t.far < thumbRules.tap.px) this.tapped();
  }
  /** A tap on the battle itself: past the way in, on to the results, or on to the next comrade while he waits. */
  private tapped() {
    if (this.host.next) {
      window.dispatchEvent(new KeyboardEvent("keydown", { code: "Enter", bubbles: true }));
      window.dispatchEvent(new KeyboardEvent("keyup", { code: "Enter", bubbles: true }));
    } else if (document.body.classList.contains("intro-on") || this.host.game.localPlayer.hp <= 0) {
      this.mouse(0, true);
      this.mouse(0, false);
    }
  }

  private place(x: number, y: number) {
    this.stick.style.transform = `translate(${x}px, ${y}px)`;
  }
  private walkTo(dx: number, dy: number) {
    const to = push(dx, dy, this.walk.sprinting);
    this.walk.move.x = to.x;
    this.walk.move.z = to.z;
    this.walk.sprinting = to.run && !this.tools.buttons.aim;
    this.stick.classList.toggle("run", this.walk.sprinting);
    const far = Math.hypot(dx, dy) || 1,
      k = Math.min(1, thumbRules.reach / far);
    this.stick.querySelector("i")!.style.transform = `translate(${dx * k}px, ${dy * k}px)`;
  }
  private press(id: Press) {
    if (id === "fire") this.mouse(0, true);
    else if (this.host.glasses && id === "aim") this.code(this.host.settings.bindings.glasses, true);
    else if (this.host.glasses && id === "swap") return this.tap(this.host.callKey);
    else if (id === "aim") this.aim(!this.tools.buttons.aim);
    else if (id === "pause") this.tap("Escape");
    else if (id === "swap") this.key(this.host.other, true);
    else this.key(id, id !== "scoreboard" || !this.host.held("scoreboard"));
    if (id === "swap") this.key(this.host.other, false);
    else if (id !== "fire" && id !== "aim" && id !== "pause" && id !== "scoreboard" && !heldDown.includes(id)) this.key(id, false);
    if (more.some((b) => b.id === id)) this.openMore(false);
  }
  private let(id: Press) {
    if (id === "fire") this.mouse(0, false);
    else this.key(id as ControlAction, false);
  }
  /** Aim stays up until pressed again, whichever way the setting for the mouse stands. */
  private aim(up: boolean) {
    if (this.host.settings.toggleAim) {
      this.mouse(2, true);
      this.mouse(2, false);
    } else this.mouse(2, up);
    if (up) this.walk.sprinting = false;
  }
  private openMore(open = this.layer.querySelector<HTMLElement>(".touch-more")!.hidden) {
    this.layer.querySelector<HTMLElement>(".touch-more")!.hidden = !open;
    this.layer.querySelector("[data-more]")!.setAttribute("aria-expanded", String(open));
  }
  /** Every thumb off the glass: a pause, a call, the end of the battle. */
  private letGo() {
    for (const t of this.touches.values())
      if (t.button) {
        this.shown.get(t.button.id)!.classList.remove("pressed");
        if (t.done && heldDown.includes(t.button.id)) this.let(t.button.id);
      }
    this.touches.clear();
    this.stick.hidden = true;
    this.walkTo(0, 0);
    this.openMore(false);
  }

  private key(action: ControlAction | "hop", down: boolean) {
    if (action === "hop") action = "mantle";
    this.code(this.host.settings.bindings[action], down);
  }
  private tap(code: string) {
    this.code(code, true);
    this.code(code, false);
  }
  private code(code: string, down: boolean) {
    window.dispatchEvent(new KeyboardEvent(down ? "keydown" : "keyup", { code, bubbles: true, cancelable: true }));
  }
  private mouse(button: 0 | 2, down: boolean) {
    this.host.canvas.dispatchEvent(new MouseEvent(down ? "mousedown" : "mouseup", { button, bubbles: true, cancelable: true }));
  }
}

/** The lines on screen that may ask for a button, hidden ones too. */
const promptText = () =>
  Array.from(
    document.querySelectorAll(
      "#capture small, #health small, #capture p, .fl-prompt:not([hidden]), .hud-news > *, .hud-prompts > :not(#capture)",
    ),
    (el) => el.textContent,
  ).join("\n");
