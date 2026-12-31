import { advanceReports, createReports, type FlagReports } from "./flag-reports";
import { renderHooks } from "./render-hooks";
import { fallOffSlide, rideSlide } from "./timber-slides";
import { advanceBarricades, createBarricades, type BarricadeState } from "./barricades";
import { advanceVoyage, mindTheFire } from "./airship-voyage";
import { advanceRollingStock, mindTheWagons } from "./rolling-stock";
import { advanceSwingBridges } from "./swing-bridge";
import { swimming } from "./swimming";
import { fireFieldGun, isFieldGun, placeFieldGuns } from "./field-guns";
import { advanceEmplacements, emplacementCommand, mountedGun, operateGun, type Emplacement } from "./emplacements";
import type { DamageDetails } from "./combat-history";
import { advanceStretchers, carried, createStretchers, type StretcherState } from "./stretcher";
import { placeBag } from "./bandage-bag";
import { advanceAidPosts, layAidPosts, type AidPost } from "./aid-posts";
import { advanceDowned, restrainDowned, canDress, updateDressing, standing, updateTending, type DownedFate } from "./downed";
import { advanceClose, closeCommand, decideBattle, type BattleClose } from "./battle-close";
import { battlePerformance } from "./engine/battle-performance";
import { advanceBoundary } from "./boundary";
import { advanceFires, createFires, timberFireBite, type FireState } from "./timber-fire";
import { advanceGas, createGasState, requestGasStrike, type GasState } from "./gas";
import { weaponDesign } from "./weapon-design";
import { reloadCue, switchPose, switchRules, updateAimMotion } from "./weapon-handling";
import { freshArtilleryAudit } from "./artillery-audit";
import { advanceMortars, createMortarState, operateMortar, type MortarState } from "./mortar";
import { supportsRain } from "./weather";
import {
  advanceTanks,
  createTanks,
  crewOnRespawn,
  crewTank,
  keepClearOfTanks,
  operateTank,
  tankBotCommand,
  tankInteraction,
  type TankState,
} from "./tanks";
import {
  advanceSidecars,
  createSidecars,
  keepClearOfSidecars,
  operateSidecar,
  rideOf,
  sidecarInteraction,
  type SidecarState,
} from "./sidecar";
import { advanceArmoury, createArmoury, layOutArmoury, type ArmouryState } from "./map-armoury";
import { createWeaponDrops, advanceWeaponDrops, pickUpWeapon, wakeWeaponDrops, type WeaponDropState } from "./weapon-drops";
import { createFlames, pickupFlame, canDropEmptyFlame, dropFlame, advanceFlames, evadeFlame, type FlameState } from "./flamethrower";
import { advancePeriscope } from "./periscope";
import type { MasteryId } from "./class-mastery";
import { lightMachineGuns, switchWeapon, factionFor, type Loadout } from "./loadouts";
import { BotScheduler, botWorkRules } from "./ai/scheduler";
import { observeStands } from "./ai/stand";
import { advancePicture, createPicture, observePicture, type Picture } from "./ai/picture";
import { observeMorale } from "./ai/morale";
import { startMelee, meleeMovement, advanceMelee } from "./melee";
import { freshAwareness } from "./awareness";
import { changingStance, updateCrouch } from "./crouch";
import { updateDash } from "./dash";
import { smokeRules, type SmokeCloud } from "./smoke";
import type { Burst } from "./night";
import { advanceSections, callVeterans, giveOrder } from "./section";
import { takeName } from "./soldier-name";
import type { Section } from "./section-roster";
import { advanceGunners, flyGunner, rideHalf, wireTurn, type GunnerTurn } from "./gunner-turn";
import { shiftClocks } from "./shift-clocks";
import { advanceScenes, readyScenes, sceneCommand, sceneHolds } from "./phase-scenes";
import { lullCommand } from "./lull";
import type { MomentState } from "./moment-plan";
import { busyHands, handWork } from "./hand-work";
import { stepSpies } from "./bot-spy";
import { layTelephones, type Telephone } from "./telephones";
import { advanceJob } from "./squad-job";
import { jobWork, ledBy, type SquadJob } from "./job-state";
import { advanceMoment, createMoment } from "./moments";
import { advanceMine, createMine, type MineState } from "./mine";
import { earnValour, observeValour, spendValour } from "./valour";
import { advanceFlares, createFlareState, requestFlare } from "./flares";
import { recoverRecoil } from "./recoil";
import { barrelReady, canOverheat, coolBarrel } from "./weapon-heat";
import { maskBlocksAim } from "./hip-fire";
import { advanceKicks, startKick } from "./kick";
import { armoured, ironCommand } from "./iron-rules";
import { advanceIron } from "./iron-trooper";
import { suppressionRules } from "./suppression";
import { createAssaultState, advanceAssaults } from "./assault";
import { createArtilleryState, requestArtillery, advanceArtillery, artilleryRules } from "./artillery";
import { digOutMate, recoverShock, restrainBuried } from "./shell-shock";
import { advanceZeroHour, createZeroHour, hastenZeroHour } from "./zero-hour";
import { advanceOpeningShelling, createOpeningShelling } from "./opening-shelling";
import { dist, testYard, supportHeight, type MapDefinition, trenchGround } from "./map";
import {
  runtimeMap,
  deformExplosion,
  destructibles,
  advanceStructuralFailures,
  type DestructionChange,
  type ExplosionProfile,
} from "./destruction";
import { automaticWeapon, equippedStats, serviceRifleAction, rosterWeapon, weaponProfile } from "./weapons";
import { trenchClub } from "./close-quarters";
import { dominationRules, dominationScoreLimit, flagOccupant } from "./domination";
import { advanceCtf, createCtf, ctfRules, type CtfState } from "./ctf";
import { crewGuns } from "./hold-men";
import { advanceGunCars, crewCarOnRespawn } from "./bot-gun-car";
import { fieldWork } from "./engineer-works";
import { advanceHold, callWave, clearAttack, createHold, holdRules, sideSizes, type HoldState } from "./hold-line";
import {
  advanceMission,
  beginMission,
  carryPlayer,
  createMission,
  playScripted,
  rideAlong,
  riseAlone,
  workGoal,
} from "./missions/director";
import { raiderCommand } from "./missions/raider";
import { goalInReach } from "./missions/crew";
import { advanceOrders, createOrders, gunWork, orderCaptures, ordersDuration, ordersToWin, type OrdersState } from "./orders";
import type { MissionResume, MissionState } from "./missions/types";
import { advanceCounterattack } from "./counterattack";
import { advanceOffensive, createOffensive, objectiveOpen, offensiveDuration, type OffensiveState } from "./offensive";
import { advanceReinforcements, createReinforcements, takeReinforcement, type ReinforcementState } from "./reinforcements";
import { type HitHistory, screenBehind } from "./lag-compensation";
import { advanceTactics, createTactics, observeTactics, type Tactics } from "./squads";
import { advanceCharges, createChargeState, observeCharges, type ChargeState } from "./charge";
import { advanceMusters, pressWhistle } from "./muster";
import { clamp, type V3 } from "./engine/vec";
import { type Command, foldCommands, idle } from "./command";
import type { StepTicks } from "./engine/tick";
import type { BotSettings, CollisionWorld, Difficulty, Event, Grenade, Projectile, Sector, Soldier, Team } from "./sim-types";
import { advanceSoldierStride, afoot, canJump, fallStep, hopStep, mantleStep, startClimb, startHop } from "./movement";
import { advanceNavigation, navigationChecksPerTick } from "./navigation";
import { WorldCollision } from "./collision-world";
import { botCommand, carryCommand, largeBattleTeamSize } from "./bot-brain";
import { botSettingsFor, sideSettingsFor } from "./bot-settings";
import { capture, resolveTeamSize } from "./combat-rules";
import { mapTraits } from "./map-traits";
import type { AiHooks } from "./ai/world";
import { gameAiHooks } from "./ai-hooks";
import { selectLoadout, selectMasteries, respawn, redeploy, finishDowned, evacuate } from "./sim/spawning";
import { fire, playerCamera, sightsRestOn, advanceProjectiles, attackOrigin, damage, projectileDamage, impact } from "./sim/gunfire";
import { markSniperHit } from "./sniper-marks";
import { launchRifleGrenade, rifleGrenadeReady } from "./rifle-grenade";
import { grenadeSweep, throwGrenade, advanceGrenades, explodeGrenade, explode } from "./sim/explosives";
import { bothHandsCommand } from "./both-hands";
import { ringShut, type FlagJobsState } from "./flag-job-state";
import { advanceFlagJobs, createFlagJobs } from "./flag-jobs";
import { nearestFlags } from "./flag-order";
import { structuralFailure, applyDestruction } from "./sim/destruction";
import { shapedSoldier } from "./sim/soldier-shape";
import { updateAmmoBoxes } from "./ammo-box";
import { updateRepair } from "./repair";
import { updateWireCutting } from "./sapper";

