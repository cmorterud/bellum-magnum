// Keyboard and mouse, and the command they make each tick.
import { type Command, idle } from "../command";
import { buttons } from "./buttons";
import { rideOf } from "../sidecar";
import { canPlaceBag } from "../bandage-bag";
import { mountedGun, nearbyGun, setsUpKit, placementFor } from "../emplacements";
import { coopState } from "./coop-state";
import { coverUp } from "../loading-cover";
import { wrapTab } from "../engine/ui/focus-trap";
import { canDropEmptyFlame } from "../flamethrower";
import { classHint, deployOptions, deployPick } from "./hud";
import { glassesRules } from "../field-glasses";
import { callIndex, mapCallKey, mapCalls } from "../artillery-map";
import { canOpenBuilding, buildChoices } from "./hold-view";
import { saveControls, keyLabel } from "../controls";
import { saveStore } from "../save-store";
import { frontLineRules } from "../hud-preset";
import { kickTarget } from "../kick";
import { pads } from "../pads";
import { gasMap } from "../gas";
import { planMantle } from "../movement";
import { inputNames } from "../input-names";
import { kitName } from "../loadout-picker";
import { masteryOffered, samePicks } from "../class-mastery";
import { canDraw, scoped } from "../loadouts";
import { weaponProfile } from "../weapons";
import { scopeZoom, sightZoom } from "../player-view";
import { type PadHost, PadPlay } from "./pad-play";
import { autoMoveAsked, phoneVisit } from "../phone-visit";
import { el, mortarMap } from "./page-shell";
import { flownIn } from "../missions/brief";
import { crewOf } from "../missions/dawn/state";
import { coopMode, demo, params } from "./params";
import { training } from "./page-map";
import { shownCourse } from "./training-page";
import {
  yaw,
  pitch,
  crouchInput,
  settings,
  sprintInput,
  game,
  preferredFirstPerson,
  started,
  trainingDebriefOpen,
  escapePause,
  paused,
  mouseCaptureNeeded,
  keys,
  renderer,
  setPreferredFirstPerson,
  setChuteLook,
  setYaw,
  setLookedAt,
  setPitch,
  spectator,
  setSpectateStep,
  setMouseCaptureNeeded,
  setMouseCapturePending,
  audio,
  setCallout,
  setCalloutUntil,
  setResupplyNoticeText,
  setResupplyNoticeUntil,
} from "./battle-state";
import { skipKillcam } from "./killcam-view";
import { steer, held, padPlay, tacticalMap, controlsPanel, isKey, setPadPlay, updateControlHints, updateBriefControls } from "./controls";
import { ownName, veterans } from "./soldier";
import { nameOnly } from "../soldier-name";
import { chooseKit, chosenLoadout, chosenMasteries } from "./kit-choice";
import { glasses, lowerGlasses, canRaiseGlasses, setGlasses, pickGlassesCall, glassesCall } from "./glasses";
import { inScope } from "./scope";
import { openBuilding, holdOwnGun, pressValour, placeWork } from "./valour-hold";
import { intro, skipIntro } from "./intro";
import { closingNow } from "../battle-close";
import { skipCloseShown } from "./battle-close";
import { sceneShown, skipSceneShown } from "./phase-scene";
import { netProfile, saveNetProfile, startNetProfile } from "./coop-page";
import { shootHousePage } from "./training-page";
import { resume, pause, start, captureMouse, unpause, mouseCaptureFailed } from "./battle-flow";
import { clubInHand } from "../missions/raider";
import { hudHost } from "./hud-host";

