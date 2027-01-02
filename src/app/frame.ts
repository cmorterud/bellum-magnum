// The frame loop: ticks owed, the camera, then every view drawn over the battle.
import { friendCommand } from "../horde/men";
import { hearHorde } from "./horde-events";
import { ShellShockView, type ShockFrame } from "./shell-shock-view";
import { viewFilter } from "../engine/render/view-filter";
import { ClassView } from "./class-view";
import { SpyView } from "./spy-view";
import { MarkHud } from "./mark-hud";
import type { Soldier } from "../sim-types";
import { angleDelta } from "../ai/senses";
import { coopState } from "./coop-state";
import { recordFlight } from "../missions/brief";
import { battleStartTick } from "./soldier";
import { crewOf, planeOf } from "../missions/dawn/state";
import { missionScript } from "../missions/scripts";
import { airshipKit } from "../render/map-models";
import { playsItself } from "../missions/director";
import { shownName } from "../soldier-names";
import { autoWalk } from "../auto-walk";
import { botCommand } from "../bot-brain";
import { idle } from "../command";
import { introRules } from "../match-intro";
import { buttons } from "./buttons";
import { deployPick } from "./hud";
import { takedownTarget, blunt } from "../melee";
import { playChargeYell } from "../charge-audio";
import { playThrust } from "../melee-audio";
import { predictedFire } from "../coop/fire-prediction";
import { eyeHeightOf } from "../crouch";
import { battlePerformance } from "../engine/battle-performance";
import { takeCommand } from "../tanks";
import { mantleLook } from "../movement";
import { canOpenBuilding } from "./hold-view";
import { weaponAim } from "../recoil";
import { FramePacer, pacingEnabled } from "../engine/frame-pacing";
import { pads } from "../pads";
import { frameSeconds } from "../engine/frame-timing";
import { keyLabel } from "../controls";
import { whistleIn } from "../music-situation";
import { gunsBlown, siegeReports } from "../siege-guns";
import { voyageLine } from "../airship-voyage";
import { rollingLine, rollingSounds } from "../rolling-stock-view";
import { dist } from "../map";
import { blackedOut } from "../night";
import { generator } from "../missions/raid-ground";
import { playGenerator, playSledge, playTrain } from "../train-audio";
import { momentLine } from "../moment-view";
import { mineLine, mineTremble, mineHeard } from "../mine-view";
import { enclosure } from "../gun-voices";
import { fortAcoustics } from "../fort-acoustics";
import { breachOpen } from "../fort-lamps";
import { rainIntensity } from "../weather";
import { tankEngineVoice } from "../tank-audio";
import { sidecarEngineVoice } from "../sidecar";
import { aircraftDrone, aircraftAt } from "../sky-life";
import { flightKit } from "../render/map-models";
import { gunnerAircraft, missionAircraft, planeRoar } from "../battle-planes";
import { overheadOf, turnOf } from "../gunner-turn";
import { cutAway, firstLook, forgetMarks, gunComesRound, keepLook, takeLook } from "./gunner-seat";
import { masked } from "../gas";
import { placementFor, mountedGun } from "../emplacements";
import { FieldGunLay, gunLook, layForDrawing, type Look } from "../gun-look";
import { scoped } from "../loadouts";
import { sighted } from "../player-view";
import { periscopeRaised } from "../periscope";
import { mates } from "../coop/hud";
import { playerSquad } from "../player-squads";
import type { RallyPoint } from "../coop/protocol";
import { rankedName } from "../ranked-name";
import { squadMarks } from "../coop/squad-marks";
import { maxNetProfileMs } from "../coop/net-profile";
import {
  el,
  root,
  combatFeedback,
  gasScreen,
  killerPin,
  jobPin,
  flagJobPin,
  momentPin,
  firstBattle,
  ironView,
  sectionView,
  aidPostView,
  mortarMap,
  friendMarks,
  musterView,
  battleSidebar,
  minimap,
  hudBeat,
  spreadRing,
  hitMark,
  columns,
  valourView,
} from "./page-shell";
import { autoplay, coopMode, params, renderReview, coopSmoke, battleMode } from "./params";
import { drill, training } from "./page-map";
import { basicComputer, foundTooSlow } from "../basic-computer";
import { watchSlowBattle } from "./slow-battle";
import { activeQuality, qualityChoice, autoQualityStored, autoQuality, saveQuality, setAutoQualityStored } from "./graphics-choice";
import {
  paused,
  renderer,
  audio,
  preferredFirstPerson,
  setPreferredFirstPerson,
  setChuteView,
  game,
  seated,
  setYaw,
  setPitch,
  yaw,
  setSeated,
  chuteLook,
  chuteView,
  pitch,
  started,
  simWorker,
  reviewManual,
  spectator,
  setCoopPredictedShots,
  coopPredictedShots,
  crouchInput,
  trainingDebriefOpen,
  recording,
  botDebug,
  setAccumulator,
  reviewFrames,
  setLast,
  last,
  setRawFrameMs,
  rawFrameMs,
  settings,
  setCallout,
  setCalloutUntil,
  mineTrembled,
  setMineTrembled,
  gasAudio,
  audioVolume,
  accumulator,
  simWorkerReady,
  simWorkerSpan,
  framesHeld,
  cameraReactions,
  uiTime,
  setUiTime,
} from "./battle-state";
import { sound, battlefield, scored, skyPlanes, updateSoundCues, markEar, coopRallyVoices, coopSaluteVoices } from "./sounds";
import { steer, keyOf, calm, deathcamAllowed, tacticalMap, held, padPlay } from "./controls";
import { tallyReporter, fieldReports, playingBeacon, visitMinutes, battleNotes } from "./reports";
import { hitFeel } from "./hit-feel";
import { effectSeconds } from "./battle-goes-on";
import { MenuPicture, StillPicture, withoutPicture } from "./still-picture";
import { pausePageOpen } from "./pause-page";
import {
  placeRecruit,
  shootHousePage,
  playBasicSounds,
  showBasicReport,
  showTrainingDebrief,
  updateTrainingMarker,
  sergeantCalls,
} from "./training-page";
import { glasses, drawGlasses } from "./glasses";
import { steadyScope, drawScope } from "./scope";
import { openBuilding, holdGhost, drawHold } from "./valour-hold";
import { intro, introHolds, introCamera, introOverlay } from "./intro";
import { drawClose } from "./battle-close";
import { closingNow, handsDown } from "../battle-close";
import { sceneCamera, sceneOverlay, sceneShown } from "./phase-scene";
import { applySimWorker, navigationFrameMs, maxCatchUpTicks, simWorkerAhead } from "./solo-worker";
import { coopHud, netProfile, saveNetProfile } from "./coop-page";
import { start } from "./battle-flow";
import { deathMuffle, updateDeathScreen } from "./death-screen";
import { killcamShown, markKillcam, playKillcam, recordKillcam } from "./killcam-view";
import { handle } from "./battle-events";
import { hud, marksOnly } from "./hud-host";
import { phoneVisit } from "../phone-visit";
import { command } from "./input";
import { page } from "./page";

