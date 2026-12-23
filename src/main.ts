import "./carry-over-start";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import "./style.css";
import "./briefing.css";
import "./pause-page.css";
import "./match-intro.css";
import { missionBriefs, starsHTML, missionRecords, missionOrders } from "./missions/brief";
import { ctfOnly, ctfRules } from "./ctf";
import { mapBriefing } from "./briefings";
import { squadCode, isSquadRoom } from "./coop/squads";
import { modeChoice, ctfBrief } from "./ctf-hud";
import { recordCard } from "./career-ui";
import { factionFor, factions } from "./loadouts";
import { nameControlHTML } from "./name-picker";
import { soldierTitle, operationOrderHead, orderHeadings } from "./soldier-record";
import { holdBrief } from "./hold-hud";
import { offensiveBrief } from "./offensive-hud";
import { keyLabel } from "./controls";
import { artilleryRules } from "./artillery";
import { gasMap, gasAgent } from "./gas";
import { supportsTanks, deployTank } from "./tanks";
import { tankBrief } from "./tank-hud";
import { touchVisit } from "./device-gate";
import { coverUp, liftCoverToScreen, coverProgress } from "./loading-cover";
import physicsFile from "ammojs-typed/ammo.wasm.wasm?url";
import { loadPhysics } from "./physics";
import { Renderer } from "./rendering";
import { onUnlessOff } from "./visual-switches";
import { coopState } from "./app/coop-state";
import { BotDebugView } from "./bot-debug";
import { FrameProfile } from "./engine/render/frame-profile";
import { battlePerformance } from "./engine/battle-performance";
import { recordDrawBreakdown } from "./engine/render/draw-breakdown";
import { gpuHideSwitch, installGpuHide } from "./gpu-hide";
import { prepareNavigationWork } from "./navigation";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { dropOnDeath } from "./weapon-drops";
import { runSliced, WorkCancelled } from "./engine/sliced-work";
import { combatFeedback } from "./app/page-shell";
import {
  renderReview,
  coopReview,
  params,
  coopMode,
  battleMode,
  coopRoom,
  deployed,
  autoJoin,
  coopSmoke,
  drawingOff,
  bots,
} from "./app/params";
import { loadYardKit } from "./render/yard-kits";
import { map, training, ctfMode, teamSize, chosenMap, gameMode, trainingPack } from "./app/page-map";
import { activeQuality } from "./app/graphics-choice";
import {
  reviewFrames,
  started,
  setStarted,
  game,
  paused,
  preferredFirstPerson,
  setPreferredFirstPerson,
  renderer,
  reviewManual,
  setReviewManual,
  keys,
  yaw,
  setYaw,
  pitch,
  setPitch,
  filmAnchor,
  setFilmAnchor,
  recording,
  audio,
  settings,
  setRenderer,
  setBotDebug,
  warmedUp,
  setReviewFrames,
  rawFrameMs,
  leavingForMap,
  setWarmedUp,
} from "./app/battle-state";
import { battlefield } from "./app/sounds";
import { trained } from "./app/controls";
import { careerCounts, career, ownName, recordSeed, firstSoldier, playerSide } from "./app/soldier";
import { battlefieldChoices, tanksOn, rainOn, chosenLoadout } from "./app/kit-choice";
import { showTrainingDebrief } from "./app/training-page";
import { glasses, setGlasses } from "./app/glasses";
import { start } from "./app/battle-flow";
import { phoneBriefing, coveredSliceMs, showPreparing, coveredWarmUpMs, goOver, armPrimary, escapeText } from "./app/loading";
import { handle } from "./app/battle-events";
import { hud } from "./app/hud-host";
import "./app/coop-host";
import { menu } from "./app/briefing-host";
import { advanceReview, frame } from "./app/frame";
import { combatReview } from "./app/combat-review";

