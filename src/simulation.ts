import { advanceSwingBridges } from "./swing-bridge";
import { swimming } from "./swimming";
import { forwardDeployment } from "./deployment";
import { frontSpawn } from "./spawn-front";
import { fireFieldGun, isFieldGun, placeFieldGuns, rayShields } from "./field-guns";
import {
  advanceEmplacements,
  checkEmplacementSupport,
  damageEmplacements,
  dismount,
  emplacementCommand,
  emplacementView,
  mountedGun,
  operateGun,
  type Emplacement,
} from "./emplacements";
import { damageAt, soldierHealth, type HitZone } from "./weapon-stats";
import { rememberWound, reportDeath, type DamageDetails, type Wound } from "./combat-history";
import { recordHit } from "./hit-reaction";
import { advanceStretchers, carried, createStretchers, type StretcherState } from "./stretcher";
import { advanceDowned, putDown, restrainDowned, updateDressing, updateTending, woundsInstead, type DownedFate } from "./downed";
import { battlePerformance } from "./battle-performance";
import { advanceBoundary } from "./boundary";
import { advanceFires, createFires, fireRules, igniteFromChange, type FireState } from "./timber-fire";
import { advanceGas, createGasState, requestGasStrike, resetGas, type GasState } from "./gas";
import { reactToThreat } from "./combat-reaction";
import { weaponDesign } from "./weapon-design";
import { reloadCue, switchPose, switchRules, updateAimMotion } from "./weapon-handling";
import { freshArtilleryAudit } from "./artillery-audit";
import { advanceMortars, createMortarState, mortarMap, operateMortar, type MortarState } from "./mortar";
import { supportsRain } from "./weather";
import {
  advanceTanks,
  bulletOnTank,
  createTanks,
  crewOnRespawn,
  crewTank,
  explosionOnTanks,
  keepClearOfTanks,
  leave as leaveTank,
  operateTank,
  rayTanks,
  tankBotCommand,
  tankInteraction,
  type TankState,
} from "./tanks";
import {
  advanceSidecars,
  bulletOnSidecar,
  createSidecars,
  explosionOnSidecars,
  keepClearOfSidecars,
  operateSidecar,
  raySidecars,
  rideOf,
  sidecarInteraction,
  type SidecarState,
} from "./sidecar";
import { advanceArmoury, createArmoury, layOutArmoury, type ArmouryState } from "./map-armoury";
import { createWeaponDrops, dropOnDeath, advanceWeaponDrops, pickUpWeapon, wakeWeaponDrops, type WeaponDropState } from "./weapon-drops";
import {
  createFlames,
  pickupFlame,
  canDropEmptyFlame,
  dropFlame,
  advanceFlames,
  fireFlame,
  evadeFlame,
  type FlameState,
} from "./flamethrower";
import { grenadeLook } from "./grenade-look";
import { advancePeriscope, breakMirror, mirrorOnPath, periscopeEye, periscopeLift, periscopeRaised, periscopeRules } from "./periscope";
import { equipLoadout, kitFor, lightMachineGuns, loadoutIds, switchWeapon, factionFor, rosterLoadout, type Loadout } from "./loadouts";
import { kitIssued, scopedAtPerches } from "./issued-kits";
import { villageSpawn, usesVillageTactics } from "./village-tactics";
import { BotScheduler } from "./ai/scheduler";
import { advancePicture, createPicture, observePicture, type Picture } from "./ai/picture";
import { observeMorale } from "./ai/morale";
import { startMelee, cancelMelee, meleeMovement, advanceMelee } from "./melee";
import { freshAwareness } from "./awareness";
import {
  stanceDrop,
  eyeHeightOf,
  cameraHeightOf,
  hitCentres,
  hitRadius,
  changingStance,
  proneRules,
  updateCrouch,
  crouchRules,
} from "./crouch";
import { smokeRules, type SmokeCloud } from "./smoke";
import { burstRadius, type Burst } from "./night";
import { advanceFlares, createFlareState, requestFlare } from "./flares";
import { weaponAim, recoverRecoil, kickRecoil } from "./recoil";
import { addShotHeat, barrelReady, canOverheat, coolBarrel } from "./weapon-heat";
import { hipFireOffset, maskBlocksAim } from "./hip-fire";
import { lmgBrace } from "./lmg-handling";
import { firstPersonView, viewMuzzle } from "./player-view";
import { suppressNearMiss, suppressionRules } from "./suppression";
import { createAssaultState, advanceAssaults } from "./assault";
import { createArtilleryState, requestArtillery, advanceArtillery, artilleryRules } from "./artillery";
import { advanceZeroHour, createZeroHour } from "./zero-hour";
import { advanceOpeningShelling, createOpeningShelling } from "./opening-shelling";
import { insideCrushZone, kitCrushZone, kitFall } from "./kit-fall";
import { dist, industrialMap, groundHeight, supportHeight, bodyBlocked, type Box, type MapDefinition, trenchGround } from "./map";
import {
  runtimeMap,
  deformExplosion,
  destructibles,
  damageVegetation,
  advanceStructuralFailures,
  grenadeExplosionProfile,
  type DestructionChange,
  type ExplosionProfile,
} from "./destruction";
import { serviceRifleAction, rosterWeapon, weaponProfiles, weaponProfile, equippedStats, weaponMount } from "./weapons";
import { dominationRules, dominationScoreLimit, flagOccupant } from "./domination";
import { advanceCtf, createCtf, ctfCommand, ctfRules, type CtfState } from "./ctf";
import {
  advanceOffensive,
  createOffensive,
  objectiveOpen,
  offensiveDuration,
  respawnTicks,
  teamSpawn,
  type OffensiveState,
} from "./offensive";
import {
  advanceReinforcements,
  createReinforcements,
  reinforcementsLeft,
  takeReinforcement,
  type ReinforcementState,
} from "./reinforcements";
import type { HitHistory, HitPose } from "./lag-compensation";
import { advanceTactics, createTactics, observeTactics, type Tactics } from "./squads";
import { advanceCharges, createChargeState, observeCharges, blowWhistle, type ChargeState } from "./charge";
import { clamp, raySphere, type V3, type Vec } from "./engine/vec";
import { type Command, idle } from "./command";
import type { BotSettings, CollisionWorld, Difficulty, Event, Grenade, Projectile, Sector, Soldier, Team } from "./sim-types";
import { advanceSoldierStride, canJump, fallStep, hopStep, mantleStep, sightLine, startClimb, startHop } from "./movement";
import {
  advanceNavigation,
  carryClosestMemo,
  invalidateNavigationSegments,
  navigation,
  navigationChangeBounds,
  navigationChecksPerTick,
  navigationSegments,
  navigationSegmentTouches,
  navigationWork,
} from "./navigation";
import { WorldCollision } from "./collision-world";
import { botCommand, carryCommand, largeBattleTeamSize } from "./bot-brain";
import { botSettingsFor, botSightReach, suppressionReach } from "./bot-settings";
import {
  capture,
  collapseDamage,
  collapseRepeatTicks,
  grenadeBlastRadius,
  grenadeFuseTicks,
  grenadeGravity,
  grenadeRadius,
  grenadeSpeed,
  minThrowSpeed,
  projectileRange,
  resolveTeamSize,
  rifleHeight,
  smokeSpeed,
  spentRound,
  timberPassage,
  timberPassDamage,
} from "./combat-rules";
import { mapTraits } from "./map-traits";
import type { AiHooks } from "./ai/world";
import { gameAiHooks } from "./ai-hooks";