// Shell shock as felt (src/app/shell-shock-view.ts), updated each frame.
let shellShockView: ShellShockView | undefined;
let shockFrame: ShockFrame = { muffle: 0, knock: 0, yaw: 0, pitch: 0, grit: 0 };
const markHud = new MarkHud(el("hud"));
const classView = new ClassView(el("hud")),
  spyView = new SpyView(el("hud"));
// A gunner over the field and his friends below (src/missions/eye/plane.ts).
// Fetched with the first battle that has a plane overhead.
let eyeHud: import("./eye-hud").EyeHud | undefined, eyeKit: Promise<unknown> | undefined;
function drawEye(tick: number) {
  // Once more after such a battle, to take down what it put up.
  const p = game.localPlayer,
    own = overheadOf(game, p.id)?.plane;
  if (!own && !game.mission?.eye && !eyeHud) return;
  const late = own ? Math.max(-6, Math.min(6, tick - own.at)) : 0;
  eyeKit ??= import("./eye-hud").then((kit) => (eyeHud = new kit.EyeHud(el("hud"))));
  if (!eyeHud) return;
  eyeHud.draw(game, p, {
    project: (v) => renderer.project(v),
    eye: renderer.camera.getPosition(),
    forward: renderer.camera.forward,
    look: autoplay && !reviewManual ? p : { yaw, pitch },
    plane: own && { x: own.x + own.vx * late, y: own.y + own.vy * late, z: own.z + own.vz * late, yaw: own.yaw },
    show: started && !paused && !held("scoreboard") && !tacticalMap.open,
  });
}
let railed = false;
let gunTurn = { yaw: 0, pitch: 0 };
let gunClock = 0;
// How far the gun has come round by itself since the last frame was drawn, and the tick that frame showed: a round
// goes where the reticle was on it.
let cameRound = { yaw: 0, pitch: 0 };
let drawnTick: number | undefined;
/** The gun of a man in the back seat, and his view with it, as it comes round by itself. */
function bringGunRound(p: Soldier, own: { turn: number }, dt: number) {
  // By the battle's clock, not the screen's: where the battle falls behind, his view must not run on without her.
  const now = game.tick / 30,
    next = Math.max(now - 0.2, Math.min(now + 0.2, gunClock + dt)),
    gone = next - gunClock;
  gunClock = next;
  // His gun stays on what he looks at while she carries him past it. Eased, so a crest or a roof
  // between him and it never jerks his view.
  const to = (game.mission
      ? missionScript(game.mission.id).view?.gun?.(game, p, { yaw, pitch })
      : gunComesRound(game, p, { yaw, pitch })) ?? { yaw: own.turn * 30, pitch: 0 },
    ease = 1 - Math.exp(-gone * 9);
  gunTurn = { yaw: gunTurn.yaw + (to.yaw - gunTurn.yaw) * ease, pitch: gunTurn.pitch + (to.pitch - gunTurn.pitch) * ease };
  const from = pitch;
  setYaw(yaw + gunTurn.yaw * gone);
  setPitch(Math.max(-1.1, Math.min(1.1, pitch + gunTurn.pitch * gone)));
  cameRound = { yaw: gunTurn.yaw * gone, pitch: pitch - from };
}
const takeGun = () => {
  gunTurn = { yaw: 0, pitch: 0 };
  gunClock = game.tick / 30;
};
function turnToWatch(p: Soldier, dt: number) {
  cameRound = { yaw: 0, pitch: 0 };
  // In an aeroplane his seat comes round with it, and he sees out of it with his own eyes.
  if (p.aloft) {
    if (intro) return;
    const turn = turnOf(game, p.id);
    if (turn) keepLook({ yaw, pitch, first: preferredFirstPerson });
    if (!preferredFirstPerson) {
      setPreferredFirstPerson(true);
      setChuteView(true);
    }
    if (game.mission?.stage === "ride") {
      // On the wing he starts out looking across at the airship, and then looks where he likes.
      if (seated !== p.id) {
        setYaw(p.yaw);
        setPitch(p.pitch);
      }
      setSeated(p.id);
      return;
    }
    const air = game.mission?.air,
      crew = crewOf(game.mission, p.id),
      own = air ? planeOf(game.mission!, crew) : overheadOf(game, p.id)?.plane;
    // Without a machine he looks about as he likes, from behind the other crew's.
    if (!own) return;
    if (air && crew) {
      // The pilot looks where he wants her to go, and leans on the rudder; the other man has his gun.
      const flies = p.id === crew.pilot,
        seat = p.id * 2 + Number(flies),
        // In the squadron he only looks about; when he is given the stick she goes on the way she was going.
        handed = flies && !air.rails && railed && Math.abs(angleDelta(own.yaw, yaw)) > 0.5;
      railed = air.rails;
      if (seated !== seat || handed) {
        setYaw(own.yaw + (flies ? 0 : Math.PI));
        setPitch(flies ? 0 : 0.05);
        takeGun();
      } else if (!flies) bringGunRound(p, own, dt);
      else if (!air.rails) setYaw(yaw + steer().x * 0.9 * dt);
      else setYaw(yaw + own.turn * 30 * dt);
      // Climbing out along the wing he faces the fire, and his gun again on the way back.
      if (!flies && crew.fire && crew.fire.out > 0 && crew.fire.out < 1) {
        const ease = 1 - Math.exp(-dt * 5),
          out = crew.fire.left > 0;
        setYaw(yaw + angleDelta(yaw, own.yaw + (out ? -0.5 : Math.PI)) * ease);
        setPitch(pitch + ((out ? -0.25 : 0.05) - pitch) * ease);
      }
      setSeated(seat);
      return;
    }
    if (seated !== p.id) {
      // He takes his seat looking down over the side at his own men.
      const man = turn ? undefined : game.players.find((q) => !q.aloft && q.team === p.team && q.hp > 0),
        first = turn && firstLook(game, p);
      setYaw(first ? first.yaw : man ? Math.atan2(man.x - p.x, p.z - man.z) : own.yaw + Math.PI / 2);
      setPitch(
        first ? first.pitch : man ? Math.max(-0.7, Math.min(-0.08, Math.atan2(man.y - p.y, Math.hypot(man.x - p.x, man.z - p.z)))) : -0.4,
      );
      takeGun();
      if (turn) cutAway();
    } else {
      bringGunRound(p, own, dt);
    }
    setSeated(p.id);
    return;
  }
  // Down from a turn at the gun he has earned: he looks where he looked before it.
  const before = takeLook();
  if (before) {
    if (p.hp > 0) {
      setYaw(before.yaw);
      setPitch(before.pitch);
    }
    setPreferredFirstPerson(before.first);
    setChuteView(false);
    forgetMarks();
    cutAway();
  }
  // Down on her deck: back to the view he plays in.
  if (seated >= 0 && game.map.mission?.id === "airship") {
    recordFlight();
    if (chuteView) {
      setPreferredFirstPerson(settings.firstPerson);
      setChuteView(false);
    }
  }
  // A player alone who has left the gun for the ground: he looks where the work is.
  if (seated >= 0 && game.mission?.eye) {
    const job = game.mission.goals.find((q) => q.open && !q.done);
    if (job) setYaw(Math.atan2(job.x - p.x, p.z - job.z));
    setPitch(0);
    setPreferredFirstPerson(settings.firstPerson);
  }
  setSeated(-1);
  const look = game.mission && performance.now() - chuteLook >= 1500 ? missionScript(game.mission.id).view?.look?.(game, p) : undefined;
  if (!look) return;
  const ease = 1 - Math.exp(-dt * 2.4);
  setYaw(yaw + angleDelta(yaw, look.yaw) * ease);
  setPitch(pitch + (look.pitch - pitch) * ease);
}
// In an aeroplane: the crew's marks and dials (src/flight/hud.ts), and the guns that answer to no soldier's shot.
let heardTick = -1;
let flightHud: import("../flight/kit").FlightHud | undefined;
/** Who is in the players' other machine, by name. */
function otherAirmen(p: Soldier) {
  const c = game.mission?.air?.crews.find((q) => q.pilot !== p.id && q.gunner !== p.id);
  const names = [c?.pilot, c?.gunner].filter((id): id is number => id !== undefined && game.humanPlayerIds.includes(id));
  return names.length ? names.map((id) => shownName(game, game.players[id]).toUpperCase()).join(" AND ") : undefined;
}
function drawFlight(tick: number, dt: number) {
  const m = game.mission,
    p = game.localPlayer,
    up = !!m?.air && started;
  root.classList.toggle("flying", up);
  if (!m || !up) return flightHud?.rest();
  if (game.tick !== heardTick) {
    const from = game.tick - heardTick > 10 ? game.tick - 1 : heardTick;
    heardTick = game.tick;
    if (audio && !paused) for (const cue of flightKit().flightSounds(game, from, p)) audio.play(cue);
  }
  const key = keyOf;
  if (!flightHud) flightHud = new (flightKit().FlightHud)(el("hud"), columns);
  flightHud.draw({
    mission: m,
    id: p.id,
    tick,
    dt,
    project: (v) => renderer.project(v),
    eye: renderer.camera.getPosition(),
    forward: renderer.camera.forward,
    show: !paused && !intro,
    others: otherAirmen(p),
    ammo: p.ammo,
    reserve: p.reserve,
    reloading: !!p.reloadAt,
    keys: {
      forward: key("forward"),
      backward: key("backward"),
      left: key("left"),
      right: key("right"),
      grenade: key("grenade"),
      interact: key("interact"),
      reload: key("reload"),
      view: key("view"),
      primary: key("primary"),
      sidearm: key("sidearm"),
      order: key("order"),
    },
  });
}
// Seconds a step stands for: a battle at 60 Hz takes an input every half tick (src/engine/tick.ts).
const stepSeconds = () => (coopState.client?.stepTicks ?? simWorker?.stepTicks ?? 1) / 30;
export function stepSimulation() {
  const botDriven = autoplay && !reviewManual && game.localPlayer.hp > 0;
  // A worker's bot decides there, where the battle is.
  let input =
    botDriven && !simWorker
      ? (playsItself(game, game.localPlayer) ?? (game.horde ? friendCommand : botCommand)(game, game.localPlayer))
      : command();
  if (coopState.pilot && game.localPlayer.hp > 0) {
    // The camera, and the shot drawn ahead of the server's, go where the scripted player looks.
    // His picks for class and gun go along, as a person's do.
    Object.assign(input, coopState.pilot(game, game.localPlayer), { masteries: input.masteries });
    setYaw(input.yaw);
    setPitch(input.pitch);
  }
  input.firstPerson = preferredFirstPerson;
  // Through the glasses he is an observer at work: his lenses glint to the enemy.
  if (glasses && renderer.glasses > 0.5) input.observing = true;
  if (tacticalMap.open) input.planning = true;
  if (sceneShown()) Object.assign(input, { ...idle(), yaw, pitch, firstPerson: preferredFirstPerson });
  if (introHolds()) {
    // The intro flies the camera; the soldier stands ready, seen from outside
    // until the drop is nearly in his eyes.
    const t = intro ? intro.time(game.tick / 30) : Infinity;
    Object.assign(input, {
      ...idle(),
      yaw,
      pitch,
      firstPerson: preferredFirstPerson && (!intro || t > intro.plan.length - introRules.drop * 0.35),
    });
  }
  // At the gun over the field he fires by what he saw, not by what the next frame will show.
  const overField = !botDriven && !coopState.pilot && !!game.localPlayer.aloft && !game.mission?.air;
  if (overField) {
    input.yaw -= cameRound.yaw;
    input.pitch -= cameRound.pitch;
  }
  input.redeploy = buttons.pendingRedeploy;
  buttons.pendingRedeploy = false;
  if (game.localPlayer.hp <= 0) input.deploy = deployPick.choice;
  // The fight is over: he walks and looks about, and his weapon stays down.
  if (closingNow(game)) input = handsDown(input);
  const walks = !coopMode && !!padPlay?.walksItself && !introHolds() && !sceneShown() && !closingNow(game);
  // Alone, a shot is judged by the picture he aimed at (src/lag-compensation.ts). A review steps the battle without drawing it.
  const aimedBy = overField || (!botDriven && !coopState.pilot && !renderReview) ? drawnTick : undefined;
  if (coopMode) {
    const fired = coopState.client?.input(
      input,
      {
        salute: buttons.pendingSalute,
        rally: buttons.pendingRally,
        spot: buttons.pendingSpot,
        point: buttons.pendingPoint,
        back: !!input.melee && !!takedownTarget(game, game.localPlayer),
        watch: spectator.current ?? undefined,
      },
      game.localPlayer,
    );
    // V pressed: the thrust is heard now, not a round trip later.
    const lunged = coopState.client?.melee.take();
    if (lunged && audio) {
      if (lunged.kind === "charge") playChargeYell(audio, null, 1, 0.045, game.localPlayerId);
      else playThrust(audio, null, blunt(lunged.kind), undefined, game.localPlayerId);
    }
    buttons.pendingSalute = buttons.pendingRally = buttons.pendingSpot = false;
    buttons.pendingPoint = undefined;
    // The shot is seen and heard at the trigger; the server's round follows.
    if (fired && coopState.client) {
      const drawn = { ...(coopState.client.drawn ?? game.localPlayer), yaw, pitch, ...coopState.client.fire.recoil };
      handle(predictedFire(drawn, eyeHeightOf(drawn), -setCoopPredictedShots(coopPredictedShots + 1), game.tick));
    }
    return;
  }
  if (simWorker) {
    simWorker.input(input, botDriven && !introHolds(), walks, aimedBy);
    return;
  }
  renderer.remember(game);
  const simStart = battlePerformance.begin();
  game.screenTick = aimedBy;
  game.step(walks ? autoWalk(game, game.localPlayer, input) : input);
  // ?tank=1: begin in command of your side's tank.
  if (game.tick === 1 && params.get("tank") === "1" && !autoplay) takeCommand(game, game.localPlayer);
  const finaleWasPassed = training?.finalePassed;
  training?.observe(game, input);
  const basic = training?.basic;
  if (basic) {
    playBasicSounds(basic.sounds.splice(0));
    // A skipped step may have stood him up somewhere else.
    if (basic.released) {
      basic.released = false;
      placeRecruit(game.localPlayer);
    }
    if (training && basic.done && !trainingDebriefOpen) showBasicReport(training, basic);
  }
  if (training?.shoot) shootHousePage!.follow(training, training.shoot, trainingDebriefOpen);
  battlePerformance.end("simulation", simStart);
  settleTick();
  const diagnosticsStart = battlePerformance.begin();
  if (recording)
    recording.log.presentation = {
      feedback: { ...battlefield.stats },
      audio: audio ? structuredClone(audio.stats) : undefined,
      recent: [...battlefield.recent],
      soldiers: { ...renderer.soldierStats },
    };
  recording?.tick(game, input);
  battlePerformance.end("diagnostics", diagnosticsStart);
  if (training?.finalePassed && !finaleWasPassed) showTrainingDebrief(training);
  const nextStation = training?.advanceRoute(game);
  if (training && nextStation != null) {
    training.select(nextStation);
    start({ x: game.localPlayer.x, z: game.localPlayer.z, yaw, pitch });
  }
}
const fieldGunLay = new FieldGunLay();
let satAt: number | undefined;
/** The look at a gun. Sitting down at a field gun it starts from where the gun points, not from the walk up to it. */
function lookAtGun(gun: ReturnType<typeof mountedGun>, soldier: Look) {
  const sat = gun?.owner !== satAt;
  satAt = gun?.owner;
  if (!gun) return;
  const look = gunLook(gun, { yaw, pitch }, soldier, (autoplay && !reviewManual) || (sat && !!gun.field));
  setYaw(look.yaw);
  setPitch(look.pitch);
}
// After a tick, on the page or in the worker: the view follows what the
// soldier became, and the tick's events are heard and shown.
export function settleTick() {
  const player = game.localPlayer;
  if (training && game.events.some((e) => e.type === "respawn" && e.actor === game.localPlayerId)) {
    setYaw(player.yaw);
    setPitch(player.pitch);
    crouchInput.reset();
  }
  // In melee the mouse keeps its own look: the soldier turns toward it at the
  // lunge's turn rate (src/melee.ts) and the view catches up, so no movement
  // is thrown away.
  // At a gun or mortar too, held within its arc (src/gun-look.ts).
  const crewed = mountedGun(game, player);
  lookAtGun(crewed, player);
  if (!crewed && player.mantle) setYaw(mantleLook(player.mantle, yaw));
  if (player.hp <= 0 || player.downed) buttons.placingGun = false;
  if (buttons.building && !canOpenBuilding(game, player)) openBuilding(false);
  const eventStart = battlePerformance.begin();
  if (tallyReporter) {
    tallyReporter.observe(game.events);
    tallyReporter.tick(performance.now());
  }
  for (const e of game.events) handle(e);
  recordKillcam();
  botDebug?.observe(game);
  battlePerformance.end("events", eventStart);
  const feedbackStart = battlePerformance.begin();
  battlefield.step(game);
  hearHorde();
  battlePerformance.end("feedback", feedbackStart);
}
// `every`: how many ticks between frames, so a review can skip along where nobody looks.
export function advanceReview(ticks: number, every = 1) {
  if (!renderReview || !started || paused || !Number.isInteger(ticks) || ticks < 0 || ticks > 900) throw Error("Invalid review advance");
  for (let i = 0; i < ticks && !paused && game.phase !== "ended"; i++) {
    stepSimulation();
    renderer.deathView = combatFeedback.camera(game, game.tick, weaponAim(game.localPlayer));
    if ((ticks - 1 - i) % every === 0) renderer.draw(game, 1, every / 30, params.has("overview"));
  }
  setAccumulator(0);
  hud(performance.now());
  updateTrainingMarker();
  return { tick: game.tick, frames: reviewFrames };
}
/** Review only: the battle as a fast display would draw it, `alpha` of the way through the tick. */
let reviewHeld = false;
export function drawReview(alpha: number, dt: number) {
  // From here on the page draws only when asked, so a picture stays put.
  reviewHeld = true;
  hitFeel.beat();
  renderer.draw(game, alpha, dt, false);
  renderer.drawFrame(performance.now());
  hud(performance.now());
  hitMark.draw(renderer.drawTick(game, alpha), calm);
}
// In co-op a tick only sends an input, and the server walks the soldier in
// real time, so a long frame still sends every input it owed (up to 0.2 s);
// dropping them would leave the server's soldier ahead of the page's.
const coopCatchUpTicks = 6;