const aiHooks = new WeakMap<Game, AiHooks>();
const localPlayerIds = [0] as const;
export type EventInput = Event extends infer E ? (E extends Event ? Omit<E, "id" | "tick"> : never) : never;
export class Game {
  // Optional scenario director; ordinary matches always use the same bot AI.
  commandOverride?: (game: Game, soldier: Soldier) => Command | undefined;
  artilleryAudit = freshArtilleryAudit();
  flames: FlameState = { kits: [] };
  weaponDrops: WeaponDropState = createWeaponDrops();
  // Timber burning after flame or a shell (src/timber-fire.ts).
  fires: FireState = createFires();
  emplacements = new Map<number, Emplacement>();
  // The map's waiting weapons and fixed nests (src/map-armoury.ts).
  armoury: ArmouryState = createArmoury();
  mortars: MortarState = createMortarState();
  // Tanks, when the briefing turns them on (src/tanks.ts).
  tanks: TankState;
  // Sidecar motorcycles, on maps that keep them (src/sidecar.ts).
  sidecars: SidecarState;
  // Rain on the maps that have weather: rising water and heavy mud (src/weather.ts).
  rain = false;
  // The tick the water began rising from (the render review moves it back).
  rainSince = 0;
  tick = 0;
  // How far each step carries the clock. At half a tick (60 steps a second)
  // players on foot, rounds and grenades move on every step; bots, vehicles,
  // artillery and every other rule keep to the whole ticks between
  // (halfStep), which is where nearly all of a tick's cost is.
  stepTicks: StepTicks = 1;
  // How much of a tick the soldier now being stepped moves through.
  dt: StepTicks = 1;
  // Players who moved on the last half step.
  readonly halfStepped = new Set<number>();
  // Players the last half step left waiting, whom the whole tick owes all of itself.
  private readonly waited = new Set<number>();
  // What players pressed on a half step that only a whole tick answers.
  private readonly pressed = new Map<number, Command>();
  /** During a whole tick, what happened on the half step just before it. */
  earlier: readonly Event[] = [];
  // The last whole tick's events, kept over the half step for the observers that open the next.
  private halfEvents: Event[] = [];
  // Bots' orders for the coming whole tick, made on the half step before it.
  private readonly decided = new Map<number, Command>();
  // A performance.now() time after which this frame's navigation rebuild
  // work stops. The browser sets it once per frame; headless games leave it
  // unlimited so their results don't depend on the machine.
  navigationDeadline = Infinity;
  // Route-graph checks a tick may spend rebuilding after destruction. The
  // co-op Worker lowers it: its clock stands still while code runs, so a
  // deadline can't bound the work there (src/coop/room.ts).
  navigationChecks = navigationChecksPerTick;
  navigationSteps = Infinity;
  // false: a rebuild under way runs to the end when more ground changes, and
  // the next one catches up. Under steady shellfire a rebuild that restarts
  // at every crater never finishes (the co-op room, src/coop/room.ts).
  navigationRestart = true;
  duration: number;
  phase: "playing" | "ending" | "ended" = "playing";
  closingTicks = 0; // how long a decided battle plays out on the field (src/battle-close.ts)
  close?: BattleClose;
  winner: Team | "draw" = "draw";
  scores: Record<Team, number> = { blue: 0, red: 0 };
  players: Soldier[] = [];
  // Client presentation only. Authoritative soldier IDs never change between peers.
  localPlayerId = 0;
  get localPlayer() {
    return this.players[this.localPlayerId];
  }
  // The rules the bot AI asks this game to judge (src/ai/world.ts AiHooks).
  // A getter, so it is never copied with the game's state.
  get ai(): AiHooks {
    let hooks = aiHooks.get(this);
    if (!hooks) aiHooks.set(this, (hooks = gameAiHooks(this)));
    return hooks;
  }
  projectiles: Projectile[] = [];
  // Where soldiers stood each tick, and how many ticks behind the battle each
  // player's screen is, online and alone (src/lag-compensation.ts).
  hitHistory?: HitHistory;
  viewLag = new Map<number, number>();
  /** Alone: the tick the player's screen was drawing when he gave this step's command. Undefined: nobody aims by a screen. */
  screenTick?: number;
  // Co-op only: players whose input for this tick hasn't arrived, who take no
  // step until it does (src/coop/room.ts).
  walkHeld = new Set<number>();
  grenades: Grenade[] = [];
  artillery = createArtilleryState();
  flares!: ReturnType<typeof createFlareState>;
  // Players at the gun of an aeroplane (src/gunner-turn.ts).
  gunners: GunnerTurn[] = [];
  gunnerSequence = 0;
  mine?: MineState; // under this field (src/mine.ts)
  job?: SquadJob; // a co-op squad's raid (src/squad-job.ts)
  flagJobs?: FlagJobsState; // jobs that take flags (src/flag-jobs.ts)
  moment?: MomentState; // the battlefield's great moment (src/moments.ts)
  // Each player's section of bots, by his id (src/section.ts).
  sections: Record<number, Section> = {};
  bursts: Burst[] = [];
  assaults = createAssaultState();
  charges: ChargeState = createChargeState();
  smokeClouds: SmokeCloud[] = [];
  // Gas shell clouds; masks live on each soldier.
  gas: GasState = createGasState();
  smokeSequence = 0;
  grenadeSequence = 0;
  projectileSequence = 0;
  sectors: Sector[];
  // What each side last saw of the flags, where nobody is told (src/flag-reports.ts).
  reports?: FlagReports;
  // Fort Vaux: which lamps are shot out (src/fort-lamps.ts), and its sandbag walls (src/barricades.ts).
  lampsOut?: number[];
  barricades?: BarricadeState;
  readonly map: MapDefinition;
  readonly scoring: "sectors" | "eliminations" | "domination" | "ctf";
  readonly scoreLimit: number | null;
  grenadeCollision: WorldCollision;
  botSettings: BotSettings;
  // A side given its own difficulty (options.sideDifficulty) reads its skill
  // settings from here; unset, both sides share botSettings as before.
  sideSettings?: Partial<Record<Team, BotSettings>>;
  readonly greenSide?: Team;
  readonly teamSize: number;
  // Co-op rooms (src/coop/room.ts) add and remove seats as people join and leave.
  readonly humanPlayerIds: number[];
  events: Event[] = [];
  sequence = 0;
  seed: number;
  // Squads, the commander, shared contacts and the danger map; absent
  // without bots or with squads turned off.
  tactics?: Tactics;
  // Each side's shared picture of the battle (src/ai/picture.ts). Not part
  // of a snapshot: it is rebuilt from what the soldiers report.
  picture?: Picture;
  ctf?: CtfState; // capture the flag (src/ctf.ts)
  // The final phase's team respawn pools; see reinforcements.ts.
  reinforcements: ReinforcementState;
  offensive?: OffensiveState; // attack and defend's phases and clock (src/offensive.ts)
  lulls = true; // whether its flags bring quiet as they fall (src/lull.ts)
  hold?: HoldState; // Hold the Line's waves (src/hold-line.ts)
  orders?: OrdersState; // Changing Orders (src/orders.ts).
  // A co-op mission's goals, clock and outcome (src/missions/).
  mission?: MissionState;
  wounds: boolean;
  // Where hurt men are patched up near the front (src/aid-posts.ts).
  aidPosts: AidPost[];
  telephones: Telephone[];
  linesCut: Partial<Record<Team, number>> = {};
  // Stretcher parties out fetching casualties (src/stretcher.ts).
  stretchers: StretcherState = createStretchers();
  // In big battles each bot decides on every other tick, half of them on
  // odd ticks and half on even, and carries its last order in between
  // (carryCommand). Bot decisions were about two thirds of a 64-a-side tick
  // on Cody's M3 (2026-12-05), and the tick lands on every other 60 Hz frame.
  botThinkStride = 1;
  // When each bot's recurring jobs fall due, and the bot work each tick did
  // (src/ai/scheduler.ts).
  scheduler = new BotScheduler();
  constructor(
    public collision: CollisionWorld,
    public bots = true,
    duration = 14400,
    seed = 12345,
    botSettings?: Partial<BotSettings>,
    options: {
      map?: MapDefinition;
      teamSize?: number;
      humanPlayerIds?: readonly number[];
      assaults?: boolean;
      ambientArtillery?: boolean;
      tanks?: boolean;
      rain?: boolean;
      // Lethal hits may leave soldiers down and bleeding (src/downed.ts).
      wounds?: boolean;
      // Attack and defend's opening bombardment and barrages (src/zero-hour.ts); on by default.
      zeroHour?: boolean;
      scenes?: boolean; // as its lines fall (src/phase-scenes.ts); on by default
      lulls?: boolean; // after a flag falls (src/lull.ts); on by default
      presetWalls?: boolean; // brick walls break in ways made ahead (src/wall-presets.ts), on trial
      // The side the first players (the human seats) fight for; blue by default.
      humanTeam?: Team;
      // Soldiers (by id) put on a given side whatever humanTeam says: co-op
      // squads split between the two sides (CoopSetup.versus). Each side
      // still gets teamSize soldiers; the rest fill in by id.
      humanSides?: Partial<Record<number, Team>>;
      // Ticks the match holds at the start, everyone in place, while the match
      // intro plays (src/match-intro.ts). A zero hour opening holds anyway.
      standTo?: number;
      // How often this squad has played before, so a mission's jobs change hands (src/missions/).
      attempt?: number;
      // A mission that starts again from the last big step of the go before it.
      missionFrom?: MissionResume;
      // End at the given duration even in attack and defend, whose own clock
      // normally sets the match length: the short rounds of local co-op tests.
      capDuration?: boolean;
      // A difficulty for one side or both, over the shared one: the ladder
      // matches of tools/difficulty-ladder.ts. Reaction, aim, grenades, squad
      // memory, overwatch and hearing follow the side; the rest stay shared.
      sideDifficulty?: Partial<Record<Team, Difficulty>>;
      // A side slower and wilder than its difficulty: the enemy in a newcomer's first battles (src/green-enemy.ts).
      greenSide?: Team;
      // Half a tick: players, rounds and grenades step at 60 Hz (halfStep).
      stepTicks?: StepTicks;
    } = {},
  ) {
    this.stepTicks = options.stepTicks ?? 1;
    this.wounds = options.wounds ?? true;
    this.rain = !!options.rain && supportsRain(options.map ?? testYard);
    this.humanPlayerIds = [...(options.humanPlayerIds ?? [0])];
    this.map = runtimeMap(options.map ?? testYard, options.presetWalls);
    this.tanks = createTanks(
      this,
      // A mission has no use for them, and their crews would drive off with its men.
      !!options.tanks && !this.map.mission,
      (p, n, source, team, details) => this.damage(p, n, source, team, details),
      (actor, change) => this.applyDestruction(actor, change),
    );
    this.sidecars = createSidecars((p, n, source, team, details) => this.damage(p, n, source, team, details));
    this.flames = createFlames(this.map);
    this.artillery = createArtilleryState(
      seed,
      this.map.artillery !== false && (options.ambientArtillery ?? (!mapTraits(this.map).testRange && !mapTraits(this.map).practice)),
    );
    this.artillery.enabled = this.map.artillery !== false;
    this.flares = createFlareState(this.map.night?.flares);
    // Capture the flag sends its own raiding parties (src/ctf.ts).
    this.assaults.enabled = (options.assaults ?? true) && trenchGround(this.map) && this.map.scoring !== "ctf";
    this.collision.setMap?.(this.map);
    this.grenadeCollision = new WorldCollision(this.map);
    placeFieldGuns(this, (a, b) => this.grenadeCollision.ray(a, b), options.map);
    this.scoring = this.map.scoring ?? "sectors";
    this.scoreLimit =
      this.scoring === "ctf"
        ? (this.map.ctfCaptureLimit ?? ctfRules.captureLimit)
        : this.scoring === "domination" && !mapTraits(this.map).practice && !this.map.offensive
          ? this.map.orders
            ? ordersToWin(this.map)
            : dominationScoreLimit(this.map.sectors.length)
          : null;
    this.ctf = createCtf(this.map);
    layOutArmoury(this);
    this.botSettings = {
      ...botSettingsFor(this.map, botSettings?.difficulty),
      ...botSettings,
    };
    this.greenSide = options.greenSide;
    this.sideSettings = sideSettingsFor(this.map, this.botSettings, botSettings, options);
    this.teamSize = bots ? resolveTeamSize(this.map, options.teamSize) : 1;
    this.botThinkStride = this.teamSize >= largeBattleTeamSize ? 2 : 1;
    // MapDefinition.homesHeld: each side starts in possession of its own flags.
    const held = !!this.map.homesHeld && this.scoring === "domination";
    this.sectors = this.map.sectors.map((s) => ({
      ...s,
      control: held && s.home ? (s.home === "blue" ? 1 : -1) : 0,
      owner: held && s.home ? s.home : null,
      contested: false,
    }));
    this.reports = createReports(this);
    if (this.map.fort) this.lampsOut = [];
    this.barricades = createBarricades(this.map);
    this.offensive = createOffensive(this.map, this.sectors);
    this.aidPosts = layAidPosts(this);
    this.telephones = layTelephones(this);
    this.hold = createHold(this.map);
    this.orders = createOrders(this);
    this.mission = createMission(this.map, options.attempt, seed, options.missionFrom);
    this.seed = seed;
    if (this.offensive && options.zeroHour !== false) {
      const zero = createZeroHour(this, this.offensive.attacker);
      if (zero) {
        // The attack's clock starts at the whistle, and the guns are busy with
        // the barrage until then.
        this.offensive.zeroHour = zero;
        this.offensive.deadline += zero.at;
        this.artillery.readyAt = { blue: zero.at + artilleryRules.initialDelay, red: zero.at + artilleryRules.initialDelay };
      }
    }
    // The attack keeps its own clock; the match lasts as long as it could.
    this.duration = mapTraits(this.map).practice
      ? Number.MAX_SAFE_INTEGER
      : this.map.offensive
        ? Math.min(
            offensiveDuration(this.map.offensive) + 1 + (this.offensive?.zeroHour?.at ?? 0),
            options.capDuration ? duration : Infinity,
          )
        : this.map.mission
          ? (this.map.mission.seconds + 60) * 30
          : this.map.orders && !options.capDuration
            ? ordersDuration(this.map)
            : duration;
    const first: Team = options.humanTeam ?? "blue",
      second: Team = first === "blue" ? "red" : "blue";
    const fixedSides = options.humanSides ?? {},
      sizes = sideSizes(this.map, this.teamSize),
      places = { ...sizes };
    // Only soldiers on this field count: a public battle fixes sides for more seats than a small map has.
    for (const [id, side] of Object.entries(fixedSides)) if (side && Number(id) < sizes.blue + sizes.red) places[side]--;
    const filled: Record<Team, number> = { blue: 0, red: 0 };
    for (let i = 0; i < (bots ? sizes.blue + sizes.red : 1); i++) {
      const fixed = fixedSides[i];
      const team: Team = fixed ?? (places[first] > 0 ? first : second);
      if (!fixed) places[team]--;
      // A soldier's place in his side's roster, from 0.
      const place = filled[team]++ % sizes[team];
      this.players.push(
        shapedSoldier({
          id: i,
          weapon: rosterWeapon(
            place,
            this.teamSize,
            this.humanPlayerIds.includes(i),
            !mapTraits(this.map).testRange,
            // An army without a light machine gun gives those slots to riflemen.
            lightMachineGuns(this.map, factionFor(this.map, team)),
          ),
          team,
          teamIndex: place,
          melee: null,
          nextMelee: 0,
          meleeHeld: false,
          meleeThreat: null,
          staggerAt: -1000,
          staggerUntil: 0,
          mantle: null,
          crouched: false,
          prone: false,
          proneAt: -1000,
          hop: null,
          fall: null,
          nextHop: 0,
          landedAt: -1000,
          nextMantle: 0,
          y: 0,
          x: 0,
          z: 0,
          hp: 100,
          ammo: 30,
          reserve: 120,
          grenades: 3,
          smokes: smokeRules.perSpawn,
          botSmokeReadyAt: 0,
          suppression: 0,
          combatReaction: null,
          combatCover: null,
          nextCombatReaction: 0,
          nextCombatCover: 0,
          duckUntil: 0,
          nextDuck: 0,
          nextNearMiss: 0,
          suppressionShelter: null,
          assaultId: null,
          forwardPost: null,
          throwUntil: 0,
          throwAction: null,
          nextGrenade: 0,
          yaw: 0,
          pitch: 0,
          vx: 0,
          vz: 0,
          reloadAt: 0,
          nextShot: 0,
          triggerHeld: false,
          triggerPressed: false,
          awareness: freshAwareness(),
          aimBloom: 0,
          recoilPitch: 0,
          recoilYaw: 0,
          recoilShots: 0,
          lastShotAt: -1000,
          barrel: { heat: 0, overheated: false },
          respawnAt: 0,
          protectedUntil: 0,
          kills: 0,
          assists: 0,
          deaths: 0,
          captures: 0,
          command: idle(),
          objective: this.map.sky
            ? nearestFlags(this.map, team)[place % Math.max(1, this.sectors.length)]
            : i % Math.max(1, this.sectors.length),
          path: [],
          nextThink: 0,
          target: -1,
          spottedAt: 0,
          focusUntil: 0,
          distractedUntil: 0,
          distractedFrom: -1,
          mode: "Navigate",
          artilleryEvade: null,
        }),
      );
      this.respawn(this.players[i]);
    }
    if (this.hold) clearAttack(this);
    if (this.mission) beginMission(this);
    this.tactics = createTactics(this);
    this.picture = createPicture(this);
    this.reinforcements = createReinforcements(this);
    this.mine = createMine(this);
    this.moment = createMoment(this);
    this.flagJobs = createFlagJobs(this);
    readyScenes(this, options.scenes !== false);
    this.lulls = options.lulls !== false;
    if (options.standTo && options.standTo > 0 && !this.offensive?.zeroHour) {
      this.standTo = Math.round(options.standTo);
      this.shiftClocks(this.standTo);
    }
    // Both lines under fire while the intro plays.
    this.artillery.opening = createOpeningShelling(this);
  }
  // Stand to: until this tick nobody moves and no clock runs; the match
  // starts when it passes. Every clock set from the first tick moves with it.
  standTo = 0;
  // The game rules the renderer asks about (src/render/scene.ts).
  get drawRules() {
    return renderHooks(this);
  }
  shiftClocks(ticks: number) {
    shiftClocks(this, ticks);
  }
  /** Ends the stand to, or the wait for zero hour, early: the match starts `left` ticks from now. */
  shortenStandTo(left: number) {
    hastenZeroHour(this, left);
    // Whole ticks only: a key pressed on the half tick left every clock on a half.
    const cut = this.standTo - Math.max(Math.ceil(this.tick), 0) - Math.max(0, Math.round(left));
    if (cut <= 0) return;
    this.standTo -= cut;
    this.shiftClocks(-cut);
  }
  get standingTo() {
    return this.tick < this.standTo;
  }
  random() {
    this.seed = (Math.imul(this.seed, 1664525) + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }
  snapshot() {
    return structuredClone({
      tick: this.tick,
      mapId: this.map.id,
      scoring: this.scoring,
      scoreLimit: this.scoreLimit,
      teamSize: this.teamSize,
      humanPlayerIds: this.humanPlayerIds,
      duration: this.duration,
      phase: this.phase,
      winner: this.winner,
      scores: this.scores,
      players: this.players,
      projectiles: this.projectiles,
      projectileSequence: this.projectileSequence,
      grenades: this.grenades,
      grenadeSequence: this.grenadeSequence,
      artillery: this.artillery,
      flareState: this.flares,
      gunners: this.gunners.map(wireTurn),
      ...(this.mine ? { mine: this.mine } : {}),
      ...(this.job ? { job: this.job } : {}),
      ...(this.moment ? { moment: this.moment } : {}),
      ...(this.flagJobs ? { flagJobs: this.flagJobs } : {}),
      sections: this.sections,
      bursts: this.bursts,
      flames: this.flames,
      weaponDrops: this.weaponDrops,
      emplacements: [...this.emplacements.values()],
      mortars: this.mortars,
      artilleryAudit: this.artilleryAudit,
      assaults: this.assaults,
      charges: this.charges,
      smokeClouds: this.smokeClouds,
      smokeSequence: this.smokeSequence,
      gas: this.gas,
      sectors: this.sectors,
      ...(this.reports ? { reports: this.reports } : {}),
      ...(this.lampsOut ? { lampsOut: this.lampsOut, barricades: this.barricades } : {}),
      sequence: this.sequence,
      seed: this.seed,
      tactics: this.tactics,
      ctf: this.ctf,
      reinforcements: this.reinforcements,
      offensive: this.offensive,
      ...(this.hold ? { hold: this.hold } : {}),
      ...(this.orders ? { orders: this.orders } : {}),
      ...(this.mission ? { mission: this.mission } : {}),
      world: this.map.destruction,
    });
  }
  // The skill settings a soldier of this side fights with.
  settingsOf(team: Team): BotSettings {
    return ledBy(this, team, this.sideSettings?.[team] ?? this.botSettings);
  }
  emit(e: EventInput) {
    this.events.push({ ...e, id: ++this.sequence, tick: this.tick } as Event);
    // Bursts throw the weapons lying near them (src/weapon-drops.ts).
    if ((e.type === "grenadeExplosion" || e.type === "artilleryImpact") && this.weaponDrops.list.length)
      wakeWeaponDrops(this, e.at, e.radius * 1.25, e.type === "artilleryImpact" ? 7 : 5);
  }
  selectLoadout(p: Soldier, loadout: Loadout) {
    return selectLoadout(this, p, loadout);
  }
  selectMasteries(p: Soldier, picked: readonly MasteryId[]) {
    return selectMasteries(this, p, picked);
  }
  respawn(p: Soldier) {
    return respawn(this, p);
  }
  redeploy(actor = 0) {
    return redeploy(this, actor);
  }
  // A downed soldier dies of the wound that put them down: the soldier who
  // fired it gets the kill, as if it had killed outright.
  finishDowned(p: Soldier, fate: DownedFate) {
    return finishDowned(this, p, fate);
  }
  dyingFate?: DownedFate;
  // Brought in by stretcher bearers: back in the fight from the aid post at
  // once, without a death or a reinforcement.
  evacuate(p: Soldier) {
    return evacuate(this, p);
  }
  step(human: Command) {
    // The browser and bot demos have always driven soldier zero through this entry point.
    screenBehind(this);
    this.advance(localPlayerIds, (id) => (id === 0 ? human : undefined));
  }
  stepPlayers(commands: ReadonlyMap<number, Command>) {
    this.advance(this.humanPlayerIds, (id) => {
      const command = commands.get(id);
      // Weapon, stance and objective rules can change the command for this tick.
      return command && { ...command };
    });
  }
  advance(playerIds: readonly number[], commandFor: (id: number) => Command | undefined) {
    this.stepping = true;
    try {
      if (this.stepTicks === 0.5 && Number.isInteger(this.tick)) this.halfStep(playerIds, commandFor);
      else if (this.pressed.size) {
        const pressed = new Map(this.pressed);
        this.pressed.clear();
        this.advanceTick(playerIds, (id) => {
          const command = commandFor(id),
            before = pressed.get(id);
          return command && before ? foldCommands(before, command) : command;
        });
      } else this.advanceTick(playerIds, commandFor);
    } finally {
      this.stepping = false;
    }
  }
  /**
   * The step between two whole ticks. Players on foot take half a tick's
   * walk and look, raise their sights and fire; rounds and grenades fly on.
   * Everything else waits for the whole tick, along with any press it takes
   * a whole tick to answer.
   */
  private halfStep(playerIds: readonly number[], commandFor: (id: number) => Command | undefined) {
    this.halfEvents = this.events;
    this.events = [];
    if (this.phase === "ended") return;
    this.tick += 0.5;
    this.settleCraters();
    if (this.tick > this.standTo) for (const change of advanceRollingStock(this, this.tick - 0.5)) this.applyDestruction(-1, change);
    this.halfStepped.clear();
    this.waited.clear();
    const firing: Soldier[] = [];
    this.dt = 0.5;
    for (const id of playerIds) {
      const p = this.players[id],
        given = commandFor(id),
        input = p && given && (closeCommand(this, p, given) ?? sceneCommand(this, p, given) ?? given);
      if (!input) continue;
      if (this.tick <= this.standTo) {
        if (p.hp <= 0) continue;
        p.yaw = input.yaw;
        p.pitch = input.pitch;
        continue;
      }
      // In an aeroplane he goes along with it; his gun and bombs wait for the whole tick.
      if (this.mission ? rideAlong(this, p, input) : rideHalf(this, p)) this.halfStepped.add(id);
      // Busy hands (a dressing, the wire, a wall, a spy's or a mission's work) and a half-buried man are the whole tick's.
      if (
        !afoot(p) ||
        (input.interact && (goalInReach(this, p) || gunWork(this, p) || jobWork(this, p))) ||
        p.carrying ||
        busyHands(p) ||
        this.tick < (p.buriedUntil ?? 0)
      ) {
        this.pressed.set(id, input);
        this.waited.add(id);
        continue;
      }
      // His trigger, jump and reload are answered here; the rest are kept.
      // With a club in his fist the trigger swings it, on the whole tick.
      this.pressed.set(id, { ...input, fire: false, mantle: false, reload: false, melee: input.melee || (!!p.slung && input.fire) });
      this.halfStepped.add(id);
      const c: Command = { ...input, grenade: false, smoke: false, melee: false, interact: false };
      if (maskBlocksAim(p)) c.aim = false;
      if (p.slung) c.fire = c.aim = c.reload = false;
      ironCommand(p, c);
      bothHandsCommand(this, p, c);
      if (swimming(this.map, p)) c.fire = c.aim = c.sprint = c.crouch = c.prone = c.mantle = c.reload = false;
      p.command = c;
      this.weaponStep(p, c, true);
      if (p.triggerPressed && p.weapon !== "flamethrower") firing.push(p);
      this.lookStep(p, c);
      this.bodyStep(p, c);
      this.magazineStep(p, c);
    }
    this.dt = 1;
    if (this.tick <= this.standTo) return;
    for (const id of playerIds) {
      const p = this.players[id],
        action = p && reloadCue(p, this.tick);
      if (action) this.emit({ type: "weaponAction", actor: id, action, weaponId: p.weaponId });
    }
    for (const p of firing) if (this.readyToFire(p)) this.fire(p, undefined, true);
    this.advanceProjectiles();
    this.advanceGrenades();
    this.thinkAhead(playerIds);
  }
  /**
   * The slow work of the coming whole tick that needn't wait for it: routes
   * rebuilt after shellfire, and what each bot does next. A step that moves
   * only the players has the time, so the two kinds of step cost about the
   * same and neither runs over its 17 ms. A bot decides on the field as it
   * stands half a tick before it acts.
   */
  private thinkAhead(playerIds: readonly number[]) {
    this.rebuildRoutes();
    // A field with no flags on it is a mission's alone (src/missions/): its script says what everyone does.
    if (this.commandOverride || !this.map.sectors.length || sceneHolds(this) || this.phase !== "playing") return;
    const half = this.tick;
    this.tick = half + 0.5;
    this.scheduler.begin(this.tick);
    for (const p of this.players) {
      if (p.hp <= 0 || playerIds.includes(p.id) || crewTank(this, p)) continue;
      // The rest decide on the whole tick, against the same tick's budget.
      if (this.scheduler.usedAll(this.tick) >= botWorkRules.aheadBudget * this.scheduler.pace) break;
      if (!this.scheduler.thinksOn(this.tick, p.id, this.botThinkStride) || this.scheduler.crowded(this.tick, p.id)) continue;
      this.decided.set(p.id, botCommand(this, p));
      this.scheduler.thoughtOn(this.tick, p.id);
    }
    this.tick = half;
  }
  private rebuildRoutes() {
    advanceNavigation(
      this.map,
      this.players.filter((p) => p.hp > 0),
      this.navigationChecks,
      this.navigationDeadline,
      this.navigationSteps,
      this.navigationRestart,
    );
  }
  // The last step's craters settle (src/destruction.ts deformExplosion).
  private settleCraters() {
    if (!this.settling.length) return;
    const start = battlePerformance.begin();
    const settling = this.settling;
    this.settling = [];
    for (const { actor, settle } of settling) {
      const change = settle();
      if (change) this.applyDestruction(actor, change);
    }
    battlePerformance.end("explosionSettle", start);
  }
  advanceTick(playerIds: readonly number[], commandFor: (id: number) => Command | undefined) {
    // What has happened since the last whole tick: its own events, then the half step's.
    this.earlier = Number.isInteger(this.tick) ? [] : this.events;
    const heard = this.halfEvents.length ? [...this.halfEvents, ...this.events] : this.events;
    this.halfEvents = [];
    observeTactics(this, heard);
    observePicture(this, heard);
    observeStands(this, heard);
    observeMorale(this, heard);
    observeCharges(this, heard);
    this.events = [];
    if (this.phase === "ended") return;
    this.tick += this.stepTicks;
    observeValour(this, heard);
    this.scheduler.begin(this.tick);
    this.settleCraters();
    if (this.tick <= this.standTo) {
      // Standing to: the players may look about; nothing else moves.
      for (const id of playerIds) {
        const c = commandFor(id),
          p = this.players[id];
        if (!c || !p || p.hp <= 0) continue;
        p.yaw = c.yaw;
        p.pitch = c.pitch;
        p.command = { ...idle(), yaw: c.yaw, pitch: c.pitch, firstPerson: c.firstPerson };
      }
      // Only the guns work: the opening shelling falls on both lines.
      if (this.artillery.opening || this.artillery.shells.length) {
        advanceOpeningShelling(this);
        advanceArtillery(this);
      }
      return;
    }
    for (const id of playerIds) {
      const c = commandFor(id);
      if (c?.redeploy) this.redeploy(id);
      // Where to come back next: a forward point, a squadmate or the rear (src/player-squads.ts).
      if (c?.deploy !== undefined && this.players[id]) this.players[id].deployAt = c.deploy || undefined;
    }
    const failure = advanceStructuralFailures(this.map, this.tick);
    if (failure) this.structuralFailure(failure);
    advanceVoyage(this);
    advanceBarricades(this);
    advanceFires(this.fires, this.tick, (f) => {
      const objects = this.map.destruction?.objects,
        stages = new Map<string, number>();
      if (!objects) return;
      for (const o of destructibles(this.map.destruction!).all)
        if (o.stage < 2 && Math.abs(o.original.x - f.x) < o.original.w / 2 + 2 && Math.abs(o.original.z - f.z) < o.original.d / 2 + 2)
          stages.set(o.id, o.stage);
      const change = deformExplosion(this.map, f, timberFireBite, () => 1);
      if (!change) return;
      change.kind = "fire";
      // Charring that breaks nothing changes no cover: skip the navigation work.
      if (change.objects.every((o) => stages.get(o.id) === o.stage)) change.geometry = false;
      this.applyDestruction(-1, change);
    });
    for (const change of advanceSwingBridges(this)) this.applyDestruction(-1, change);
    for (const change of advanceRollingStock(this, this.tick - this.stepTicks)) this.applyDestruction(-1, change);
    advanceEmplacements(this);
    advanceArmoury(this);
    advanceMortars(this);
    for (const p of this.players) {
      coolBarrel(p.barrel);
      recoverShock(this, p);
    }
    advanceTanks(this);
    advanceSidecars(this);
    // A game stepping by halves did this on the half step (thinkAhead).
    if (this.stepTicks === 1) this.rebuildRoutes();
    this.smokeClouds = this.smokeClouds.filter((s) => {
      if (this.tick < s.expiresAt) return true;
      this.emit({ type: "smokeEnd", cloud: s.id });
      return false;
    });
    // Decided: what follows plays out, and nobody plans or gives orders any more (src/battle-close.ts).
    const closing = this.phase === "ending";
    if (!closing)
      for (const plan of [
        advanceAssaults,
        advanceTactics,
        advancePicture,
        advanceMusters,
        advanceCharges,
        advanceSections,
        advanceIron,
        crewGuns,
        advanceGunCars,
      ])
        plan(this);
    advanceGunners(this);
    // The side stepped second sees where the first has just gone and lost fewer
    // men for it (1707 to 1861 over 36 Railhead matches; 1837 to 1829 since,
    // 2026-12-24): they take it in turns.
    const order = this.tick % 2 ? this.players : [...this.players].reverse();
    for (const p of order) {
      const playerControlled = playerIds.includes(p.id);
      const input = playerControlled ? commandFor(p.id) : undefined;
      // A kit change counts dead, downed or alive: it waits for the next life
      // (a co-op player picks theirs on the pause menu while they wait).
      if (input?.masteries) this.selectMasteries(p, input.masteries);
      if (input?.loadout) this.selectLoadout(p, input.loadout);
      if (input?.callWave) callWave(this, p);
      if (p.hp <= 0 || p.downed) fallOffSlide(this, p);
      if (p.hp <= 0) {
        if (!closing && this.tick >= p.respawnAt && takeReinforcement(this, p)) {
          const held = p.triggerHeld;
          const meleeHeld = p.meleeHeld;
          this.respawn(p);
          crewOnRespawn(this, p);
          crewCarOnRespawn(this, p);
          if (playerControlled) {
            p.triggerHeld = held;
            p.meleeHeld = meleeHeld;
          }
        } else {
          p.triggerHeld = !!input?.fire;
          p.throwAction = null;
          p.triggerPressed = false;
          p.meleeHeld = !!input?.melee;
          continue;
        }
      }
      p.suppression = Math.max(0, p.suppression - suppressionRules.recoveryPerTick);
      const crewed = crewTank(this, p);
      let override = closeCommand(this, p, input) ?? sceneCommand(this, p, input);
      if (override) p.command = override;
      else if (crewed && !this.humanPlayerIds.includes(p.id)) p.command = lullCommand(this, p, tankBotCommand(this, p, crewed));
      else if (playerControlled) {
        // A missing update leaves the seat idle and preserves its last view and stance.
        p.command = input ?? {
          ...idle(),
          yaw: p.yaw,
          pitch: p.pitch,
          crouch: p.crouched,
          prone: p.prone,
          firstPerson: p.command.firstPerson,
        };
      }
      // An override that returns nothing leaves that soldier to its bot.
      else if (this.mission && (override = playScripted(this, p))) p.command = override;
      else if (this.commandOverride && (override = this.commandOverride(this, p))) p.command = override;
      else if ((override = this.decided.get(p.id))) p.command = override;
      else if (!this.scheduler.thinksOn(this.tick, p.id, this.botThinkStride) || this.scheduler.crowded(this.tick, p.id))
        // Bandaging and dressing (src/downed.ts) hold Interact, so it carries too.
        p.command = {
          ...carryCommand(p.command, !(p.path.length === 1 && dist(p, p.path[0]) <= 0.6)),
          ...(p.tending || busyHands(p) ? { interact: p.command.interact } : {}),
        };
      else {
        p.command = botCommand(this, p);
        this.scheduler.thoughtOn(this.tick, p.id);
      }
      const c = p.command;
      if (this.mission ? carryPlayer(this, p, c) : flyGunner(this, p, c)) continue;
      // No sights to the eye through a gas mask's eyepieces. A tank's main
      // gun is laid from inside the hull and fired by the right button, so a
      // masked commander can still fire it.
      if (maskBlocksAim(p) && p.tank === undefined) c.aim = false;
      ironCommand(p, c);
      bothHandsCommand(this, p, c);
      if (this.mission) raiderCommand(this, p, c);
      // Swimming the canal: no weapon up, no stance but upright, no sprint.
      if (swimming(this.map, p)) {
        c.fire = c.aim = c.sprint = c.crouch = c.prone = c.grenade = c.mantle = false;
        c.reload = false;
      }
      if (!playerControlled && !closing) {
        evadeFlame(this, p);
        mindTheWagons(this, p, c);
        mindTheFire(this, p, c);
      }
      const interactPressed = !!c.interact && !p.commandInteractHeld;
      p.commandInteractHeld = !!c.interact;
      // Down: crawl and pistol only; held Interact gives up. On your feet,
      // held Interact beside a downed comrade drags or bandages them, and
      // otherwise dresses a light wound of your own.
      let rescuing = false;
      // Half-buried by a close burst: dig with Interact; a mate's Interact pulls him out.
      if (!p.downed && restrainBuried(this, p, c, interactPressed)) rescuing = true;
      else if (!p.downed && interactPressed && digOutMate(this, p)) rescuing = true;
      if (this.mission && p.downed) riseAlone(this, p, c);
      if (p.downed) {
        if (restrainDowned(this, p, c)) {
          this.finishDowned(p, "gaveUp");
          continue;
        }
        // Wounded in the canal, a soldier in full kit goes under.
        if (swimming(this.map, p)) {
          this.finishDowned(p, "bled");
          continue;
        }
        // On a stretcher: carried, nothing else.
        if (carried(this, p)) {
          c.x = c.z = 0;
          c.fire = c.aim = c.reload = false;
        }
        rescuing = true;
      } else if (updateTending(this, p, c)) rescuing = true;
      else if (this.mission && workGoal(this, p, c)) rescuing = true;
      else if (handWork(this, p, c)) rescuing = true;
      // Dropping the empty kit consumes this press, even beside another interactable.
      const droppedFlame = interactPressed && !rescuing && canDropEmptyFlame(this, p);
      if (droppedFlame) dropFlame(this, p);
      const interact = interactPressed && !droppedFlame && !rescuing;
      const bikeAction = sidecarInteraction(this, p, interact);
      const ride = rideOf(this, p);
      if (ride && operateSidecar(this, p, ride.bike, ride.seat, c)) continue;
      const tankAction = !bikeAction && tankInteraction(this, p, interact);
      const tank = crewTank(this, p);
      if (tank) {
        operateTank(this, p, tank, c);
        continue;
      }
      const gunAction = placeBag(this, p, c) || emplacementCommand(this, p, c, interact && !tankAction && !bikeAction);
      const gun = mountedGun(this, p);
      if (gun) {
        if (gun.mortar) operateMortar(this, p, gun, c);
        else operateGun(this, p, gun, c);
        continue;
      }
      if (interact && !gunAction && !tankAction && !bikeAction && !pickupFlame(this, p)) pickUpWeapon(this, p);
      if (!rescuing && !updateWireCutting(this, p, c) && !(!canDress(this, p) && updateRepair(this, p, c))) updateDressing(this, p, c);
      const switched = c.equip ? switchWeapon(p, c.equip, this.tick) : false;
      if (switched) this.emit({ type: "weaponAction", actor: p.id, action: "holster", weaponId: p.weaponChange?.fromId });
      if (p.weaponChange && this.tick === p.weaponChange.tick + switchRules.lowerTicks)
        this.emit({ type: "weaponAction", actor: p.id, action: "draw", weaponId: p.weaponId });
      // One whose page sent nothing for the half step didn't walk it, there or here.
      this.dt = this.stepTicks === 0.5 && playerControlled && !this.waited.has(p.id) ? 0.5 : 1;
      this.weaponStep(p, c, playerControlled, !droppedFlame && !switched);
      if (c.whistle) pressWhistle(this, p, c);
      if (c.valour && spendValour(this, p)) continue;
      fieldWork(this, p, c, playerControlled);
      if (c.veterans) callVeterans(this, p, c.veterans);
      if (c.nameSeed !== undefined && playerControlled) takeName(this, p, c.nameSeed);
      if (c.order) giveOrder(this, p);
      if (c.kick) startKick(this, p);
      if (c.melee && !p.meleeHeld) startMelee(this, p, c);
      p.meleeHeld = !!c.melee;
      const meleeSpeed = meleeMovement(this, p, c);
      if (c.artillery) requestArtillery(this, p, c.artillery);
      else if (c.gasStrike) requestGasStrike(this, p, c.gasStrike);
      if (c.flare) requestFlare(this, p, c.flare);
      this.lookStep(p, c);
      if (p.throwAction && this.tick >= p.throwUntil) p.throwAction = null;
      if (p.throwAction && !p.throwAction.released && this.tick >= p.throwAction.releaseTick) {
        const action = p.throwAction;
        action.released = true;
        if (!p.mantle && !p.melee && !p.reloadAt && this.tick >= p.staggerUntil) this.throwGrenade(p, action.smoke);
        else {
          p.throwAction = null;
          p.throwUntil = this.tick;
        }
      }
      if (
        c.grenade &&
        rifleGrenadeReady(p, c) &&
        !p.mantle &&
        !p.melee &&
        !p.throwAction &&
        this.tick >= p.staggerUntil &&
        !p.reloadAt &&
        this.tick >= p.nextGrenade &&
        this.tick >= p.nextShot
      )
        launchRifleGrenade(this, p);
      else if (
        (c.grenade || c.smoke) &&
        !(c.grenade && rifleGrenadeReady(p, c)) &&
        !p.mantle &&
        !p.melee &&
        this.tick >= p.staggerUntil &&
        !p.reloadAt &&
        (c.smoke ? p.smokes > 0 : p.grenades > 0) &&
        this.tick >= p.nextGrenade
      ) {
        if (this.humanPlayerIds.includes(p.id)) {
          p.throwAction = { startTick: this.tick, releaseTick: this.tick + 6, smoke: !!c.smoke, released: false };
          p.throwUntil = this.tick + 21;
          p.nextGrenade = this.tick + 30;
          p.protectedUntil = 0;
        } else this.throwGrenade(p, !!c.smoke, c.throwSpeed);
      }
      // The pillion's feet stay on the machine (src/sidecar.ts seats him each tick).
      // Nor do those of a man up behind a friend on his horse (src/missions/pillion.ts).
      if (!ride && p.behind === undefined && !rideSlide(this, p, c)) this.bodyStep(p, c, meleeSpeed);
      this.magazineStep(p, c);
    }
    this.dt = 1;
    this.decided.clear();
    if (!closing) {
      advanceStretchers(this, (p) => this.evacuate(p));
      advanceDowned(this, (p, fate) => this.finishDowned(p, fate));
      advanceAidPosts(this);
      updateAmmoBoxes(this);
    }
    for (const p of this.players) {
      const action = reloadCue(p, this.tick);
      if (action) this.emit({ type: "weaponAction", actor: p.id, action, weaponId: p.weaponId });
    }
    for (const p of this.players) advancePeriscope(this, p);
    advanceKicks(this);
    stepSpies(this);
    advanceMelee(this, (target, amount, source, team, kind) =>
      this.damage(target, amount, source, team, {
        kind: "melee",
        weapon:
          kind === "charge"
            ? "Bayonet charge"
            : kind === "takedown"
              ? "Trench knife"
              : kind === "bayonet"
                ? "Bayonet"
                : kind === "club"
                  ? trenchClub
                  : "Rifle butt",
        from: this.attackOrigin(source),
      }),
    );
    for (const p of this.players) if (this.readyToFire(p)) this.fire(p, undefined, playerIds.includes(p.id));
    for (const gun of this.emplacements.values()) {
      if (gun.operator === undefined || gun.mortar) continue;
      const p = this.players[gun.operator];
      if (isFieldGun(gun)) {
        if (
          p.hp > 0 &&
          !p.downed &&
          p.command.fire &&
          gun.ammo > 0 &&
          !gun.reloadAt &&
          this.tick >= gun.nextShot &&
          this.tick >= p.staggerUntil
        )
          fireFieldGun(this, p, gun);
        continue;
      }
      if (
        p.hp > 0 &&
        p.command.fire &&
        gun.ammo > 0 &&
        !gun.reloadAt &&
        this.tick >= gun.nextShot &&
        this.tick >= p.staggerUntil &&
        barrelReady(gun.barrel)
      )
        this.fire(p, gun, playerIds.includes(p.id));
    }
    advanceFlames(this, (p, n, source, team) =>
      this.damage(p, n, source, team, { kind: "burn", weapon: "Flamethrower burn", from: p.burnFrom }),
    );
    advanceWeaponDrops(this);
    this.advanceProjectiles();
    this.advanceGrenades();
    if (closing) return advanceClose(this);
    advanceBoundary(this);
    advanceGas(this, (p, n, source, team, weapon) => this.damage(p, n, source, team, { kind: "gas", weapon }));
    advanceZeroHour(this);
    advanceOpeningShelling(this);
    advanceArtillery(this);
    advanceFlares(this);
    advanceMine(this);
    advanceMoment(this);
    advanceFlagJobs(this);
    advanceCtf(this);
    for (const s of this.scoring !== "eliminations" && this.scoring !== "ctf" && !sceneHolds(this) ? this.sectors : []) {
      // Attack and defend: a flag outside the open phase is locked.
      if (!objectiveOpen(this, s) || ringShut(this, this.sectors.indexOf(s)) || (this.orders && !orderCaptures(this))) {
        s.contested = false;
        continue;
      }
      // Attack and defend keeps its tuned, headcount-blind capture timing.
      const crowd = (on: Soldier[], team: Team) => {
        const n = on.filter((p) => p.team === team).length;
        return this.offensive || this.orders?.kind === "defend" ? Math.min(1, n) : n;
      };
      const occupants = this.players.filter((p) =>
          this.scoring === "domination" ? flagOccupant(this, p, s) : standing(p) && !p.mantle && !p.aloft && !p.coat && dist(p, s) <= 8,
        ),
        was = s.contested,
        owner = s.owner;
      const team = capture(
        s,
        crowd(occupants, "blue"),
        crowd(occupants, "red"),
        this.hold ? holdRules.captureTicks : this.scoring === "domination" ? (this.map.captureTicks ?? dominationRules.captureTicks) : 300,
      );
      if (this.scoring === "domination" && owner && !s.owner)
        this.emit({
          type: "neutralized",
          sector: s.id,
          previous: owner,
          team: owner === "blue" ? "red" : "blue",
        });
      if (s.contested && !was) this.emit({ type: "contested", sector: s.id });
      if (team) {
        for (const p of occupants)
          if (p.team === team) {
            p.captures++;
            earnValour(this, p.id, "capture");
          }
        this.emit({ type: "capture", sector: s.id, team });
      }
    }
    advanceReports(this);
    if (this.scoring === "sectors" && this.tick % 150 === 0) {
      for (const s of this.sectors) if (s.owner) this.scores[s.owner]++;
      this.emit({ type: "score" });
    }
    if (this.scoring === "domination" && !this.offensive && !this.orders && this.tick % dominationRules.scoreInterval === 0) {
      const held = { blue: 0, red: 0 };
      for (const s of this.sectors)
        if (s.owner && !s.contested) {
          this.scores[s.owner] = Math.min(this.scoreLimit ?? Infinity, this.scores[s.owner] + 1);
          held[s.owner]++;
        }
      this.emit({ type: "score", points: { ...this.scores }, held });
    }
    advanceCounterattack(this);
    const decided =
      advanceOffensive(this) ?? advanceHold(this) ?? advanceOrders(this) ?? advanceMission(this) ?? advanceReinforcements(this);
    advanceScenes(this);
    if (!decided) advanceJob(this);
    if (
      decided ||
      this.tick >= this.duration ||
      (this.scoreLimit !== null && Math.max(this.scores.blue, this.scores.red) >= this.scoreLimit)
    ) {
      decideBattle(this, decided);
    }
  }
  // Sights, trigger, recoil and stance: the first part of a soldier's step.
  private weaponStep(p: Soldier, c: Command, playerControlled: boolean, trigger = true) {
    updateAimMotion(p, this.tick);
    p.triggerPressed =
      trigger && c.fire && (!p.triggerHeld || (automaticWeapon(p.weapon) && playerControlled) || p.weapon === "flamethrower");
    p.triggerHeld = c.fire;
    recoverRecoil(p, this.dt);
    if (p.melee) c.crouch = p.crouched;
    if (playerControlled) {
      const dash = updateDash(this, p, c);
      if (dash) this.emit({ type: "dash", actor: p.id, kind: dash, at: { x: p.x, y: p.y, z: p.z } });
    }
    updateCrouch(this, p, c);
    // Going down or getting up, the rifle can't be brought to bear.
    if (changingStance(p, this.tick)) p.triggerPressed = false;
  }
  private lookStep(p: Soldier, c: Command) {
    if (!c.fire || p.reloadAt || p.mantle || p.ammo <= 0 || this.tick < p.throwUntil) p.aimBloom = Math.max(0, p.aimBloom - this.dt / 18);
    p.yaw = c.yaw;
    p.pitch = clamp(c.pitch, -1.1, 1.1);
  }
  // Jumps, climbs, the stride and the ground under it.
  private bodyStep(p: Soldier, c: Command, meleeSpeed?: number) {
    if (canJump(this, p, c)) {
      if (!this.startMantle(p, c) && !armoured(p)) this.startHop(p);
    }
    if (p.mantle) {
      const m = p.mantle;
      if (mantleStep(this, p, c)) {
        this.emit({
          type: "mantle",
          actor: p.id,
          phase: "end",
          from: m.from,
          to: m.to,
        });
      }
      return;
    }
    if (!this.walkHeld.has(p.id)) {
      advanceSoldierStride(this, p, c, meleeSpeed);
      keepClearOfTanks(this, p);
      keepClearOfSidecars(this, p);
    }
    const ground = supportHeight(p.x, p.z, this.map, p.y + 0.23, 0.45);
    if (p.hop) this.advanceHop(p);
    else {
      if (!p.fall && p.y - ground > 0.23) this.startFall(p);
      if (p.fall) this.advanceFall(p);
      else p.y = ground;
    }
    // Under an airship's decks there is only sky.
    if (this.map.sky && p.y < this.map.sky.fallLimit) this.damage(p, p.hp, -1, null, { kind: "fall", weapon: "Fell from the airship" });
  }
  // Reloads finished and begun, and the sounds of the bolt.
  private magazineStep(p: Soldier, c: Command) {
    const profile = weaponProfile(p);
    const oneByOne = !!equippedStats(p)?.shellByShell;
    // The trigger breaks off a shell-by-shell reload.
    if (oneByOne && p.reloadAt && p.triggerPressed && p.ammo > 0) p.reloadAt = 0;
    if (p.reloadAt && this.tick >= p.reloadAt) {
      const n = Math.min(oneByOne ? 1 : Infinity, profile.magazine - p.ammo, p.reserve);
      p.ammo += n;
      p.reserve -= n;
      p.reloadAt = oneByOne && p.ammo < profile.magazine && p.reserve > 0 ? this.tick + profile.reloadTicks : 0;
    }
    if (
      (c.reload || (p.triggerPressed && p.ammo === 0)) &&
      this.tick >= p.throwUntil &&
      !p.melee &&
      this.tick >= p.staggerUntil &&
      !p.mantle &&
      !p.reloadAt &&
      p.ammo < profile.magazine &&
      p.reserve > 0
    ) {
      p.reloadAt =
        this.tick +
        profile.reloadTicks +
        (switchPose(p, this.tick).active ? Math.max(0, p.weaponChange!.tick + switchRules.readyTicks - this.tick) : 0);
      this.emit({ type: "reload", actor: p.id });
    }
    if (!p.melee) {
      const action = serviceRifleAction(p, this.tick);
      if (action)
        this.emit({
          type: "weaponAction",
          actor: p.id,
          action: action === "clip" && weaponDesign(p)?.reload === "tube" ? "cartridges" : action,
          weaponId: p.weaponId,
        });
    }
  }
  private readyToFire(p: Soldier) {
    return (
      p.hp > 0 &&
      !p.melee &&
      this.tick >= p.staggerUntil &&
      !p.mantle &&
      this.tick >= p.throwUntil &&
      p.triggerPressed &&
      !p.reloadAt &&
      p.ammo > 0 &&
      this.tick >= p.nextShot &&
      (!canOverheat(p.weapon) || barrelReady(p.barrel))
    );
  }
  startHop(p: Soldier) {
    if (!startHop(this, p)) return;
    this.emit({
      type: "hop",
      actor: p.id,
      phase: "start",
      at: { x: p.x, y: p.y, z: p.z },
    });
  }
  advanceHop(p: Soldier) {
    if (hopStep(this, p)) this.emit({ type: "hop", actor: p.id, phase: "land", at: { x: p.x, y: p.y, z: p.z } });
  }
  startFall(p: Soldier) {
    p.fall = { startTick: this.tick, velocity: 0 };
    this.emit({
      type: "fall",
      actor: p.id,
      phase: "start",
      at: { x: p.x, y: p.y, z: p.z },
    });
  }
  advanceFall(p: Soldier) {
    if (fallStep(this, p)) this.emit({ type: "fall", actor: p.id, phase: "land", at: { x: p.x, y: p.y, z: p.z } });
  }
  startMantle(p: Soldier, c: Command): boolean {
    if (!startClimb(this, p, c)) return false;
    const m = p.mantle!;
    this.emit({
      type: "mantle",
      actor: p.id,
      phase: "start",
      from: m.from,
      to: m.to,
    });
    return true;
  }
  fire(p: Soldier, gun?: Emplacement, playerControlled = p.id === 0 || this.humanPlayerIds.includes(p.id)) {
    return fire(this, p, gun, playerControlled);
  }
  playerCamera(p: Soldier, yaw: number, pitch: number) {
    return playerCamera(this, p, yaw, pitch);
  }
  sightsRestOn(p: Soldier, from: V3, dir: V3, reach: number) {
    return sightsRestOn(this, p, from, dir, reach);
  }
  advanceProjectiles() {
    return advanceProjectiles(this);
  }
  attackOrigin(source: number) {
    return attackOrigin(this, source);
  }
  damage(victim: Soldier, amount: number, source: number, team: Team | null, details?: DamageDetails) {
    const result = damage(this, victim, amount, source, team, details);
    markSniperHit(this, victim, source, details);
    return result;
  }
  projectileDamage(shot: Projectile, at: V3, victim: Soldier) {
    return projectileDamage(this, shot, at, victim);
  }
  impact(shot: Projectile, at: V3, victim?: Soldier, from = at) {
    return impact(this, shot, at, victim, from);
  }
  // Sweep the center and six points on the grenade shell, including during release.
  grenadeSweep(from: V3, to: V3) {
    return grenadeSweep(this, from, to);
  }
  throwGrenade(p: Soldier, smoke = false, botSpeed?: number) {
    return throwGrenade(this, p, smoke, botSpeed);
  }
  advanceGrenades() {
    return advanceGrenades(this);
  }
  explodeGrenade(grenade: Grenade) {
    return explodeGrenade(this, grenade);
  }
  explode(at: V3, actor: number, team: Team | null, profile: ExplosionProfile) {
    return explode(this, at, actor, team, profile);
  }
  // Falling kit floors and roofs hurt whoever is still beneath them when the
  // warning ends, and toppling walls whoever is where they land
  // (src/kit-fall.ts); the collapse itself never kills outright.
  structuralFailure(change: DestructionChange) {
    return structuralFailure(this, change);
  }
  // Craters carved this tick that settle next tick.
  settling: { actor: number; settle: () => DestructionChange | null }[] = [];
  // Inside a tick: a blast set off from outside one (tools, tests) settles at once.
  stepping = false;
  applyDestruction(actor: number, change: DestructionChange) {
    return applyDestruction(this, actor, change);
  }
}