try {
  const reviewHooks = renderReview || coopReview ? await import("./app/review-hooks") : undefined;
  reviewHooks?.installReviewHooks({
    renderReview,
    map,
    get reviewFrames() {
      return reviewFrames;
    },
    get started() {
      return started;
    },
    set started(v) {
      setStarted(v);
    },
    get game() {
      return game;
    },
    get paused() {
      return paused;
    },
    get preferredFirstPerson() {
      return preferredFirstPerson;
    },
    set preferredFirstPerson(v) {
      setPreferredFirstPerson(v);
    },
    combatFeedback,
    get renderer() {
      return renderer;
    },
    training,
    get reviewManual() {
      return reviewManual;
    },
    get glasses() {
      return glasses;
    },
    set glasses(v) {
      setGlasses(v);
    },
    set reviewManual(v) {
      setReviewManual(v);
    },
    keys,
    get yaw() {
      return yaw;
    },
    set yaw(v) {
      setYaw(v);
    },
    get pitch() {
      return pitch;
    },
    set pitch(v) {
      setPitch(v);
    },
    advanceReview,
    handle,
    start,
    showTrainingDebrief,
    combatReview,
    battlefield,
    hud,
    get filmAnchor() {
      return filmAnchor;
    },
    set filmAnchor(v) {
      setFilmAnchor(v);
    },
    params,
    get recording() {
      return recording;
    },
    coopReview,
    get audio() {
      return audio;
    },
  });
  menu(
    map.mission ? missionBriefs[map.mission.id].name : coopMode ? `${map.name} · co-op` : map.name,
    (battleMode
      ? "Players on both sides, bots filling every empty place; the battle moves to the next battlefield after each round. "
      : coopMode
        ? `Two to four players fight side by side, each from their own desktop browser; more can join while a round runs. See Controls for “Hold the line!” and “On me.” `
        : "") +
      (training
        ? "Sergeant Hobbs takes you from your first step to your first assault: move, shoot, throw, charge, call the guns, save a man, go over the top."
        : map.mission
          ? `${missionBriefs[map.mission.id].line} ${missionBriefs[map.mission.id].players}, three stars.`
          : ctfMode && !ctfOnly(map)
            ? `Capture the flag across the trench lines. Raid any of the enemy's three flags, carry it back to your support trench and defend your own. ${teamSize} soldiers per team · first to ${ctfRules.captureLimit} captures or eight minutes.${map.night ? " After dark you see about fifteen meters." : ""}`
            : mapBriefing(map, teamSize)),
    coopMode ? "Join squad" : training ? "Fall in" : "Begin operation",
    start,
    battleMode
      ? `<p id="coop-status" role="status">Public battle at ${map.name}: other players on both sides, bots in every empty place. You join the side that needs soldiers. Choose your kit; you deploy as soon as the battlefield is ready.</p>`
      : coopMode
        ? `${coopRoom && squadCode(coopRoom) ? `<p class="squad-code-line">Squad <b class="squad-code">${squadCode(coopRoom)}</b> · everyone in this squad sees the same name</p>` : ""}<p id="coop-status" role="status">${coopRoom && isSquadRoom(coopRoom) ? "Choose your kit, then press Join squad. Until someone joins, the squad isn't listed and nobody can find it." : "Choose your kit before joining."}</p><details class="training-settings coop-battlefields"><summary>Choose the battlefield · your teammate joins you there</summary>${battlefieldChoices()}</details>${modeChoice(chosenMap, gameMode, params)}${map.mission ? `<div class="brief"><b>YOUR ORDERS</b>${starsHTML(missionRecords()[map.mission.id])}${missionOrders(map.mission.id)}</div>` : ""}`
        : training
          ? `<details class="training-settings"><summary>Choose another battlefield</summary>${battlefieldChoices()}</details>`
          : `${careerCounts ? recordCard(career, factionFor(map, "blue"), preferredFirstPerson, ownName() ?? recordSeed) : ""}<h2 class="step-head" id="battlefields"><span class="step" aria-hidden="true"></span> Choose a battlefield</h2>${battlefieldChoices()}${modeChoice(chosenMap, gameMode, params)}${nameControlHTML(soldierTitle(firstSoldier()))}<div class="brief"><h2 class="step-head"><span class="step" aria-hidden="true"></span> Read your orders</h2>${operationOrderHead(firstSoldier(), map, recordSeed)}<b>${orderHeadings.intention} / ${map.mission ? missionBriefs[map.mission.id].name.toUpperCase() : ctfMode ? "CAPTURE THE FLAG" : map.hold ? "HOLD THE LINE" : map.offensive ? "ATTACK AND DEFEND" : map.scoring === "domination" ? "DOMINATION" : map.scoring === "eliminations" ? "HOLD THE LINE" : "CAPTURE"}</b>${map.mission ? starsHTML(missionRecords()[map.mission.id]) + missionOrders(map.mission.id) : ""}<p>${map.mission ? "" : ctfMode ? ctfBrief({ map }) : map.hold ? holdBrief({ map }) : map.offensive ? offensiveBrief(map) : map.scoring === "domination" ? `Capture flags ${map.sectors[0].id}–${map.sectors.at(-1)!.id}. Each uncontested flag earns one point every three seconds. Neutral flags take 15 seconds to capture alone; each extra soldier on the flag speeds it up, to twice as fast with five. Enemy flags must first be neutralized. Stay near the flag with a clear path to it. First to 300 points wins, or the higher score after eight minutes. Kills do not award team points.` : map.scoring === "eliminations" ? "Eliminate exposed enemies from the firing step. The trench floor hides you from opposing trenches. Near misses can drive bots into cover, opening a chance to advance." : "Hold sectors A, B, and C to earn points."}</p><b>${orderHeadings.method} / ENGAGE</b><p>${trained ? "You know the drill from training." : "New to the front? Basic training teaches you the lot in about seven minutes."} Controls lists every key.${map.terrain ? (map.id === "trenches" ? " Shoot and throw over the trench lip from the raised firing steps." : " Use ruined walls and sunken approaches for cover.") : ""}</p><b>${orderHeadings.administration} / SURVIVE</b><p>${map.sky ? "Press Q to open the floor plan. Stair towers at each end and amidships climb to the gallery and the top walk; the engine stations' stairs reach the gallery. Rails keep you aboard, and grenades break only crates." : map.artillery === false ? "Press Q to open the floor plan. Use the service passage or sunken yard to go around a blocked gallery. Grenades can break timber cover." : `Artillery: when the gold ARTILLERY READY banner shows, press ${keyLabel(settings.bindings.glasses)} to raise your field glasses. Left-click sends a ranging round onto the ground under the cross; watch where it bursts, mark the target again and right-click to fire for effect, about ${artilleryRules.warning / 30} seconds later. Anything you can see is in reach. ${keyLabel(settings.bindings.tactical)} opens the map for a blind call on a sector 15–70 m away. Ready 10 seconds in, then once a minute, shared with your side. Press F to switch to shrapnel (air bursts over men in the open) or smoke shells (a screen)${gasMap(map) ? `, or ${gasAgent(map).shells.toLowerCase()}` : ""}.`}${map.navalGunfire ? ` ${factions[factionFor(map, map.navalGunfire.team)].name}'s guns are the warships offshore. They fire flat and cannot reach dead ground behind the ridges or down the gullies; those sectors are dimmed on the map.` : ""}${map.mission ? "" : ` Badly wounded, you go down and bleed: crawl, fire your pistol and wait for a comrade to bandage you, or hold ${keyLabel(settings.bindings.interact)} to give up. Hold it beside a downed comrade to save them. You redeploy three seconds after death.`}</p>${supportsTanks(map) ? `<b>${orderHeadings.tanks}</b><p>${tankBrief(keyLabel(settings.bindings.interact))}</p>` : ""}</div>`,
  );

  // A visit that starts by itself keeps the loading cover up; any other reads
  // its briefing while the battlefield is built, with Begin disabled meanwhile.
  const behindCover = (deployed || autoJoin) && !touchVisit.notice && coverUp();
  if (!behindCover) liftCoverToScreen();
  // Fetched while the page is painted; the renderer below cannot be made without it.
  const physics = Promise.all([loadPhysics(physicsFile), loadYardKit(map)]);
  // (A hidden tab gets no animation frames, so it goes ahead after a second.)
  await new Promise<void>((done) => {
    requestAnimationFrame(() => setTimeout(done));
    setTimeout(done, 1000);
  });
  // On a phone the briefing works by touch, but the battle needs a computer:
  // building it can exhaust a phone's memory, so wait for "Try anyway".
  if (touchVisit.notice) {
    await phoneBriefing();
  }
  // The battlefield is then built in short slices, so the briefing stays live
  // (scrolling, map cards, settings) while it loads. Begin shows the stage.
  // `renderer` is only set once it is whole: input handlers check for it.
  const canvas = document.querySelector<HTMLCanvasElement>("#game")!;
  await physics;
  const building = new Renderer(canvas, map, activeQuality(), { deferBuild: true });
  const builtQuality = activeQuality();
  await building.buildGradually({
    // Behind the cover nothing on the page needs quick answers, so it is laid faster.
    ...(behindCover ? { budgetMs: coveredSliceMs } : {}),
    onSlice: (stage) => showPreparing(stage),
    ...(params.has("loadTrace") ? { onSlowStep: (stage, ms) => console.info(`Slow battlefield step: ${stage} ${ms.toFixed(0)} ms`) } : {}),
  });
  setRenderer(building);
  // Render review frames must be whole: draws wait for their shaders in battle.
  if (renderReview || coopSmoke) renderer.patientInBattle = false;
  // The review steps its own frames and looks at the ground they leave.
  // ?groundworker=0 reshapes shelled ground on the page, to compare the two.
  else if (onUnlessOff("groundworker")) renderer.startGroundWorker();
  // Graphics changed while it was building.
  if (activeQuality() !== builtQuality) renderer.setQuality(activeQuality());
  // ?scatter=0 leaves out the near-camera ground scatter, for before/after looks and frame times.
  if (params.get("scatter") === "0") renderer.groundScatterOn = false;
  if (params.get("skyLife") === "0") renderer.skyLifeOn = false;
  if (params.get("botdebug") === "1" && !coopState.client) setBotDebug(new BotDebugView(document.body));
  // The co-op smoke check runs two clients on a software GPU. Keep the normal
  // input, network and HUD frame loop, with GPU submission covered by render review.
  if (coopSmoke || drawingOff) renderer.app.autoRender = false;
  if (drawingOff)
    setInterval(() => {
      renderer!.app.renderNextFrame = true;
    }, 5000);
  // ?standIns=0 draws every soldier in full; ?standIns=<metres> moves the switch.
  // ?profile: per-frame GPU and draw statistics for `npm run profile`.
  if (params.has("profile")) {
    const profile = new FrameProfile(
      renderer.app,
      () => (started ? game.tick : 0),
      () => renderer!.resolutionScale,
    );
    Object.assign(window, {
      sectorProfile: {
        start: () => profile.start(),
        mark: (label: string) => profile.mark(label),
        stop: () => profile.stop(),
        info: () => profile.info(),
        started: () => started && game.tick > 0,
        tick: () => game.tick,
        warmedUp: () => warmedUp,
        perf: () => battlePerformance.summary(),
        audio: () =>
          audio
            ? {
                ...structuredClone(audio.stats),
                music: structuredClone(audio.music.stats),
                bank: audio.bankStats ? { ...audio.bankStats } : undefined,
              }
            : undefined,
        scene: () => ({
          soldiers: game.players.length,
          alive: game.players.filter((p) => p.hp > 0).length,
          tanks: game.tanks.list.length,
          drawables: renderer!.drawables().total,
          // Static scenery shadow casters merged (src/engine/render/shadow-proxies.ts).
          shadowProxies: renderer!.shadowProxies ? { ...renderer!.shadowProxies } : null,
        }),
        breakdown: () => recordDrawBreakdown(renderer!.app, renderer!.app.root),
        // The held picture, for tools/gpu-frame-cost.mjs.
        held: () => ({ renderer, hide: gpuHideSwitch(renderer!.app, renderer!.camera.camera!.camera) }),
      },
    });
    // ?gpuhide=soldiers: what each group costs the GPU's scene pass (src/gpu-hide.ts).
    installGpuHide(renderer.app, renderer.camera.camera!.camera);
  }
  if (params.has("standIns")) renderer.standInDistance = Number(params.get("standIns")) > 0 ? Number(params.get("standIns")) : Infinity;
  let renderStart: number | undefined;
  renderer.app.on("prerender", () => {
    renderStart = started && !paused ? battlePerformance.begin() : undefined;
  });
  // Copy the WebGL surface while its drawing buffer is still available.
  renderer.app.on("postrender", () => {
    battlePerformance.end("renderSubmit", renderStart);
    if (renderStart !== undefined && reviewFrames % 30 === 0) {
      const drawables = renderer.drawables();
      battlePerformance.gauge("drawables", drawables.total);
      for (const [root, n] of Object.entries(drawables.roots)) battlePerformance.gauge(`drawables: ${root}`, n);
    }
    if (started) {
      setReviewFrames(reviewFrames + 1);
      recording?.frame(game, rawFrameMs, paused);
    }
  });
  renderer.drive();
  requestAnimationFrame(frame);
  // Build the bot navigation graph, then compile the match's shaders on a
  // stand-in deployment, so the first frames of the battle don't stall on them.
  // Behind the cover the battle waits for both. On a briefing they run in short
  // slices while it is read, and Begin, or a click on another map card, stops
  // them; a match deployed first builds what it still needs itself.
  let coverWaited = false;
  const briefingOver = () => started || leavingForMap || coverWaited;
  const warmUp = function* () {
    if (!coopMode && (bots || training)) yield* prepareNavigationWork(map);
    if (renderReview || coopSmoke) return;
    const standIn = new Game(new WorldCollision(map), true, 30, 12345, undefined, {
      map,
      teamSize: training?.basic ? trainingPack!.basicTeamSize : training ? 4 : teamSize,
      humanPlayerIds: [0],
      humanTeam: playerSide(),
      ambientArtillery: false,
      tanks: training ? training.id === "tank" : tanksOn,
      rain: !training && rainOn,
    });
    // One tank a side, so their tracks and hulls have their shaders too.
    if (standIn.tanks.enabled) for (const team of ["blue", "red"] as const) deployTank(standIn, team, standIn.map.spawn[team], 0);
    const at = { ...standIn.map.spawn.blue, y: 5 };
    standIn.tanks.shells.push({ ...at, previous: at, id: 0, tank: 0, actor: 0, team: "blue", vx: 1, vy: 0, vz: 0, remaining: 1 });
    standIn.selectLoadout(standIn.players[0], chosenLoadout);
    standIn.players[0].command.firstPerson = true;
    // A weapon on the ground is drawn unlike one in the hands.
    dropOnDeath(standIn, standIn.players[0]);
    standIn.players[0].weaponDropped = false;
    yield "soldiers";
    yield* renderer.warmShadersWork(standIn);
    setWarmedUp(true);
  };
  const runWarmUp = async () => {
    if (briefingOver()) return;
    await runSliced(warmUp(), {
      cancelled: briefingOver,
      ...(behindCover ? { budgetMs: coveredSliceMs } : {}),
    }).catch((error) => {
      if (!(error instanceof WorkCancelled)) console.warn("Shader warm-up skipped", error);
    });
  };
  if (behindCover && (deployed || battleMode)) {
    coverProgress(0.82, "Bringing up the men");
    const waiting = window.setInterval(
        () => coverProgress(Math.min(0.97, 0.82 + (0.15 * (performance.now() - warmFrom)) / coveredWarmUpMs)),
        250,
      ),
      warmFrom = performance.now();
    // A slow graphics card is not kept waiting for ever: the rest compiles in the battle.
    await Promise.race([runWarmUp(), new Promise((done) => setTimeout(done, coveredWarmUpMs))]);
    clearInterval(waiting);
    // The stand-ins leave at the end of the frame that drew them last.
    if (warmedUp && !document.hidden)
      await new Promise<void>((done) => renderer.app.once("frameend", () => requestAnimationFrame(() => done())));
    coverWaited = !warmedUp;
    await goOver();
  } else {
    armPrimary();
    "requestIdleCallback" in window
      ? requestIdleCallback(() => void runWarmUp(), { timeout: 2000 })
      : setTimeout(() => void runWarmUp(), 500);
  }
} catch (error) {
  liftCoverToScreen();
  menu(
    "Unable to initialize",
    "Bellum Magnum needs a desktop browser with WebGL 2, a keyboard and a mouse. " + escapeText(String(error)),
    "Reload",
    () => location.reload(),
  );
  console.error(error);
}
