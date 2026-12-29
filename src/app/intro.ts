// The match intro on the page: title card, flight, drop and count.
import { MatchIntro, introRules, planIntro, facingYaw, introTitleHTML, introText, fortPlanSVG, type IntroHome } from "../match-intro";
import { playArea, groundHeight } from "../map";
import { soldierTitle, soldierUnit } from "../soldier-record";
import { playWhistle, playChargeYell } from "../charge-audio";
import { eyeHeightOf } from "../crouch";
import { flareRules } from "../flares";
import { mapTraits } from "../map-traits";
import { phoneVisit } from "../phone-visit";
import { el } from "./page-shell";
import { params, renderReview, autoplay, demo, coopMode } from "./params";
import { trainingPack, map } from "./page-map";
import {
  game,
  renderer,
  setYaw,
  setPitch,
  setIdentityNoticeUntil,
  audio,
  paused,
  simWorker,
  started,
  simWorkerReady,
  simWorkerBroken,
  reviewFrames,
  yaw,
  pitch,
  preferredFirstPerson,
} from "./battle-state";
import { career, lives } from "./soldier";
import { glasses } from "./glasses";

// The match intro (src/match-intro.ts): the title card, the flight along the
// objectives, the drop into your soldier's eyes and the count to the whistle.
// Scripted runs (reviews, demos, profiles, captures) and Training go without;
// ?intro=0 turns it off and ?intro=1 forces it on a scripted run.
export let intro: MatchIntro | undefined;
let introCountShown = -1;
export function introWanted() {
  if (trainingPack) return false;
  if (params.get("intro") === "0") return false;
  if (params.get("intro") === "1") return true;
  return !(renderReview || autoplay || demo || params.has("playtest") || params.has("profile"));
}
// A battlefield fought often gets the short intro: title card, push in, drop.
// Co-op keeps the whole flight, which every player in the squad sees together.
export function introShort() {
  if (coopMode || params.get("intro") === "full") return false;
  return career.log.filter((entry) => entry.map === map.id).length >= introRules.shortAfter;
}
let introFlare: { t: number; x: number; z: number } | null = null;
export function beginIntro() {
  endIntro(false);
  // A mission that starts again from its last big step has no way in.
  if (!introWanted() || game.mission?.before) return;
  const plan = planIntro(game, game.localPlayer.team, { short: introShort() });
  // In co-op the server holds the start only where a zero hour does.
  if (plan.length <= 0 || (coopMode && !plan.zeroHour && game.standTo <= game.tick)) return;
  // A player who arrives late finds it over.
  if (game.tick / 30 >= plan.dropAt) return;
  const area = playArea(game.map);
  intro = new MatchIntro(
    plan,
    {
      ground: (x, z) => (game.map.sky ? Number.NaN : groundHeight(x, z, game.map)),
      ray: (a, b) => renderer.ray(a, b),
      extent: { x: area.width / 2, z: area.depth / 2 },
      enclosed: !!game.map.fort,
    },
    !matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  introCountShown = -1;
  // The drop ends looking out at the objective, not at the trench wall.
  if (!coopMode || game.standingTo) {
    setYaw((game.localPlayer.yaw = facingYaw(game, game.localPlayer.team, game.localPlayer)));
    setPitch((game.localPlayer.pitch = 0));
  }
  // The whole camera path is worked out now, once, not on the first frame.
  intro.shot(intro.time(game.tick / 30), introHome());
  const soldier = lives.at(-1),
    root = el("intro");
  root.innerHTML =
    `<div class="intro-bars" aria-hidden="true"></div>` +
    `<div class="intro-title" role="status">${introTitleHTML(plan, soldier && { title: soldierTitle(soldier), unit: soldierUnit(soldier) })}</div>` +
    `<div class="intro-label" aria-hidden="true"></div>` +
    `<div class="intro-orders"><small>${plan.attacking === false ? "YOUR ORDERS · DEFEND" : "YOUR ORDERS"}</small><span>${introText(plan.orders)}</span></div>` +
    `<div class="intro-count" aria-live="polite"></div>` +
    `<div class="intro-skip">${phoneVisit.on ? "TAP TO SKIP" : "ANY KEY · SKIP"}</div>`;
  // Fort Vaux: the plan inks itself in.
  if (plan.signature.plan) root.insertAdjacentHTML("beforeend", fortPlanSVG(game.map, game.sectors, game.localPlayer.team));
  // Night: a star shell over no man's land as the camera crosses it. It is
  // the simulation's own flare, so only where this page runs the battle.
  introFlare = !coopMode ? intro.flare(introHome()) : null;
  root.dataset.stage = "title";
  root.classList.toggle("short", plan.short);
  root.classList.remove("skipped");
  root.hidden = false;
  document.body.classList.add("intro-on");
  // The title card names the soldier; the deploy notice waits for the hand-over.
  setIdentityNoticeUntil(0);
}
function endIntro(handOver: boolean) {
  if (!intro) return;
  const plan = intro.plan;
  intro = undefined;
  renderer.filmCamera = null;
  const root = el("intro");
  root.hidden = true;
  root.replaceChildren();
  document.body.classList.remove("intro-on");
  if (!handOver) return;
  setIdentityNoticeUntil(game.tick + 150);
  // Where no zero hour blows it, the whistle is your own officer's, and
  // your side goes with a yell (wordless, as every call in the game).
  // A raid (MapTraits.quietStart) slips out without either.
  if (!plan.zeroHour && !mapTraits(game.map).quietStart && audio) {
    playWhistle(audio, null);
    window.setTimeout(() => audio && playChargeYell(audio, null, 6, 0.035), 800);
  }
}
// Jumps the intro to the drop; a solo match's stand to, or its opening
// bombardment, ends with it, so nobody waits out the rest of a skipped flight.
export function skipIntro() {
  if (!intro || paused) return false;
  const left = intro.skip(game.tick / 30);
  if (!left) return false;
  if (!coopMode && (game.standingTo || intro.plan.zeroHour)) {
    game.shortenStandTo(left * 30);
    simWorker?.send({ type: "shortenStandTo", ticks: left * 30 });
    // The intro's star shell goes out with the stand to.
    if (game.standTo) for (const f of game.flares.flares) f.endsAt = Math.min(f.endsAt, game.standTo);
  }
  const root = el("intro");
  root.classList.remove("skipped");
  void root.offsetWidth;
  root.classList.add("skipped");
  return true;
}
// Local development only: the match clock, for scripted captures of the intro.
// The pre-deploy playable check (tools/playable-check.mjs) reads the match's
// clock in the production build it drives; only a driven browser gets it.
if (import.meta.env.DEV || navigator.webdriver)
  Object.assign(window, {
    __matchState: () => ({
      started,
      tick: started ? game.tick : -1,
      duration: started ? game.duration : 0,
      standTo: started ? game.standTo : 0,
      phase: started ? game.phase : "",
      worker: !!simWorker && simWorkerReady,
      workerGaveOut: simWorkerBroken,
      inFlight: simWorker?.inFlight ?? 0,
      paused,
      frames: reviewFrames,
      // Graphics memory held, in bytes: what tools/play-through.mjs watches for growth from battle to battle.
      vram: renderer ? Object.values(renderer.app.graphicsDevice._vram).reduce((sum, bytes) => sum + bytes, 0) : 0,
    }),
  });
// The check that plays a first battle (tools/first-battle.mjs) also needs to see where it is going:
// the battle itself, to read, and where the player looks.
if (navigator.webdriver) Object.assign(window, { __battle: () => (started ? { game, yaw, pitch, glasses } : undefined) });
if (import.meta.env.DEV)
  Object.assign(window, {
    __matchTick: () => (started ? game.tick : -1),
    __introShot: () => (intro && renderer?.filmCamera ? { ...renderer.filmCamera } : null),
  });
// The player's own view at the hand-over, where the drop ends.
function introHome(): IntroHome {
  const p = game.localPlayer;
  return { eye: { x: p.x, y: p.y + eyeHeightOf(p), z: p.z }, yaw, pitch, firstPerson: preferredFirstPerson };
}
// The intro's hold on the controls: idle, with the look free, until the count ends.
export function introHolds() {
  return (!!intro && !intro.done(intro.time(game.tick / 30))) || game.standingTo;
}
export function introCamera(drawTick: number) {
  if (!intro) return;
  const t = intro.time(drawTick / 30);
  if (intro.done(t) && !game.standingTo) {
    endIntro(true);
    return;
  }
  renderer.filmCamera = intro.shot(t, introHome());
}
export function introOverlay(drawTick: number) {
  if (!intro) return;
  const t = intro.time(drawTick / 30),
    root = el("intro"),
    plan = intro.plan;
  if (introFlare && t >= introFlare.t && t < plan.dropAt) {
    const burst = Math.ceil(game.tick) + 20,
      lit = Math.min(flareRules.burnTicks, game.standTo - burst - 15);
    if (!game.standingTo || lit > 90) {
      const flare = {
        team: game.localPlayer.team,
        actor: game.localPlayerId,
        x: introFlare.x,
        z: introFlare.z,
        heading: Math.PI / 2,
        burstAt: burst,
        endsAt: burst + (game.standingTo ? lit : flareRules.burnTicks),
      };
      game.flares.flares.push({ id: ++game.flares.sequence, ...flare });
      simWorker?.send({ type: "flare", flare });
    }
    introFlare = null;
  }
  root.dataset.stage = t < introRules.title ? "title" : t < plan.dropAt ? "fly" : "drop";
  const label = root.querySelector<HTMLElement>(".intro-label")!,
    naming = intro.naming(t);
  const point = naming && intro.stopPoint(naming.index),
    at = point && renderer.project(point);
  if (naming && at && at.z > 0) {
    if (label.dataset.index !== String(naming.index)) {
      label.dataset.index = String(naming.index);
      label.className = `intro-label ${naming.stop.side}`;
      const note =
        naming.stop.note ??
        (naming.stop.side === "ours" ? "HELD BY YOUR SIDE" : naming.stop.side === "theirs" ? "HELD BY THE ENEMY" : "OPEN GROUND");
      label.innerHTML = `<div class="intro-tag"><b>${introText(naming.stop.label)}</b><small>${introText(note)}</small></div>`;
      label.classList.toggle("landmark", !!naming.stop.note);
    }
    label.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`;
    label.style.opacity = naming.alpha.toFixed(2);
  } else label.style.opacity = "0";
  const count = Math.max(intro.count(t), game.standingTo && intro.done(t) ? Math.ceil((game.standTo - drawTick) / 30) : 0);
  if (count !== introCountShown) {
    introCountShown = count;
    const call = plan.zeroHour
      ? plan.attacking
        ? "ZERO HOUR"
        : "STAND TO"
      : mapTraits(game.map).quietStart
        ? "TO THE RAID"
        : "TO THE WHISTLE";
    root.querySelector(".intro-count")!.innerHTML = count ? `<b>${count}</b><small>${call}</small>` : "";
  }
}