export function command(): Command {
  const c = idle();
  const { x, z } = steer();
  // toward: a patrol car goes where the camera looks (src/sidecar.ts driveToward).
  c.drive = { throttle: mortarMap.wind(game, z), turn: x, toward: yaw };
  c.x = x * Math.cos(yaw) + z * Math.sin(yaw);
  c.z = x * Math.sin(yaw) - z * Math.cos(yaw);
  c.yaw = yaw;
  c.pitch = pitch;
  c.crouch = crouchInput.active || crouchInput.prone;
  c.prone = crouchInput.prone;
  c.sprint = (settings.toggleSprint ? sprintInput.active : held("sprint")) || !!padPlay?.sprinting;
  c.fire =
    !buttons.placingGun &&
    !buttons.building &&
    (buttons.fire ||
      (buttons.triggerDown &&
        (game.localPlayer.mountedGun !== undefined ||
          game.localPlayer.tank !== undefined ||
          rideOf(game, game.localPlayer)?.seat === "gunner" ||
          game.localPlayer.weapon === "machineGun" ||
          game.localPlayer.weapon === "flamethrower"))) &&
    !tacticalMap.open;
  c.interact = !tacticalMap.open && (buttons.pendingInteract || held("interact"));
  buttons.pendingInteract = false;
  // The way in to a mission is only skipped by someone who has seen it.
  if (game.mission?.stage === "ride" && game.localPlayer.aloft && !flownIn()) c.interact = false;
  c.deployGun = buttons.kitCommand === "deploy";
  c.packGun = buttons.kitCommand === "pack";
  buttons.kitCommand = undefined;
  c.equip = buttons.pendingEquip;
  buttons.pendingEquip = undefined;
  if (coopMode && buttons.coopKitSends > 0) {
    c.loadout = chosenLoadout;
    buttons.coopKitSends--;
  }
  // The room hears his class choices until it has them: at the start, after a rejoin, and when he picks another.
  if (coopMode && masteryOffered(game.map) && !samePicks(game.localPlayer.masteries, chosenMasteries)) c.masteries = chosenMasteries;
  buttons.fire = false;
  c.artillery = buttons.pendingArtillery;
  c.flare = buttons.pendingFlare;
  c.gasStrike = buttons.pendingGas;
  c.gasMask = buttons.pendingMask;
  buttons.pendingArtillery = buttons.pendingFlare = buttons.pendingGas = undefined;
  buttons.pendingMask = false;
  c.aim = buttons.aim && !tacticalMap.open;
  c.firstPerson = preferredFirstPerson;
  // Glasses at the eyes: no rifle, no sprint, the view from the eyes.
  if (glasses) {
    c.fire = c.aim = c.sprint = false;
    c.firstPerson = true;
  }
  c.reload = buttons.reload;
  // At a field gun, R calls for the other round.
  const fieldGun = buttons.reload ? mountedGun(game, game.localPlayer) : undefined;
  if (fieldGun?.field) c.shell = fieldGun.field.shell === "ap" ? "he" : "ap";
  c.mantle = buttons.mantle;
  c.grenade = buttons.grenade;
  c.smoke = buttons.smoke;
  c.melee = buttons.melee;
  if (game.localPlayer.slung) clubInHand(c);
  c.whistle = buttons.whistle && !tacticalMap.open;
  c.valour = buttons.pendingValour;
  buttons.pendingValour = false;
  c.build = buttons.pendingBuild;
  c.callWave = buttons.pendingCallWave;
  buttons.pendingBuild = undefined;
  buttons.pendingCallWave = false;
  c.order = buttons.order && !tacticalMap.open;
  // His men from the last battle fall in with this one's section (src/section-veterans.ts).
  if (veterans.length && !training && !game.sections[game.localPlayerId]) c.veterans = veterans;
  // Online, his own name, until the room has written it on his soldier.
  const seed = coopMode && !game.localPlayer.name ? ownName() : undefined;
  if (seed !== undefined) c.nameSeed = nameOnly(seed);
  c.kick = buttons.kick && !tacticalMap.open;
  buttons.melee = buttons.whistle = buttons.order = buttons.kick = false;
  buttons.reload = false;
  buttons.mantle = false;
  buttons.grenade = false;
  buttons.smoke = false;
  return c;
}
/** Points out to the squad what is under the sights, or under the cursor on the open map (src/spotting.ts). */
function pointItOut() {
  if (!coopMode || game.localPlayer.hp <= 0) return;
  buttons.pendingSpot = true;
  buttons.pendingPoint = tacticalMap.open ? tacticalMap.pointed() : undefined;
}
// Sound held back since a start by controller comes on with the first real key or click.
for (const type of ["keydown", "mousedown"]) window.addEventListener(type, (e) => e.isTrusted && audio?.wake(), true);
window.addEventListener("keydown", (e) => {
  if (controlsPanel.key(e)) return;
  if (
    started &&
    (intro || sceneShown()) &&
    !e.repeat &&
    !["Escape", "Tab", "F9", "F11", "F12", "MetaLeft", "MetaRight", "AltLeft", "AltRight", "ControlLeft", "ControlRight"].includes(
      e.code,
    ) &&
    (skipIntro() || skipSceneShown())
  ) {
    e.preventDefault();
    return;
  }
  // A public battle's vote: F1 yes, F2 no, once.
  if ((e.code === "F1" || e.code === "F2") && coopState.client && coopState.vote?.mine === null) {
    e.preventDefault();
    if (!e.repeat && coopState.client.vote(e.code === "F1")) coopState.vote = { ...coopState.vote, mine: e.code === "F1" };
    return;
  }
  if (e.code === "F9" && coopState.client && !e.repeat) {
    e.preventDefault();
    if (netProfile?.recording) saveNetProfile("F9");
    else startNetProfile();
    return;
  }
  if (e.code === "Escape") {
    if (trainingDebriefOpen) return;
    const action = escapePause.press(e, {
      started,
      playing: started && game.phase !== "ended",
      paused,
    });
    if (action === "resume") {
      e.preventDefault();
      resume(true);
    } else if (action === "pause") {
      pause();
      document.exitPointerLock();
    }
    return;
  }
  // The pause menu is modal: Tab cycles through its controls, never out to the page.
  if (paused && started && e.code === "Tab" && !el("menu").classList.contains("hidden")) {
    wrapTab(el("menu"), e);
    return;
  }
  if (paused) return;
  if (Object.values(settings.bindings).includes(e.code)) e.preventDefault();
  if (e.ctrlKey || e.metaKey || e.altKey) return;
  if (
    training?.free &&
    isKey("interact", e.code) &&
    !e.repeat &&
    !tacticalMap.open &&
    !canDropEmptyFlame(game, game.localPlayer) &&
    !mountedGun(game, game.localPlayer) &&
    !nearbyGun(game, game.localPlayer)
  ) {
    const index = training.interaction(game);
    if (index !== null) {
      training.select(index);
      start();
      return;
    }
  }
  // While down on a map with forward deployment, number keys pick where to deploy.
  if (game.localPlayer.hp <= 0 && /^Digit[1-9]$/.test(e.code)) {
    const options = deployOptions(hudHost, game.localPlayer),
      n = Number(e.code.slice(5)) - 1;
    if (options.length > 1) {
      if (!e.repeat && options[n]) deployPick.choice = options[n].id;
      return;
    }
  }
  // And the use key takes the class his death card suggests.
  if (game.localPlayer.hp <= 0 && !tacticalMap.open && isKey("interact", e.code)) {
    const hint = classHint(hudHost, game.localPlayer);
    if (hint && !e.repeat) return chooseKit(hint.kit);
  }
  if (mouseCaptureNeeded && e.isTrusted && !e.repeat && Object.values(settings.bindings).includes(e.code)) captureMouse();
  keys.add(e.code);
  // In the sights the same key holds the breath (src/scope-steady.ts), not sprint.
  if (isKey("sprint", e.code) && !inScope) sprintInput.press(e.repeat, settings.toggleSprint);
  if (isKey("crouch", e.code) && game.localPlayer.hp > 0) crouchInput.press(e.repeat);
  if (isKey("prone", e.code) && game.localPlayer.hp > 0) crouchInput.pressProne(e.repeat);
  // Where there are no guns to call, and at the drill stations that teach the
  // map, the glasses key opens the map as well.
  const noGuns =
    isKey("glasses", e.code) &&
    ((!game.artillery.enabled && !game.map.night) || (!!training && !training.free && !training.basic && !training.shoot));
  if ((isKey("tactical", e.code) || noGuns) && !e.repeat && game.localPlayer.mountedGun === undefined) {
    buttons.fire = buttons.aim = buttons.grenade = buttons.smoke = buttons.mantle = buttons.melee = buttons.placingGun = false;
    // The map key only ever opens and closes the map; the glasses have their own key.
    if (glasses) lowerGlasses();
    tacticalMap.toggle();
    return;
  }
  if (e.code === "Enter" && !e.repeat && shownCourse()) {
    // In a squad the room hears it as the call for the next wave (src/coop/drill.ts).
    if (training?.basic) training.basic.skip(game);
    else buttons.pendingCallWave = true;
    return;
  }
  if (e.code === "Enter" && !e.repeat && training?.shoot && training.shoot.state !== "ready") {
    shootHousePage!.again(training.shoot);
    return;
  }
  if (e.code === "Enter" && !e.repeat && game.hold?.phase === "build" && !closingNow(game)) {
    buttons.pendingCallWave = true;
    return;
  }
  if (isKey("glasses", e.code) && !e.repeat) {
    if (glasses) lowerGlasses();
    else if (canRaiseGlasses()) {
      buttons.fire = buttons.aim = buttons.grenade = buttons.smoke = buttons.mantle = buttons.melee = buttons.placingGun = false;
      tacticalMap.close();
      setGlasses(true);
    }
    return;
  }
  if (tacticalMap.open && !e.repeat) {
    if (e.code === mapCallKey) tacticalMap.toggleMode();
    else if (callIndex(e.code) >= 0) tacticalMap.pick(callIndex(e.code));
  }
  // The mask works with the map open too: gas does not wait.
  if (isKey("mask", e.code) && !e.repeat && game.localPlayer.hp > 0) buttons.pendingMask = true;
  // So does pointing, at the cursor on the map or through the glasses.
  if (isKey("spot", e.code) && !e.repeat) pointItOut();
  if (tacticalMap.open && !isKey("reload", e.code)) return;
  if (glasses) {
    // Through the glasses the number keys choose what to call; reloading or
    // drawing the other weapon by another key lowers them.
    if (e.code === mapCallKey || callIndex(e.code) >= 0) {
      if (!e.repeat) pickGlassesCall(e.code === mapCallKey ? undefined : callIndex(e.code));
      return;
    }
    if (isKey("primary", e.code) || isKey("sidearm", e.code) || isKey("reload", e.code)) lowerGlasses();
    else if (!isKey("interact", e.code) && !isKey("view", e.code)) return;
  }
  const player = game.localPlayer;
  if (isKey("interact", e.code) && !e.repeat) buttons.pendingInteract = true;
  // Between waves in Hold the Line, and for an engineer, the same key opens the stores, and numbers choose.
  if (canOpenBuilding(game, player)) {
    if (isKey("emplace", e.code)) {
      if (e.repeat) return;
      // A phone has no number keys: the button goes through what there is, then away.
      const kinds = buildChoices(game),
        next = inputNames.touch && buttons.building && kinds[kinds.indexOf(buttons.building) + 1];
      if (next) buttons.building = next;
      else {
        openBuilding(!buttons.building);
        if (inputNames.touch && buttons.building) buttons.building = kinds[0];
      }
      return;
    }
    if (buttons.building && /^Digit[1-9]$/.test(e.code)) {
      const kinds = buildChoices(game),
        n = Number(e.code.slice(5)) - 1;
      if (kinds[n]) {
        buttons.building = kinds[n];
        return;
      }
      if (n === kinds.length && holdOwnGun()) {
        openBuilding(false);
        if (game.emplacements.has(player.id)) buttons.kitCommand = "pack";
        else buttons.placingGun = true;
        return;
      }
      // A number that chooses nothing here keeps its own meaning, such as the aeroplane's gun.
    }
  }
  if (isKey("emplace", e.code) && !e.repeat && canPlaceBag(player)) buttons.kitCommand = "deploy";
  if (
    isKey("emplace", e.code) &&
    !e.repeat &&
    player.hp > 0 &&
    setsUpKit(player) &&
    player.mountedGun === undefined &&
    !player.emplacementLost
  ) {
    if (game.emplacements.has(player.id)) buttons.kitCommand = "pack";
    else buttons.placingGun = !buttons.placingGun;
  }
  if (isKey("view", e.code) && !e.repeat && renderer.flightView) renderer.flightView.chase = !renderer.flightView.chase;
  else if (isKey("view", e.code) && !e.repeat) {
    setPreferredFirstPerson(!preferredFirstPerson);
    settings.firstPerson = preferredFirstPerson;
    try {
      saveControls(settings, saveStore);
    } catch {
      /* Session preference remains. */
    }
  }
  if (isKey("primary", e.code) && !e.repeat) buttons.pendingEquip = "primary";
  if (isKey("sidearm", e.code) && !e.repeat) {
    buttons.pendingEquip = "sidearm";
    if (player.hp > 0 && player.inventory && !player.inventory.sidearm) {
      setResupplyNoticeText(`NO PISTOL · ${kitName(player.loadout ?? "rifleman").toUpperCase()} HAS NONE`);
      setResupplyNoticeUntil(performance.now() + 2000);
    }
  }
  if (isKey("valour", e.code) && !e.repeat) pressValour();
  if (isKey("order", e.code) && !e.repeat) buttons.order = true;
  if (isKey("reload", e.code)) {
    buttons.reload = true;
    buttons.ammoPeekUntil = performance.now() + frontLineRules.ammoPeekMs;
  }
  // From the belly, Space gets up rather than hopping.
  if (isKey("mantle", e.code) && !e.repeat) {
    if (crouchInput.prone) crouchInput.rise();
    else if (game.localPlayer.dash) {
      // Out of a slide, straight into a hop or a climb.
      crouchInput.rise();
      buttons.mantle = true;
    } else if (steer().z > -0.4 && kickTarget(game, game.localPlayer)) buttons.kick = true;
    else buttons.mantle = true;
  }
  if (isKey("grenade", e.code) && !e.repeat) buttons.grenade = true;
  if (isKey("smoke", e.code) && !e.repeat) buttons.smoke = true;
  if (isKey("melee", e.code) && !e.repeat) buttons.melee = true;
  if (isKey("whistle", e.code) && !e.repeat) buttons.whistle = true;
  if (coopMode && isKey("salute", e.code) && !e.repeat) buttons.pendingSalute = true;
  if (coopMode && isKey("rally", e.code) && !e.repeat) buttons.pendingRally = true;
});
window.addEventListener("keyup", (e) => {
  keys.delete(e.code);
  if (e.code === "Escape") escapePause.release();
  // On the way up, so that a key still held presses nothing on the results.
  if (e.code === "Enter" && started) skipCloseShown();
});
window.addEventListener("mousemove", (e) => {
  // Over the loading screen there is no battle yet.
  if (paused || !game) return;
  // Played with a controller, the loose mouse on the desk turns nothing.
  if (pads.active && document.pointerLockElement !== renderer.canvas) return;
  if (tacticalMap.open) {
    tacticalMap.move(e, document.pointerLockElement === renderer.canvas);
    return;
  }
  const laid = mortarMap.drag(game, yaw, e.movementX, e.movementY, settings.lookSpeed);
  if (laid !== undefined) {
    setYaw(laid);
    return;
  }
  const sensitivity =
    (glasses
      ? glassesRules.sensitivity
      : buttons.aim
        ? scoped(game.localPlayer)
          ? 0.002 / scopeZoom(game.localPlayer)
          : 0.0013 / sightZoom(game.localPlayer)
        : 0.002) * settings.lookSpeed;
  setChuteLook(performance.now());
  setYaw(yaw + e.movementX * sensitivity);
  if (shownCourse() && e.movementX) setLookedAt(performance.now());
  setPitch(Math.max(-1.1, Math.min(1.1, pitch - e.movementY * sensitivity * (settings.invertY ? -1 : 1))));
});
window.addEventListener("mousedown", (e) => {
  if (paused || !game) return;
  if (mouseCaptureNeeded && e.isTrusted && !tacticalMap.open && e.target === renderer.canvas) {
    captureMouse();
    return;
  }
  if (started && (intro || sceneShown()) && e.target === renderer.canvas && (skipIntro() || skipSceneShown())) return;
  // The middle button points things out to the squad, online.
  if (e.button === 1 && coopMode) {
    e.preventDefault();
    pointItOut();
    return;
  }
  if (glasses) {
    buttons.fire = buttons.aim = false;
    if (e.button === 0) glassesCall();
    if (e.button === 2) lowerGlasses();
    return;
  }
  if (tacticalMap.open) {
    buttons.fire = buttons.aim = false;
    if (e.button === 2) tacticalMap.close();
    if (e.button === 0) {
      buttons.triggerDown = true;
      if (document.pointerLockElement === renderer.canvas) tacticalMap.select();
    }
    return;
  }
  // The killcam ends at a click, and the next one is for what follows.
  if ((e.button === 0 || e.button === 2) && skipKillcam()) return;
  // Waiting to come back, the buttons choose which comrade you watch.
  if (!training && spectator.ready(game)) {
    if (e.button === 0 || e.button === 2) setSpectateStep(e.button === 0 ? 1 : -1);
    return;
  }
  if (buttons.building) {
    if (e.button === 0) placeWork();
    if (e.button === 2) openBuilding(false);
    return;
  }
  if (buttons.placingGun) {
    if (e.button === 0 && placementFor(game, game.localPlayer, yaw).valid) {
      buttons.kitCommand = "deploy";
      buttons.placingGun = false;
      buttons.fire = buttons.triggerDown = false;
    }
    if (e.button === 2) buttons.placingGun = false;
    return;
  }
  if (e.button === 0) {
    if (!buttons.triggerDown) buttons.fire = true;
    buttons.triggerDown = true;
  }
  // Toggle aim (Controls): a click raises the sights and the next lowers them.
  if (e.button === 2) buttons.aim = settings.toggleAim ? !buttons.aim : true;
});
window.addEventListener("wheel", (e) => {
  if (paused || !buttons.building || !e.deltaY) return;
  const kinds = buildChoices(game);
  buttons.building = kinds[(kinds.indexOf(buttons.building) + (e.deltaY > 0 ? 1 : kinds.length - 1)) % kinds.length];
});
window.addEventListener("mouseup", (e) => {
  if (e.button === 0) buttons.triggerDown = false;
  if (e.button === 2 && !settings.toggleAim) buttons.aim = false;
});
window.addEventListener("contextmenu", (e) => e.preventDefault());
document.addEventListener("pointerlockchange", () => {
  netProfile?.mark(document.pointerLockElement ? "mouse taken" : "mouse let go");
  if (document.pointerLockElement === renderer?.canvas) {
    // The mouse can arrive late, after the battle it was asked for has ended:
    // a debrief or a squad's lobby needs the pointer, so it goes straight back.
    if (trainingDebriefOpen || (started ? game.phase === "ended" : !coverUp())) {
      setMouseCapturePending(false);
      document.exitPointerLock();
      return;
    }
    setMouseCaptureNeeded(setMouseCapturePending(false));
    unpause();
  } else if (started && game.phase !== "ended") pause();
});
document.addEventListener("pointerlockerror", mouseCaptureFailed);
document.addEventListener("visibilitychange", () => {
  netProfile?.mark(document.hidden ? "tab hidden" : "tab shown");
  if (document.hidden && started) {
    escapePause.release();
    document.exitPointerLock();
    if (game.phase !== "ended") pause();
  }
});
window.addEventListener("blur", () => {
  netProfile?.mark("window lost focus");
  escapePause.release();
  if (!demo && started && game.phase !== "ended") {
    document.exitPointerLock();
    pause();
  }
});
const hands: PadHost = {
  settings,
  get game() {
    return game;
  },
  get canvas() {
    return renderer.canvas;
  },
  get playing() {
    return started && !paused && !trainingDebriefOpen && game.phase !== "ended";
  },
  get look() {
    return { yaw, pitch };
  },
  get glasses() {
    return glasses;
  },
  get inScope() {
    return inScope;
  },
  get scoped() {
    return scoped(game.localPlayer);
  },
  map: tacticalMap,
  callKey: mapCallKey,
  get voting() {
    return !!coopState.client && coopState.vote?.mine === null;
  },
  deployStep(by) {
    if (game.localPlayer.hp > 0) return false;
    const options = deployOptions(hudHost, game.localPlayer);
    if (options.length < 2) return false;
    const at = options.findIndex((o) => o.id === deployPick.choice);
    deployPick.choice = options[(Math.max(0, at) + by + options.length) % options.length].id;
    return true;
  },
  held,
  get works() {
    return buildChoices(game).length;
  },
  get next() {
    return !!shownCourse() || !!training?.shoot || game.hold?.phase === "build" || (!coopMode && !!closingNow(game));
  },
  get other() {
    const p = game.localPlayer,
      crew = crewOf(game.mission, p.id);
    if (crew) return crew.pilot === p.id ? "sidearm" : "primary";
    return p.equippedSlot === "sidearm" || p.slung ? "primary" : "sidearm";
  },
  get again() {
    const p = game.localPlayer,
      m = game.mission;
    if (!m || p.hp <= 0 || p.aloft || (p.equippedSlot === "sidearm" && !p.burdened)) return false;
    return (!!m.eye && m.partner !== undefined) || (!!p.club && !p.slung);
  },
  get silent() {
    return !!audio?.heldBack;
  },
  sayPressKey() {
    setCallout("NO SOUND YET · PRESS ANY KEY OR CLICK ONCE");
    setCalloutUntil(performance.now() + 400);
  },
  turn(across, up) {
    // The map works in pixels of mouse travel, 0.002 of a turn each.
    const laid = mortarMap.drag(game, yaw, across / 0.002, -up / 0.002, 1);
    if (laid !== undefined) {
      setYaw(laid);
      return;
    }
    setChuteLook(performance.now());
    if (shownCourse() && across) setLookedAt(performance.now());
    // Slower through a magnifying sight, as the mouse is.
    const near = buttons.aim && !glasses ? sightZoom(game.localPlayer) : 1;
    setYaw(yaw + across / near);
    setPitch(Math.max(-1.1, Math.min(1.1, pitch + up / near)));
  },
  pause,
  holdMouse() {
    // Refused, it only waits for a click (mouseCaptureFailed); asked without a press behind it, it always is.
    if (navigator.userActivation?.isActive && mouseCaptureNeeded && document.pointerLockElement !== renderer.canvas) captureMouse();
  },
  wake: () => audio?.wake(),
  handsChanged() {
    updateControlHints();
    updateBriefControls();
    tacticalMap.setShortcut(keyLabel(settings.bindings.tactical));
  },
};
setPadPlay(new PadPlay(hands));
if (phoneVisit.on)
  void import("../phone/touch-play").then(
    ({ TouchPlay }) =>
      new TouchPlay(hands, padPlay!, {
        buttons,
        inputNames,
        setsUpKit: (p) => setsUpKit(p) || canPlaceBag(game.localPlayer) || canOpenBuilding(game, game.localPlayer),
        gasMap,
        mapCalls,
        planMantle,
        crewOf,
        canDraw,
        weaponProfile,
        autoMove: autoMoveAsked(params),
      }),
  );