const aiHooks = new WeakMap<Game, AiHooks>();
const localPlayerIds = [0] as const;
const crushedAt = new WeakMap<Soldier, number>();
type EventInput = Event extends infer E ? (E extends Event ? Omit<E, "id" | "tick"> : never) : never;
// A team's flags from its own spawn outward. Aboard the airship each side's
// soldiers start on flags in this order, so the team at the other end is
// sent soldier for soldier to the same places, turned about.
function nearestFlags(map: MapDefinition, team: Team) {
  const s = map.spawn[team];
  return map.sectors
    .map((f, i) => ({ i, d: dist(f, s) }))
    .sort((a, b) => a.d - b.d || a.i - b.i)
    .map((f) => f.i);
}
// Where a round struck a prone soldier, by how far along the body it landed.
function proneZone(victim: Soldier, at: V3, side: number): HitZone {
  const ahead = (at.x - victim.x) * Math.sin(victim.yaw) - (at.z - victim.z) * Math.cos(victim.yaw);
  if (ahead >= 0.14) return "head";
  if (ahead >= -0.4) return side > 0.24 ? "arms" : "chest";
  return ahead >= -0.8 ? "stomach" : "legs";
}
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
  phase: "playing" | "ended" = "playing";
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
  // Co-op only: where soldiers stood each tick, and how many ticks behind the
  // server each player's screen is (src/lag-compensation.ts).
  hitHistory?: HitHistory;
  viewLag = new Map<number, number>();
  // Co-op only: players whose input for this tick hasn't arrived, who take no
  // step until it does (src/coop/room.ts).
  walkHeld = new Set<number>();
  grenades: Grenade[] = [];
  artillery = createArtilleryState();
  flares = createFlareState();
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
  readonly map: MapDefinition;
  readonly scoring: "sectors" | "eliminations" | "domination" | "ctf";
  readonly scoreLimit: number | null;
  private grenadeCollision: WorldCollision;
  botSettings: BotSettings;
  // A side given its own difficulty (options.sideDifficulty) reads its skill
  // settings from here; unset, both sides share botSettings as before.
  sideSettings?: Partial<Record<Team, BotSettings>>;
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
  // Capture the flag's flags, drop points and bot orders (src/ctf.ts).
  ctf?: CtfState;
  // The final phase's team respawn pools; see reinforcements.ts.
  reinforcements: ReinforcementState;
  // Attack and defend's phases and clock (src/offensive.ts).
  offensive?: OffensiveState;
  wounds: boolean;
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
      // The side the first players (the human seats) fight for; blue by default.
      humanTeam?: Team;
      // Soldiers (by id) put on a given side whatever humanTeam says: co-op
      // squads split between the two sides (CoopSetup.versus). Each side
      // still gets teamSize soldiers; the rest fill in by id.
      humanSides?: Partial<Record<number, Team>>;
      // Ticks the match holds at the start, everyone in place, while the match
      // intro plays (src/match-intro.ts). A zero hour opening holds anyway.
      standTo?: number;
      // End at the given duration even in attack and defend, whose own clock
      // normally sets the match length: the short rounds of local co-op tests.
      capDuration?: boolean;
      // A difficulty for one side or both, over the shared one: the ladder
      // matches of tools/difficulty-ladder.ts. Reaction, aim, grenades, squad
      // memory, overwatch and hearing follow the side; the rest stay shared.
      sideDifficulty?: Partial<Record<Team, Difficulty>>;
    } = {},
  ) {
    this.wounds = options.wounds ?? true;
    this.rain = !!options.rain && supportsRain(options.map ?? industrialMap);
    this.humanPlayerIds = [...(options.humanPlayerIds ?? [0])];
    this.map = runtimeMap(options.map ?? industrialMap);
    this.tanks = createTanks(
      this,
      !!options.tanks,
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
    // Capture the flag sends its own raiding parties (src/ctf.ts).
    this.assaults.enabled = (options.assaults ?? true) && trenchGround(this.map) && this.map.scoring !== "ctf";
    this.collision.setMap?.(this.map);
    this.grenadeCollision = new WorldCollision(this.map);
    placeFieldGuns(this, (a, b) => this.grenadeCollision.ray(a, b));
    this.scoring = this.map.scoring ?? "sectors";
    this.scoreLimit =
      this.scoring === "ctf"
        ? (this.map.ctfCaptureLimit ?? ctfRules.captureLimit)
        : this.scoring === "domination" && !mapTraits(this.map).practice && !this.map.offensive
          ? dominationScoreLimit(this.map.sectors.length)
          : null;
    this.ctf = createCtf(this.map);
    layOutArmoury(this);
    this.botSettings = {
      ...botSettingsFor(this.map, botSettings?.difficulty),
      ...botSettings,
    };
    if (options.sideDifficulty) {
      this.sideSettings = {};
      for (const team of ["blue", "red"] as const) {
        const level = options.sideDifficulty?.[team];
        if (level)
          this.sideSettings[team] = {
            ...botSettingsFor(this.map, level ?? this.botSettings.difficulty),
            ...botSettings,
            difficulty: level,
          };
      }
    }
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
    this.offensive = createOffensive(this.map, this.sectors);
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
        : duration;
    const first: Team = options.humanTeam ?? "blue",
      second: Team = first === "blue" ? "red" : "blue";
    const fixedSides = options.humanSides ?? {},
      places = { [first]: this.teamSize, [second]: this.teamSize } as Record<Team, number>;
    for (const side of Object.values(fixedSides)) if (side) places[side]--;
    const filled: Record<Team, number> = { blue: 0, red: 0 };
    for (let i = 0; i < (bots ? this.teamSize * 2 : 1); i++) {
      const fixed = fixedSides[i];
      const team: Team = fixed ?? (places[first] > 0 ? first : second);
      if (!fixed) places[team]--;
      // A soldier's place in his side's roster: 0..teamSize-1.
      const place = filled[team]++ % this.teamSize;
      this.players.push({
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
      });
      this.respawn(this.players[i]);
    }
    this.tactics = createTactics(this);
    this.picture = createPicture(this);
    this.reinforcements = createReinforcements(this);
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
  private shiftClocks(ticks: number) {
    if (this.duration !== Number.MAX_SAFE_INTEGER) this.duration += ticks;
    if (this.offensive) this.offensive.deadline += ticks;
    for (const team of ["blue", "red"] as const) {
      this.artillery.readyAt[team] += ticks;
      this.assaults.readyAt[team] += ticks;
    }
    this.artillery.ambient.nextAt += ticks;
    for (const p of this.players) p.protectedUntil += ticks;
  }
  /** Ends the stand to early: the match starts `left` ticks from now. */
  shortenStandTo(left: number) {
    const cut = this.standTo - Math.max(this.tick, 0) - Math.max(0, Math.round(left));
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
      sequence: this.sequence,
      seed: this.seed,
      tactics: this.tactics,
      ctf: this.ctf,
      reinforcements: this.reinforcements,
      offensive: this.offensive,
      world: this.map.destruction,
    });
  }
  // The skill settings a soldier of this side fights with.
  settingsOf(team: Team): BotSettings {
    return this.sideSettings?.[team] ?? this.botSettings;
  }
  emit(e: EventInput) {
    this.events.push({ ...e, id: ++this.sequence, tick: this.tick } as Event);
    // Bursts throw the weapons lying near them (src/weapon-drops.ts).
    if ((e.type === "grenadeExplosion" || e.type === "artilleryImpact") && this.weaponDrops.list.length)
      wakeWeaponDrops(this, e.at, e.radius * 1.25, e.type === "artilleryImpact" ? 7 : 5);
  }
  selectLoadout(p: Soldier, loadout: Loadout) {
    // The server's check too: a co-op page may only ask for a kit its army issues here.
    if (!loadoutIds.includes(loadout) || !kitIssued(this.map, p.faction ?? factionFor(this.map, p.team), loadout, this.tanks.enabled))
      return;
    p.pendingLoadout = loadout;
    if (this.tick === 0) equipLoadout(p, loadout, kitFor(this.map));
  }
  respawn(p: Soldier) {
    dismount(this, p, false);
    // A mortar left behind is lost with its bombs; the new life carries a fresh one.
    const left = this.emplacements.get(p.id);
    if (left?.mortar) {
      const operator = left.operator === undefined ? undefined : this.players[left.operator];
      if (operator) dismount(this, operator, false);
      this.emplacements.delete(p.id);
    }
    p.emplacementLost = false;
    p.packedEmplacement = undefined;
    dropFlame(this, p);
    p.burnUntil = 0;
    p.flameThreatUntil = 0;
    const retainedPrimary = p.pendingLoadout === p.loadout && !p.scavenged ? p.inventory?.primary : undefined;
    const legacyWeapon = p.inventory && p.inventory[p.equippedSlot ?? "primary"].kind !== p.weapon ? p.weapon : undefined;
    p.faction = factionFor(this.map, p.team);
    const rostered = rosterLoadout(p.teamIndex, this.teamSize, p.weapon, this.tanks.enabled, mortarMap(this.map));
    equipLoadout(
      p,
      p.pendingLoadout ??
        (this.humanPlayerIds.includes(p.id) ? "rifleman" : rostered === "marksman" && scopedAtPerches(this.map) ? "rifleman" : rostered),
      kitFor(this.map),
    );
    const retainedKind = legacyWeapon ?? (retainedPrimary?.kind !== "flamethrower" ? retainedPrimary?.kind : undefined);
    if (retainedKind && p.inventory && p.loadout !== "emplacement" && p.loadout !== "mortar") {
      p.weapon = retainedKind;
      p.inventory.primary.kind = retainedKind;
      p.weaponId = retainedPrimary?.id ?? p.weaponId;
      p.inventory.primary.id = p.weaponId!;
    }
    const s = teamSpawn(this, p.team);
    if (this.teamSize <= 5 && !this.map.terrain) {
      p.x = s.x + (p.teamIndex - 2) * 1.8;
      p.z = s.z;
    } else {
      const columns = Math.ceil(Math.sqrt(this.teamSize));
      const rows = Math.ceil(this.teamSize / columns);
      p.x = s.x + ((p.teamIndex % columns) - (columns - 1) / 2) * 1.8;
      p.z = s.z + (Math.floor(p.teamIndex / columns) - (rows - 1) / 2) * 1.8;
    }
    const line = frontSpawn(this, p);
    if (line) {
      p.x = line.x;
      p.z = line.z;
    }
    const deployment = line ? null : villageSpawn(this, p);
    if (deployment) {
      p.x = deployment.x;
      p.z = deployment.z;
    }
    const forward = forwardDeployment(this, p);
    if (forward) {
      p.x = forward.x;
      p.z = forward.z;
    }
    if (usesVillageTactics(this.map)) p.villagePlan = null;
    resetGas(p);
    const sky = this.map.sky;
    if (sky) {
      // The airship is the same both ways round, so the team at the other end
      // stands in the same places turned about: soldier for soldier, each
      // starts as far from its stair tower as its opposite number.
      if (p.team === "red") {
        p.x = 2 * s.x - p.x;
        p.z = 2 * s.z - p.z;
      }
      // Off the deck is a long fall: keep every slot inside the spawn area.
      const area = sky.spawnAreas[p.team];
      p.x = clamp(p.x, area.x0 + 0.5, area.x1 - 0.5);
      p.z = clamp(p.z, area.z0 + 0.5, area.z1 - 0.5);
      p.y = supportHeight(p.x, p.z, this.map, (s.y ?? 0) + 0.23, 0.45);
    } else p.y = groundHeight(p.x, p.z, this.map);
    p.yaw = !mapTraits(this.map).testRange ? (p.team === "blue" ? Math.PI / 2 : -Math.PI / 2) : 0;
    p.hp = soldierHealth;
    p.recentDamage = [];
    p.melee = null;
    p.nextMelee = this.tick;
    p.meleeHeld = false;
    p.meleeThreat = null;
    p.staggerAt = -1000;
    p.staggerUntil = 0;
    p.crouched = false;
    p.prone = false;
    p.proneAt = -1000;
    p.groundUntil = 0;
    const profile = weaponProfile(p);
    p.ammo = profile.magazine;
    p.reserve = profile.reserve;
    if (p.inventory) Object.assign(p.inventory[p.equippedSlot ?? "primary"], { ammo: p.ammo, reserve: p.reserve });
    // The mortarman's tube and bombs leave room for one grenade.
    p.grenades = p.loadout === "mortar" ? 1 : 3;
    p.smokes = smokeRules.perSpawn;
    p.botSmokeReadyAt = this.tick + smokeRules.botSpawnDelay;
    p.suppression = 0;
    p.combatReaction = p.combatCover = null;
    p.nextCombatReaction = p.nextCombatCover = this.tick;
    p.lastHit = null;
    p.woundMarks = [];
    p.downed = p.tending = null;
    p.downedThisLife = p.dressed = false;
    p.dressing = 0;
    p.rescueOf = p.rescueDrag = undefined;
    p.carrying = false;
    p.duckUntil = 0;
    p.nextDuck = this.tick;
    p.nextNearMiss = this.tick;
    p.suppressionShelter = null;
    p.assaultId = null;
    p.forwardPost = null;
    p.throwUntil = 0;
    p.throwAction = null;
    p.nextGrenade = this.tick;
    p.reloadAt = 0;
    p.mantle = null;
    p.hop = null;
    p.fall = null;
    p.boundaryWarning = null;
    p.nextHop = this.tick;
    p.landedAt = -1000;
    p.nextMantle = this.tick;
    p.vx = 0;
    p.vz = 0;
    p.nextShot = this.tick;
    p.triggerHeld = p.triggerPressed = false;
    p.awareness = freshAwareness();
    p.aimBloom = 0;
    p.recoilPitch = p.recoilYaw = p.recoilShots = 0;
    p.lastShotAt = -1000;
    p.barrel = { heat: 0, overheated: false };
    p.protectedUntil = this.tick + 60;
    p.path = [];
    p.artilleryEvade = null;
    p.target = -1;
    p.spottedAt = this.tick;
    p.focusUntil = 0;
    p.distractedUntil = 0;
    p.distractedFrom = -1;
    p.mode = "Navigate";
    p.nextThink = this.tick + (p.teamIndex % 30);
    p.command = idle();
    this.emit({ type: "respawn", actor: p.id });
  }
  redeploy(actor = 0): boolean {
    const p = this.players[actor];
    // With the pool spent there is nobody to redeploy as.
    if (this.phase !== "playing" || !p || p.hp <= 0 || !reinforcementsLeft(this, p.team)) return false;
    // Down and bleeding, redeploying is giving up.
    if (p.downed) {
      this.finishDowned(p, "gaveUp");
      return true;
    }
    // Intentional self-death follows the same corpse/action/respawn lifecycle,
    // without awarding anyone a kill or changing domination team scores.
    this.damage(p, p.hp, -1, null, { kind: "redeploy", weapon: "Redeploy" });
    return true;
  }
  // A downed soldier dies of the wound that put them down: the soldier who
  // fired it gets the kill, as if it had killed outright.
  finishDowned(p: Soldier, fate: DownedFate) {
    const d = p.downed;
    if (!d || p.hp <= 0) return;
    this.dyingFate = fate;
    try {
      this.damage(p, p.hp, d.wound.source, d.team, { kind: d.wound.kind, weapon: d.wound.weapon, from: d.wound.from, zone: d.wound.zone });
    } finally {
      this.dyingFate = undefined;
    }
  }
  private dyingFate?: DownedFate;
  // Brought in by stretcher bearers: back in the fight from the aid post at
  // once, without a death or a reinforcement.
  evacuate(p: Soldier) {
    if (!p.downed || p.hp <= 0) return;
    p.downed = null;
    this.respawn(p);
  }
  step(human: Command) {
    // The browser and bot demos have always driven soldier zero through this entry point.
    this.advance(localPlayerIds, (id) => (id === 0 ? human : undefined));
  }
  stepPlayers(commands: ReadonlyMap<number, Command>) {
    this.advance(this.humanPlayerIds, (id) => {
      const command = commands.get(id);
      // Weapon, stance and objective rules can change the command for this tick.
      return command && { ...command };
    });
  }
  private advance(playerIds: readonly number[], commandFor: (id: number) => Command | undefined) {
    this.stepping = true;
    try {
      this.advanceTick(playerIds, commandFor);
    } finally {
      this.stepping = false;
    }
  }
  private advanceTick(playerIds: readonly number[], commandFor: (id: number) => Command | undefined) {
    observeTactics(this, this.events);
    observePicture(this, this.events);
    observeMorale(this, this.events);
    observeCharges(this, this.events);
    this.events = [];
    if (this.phase !== "playing") return;
    this.tick++;
    this.scheduler.begin(this.tick);
    // Last tick's craters settle (src/destruction.ts deformExplosion).
    if (this.settling.length) {
      const start = battlePerformance.begin();
      const settling = this.settling;
      this.settling = [];
      for (const { actor, settle } of settling) {
        const change = settle();
        if (change) this.applyDestruction(actor, change);
      }
      battlePerformance.end("explosionSettle", start);
    }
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
      if (commandFor(id)?.redeploy) this.redeploy(id);
    }
    const failure = advanceStructuralFailures(this.map, this.tick);
    if (failure) this.structuralFailure(failure);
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
    advanceEmplacements(this);
    advanceArmoury(this);
    advanceMortars(this);
    for (const p of this.players) coolBarrel(p.barrel);
    advanceTanks(this);
    advanceSidecars(this);
    advanceNavigation(
      this.map,
      this.players.filter((p) => p.hp > 0),
      this.navigationChecks,
      this.navigationDeadline,
      this.navigationSteps,
      this.navigationRestart,
    );
    this.smokeClouds = this.smokeClouds.filter((s) => {
      if (this.tick < s.expiresAt) return true;
      this.emit({ type: "smokeEnd", cloud: s.id });
      return false;
    });
    advanceAssaults(this);
    advanceTactics(this);
    advancePicture(this);
    advanceCharges(this);
    for (const p of this.players) {
      const playerControlled = playerIds.includes(p.id);
      const input = playerControlled ? commandFor(p.id) : undefined;
      // A kit change counts dead, downed or alive: it waits for the next life
      // (a co-op player picks theirs on the pause menu while they wait).
      if (input?.loadout) this.selectLoadout(p, input.loadout);
      if (p.hp <= 0) {
        if (this.tick >= p.respawnAt && takeReinforcement(this, p)) {
          const held = p.triggerHeld;
          const meleeHeld = p.meleeHeld;
          this.respawn(p);
          crewOnRespawn(this, p);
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
      let override: Command | undefined;
      if (crewed && !this.humanPlayerIds.includes(p.id)) p.command = tankBotCommand(this, p, crewed);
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
      else if (this.commandOverride && (override = this.commandOverride(this, p))) p.command = override;
      else if (!this.scheduler.thinksOn(this.tick, p.id, this.botThinkStride) || this.scheduler.crowded(this.tick, p.id))
        // Bandaging and dressing (src/downed.ts) hold Interact, so it carries too.
        p.command = {
          ...carryCommand(p.command, !(p.path.length === 1 && dist(p, p.path[0]) <= 0.6)),
          ...(p.tending || p.dressing ? { interact: p.command.interact } : {}),
        };
      else {
        p.command = botCommand(this, p);
        this.scheduler.thoughtOn(this.tick, p.id);
      }
      const c = p.command;
      // No sights to the eye through a gas mask's eyepieces. A tank's main
      // gun is laid from inside the hull and fired by the right button, so a
      // masked commander can still fire it.
      if (maskBlocksAim(p) && p.tank === undefined) c.aim = false;
      ctfCommand(this, p, c);
      // Swimming the canal: no weapon up, no stance but upright, no sprint.
      if (swimming(this.map, p)) {
        c.fire = c.aim = c.sprint = c.crouch = c.prone = c.grenade = c.mantle = false;
        c.reload = false;
      }
      if (!playerControlled) evadeFlame(this, p);
      const interactPressed = !!c.interact && !p.commandInteractHeld;
      p.commandInteractHeld = !!c.interact;
      // Down: crawl and pistol only; held Interact gives up. On your feet,
      // held Interact beside a downed comrade drags or bandages them, and
      // otherwise dresses a light wound of your own.
      let rescuing = false;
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
      const gunAction = emplacementCommand(this, p, c, interact && !tankAction && !bikeAction);
      const gun = mountedGun(this, p);
      if (gun) {
        if (gun.mortar) operateMortar(this, p, gun, c);
        else operateGun(this, p, gun, c);
        continue;
      }
      if (interact && !gunAction && !tankAction && !bikeAction && !pickupFlame(this, p)) pickUpWeapon(this, p);
      if (!rescuing) updateDressing(this, p, c);
      const switched = c.equip ? switchWeapon(p, c.equip, this.tick) : false;
      if (switched) this.emit({ type: "weaponAction", actor: p.id, action: "holster", weaponId: p.weaponChange?.fromId });
      if (p.weaponChange && this.tick === p.weaponChange.tick + switchRules.lowerTicks)
        this.emit({ type: "weaponAction", actor: p.id, action: "draw", weaponId: p.weaponId });
      updateAimMotion(p, this.tick);
      p.triggerPressed =
        !droppedFlame &&
        !switched &&
        c.fire &&
        (!p.triggerHeld || (p.weapon === "machineGun" && playerControlled) || p.weapon === "flamethrower");
      p.triggerHeld = c.fire;
      recoverRecoil(p);
      if (p.melee) c.crouch = p.crouched;
      updateCrouch(this, p, c);
      // Going down or getting up, the rifle can't be brought to bear.
      if (changingStance(p, this.tick)) p.triggerPressed = false;
      if (c.whistle) blowWhistle(this, p, c);
      if (c.melee && !p.meleeHeld) startMelee(this, p, c);
      p.meleeHeld = !!c.melee;
      const meleeSpeed = meleeMovement(this, p, c);
      if (c.artillery) requestArtillery(this, p, c.artillery);
      else if (c.gasStrike) requestGasStrike(this, p, c.gasStrike);
      if (c.flare) requestFlare(this, p, c.flare);
      if (!c.fire || p.reloadAt || p.mantle || p.ammo <= 0 || this.tick < p.throwUntil) p.aimBloom = Math.max(0, p.aimBloom - 1 / 18);
      p.yaw = c.yaw;
      p.pitch = clamp(c.pitch, -1.1, 1.1);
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
        (c.grenade || c.smoke) &&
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
      if (!ride && canJump(this, p, c)) {
        if (!this.startMantle(p, c)) this.startHop(p);
      }
      if (ride) {
        // The pillion's feet stay on the machine (src/sidecar.ts seats him each tick).
      } else if (p.mantle) {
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
      } else {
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
      const profile = weaponProfile(p);
      if (p.reloadAt && this.tick >= p.reloadAt) {
        const n = Math.min(profile.magazine - p.ammo, p.reserve);
        p.ammo += n;
        p.reserve -= n;
        p.reloadAt = 0;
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
      if (p.weapon === "serviceRifle" && !p.melee) {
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
    advanceStretchers(this, (p) => this.evacuate(p));
    advanceDowned(this, (p, fate) => this.finishDowned(p, fate));
    for (const p of this.players) {
      const action = reloadCue(p, this.tick);
      if (action) this.emit({ type: "weaponAction", actor: p.id, action, weaponId: p.weaponId });
    }
    for (const p of this.players) advancePeriscope(this, p);
    advanceMelee(this, (target, amount, source, team, kind) =>
      this.damage(target, amount, source, team, {
        kind: "melee",
        weapon: kind === "charge" ? "Bayonet charge" : kind === "bayonet" ? "Bayonet" : "Rifle butt",
        from: this.attackOrigin(source),
      }),
    );
    for (const p of this.players)
      if (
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
      )
        this.fire(p, undefined, playerIds.includes(p.id));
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
    advanceBoundary(this);
    advanceGas(this, (p, n, source, team, weapon) => this.damage(p, n, source, team, { kind: "gas", weapon }));
    advanceZeroHour(this);
    advanceOpeningShelling(this);
    advanceArtillery(this);
    advanceFlares(this);
    advanceCtf(this);
    for (const s of this.scoring !== "eliminations" && this.scoring !== "ctf" ? this.sectors : []) {
      // Attack and defend: a flag outside the open phase is locked.
      if (!objectiveOpen(this, s)) {
        s.contested = false;
        continue;
      }
      // Attack and defend keeps its tuned, headcount-blind capture timing.
      const crowd = (on: Soldier[], team: Team) => {
        const n = on.filter((p) => p.team === team).length;
        return this.offensive ? Math.min(1, n) : n;
      };
      const occupants = this.players.filter((p) =>
          this.scoring === "domination" ? flagOccupant(this, p, s) : p.hp > 0 && !p.downed && !p.mantle && dist(p, s) <= 8,
        ),
        was = s.contested,
        owner = s.owner;
      const team = capture(
        s,
        crowd(occupants, "blue"),
        crowd(occupants, "red"),
        this.scoring === "domination" ? dominationRules.captureTicks : 300,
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
        for (const p of occupants) if (p.team === team) p.captures++;
        this.emit({ type: "capture", sector: s.id, team });
      }
    }
    if (this.scoring === "sectors" && this.tick % 150 === 0) {
      for (const s of this.sectors) if (s.owner) this.scores[s.owner]++;
      this.emit({ type: "score" });
    }
    if (this.scoring === "domination" && !this.offensive && this.tick % dominationRules.scoreInterval === 0) {
      const held = { blue: 0, red: 0 };
      for (const s of this.sectors)
        if (s.owner && !s.contested) {
          this.scores[s.owner] = Math.min(this.scoreLimit ?? Infinity, this.scores[s.owner] + 1);
          held[s.owner]++;
        }
      this.emit({ type: "score", points: { ...this.scores }, held });
    }
    const decided = advanceOffensive(this) ?? advanceReinforcements(this);
    if (
      decided ||
      this.tick >= this.duration ||
      (this.scoreLimit !== null && Math.max(this.scores.blue, this.scores.red) >= this.scoreLimit)
    ) {
      this.phase = "ended";
      for (const p of this.players) {
        cancelMelee(this, p);
        p.meleeThreat = null;
        p.throwAction = null;
        p.throwUntil = 0;
      }
      this.projectiles = [];
      this.grenades = [];
      this.artillery.missions = [];
      this.artillery.shells = [];
      this.smokeClouds = [];
      this.assaults.missions = [];
      this.winner = decided ?? (this.scores.blue === this.scores.red ? "draw" : this.scores.blue > this.scores.red ? "blue" : "red");
      this.emit({ type: "end", winner: this.winner });
    }
  }
  private startHop(p: Soldier) {
    if (!startHop(this, p)) return;
    this.emit({
      type: "hop",
      actor: p.id,
      phase: "start",
      at: { x: p.x, y: p.y, z: p.z },
    });
  }
  private advanceHop(p: Soldier) {
    if (hopStep(this, p)) this.emit({ type: "hop", actor: p.id, phase: "land", at: { x: p.x, y: p.y, z: p.z } });
  }
  private startFall(p: Soldier) {
    p.fall = { startTick: this.tick, velocity: 0 };
    this.emit({
      type: "fall",
      actor: p.id,
      phase: "start",
      at: { x: p.x, y: p.y, z: p.z },
    });
  }
  private advanceFall(p: Soldier) {
    if (fallStep(this, p)) this.emit({ type: "fall", actor: p.id, phase: "land", at: { x: p.x, y: p.y, z: p.z } });
  }
  private startMantle(p: Soldier, c: Command): boolean {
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
    if (!gun && p.weapon === "flamethrower") {
      fireFlame(
        this,
        p,
        (q, n, source, team) =>
          this.damage(q, n, source, team, { kind: "flame", weapon: p.weaponId ?? "Flamethrower", from: this.attackOrigin(source) }),
        (c) => this.applyDestruction(p.id, c),
      );
      return;
    }
    const weapon = gun ? "machineGun" : p.weapon;
    const weaponId = gun?.weaponId ?? p.weaponId;
    const pose = gun ? emplacementView(gun) : undefined;
    let { yaw, pitch } = gun ?? weaponAim(p);
    // A light machine gun on its bipod or a rest fires tight; held, it wanders.
    const brace = !gun && p.weapon === "machineGun" ? lmgBrace(p, this.map) : undefined;
    if (gun) {
      const spread = p.command.aim ? 0.005 : 0.011;
      yaw += (this.random() - 0.5) * spread;
      pitch += (this.random() - 0.5) * spread;
    } else {
      // Fired from the hip, or before the sights are up, a shot wanders.
      const hip = hipFireOffset(p, this.tick, () => this.random(), brace);
      yaw += hip.yaw;
      pitch += hip.pitch;
      // Laid from a mirror image, a periscope rifle's shot wanders a little.
      if (periscopeRaised(p)) {
        yaw += (this.random() - 0.5) * 2 * periscopeRules.spread;
        pitch += (this.random() - 0.5) * 2 * periscopeRules.spread;
      }
    }
    const shooter = gun ?? p;
    shooter.ammo--;
    const profile = weaponProfile({ weapon, weaponId });
    shooter.nextShot = this.tick + profile.shotTicks;
    if (gun) gun.lastShotAt = this.tick;
    // Bloom feeds bot aim drift; the shared recoil below applies to every rifle.
    p.aimBloom = Math.min(1, p.aimBloom + 0.25);
    p.protectedUntil = 0;
    const dir = {
      x: Math.sin(yaw) * Math.cos(pitch),
      y: Math.sin(pitch),
      z: -Math.cos(yaw) * Math.cos(pitch),
    };
    const pivot = pose?.pivot ?? periscopeEye(p),
      distance = p.command.aim ? 2.5 : 4;
    const desired = {
      x: p.x - dir.x * distance + Math.cos(yaw) * 0.65,
      y: p.y + cameraHeightOf(p) - dir.y * distance,
      z: p.z - dir.z * distance + Math.sin(yaw) * 0.65,
    };
    const f = this.collision.ray(pivot, desired) * 0.95;
    const firstPerson = firstPersonView(p, playerControlled);
    const camera =
      pose?.eye ??
      (playerControlled && !firstPerson
        ? {
            x: pivot.x + (desired.x - pivot.x) * f,
            y: pivot.y + (desired.y - pivot.y) * f,
            z: pivot.z + (desired.z - pivot.z) * f,
          }
        : pivot);
    // A player's round flies to whatever the sights rest on, however far;
    // a bot's sights converge where they always did, so long reach leaves
    // its accuracy as it was.
    const sights = playerControlled ? projectileRange : botSightReach;
    let aim = {
      x: camera.x + dir.x * sights,
      y: camera.y + dir.y * sights,
      z: camera.z + dir.z * sights,
    };
    let first = Math.min(this.collision.ray(camera, aim), this.tanks.list.length ? rayTanks(this, camera, aim).t : 1);
    // A co-op player's sights were on the soldiers their screen showed.
    const rewind = gun ? 0 : (this.viewLag.get(p.id) ?? 0);
    const past = rewind ? this.hitHistory?.at(this.tick - rewind) : undefined;
    for (const q of this.players)
      if (q !== p && q.hp > 0 && q.tank === undefined) {
        const s: HitPose | Soldier | undefined = past ? past[q.id] : q;
        if (!s || (past && !past[q.id]?.alive)) continue;
        for (const centre of hitCentres(s)) first = Math.min(first, raySphere(camera, aim, centre, hitRadius(s)));
      }
    aim = {
      x: camera.x + (aim.x - camera.x) * first,
      y: camera.y + (aim.y - camera.y) * first,
      z: camera.z + (aim.z - camera.z) * first,
    };
    const muzzle = profile.muzzle;
    // A raised periscope rifle's sights and muzzle are on the mirror's line.
    let from =
      pose?.muzzle ??
      (periscopeRaised(p)
        ? { x: pivot.x + dir.x * 0.6, y: pivot.y + dir.y * 0.6, z: pivot.z + dir.z * 0.6 }
        : firstPerson
          ? viewMuzzle(p, this.tick)
          : {
              x: p.x + Math.cos(yaw) * weaponMount.x + dir.x * muzzle,
              y: p.y + rifleHeight(this.map, p) + periscopeLift(p),
              z: p.z + Math.sin(yaw) * weaponMount.x + dir.z * muzzle,
            });
    // The barrel sits below the eye, so a round aimed just over a parapet
    // the sights clear would bury itself in the lip a hand's width from the
    // muzzle. When the eye's line clears what the barrel's meets that close,
    // the round flies the eye's line, as a rifleman would lift his muzzle.
    if (playerControlled && !gun) {
      const start = sightLine(this.collision, pivot, from, aim);
      if (start) from = start;
    }
    const length = Math.max(0.001, Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z));
    const speed = profile.projectileSpeed;
    const shot: Projectile = {
      origin: { ...from },
      weapon,
      weaponId,
      id: ++this.projectileSequence,
      damage: profile.damage,
      actor: p.id,
      team: p.team,
      ...from,
      vx: ((aim.x - from.x) / length) * speed,
      vy: ((aim.y - from.y) / length) * speed,
      vz: ((aim.z - from.z) / length) * speed,
      remaining: projectileRange,
      bornAt: this.tick,
      ...(past ? { rewind } : {}),
    };
    const barrel = gun?.barrel ?? p.barrel;
    const overheated = addShotHeat(barrel, gun ? "emplaced" : p.weapon);
    this.emit({
      type: "fire",
      weapon,
      weaponId,
      actor: p.id,
      projectile: shot.id,
      recoil: { pitch: p.recoilPitch, yaw: p.recoilYaw },
      heat: barrel.heat,
      ...(gun ? { emplacement: gun.owner } : {}),
      from,
      to: {
        x: from.x + (shot.vx / speed) * projectileRange,
        y: from.y + (shot.vy / speed) * projectileRange,
        z: from.z + (shot.vz / speed) * projectileRange,
      },
    });
    if (overheated) this.emit({ type: "overheat", actor: p.id, at: { ...from }, ...(gun ? { emplacement: gun.owner } : {}) });
    let obstruction = this.collision.ray(pivot, from);
    // Native mesh rays can miss a muzzle starting exactly on a bank face.
    // A crouched barrel must also clear the authoritative height field/cover.
    if (p.crouched) obstruction = Math.min(obstruction, this.grenadeCollision.ray(pivot, from));
    let muzzleVictim: Soldier | undefined;
    for (const q of this.players)
      if (q !== p && q.hp > 0 && q.tank === undefined)
        for (const centre of hitCentres(q)) {
          const t = raySphere(pivot, from, centre, hitRadius(q));
          if (t < obstruction) {
            obstruction = t;
            muzzleVictim = q;
          }
        }
    if (obstruction < 1) {
      // Do not spawn beyond cover or a soldier intersecting the barrel.
      this.impact(
        shot,
        {
          x: pivot.x + (from.x - pivot.x) * obstruction,
          y: pivot.y + (from.y - pivot.y) * obstruction,
          z: pivot.z + (from.z - pivot.z) * obstruction,
        },
        muzzleVictim,
      );
    } else this.projectiles.push(shot);
    if (!gun) kickRecoil(p, this.tick, brace);
  }
  private advanceProjectiles() {
    const active: Projectile[] = [];
    const cells = new Map<string, Soldier[]>();
    // A prone body reaches past its root's cell: widen the search while anyone lies flat.
    let hitReach = 0.38;
    for (const p of this.players)
      if (p.hp > 0 && p.tank === undefined) {
        if (p.prone) hitReach = proneRules.reach;
        const key = `${Math.floor(p.x / 4)},${Math.floor(p.z / 4)}`;
        const list = cells.get(key);
        if (list) list.push(p);
        else cells.set(key, [p]);
      }
    const mirrors = this.players.filter((p) => p.periscope && !p.periscope.broken && p.periscope.lift > 0.05);
    const shields = this.tanks.enabled && this.emplacements.size > 0 && [...this.emplacements.values()].some(isFieldGun);
    this.hitHistory?.record(this.tick, this.players);
    for (const shot of this.projectiles) {
      // A newly fired round starts at the muzzle at this tick's boundary.
      if (shot.bornAt === this.tick) {
        active.push(shot);
        continue;
      }
      const speed = Math.hypot(shot.vx, shot.vy, shot.vz);
      if (speed < 1e-6 || !Number.isFinite(speed)) continue;
      const travel = Math.min(speed / 30, shot.remaining);
      const from = { x: shot.x, y: shot.y, z: shot.z };
      const to = {
        x: from.x + (shot.vx / speed) * travel,
        y: from.y + (shot.vy / speed) * travel,
        z: from.z + (shot.vz / speed) * travel,
      };
      let nearest = this.collision.ray(from, to);
      let victim: Soldier | undefined;
      // Rounds stop on a tank's plates and only splash it.
      const armour = this.tanks.list.length ? rayTanks(this, from, to) : { t: 1 };
      if (armour.t < nearest) nearest = armour.t;
      const frame = this.sidecars.list.length ? raySidecars(this, from, to, shot.actor) : { t: 1 };
      // Rounds fired from a patrol car pass its own crew (the gun stands above their heads).
      const crew = this.sidecars.list.length ? this.players[shot.actor]?.sidecar : undefined;
      if (frame.t < nearest) nearest = frame.t;
      // A co-op player's round meets soldiers where that player's screen
      // showed them; the wound lands on the soldier where he is now.
      const past = shot.rewind ? this.hitHistory?.at(this.tick - shot.rewind) : undefined;
      let shift: V3 | undefined;
      if (past) {
        for (const q of this.players) {
          const s = past[q.id];
          if (q.id === shot.actor || q.hp <= 0 || q.tank !== undefined || !s?.alive || (crew !== undefined && q.sidecar === crew)) continue;
          for (const centre of hitCentres(s)) {
            const t = raySphere(from, to, centre, hitRadius(s));
            if (t < nearest) {
              nearest = t;
              victim = q;
              shift = { x: q.x - s.x, y: q.y - s.y, z: q.z - s.z };
            }
          }
        }
      } else
        for (let cx = Math.floor((Math.min(from.x, to.x) - hitReach) / 4); cx <= Math.floor((Math.max(from.x, to.x) + hitReach) / 4); cx++)
          for (
            let cz = Math.floor((Math.min(from.z, to.z) - hitReach) / 4);
            cz <= Math.floor((Math.max(from.z, to.z) + hitReach) / 4);
            cz++
          )
            for (const q of cells.get(`${cx},${cz}`) ?? [])
              if (q.id !== shot.actor && q.hp > 0 && (crew === undefined || q.sidecar !== crew))
                for (const centre of hitCentres(q)) {
                  const t = raySphere(from, to, centre, hitRadius(q));
                  if (t < nearest) {
                    nearest = t;
                    victim = q;
                  }
                }
      // A raised periscope's mirror, if the round reaches it first.
      const mirror = mirrors.length ? mirrorOnPath(mirrors, from, to, shot.actor, nearest) : undefined;
      if (mirror) {
        nearest = mirror.t;
        victim = undefined;
      }
      // A field gun's shield, if the round reaches it first.
      const plate = shields ? rayShields(this, from, to) : { t: 1 };
      if (plate.t < nearest) {
        nearest = plate.t;
        victim = undefined;
      }
      if (!victim) shift = undefined;
      shot.x = from.x + (to.x - from.x) * nearest;
      shot.y = from.y + (to.y - from.y) * nearest;
      shot.z = from.z + (to.z - from.z) * nearest;
      const o = shot.origin,
        nerveReach = !o || Math.hypot(from.x - o.x, from.y - o.y, from.z - o.z) < suppressionReach;
      if (nerveReach)
        for (
          let cx = Math.floor((Math.min(from.x, shot.x) - suppressionRules.radius) / 4);
          cx <= Math.floor((Math.max(from.x, shot.x) + suppressionRules.radius) / 4);
          cx++
        )
          for (
            let cz = Math.floor((Math.min(from.z, shot.z) - suppressionRules.radius) / 4);
            cz <= Math.floor((Math.max(from.z, shot.z) + suppressionRules.radius) / 4);
            cz++
          )
            for (const q of cells.get(`${cx},${cz}`) ?? []) suppressNearMiss(this, q, shot, from, shot);
      const before = shot.remaining;
      shot.remaining = Math.max(0, shot.remaining - travel);
      const through =
        nearest < 1 && !victim && !shot.penetrated && !(armour.tank && nearest === armour.t) && !(frame.bike && nearest === frame.t)
          ? timberPassage(this.map, shot, { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z })
          : null;
      if (plate.t < 1 && nearest === plate.t && !mirror) {
        this.emit({
          type: "impact",
          actor: shot.actor,
          projectile: shot.id,
          at: { x: shot.x, y: shot.y, z: shot.z },
          target: null,
          hit: false,
          shield: true,
        });
      } else if (mirror) {
        breakMirror(this, mirror.owner, shot.actor);
        this.emit({
          type: "impact",
          actor: shot.actor,
          projectile: shot.id,
          at: { x: shot.x, y: shot.y, z: shot.z },
          target: null,
          hit: false,
        });
      } else if (through) {
        // Stone stops bullets, wood doesn't: one thin partition, at half damage.
        this.emit({
          type: "impact",
          actor: shot.actor,
          projectile: shot.id,
          at: { x: shot.x, y: shot.y, z: shot.z },
          target: null,
          hit: false,
        });
        const crossed = travel * nearest + Math.hypot(through.x - shot.x, through.y - shot.y, through.z - shot.z);
        Object.assign(shot, through, {
          penetrated: true,
          damage: (shot.damage ?? 25) * timberPassDamage,
          remaining: Math.max(0, before - crossed),
        });
        if (shot.remaining > 0) active.push(shot);
      } else if (nearest < 1 && !victim && frame.bike && nearest === frame.t) {
        bulletOnSidecar(this, frame.bike, shot);
        this.emit({
          type: "impact",
          actor: shot.actor,
          projectile: shot.id,
          at: { x: shot.x, y: shot.y, z: shot.z },
          target: null,
          hit: false,
        });
      } else if (nearest < 1 && !victim && armour.tank && nearest === armour.t) {
        bulletOnTank(this, armour.tank, shot);
        this.emit({
          type: "impact",
          actor: shot.actor,
          projectile: shot.id,
          at: { x: shot.x, y: shot.y, z: shot.z },
          target: null,
          hit: false,
          tank: armour.tank.id,
        });
      } else if (nearest < 1)
        this.impact(
          shot,
          shift ? { x: shot.x + shift.x, y: shot.y + shift.y, z: shot.z + shift.z } : { x: shot.x, y: shot.y, z: shot.z },
          victim,
          from,
        );
      else if (shot.remaining > 0 && !spentRound(this.map, shot)) active.push(shot);
    }
    this.projectiles = active;
  }
  private attackOrigin(source: number): V3 | undefined {
    const p = this.players.find((p) => p.id === source);
    return p ? { x: p.x, y: p.y + eyeHeightOf(p), z: p.z } : undefined;
  }
  private damage(victim: Soldier, amount: number, source: number, team: Team | null, details?: DamageDetails) {
    if (victim.hp <= 0 || !Number.isFinite(amount) || amount <= 0) return;
    // Down, any further wound is the last.
    if (victim.downed) amount = victim.hp;
    const actual = Math.min(victim.hp, amount),
      shooter = this.players.find((p) => p.id === source);
    const wound: Wound = {
      ...(details ?? {
        kind: "bullet",
        weapon: shooter?.weaponId ?? (shooter ? weaponProfiles[shooter.weapon].label : "Unknown attack"),
        from: this.attackOrigin(source),
      }),
      source,
      tick: this.tick,
      damage: actual,
    };
    const downs = amount >= victim.hp && woundsInstead(this, victim, amount, wound.kind, wound.zone);
    victim.hp = Math.max(0, victim.hp - actual);
    rememberWound(victim, wound);
    if (downs) {
      this.emit({
        type: "damage",
        actor: victim.id,
        source,
        amount: actual,
        at: { x: victim.x, y: victim.y, z: victim.z },
        kind: wound.kind,
        weapon: wound.weapon,
        from: wound.from,
        ...(wound.zone ? { zone: wound.zone } : {}),
      });
      dismount(this, victim);
      dropFlame(this, victim);
      cancelMelee(this, victim);
      victim.meleeThreat = null;
      putDown(this, victim, wound, team);
      return;
    }
    this.emit({
      type: "damage",
      actor: victim.id,
      source,
      amount: actual,
      at: { x: victim.x, y: victim.y, z: victim.z },
      kind: wound.kind,
      weapon: wound.weapon,
      from: wound.from,
      ...(wound.zone ? { zone: wound.zone } : {}),
    });
    if (!victim.hp) {
      const fate = victim.downed ? (this.dyingFate ?? "finished") : undefined;
      victim.downed = null;
      victim.tending = null;
      dismount(this, victim);
      // Before the flame kit drops and gives back the rifle it replaced.
      if (wound.kind !== "redeploy") dropOnDeath(this, victim, { from: wound.from, kind: wound.kind });
      else victim.weaponDropped = false;
      leaveTank(this, victim);
      dropFlame(this, victim);
      cancelMelee(this, victim);
      victim.meleeThreat = null;
      victim.deaths++;
      const report = reportDeath(this, victim, wound, team);
      victim.lastDeath = report;
      let killer: number | undefined;
      if (team !== null && victim.team !== team) {
        if (shooter) {
          shooter.kills++;
          killer = shooter.id;
        }
        if (this.scoring === "eliminations") {
          this.scores[team]++;
          this.emit({ type: "score" });
        }
      }
      for (const credit of report.assists) {
        this.players.find((p) => p.id === credit.actor)!.assists++;
        this.emit({ type: "assist", actor: credit.actor, target: victim.id, damage: credit.damage });
      }
      victim.respawnAt = this.tick + respawnTicks(this, victim.team);
      victim.mode = "Respawn";
      victim.reloadAt = 0;
      victim.throwUntil = 0;
      victim.throwAction = null;
      victim.mantle = null;
      victim.crouched = false;
      victim.prone = false;
      victim.combatReaction = victim.combatCover = null;
      victim.hop = null;
      victim.fall = null;
      this.emit({ type: "death", actor: victim.id, report, ...(killer === undefined ? {} : { killer }), ...(fate ? { fate } : {}) });
    }
  }
  private projectileDamage(shot: Projectile, at: V3, victim: Soldier) {
    const stats = shot.weapon ? equippedStats({ weapon: shot.weapon, weaponId: shot.weaponId }) : undefined;
    // Classify the impact on the stance-aware soldier collision volume, in the
    // target's frame so left and right distinguish arms from the torso.
    const height = (at.y - victim.y) * (victim.crouched ? crouchRules.standingTop / crouchRules.crouchingTop : 1);
    const side = Math.abs((at.x - victim.x) * Math.cos(victim.yaw) + (at.z - victim.z) * Math.sin(victim.yaw));
    let zone: HitZone = "legs";
    if (victim.prone) zone = proneZone(victim, at, side);
    else if (height >= 1.55) zone = "head";
    else if (height >= 0.91) {
      if (side > (victim.crouched ? 0.22 : 0.26)) zone = "arms";
      else zone = height >= 1.16 ? "chest" : "stomach";
    }
    const distance = shot.origin ? Math.hypot(at.x - shot.origin.x, at.y - shot.origin.y, at.z - shot.origin.z) : 0;
    shot.zone = zone;
    if (!stats) return shot.damage ?? 25;
    return damageAt(stats, zone, distance) * (shot.penetrated ? timberPassDamage : 1);
  }
  private impact(shot: Projectile, at: V3, victim?: Soldier, from = at) {
    const hit = !!victim && victim.team !== shot.team && this.tick >= victim.protectedUntil;
    if (hit && victim) {
      this.damage(victim, this.projectileDamage(shot, at, victim), shot.actor, shot.team, {
        kind: "bullet",
        weapon: shot.weaponId ?? weaponProfiles[shot.weapon ?? this.players[shot.actor]?.weapon ?? "rifle"].label,
        from: shot.origin ?? this.attackOrigin(shot.actor) ?? from,
        ...(shot.zone ? { zone: shot.zone } : {}),
      });
      reactToThreat(this, victim, from, "hit", 0.95);
      if (victim.hp > 0) recordHit(victim, this.tick, shot.zone ?? "chest", shot.origin ?? from, at);
    }
    if (!victim) {
      const change = damageVegetation(this.map, at);
      if (change) this.applyDestruction(shot.actor, change);
    }
    this.emit({
      type: "impact",
      actor: shot.actor,
      projectile: shot.id,
      at,
      target: victim?.id ?? null,
      hit,
    });
  }
  // Sweep the center and six points on the grenade shell, including during release.
  private grenadeSweep(from: V3, to: V3) {
    let fraction = 1;
    for (const offset of [
      { x: 0, y: 0, z: 0 },
      ...(["x", "y", "z"] as const).flatMap((axis) =>
        [-grenadeRadius, grenadeRadius].map((sign) => ({
          x: 0,
          y: 0,
          z: 0,
          [axis]: sign,
        })),
      ),
    ])
      fraction = Math.min(
        fraction,
        this.collision.ray(
          { x: from.x + offset.x, y: from.y + offset.y, z: from.z + offset.z },
          { x: to.x + offset.x, y: to.y + offset.y, z: to.z + offset.z },
        ),
        // Keep tiny sweeps outside the authoritative height field even when
        // the engine's short ray begins within a collider's contact tolerance.
        this.grenadeCollision.ray(
          { x: from.x + offset.x, y: from.y + offset.y, z: from.z + offset.z },
          { x: to.x + offset.x, y: to.y + offset.y, z: to.z + offset.z },
        ),
      );
    // Grenades bounce off tanks and can come to rest on the roof.
    if (this.tanks.list.length) fraction = Math.min(fraction, rayTanks(this, from, to).t);
    return fraction;
  }
  private throwGrenade(p: Soldier, smoke = false, botSpeed?: number) {
    const speed = smoke
      ? smokeSpeed
      : botSpeed && !this.humanPlayerIds.includes(p.id)
        ? clamp(botSpeed, minThrowSpeed, grenadeSpeed)
        : grenadeSpeed;
    const human = this.humanPlayerIds.includes(p.id);
    // A planned bot frag may skim low through a doorway.
    const elevation = human ? clamp(p.pitch + 0.1, -1.1, 1.25) : clamp(p.pitch + 0.65, botSpeed && !smoke ? 0.05 : 0.15, 1.25);
    // Timber can extend slightly beyond the height-field bank. Find clearance
    // within the soldier's footprint before releasing; never start inside it.
    const origin = {
      x: p.x + (human ? Math.cos(p.yaw) * 0.16 : 0),
      y: p.y + (human ? 1.73 : 1.8) - stanceDrop(p),
      z: p.z + (human ? Math.sin(p.yaw) * 0.16 : 0),
    };
    const from = [
      origin,
      {
        ...origin,
        x: origin.x - Math.sin(p.yaw) * 0.35,
        z: origin.z + Math.cos(p.yaw) * 0.35,
      },
      {
        ...origin,
        x: origin.x + Math.sin(p.yaw) * 0.35,
        z: origin.z - Math.cos(p.yaw) * 0.35,
      },
      { ...origin, y: origin.y + 0.4 },
    ].find(
      (candidate) =>
        (!human || this.grenadeSweep({ x: p.x, y: origin.y, z: p.z }, candidate) >= 1) &&
        (["x", "y", "z"] as const).every((axis) =>
          [-1, 1].every((sign) => {
            const edge = {
              ...candidate,
              [axis]: candidate[axis] + sign * (grenadeRadius + 0.02),
            };
            return (
              this.collision.ray(candidate, edge) >= 1 &&
              this.collision.ray(edge, candidate) >= 1 &&
              this.grenadeCollision.ray(candidate, edge) >= 1 &&
              this.grenadeCollision.ray(edge, candidate) >= 1
            );
          }),
        ),
    );
    if (!from) return;
    const desired = {
      x: from.x + Math.sin(p.yaw) * (human ? Math.cos(p.pitch) * 0.32 : 0.55),
      y: from.y + (human ? Math.sin(p.pitch) * 0.32 : 0.15),
      z: from.z - Math.cos(p.yaw) * (human ? Math.cos(p.pitch) * 0.32 : 0.55),
    };
    const f = Math.max(0, this.grenadeSweep(from, desired) - 0.03);
    const grenade: Grenade = {
      id: ++this.grenadeSequence,
      actor: p.id,
      team: p.team,
      x: from.x + (desired.x - from.x) * f,
      y: from.y + (desired.y - from.y) * f,
      z: from.z + (desired.z - from.z) * f,
      vx: Math.sin(p.yaw) * Math.cos(elevation) * speed,
      vy: Math.sin(elevation) * speed,
      vz: -Math.cos(p.yaw) * Math.cos(elevation) * speed,
      bornAt: this.tick,
      explodeAt: this.tick + (smoke ? smokeRules.fuse : grenadeFuseTicks),
      ...(smoke ? { kind: "smoke" as const } : {}),
    };
    if (smoke) {
      p.smokes--;
      const mission = this.assaults.missions.find((m) => m.id === p.assaultId);
      if (mission)
        mission.screens[mission.progress[p.id]] = {
          actor: p.id,
          tick: this.tick,
        };
    } else p.grenades--;
    p.protectedUntil = 0;
    p.throwUntil = this.tick + 15;
    p.nextGrenade = this.tick + 24;
    this.grenades.push(grenade);
    this.emit({
      type: smoke ? "smokeThrow" : "grenadeThrow",
      actor: p.id,
      grenade: grenade.id,
      from: { x: grenade.x, y: grenade.y, z: grenade.z },
      velocity: { x: grenade.vx, y: grenade.vy, z: grenade.vz },
      explodeAt: grenade.explodeAt,
    });
  }
  private advanceGrenades() {
    const active: Grenade[] = [];
    for (const g of this.grenades) {
      if (this.tick >= g.explodeAt && (g.kind !== "smoke" || g.y - groundHeight(g.x, g.z, this.map) < 0.5 || this.tick - g.bornAt >= 180)) {
        this.explodeGrenade(g);
        continue;
      }
      if (g.bornAt < this.tick) {
        let bounced = false;
        // Short, axis-separated sweeps give banks/walls a deterministic bounce.
        for (let substep = 0; substep < 4; substep++) {
          const dt = 1 / 120;
          g.vy -= grenadeGravity * dt;
          for (const [axis, velocity] of [
            ["x", "vx"],
            ["z", "vz"],
            ["y", "vy"],
          ] as const) {
            const delta = g[velocity] * dt;
            if (Math.abs(delta) < 1e-8) continue;
            const from = { x: g.x, y: g.y, z: g.z };
            const to = { ...from, [axis]: from[axis] + delta };
            const f = this.grenadeSweep(from, to);
            g[axis] += delta * (f < 1 ? Math.max(0, f - 0.003 / Math.abs(delta)) : 1);
            if (f < 1) {
              if (Math.abs(g[velocity]) > 2.25) bounced = true;
              g[velocity] *= -0.38;
              if (axis === "y") {
                g.vx *= 0.7;
                g.vz *= 0.7;
                if (Math.abs(g.vy) < 0.9) g.vy = 0;
              }
            }
          }
        }
        if (bounced)
          this.emit({
            type: "grenadeBounce",
            actor: g.actor,
            grenade: g.id,
            at: { x: g.x, y: g.y, z: g.z },
          });
      }
      active.push(g);
    }
    this.grenades = active;
  }
  private explodeGrenade(g: Grenade) {
    if (g.kind === "smoke") {
      const cloud: SmokeCloud = {
        id: ++this.smokeSequence,
        actor: g.actor,
        team: g.team,
        x: g.x,
        z: g.z,
        y: Math.max(g.y, groundHeight(g.x, g.z, this.map)) + 1.4,
        bornAt: this.tick,
        expiresAt: this.tick + smokeRules.lifetime,
      };
      this.smokeClouds.push(cloud);
      this.emit({
        type: "smokeBloom",
        actor: g.actor,
        grenade: g.id,
        cloud: cloud.id,
        at: { x: cloud.x, y: cloud.y, z: cloud.z },
        expiresAt: cloud.expiresAt,
      });
      return;
    }
    const at = { x: g.x, y: g.y, z: g.z };
    const hits = this.explode(at, g.actor, g.team, { ...grenadeExplosionProfile, label: grenadeLook(this.map, g.team).name });
    this.emit({
      type: "grenadeExplosion",
      actor: g.actor,
      grenade: g.id,
      at,
      radius: grenadeBlastRadius,
      hits,
    });
  }
  explode(at: V3, actor: number, team: Team | null, profile: ExplosionProfile) {
    const hits: { target: number; damage: number }[] = [];
    // At night the flash shows the ground around it for a moment (src/night.ts).
    if (this.map.night) {
      this.bursts.push({ x: at.x, z: at.z, tick: this.tick, radius: burstRadius(profile.radius) });
      if (this.bursts.length > 16) this.bursts.shift();
    }
    for (const p of this.players) {
      if (p.hp > 0 && this.tick >= p.protectedUntil) {
        const reach = profile.radius * 1.8;
        const distance = Math.hypot(p.x - at.x, p.y + 1 - at.y, p.z - at.z);
        if (distance < reach) {
          const sheltered = this.collision.ray(at, { x: p.x, y: p.y + 1, z: p.z }) < 0.98;
          reactToThreat(this, p, at, "blast", (1 - distance / reach) * (sheltered ? 0.3 : 1));
        }
      }
      if (p.hp <= 0 || p.tank !== undefined || (p.team === team && p.id !== actor && !profile.friendlyFire) || this.tick < p.protectedUntil)
        continue;
      const distance = Math.hypot(p.x - at.x, p.y + (p.prone ? 0.2 : p.crouched ? 0.6 : 0.9) - at.y, p.z - at.z);
      if (distance >= profile.radius) continue;
      const probes = hitCentres(p);
      const exposed = probes.filter((centre) => this.collision.ray(at, centre) >= 0.999).length;
      const rawDamage = Math.ceil(profile.damage * (1 - distance / profile.radius));
      const artillery = profile.kind.startsWith("artillery");
      if (artillery) {
        this.artilleryAudit.exposedSoldiers++;
        if (exposed < probes.length) this.artilleryAudit.coveredSoldiers++;
      }
      if (!exposed) {
        if (artillery) this.artilleryAudit.damagePrevented += rawDamage;
        continue;
      }
      const damage = Math.ceil(profile.damage * (1 - distance / profile.radius) * (profile.partialCover ? exposed / probes.length : 1));
      const capturing = this.scoring === "domination" && this.sectors.some((s) => s.owner !== p.team && flagOccupant(this, p, s));
      hits.push({ target: p.id, damage });
      const hpBefore = p.hp;
      this.damage(p, damage, actor, team, {
        kind: artillery ? "artillery" : "grenade",
        weapon:
          profile.label ??
          (artillery
            ? profile.kind === "artillery-ambient"
              ? "Ambient artillery"
              : profile.kind === "artillery-boundary"
                ? "Left the battlefield"
                : "Artillery strike"
            : profile.kind === "tank-shell"
              ? "Tank gun"
              : "Fragmentation grenade"),
        from: { ...at },
      });
      if (p.hp > 0 && p.hp < hpBefore) recordHit(p, this.tick, "blast", at, { x: p.x, y: p.y + 1, z: p.z }, 1 - distance / profile.radius);
      if (artillery) {
        this.artilleryAudit.damagePrevented += rawDamage - damage;
        if (p.hp <= 0) {
          this.artilleryAudit.deaths++;
          if (capturing) this.artilleryAudit.captureInterruptions++;
        }
      }
    }
    damageEmplacements(this, at, profile.radius, profile.damage);
    explosionOnTanks(this, at, actor, team, profile);
    explosionOnSidecars(this, at, actor, team, profile);
    const deformStart = battlePerformance.begin();
    const change = deformExplosion(
      this.map,
      at,
      profile,
      (a, b) => this.collision.ray(a, b),
      this.stepping ? (settle) => this.settling.push({ actor, settle }) : undefined,
    );
    battlePerformance.end("explosionDeform", deformStart);
    const applyStart = battlePerformance.begin();
    if (change) this.applyDestruction(actor, change);
    battlePerformance.end("explosionApply", applyStart);
    return hits;
  }
  // Falling kit floors and roofs hurt whoever is still beneath them when the
  // warning ends, and toppling walls whoever is where they land
  // (src/kit-fall.ts); the collapse itself never kills outright.
  private structuralFailure(change: DestructionChange) {
    const fallen = change.objects
      .map((o) => this.map.destruction!.objects[o.id]?.original)
      .filter(
        (b): b is Box =>
          !!b?.architecture && (b.architecture.part === "floor" || b.architecture.part === "roof") && b.architecture.level > 0,
      );
    const struck = this.players.filter(
      (p) =>
        p.hp > 0 &&
        fallen.some(
          (b) =>
            Math.abs(p.x - b.x) <= b.w / 2 + 0.2 &&
            Math.abs(p.z - b.z) <= b.d / 2 + 0.2 &&
            p.y < (b.baseY ?? 0) &&
            p.y > (b.baseY ?? 0) - 4.5,
        ),
    );
    // A tall wall goes over onto whoever stands in the strip it lands on.
    const zones = change.objects
      .map((o) => this.map.destruction!.objects[o.id]?.original)
      .filter((b): b is Box => b?.architecture?.part === "wall")
      .map((b) => kitCrushZone(kitFall(this.map, b)))
      .filter((z) => !!z);
    if (zones.length)
      for (const p of this.players) if (p.hp > 0 && !struck.includes(p) && zones.some((z) => insideCrushZone(z, p))) struck.push(p);
    this.applyDestruction(-1, change);
    // One building coming down hurts a soldier once, however many pieces land on them.
    for (const p of struck) {
      if (this.tick - (crushedAt.get(p) ?? -Infinity) < collapseRepeatTicks) continue;
      crushedAt.set(p, this.tick);
      this.damage(p, collapseDamage, -1, null, { kind: "collapse", weapon: "Falling masonry", from: { ...change.at } });
    }
  }
  // Craters carved this tick that settle next tick.
  private settling: { actor: number; settle: () => DestructionChange | null }[] = [];
  // Inside a tick: a blast set off from outside one (tools, tests) settles at once.
  private stepping = false;
  private applyDestruction(actor: number, change: DestructionChange) {
    igniteFromChange(this.fires, this.map, change, this.tick);
    if (change.geometry === false) {
      // Cosmetic tree damage advances the global destruction revision, but does
      // not change walkability. Preserve a graph pending a local rebuild instead
      // of discarding all its directed checks on the next path request.
      const memo = navigationSegments.get(this.map);
      if (memo && memo.revision === change.revision - 1) memo.revision = change.revision;
      const cached = navigation.get(this.map),
        pending = navigationWork.get(this.map);
      carryClosestMemo(this.map, cached, change.revision, { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity });
      if (cached?.revision === change.revision - 1) cached.revision = change.revision;
      if (pending) pending.revision = change.revision;
      this.collision.updateWorld?.(change);
      this.emit({ type: "destruction", actor, change });
      return;
    }
    const bounds = navigationChangeBounds(this.map, change),
      cells = navigationChangeBounds(this.map, change, true);
    invalidateNavigationSegments(this.map, change, cells, bounds);
    carryClosestMemo(this.map, navigation.get(this.map), change.revision, cells);
    // Keep the last complete graph available while new checks are scheduled.
    // Completed local checks survive cancellation by overlapping shell edits.
    if (this.navigationRestart && navigationWork.delete(this.map)) battlePerformance.count("navigationRestarts");
    this.collision.updateWorld?.(change);
    checkEmplacementSupport(this);
    for (const p of this.players) {
      let previous: Vec = p;
      // A crater settling (src/destruction.ts) only eases the bowl the blast
      // just cut, and that blast already sent the soldiers over it to plan
      // again: a second time a tick later held them up twice per shell.
      const affected =
        change.kind !== "settle" &&
        (!bounds ||
          p.path.some((point) => {
            const touches = navigationSegmentTouches(previous, point, bounds);
            previous = point;
            return touches;
          }));
      if (affected) {
        p.path = [];
        p.nextThink = this.tick + (p.id % 30);
      }
      if (p.mantle) {
        const m = p.mantle;
        if (
          Math.abs(supportHeight(m.from.x, m.from.z, this.map, m.from.y + 0.05) - m.from.y) < 0.02 &&
          Math.abs(supportHeight(m.to.x, m.to.z, this.map, m.to.y + 0.05) - m.to.y) < 0.02 &&
          !bodyBlocked(m.to.x, m.to.z, m.to.y, 0.45, this.map)
        )
          continue;
        p.mantle = null;
        p.landedAt = this.tick;
      }
      const ground = supportHeight(p.x, p.z, this.map, p.y + 0.23, 0.45);
      if (!p.hop && !p.fall) {
        if (p.hp > 0 && p.y - ground > 0.23) this.startFall(p);
        else p.y = ground;
      }
    }
    this.emit({ type: "destruction", actor, change });
  }
}
// A flaming site biting the timber it sits on and touches.
const timberFireBite = {
  kind: "flame",
  radius: 0,
  damage: 0,
  structuralRadius: fireRules.reach,
  structuralDamage: fireRules.bite,
  craterRadius: 0,
  craterDepth: 0,
  terrainReach: 0,
};
