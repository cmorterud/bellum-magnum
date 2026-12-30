import "./carry-over-start";
import "@fontsource/cinzel/latin-400.css";
import "@fontsource/cinzel/latin-700.css";
import "./style.css";
import "./briefing.css";
import "./pause-page.css";
import "./match-intro.css";
import "./phase-scene.css";
import "./battle-close.css";
import { missionBriefs, starsHTML, missionRecords, missionOrders } from "./missions/brief";
import { ctfOnly, ctfRules } from "./ctf";
import { mapBriefing, orderLines, survivalLine } from "./briefings";
import { squadCode, isSquadRoom } from "./coop/squads";
import { modeChoice } from "./ctf-hud";
import { recordCard } from "./career-ui";
import { factionFor } from "./loadouts";
import { nameControlHTML } from "./name-picker";
import { soldierTitle, operationOrderHead, orderHeadings } from "./soldier-record";
import { defaultBindings, keyLabel, keyName } from "./controls";
import { supportsTanks, deployTank } from "./tanks";
import { prepareFieldGunSites } from "./app/field-gun-sites";
import { tankBrief } from "./tank-hud";
import { touchVisit } from "./device-gate";
import { WarmShare } from "./app/warm-share";
import { coverUp, liftCoverToScreen, coverProgress } from "./loading-cover";
import physicsFile from "ammojs-typed/ammo.wasm.wasm?url";
import { loadPhysics } from "./physics";
import { Renderer } from "./rendering";
import { onUnlessOff } from "./visual-switches";
import { coopState } from "./app/coop-state";
import { BotDebugView } from "./bot-debug";
import { viewFilter } from "./engine/render/view-filter";
import { FrameProfile } from "./engine/render/frame-profile";
import { battlePerformance } from "./engine/battle-performance";
import { recordDrawBreakdown } from "./engine/render/draw-breakdown";
import { gpuHideSwitch, installGpuHide } from "./gpu-hide";
import { prepareNavigationWork } from "./navigation";
import { spawnRoutes } from "./spawn-front";
import { prepareRelief } from "./tactical-terrain";
import { Afterwards } from "./render/afterwards";
import { Game } from "./simulation";
import { WorldCollision } from "./collision-world";
import { dropOnDeath } from "./weapon-drops";
import { runSliced, WorkCancelled } from "./engine/sliced-work";
import { weaponPictures } from "./kit-render";
import { combatFeedback, firstBattle, gasScreen, minimap } from "./app/page-shell";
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
import { loadMapModels } from "./render/map-models";
import { map, training, ctfMode, teamSize, chosenMap, gameMode, trainingPack, drill } from "./app/page-map";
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
import { supportsRain } from "./weather";
import { battlefieldChoices, tanksOn, rainOn, chosenLoadout } from "./app/kit-choice";
import { showTrainingDebrief } from "./app/training-page";
import { glasses, setGlasses } from "./app/glasses";
import { start, makeBattleAhead } from "./app/battle-flow";
import {
  phoneBriefing,
  coveredBuild,
  coveredSliceMs,
  showPreparing,
  beginOnBriefing,
  coveredWarmUpMs,
  goOver,
  drawNothingCovered,
  coveredFrame,
  coveredHud,
  escapeText,
} from "./app/loading";
import { watchGraphics } from "./app/lost-graphics";
import { handle } from "./app/battle-events";
import { hud } from "./app/hud-host";
import "./app/coop-host";
import { menu } from "./app/briefing-host";
import { advanceReview, drawReview, frame, stepSimulation } from "./app/frame";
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
    firstBattle,
    minimap,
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
    drawReview,
    stepSimulation,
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
  // A visit that starts by itself keeps the loading cover up; any other reads
  // its briefing while the battlefield is built, with Begin disabled meanwhile.
  const behindCover = (deployed || autoJoin) && !touchVisit.notice && coverUp();
  // Nobody sees the briefing of one that goes straight to its battle.
  weaponPictures.wanted = !(behindCover && deployed);
  menu(
    map.mission ? missionBriefs[map.mission.id].name : coopMode ? `${map.name} · co-op` : map.name,
    (battleMode
      ? "Real players on both sides. After each battle, everyone moves to the next map. "
      : coopMode
        ? "Play with up to 3 friends. They can join at any time. "
        : "") +
      (trainingPack
        ? "Learn to move, shoot and take a flag. It takes about 7 minutes."
        : map.mission
          ? `${missionBriefs[map.mission.id].line} ${missionBriefs[map.mission.id].players}, three stars.`
          : ctfMode && !ctfOnly(map)
            ? `Steal their flag. Bring it home. ${teamSize} soldiers a side. First to ${ctfRules.captureLimit} wins.${map.night ? " It's dark: you can't see far." : ""}`
            : mapBriefing(map, teamSize)),
    coopMode ? "Join squad" : training ? "Start training" : "Play",
    start,
    battleMode
      ? `<p id="coop-status" role="status">Pick your class. You join the battle as soon as the map has loaded.</p>`
      : coopMode
        ? `${coopRoom && squadCode(coopRoom) ? `<p class="squad-code-line">Squad <b class="squad-code">${squadCode(coopRoom)}</b></p>` : ""}<p id="coop-status" role="status">${coopRoom && isSquadRoom(coopRoom) ? (drill ? "Press Join squad." : "Pick your class, then press Join squad.") : "Pick your class first."}</p><details class="training-settings coop-battlefields"><summary>Change the map</summary>${battlefieldChoices()}</details>${modeChoice(chosenMap, gameMode, params)}${map.mission ? `<div class="brief"><b>YOUR ORDERS</b>${starsHTML(missionRecords()[map.mission.id])}${missionOrders(map.mission.id)}</div>` : ""}`
        : training
          ? `<details class="training-settings"><summary>Change the map</summary>${battlefieldChoices()}</details>`
          : `${careerCounts ? recordCard(career, factionFor(map, "blue"), preferredFirstPerson, ownName() ?? recordSeed) : ""}<h2 class="step-head" id="battlefields"><span class="step" aria-hidden="true"></span> Pick a map</h2>${battlefieldChoices()}${modeChoice(chosenMap, gameMode, params)}${nameControlHTML(soldierTitle(firstSoldier()))}<div class="brief"><h2 class="step-head"><span class="step" aria-hidden="true"></span> How this battle works</h2>${operationOrderHead(firstSoldier(), map, recordSeed)}<b>${orderHeadings.win} / ${map.mission ? missionBriefs[map.mission.id].name.toUpperCase() : ctfMode ? "CAPTURE THE FLAG" : map.hold ? "HOLD THE LINE" : map.offensive ? "ATTACK AND DEFEND" : map.scoring === "domination" ? "DOMINATION" : map.scoring === "eliminations" ? "MOST KILLS" : "CAPTURE"}</b>${map.mission ? starsHTML(missionRecords()[map.mission.id]) + missionOrders(map.mission.id) : ""}${map.mission ? "" : orderLines(map, ctfMode)}<b>${orderHeadings.fight}</b><p>${trained ? "" : "New? Training teaches you to play in 7 minutes. "}Controls lists every key.</p><b>${orderHeadings.survive}</b><p>${survivalLine(map, (action) => keyName(defaultBindings[action]))}</p>${supportsTanks(map) ? `<b>${orderHeadings.tanks}</b><p>${tankBrief(keyLabel(settings.bindings.interact))}</p>` : ""}</div>`,
  );

  if (!behindCover) liftCoverToScreen();
  // Fetched while the page is painted; the renderer below cannot be made without it.
  const physics = loadPhysics(physicsFile);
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
  await Promise.all([physics, loadMapModels(map)]);
  performance.mark("load:files");
  const building = new Renderer(canvas, map, activeQuality(), { deferBuild: true });
  watchGraphics(building.app.graphicsDevice);
  const builtQuality = activeQuality();
  if (behindCover && deployed && !coopMode && !coopSmoke && !drawingOff && !renderReview) building.afterwards = new Afterwards();
  if (rainOn && supportsRain(map) && !coopMode && !training) building.expectRain(true);
  await building.buildGradually({
    // Behind the cover nothing on the page needs quick answers, so it is laid faster.
    ...(behindCover ? coveredBuild(map.id) : {}),
    onSlice: (stage) => showPreparing(stage),
    ...(params.has("loadTrace") ? { onSlowStep: (stage, ms) => console.info(`Slow battlefield step: ${stage} ${ms.toFixed(0)} ms`) } : {}),
  });
  performance.mark("load:built");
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
      true,
    );
    Object.assign(window, {
      sectorProfile: {
        start: () => profile.start(),
        mark: (label: string) => profile.mark(label),
        stop: () => profile.stop(),
        info: () => profile.info(),
        started: () => started && game.tick > 0,
        tick: () => game.tick,
        // For a scenario that starts from a moment deep in a mission (tools/profile.mjs, "airship-fire").
        game: () => game,
        warmedUp: () => warmedUp,
        perf: () => {
          // Counted when asked for, not while playing: a count walks the whole map, some 15 ms on the T4,
          // and twice a second it cost the runs it was there to explain a frame each time.
          const drawables = renderer!.drawables();
          battlePerformance.gauge("drawables", drawables.total);
          for (const [root, n] of Object.entries(drawables.roots)) battlePerformance.gauge(`drawables: ${root}`, n);
          return battlePerformance.summary();
        },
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
        held: () => ({ renderer, hide: gpuHideSwitch(renderer!.app, renderer!.camera.camera!.camera), view: viewFilter(renderer!.app) }),
      },
    });
    // ?gpuhide=soldiers: what each group costs the GPU's scene pass (src/gpu-hide.ts).
    installGpuHide(renderer.app, renderer.camera.camera!.camera);
  }
  viewFilter(renderer.app);
  if (params.has("standIns")) renderer.standInDistance = Number(params.get("standIns")) > 0 ? Number(params.get("standIns")) : Infinity;
  let renderStart: number | undefined;
  renderer.app.on("prerender", () => {
    renderStart = started && !paused ? battlePerformance.begin() : undefined;
  });
  // Copy the WebGL surface while its drawing buffer is still available.
  renderer.app.on("postrender", () => {
    battlePerformance.end("renderSubmit", renderStart);
    if (started) {
      setReviewFrames(reviewFrames + 1);
      recording?.frame(game, rawFrameMs, paused);
    }
  });
  renderer.drive();
  if (building.afterwards) drawNothingCovered();
  requestAnimationFrame(frame);
  // The bots' routes, then the match's shaders on a stand-in deployment, so the battle's first frames don't stall on them.
  // Behind the cover the battle waits for both. On a briefing they run in short slices while it is read, and Begin, or a
  // click on another map card, stops them; a match deployed first builds what it still needs itself.
  let coverWaited = false;
  const briefingOver = () => started || leavingForMap || coverWaited;
  const warmUp = function* () {
    if (spawnRoutes.checked && (bots || training)) yield* prepareNavigationWork(map);
    yield* prepareRelief(map);
    performance.mark("load:routes");
    if (renderReview || coopSmoke) return;
    if (tanksOn) yield* prepareFieldGunSites(map);
    const standIn = new Game(new WorldCollision(map), true, 30, 12345, undefined, {
      map,
      teamSize: training ? training.teamSize : teamSize,
      humanPlayerIds: [0],
      humanTeam: playerSide(),
      ambientArtillery: false,
      tanks: training ? training.tanks : tanksOn,
      rain: !training && rainOn,
    });
    // One tank a side, so their tracks and hulls have their shaders too.
    if (standIn.tanks.enabled) for (const team of ["blue", "red"] as const) deployTank(standIn, team, standIn.map.spawn[team], 0);
    const at = { ...standIn.map.spawn.blue, y: 5 };
    standIn.tanks.shells.push({ ...at, previous: at, id: 0, tank: 0, actor: 0, team: "blue", vx: 1, vy: 0, vz: 0, remaining: 1 });
    standIn.selectLoadout(standIn.players[0], chosenLoadout);
    standIn.players[0].command.firstPerson = true;
    // A mission may put him on a horse at once, with nothing in his hands.
    standIn.players[0].horse = undefined;
    // A weapon on the ground is drawn unlike one in the hands: one of each kind lies at his feet, or the
    // first of the enemy's to fall stops the picture while it is made.
    const { x, y, z } = standIn.players[0];
    for (const p of new Map(standIn.players.map((q) => [q.inventory?.primary?.id, q])).values()) dropOnDeath(standIn, { ...p, x, y, z });
    yield "soldiers";
    const paintMask = () => gasScreen.prepare(standIn, standIn.players[0]);
    // A third of a second of painting, for a mask nobody wears yet.
    if (renderer.afterwards)
      renderer.afterwards.set(
        "gas mask",
        (function* () {
          paintMask();
        })(),
      );
    else paintMask();
    performance.mark("load:stand-ins");
    yield "soldiers";
    yield* renderer.warmShadersWork(standIn);
    performance.mark("load:warm");
    setWarmedUp(true);
  };
  const runWarmUp = async () => {
    if (briefingOver()) return;
    await runSliced(warmUp(), {
      cancelled: briefingOver,
      ...(behindCover || training ? { budgetMs: coveredSliceMs } : {}),
    }).catch((error) => {
      if (!(error instanceof WorkCancelled)) console.warn("Shader warm-up skipped", error);
    });
  };
  if (behindCover && (deployed || battleMode)) {
    const share = new WarmShare(),
      tellShare = () =>
        coverProgress(...share.now({ surfaces: renderer.surfaceBaker?.jobsLeft ?? 0, shaders: renderer.quiet?.programs ?? 0, warmedUp })),
      waiting = window.setInterval(tellShare, 100),
      warmFrom = performance.now();
    // A slow graphics card is not kept waiting for ever: the rest compiles in the battle.
    const patience = async () => {
      await renderer.pictures;
      await new Promise((done) => setTimeout(done, coveredWarmUpMs));
    };
    await Promise.race([runWarmUp(), patience()]);
    await renderer.pictures;
    // The stand-ins leave at the end of the frame that drew them last.
    if (warmedUp) await coveredFrame();
    clearInterval(waiting);
    coverWaited = !warmedUp;
    performance.mark("load:shaders");
    if (warmedUp && !renderReview) {
      await runSliced(makeBattleAhead(), { budgetMs: coveredSliceMs });
      performance.mark("load:battle");
      // What his eyes meet first asks for a few shaders more, and those for one more frame. A slow driver has them
      // for the battle: a Chromebook's kept its button 7 s for them (2026-12-30).
      for (let i = 0; i < 2 && (!i || renderer.quiet?.waiting) && performance.now() - warmFrom < coveredWarmUpMs; i++)
        await coveredFrame(600);
      await coveredHud();
    }
    performance.mark("load:ready");
    await goOver();
  } else beginOnBriefing(runWarmUp);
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