// An error thrown anywhere in a frame must not end the loop, or the battle
// would stand still for good. The next frame is asked for first; the error is
// still reported.
let frameErrors = 0;
const spent = { work: 0, draw: 0 };
// Half as often where the page has the least time: the whole HUD is some 3 ms of a slow phone's frame.
const hudEveryMs = () => (phoneVisit.on || basicComputer.on ? 90 : 50);
let marksAt = 0;
// Holds frames to an even pace on fast displays.
const pacer = new FramePacer();
// A page left for good has given its memory back (src/engine/render/leave-memory.ts), and may still be asked for a frame.
let gone = false;
addEventListener("pagehide", (event) => {
  gone = !event.persisted;
});
const measuringQuality = () => qualityChoice === "auto" && !autoQualityStored;
const stillPicture = new StillPicture(),
  menuPicture = new MenuPicture();
// Out of sight a browser may let go of the picture, so it is drawn again on the way back.
let sights = 0;
document.addEventListener("visibilitychange", () => sights++);
/** All that changes the picture from the pause page, or clears it. Sound isn't among it, so its sliders stay quick. */
const looks = () => {
  const { posterLook, hud, hudScale, teamShapes, firstPerson } = settings,
    { width, height } = renderer.canvas;
  return [
    innerWidth,
    innerHeight,
    devicePixelRatio,
    width,
    height,
    activeQuality(),
    sights,
    calm,
    posterLook,
    hud,
    hudScale,
    teamShapes,
    firstPerson,
  ].join();
};
export function frame(now: number) {
  if (gone) return;
  requestAnimationFrame(frame);
  if (reviewHeld || framesHeld) return;
  pacer.free = !pacingEnabled() || renderReview || coopSmoke || measuringQuality();
  if (!pacer.due(now)) return;
  // (The pause test, pause-test.ts, measures the menu with the battle drawn behind it.)
  const begun = performance.now(),
    menu = started && paused && !!renderer && !renderReview && !params.has("pausetest") && pausePageOpen(),
    still = stillPicture.holds(now, menu && !coopMode, looks),
    unseen = menuPicture.skips(now, menu && coopMode);
  if (!still) renderer?.frameBegin();
  try {
    runFrame(now, still);
  } catch (error) {
    if (frameErrors++ < 5) console.error("Frame failed", error);
    fieldReports.error(error, "frame");
    setLast(Math.max(last, now));
  }
  const ran = performance.now();
  if (unseen) withoutPicture(renderer.app, () => renderer.drawFrame(now));
  else if (!still) renderer?.drawFrame(now);
  const battle = started && !paused,
    work = performance.now() - begun;
  spent.work = ran - begun;
  spent.draw = work - spent.work;
  battlePerformance.time("page", work);
  // From the screen's refresh to this frame's turn: the page was at something else.
  battlePerformance.time("beforePage", Math.max(0, begun - now));
  pacer.ran(now, work, battle, renderer?.dynamicResolution?.room ?? { less: false, more: false });
}
function runFrame(now: number, still = false) {
  battlePerformance.frame(now, game?.tick ?? 0, !started || paused);
  setRawFrameMs(now - last);
  pads.poll(now);
  if (renderer) fieldReports.pageReady(now);
  const inBattle = started && !paused && !document.hidden && game.phase !== "ended";
  // The time since the last frame began went on that one.
  fieldReports.frame(rawFrameMs, inBattle, spent);
  playingBeacon.frame(inBattle, now);
  if (inBattle) battleNotes?.look(game, glasses);
  watchSlowBattle(rawFrameMs, inBattle);
  visitMinutes.frame(rawFrameMs, inBattle, now, coopState.client?.connection(now), spent.work + spent.draw, spent.draw);
  renderer?.eyeFrame(rawFrameMs, started && !paused && !renderReview);
  renderer?.resolutionFrame(rawFrameMs, started && !paused && !renderReview && !measuringQuality(), pacer.intervalMs, pacer.slowed);
  if (started && !paused && !renderReview && measuringQuality()) {
    const next = autoQuality.frame(rawFrameMs);
    if (next) renderer.stepDown(next);
    if (autoQuality.done) {
      saveQuality("auto:" + autoQuality.quality);
      setAutoQualityStored(true);
      if (autoQuality.tooSlow) foundTooSlow();
    }
  }
  const dt = frameSeconds(now, last);
  setLast(Math.max(last, now));
  if (still) return;
  if (started) {
    // Shell shock: the near burst whites out, rings and dulls; shaking wanders the aim.
    shellShockView ??= new ShellShockView(el("hud"), (tone) => viewFilter(renderer.app).set("shock", tone));
    shellShockView.calm = calm;
    renderer.battle().core.lights.calm = calm;
    shellShockView.digKey = keyLabel(settings.bindings.interact);
    renderer.deathSequenceOn = deathcamAllowed && !calm;
    // A render review's clock is its ticks, so its stills land where it asks.
    shockFrame = shellShockView.update(game.localPlayer, game.tick, renderReview ? (game.tick * 1000) / 30 : now, paused ? 0 : dt, !paused);
    renderer.knock = shockFrame.knock;
    if (!paused && !renderReview) {
      // Heard from where the camera is: the comrade on screen while you wait.
      battlefield.watching = renderer.spectating;
      const watched = game.localPlayer.hp <= 0 && renderer.spectating !== null ? game.players[renderer.spectating] : undefined,
        p = watched ?? game.localPlayer,
        view = watched ? (renderer.watchedLook ?? weaponAim(p)) : weaponAim(p);
      audio?.listener(
        { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
        (watched ? null : combatFeedback.camera(game, game.tick, view))?.yaw ?? view.yaw,
        (watched ? null : combatFeedback.camera(game, game.tick, view))?.pitch ?? view.pitch,
      );
      if (!paused) turnToWatch(game.localPlayer, dt);
      if (!autoplay) {
        setYaw(yaw + shockFrame.yaw);
        setPitch(Math.max(-1.1, Math.min(1.1, pitch + shockFrame.pitch)));
      }
      if (shockFrame.grit) audio?.helmetGrit(0.25 + shockFrame.grit * 0.3);
      audio?.muffle(Math.max(battlefield.state(game.tick).muffle, deathMuffle(), shockFrame.muffle));
      if (audio && scored()) audio.music.update(whistleIn(game));
      // A co-op page may be on a half tick, and draw no whole one for a while.
      const wholeTick = Math.floor(game.tick);
      const mined = mineLine(game) ?? momentLine(game) ?? rollingLine(game) ?? voyageLine(game);
      if (mined) {
        setCallout(mined);
        setCalloutUntil(performance.now() + 400);
      }
      const tremble = mineTremble(game);
      if (tremble && now - mineTrembled > 260) {
        if (!mineTrembled) audio?.mineTremble((game.mine!.at - game.tick) / 30, 0.5 * mineHeard({ ...game.mine!, y: 0 }, p).level);
        setMineTrembled(now);
        // Felt the same all along both lines.
        renderer.battle().core.shake(renderer.camera.getPosition(), tremble * 0.32);
      }
      if (audio && game.phase === "playing" && game.artillery.enabled)
        for (const { delay, level } of siegeReports(game.map.siegeGuns, wholeTick, p, gunsBlown(game))) audio.siegeGun(delay, level);
      if (game.phase !== "ended")
        for (const s of rollingSounds(game.map, wholeTick)) if (audio) playTrain(audio, { ...s, engine: !!s.track.crushes });
      // Sledges on the timber slides, the nearest few, half a second at a time.
      if (audio && game.map.slides && game.phase === "playing" && wholeTick % 15 === 0)
        for (const q of game.players
          .filter((q) => q.slide && q.hp > 0 && dist(q, p) < 80)
          .sort((a, b) => dist(a, p) - dist(b, p))
          .slice(0, 3))
          playSledge(audio, { x: q.x, y: q.y, z: q.z }, 0.5, q === p);
      if (audio && game.map.power && !blackedOut(game) && wholeTick % 30 === 0 && dist(p, generator) < 70)
        playGenerator(audio, { ...generator, y: 0.6 }, 1);
      if (wholeTick % 6 === 0) audio?.surroundings(enclosure(game.map, p));
      if (game.map.fort) audio?.fortRoom(fortAcoustics(game.map.fort, p, breachOpen(game.map)));
      if (game.rain && wholeTick % 15 === 0) audio?.rain(true, rainIntensity(game.tick / 30));
      if (audio && wholeTick % 2 === 0) {
        const ear = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
          mine = p.hp > 0 ? p.tank : undefined;
        audio.tanks.update(
          game.tanks.list
            .flatMap((t) => {
              const own = t.id === mine,
                voice = tankEngineVoice(t, ear, own);
              return voice
                ? [
                    {
                      id: t.id,
                      at: own ? ear : { x: t.x, y: t.y + 1.2, z: t.z },
                      voice,
                      own,
                      d: own ? -1 : Math.hypot(t.x - ear.x, t.z - ear.z),
                    },
                  ]
                : [];
            })
            .sort((a, b) => a.d - b.d),
          started && game.phase !== "ended" && !paused,
        );
        const riding = p.hp > 0 ? p.sidecar : undefined;
        if (game.sidecars.list.length)
          audio.motorcycles.update(
            game.sidecars.list
              .flatMap((b) => {
                const own = b.id === riding,
                  voice = sidecarEngineVoice(b, ear, own);
                return voice
                  ? [
                      {
                        id: b.id,
                        at: own ? ear : { x: b.x, y: b.y + 0.5, z: b.z },
                        voice,
                        own,
                        d: own ? -1 : Math.hypot(b.x - ear.x, b.z - ear.z),
                      },
                    ]
                  : [];
              })
              .sort((a, b) => a.d - b.d),
            started && game.phase !== "ended" && !paused,
          );
      }
      if (wholeTick % 3 === 0 && game.mission?.air) {
        const note = flightKit().engineNote(game.mission, game.tick, game.localPlayerId);
        audio?.aircraft(note.level, note.pitch);
      } else if (wholeTick % 3 === 0 && renderer.skyLifeOn) {
        const drone = aircraftDrone(aircraftAt(game.map, game.tick / 30, skyPlanes), { x: p.x, y: p.y + eyeHeightOf(p), z: p.z });
        const ear = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
          called = missionAircraft(
            game.mission?.planes?.filter((q) => q.side !== "wreck"),
            game.tick,
            gunnerAircraft(game, game.tick),
          );
        const dive = called.length ? aircraftDrone(called, ear) : undefined;
        audio?.aircraft(drone.level + (dive ? dive.level + planeRoar(called, ear) : 0), dive?.pitch ?? drone.pitch);
      }
      gasAudio.volume(audioVolume);
      gasAudio.update(game.localPlayer.hp > 0 && masked(game.localPlayer, game.tick), gasScreen.breath, gasScreen.kind);
      steadyScope(dt, now);
      applySimWorker(dt);
      setAccumulator(accumulator + dt);
      let steps = 0;
      // All of this frame's ticks share one navigation rebuild budget.
      if (!coopMode) game.navigationDeadline = performance.now() + navigationFrameMs;
      const step = stepSeconds(),
        catchUp = coopMode ? coopCatchUpTicks / 30 : maxCatchUpTicks / 30,
        most = Math.round(catchUp / step);
      while (accumulator >= step && steps++ < most && !(simWorker && simWorker.inFlight + steps > simWorkerAhead / simWorker.stepTicks)) {
        setAccumulator(accumulator - step);
        stepSimulation();
        if (paused) break;
      }
      simWorker?.flush();
      if (!coopMode) game.navigationDeadline = Infinity;
      // Not in the first half second, which has enough to do.
      if (game.tick > battleStartTick + 15) renderer.afterwards?.run(dt * 1000);
      // After a long frame, catch up over the next frames instead of
      // running a burst of ticks that makes the next frame long too. A
      // machine that can't keep up runs slower rather than spiralling.
      setAccumulator(Math.min(accumulator, catchUp));
    }
    renderer.artilleryPreview = null;
    renderer.machineGunPreview = buttons.placingGun && !paused && !tacticalMap.open ? placementFor(game, game.localPlayer, yaw) : holdGhost;
    // Ticks still owed are drawn at the latest state rather than extrapolated.
    // A worker's ticks come back a little after the frame that sent them, so
    // the screen keeps its own clock across those instead of the accumulator's.
    const alpha =
      coopState.client?.alpha(now) ??
      (simWorker && simWorkerReady
        ? Math.max(0, Math.min(1, 1 - (game.tick - simWorker.playout.shown) / (simWorkerSpan || 1)))
        : Math.min(1, accumulator * 30));
    // Co-op and the worker draw between states half a tick apart or more; every clock runs across that gap.
    renderer.tickSpan = coopState.client?.span ?? (simWorker && simWorkerReady ? simWorkerSpan : 1);
    renderer.soldierLead = coopState.client?.lead ?? 0;
    // The worker's soldier takes the mouse's look a frame late: this page's
    // copy turns with it now, where nothing but the mouse turns him.
    // In the back seat of an aeroplane his view comes round between ticks too, wherever the battle runs.
    if ((simWorker || (!coopMode && game.localPlayer.aloft && !game.mission?.air)) && !autoplay) {
      const p = game.localPlayer;
      if (p.hp > 0 && !p.downed && !p.mantle && !p.melee && p.mountedGun === undefined && p.tank === undefined && p.sidecar === undefined) {
        p.yaw = yaw;
        p.pitch = Math.max(-1.1, Math.min(1.1, pitch));
      }
    }
    const drawTick = (drawnTick = renderer.drawTick(game, alpha));
    renderer.cameraReaction = battlefield.state(drawTick, cameraReactions && !calm && !paused);
    const drawStart = battlePerformance.begin();
    // Solo, the gun he works follows the mouse on every frame, not only when a tick lays it. Online, predict does it.
    const own = game.localPlayer,
      crewed = coopState.client || (autoplay && !reviewManual) || own.hp <= 0 || own.downed ? undefined : mountedGun(game, own),
      layBack = crewed && layForDrawing(crewed, yaw, pitch, fieldGunLay, now);
    renderer.deathView = combatFeedback.camera(game, drawTick, weaponAim(game.localPlayer));
    playKillcam(drawTick);
    introCamera(drawTick);
    sceneCamera(drawTick);
    if (renderer.flightView) renderer.flightView.mouse = autoplay && !reviewManual ? undefined : { yaw, pitch };
    if (!paused) hitFeel.beat();
    renderer.draw(
      game,
      alpha,
      // A filmed set piece moves only when the review advances it, so its
      // frames don't depend on how long the software GPU took over the last.
      renderer.filmCamera && !intro && (reviewManual || !sceneShown()) ? 0 : effectSeconds(dt, paused, coopMode),
      !coopMode && params.has("overview"),
      !paused ? coopState.client?.predict(game, yaw, pitch, preferredFirstPerson, accumulator / stepSeconds(), now) : undefined,
      coopMode ? coopState.salutes : undefined,
      coopMode && !drill ? coopState.rallies : sergeantCalls(),
    );
    layBack?.();
    drawScope(drawTick, now);
    drawGlasses(dt);
    // Online no tick settles here, so the look at a field gun is held near it now.
    if (coopState.client) {
      const laidGun = mountedGun(game, game.localPlayer);
      lookAtGun(laidGun?.field ? laidGun : undefined, laidGun ?? game.localPlayer);
    }
    updateTrainingMarker();
    updateDeathScreen(now);
    const pins = !paused && !held("scoreboard") && !tacticalMap.open && !sceneShown();
    momentPin.draw(renderer, game, pins && !firstBattle.teachingShot);
    jobPin.draw(renderer, game, pins);
    flagJobPin.draw(renderer, game, pins, keyLabel(settings.bindings.interact));
    killerPin.draw(
      renderer,
      game,
      drawTick,
      !paused && !held("scoreboard") && !tacticalMap.open && !killcamShown(),
      spectator.current !== null,
    );
    markKillcam(pins);
    valourView.draw(game, now);
    drawHold();
    drawFlight(drawTick, dt);
    ironView.draw(game, !paused, audio);
    sectionView.draw(renderer, game, !paused && !tacticalMap.open && !glasses);
    aidPostView.draw(renderer, game, !paused && !held("scoreboard") && !tacticalMap.open && !glasses && settings.hud !== "frontLine");
    mortarMap.update(game, buttons.aim && !paused && !held("scoreboard") && !tacticalMap.open);
    // Co-op friends carry their own markers; in a public battle, his squad's do.
    friendMarks.draw(
      renderer,
      game,
      yaw,
      pitch,
      !paused && !held("scoreboard") && !tacticalMap.open && !glasses && settings.hud !== "frontLine" && !periscopeRaised(game.localPlayer),
      (q) => coopMode && game.humanPlayerIds.includes(q.id) && (!battleMode || playerSquad(q.id) === playerSquad(game.localPlayerId)),
    );
    musterView.draw(renderer, game, !paused && !tacticalMap.open && !glasses);
    if (audio && !paused) renderer.chargeView?.hear(audio, game.localPlayer);
    if (audio && !paused && game.map.zeppelin) airshipKit().hearAirship(audio, game);
    updateSoundCues(now);
    introOverlay(drawTick);
    drawClose();
    sceneOverlay(drawTick);
    // The minimap turns with the view every frame, not at the HUD's 20 Hz.
    // The mouse's own yaw, so it never waits for a tick; a bot-driven review follows the soldier.
    // Where he fell, it stays as it was turned.
    if (!battleSidebar.hidden)
      minimap.draw(now, game.localPlayer.hp <= 0 ? undefined : autoplay && !reviewManual ? game.localPlayer.yaw : yaw);
    hudBeat?.draw(now);
    spreadRing.draw(now);
    hitMark.draw(drawTick, calm);
    // Enemies a sniper on your side has hit (src/soldier-classes.ts).
    markHud.draw(
      renderer,
      game.localPlayer,
      game.players,
      drawTick,
      !paused &&
        !held("scoreboard") &&
        !tacticalMap.open &&
        game.localPlayer.hp > 0 &&
        !(scoped(game.localPlayer) && sighted(game.localPlayer, game.tick, true)) &&
        !periscopeRaised(game.localPlayer),
    );
    // What his class can work on: wire for an engineer, hurt friends for a medic.
    spyView.draw(renderer, game, !paused && !held("scoreboard") && !tacticalMap.open && !glasses);
    classView.draw(renderer, game, !paused && !held("scoreboard") && !tacticalMap.open && !glasses && !buttons.building);
    drawEye(drawTick);
    if (coopHud) {
      const player = game.localPlayer;
      // In a split squad the friends on the other side are enemies: no markers.
      // Teammates on your side; in a public battle, your squad (src/player-squads.ts).
      const others = mates(player.id, coopState.humans, coopState.connected, coopState.pings, (seat) =>
        rankedName(game.map, game.players[seat]),
      ).filter((m) => game.players[m.seat]?.team === player.team && (!battleMode || playerSquad(m.seat) === playerSquad(player.id)));
      const playing = !paused && !held("scoreboard") && !tacticalMap.open && player.hp > 0;
      const hearSignal = !paused && game.phase === "playing" && coopState.connected[player.id];
      coopRallyVoices.step(
        drawTick,
        coopState.rallyTicks,
        hearSignal ? (seat) => battlefield.coopVoice(game, seat, "on-me", coopState.rallies[seat]?.at) : undefined,
      );
      coopSaluteVoices.step(drawTick, coopState.salutes, hearSignal ? (seat) => battlefield.coopVoice(game, seat, "hold-line") : undefined);
      const showMarkers = playing && !(scoped(player) && sighted(player, game.tick, true)) && !periscopeRaised(player);
      coopHud.draw(
        renderer,
        player,
        others.map((mate) => {
          const soldier = game.players[mate.seat],
            crewed = soldier.tank;
          return { mate, soldier, tank: crewed === undefined ? undefined : game.tanks.list.find((t) => t.id === crewed) };
        }),
        drawTick,
        coopState.salutes,
        showMarkers,
      );
      // The newest regroup call among the other players.
      const rally = others
        .map((m) => coopState.rallies[m.seat])
        .reduce<RallyPoint | null>((a, r) => (r && (!a || r.tick > a.tick) ? r : a), null);
      coopHud.drawRally(renderer, player, showMarkers && hearSignal ? rally : null, drawTick);
      // What you and your squad have pointed at; both maps show it too.
      const squad = [player.id, ...others.map((m) => m.seat)];
      coopState.marks = squadMarks(
        game,
        player.id,
        squad,
        coopState.spots,
        drawTick,
        (seat) => others.find((m) => m.seat === seat)?.name ?? "Teammate",
      );
      coopHud.drawSpots(renderer, player, showMarkers ? coopState.marks : []);
      const news = markEar.listen(squad, coopState.spots, drawTick);
      if (news && hearSignal) sound(news === "mark" ? 1500 : 1050, 0.06, 0.045);
      coopHud.salutes(game.tick, player.id, coopState.salutes, playing && coopState.connected[player.id], others);
      coopHud.connection(coopState.client && game.phase !== "ended" ? coopState.client.connection(now) : undefined, others);
      if (netProfile?.recording) {
        if (netProfile.elapsedMs > maxNetProfileMs) saveNetProfile("15 minute limit");
        else coopHud.recording(netProfile.elapsedMs);
      }
    }
    battlePerformance.end("presentation", drawStart);
    if (now - marksAt > 50) {
      const hudStart = battlePerformance.begin();
      if (now - uiTime > hudEveryMs()) {
        hud(now);
        setUiTime(now);
      } else marksOnly();
      battlePerformance.end("hud", hudStart);
      marksAt = now;
    }
  }
}

Object.assign(page, { settleTick });
