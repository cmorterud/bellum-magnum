import { advanceSwingBridges, swingWinchGoal } from "./swing-bridge";
import { swimRules, swimming } from "./swimming";
import { forwardDeployment } from "./deployment";
import { frontSpawn } from "./spawn-front";
import { fireFieldGun, isFieldGun, placeFieldGuns, rayShields } from "./field-guns";
import { advanceEmplacements, checkEmplacementSupport, damageEmplacements, dismount, emplacementCommand, emplacementView, mountedGun, operateGun, type Emplacement } from "./emplacements";
import { damageAt, soldierHealth, type HitZone } from "./weapon-stats";
import {rememberWound,reportDeath,type DamageDetails,type Wound,type DeathReport} from "./combat-history";
import { recordHit, type HitRecord, type WoundMark } from "./hit-reaction";
import { advanceStretchers, carried, createStretchers, stretcherBotCommand, stretcherRules, type StretcherEvent, type StretcherState } from "./stretcher";
import { advanceDowned, downedBotCommand, downedRules, dressBotCommand, putDown, rescueBotCommand, restrainDowned, targetable, updateDressing, updateTending, woundsInstead, type Downed, type DownedEvent, type DownedFate, type Tending } from "./downed";
import { pitchedBoxRay } from "./box-geometry";
import { NavigationEdges, type NavigationBounds } from "./navigation-edges";
import { battlePerformance } from "./battle-performance";
import { advanceBoundary, boundaryRules, type BoundaryWarning } from "./boundary";
import { advanceFires, createFires, fireRules, igniteFromChange, type FireState } from "./timber-fire";
import { advanceGas, botGasTarget, createGasState, escapeGas, requestGasStrike, resetGas, type GasEscape, type GasEvent, type GasMask, type GasState } from "./gas";
import { reactToThreat, reactionCoverCommand, braceCommand, type CombatReaction, type CombatCover } from "./combat-reaction";
import { weaponDesign } from "./weapon-design";
import { reloadCue, switchPose, switchRules, updateAimMotion } from "./weapon-handling";
import { freshArtilleryAudit } from "./artillery-audit";
import { antiTankBotAim, antiTankHunt, blockAntiTankHunt } from "./anti-tank";
import { emplacementBotCommand } from "./bot-emplacement";
import { nestBotCommand } from "./bot-nest";
import { sidecarBotCommand } from "./bot-sidecar";
import { fieldGunBotCommand, fieldGunPost } from "./bot-field-gun";
import { mortarBotCommand } from "./bot-mortar";
import { respectTarget } from "./bot-engage";
import { holdStance, holdsUnderContact } from "./bot-contact";
import { unstick } from "./bot-unstick";
import { advanceMortars, createMortarState, mortarMap, operateMortar, type MortarState } from "./mortar";
import { floodAt, rainPace, supportsRain } from "./weather";
import { advanceTanks, bulletOnTank, createTanks, crewOnRespawn, crewTank, explosionOnTanks, keepClearOfTanks, leave as leaveTank, operateTank, rayTanks, tankBotCommand, tankInteraction, type TankEvent, type TankState } from "./tanks";
import { advanceSidecars, bulletOnSidecar, createSidecars, explosionOnSidecars, keepClearOfSidecars, operateSidecar, raySidecars, rideOf, sidecarInteraction, type SidecarEvent, type SidecarState } from "./sidecar";
import { advanceArmoury, createArmoury, layOutArmoury, type ArmouryState } from "./map-armoury";
import { createWeaponDrops, dropOnDeath, advanceWeaponDrops, pickUpWeapon, wakeWeaponDrops, type WeaponDropState } from "./weapon-drops";
import { createFlames, pickupFlame, canDropEmptyFlame, dropFlame, advanceFlames, fireFlame, evadeFlame, type FlameState } from "./flamethrower";
import { grenadeLook } from "./grenade-look";
import { advancePeriscope, breakMirror, mirrorOnPath, periscopeEye, periscopeLift, periscopeRaised, periscopeRules, type PeriscopeState } from "./periscope";
import { equipLoadout, kitFor, lightMachineGuns, loadoutIds, switchWeapon, factionFor, factions, rosterLoadout, type FactionId, type Loadout, type WeaponSlot, type WeaponState } from "./loadouts";
import { kitIssued, scopedAtPerches } from "./issued-kits";
import {
  planVillageMove,
  villageSpawn,
  villageSteering,
  villageCover,
  screenCrossing,
  usesVillageTactics,
  type VillagePlan,
} from "./village-tactics";
import { nearestCandidates } from "./navigation-nearest";
import { hiveSoldier, rememberTarget, scoredTarget } from "./hive-soldier";
import { searchGraph, searchWork } from "./navigation-search";
import { BotScheduler, botWorkRules, dueOn } from "./bot-scheduler";
import { advancePicture, createPicture, observePicture, reportSighting, type Picture } from "./hive-picture";
import { moraleBotCommand, observeMorale } from "./hive-morale";
import {
  startMelee,
  cancelMelee,
  meleeMovement,
  advanceMelee,
  botMeleeIntent,
  type MeleeAttack,
} from "./melee";
import {
  freshAwareness,
  awarenessSample,
  canNotice,
  observeTarget,
  turnToward,
  angleDelta,
  semiAutoIntent,
  type Awareness,
} from "./awareness";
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
import { smokeBlocks, smokeRules, type SmokeCloud } from "./smoke";
import { burstRadius, sightLimit, type Burst } from "./night";
import { advanceFlares, botFlareTarget, createFlareState, requestFlare } from "./flares";
import { weaponAim, recoverRecoil, kickRecoil } from "./recoil";
import { addShotHeat, barrelReady, botHoldsFire, canOverheat, coolBarrel, type BarrelHeat } from "./weapon-heat";
import { hipFireOffset, maskBlocksAim, maskedBotAim } from "./hip-fire";
import { lmgBrace, lmgStride } from "./lmg-handling";
import { firstPersonView, viewMuzzle } from "./player-view";
import {
  suppressNearMiss,
  suppressionCommand,
  suppressionRules,
} from "./suppression";
import { createAssaultState, advanceAssaults, assaultCommand } from "./assault";
import {
  createArtilleryState,
  requestArtillery,
  advanceArtillery,
  botArtilleryTarget,
  evadeArtillery,
  artilleryRules,
  type ArtilleryEvade,
} from "./artillery";
import { advanceZeroHour, createZeroHour, zeroHourBotCommand } from "./zero-hour";
import { columnBotCommand } from "./grey-columns";
import { advanceOpeningShelling, createOpeningShelling } from "./opening-shelling";
import { insideCrushZone, kitCrushZone, kitFall } from "./kit-fall";
import { hillHeight,
  blocked,
  invalidateCoverLookup,
  dist,
  industrialMap,
  groundHeight,
  supportHeight,
  bodyBlocked,
  moveOnMap,
  mantleLanding,
  mantleRoute,
  walkSegment,
  navigationStep,
  breachVault,
  terrainPatchSize,
  terrainResolution,
  playArea,
  inWire,
  type Vec,
  type Box,
  type MapDefinition,
  trenchGround,
  swimmingAt,
  canalDepthInto,
  walkWork,
} from "./map";
import {
  runtimeMap,
  runtimeSource,
  deformExplosion,
  destructibles,
  damageVegetation,
  advanceStructuralFailures,
  grenadeExplosionProfile,
  type DestructionChange,
  type ExplosionProfile,
} from "./destruction";
import {
  serviceRifleAction,
  rosterWeapon,
  weaponProfiles,
  weaponProfile,
  equippedStats,
  weaponMount,
  type WeaponKind,
} from "./weapons";
import { dominationRules, dominationPost, dominationScoreLimit, flagOccupant } from "./domination";
import { advanceCtf, createCtf, ctfBotCommand, ctfCommand, ctfGoal, ctfGoalUnroutable, ctfRules, type CtfEvent, type CtfState } from "./ctf";
import { terrainRayCeiling } from "./terrain-ray-bounds";
import { advanceOffensive, createOffensive, objectiveOpen, offensiveDuration, respawnTicks, teamSpawn, type OffensiveState } from "./offensive";
import { advanceReinforcements, createReinforcements, reinforcementsLeft, takeReinforcement, type ReinforcementState } from "./reinforcements";
import type { Work } from "./sliced-work";
import type { HitHistory, HitPose } from "./lag-compensation";
import {
  advanceTactics, audible, checkCorners, collapseEscape, createTactics, dangerCost, formUp, grenadeCommand, heard, listen,
  observeTactics, overwatchHold, reloadCallout, reportContact, squadContact, squadObjective, stackAtDoor,
  suppressiveFire, squadFeatures, squadOf, threatScore, type CalloutLine, type Tactics,
} from "./squads";
import { flankPoint, flankUnreachable } from "./hive-section";
import { stormFireMission, stormPoint, stormSmoke, storming } from "./hive-storm";
import {
  advanceCharges, chargeCommand, chargeRules, charging, createChargeState, observeCharges, blowWhistle, startLoneCharge,
  type ChargeEvent, type ChargeState, type Shaken, type SoldierCharge,
} from "./charge";
export type Team = "blue" | "red";
export type V3 = Vec & { y: number };
export interface CollisionWorld {
  setMap?(map: MapDefinition): void;
  updateWorld?(change: DestructionChange): void;
  move(from: Vec, delta: Vec): Vec;
  ray(from: V3, to: V3): number; // nearest world obstruction, fraction [0,1]
}
export interface Command {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  sprint: boolean;
  aim: boolean;
  fire: boolean;
  reload: boolean;
  mantle: boolean;
  grenade: boolean;
  artillery?: Vec & { area?: boolean };
  // Night maps: send up a flare over this point (src/flares.ts).
  flare?: Vec & { area?: boolean };
  smoke?: boolean;
  melee?: boolean;
  crouch?: boolean;
  // Wanted flat on the belly (src/crouch.ts proneRules); wins over crouch.
  prone?: boolean;
  firstPerson?: boolean;
  equip?: WeaponSlot;
  loadout?: Loadout;
  interact?: boolean;
  deployGun?: boolean;
  packGun?: boolean;
  redeploy?: boolean;
  // Pressed this tick: put the gas mask on or take it off; call gas shells.
  gasMask?: boolean;
  gasStrike?: Vec & { area?: boolean };
  // Bots only: launch speed for a planned short or lobbed frag.
  throwSpeed?: number;
  // Blow the whistle for a squad bayonet charge (src/charge.ts).
  whistle?: boolean;
  // Raw drive keys for a tank commander: forward/back and steer (src/tanks.ts).
  // On a mortar, forward/back wind the range card.
  // A vehicle's throttle and wheel keys; toward, when set, is the camera's
  // heading, and a patrol car's driver goes where he looks (src/sidecar.ts).
  drive?: { throttle: number; turn: number; toward?: number };
  // Bots on a mortar: the range they want the tube laid at (src/mortar.ts).
  mortarRange?: number;
  // At a field gun: load this round next (src/field-guns.ts).
  shell?: import("./field-gun-stats").FieldGunShell;
}
export const idle = (): Command => ({
  x: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  sprint: false,
  aim: false,
  fire: false,
  reload: false,
  mantle: false,
  grenade: false,
});
const localPlayerIds = [0] as const;
export const grenadeFuseTicks = 90;
export const grenadeBlastRadius = grenadeExplosionProfile.radius;
export const grenadeRadius = 0.12;
export const collapseDamage = 50;
// Ticks after a soldier is hit by falling masonry before more can hurt them.
export const collapseRepeatTicks = 60;
const crushedAt = new WeakMap<Soldier, number>();
// The crossing part of a vault, and the tucked body's height above its root.
export const vaultTuck = { from: 0.25, to: 0.85, height: 1.3 };
export const timberPassDamage = 0.5;
// A thin timber partition the round has just struck, and where it exits.
export function timberPassage(map: MapDefinition, at: V3, d: V3): V3 | null {
  const length = Math.hypot(d.x, d.y, d.z);
  if (length < 1e-6) return null;
  const u = { x: d.x / length, y: d.y / length, z: d.z / length };
  const panel = map.boxes.find(b => b.kind === "wood" && b.architecture?.part === "wall" && !b.architecture.mansard &&
    Math.min(b.w, b.d) <= 0.2 && Math.abs(at.x - b.x) <= b.w / 2 + 0.03 && Math.abs(at.z - b.z) <= b.d / 2 + 0.03 &&
    at.y >= (b.baseY ?? 0) - 0.03 && at.y <= (b.baseY ?? 0) + b.h + 0.03);
  if (!panel) return null;
  let exit = Infinity;
  for (const [p, v, low, high] of [[at.x, u.x, panel.x - panel.w / 2, panel.x + panel.w / 2], [at.y, u.y, panel.baseY ?? 0, (panel.baseY ?? 0) + panel.h],
    [at.z, u.z, panel.z - panel.d / 2, panel.z + panel.d / 2]] as const)
    if (Math.abs(v) > 1e-9) exit = Math.min(exit, ((v > 0 ? high : low) - p) / v);
  // A grazing round skims along the panel rather than through it.
  if (!(exit >= 0) || exit > 0.6) return null;
  return { x: at.x + u.x * (exit + 0.02), y: at.y + u.y * (exit + 0.02), z: at.z + u.z * (exit + 0.02) };
}
// Throws fly 1.5x faster than they once did along the same arcs: speed is
// scaled by 1.5 and gravity by 1.5^2, so every throw still lands where it
// used to, only sooner.
export const grenadeSpeed = 30;
export const grenadeGravity = 22.5;
export const smokeSpeed = 19.5;
export const minThrowSpeed = 6;
export interface Grenade extends V3 {
  kind?: "smoke";
  id: number;
  actor: number;
  team: Team;
  vx: number;
  vy: number;
  vz: number;
  bornAt: number;
  explodeAt: number;
}
export const projectileSpeed = weaponProfiles.rifle.projectileSpeed;
// How far any carried or mounted round flies before it is spent: past the
// longest shot any battlefield allows (Sawmill Valley's diagonal, dead zone
// and all, is about 444 m; Spring Offensive's about 380 m). Rounds that leave
// the battlefield are dropped sooner.
export const projectileRange = 450;
// How far bots pick and fire at a target, whatever the round could reach:
// they stay intelligent but not deadly at range (each map's engagementRange
// is at most this).
export const botEngagementCap = 59;
// Ypres's lines stand ~95 m apart: there (Cody, 2026-12-07) bots open fire
// out to botLongRange.reach, their long shots loosened by botLongAim.
export const botReach = (map: Pick<MapDefinition, "layoutWiden">, settings: Pick<BotSettings, "engagementRange">) =>
  Math.min(map.layoutWiden ? botLongRange.reach : botEngagementCap, settings.engagementRange);
// Where a bot's sights converge with its barrel when nothing nearer is under
// them: the old 60 m reach, which its aim was tuned against.
export const botSightReach = 60;
// Near misses suppress only over a round's first stretch, the old reach the
// bots' nerve was tuned for: a spent round cracking over a far trench would
// pin men who are not in the fight and stall every battle.
export const suppressionReach = 60;
// A round climbing this high above the battlefield can strike nothing more.
export const projectileCeiling = 120;
// A round past the battlefield's edge, or climbing above anything it could
// strike, flies on unseen; drop it so long reach costs nothing there.
export function spentRound(map: MapDefinition, shot: { x: number; y: number; z: number; vy: number }) {
  return Math.abs(shot.x) > map.width / 2 + 2 || Math.abs(shot.z) > map.depth / 2 + 2 ||
    (shot.y > projectileCeiling && shot.vy >= 0);
}
export const rifleHeight = (map: MapDefinition, p?: Soldier) =>
  Math.max(0.3, (map.terrain ? 1.65 : 1.45) - stanceDrop(p));
// Where a bot looks for and aims at an enemy. A raised periscope rifle shows
// only its mirror over the parapet, so that is what draws the fire.
export const exposedAimHeight = (map: MapDefinition, p?: Soldier) =>
  p?.periscope && !p.periscope.broken && p.periscope.lift > 0.05
    ? eyeHeightOf(p) + p.periscope.lift + periscopeRules.mirrorAbove
    : Math.max(0.25, (map.terrain ? 1.65 : 1.25) - stanceDrop(p));
export function firingPosition(g: Game, p: Soldier): Vec | undefined {
  const positions = g.map.terrain?.firingPositions?.filter(
    (position) => position.team === p.team,
  );
  // Attacking in attack and defend (only Ypres has firing steps), a side
  // files up to the launch points along its front trench instead, ready to
  // go over in waves at the whistle (src/assault.ts).
  if (g.offensive?.attacker === p.team && positions?.length) {
    // Men already across fight along the enemy trench to the next flag. A man
    // still on the home side when the side starts deploying across (he
    // spawned a moment before the phase fell) goes to a launch point like any
    // other: no walking route crosses, and without one he stood in the rear
    // trench for the rest of his life.
    if ((p.team === "blue" ? p.x : -p.x) > 0) return undefined;
    const front = g.map.terrain!.trenchLines?.find((l) => l.team === p.team && l.role === "front");
    if (!front?.sections.length) return undefined;
    // Eight men to a launch point, the points those facing the flags under
    // attack, so each wave goes over together where it counts.
    const open = (g.offensive.phases[g.offensive.phase] ?? []).map((i) => g.sectors[i]);
    const facing = (q: { z: number; stepZ?: number }) => Math.min(...open.map((f) => Math.abs((q.stepZ ?? q.z) - f.z)), Infinity);
    const points = Math.max(1, Math.min(front.sections.length, Math.ceil(g.teamSize / 8)));
    const chosen = [...front.sections].sort((a, b) => facing(a) - facing(b)).slice(0, points);
    const section = chosen[p.teamIndex % chosen.length], side = p.team === "blue" ? -1 : 1;
    return { x: section.x - side * 2, z: section.stepZ ?? section.z };
  }
  const original = positions?.[p.teamIndex % positions.length];
  const flagPost = dominationPost(g, p, original);
  if (flagPost) return flagPost;
  if (p.forwardPost) return p.forwardPost;
  if (!original || !g.map.destruction?.revision) return original;
  const intact = (v: Vec) =>
    groundHeight(v.x, v.z, g.map) - hillHeight(v.x, v.z, g.map) + rifleHeight(g.map) >=
    g.map.terrain!.bankHeight + 0.04;
  if (intact(original)) return original;
  return (
    positions!
      .filter(intact)
      .sort((a, b) => dist(a, original) - dist(b, original))[0] ?? original
  );
}
export interface Projectile extends V3 {
  origin?: V3;
  // Set when the round strikes a soldier, for the hit's body reaction.
  zone?: HitZone;
  weapon?: WeaponKind;
  weaponId?: string;
  damage?: number;
  suppressed?: number[];
  id: number;
  actor: number;
  team: Team;
  vx: number;
  vy: number;
  vz: number;
  remaining: number;
  bornAt: number;
  // Set once a round has passed through a timber partition.
  penetrated?: boolean;
  // Co-op: judged against the soldiers as they stood this many ticks ago,
  // where the shooter's screen showed them (src/lag-compensation.ts).
  rewind?: number;
}
export interface Mantle {
  vault?: boolean;
  // Ground speed (m/s) carried in from the run-up and out onto the landing, so
  // the body flows into and out of the climb instead of stopping dead.
  entry?: { x: number; z: number };
  exit?: { x: number; z: number };
  from: V3;
  to: V3;
  edge: V3;
  yaw: number;
  startTick: number;
  endTick: number;
}
export interface Hop {
  startTick: number;
  height: number;
  velocity: number;
  originY: number;
}
export interface Fall {
  startTick: number;
  velocity: number;
}
export const hopGravity = 16;
// Apex of a Space hop above its takeoff, in meters: 50% above the original 0.45 m.
export const hopHeight = 0.68;
export const hopSpeed = Math.sqrt(2 * hopGravity * hopHeight);
export const smooth = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (3 - 2 * u);
};
export const mantleProgress = (m: Mantle, tick: number) =>
  Math.max(0, Math.min(1, (tick - m.startTick) / (m.endTick - m.startTick)));
// Root height represents a standing base. Tucked legs lift the actual feet while crossing.
export function mantleFootLift(m: Mantle, tick: number): number {
  const t = mantleProgress(m, tick);
  if(m.vault)return .45*smooth((t-.16)/.22)*(1-smooth((t-.78)/.22));
  return m.to.y > m.from.y
    ? 0.45 * smooth((t - 0.34) / 0.28) * (1 - smooth((t - 0.82) / 0.18))
    : 0.45 * smooth(t / 0.2) * (1 - smooth((t - 0.45) / 0.37));
}
export function mantlePosition(m: Mantle, tick: number): V3 {
  const t = mantleProgress(m, tick);
  const length = Math.hypot(m.to.x - m.from.x, m.to.z - m.from.z);
  const dx = (m.to.x - m.from.x) / Math.max(length, 0.001);
  const dz = (m.to.z - m.from.z) / Math.max(length, 0.001);
  const up = m.to.y > m.from.y;
  const approach = { x: m.edge.x - dx * 0.34, z: m.edge.z - dz * 0.34 };
  const points: { t: number; p: V3 }[] = m.vault
    ? [
      {t:0,p:m.from},
      {t:.18,p:{x:m.edge.x-dx*.65,z:m.edge.z-dz*.65,y:m.from.y}},
      {t:.4,p:{x:m.edge.x-dx*.65,z:m.edge.z-dz*.65,y:Math.max(m.from.y,m.edge.y-.2)}},
      {t:.78,p:{...m.to,y:Math.max(m.to.y,m.edge.y-.2)}},
      {t:1,p:m.to},
    ]
    : up ? [
        { t: 0, p: m.from },
        { t: 0.16, p: { ...approach, y: m.from.y } },
        {
          t: 0.34,
          p: {
            ...approach,
            y: m.from.y + Math.min(0.55, (m.to.y - m.from.y) * 0.45),
          },
        },
        {
          t: 0.62,
          p: {
            x: m.edge.x - dx * 0.18,
            z: m.edge.z - dz * 0.18,
            y: m.to.y - 0.25,
          },
        },
        {
          t: 0.82,
          p: {
            x: m.edge.x + dx * 0.5,
            z: m.edge.z + dz * 0.5,
            y: m.to.y - 0.25,
          },
        },
        { t: 1, p: m.to },
      ]
    : [
        { t: 0, p: m.from },
        { t: 0.2, p: { ...approach, y: m.from.y - 0.2 } },
        {
          t: 0.45,
          p: {
            x: m.edge.x + dx * 0.5,
            z: m.edge.z + dz * 0.5,
            y: m.from.y - 0.25,
          },
        },
        { t: 0.82, p: { ...m.to, y: m.to.y + 0.06 } },
        { t: 1, p: m.to },
      ];
  // One smooth curve through the keyframes (monotone cubic per axis): the body
  // keeps moving through each one instead of easing to a stop at every key, and
  // never overshoots past a key into the wall it is climbing.
  const seconds = (m.endTick - m.startTick) / 30;
  const start = { x: (m.entry?.x ?? 0) * seconds, y: 0, z: (m.entry?.z ?? 0) * seconds };
  const end = { x: (m.exit?.x ?? 0) * seconds, y: 0, z: (m.exit?.z ?? 0) * seconds };
  // Height stays strictly monotone between keys (never dips under the ground or
  // rises past the lip); ground position flows through the corners, so the body
  // is always going somewhere rather than parking at a key.
  const axis = (k: "x" | "y" | "z") =>
    monotoneCubic(points.map((q) => q.t), points.map((q) => q.p[k]), start[k], end[k], t, k === "y");
  return t >= 1 ? { ...m.to } : { x: axis("x"), y: axis("y"), z: axis("z") };
}
// Cubic Hermite through (ts, vs) at t, with the given end slopes (value per
// unit t). Monotone (Fritsch-Carlson): no segment overshoots its keys. Not
// monotone: Catmull-Rom slopes, so motion carries through a key where one side
// is flat, with a bounded overshoot.
export function monotoneCubic(ts: number[], vs: number[], startSlope: number, endSlope: number, t: number, monotone = true): number {
  const n = ts.length;
  if (t <= ts[0]) return vs[0];
  if (t >= ts[n - 1]) return vs[n - 1];
  const delta = (i: number) => (vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]);
  const limit = (slope: number, d: number) =>
    d === 0 || Math.sign(slope) !== Math.sign(d) ? 0 : Math.sign(d) * Math.min(Math.abs(slope), 3 * Math.abs(d));
  const slopes = ts.map((_, i) => {
    if (i === 0) return limit(startSlope, delta(0));
    if (i === n - 1) return limit(endSlope, delta(n - 2));
    const a = delta(i - 1), b = delta(i);
    if (!monotone) {
      const slope = (vs[i + 1] - vs[i - 1]) / (ts[i + 1] - ts[i - 1]), bound = 3 * Math.max(Math.abs(a), Math.abs(b));
      return Math.max(-bound, Math.min(bound, slope));
    }
    if (a === 0 || b === 0 || Math.sign(a) !== Math.sign(b)) return 0;
    // Weighted harmonic mean keeps each segment monotone.
    const wa = 2 * (ts[i + 1] - ts[i]) + (ts[i] - ts[i - 1]);
    const wb = (ts[i + 1] - ts[i]) + 2 * (ts[i] - ts[i - 1]);
    return (wa + wb) / (wa / a + wb / b);
  });
  let i = 0;
  while (t > ts[i + 1]) i++;
  const h = ts[i + 1] - ts[i], u = (t - ts[i]) / h, u2 = u * u, u3 = u2 * u;
  return (2 * u3 - 3 * u2 + 1) * vs[i] + (u3 - 2 * u2 + u) * h * slopes[i]
    + (-2 * u3 + 3 * u2) * vs[i + 1] + (u3 - u2) * h * slopes[i + 1];
}
// How long a climb, vault or drop takes, in ticks: quick, a little longer for a
// tall bank (a 2.4 m trench wall takes about 0.75 s, not the old 1.2 s).
export function mantleTicks(from: V3, to: V3, vault?: boolean): number {
  if (vault) return 17;
  const rise = to.y - from.y;
  return rise > 0 ? Math.round(Math.max(16, Math.min(23, 16 + rise * 3))) : 15;
}
// How far either side of the climb's heading the eye may look while climbing.
export const mantleLookLimit = 1.3;
export const wrapAngle = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
// The look yaw, held within mantleLookLimit of the climb's heading (keeps winding).
export function mantleLook(m: Pick<Mantle, "yaw">, yaw: number): number {
  const d = wrapAngle(yaw - m.yaw);
  return yaw - d + Math.max(-mantleLookLimit, Math.min(mantleLookLimit, d));
}
// Speed carried onto the landing: walking pace or the run-up's, whichever is
// more, capped below a sprint.
// The body faces the climb while the hands are on the ledge, turning from
// and back to where the soldier looks at either end, so it never snaps round.
export function mantleBodyYaw(m: Mantle, look: number, tick: number): number {
  const t = mantleProgress(m, tick);
  const onLedge = smooth(t / 0.2) * (1 - smooth((t - 0.65) / 0.35));
  return look - wrapAngle(look - m.yaw) * onLedge;
}
export const mantleExitSpeed = (entrySpeed: number) => Math.min(5.5, Math.max(3.2, entrySpeed));
export interface Soldier extends Vec {
  // Unarmed model for the scripted Training Grounds instructor.
  unarmed?: boolean;
  // A Training Grounds straw sack on its frame (src/training.ts): drawn as a
  // dummy, never killed, never moved.
  strawDummy?: boolean;
  melee: MeleeAttack | null;
  nextMelee: number;
  meleeHeld: boolean;
  meleeThreat: { target: number; since: number; lastTick: number } | null;
  staggerAt: number;
  staggerUntil: number;
  weapon: WeaponKind;
  weaponId?: string;
  weaponChange?: {tick:number;from:WeaponKind;fromId?:string;fromSlot?:WeaponSlot;startLower?:number};
  faction?: FactionId;
  mountedGun?: number;
  // The tank this soldier is crewing (src/tanks.ts).
  tank?: number;
  // The sidecar motorcycle this soldier rides (src/sidecar.ts).
  sidecar?: number;
  emplacementLost?: boolean;
  packedEmplacement?: { ammo: number; reserve: number; hp: number; range?: number };
  loadout?: Loadout;
  pendingLoadout?: Loadout;
  equippedSlot?: WeaponSlot;
  inventory?: Record<WeaponSlot, WeaponState>;
  // The weapon in hand fell at death (src/weapon-drops.ts): draw the body without it.
  weaponDropped?: boolean;
  // Carrying a weapon taken from the ground; the next life brings the chosen kit's own.
  scavenged?: boolean;
  commandInteractHeld?: boolean;
  aimMotion?: {tick:number;from:number;to:number;duration:number};
  aimSince?: number;
  flameKit?: number;
  flamePrimary?: WeaponState;
  burnUntil?: number;
  burnSource?: number;
  burnTeam?: Team | null;
  burnFrom?: V3;
  lastFlameHitAt?: number;
  flameThreatUntil?: number;
  flameThreatFrom?: V3;
  crouched: boolean;
  // Flat on the belly; a prone soldier is also crouched. proneAt: the tick
  // the last change of stance (down or up) began.
  prone: boolean;
  proneAt: number;
  // Bots: gone to ground in the open under fire until this tick (src/combat-reaction.ts).
  groundUntil?: number;
  nextGround?: number;
  y: number;
  teamIndex: number;
  mantle: Mantle | null;
  hop: Hop | null;
  fall: Fall | null;
  nextHop: number;
  landedAt: number;
  nextMantle: number;
  id: number;
  team: Team;
  hp: number;
  ammo: number;
  reserve: number;
  grenades: number;
  smokes: number;
  botSmokeReadyAt: number;
  suppression: number;
  combatReaction?: CombatReaction | null;
  combatCover?: CombatCover | null;
  // Presentation only (src/hit-reaction.ts): the last hit that didn't kill, for
  // the flinch, and where the soldier has been wounded, for the dark patches.
  // Nothing in the simulation reads these.
  lastHit?: HitRecord | null;
  woundMarks?: WoundMark[];
  nextCombatReaction?: number;
  nextCombatCover?: number;
  duckUntil: number;
  nextDuck: number;
  nextNearMiss: number;
  suppressionShelter: Vec | null;
  assaultId: number | null;
  forwardPost: Vec | null;
  throwUntil: number;
  throwAction: { startTick: number; releaseTick: number; smoke: boolean; released: boolean } | null;
  nextGrenade: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  reloadAt: number;
  nextShot: number;
  triggerHeld: boolean;
  triggerPressed: boolean;
  awareness: Awareness;
  aimBloom: number;
  // The periscope rifle's frame: how high it is raised, and whether its mirror is smashed.
  periscope?: PeriscopeState;
  recoilPitch: number;
  recoilYaw: number;
  recoilShots: number;
  lastShotAt: number;
  // Heat of the carried primary's barrel (src/weapon-heat.ts).
  barrel: BarrelHeat;
  respawnAt: number;
  protectedUntil: number;
  // Set while outside the play area; see boundary.ts.
  boundaryWarning?: BoundaryWarning | null;
  kills: number;
  assists: number;
  recentDamage?: Wound[];
  lastDeath?: DeathReport;
  deaths: number;
  captures: number;
  command: Command;
  objective: number;
  // The forward deployment point (a home flag id) this player chose, if any.
  deployAt?: string;
  villagePlan?: VillagePlan | null;
  path: Vec[];
  nextThink: number;
  target: number;
  spottedAt: number;
  focusUntil: number;
  distractedUntil: number;
  // The enemy a bot was fighting when its attention broke (src/bot-engage.ts).
  distractedFrom: number;
  mode: string;
  artilleryEvade: ArtilleryEvade | null;
  // Bayonet charges and the shock of one arriving (src/charge.ts).
  charge?: SoldierCharge | null;
  shaken?: Shaken | null;
  nextLoneCharge?: number;
  gasMask?: GasMask | null;
  gasEscape?: GasEscape | null;
  gasClearSince?: number;
  gasNoticed?: number;
  // Wounded and down, bleeding out (src/downed.ts); once a life.
  downed?: Downed | null;
  downedThisLife?: boolean;
  // Dragging or bandaging a downed comrade.
  tending?: Tending | null;
  // Self-dressing a light wound: ticks held, and whether this life's is used.
  dressing?: number;
  dressed?: boolean;
  // Bots: the casualty this one is sent to help, and where to drag them.
  rescueOf?: number;
  rescueDrag?: { goal?: Vec; until: number };
  // Bearing a stretcher with a casualty on it (src/stretcher.ts).
  carrying?: boolean;
}
export interface Sector extends Vec {
  name?: string;
  id: string;
  home?: Team;
  control: number;
  owner: Team | null;
  contested: boolean;
  /** Soldiers of the one side moving the flag this tick (0 when contested or empty). */
  capturers?: number;
}
export interface BotSettings {
  awareness: boolean;
  reactionTicks: number;
  reactionJitterTicks: number;
  aimError: number;
  engagementRange: number;
  burstPeriodTicks: number;
  burstFireTicks: number;
  focusMinTicks: number;
  focusMaxTicks: number;
  distractionMinTicks: number;
  distractionMaxTicks: number;
  difficulty: Difficulty;
  // Squads, the commander and the other squad tactics; false keeps every
  // bot deciding alone, as before squads existed.
  squads: boolean;
  // Minimum gap between frag throws by one squad.
  grenadeGapTicks: number;
  // How long a squad remembers where a member last saw an enemy.
  squadMemoryTicks: number;
  overwatch: boolean;
  hearingRange: number;
  // Which bot brain runs. "legacy" is the priority cascade in this file;
  // "hive" builds each side's shared picture (src/hive-picture.ts) for the
  // chain of command being built on it. Until those layers land, "hive" bots
  // decide exactly as "legacy" ones do.
  brain: "legacy" | "hive";
  // The hive's links (src/hive-picture.ts): how long a report takes to reach
  // the side's shared picture, and how long the picture keeps it.
  linkDelayTicks: number;
  pictureMemoryTicks: number;
  // How hard losses and fire hit a hive soldier's nerve (src/hive-morale.ts):
  // every drain is multiplied by it.
  nerve: number;
  // Senses and fieldcraft (hive bots only; the legacy brain keeps the
  // defaults): how far a soldier spots an enemy, as a share of the map's
  // reach; the half-angle of his forward view; how far off a shot draws his
  // eye from outside it; and how much a post's cover counts when he picks one.
  sight: number;
  view: number;
  shotNotice: number;
  coverSense: number;
}
export type Difficulty = "recruit" | "regular" | "veteran";
// Profiles scale the map's own settings: reaction time and aim error are
// multiplied, the rest replace the defaults.
// Recruit reaction, measured on the full-size ladder (48 matches each,
// 2026-12-11): at 1.35 a Regular side beat a Recruit side in 60% of matches,
// at 1.5 in 65%, at 1.7 in 85%. The band aimed for is 65 to 80%.
export const difficultyProfiles: Record<Difficulty, {
  reaction: number; aim: number; grenadeGapTicks: number; squadMemoryTicks: number; overwatch: boolean; hearingRange: number;
  linkDelayTicks: number; pictureMemoryTicks: number; nerve: number;
  sight: number; view: number; shotNotice: number; coverSense: number;
}> = {
  recruit: { reaction: 1.6, aim: 1.35, grenadeGapTicks: 600, squadMemoryTicks: 75, overwatch: false, hearingRange: 10, linkDelayTicks: 90, pictureMemoryTicks: 300, nerve: 1.15, sight: 0.8, view: 0.9, shotNotice: 30, coverSense: 0.6 },
  regular: { reaction: 1, aim: 1, grenadeGapTicks: 240, squadMemoryTicks: 150, overwatch: true, hearingRange: 15, linkDelayTicks: 15, pictureMemoryTicks: 600, nerve: 1, sight: 1, view: 1.1, shotNotice: 40, coverSense: 1 },
  veteran: { reaction: 0.75, aim: 0.8, grenadeGapTicks: 150, squadMemoryTicks: 240, overwatch: true, hearingRange: 20, linkDelayTicks: 0, pictureMemoryTicks: 900, nerve: 0.75, sight: 1, view: 1.3, shotNotice: 50, coverSense: 1.3 },
};
export const difficulties = Object.keys(difficultyProfiles) as Difficulty[];
// Past `from` metres a bot's aim error grows by `per` of itself for every
// further `step` metres, on top of the angle already widening the miss.
export const botLongRange = { reach: 110, from: 60, step: 50, per: 1 };
export const botLongAim = (d: number) =>
  d > botLongRange.from ? 1 + (botLongRange.per * (d - botLongRange.from)) / botLongRange.step : 1;
export function botSettingsFor(map: MapDefinition, difficulty: Difficulty = "regular"): BotSettings {
  const base = {
    ...defaultBotSettings,
    ...(map.terrain?.firingPositions ? { engagementRange: 59, aimError: 0.04 } : {}),
    // Ypres's lines stand ~95 m apart: they trade fire across no man's land,
    // with the long shots loosened (botLongAim) so the crossing stays survivable.
    ...(map.layoutWiden ? { engagementRange: botLongRange.reach } : {}),
  };
  const profile = difficultyProfiles[difficulty] ?? difficultyProfiles.regular;
  return {
    ...base,
    brain: map.botBrain ?? base.brain,
    difficulty,
    reactionTicks: Math.round(base.reactionTicks * profile.reaction),
    reactionJitterTicks: Math.round(base.reactionJitterTicks * profile.reaction),
    aimError: base.aimError * profile.aim,
    grenadeGapTicks: profile.grenadeGapTicks,
    squadMemoryTicks: profile.squadMemoryTicks,
    overwatch: profile.overwatch,
    hearingRange: profile.hearingRange,
    linkDelayTicks: profile.linkDelayTicks,
    pictureMemoryTicks: profile.pictureMemoryTicks,
    nerve: profile.nerve,
    sight: profile.sight,
    view: profile.view,
    shotNotice: profile.shotNotice,
    coverSense: profile.coverSense,
  };
}
export const defaultBotSettings: BotSettings = {
  awareness: true,
  reactionTicks: 27,
  reactionJitterTicks: 18,
  aimError: 0.05,
  engagementRange: 40,
  burstPeriodTicks: 24,
  burstFireTicks: 15,
  focusMinTicks: 60,
  focusMaxTicks: 120,
  distractionMinTicks: 24,
  distractionMaxTicks: 54,
  difficulty: "regular",
  squads: true,
  grenadeGapTicks: 240,
  squadMemoryTicks: 150,
  overwatch: true,
  hearingRange: 15,
  linkDelayTicks: 15,
  pictureMemoryTicks: 600,
  nerve: 1,
  sight: 1,
  view: 1.1,
  shotNotice: 40,
  coverSense: 1,
  brain: "legacy",
};
export type Event = { id: number; tick: number } & (
  | {
      type: "botAttention";
      actor: number;
      target: number;
      phase: "acquired" | "lost" | "distracted";
      until: number;
    }
  | { type: "flare"; phase: "call" | "burst"; flare: number; actor: number; team: Team; at: Vec; burstAt: number; endsAt: number }
  | {
      type: "artilleryCall";
      actor: number;
      team: Team;
      mission: number;
      target: Vec;
      firstImpactAt: number;
      endsAt: number;
      radius: number;
      uncertainty?: number;
    }
  | {
      type: "artilleryLaunch";
      ambient?: boolean;
      actor: number;
      mission: number;
      shell: number;
      from: V3;
    }
  | {
      type: "artilleryImpact";
      ambient?: boolean;
      actor: number;
      mission: number;
      shell: number;
      at: V3;
      radius: number;
      hits: { target: number; damage: number }[];
    }
  | {
      type: "smokeBloom";
      actor: number;
      grenade: number;
      cloud: number;
      at: V3;
      expiresAt: number;
    }
  | {
      type: "botPosition";
      actor: number;
      objective: string;
      goal: Vec;
      cover: number;
      capture: boolean;
      reason:
        | "deploy"
        | "objective"
        | "stuck"
        | "underFire"
        | "coverLost"
        | "reposition";
    }
  | { type: "smokeEnd"; cloud: number }
  | { type: "suppression"; actor: number; source: number; level: number }
  | { type: "morale"; actor: number; state: import("./hive-morale").MoraleState; nerve: number }
  | { type: "combatReaction"; actor: number; kind: import("./combat-reaction").ReactionKind; from: V3; strength: number; pauseUntil: number; braceUntil: number }
  | { type: "reactionCover"; actor: number; phase: "move" | "arrived" | "resume"; kind: import("./combat-reaction").ReactionKind; goal: Vec }
  | {
      type: "nearMiss";
      actor: number;
      source: number;
      at: V3;
      distance: number;
    }
  | { type: "duck"; actor: number; phase: "start" | "end" }
  | {
      type: "assaultStart";
      mission: number;
      team: Team;
      members: number[];
      launch: Vec;
      route: Vec[];
      objective?: string;
    }
  | {
      type: "assaultProgress";
      mission: number;
      actor: number;
      stage: "crater" | "forwardCrater" | "trench";
      at: Vec;
    }
  | { type: "assaultEnd"; mission: number; team: Team; reached: number }
  | { type: "artilleryEnd"; mission: number }
  | { type: "artilleryEvade"; actor: number; mission: number; to: Vec }
  | { type: "destruction"; actor: number; change: DestructionChange }
  | {
      type: "grenadeThrow" | "smokeThrow";
      actor: number;
      grenade: number;
      from: V3;
      velocity: V3;
      explodeAt: number;
    }
  | { type: "grenadeBounce"; actor: number; grenade: number; at: V3 }
  | {
      type: "grenadeExplosion";
      actor: number;
      grenade: number;
      at: V3;
      radius: number;
      hits: { target: number; damage: number }[];
      // A trench mortar bomb's burst (src/mortar.ts).
      mortar?: boolean;
    }
  | {
      type: "fire";
      weapon?: WeaponKind;
      weaponId?: string;
      actor: number;
      projectile: number;
      from: V3;
      to: V3;
      recoil: { pitch: number; yaw: number };
      // Barrel heat after this round, and the owner of the mounted gun that fired it.
      heat?: number;
      emplacement?: number;
    }
  | { type: "overheat"; actor: number; at: V3; emplacement?: number }
  | {
      type: "impact";
      actor: number;
      projectile: number;
      at: V3;
      target: number | null;
      hit: boolean;
      // A round that struck a tank's plates, or a field gun's shield.
      tank?: number;
      shield?: boolean;
    }
  | {
      type: "melee";
      phase: "start" | "strike" | "end" | "cancel";
      actor: number;
      kind: MeleeAttack["kind"];
      target: number | null;
      at: V3;
      damage?: number;
      killed?: boolean;
      // Strike only: a blade into the body or only a limb past cover.
      zone?: "body" | "limb";
    }
  | {
      type: "weaponAction";
      actor: number;
      weaponId?: string;
      action: "boltOpen" | "boltClose" | "clip" | "holster" | "draw" | "magazineOut" | "magazineIn" | "rack" | "cylinderOpen" | "cylinderClose" | "cartridges";
    }
  | { type:"flamePickup"|"flameDrop";actor:number;kit:number;fuel:number }
  | { type:"weaponDrop";actor:number;weaponId:string }
  | { type:"weaponPickup";actor:number;weaponId:string;ammo:number;reserve:number;owner:number }
  | { type:"flame";actor:number;from:V3;to:V3;fuel:number;impact:boolean }
  | { type: "damage"; actor: number; source: number; amount?:number; at?:V3; from?:V3; kind?:DamageDetails["kind"]; weapon?:string; zone?:DamageDetails["zone"] }
  | { type: "death"; actor: number; report?:DeathReport; killer?: number; fate?: DownedFate }
  | DownedEvent
  | StretcherEvent
  | { type: "assist"; actor:number; target:number; damage:number }
  | { type: "respawn" | "reload"; actor: number }
  | { type: "hop"; actor: number; phase: "start" | "land"; at: V3 }
  | { type: "boundary"; actor: number; phase: "warning" | "clear" | "salvo"; deadline?: number }
  | GasEvent
  | { type: "mantle"; actor: number; phase: "start" | "end"; from: V3; to: V3 }
  | { type: "capture"; sector: string; team: Team }
  | { type: "neutralized"; sector: string; previous: Team; team: Team }
  | { type: "contested"; sector: string }
  | { type: "stance"; actor: number; crouched: boolean; prone?: boolean }
  | { type: "fall"; actor: number; phase: "start" | "land"; at: V3 }
  | {
      type: "score";
      points?: Record<Team, number>;
      held?: Record<Team, number>;
    }
  | { type: "end"; winner: Team | "draw" }
  | import("./reinforcements").ReinforcementEvent
  | import("./offensive").OffensiveEvent
  | import("./zero-hour").ZeroHourEvent
  | { type: "periscope"; phase: "broken"; owner: number; actor: number; at: V3 }
  | { type: "emplacement"; actor: number; phase: "deploy" | "mount" | "dismount" | "reload" | "pack" | "destroy"; owner: number }
  // Trench mortar bombs: leaving the tube, whistling down, bursting, or an
  // aim point refused for being on a deployment line.
  | { type: "mortar"; phase: "launch" | "whistle" | "impact" | "refused"; actor: number; owner: number; at: V3; bomb?: number; landsAt?: number; aim?: Vec; from?: V3; hits?: { target: number; damage: number }[] }
  | { type: "callout"; actor: number; line: CalloutLine; at: Vec }
  | TankEvent
  // A field gun (src/field-guns.ts): a round fired, the gun knocked out or
  // put right again.
  | { type: "fieldGun"; phase: "fire" | "knockedOut" | "restored"; gun: number; actor: number; at: V3; to?: V3; shell?: import("./field-gun-stats").FieldGunShell }
  | SidecarEvent
  | CtfEvent
  | ChargeEvent
);
type EventInput = Event extends infer E
  ? E extends Event
    ? Omit<E, "id" | "tick">
    : never
  : never;
export class TestCollision implements CollisionWorld {
  private boxBuckets?: {
    boxes: MapDefinition["boxes"];
    length: number;
    cells: Map<string, MapDefinition["boxes"]>;
  };
  constructor(public map: MapDefinition = industrialMap) {}
  setMap(map: MapDefinition) {
    this.map = map;
    this.boxBuckets = undefined;
    invalidateCoverLookup(map);
  }
  updateWorld(change: DestructionChange) {
    if (change.geometry !== false) {
      this.boxBuckets = undefined;
      invalidateCoverLookup(this.map);
    }
  }
  // Broad phase only: retain the exact existing slab and terrain intersections.
  // Most projectile/grenade sweeps touch one eight-meter cell, not every lining.
  private rayBoxes(minX: number, maxX: number, minZ: number, maxZ: number) {
    const x0 = Math.floor(minX / 8),
      x1 = Math.floor(maxX / 8),
      z0 = Math.floor(minZ / 8),
      z1 = Math.floor(maxZ / 8);
    if ((x1 - x0 + 1) * (z1 - z0 + 1) > 16) return this.map.boxes;
    let index = this.boxBuckets;
    if (
      !index ||
      index.boxes !== this.map.boxes ||
      index.length !== this.map.boxes.length
    ) {
      const cells = new Map<string, MapDefinition["boxes"]>();
      for (const box of this.map.boxes) {
        for (
          let x = Math.floor((box.x - box.w / 2) / 8);
          x <= Math.floor((box.x + box.w / 2) / 8);
          x++
        )
          for (
            let z = Math.floor((box.z - box.d / 2) / 8);
            z <= Math.floor((box.z + box.d / 2) / 8);
            z++
          ) {
            const key = `${x},${z}`,
              bucket = cells.get(key);
            if (bucket) bucket.push(box);
            else cells.set(key, [box]);
          }
      }
      index = { boxes: this.map.boxes, length: this.map.boxes.length, cells };
      this.boxBuckets = index;
    }
    if (x0 === x1 && z0 === z1) return index.cells.get(`${x0},${z0}`) ?? [];
    const boxes = new Set<MapDefinition["boxes"][number]>();
    for (let x = x0; x <= x1; x++)
      for (let z = z0; z <= z1; z++)
        for (const box of index.cells.get(`${x},${z}`) ?? []) boxes.add(box);
    return boxes;
  }
  move(p: Vec, d: Vec): Vec {
    // Decks stacked in the air need the support-aware walk the renderer uses.
    if (this.map.terrain || this.map.sky || this.map.fort) return moveOnMap(p, d, this.map);
    let x = p.x,
      z = p.z;
    if (!blocked(x + d.x, z, 0.5, this.map)) x += d.x;
    if (!blocked(x, z + d.z, 0.5, this.map)) z += d.z;
    return { x, z };
  }
  ray(a: V3, b: V3): number {
    let nearest = 1;
    const minX = Math.min(a.x, b.x),
      maxX = Math.max(a.x, b.x),
      minY = Math.min(a.y, b.y),
      maxY = Math.max(a.y, b.y),
      minZ = Math.min(a.z, b.z),
      maxZ = Math.max(a.z, b.z);
    // Exact slabs matter for short grenade sweeps and very thin timber panels.
    for (const box of this.rayBoxes(minX, maxX, minZ, maxZ)) {
      if(box.architecture?.roofPitch) { nearest=Math.min(nearest,pitchedBoxRay(a,b,box));continue; }
      // Most bullet/near-miss/canister sweeps are short. Reject distant boxes
      // before allocating slab endpoints and testing all three axes.
      if (
        maxX < box.x - box.w / 2 ||
        minX > box.x + box.w / 2 ||
        maxZ < box.z - box.d / 2 ||
        minZ > box.z + box.d / 2 ||
        maxY < (box.baseY ?? 0) ||
        minY > (box.baseY ?? 0) + box.h
      )
        continue;
      let entry = 0,
        exit = 1;
      const low = {
        x: box.x - box.w / 2,
        y: box.baseY ?? 0,
        z: box.z - box.d / 2,
      };
      const high = {
        x: box.x + box.w / 2,
        y: (box.baseY ?? 0) + box.h,
        z: box.z + box.d / 2,
      };
      for (const axis of ["x", "y", "z"] as const) {
        const delta = b[axis] - a[axis];
        if (Math.abs(delta) < 1e-10) {
          if (a[axis] < low[axis] || a[axis] > high[axis]) {
            entry = 2;
            break;
          }
        } else {
          const t1 = (low[axis] - a[axis]) / delta,
            t2 = (high[axis] - a[axis]) / delta;
          entry = Math.max(entry, Math.min(t1, t2));
          exit = Math.min(exit, Math.max(t1, t2));
        }
      }
      if (entry <= exit) nearest = Math.min(nearest, entry);
    }
    if (
      minX > -this.map.width / 2 + 0.5 &&
      maxX < this.map.width / 2 - 0.5 &&
      minZ > -this.map.depth / 2 + 0.5 &&
      maxZ < this.map.depth / 2 - 0.5 &&
      minY > terrainRayCeiling(this.map, minX, maxX, minZ, maxZ)
    )
      return nearest;
    const n = Math.max(
      1,
      Math.ceil(Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) * 5),
    );
    const terrainHit = (t: number) => {
      const x = a.x + (b.x - a.x) * t,
        y = a.y + (b.y - a.y) * t,
        z = a.z + (b.z - a.z) * t;
      return (
        y < groundHeight(x, z, this.map) ||
        (y < 4 &&
          (Math.abs(x) > this.map.width / 2 - 0.5 ||
            Math.abs(z) > this.map.depth / 2 - 0.5))
      );
    };
    for (let i = 1; i <= n; i++) {
      if (terrainHit(i / n)) {
        let low = (i - 1) / n,
          high = i / n;
        for (let j = 0; j < 12; j++) {
          const middle = (low + high) / 2;
          if (terrainHit(middle)) high = middle;
          else low = middle;
        }
        return Math.min(nearest, high);
      }
    }
    return nearest;
  }
}
// A team's flags from its own spawn outward. Aboard the airship each side's
// soldiers start on flags in this order, so the team at the other end is
// sent soldier for soldier to the same places, turned about.
function nearestFlags(map: MapDefinition, team: Team) {
  const s = map.spawn[team];
  return map.sectors.map((f, i) => ({ i, d: dist(f, s) })).sort((a, b) => a.d - b.d || a.i - b.i).map((f) => f.i);
}
export const clamp = (v: number, a: number, b: number) =>
  Math.max(a, Math.min(b, v));
export function resolveTeamSize(map: MapDefinition, requested?: number) {
  const fallback = map.defaultTeamSize ?? (map.id === "training" ? 4 : map.id === "industrial" ? 5 : 50);
  return clamp(
    Number.isFinite(requested) ? Math.round(requested!) : fallback,
    1,
    map.maxTeamSize ?? 50,
  );
}
export function raySphere(a: V3, b: V3, c: V3, r: number): number {
  const dx = b.x - a.x,
    dy = b.y - a.y,
    dz = b.z - a.z,
    ox = a.x - c.x,
    oy = a.y - c.y,
    oz = a.z - c.z;
  const A = dx * dx + dy * dy + dz * dz,
    B = ox * dx + oy * dy + oz * dz,
    C = ox * ox + oy * oy + oz * oz - r * r,
    D = B * B - A * C;
  if (C <= 0) return 0;
  if (A === 0 || D < 0) return 1;
  const t = (-B - Math.sqrt(D)) / A;
  return t >= 0 && t <= 1 ? t : 1;
}
// More soldiers on an uncontested flag move it faster: each one after the
// first adds a quarter of the base rate, up to twice as fast with five.
export const captureCrowd = { perExtra: 0.25, max: 2 };
export const captureSpeed = (soldiers: number) =>
  soldiers <= 0 ? 0 : Math.min(captureCrowd.max, 1 + captureCrowd.perExtra * (soldiers - 1));
export function capture(
  s: Sector,
  blue: boolean | number,
  red: boolean | number,
  ticks = 300,
): Team | null {
  const blues = Number(blue), reds = Number(red);
  s.contested = blues > 0 && reds > 0;
  s.capturers = s.contested ? 0 : blues + reds;
  if (!blues === !reds) return null;
  const previous = s.control,
    sign = blues ? 1 : -1;
  s.control = clamp(s.control + (sign * captureSpeed(blues || reds)) / ticks, -1, 1);
  if (
    (s.owner === "blue" && s.control <= 1e-8) ||
    (s.owner === "red" && s.control >= -1e-8)
  ) {
    s.owner = null;
    s.control = 0;
  }
  if (Math.abs(s.control) > 1 - 1e-8) {
    s.control = sign;
    const team = sign === 1 ? "blue" : "red";
    if (s.owner !== team) {
      s.owner = team;
      return team;
    }
  }
  if (previous === s.control) return null;
  return null;
}
// Shared by the authoritative step and the client replay of grounded input.
// How close to the muzzle cover may stop a round the sights see over.
export const sightLiftReach = 1.5;
/**
 * Where a round should start when the barrel's line to the aim point meets
 * cover within sightLiftReach of the muzzle but the eye's line clears it: on
 * the eye's line, as far from the eye as the muzzle is. Undefined when the
 * barrel's line is clear, the cover is further off, or the eye is blocked too.
 */
export function sightLine(collision: Pick<CollisionWorld, "ray">, eye: V3, muzzle: V3, aim: V3): V3 | undefined {
  const barrel = Math.hypot(aim.x - muzzle.x, aim.y - muzzle.y, aim.z - muzzle.z);
  if (barrel < 1e-3) return;
  const near = collision.ray(muzzle, aim) * barrel;
  if (near >= barrel - 0.05 || near > sightLiftReach) return;
  const sight = Math.hypot(aim.x - eye.x, aim.y - eye.y, aim.z - eye.z);
  if (sight < 1e-3) return;
  const reach = Math.min(sight, Math.hypot(muzzle.x - eye.x, muzzle.y - eye.y, muzzle.z - eye.z));
  // The eye's line must carry well past where the barrel's stopped.
  const clear = collision.ray(eye, aim) * sight;
  if (clear < Math.min(sight - 0.05, reach + near + 0.5)) return;
  const k = reach / sight;
  return { x: eye.x + (aim.x - eye.x) * k, y: eye.y + (aim.y - eye.y) * k, z: eye.z + (aim.z - eye.z) * k };
}
// Metres a second on foot, standing (the map guide quotes these).
export const strideRules = { walk: 4.5, sprint: 7 };
export function advanceSoldierStride(g: Pick<Game, "tick" | "map" | "collision" | "rain" | "rainSince">, p: Soldier, c: Command, meleeSpeed?: number) {
  const len = Math.max(1, Math.hypot(c.x, c.z));
  const stride = p.downed ? downedRules.crawlSpeed : p.tending?.dragging ? downedRules.dragSpeed : p.carrying ? stretcherRules.carrySpeed :
    g.tick < p.staggerUntil ? 1.2 : meleeSpeed ?? (changingStance(p, g.tick) ? proneRules.changeSpeed : p.prone ? proneRules.speed : p.crouched ? crouchRules.speed : c.sprint && !c.aim ? strideRules.sprint : strideRules.walk);
  // A light machine gun is three or four rifles' weight.
  const laden = p.weapon === "machineGun" && !meleeSpeed ? lmgStride(stride, c.sprint && !c.aim, !!c.aim) : stride;
  const muddy = g.rain ? laden * rainPace(p, g.map, floodAt(g.tick - g.rainSince)) : laden;
  const wired = inWire(p.x, p.z, g.map, p.team) ? Math.min(muddy, boundaryRules.wireSpeed) : muddy;
  const speed = swimming(g.map, p) ? Math.min(wired, swimRules.speed) : wired;
  p.vx += ((c.x / len) * speed - p.vx) * 0.24;
  p.vz += ((c.z / len) * speed - p.vz) * 0.24;
  const pos = g.collision.move(p, { x: p.vx / 30, z: p.vz / 30 });
  p.x = pos.x;
  p.z = pos.z;
  if (pos.y !== undefined && !p.hop && !p.fall) p.y = pos.y;
}
// Where a round struck a prone soldier, by how far along the body it landed.
function proneZone(victim: Soldier, at: V3, side: number): HitZone {
  const ahead = (at.x - victim.x) * Math.sin(victim.yaw) - (at.z - victim.z) * Math.cos(victim.yaw);
  if (ahead >= 0.14) return "head";
  if (ahead >= -0.4) return side > 0.24 ? "arms" : "chest";
  return ahead >= -0.8 ? "stomach" : "legs";
}
/**
 * One tick of a hop under way: up, over and down again, stopped by anything
 * overhead. Returns true on the tick it lands. Shared by the game and a
 * co-op page's prediction (src/coop/prediction.ts), so both fly the same arc.
 */
export function hopStep(g: Pick<Game, "tick" | "map" | "collision">, p: Soldier) {
  const h = p.hop!;
  const next = p.y + h.velocity / 30 - hopGravity / (2 * 30 * 30);
  h.velocity -= hopGravity / 30;
  const ground = supportHeight(p.x, p.z, g.map, p.y + 0.23, .45);
  let height = Math.max(ground, next);
  if (height > p.y) {
    const from = { x: p.x, y: p.y + 1.9, z: p.z };
    const to = { ...from, y: height + 1.9 };
    const fraction = g.collision.ray(from, to);
    if (fraction < 1) {
      height = Math.max(p.y, p.y + (height - p.y) * fraction - 0.01);
      h.velocity = Math.min(0, h.velocity);
    }
  }
  h.height = Math.max(0, height - h.originY);
  p.y = height;
  p.mode = "Hop";
  if (next <= ground && h.velocity < 0) {
    p.hop = null;
    p.nextHop = g.tick + 8;
    p.landedAt = g.tick;
    return true;
  }
  return false;
}
/** One tick of a fall under way; true on the tick it lands. Shared as hopStep is. */
export function fallStep(g: Pick<Game, "tick" | "map">, p: Soldier) {
  const fall = p.fall!;
  const ground = supportHeight(p.x, p.z, g.map, p.y + 0.23, .45);
  p.y += fall.velocity / 30 - hopGravity / (2 * 30 * 30);
  fall.velocity -= hopGravity / 30;
  p.mode = "Falling";
  if (p.y <= ground) {
    p.y = ground;
    p.fall = null;
    p.landedAt = g.tick;
    p.mode = "Navigate";
    p.nextHop = g.tick + 8;
    return true;
  }
  return false;
}
export function planMantle(g: Pick<Game, "tick" | "map" | "collision">, p: Soldier, c: Command): Mantle | null {
  const direction =
    Math.hypot(c.x, c.z) > 0.1
      ? c
      : { x: Math.sin(c.yaw), z: -Math.cos(c.yaw) };
  const route = mantleRoute(p, direction, g.map);
  if (!route) return null;
  const to = {
    ...route.landing,
    y: route.landing.y ?? groundHeight(route.landing.x, route.landing.z, g.map),
  };
  const from = { x: p.x, y: p.y, z: p.z }, ticks = mantleTicks(from, to, route.vault);
  const run = Math.hypot(to.x - p.x, to.z - p.z) || 1, dirX = (to.x - p.x) / run, dirZ = (to.z - p.z) / run;
  // Only the run-up's pace toward the ledge carries in (never a sideways drift).
  const pace = Math.max(0, p.vx * dirX + p.vz * dirZ), out = mantleExitSpeed(pace);
  const m: Mantle = {
    from,
    to,
    edge: { ...route.edge, y: route.edge.y ?? Math.max(p.y, to.y) },
    ...(route.vault ? {vault:true} : {}),
    entry: { x: dirX * pace, z: dirZ * pace },
    exit: { x: dirX * out, z: dirZ * out },
    yaw: Math.atan2(to.x - p.x, -(to.z - p.z)),
    startTick: g.tick,
    endTick: g.tick + ticks,
  };
  let previous = m.from;
  let previousLift = 0;
  for (let i = 1; i <= ticks; i++) {
    const next = mantlePosition(m, g.tick + i);
    const lift = mantleFootLift(m, g.tick + i);
    const sideX=Math.cos(m.yaw)*.3,sideZ=Math.sin(m.yaw)*.3;
    // While crossing, a vaulting body is tucked low enough to dive through
    // a window opening; it stands fully at the run-up and the landing.
    const tucked = m.vault && i / ticks > vaultTuck.from && i / ticks < vaultTuck.to;
    for (const [ox,oz] of (m.vault ? [[0,0],[sideX,sideZ],[-sideX,-sideZ]] : [[0,0]]))
    for (const height of tucked ? [0.1, 0.8, vaultTuck.height] : [0.1, 0.8, 1.8])
      if (
        g.collision.ray(
          {
            ...previous, x:previous.x+ox,z:previous.z+oz,
            y: previous.y + height + (height < 0.2 ? previousLift : 0),
          },
          { ...next,x:next.x+ox,z:next.z+oz,y: next.y + height + (height < 0.2 ? lift : 0) },
        ) < 0.99
      )
        return null;
    previous = next;
    previousLift = lift;
  }
  return m;
}
/**
 * Whether this tick's jump press may start a climb or a hop. Shared with a
 * co-op page's prediction (src/coop/prediction.ts), which starts the same
 * jump at the press instead of a round trip later.
 */
export function canJump(g: Pick<Game, "tick" | "map">, p: Soldier, c: Command) {
  return !!c.mantle && g.tick >= p.throwUntil && !p.melee && g.tick >= p.staggerUntil && !p.crouched &&
    !p.mantle && !p.hop && !p.fall && g.tick >= p.nextMantle && g.tick >= p.nextHop && !inWire(p.x, p.z, g.map, p.team);
}
/** Starts a hop where there is headroom; false where something is overhead. */
export function startHop(g: Pick<Game, "tick" | "collision">, p: Soldier) {
  if (g.collision.ray({ x: p.x, y: p.y + 1.9, z: p.z }, { x: p.x, y: p.y + 2.05, z: p.z }) < 0.99) return false;
  p.hop = { startTick: g.tick, height: 0, velocity: hopSpeed, originY: p.y };
  p.mode = "Hop";
  return true;
}
/** Starts a climb where a route fits; false where none does. */
export function startClimb(g: Pick<Game, "tick" | "map" | "collision">, p: Soldier, c: Command) {
  const m = planMantle(g, p, c);
  if (!m) return false;
  p.mantle = m;
  p.nextMantle = m.endTick + 6;
  p.vx = p.vz = 0;
  return true;
}
/**
 * One tick of a climb under way, on the climb's own clock. Returns true on
 * the tick it lands (the climb is then over and its pace carried on).
 */
export function mantleStep(g: Pick<Game, "tick">, p: Soldier, c: Command) {
  const m = p.mantle!;
  // The eye stays the player's own: free look within reach of the heading.
  p.yaw = mantleLook(m, c.yaw);
  const before = { x: p.x, z: p.z };
  Object.assign(p, mantlePosition(m, g.tick));
  p.vx = (p.x - before.x) * 30;
  p.vz = (p.z - before.z) * 30;
  p.mode = "Mantle";
  if (g.tick < m.endTick) return false;
  const moving = Math.hypot(c.x, c.z) > 0.1;
  // Carry the climb's pace onto the landing; let go of the keys and it
  // dies away within a step.
  const keep = moving ? 1 : 0.35;
  p.vx = (m.exit?.x ?? 0) * keep;
  p.vz = (m.exit?.z ?? 0) * keep;
  p.mantle = null;
  p.landedAt = g.tick;
  return true;
}
export class Game {
  // Optional scenario director; ordinary matches always use the same bot AI.
  commandOverride?: (game: Game, soldier: Soldier) => Command | undefined;
  artilleryAudit = freshArtilleryAudit();
  flames: FlameState = {kits:[]};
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
  get localPlayer() { return this.players[this.localPlayerId]; }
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
  private grenadeCollision: TestCollision;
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
  // Each side's shared picture of the battle (src/hive-picture.ts). Not part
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
  // (src/bot-scheduler.ts).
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
      // One side on another bot brain than botSettings.brain, to pit the
      // two against each other.
      sideBrain?: Partial<Record<Team, BotSettings["brain"]>>;
    } = {},
  ) {
    this.wounds = options.wounds ?? true;
    this.rain = !!options.rain && supportsRain(options.map ?? industrialMap);
    this.humanPlayerIds = [...(options.humanPlayerIds ?? [0])];
    this.map = runtimeMap(options.map ?? industrialMap);
    this.tanks = createTanks(this, !!options.tanks,
      (p, n, source, team, details) => this.damage(p, n, source, team, details),
      (actor, change) => this.applyDestruction(actor, change));
    this.sidecars = createSidecars((p, n, source, team, details) => this.damage(p, n, source, team, details));
    this.flames = createFlames(this.map);
    this.artillery = createArtilleryState(
      seed,
      this.map.artillery !== false && (options.ambientArtillery ?? (this.map.id !== "industrial" && this.map.id !== "training")),
    );
    this.artillery.enabled = this.map.artillery !== false;
    // Capture the flag sends its own raiding parties (src/ctf.ts).
    this.assaults.enabled =
      (options.assaults ?? true) && trenchGround(this.map) && this.map.scoring !== "ctf";
    this.collision.setMap?.(this.map);
    this.grenadeCollision = new TestCollision(this.map);
    placeFieldGuns(this, (a, b) => this.grenadeCollision.ray(a, b));
    this.scoring = this.map.scoring ?? "sectors";
    this.scoreLimit =
      this.scoring === "ctf" ? this.map.ctfCaptureLimit ?? ctfRules.captureLimit :
      this.scoring === "domination" && this.map.id !== "training" && !this.map.offensive ? dominationScoreLimit(this.map.sectors.length) : null;
    this.ctf = createCtf(this.map);
    layOutArmoury(this);
    this.botSettings = {
      ...botSettingsFor(this.map, botSettings?.difficulty),
      ...botSettings,
    };
    if (options.sideDifficulty || options.sideBrain) {
      this.sideSettings = {};
      for (const team of ["blue", "red"] as const) {
        const level = options.sideDifficulty?.[team], brain = options.sideBrain?.[team];
        if (level || brain) this.sideSettings[team] = {
          ...botSettingsFor(this.map, level ?? this.botSettings.difficulty), ...botSettings,
          difficulty: level ?? this.botSettings.difficulty, ...(brain ? { brain } : {}),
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
    this.duration = this.map.id === "training" ? Number.MAX_SAFE_INTEGER :
      this.map.offensive ? Math.min(offensiveDuration(this.map.offensive) + 1 + (this.offensive?.zeroHour?.at ?? 0), options.capDuration ? duration : Infinity) : duration;
    const first: Team = options.humanTeam ?? "blue", second: Team = first === "blue" ? "red" : "blue";
    const fixedSides = options.humanSides ?? {}, places = { [first]: this.teamSize, [second]: this.teamSize } as Record<Team, number>;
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
          this.map.id !== "industrial",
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
        objective: this.map.sky ? nearestFlags(this.map, team)[(place) % Math.max(1, this.sectors.length)] : i % Math.max(1, this.sectors.length),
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
  get standingTo() { return this.tick < this.standTo; }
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
    if (!loadoutIds.includes(loadout) || !kitIssued(this.map, p.faction ?? factionFor(this.map, p.team), loadout, this.tanks.enabled)) return;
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
    dropFlame(this,p); p.burnUntil=0; p.flameThreatUntil=0;
    const retainedPrimary = p.pendingLoadout === p.loadout && !p.scavenged ? p.inventory?.primary : undefined;
    const legacyWeapon = p.inventory && p.inventory[p.equippedSlot ?? "primary"].kind !== p.weapon ? p.weapon : undefined;
    p.faction = factionFor(this.map, p.team);
    const rostered = rosterLoadout(p.teamIndex, this.teamSize, p.weapon, this.tanks.enabled, mortarMap(this.map));
    equipLoadout(p, p.pendingLoadout ?? (this.humanPlayerIds.includes(p.id) ? "rifleman" : rostered === "marksman" && scopedAtPerches(this.map) ? "rifleman" : rostered), kitFor(this.map));
    const retainedKind = legacyWeapon ?? (retainedPrimary?.kind !== "flamethrower" ? retainedPrimary?.kind : undefined);
    if (retainedKind && p.inventory && p.loadout !== "emplacement" && p.loadout !== "mortar") {
      p.weapon = retainedKind; p.inventory.primary.kind = retainedKind;
      p.weaponId = retainedPrimary?.id ?? p.weaponId; p.inventory.primary.id = p.weaponId!;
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
      if (p.team === "red") { p.x = 2 * s.x - p.x; p.z = 2 * s.z - p.z; }
      // Off the deck is a long fall: keep every slot inside the spawn area.
      const area = sky.spawnAreas[p.team];
      p.x = clamp(p.x, area.x0 + 0.5, area.x1 - 0.5);
      p.z = clamp(p.z, area.z0 + 0.5, area.z1 - 0.5);
      p.y = supportHeight(p.x, p.z, this.map, (s.y ?? 0) + 0.23, 0.45);
    } else p.y = groundHeight(p.x, p.z, this.map);
    p.yaw =
      this.map.id !== "industrial"
        ? p.team === "blue"
          ? Math.PI / 2
          : -Math.PI / 2
        : 0;
    p.hp = soldierHealth;
    p.recentDamage=[];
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
    const p=this.players[actor];
    // With the pool spent there is nobody to redeploy as.
    if(this.phase!=="playing" || !p || p.hp<=0 || !reinforcementsLeft(this,p.team))return false;
    // Down and bleeding, redeploying is giving up.
    if(p.downed){this.finishDowned(p,"gaveUp");return true;}
    // Intentional self-death follows the same corpse/action/respawn lifecycle,
    // without awarding anyone a kill or changing domination team scores.
    this.damage(p,p.hp,-1,null,{kind:"redeploy",weapon:"Redeploy"});
    return true;
  }
  // A downed soldier dies of the wound that put them down: the soldier who
  // fired it gets the kill, as if it had killed outright.
  finishDowned(p: Soldier, fate: DownedFate) {
    const d = p.downed;
    if (!d || p.hp <= 0) return;
    this.dyingFate = fate;
    try { this.damage(p, p.hp, d.wound.source, d.team, { kind: d.wound.kind, weapon: d.wound.weapon, from: d.wound.from, zone: d.wound.zone }); }
    finally { this.dyingFate = undefined; }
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
    this.advance(localPlayerIds, (id) => id === 0 ? human : undefined);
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
    try { this.advanceTick(playerIds, commandFor); } finally { this.stepping = false; }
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
        const c = commandFor(id), p = this.players[id];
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
      const objects = this.map.destruction?.objects, stages = new Map<string, number>();
      if (!objects) return;
      for (const o of destructibles(this.map.destruction!).all)
        if (o.stage < 2 && Math.abs(o.original.x - f.x) < o.original.w / 2 + 2 && Math.abs(o.original.z - f.z) < o.original.d / 2 + 2) stages.set(o.id, o.stage);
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
    advanceNavigation(this.map, this.players.filter(p => p.hp > 0), this.navigationChecks, this.navigationDeadline, this.navigationSteps, this.navigationRestart);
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
      p.suppression = Math.max(
        0,
        p.suppression - suppressionRules.recoveryPerTick,
      );
      const crewed = crewTank(this, p);
      let override: Command | undefined;
      if (crewed && !this.humanPlayerIds.includes(p.id)) p.command = tankBotCommand(this, p, crewed);
      else if (playerControlled) {
        // A missing update leaves the seat idle and preserves its last view and stance.
        p.command = input ?? { ...idle(), yaw: p.yaw, pitch: p.pitch, crouch: p.crouched, prone: p.prone, firstPerson: p.command.firstPerson };
      }
      // An override that returns nothing leaves that soldier to its bot.
      else if (this.commandOverride && (override = this.commandOverride(this, p))) p.command = override;
      else if (!this.scheduler.thinksOn(this.tick, p.id, this.botThinkStride) || this.scheduler.crowded(this.tick, p.id))
        // Bandaging and dressing (src/downed.ts) hold Interact, so it carries too.
        p.command = { ...carryCommand(p.command, !(p.path.length === 1 && dist(p, p.path[0]) <= 0.6)),
          ...(p.tending || p.dressing ? { interact: p.command.interact } : {}) };
      else { p.command = botCommand(this, p); this.scheduler.thoughtOn(this.tick, p.id); }
      const c = p.command;
      // No sights to the eye through a gas mask's eyepieces. A tank's main
      // gun is laid from inside the hull and fired by the right button, so a
      // masked commander can still fire it.
      if (maskBlocksAim(p) && p.tank === undefined) c.aim = false;
      ctfCommand(this, p, c);
      // Swimming the canal: no weapon up, no stance but upright, no sprint.
      if (swimming(this.map, p)) { c.fire = c.aim = c.sprint = c.crouch = c.prone = c.grenade = c.mantle = false; c.reload = false; }
      if (!playerControlled) evadeFlame(this,p);
      const interactPressed = !!c.interact && !p.commandInteractHeld;
      p.commandInteractHeld = !!c.interact;
      // Down: crawl and pistol only; held Interact gives up. On your feet,
      // held Interact beside a downed comrade drags or bandages them, and
      // otherwise dresses a light wound of your own.
      let rescuing = false;
      if (p.downed) {
        if (restrainDowned(this, p, c)) { this.finishDowned(p, "gaveUp"); continue; }
        // Wounded in the canal, a soldier in full kit goes under.
        if (swimming(this.map, p)) { this.finishDowned(p, "bled"); continue; }
        // On a stretcher: carried, nothing else.
        if (carried(this, p)) { c.x = c.z = 0; c.fire = c.aim = c.reload = false; }
        rescuing = true;
      } else if (updateTending(this, p, c)) rescuing = true;
      // Dropping the empty kit consumes this press, even beside another interactable.
      const droppedFlame = interactPressed && !rescuing && canDropEmptyFlame(this,p);
      if (droppedFlame) dropFlame(this,p);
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
      if (interact && !gunAction && !tankAction && !bikeAction && !pickupFlame(this,p)) pickUpWeapon(this,p);
      if (!rescuing) updateDressing(this, p, c);
      const switched = c.equip ? switchWeapon(p, c.equip, this.tick) : false;
      if(switched)this.emit({type:"weaponAction",actor:p.id,action:"holster",weaponId:p.weaponChange?.fromId});
      if(p.weaponChange && this.tick===p.weaponChange.tick+switchRules.lowerTicks)
        this.emit({type:"weaponAction",actor:p.id,action:"draw",weaponId:p.weaponId});
      updateAimMotion(p,this.tick);
      p.triggerPressed = !droppedFlame && !switched && c.fire && (!p.triggerHeld || (p.weapon === "machineGun" && playerControlled) || p.weapon === "flamethrower");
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
      if (
        !c.fire ||
        p.reloadAt ||
        p.mantle ||
        p.ammo <= 0 ||
        this.tick < p.throwUntil
      )
        p.aimBloom = Math.max(0, p.aimBloom - 1 / 18);
      p.yaw = c.yaw;
      p.pitch = clamp(c.pitch, -1.1, 1.1);
      if (p.throwAction && this.tick >= p.throwUntil) p.throwAction = null;
      if (p.throwAction && !p.throwAction.released && this.tick >= p.throwAction.releaseTick) {
        const action = p.throwAction;
        action.released = true;
        if (!p.mantle && !p.melee && !p.reloadAt && this.tick >= p.staggerUntil)
          this.throwGrenade(p, action.smoke);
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
        const ground = supportHeight(p.x, p.z, this.map, p.y + 0.23, .45);
        if (p.hop) this.advanceHop(p);
        else {
          if (!p.fall && p.y - ground > 0.23) this.startFall(p);
          if (p.fall) this.advanceFall(p);
          else p.y = ground;
        }
        // Under an airship's decks there is only sky.
        if (this.map.sky && p.y < this.map.sky.fallLimit)
          this.damage(p, p.hp, -1, null, { kind: "fall", weapon: "Fell from the airship" });
      }
      const profile = weaponProfile(p);
      if (p.reloadAt && this.tick >= p.reloadAt) {
        const n = Math.min(
          profile.magazine - p.ammo,
          p.reserve,
        );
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
        p.reloadAt = this.tick + profile.reloadTicks + (switchPose(p,this.tick).active ? Math.max(0,p.weaponChange!.tick+switchRules.readyTicks-this.tick) : 0);
        this.emit({ type: "reload", actor: p.id });
      }
      if (p.weapon === "serviceRifle" && !p.melee) {
        const action = serviceRifleAction(p, this.tick);
        if (action) this.emit({ type: "weaponAction", actor: p.id, action:action === "clip" && weaponDesign(p)?.reload === "tube" ? "cartridges" : action, weaponId:p.weaponId });
      }
    }
    advanceStretchers(this, (p) => this.evacuate(p));
    advanceDowned(this, (p, fate) => this.finishDowned(p, fate));
    for(const p of this.players){const action=reloadCue(p,this.tick);if(action)this.emit({type:"weaponAction",actor:p.id,action,weaponId:p.weaponId});}
    for (const p of this.players) advancePeriscope(this, p);
    advanceMelee(this, (target, amount, source, team, kind) =>
      this.damage(target, amount, source, team,{kind:"melee",weapon:kind==="charge"?"Bayonet charge":kind==="bayonet"?"Bayonet":"Rifle butt",from:this.attackOrigin(source)}),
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
        if (p.hp > 0 && !p.downed && p.command.fire && gun.ammo > 0 && !gun.reloadAt && this.tick >= gun.nextShot && this.tick >= p.staggerUntil)
          fireFieldGun(this, p, gun);
        continue;
      }
      if (p.hp > 0 && p.command.fire && gun.ammo > 0 && !gun.reloadAt &&
          this.tick >= gun.nextShot && this.tick >= p.staggerUntil && barrelReady(gun.barrel)) this.fire(p, gun, playerIds.includes(p.id));
    }
    advanceFlames(this,(p,n,source,team)=>this.damage(p,n,source,team,{kind:"burn",weapon:"Flamethrower burn",from:p.burnFrom}));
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
          this.scoring === "domination"
            ? flagOccupant(this, p, s)
            : p.hp > 0 && !p.downed && !p.mantle && dist(p, s) <= 8,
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
    if (
      this.scoring === "domination" && !this.offensive &&
      this.tick % dominationRules.scoreInterval === 0
    ) {
      const held = { blue: 0, red: 0 };
      for (const s of this.sectors)
        if (s.owner && !s.contested) {
          this.scores[s.owner] = Math.min(
            this.scoreLimit ?? Infinity,
            this.scores[s.owner] + 1,
          );
          held[s.owner]++;
        }
      this.emit({ type: "score", points: { ...this.scores }, held });
    }
    const decided = advanceOffensive(this) ?? advanceReinforcements(this);
    if (
      decided ||
      this.tick >= this.duration ||
      (this.scoreLimit !== null &&
        Math.max(this.scores.blue, this.scores.red) >= this.scoreLimit)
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
      this.winner = decided ?? (
        this.scores.blue === this.scores.red
          ? "draw"
          : this.scores.blue > this.scores.red
            ? "blue"
            : "red");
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
    if (!gun && p.weapon === "flamethrower") { fireFlame(this,p,(q,n,source,team)=>this.damage(q,n,source,team,{kind:"flame",weapon:p.weaponId??"Flamethrower",from:this.attackOrigin(source)}),c=>this.applyDestruction(p.id,c)); return; }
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
      yaw += hip.yaw; pitch += hip.pitch;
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
    const camera = pose?.eye ?? (
      playerControlled && !firstPerson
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
    const rewind = gun ? 0 : this.viewLag.get(p.id) ?? 0;
    const past = rewind ? this.hitHistory?.at(this.tick - rewind) : undefined;
    for (const q of this.players)
      if (q !== p && q.hp > 0 && q.tank === undefined) {
        const s: HitPose | Soldier | undefined = past ? past[q.id] : q;
        if (!s || (past && !past[q.id]?.alive)) continue;
        for (const centre of hitCentres(s))
          first = Math.min(
            first,
            raySphere(
              camera,
              aim,
              centre,
              hitRadius(s),
            ),
          );
      }
    aim = {
      x: camera.x + (aim.x - camera.x) * first,
      y: camera.y + (aim.y - camera.y) * first,
      z: camera.z + (aim.z - camera.z) * first,
    };
    const muzzle = profile.muzzle;
    // A raised periscope rifle's sights and muzzle are on the mirror's line.
    let from = pose?.muzzle ?? (periscopeRaised(p) ? { x: pivot.x + dir.x * 0.6, y: pivot.y + dir.y * 0.6, z: pivot.z + dir.z * 0.6 } : firstPerson ? viewMuzzle(p, this.tick) : {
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
    const length = Math.max(
      0.001,
      Math.hypot(aim.x - from.x, aim.y - from.y, aim.z - from.z),
    );
    const speed = profile.projectileSpeed;
    const shot: Projectile = {
      origin:{...from},weapon,weaponId,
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
    if (p.crouched)
      obstruction = Math.min(
        obstruction,
        this.grenadeCollision.ray(pivot, from),
      );
    let muzzleVictim: Soldier | undefined;
    for (const q of this.players)
      if (q !== p && q.hp > 0 && q.tank === undefined)
        for (const centre of hitCentres(q)) {
          const t = raySphere(
            pivot,
            from,
            centre,
            hitRadius(q),
          );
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
      } else for (
        let cx = Math.floor((Math.min(from.x, to.x) - hitReach) / 4);
        cx <= Math.floor((Math.max(from.x, to.x) + hitReach) / 4);
        cx++
      )
        for (
          let cz = Math.floor((Math.min(from.z, to.z) - hitReach) / 4);
          cz <= Math.floor((Math.max(from.z, to.z) + hitReach) / 4);
          cz++
        )
          for (const q of cells.get(`${cx},${cz}`) ?? [])
            if (q.id !== shot.actor && q.hp > 0 && (crew === undefined || q.sidecar !== crew))
              for (const centre of hitCentres(q)) {
                const t = raySphere(
                  from,
                  to,
                  centre,
                  hitRadius(q),
                );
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
      const o = shot.origin, nerveReach = !o || Math.hypot(from.x - o.x, from.y - o.y, from.z - o.z) < suppressionReach;
      if (nerveReach) for (
        let cx = Math.floor(
          (Math.min(from.x, shot.x) - suppressionRules.radius) / 4,
        );
        cx <=
        Math.floor((Math.max(from.x, shot.x) + suppressionRules.radius) / 4);
        cx++
      )
        for (
          let cz = Math.floor(
            (Math.min(from.z, shot.z) - suppressionRules.radius) / 4,
          );
          cz <=
          Math.floor((Math.max(from.z, shot.z) + suppressionRules.radius) / 4);
          cz++
        )
          for (const q of cells.get(`${cx},${cz}`) ?? [])
            suppressNearMiss(this, q, shot, from, shot);
      const before = shot.remaining;
      shot.remaining = Math.max(0, shot.remaining - travel);
      const through = nearest < 1 && !victim && !shot.penetrated && !(armour.tank && nearest === armour.t) && !(frame.bike && nearest === frame.t)
        ? timberPassage(this.map, shot, { x: to.x - from.x, y: to.y - from.y, z: to.z - from.z }) : null;
      if (plate.t < 1 && nearest === plate.t && !mirror) {
        this.emit({ type: "impact", actor: shot.actor, projectile: shot.id, at: { x: shot.x, y: shot.y, z: shot.z }, target: null, hit: false, shield: true });
      } else if (mirror) {
        breakMirror(this, mirror.owner, shot.actor);
        this.emit({ type: "impact", actor: shot.actor, projectile: shot.id, at: { x: shot.x, y: shot.y, z: shot.z }, target: null, hit: false });
      } else if (through) {
        // Stone stops bullets, wood doesn't: one thin partition, at half damage.
        this.emit({ type: "impact", actor: shot.actor, projectile: shot.id, at: { x: shot.x, y: shot.y, z: shot.z }, target: null, hit: false });
        const crossed = travel * nearest + Math.hypot(through.x - shot.x, through.y - shot.y, through.z - shot.z);
        Object.assign(shot, through, { penetrated: true, damage: (shot.damage ?? 25) * timberPassDamage, remaining: Math.max(0, before - crossed) });
        if (shot.remaining > 0) active.push(shot);
      } else if (nearest < 1 && !victim && frame.bike && nearest === frame.t) {
        bulletOnSidecar(this, frame.bike, shot);
        this.emit({ type: "impact", actor: shot.actor, projectile: shot.id, at: { x: shot.x, y: shot.y, z: shot.z }, target: null, hit: false });
      } else if (nearest < 1 && !victim && armour.tank && nearest === armour.t) {
        bulletOnTank(this, armour.tank, shot);
        this.emit({ type: "impact", actor: shot.actor, projectile: shot.id, at: { x: shot.x, y: shot.y, z: shot.z }, target: null, hit: false, tank: armour.tank.id });
      } else if (nearest < 1)
        this.impact(shot, shift ? { x: shot.x + shift.x, y: shot.y + shift.y, z: shot.z + shift.z } : { x: shot.x, y: shot.y, z: shot.z }, victim, from);
      else if (shot.remaining > 0 && !spentRound(this.map, shot)) active.push(shot);
    }
    this.projectiles = active;
  }
  private attackOrigin(source:number):V3|undefined {
    const p=this.players.find(p=>p.id===source);
    return p?{x:p.x,y:p.y+eyeHeightOf(p),z:p.z}:undefined;
  }
  private damage(
    victim: Soldier,
    amount: number,
    source: number,
    team: Team | null,
    details?:DamageDetails,
  ) {
    if(victim.hp<=0||!Number.isFinite(amount)||amount<=0)return;
    // Down, any further wound is the last.
    if(victim.downed)amount=victim.hp;
    const actual=Math.min(victim.hp,amount),shooter=this.players.find(p=>p.id===source);
    const wound:Wound={...(details??{kind:"bullet",weapon:shooter?.weaponId??(shooter?weaponProfiles[shooter.weapon].label:"Unknown attack"),from:this.attackOrigin(source)}),source,tick:this.tick,damage:actual};
    const downs = amount >= victim.hp && woundsInstead(this, victim, amount, wound.kind, wound.zone);
    victim.hp = Math.max(0, victim.hp - actual);
    rememberWound(victim,wound);
    if (downs) {
      this.emit({ type: "damage", actor: victim.id, source,amount:actual,at:{x:victim.x,y:victim.y,z:victim.z},kind:wound.kind,weapon:wound.weapon,from:wound.from,...(wound.zone?{zone:wound.zone}:{}) });
      dismount(this, victim);
      dropFlame(this,victim);
      cancelMelee(this, victim);
      victim.meleeThreat = null;
      putDown(this, victim, wound, team);
      return;
    }
    this.emit({ type: "damage", actor: victim.id, source,amount:actual,at:{x:victim.x,y:victim.y,z:victim.z},kind:wound.kind,weapon:wound.weapon,from:wound.from,...(wound.zone?{zone:wound.zone}:{}) });
    if (!victim.hp) {
      const fate = victim.downed ? this.dyingFate ?? "finished" : undefined;
      victim.downed = null;
      victim.tending = null;
      dismount(this, victim);
      // Before the flame kit drops and gives back the rifle it replaced.
      if (wound.kind !== "redeploy") dropOnDeath(this, victim, { from: wound.from, kind: wound.kind });
      else victim.weaponDropped = false;
      leaveTank(this, victim);
      dropFlame(this,victim);
      cancelMelee(this, victim);
      victim.meleeThreat = null;
      victim.deaths++;
      const report=reportDeath(this,victim,wound,team);victim.lastDeath=report;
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
      for(const credit of report.assists) {
        this.players.find(p=>p.id===credit.actor)!.assists++;
        this.emit({type:"assist",actor:credit.actor,target:victim.id,damage:credit.damage});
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
    const hit =
      !!victim &&
      victim.team !== shot.team &&
      this.tick >= victim.protectedUntil;
    if (hit && victim) {
      this.damage(victim, this.projectileDamage(shot, at, victim), shot.actor, shot.team,{kind:"bullet",weapon:shot.weaponId??weaponProfiles[shot.weapon??this.players[shot.actor]?.weapon??"rifle"].label,from:shot.origin??this.attackOrigin(shot.actor)??from,...(shot.zone?{zone:shot.zone}:{})});
      reactToThreat(this, victim, from, "hit", .95);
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
    const speed = smoke ? smokeSpeed : botSpeed && !this.humanPlayerIds.includes(p.id) ? clamp(botSpeed, minThrowSpeed, grenadeSpeed) : grenadeSpeed;
    const human = this.humanPlayerIds.includes(p.id);
    // A planned bot frag may skim low through a doorway.
    const elevation = human
      ? clamp(p.pitch + 0.1, -1.1, 1.25)
      : clamp(p.pitch + 0.65, botSpeed && !smoke ? 0.05 : 0.15, 1.25);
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
    ].find((candidate) =>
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
      if (
        this.tick >= g.explodeAt &&
        (g.kind !== "smoke" ||
          g.y - groundHeight(g.x, g.z, this.map) < 0.5 ||
          this.tick - g.bornAt >= 180)
      ) {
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
            g[axis] +=
              delta * (f < 1 ? Math.max(0, f - 0.003 / Math.abs(delta)) : 1);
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
          const sheltered = this.collision.ray(at, {x: p.x, y: p.y + 1, z: p.z}) < .98;
          reactToThreat(this, p, at, "blast", (1 - distance / reach) * (sheltered ? .3 : 1));
        }
      }
      if (
        p.hp <= 0 ||
        p.tank !== undefined ||
        (p.team === team && p.id !== actor && !profile.friendlyFire) ||
        this.tick < p.protectedUntil
      )
        continue;
      const distance = Math.hypot(
        p.x - at.x,
        p.y + (p.prone ? 0.2 : p.crouched ? 0.6 : 0.9) - at.y,
        p.z - at.z,
      );
      if (distance >= profile.radius) continue;
      const probes = hitCentres(p);
      const exposed = probes.filter(
        (centre) => this.collision.ray(at, centre) >= 0.999,
      ).length;
      const rawDamage = Math.ceil(profile.damage * (1-distance/profile.radius));
      const artillery = profile.kind.startsWith("artillery");
      if (artillery) {
        this.artilleryAudit.exposedSoldiers++;
        if(exposed < probes.length) this.artilleryAudit.coveredSoldiers++;
      }
      if (!exposed) { if(artillery)this.artilleryAudit.damagePrevented+=rawDamage; continue; }
      const damage = Math.ceil(
        profile.damage *
          (1 - distance / profile.radius) *
          (profile.partialCover ? exposed / probes.length : 1),
      );
      const capturing = this.scoring === "domination" && this.sectors.some(s=>s.owner!==p.team && flagOccupant(this,p,s));
      hits.push({ target: p.id, damage });
      const hpBefore = p.hp;
      this.damage(p, damage, actor, team,{kind:artillery?"artillery":"grenade",weapon:profile.label??(artillery?(profile.kind==="artillery-ambient"?"Ambient artillery":profile.kind==="artillery-boundary"?"Left the battlefield":"Artillery strike"):profile.kind==="tank-shell"?"Tank gun":"Fragmentation grenade"),from:{...at}});
      if (p.hp > 0 && p.hp < hpBefore) recordHit(p, this.tick, "blast", at, { x: p.x, y: p.y + 1, z: p.z }, 1 - distance / profile.radius);
      if(artillery) {
        this.artilleryAudit.damagePrevented+=rawDamage-damage;
        if(p.hp<=0) { this.artilleryAudit.deaths++; if(capturing)this.artilleryAudit.captureInterruptions++; }
      }
    }
    damageEmplacements(this, at, profile.radius, profile.damage);
    explosionOnTanks(this, at, actor, team, profile);
    explosionOnSidecars(this, at, actor, team, profile);
    const deformStart = battlePerformance.begin();
    const change = deformExplosion(this.map, at, profile, (a, b) =>
      this.collision.ray(a, b),
    this.stepping ? (settle) => this.settling.push({ actor, settle }) : undefined);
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
    const fallen = change.objects.map(o => this.map.destruction!.objects[o.id]?.original)
      .filter((b): b is Box => !!b?.architecture && (b.architecture.part === "floor" || b.architecture.part === "roof") && b.architecture.level > 0);
    const struck = this.players.filter(p => p.hp > 0 && fallen.some(b =>
      Math.abs(p.x - b.x) <= b.w / 2 + .2 && Math.abs(p.z - b.z) <= b.d / 2 + .2 &&
      p.y < (b.baseY ?? 0) && p.y > (b.baseY ?? 0) - 4.5));
    // A tall wall goes over onto whoever stands in the strip it lands on.
    const zones = change.objects.map(o => this.map.destruction!.objects[o.id]?.original)
      .filter((b): b is Box => b?.architecture?.part === "wall")
      .map(b => kitCrushZone(kitFall(this.map, b))).filter(z => !!z);
    if (zones.length) for (const p of this.players)
      if (p.hp > 0 && !struck.includes(p) && zones.some(z => insideCrushZone(z, p))) struck.push(p);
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
      const cached = navigation.get(this.map), pending = navigationWork.get(this.map);
      carryClosestMemo(this.map, cached, change.revision, { minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity });
      if (cached?.revision === change.revision - 1) cached.revision = change.revision;
      if (pending) pending.revision = change.revision;
      this.collision.updateWorld?.(change);
      this.emit({ type: "destruction", actor, change });
      return;
    }
    const bounds = navigationChangeBounds(this.map, change), cells = navigationChangeBounds(this.map, change, true);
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
      const affected = change.kind !== "settle" && (!bounds || p.path.some(point => {
        const touches = navigationSegmentTouches(previous, point, bounds);
        previous = point; return touches;
      }));
      if (affected) {
        p.path = [];
        p.nextThink = this.tick + (p.id % 30);
      }
      if (p.mantle) {
        const m = p.mantle;
        if (
          Math.abs(supportHeight(m.from.x,m.from.z,this.map,m.from.y+.05) - m.from.y) <
            0.02 &&
          Math.abs(supportHeight(m.to.x,m.to.z,this.map,m.to.y+.05) - m.to.y) < 0.02 && !bodyBlocked(m.to.x,m.to.z,m.to.y,.45,this.map)
        )
          continue;
        p.mantle = null;
        p.landedAt = this.tick;
      }
      const ground = supportHeight(p.x, p.z, this.map, p.y + 0.23, .45);
      if (!p.hop && !p.fall) {
        if (p.hp > 0 && p.y - ground > 0.23) this.startFall(p);
        else p.y = ground;
      }
    }
    this.emit({ type: "destruction", actor, change });
  }
}
// A flaming site biting the timber it sits on and touches.
const timberFireBite = { kind: "flame", radius: 0, damage: 0, structuralRadius: fireRules.reach, structuralDamage: fireRules.bite, craterRadius: 0, craterDepth: 0, terrainReach: 0 };
// Each map owns a cached height-aware navigation graph.
const navigation = new WeakMap<
  MapDefinition,
  { nodes: Vec[]; edges: number[][]; revision: number }
>();
// Reuse unchanged graph-edge walk checks across local explosions. Directed keys
// preserve the original sample order and exact route tie-breaking.
const navigationSegments = new WeakMap<MapDefinition, {revision:number;edges:NavigationEdges}>();
export function navigationSegmentTouches(a: Vec, b: Vec, bounds: NavigationBounds) {
  return Math.min(a.x,b.x) - .7 <= bounds.maxX && Math.max(a.x,b.x) + .7 >= bounds.minX &&
    Math.min(a.z,b.z) - .7 <= bounds.maxZ && Math.max(a.z,b.z) + .7 >= bounds.minZ;
}
// The region whose retained walk checks a change makes stale. By default the
// 8 m terrain patches it touched (soldiers' paths through them are dropped).
// With `cells`, only the cut cells and one cell around them: the ground moved
// nowhere else, and a height between cells is read from its four neighbours.
function navigationChangeBounds(map: MapDefinition, change: DestructionChange, cells = false): NavigationBounds | undefined {
  let minX = Infinity,
    maxX = -Infinity,
    minZ = Infinity,
    maxZ = -Infinity;
  const include = (x0: number, x1: number, z0: number, z1: number) => {
    minX = Math.min(minX, x0);
    maxX = Math.max(maxX, x1);
    minZ = Math.min(minZ, z0);
    maxZ = Math.max(maxZ, z1);
  };
  if (cells) for (const { key } of change.terrain) {
    const [x, z] = key.split(",").map(Number);
    include((x - 1) * terrainResolution, (x + 1) * terrainResolution, (z - 1) * terrainResolution, (z + 1) * terrainResolution);
  }
  else for (const key of change.patches) {
    const [x, z] = key.split(",").map(Number);
    include(
      x * terrainPatchSize,
      (x + 1) * terrainPatchSize,
      z * terrainPatchSize,
      (z + 1) * terrainPatchSize,
    );
  }
  for (const object of change.objects) {
    const b = map.destruction?.objects[object.id]?.original;
    if (b) include(b.x - b.w / 2, b.x + b.w / 2, b.z - b.d / 2, b.z + b.d / 2);
  }
  for (const id of change.swings ?? []) {
    const c = map.canal?.crossings.find((q) => q.id === id);
    if (c) include(c.x - c.w / 2 - 2, c.x + c.w / 2 + 2, c.z - c.d / 2 - 2, c.z + c.d / 2 + 2);
  }
  return Number.isFinite(minX) ? {minX,maxX,minZ,maxZ} : undefined;
}
// Checks over `bounds` walk again; the rest of `recount` only count as walked
// (NavigationEdges.invalidate), so graphs publish on the same tick as when
// all of `recount` was walked again and seeded battles stay the same.
function invalidateNavigationSegments(map: MapDefinition, change: DestructionChange, bounds?: NavigationBounds, recount?: NavigationBounds) {
  const memo = navigationSegments.get(map);
  if (!memo) return;
  memo.edges.invalidate(recount && bounds, recount);
  memo.revision = map.destruction?.revision ?? 0;
}
const navigationWork = new WeakMap<MapDefinition, {
  revision: number;
  work: Generator<boolean, { nodes: Vec[]; edges: number[][] }>;
}>();
function* navigationRebuild(map: MapDefinition, near: Vec[]): Generator<boolean, { nodes: Vec[]; edges: number[][] }> {
  const { nodes, nodeKeys } = yield* navigationNodeWork(map);
  const edges = yield* navigationMemo(map).slices(nodes, nodeKeys, map.navSpacing,
    (a,b) => { battlePerformance.count("navigationChecks"); return navigationStep(a,b,map); }, near);
  return { nodes, edges };
}
export const navigationChecksPerTick = 256;
// A deterministic limit of walk checks per tick keeps path scheduling
// independent of render FPS in headless games. The rebuild's bookkeeping
// (node sampling, cached rows) pauses too but doesn't count toward it.
// The browser also passes a wall-clock deadline shared by every tick of one
// frame, so catch-up ticks after a slow frame don't multiply the work.
// maxSteps also caps the bookkeeping steps (the co-op Worker, whose clock
// can't serve as a deadline).
export function advanceNavigation(map: MapDefinition, near: Vec[] = [], budget = navigationChecksPerTick, deadline = Infinity,
  maxSteps = Infinity, restart = true) {
  const revision = map.destruction?.revision ?? 0;
  const cached = navigation.get(map);
  if (cached?.revision === revision || (!cached && !revision)) return;
  const start = battlePerformance.begin();
  try {
    let pending = navigationWork.get(map);
    if (!pending || (restart && pending.revision !== revision)) {
      pending = { revision, work: navigationRebuild(map, near) };
      navigationWork.set(map, pending);
    }
    for (let checks = 0, steps = 0; checks < budget && steps < maxSteps; steps++) {
      const result = pending.work.next();
      if (result.done) {
        navigation.set(map, { ...result.value, revision: pending.revision });
        navigationWork.delete(map);
        battlePerformance.count("navigationPublishes");
        return;
      }
      if (result.value) checks++;
      if (deadline !== Infinity && performance.now() >= deadline) return;
    }
  } finally { battlePerformance.end("navigationSlice", start); }
}
function navigationMemo(map: MapDefinition) {
  const revision = map.destruction?.revision ?? 0;
  let memo = navigationSegments.get(map);
  if (!memo || memo.revision !== revision) {
    memo = { revision, edges: new NavigationEdges() };
    navigationSegments.set(map, memo);
  }
  return memo.edges;
}
// Navigation nodes are sampled in two passes: cheap candidate points first,
// then the support and clearance tests, which yield so a rebuild can pause.
function navigationNodes(map: MapDefinition) {
  const work = navigationNodeWork(map);
  let result = work.next();
  while (!result.done) result = work.next();
  return result.value;
}
function* navigationNodeWork(map: MapDefinition): Generator<boolean, { nodes: Vec[]; nodeKeys: string[] }> {
  const step = map.navSpacing,
    nodes: Vec[] = [],
    nodeKeys: string[] = [];
  const unique = new Set<string>();
  const candidates: [number, number, number | undefined][] = [];
  const add = (x: number, z: number, y?: number) => { candidates.push([x, z, y]); };
  const evaluate = (x: number, z: number, y?: number) => {
    // Match soldiers' support footprint on narrow treads. A point sample can
    // leave an otherwise valid stair anchor embedded in the next riser.
    if(map.buildings) y = supportHeight(x,z,map,(y??groundHeight(x,z,map))+.23,.45);
    // In the sky, a point with no deck under it is open air, not a route.
    if (map.sky && y! < map.sky.fallLimit) return;
    const key = `${x},${z}${y === undefined ? "" : ","+y}`;
    if (!unique.has(key) && !(map.buildings ? bodyBlocked(x,z,y!,.6,map) || Math.abs(supportHeight(x,z,map,y!+.02,.45)-y!)>.1 : blocked(x, z, 0.7, map))) {
      unique.add(key);
      nodes.push(y === undefined ? { x, z } : { x, z, y });
      nodeKeys.push(key);
    }
  };
  // The lattice covers the play area only: bots never route through a dead zone.
  const area = playArea(map);
  for (let x = -area.width / 2 + step; x <= area.width / 2 - step; x += step)
    for (let z = -area.depth / 2 + step; z <= area.depth / 2 - step; z += step)
      add(x, z);
  for (const point of map.navigationPoints ?? []) add(point.x, point.z, point.y);
  for(const b of map.buildings??[])for(const post of b.posts)add(post.x,post.z,post.y);
  // Include the actual ends/middle of narrow ramps. A regular lattice alone can
  // strand one mirrored firing step when a node falls exactly on a bank edge.
  for (const r of map.terrain?.ramps ?? []) {
    for (const x of [r.x - r.w / 2, r.x, r.x + r.w / 2])
      for (const z of [r.z - r.d / 2 + 0.8, r.z, r.z + r.d / 2 - 0.8])
        add(x, z);
    // Leave a ramp on its low side before going around its longitudinal end.
    // Tight, offset sections may otherwise have no lattice point on that floor.
    const lowX = r.x - r.direction * (r.w / 2 + 0.4);
    for (const z of [r.z - r.d / 2 - 0.8, r.z + r.d / 2 + 0.8]) add(lowX, z);
  }
  // Authored communication bends can fall between the regular nav lattice.
  for (const line of map.terrain?.trenchLines ?? [])
    line.sections.forEach((s, index) => {
      for (let z = s.z - s.length / 2 + 0.5; z < s.z + s.length / 2; z += 1)
        add(s.x, z);
      const next = line.sections[index + 1];
      if (!next) return;
      const end = s.z + s.length / 2;
      for (let x = Math.min(s.x, next.x); x <= Math.max(s.x, next.x); x += 1)
        add(x, end);
    });
  for (const route of [
    ...(map.terrain?.communicationRoutes ?? []),
    ...(map.terrain?.branchRoutes ?? []),
  ])
    for (let i = 0; i < route.points.length - 1; i++) {
      const a = route.points[i],
        b = route.points[i + 1];
      const steps = Math.ceil(dist(a, b) / (step / 2));
      for (let j = 0; j <= steps; j++)
        add(a.x + ((b.x - a.x) * j) / steps, a.z + ((b.z - a.z) * j) / steps);
    }
  for (const crater of map.destruction?.craters ?? [])
    for (const [dx, dz] of [
      [0, 0],
      [-1, 0],
      [1, 0],
      [0, -1],
      [0, 1],
    ])
      add(crater.x + dx * crater.radius, crater.z + dz * crater.radius);
  // Either side of a blast hole through a ground-floor wall (breachVault).
  for (const h of map.destruction?.breaches ?? [])
    for (const side of [-1.1, 1.1]) add(h.x + h.nx * side, h.z + h.nz * side);
  for (let i = 0; i < candidates.length; i++) {
    evaluate(...candidates[i]);
    if (i % 16 === 15) yield false;
  }
  return { nodes, nodeKeys };
}
// The graph of each authored map before any destruction, built once on a
// private runtime copy and shared by every match on that map (each match
// gets its own copy of the retained walk checks).
type PristineGraph = { nodes: Vec[]; edges: number[][]; checks: NavigationEdges };
type NavigationGraph = { nodes: Vec[]; edges: number[][]; revision: number };
const pristineNavigation = new WeakMap<MapDefinition, PristineGraph>();
function pristineGraph(source: MapDefinition): PristineGraph {
  let pristine = pristineNavigation.get(source);
  if (!pristine) {
    const map = runtimeMap(source), built = graph(map, false);
    pristine = { nodes: built.nodes, edges: built.edges, checks: navigationMemo(map) };
    pristineNavigation.set(source, pristine);
  }
  return pristine;
}
function graph(map: MapDefinition, shared = true): NavigationGraph {
  const revision = map.destruction?.revision ?? 0;
  const cached = navigation.get(map);
  if (cached?.revision === revision) return cached;
  const source = shared && !revision && !navigationSegments.has(map) ? runtimeSource(map) : undefined;
  if (source) {
    const pristine = pristineGraph(source);
    const result = { nodes: pristine.nodes, edges: pristine.edges, revision };
    navigation.set(map, result);
    navigationSegments.set(map, { revision, edges: pristine.checks.clone() });
    navigationWork.delete(map);
    return result;
  }
  const start = battlePerformance.begin();
  const { nodes, nodeKeys } = navigationNodes(map);
  const edges = navigationMemo(map).build(nodes, nodeKeys, map.navSpacing, (a,b) => {
    battlePerformance.count("navigationChecks"); return navigationStep(a,b,map);
  });
  const result = { nodes, edges, revision };
  navigation.set(map, result);
  navigationWork.delete(map);
  battlePerformance.end("navigationBuild", start);
  return result;
}
// Retained walk checks whose kept result no longer matches walking the
// segment on the map as it is now. Tests expect none after destruction.
export function staleNavigationChecks(map: MapDefinition) {
  const stale: { a: Vec; b: Vec; pass: boolean }[] = [];
  let checked = 0;
  for (const check of navigationSegments.get(map)?.edges.retained() ?? []) {
    checked++;
    if (navigationStep(check.a, check.b, map) !== check.pass) stale.push(check);
  }
  return { checked, stale };
}
// The graph for the map as it is now: from the retained walk checks, as play
// builds it, or (fresh) from none. Tests compare the two after destruction.
export function currentNavigationGraph(map: MapDefinition, fresh = false) {
  if (!fresh) return graph(map, false);
  const { nodes, nodeKeys } = navigationNodes(map);
  return { nodes, edges: new NavigationEdges().build(nodes, nodeKeys, map.navSpacing, (a, b) => navigationStep(a, b, map)) };
}
// Build the graph ahead of a match, e.g. while the briefing is open. Passing
// the authored map prepares every later match on it.
export function prepareNavigation(map:MapDefinition) {
  if (runtimeSource(map)) graph(map);
  else pristineGraph(map);
}
// prepareNavigation as a job that yields between walk checks, for building
// the graph behind the briefing. It builds the same graph as pristineGraph,
// by the same steps in the same order.
export function* prepareNavigationWork(map: MapDefinition): Work {
  if (runtimeSource(map)) { graph(map); return; }
  if (pristineNavigation.has(map)) return;
  const runtime = runtimeMap(map), revision = runtime.destruction?.revision ?? 0;
  const start = battlePerformance.begin();
  const { nodes, nodeKeys } = yield* navigationNodeWork(runtime);
  const edges = yield* navigationMemo(runtime).slices(nodes, nodeKeys, runtime.navSpacing, (a, b) => {
    battlePerformance.count("navigationChecks"); return navigationStep(a, b, runtime);
  });
  navigation.set(runtime, { nodes, edges, revision });
  navigationWork.delete(runtime);
  battlePerformance.end("navigationBuild", start);
  // A match that started meanwhile built its own; keep that one.
  if (!pristineNavigation.has(map)) pristineNavigation.set(map, { nodes, edges, checks: navigationMemo(runtime) });
}
// Weakly connected components of a navigation graph, cached per graph
// object (a rebuilt graph is a new object).
const componentCache = new WeakMap<object, Int32Array>();
// Each remembered nearest node keeps the box around every walk check that
// chose it (its candidates, and the nudged starts beside a wall), so a blast
// elsewhere keeps it: only answers whose checks the blast's cells touch go.
type ClosestFound = { at: Vec; i: number | undefined; revision?: number; minX: number; maxX: number; minZ: number; maxZ: number };
const closestMemoSize = 4096;
const closestMemo = new WeakMap<object, { revision: number; found: Map<string, ClosestFound>; unfinished?: Map<string, ClosestProgress> }>();
// A lookup from a spot no node can be walked to from is the dearest thing a
// bot does (every candidate from the spot and from sixteen spots round it,
// some 13,000 ground samples, 2,600 units of work). `limit` ground samples
// are spent on it in one call; a lookup that needs more hands back its place
// (`resume`) and the next call carries on from there.
export type ClosestProgress = { box: ClosestFound; stage: number; index: number };
export function closestNode(nodes: Vec[], p: Vec, map: MapDefinition, limit = Infinity, resume?: ClosestProgress): ClosestFound | ClosestProgress {
  const box: ClosestFound = resume?.box ?? { at: { x: p.x, z: p.z, ...(p.y === undefined ? {} : { y: p.y }) }, i: undefined, minX: p.x - .4, maxX: p.x + .4, minZ: p.z - .4, maxZ: p.z + .4 };
  const walk = (from: Vec, node: Vec) => {
    box.minX = Math.min(box.minX, node.x); box.maxX = Math.max(box.maxX, node.x);
    box.minZ = Math.min(box.minZ, node.z); box.maxZ = Math.max(box.maxZ, node.z);
    return walkSegment(from, node, map);
  };
  const candidates = nearestCandidates(nodes, p);
  const began = walkWork.samples;
  // Stage 0 looks from the spot itself. A soldier can stand nearer a wall
  // than the planner's clearance allows, and then no route leaves its feet:
  // stages 1 to 16 plan from the nearest clear spot beside it instead (eight
  // round it at 0.2 m, then eight at 0.4 m); it walks there on the way to the
  // first node. The airship's narrow stairs and catwalks need it, and so
  // does a soldier pressed against the corner of a prop on open ground.
  for (let stage = resume?.stage ?? 0, index = resume?.index ?? 0; stage <= 16; stage++, index = 0) {
    const k = (stage - 1) % 8, reach = stage <= 8 ? 0.2 : 0.4;
    const from = stage === 0 ? p : { ...p, x: p.x + Math.cos(k * Math.PI / 4) * reach, z: p.z + Math.sin(k * Math.PI / 4) * reach };
    for (; index < candidates.length; index++) {
      if (walkWork.samples - began >= limit) return { box, stage, index };
      if (walk(from, nodes[candidates[index].i])) { box.i = candidates[index].i; return box; }
    }
  }
  return box;
}
// Every nearest node remembered for the map's graph, against a fresh search
// now. Tests check none went stale through a barrage.
export function staleClosestAnswers(map: MapDefinition) {
  const available = navigation.get(map), memo = available && closestMemo.get(available);
  const stale: { key: string; kept?: number; now?: number }[] = [];
  let checked = 0, carried = 0;
  if (memo && memo.revision === (map.destruction?.revision ?? 0))
    for (const [key, f] of memo.found) {
      if (f.revision !== memo.revision) carried++;
      const now = (closestNode(available.nodes, f.at, map) as ClosestFound).i;
      checked++;
      if (now !== f.i) stale.push({ key, kept: f.i, now });
    }
  return { checked, carried, stale };
}
function carryClosestMemo(map: MapDefinition, graph: object | undefined, revision: number, bounds?: NavigationBounds) {
  const memo = graph && closestMemo.get(graph);
  if (!memo || memo.revision !== revision - 1) return;
  memo.revision = revision;
  if (!bounds) { memo.found.clear(); return; }
  for (const [key, f] of memo.found)
    if (f.minX - .7 <= bounds.maxX && f.maxX + .7 >= bounds.minX && f.minZ - .7 <= bounds.maxZ && f.maxZ + .7 >= bounds.minZ) memo.found.delete(key);
}
function navigationComponents(graph: { nodes: Vec[]; edges: number[][] }) {
  let component = componentCache.get(graph);
  if (component) return component;
  const n = graph.nodes.length, links: number[][] = Array.from({ length: n }, () => []);
  graph.edges.forEach((out, u) => { for (const v of out) { links[u].push(v); links[v]?.push(u); } });
  component = new Int32Array(n).fill(-1);
  for (let i = 0, id = 0; i < n; i++) {
    if (component[i] >= 0) continue;
    const stack = [i];
    component[i] = id;
    while (stack.length) for (const v of links[stack.pop()!]) if (component[v] < 0) { component[v] = id; stack.push(v); }
    id++;
  }
  componentCache.set(graph, component);
  return component;
}
// The nearest graph node a soldier at `p` can walk to, or undefined.
// Planners try several goals from one start, and many soldiers share goals:
// each point's answer is remembered for this graph and revision.
function rememberedClosest(available: NavigationGraph, map: MapDefinition, p: Vec): number | undefined {
  const nodes = available.nodes;
  let memo = closestMemo.get(available);
  const revision = map.destruction?.revision ?? 0;
  if (!memo || memo.revision !== revision) closestMemo.set(available, memo = { revision, found: new Map() });
  const key = p.x.toFixed(2) + "," + p.z.toFixed(2) + "," + (p.y === undefined ? "" : p.y.toFixed(2));
  const answers = memo.found;
  const known = answers.get(key);
  // Least recently used first: a soldier stuck where no node can be reached
  // asks about the same spot every few ticks, and that answer is the dearest
  // (some 13,000 ground samples). Clearing everything at a size cap, with
  // a hundred soldiers' positions pouring in, lost it every few seconds.
  if (known) { answers.delete(key); answers.set(key, known); return known.i; }
  if (answers.size >= closestMemoSize) {
    let drop = closestMemoSize / 4;
    for (const old of answers.keys()) { answers.delete(old); if (--drop <= 0) break; }
  }
  // A bot's decision spends on this only what its tick has left (botCommand).
  const limit = Number.isFinite(searchWork.room) ? searchRoom() * botWorkRules.samplesPerUnit : Infinity;
  const began = walkWork.samples;
  const result = closestNode(nodes, p, map, limit, memo.unfinished?.get(key));
  if (Number.isFinite(limit)) spendSearchRoom((walkWork.samples - began) / botWorkRules.samplesPerUnit);
  if ("stage" in result) {
    if ((memo.unfinished ??= new Map()).size >= closestMemoSize) memo.unfinished.clear();
    memo.unfinished.set(key, result);
    return undefined;
  }
  memo.unfinished?.delete(key);
  const found = result;
  found.revision = revision;
  answers.set(key, found);
  return found.i;
}
// Whether the last finished route graph joins `a` to any of `goals` (one
// lookup per point and a component compare, no search): undefined while no
// graph is ready yet.
export function routesJoin(a: Vec, goals: readonly Vec[], map: MapDefinition): boolean | undefined {
  const available = navigation.get(map) ?? ((map.destruction?.revision ?? 0) ? undefined : graph(map));
  if (!available) return undefined;
  const from = rememberedClosest(available, map, a);
  if (from === undefined) return false;
  const component = navigationComponents(available);
  return goals.some((b) => { const to = rememberedClosest(available, map, b); return to !== undefined && component[to] === component[from]; });
}
export const routeTrimReach = 30;
export function pathfind(
  a: Vec,
  b: Vec,
  map: MapDefinition = industrialMap,
  deferred = false,
  // Optional extra cost per edge, never negative, such as a danger map.
  extra?: (a: Vec, b: Vec) => number,
  // No route longer than this (in metres, with any extra cost) is wanted:
  // the search stops as soon as none can exist.
  limit = Infinity,
): Vec[] {
  if (walkSegment(a, b, map)) return [{ ...b }];
  const available = deferred ? navigation.get(map) ?? ((map.destruction?.revision ?? 0) ? undefined : graph(map)) : graph(map);
  if (!available) return [];
  const { nodes, edges } = available;
  const closest = (p: Vec) => rememberedClosest(available, map, p);
  const start = closest(a),
    goal = closest(b);
  if (start === undefined || goal === undefined) return [];
  // Different components can never connect: skip a search that would visit
  // every node it can reach before failing.
  const component = navigationComponents(available);
  if (component[start] !== component[goal]) return [];
  // A metre swum costs a planner several walked (src/swimming.ts).
  const swim = map.canal ? (u: Vec, v: Vec) => {
    const x = (u.x + v.x) / 2, z = (u.z + v.z) / 2;
    // The canal's baked field first: off the water no ground height is needed
    // (it was a fifth of all bot time at Nimy, for edges nowhere near the canal).
    return canalDepthInto(x, z, map) > -0.5 && swimmingAt(x, z, groundHeight(x, z, map), map) ? dist(u, v) * (swimRules.routeCost - 1) : 0;
  } : undefined;
  // Bots' searches (the deferred ones) open at most botWorkRules.searchNodes
  // nodes. One cut short leads toward the goal as far as it got, and the
  // walker asks again from there.
  // Nor does a search take the tick past botWorkRules.ceiling: it gets what
  // room the tick has left, and never less than `searchFloor`.
  const cap = deferred ? Math.min(botWorkRules.searchNodes, searchRoom()) : Infinity;
  const opened = searchWork.expanded;
  const found = searchGraph(nodes, edges, start, goal, swim && extra ? (u, v) => swim(u, v) + extra(u, v) : swim ?? extra, limit, cap);
  if (deferred) spendSearchRoom(searchWork.expanded - opened);
  if (!found) return [];
  const route: Vec[] = found.map((i) => nodes[i]);
  if (!searchWork.cut) route.push({ ...b });
  // Do not walk back to a nearby lattice anchor when the next one is clear.
  // Only anchors within `routeTrimReach`: each test walks the whole line from
  // `a` again, so on open ground with the route in view for 100 m this loop
  // alone took up to 32,000 ground samples in one decision (Nimy, capture the
  // flag). The walker asks again long before it gets that far.
  // The first anchor is always tested, however far the next lies: it may be
  // behind the walker.
  for (let first = true; route.length > 1 && (first || dist(a, route[1]) <= routeTrimReach) && walkSegment(a, route[1], map); first = false) route.shift();
  return route;
}
export function botAimOffset(p: Soldier, tick: number, baseSpread: number) {
  const sample = (index: number) => {
    let seed =
      (Math.imul(index + 1, 374761393) + Math.imul(p.id + 1, 668265263)) >>> 0;
    seed = Math.imul(seed ^ (seed >>> 13), 1274126177) >>> 0;
    const angle = (seed / 4294967296) * Math.PI * 2;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const radius = Math.sqrt(seed / 4294967296);
    return { yaw: Math.cos(angle) * radius, pitch: Math.sin(angle) * radius };
  };
  const time = (tick + p.id * 7) / 30;
  const index = Math.floor(time);
  const blend = smooth(time - index);
  const a = sample(index),
    b = sample(index + 1);
  const spread = baseSpread * (1 + 0.75 * p.aimBloom);
  return {
    yaw: (a.yaw + (b.yaw - a.yaw) * blend) * spread,
    pitch: (a.pitch + (b.pitch - a.pitch) * blend) * spread,
  };
}
// Per-soldier variation keeps attention breaks/reactions staggered without
// consuming the gameplay RNG or changing projectile randomness.
const botAttentionSample = awarenessSample;
function beginBotFocus(g: Game, p: Soldier) {
  const min = Math.max(1, g.botSettings.focusMinTicks),
    max = Math.max(min, g.botSettings.focusMaxTicks);
  p.focusUntil =
    g.botSettings.focusMaxTicks > 0
      ? g.tick +
        min +
        Math.floor(botAttentionSample(p, g.tick, 17) * (max - min + 1))
      : 0;
  g.emit({
    type: "botAttention",
    actor: p.id,
    target: p.target,
    phase: "acquired",
    until: p.focusUntil,
  });
}
function changeBotTarget(g: Game, p: Soldier, target: number) {
  if (p.target >= 0)
    g.emit({
      type: "botAttention",
      actor: p.id,
      target: p.target,
      phase: "lost",
      until: g.tick,
    });
  // A hive soldier taking back the man he lost a moment ago carries on with
  // his reaction and sights as they were (src/hive-soldier.ts).
  const resumed = hiveSoldier(g, p) ? rememberTarget(g, p, p.target, target) : undefined;
  if (target >= 0 && resumed === undefined) {
    const nextLook = p.awareness.nextLook;
    p.awareness = freshAwareness();
    p.awareness.nextLook = nextLook;
  } else if (target < 0) p.awareness.visible = false;
  p.target = target;
  p.spottedAt = resumed ?? g.tick;
  p.focusUntil = 0;
  if (target >= 0) beginBotFocus(g, p);
}
const navigationSteps = new WeakMap<Soldier, { revision: number; point: Vec }>();
export function safeBotDestination(g: Game, p: Soldier): Vec | undefined {
  let dest: Vec | undefined = p.path[0];
  const revision = g.map.destruction?.revision ?? 0;
  const checked = navigationSteps.get(p);
  if (dest && (checked?.revision !== revision || checked.point !== dest)) {
    navigationSteps.set(p, { revision, point: dest });
    if (!navigationStep(p, dest, g.map)) {
      p.path = []; dest = undefined;
      p.nextThink = Math.min(p.nextThink, g.tick + 1 + p.id % 5);
    }
  }
  return dest;
}
// A soldier's senses and fieldcraft from his side's level: the hive brain's
// dials; legacy bots keep the old fixed values.
const legacySenses = { sight: 1, view: 1.1, shotNotice: 40, coverSense: 1 };
export function senses(g: Game, p: Soldier): Pick<BotSettings, "sight" | "view" | "shotNotice" | "coverSense"> {
  const s = g.settingsOf(p.team);
  return s.brain === "hive" ? s : legacySenses;
}
// Team size from which bots think every other tick (Game.botThinkStride).
export const largeBattleTeamSize = 48;
// A bot's order carried into a tick it doesn't think on: keep moving, aiming,
// holding the trigger and stance, but don't repeat one-shot presses.
export function carryCommand(c: Command, keepMoving = true): Command {
  const {artillery: _a, flare: _f, gasStrike: _g, grenade: _gr, smoke: _s, interact: _i, deployGun: _d, packGun: _p,
    redeploy: _r, gasMask: _m, whistle: _w, equip: _e, loadout: _l, throwSpeed: _t, ...kept} = c;
  // Arriving at the last point of its route, stand rather than step past it.
  return keepMoving ? { ...kept, grenade: false } : { ...kept, grenade: false, x: 0, z: 0, sprint: false };
}
// What the next search of a bot's decision may spend: the room its tick has
// left, or the search floor while the decision's share of it lasts.
export function searchRoom(): number {
  if (searchWork.room >= botWorkRules.searchFloor) return searchWork.room;
  return Math.max(searchWork.room, Math.min(botWorkRules.searchFloor, searchWork.floor), botWorkRules.searchCrumb);
}
export function spendSearchRoom(units: number) {
  const past = units - Math.max(0, searchWork.room);
  if (past > 0) searchWork.floor -= past;
  searchWork.room -= units;
}
export function botCommand(g: Game, p: Soldier): Command {
  // Whole counts are taken apart before they are turned into units: the
  // running totals are shared by every game in the process, and a difference
  // of two large sums in fifths would carry their rounding into the count.
  const nodes = searchWork.expanded, samples = walkWork.samples;
  const start = battlePerformance.begin();
  searchWork.room = botWorkRules.ceiling - g.scheduler.usedAll(g.tick);
  searchWork.floor = botWorkRules.decisionFloor;
  try { return pickBotCommand(g,p); } finally {
    searchWork.room = Infinity;
    searchWork.floor = Infinity;
    g.scheduler.charge(g.tick, "think", searchWork.expanded - nodes + (walkWork.samples - samples) / botWorkRules.samplesPerUnit);
    battlePerformance.end("bots",start);
  }
}
// Down, a bot lies still and fights with the pistol; sent to a downed
// comrade, it goes to help; lightly wounded and out of the fight, it
// dresses the wound.
function pickBotCommand(g: Game, p: Soldier): Command {
  if (p.downed) return downedBotCommand(chooseBotCommand(g, p));
  // At a field gun's sights the layer does nothing else (src/bot-field-gun.ts).
  if (p.mountedGun !== undefined && g.emplacements.get(p.mountedGun)?.field)
    return fieldGunBotCommand(g, p, { ...idle(), yaw: p.yaw, pitch: p.pitch, crouch: true });
  // A bot wedged where its route can't leave from steps off (src/bot-unstick.ts).
  // On a motorcycle nobody stops to drag a comrade or dress a wound (src/bot-sidecar.ts).
  const riding = p.sidecar !== undefined;
  return (riding ? undefined : stretcherBotCommand(g, p, () => chooseBotCommand(g, p)) ?? rescueBotCommand(g, p, () => chooseBotCommand(g, p)) ?? dressBotCommand(g, p)) ??
    unstick(g, p, columnBotCommand(g,p,zeroHourBotCommand(g,p,fieldGunBotCommand(g,p,mortarBotCommand(g,p,sidecarBotCommand(g,p,nestBotCommand(g,p,emplacementBotCommand(g,p,moraleBotCommand(g,p,() => chooseBotCommand(g,p),g.tactics ? storming(g,p,squadOf(g,p)) : false)))))))));
}
// In the canal a bot neither fights nor takes cover: it swims on along its
// route, or for the nearest landing steps, and climbs out (src/swimming.ts).
function swimBotCommand(g: Game, p: Soldier): Command | undefined {
  if (!swimming(g.map, p)) return undefined;
  const c = { ...idle(), yaw: p.yaw, pitch: p.pitch };
  const goal = p.path[p.path.length - 1] ?? p.villagePlan?.goal ?? g.sectors[p.objective];
  if (!p.path.length || g.tick >= p.nextThink) {
    p.nextThink = g.tick + 30;
    p.path = goal ? pathfind(p, goal, g.map, true) : [];
    if (!p.path.length) {
      const steps = (g.map.terrain?.ramps ?? []).filter((r) => r.low <= g.map.canal!.bed + 0.01);
      const r = steps.reduce<(typeof steps)[number] | undefined>((best, q) => !best || dist(p, q) < dist(p, best) ? q : best, undefined);
      if (r) p.path = [{ x: r.x - r.direction * (r.w / 2 - 0.5), z: r.z }, { x: r.x + r.direction * (r.w / 2 + 1), z: r.z }];
    }
  }
  while (p.path.length > 1 && dist(p, p.path[0]) < 1) p.path.shift();
  const dest = p.path[0];
  if (!dest) return c;
  const d = Math.max(0.1, dist(p, dest));
  c.x = (dest.x - p.x) / d;
  c.z = (dest.z - p.z) / d;
  p.mode = "Swimming";
  return c;
}
function chooseBotCommand(g: Game, p: Soldier): Command {
  const swim = swimBotCommand(g, p);
  if (swim) return swim;
  const evasion = evadeArtillery(g, p);
  if (evasion) return evasion;
  const gasEscape = escapeGas(g, p);
  if (gasEscape) return gasEscape;
  const escape = collapseEscape(g, p);
  if (escape) return escape;
  const charge = chargeCommand(g, p);
  if (charge) return charge;
  const coverReaction = reactionCoverCommand(g, p);
  if (coverReaction) return coverReaction;
  const duck = suppressionCommand(g, p);
  if (duck) return braceCommand(g, p, duck);
  const c = idle();
  // Gas onto a tight knot of enemies, otherwise high explosive.
  c.gasStrike = botGasTarget(g, p) ?? undefined;
  // A storm of the keep calls the guns onto it first (src/hive-storm.ts).
  const squad = g.tactics ? squadOf(g, p) : undefined;
  if (!c.gasStrike) c.artillery = stormFireMission(g, p, squad) ?? botArtilleryTarget(g, p) ?? undefined;
  c.flare = botFlareTarget(g, p) ?? undefined;
  c.reload =
    p.ammo < 1 ||
    (p.ammo < (p.weapon === "serviceRifle" ? 2 : 15) && p.target < 0);
  c.yaw = p.yaw;
  c.pitch = p.pitch;
  if (stormSmoke(g, p, squad, c)) return c;
  // A capture-the-flag order, or for the anti-tank kit an enemy tank to hunt
  // down (src/anti-tank.ts), outranks the firing step or the flag.
  const ctfRaid = ctfGoal(g, p), hunt = ctfRaid ? undefined : antiTankHunt(g, p);
  // Some attackers on the Nimy bank make for the swing bridge's gear.
  // Riflemen called up to crew a field gun walk to its seat.
  const raid = ctfRaid ?? hunt ?? fieldGunPost(g, p) ?? swingWinchGoal(g, p);
  const station = raid ? undefined : firingPosition(g, p);
  if (g.tick >= p.nextThink && p.assaultId === null) {
    p.nextThink = g.tick + 30;
    const ordered = station || raid ? undefined : squadObjective(g, p);
    if (raid) {
      p.path = pathfind(p, raid, g.map, true, dangerCost(g, p.team));
      if (!p.path.length && dist(p, raid) > 1) {
        if (ctfRaid) ctfGoalUnroutable(g, p);
        else if (hunt) blockAntiTankHunt(g, p);
      }
    }
    else if (station) p.path = pathfind(p, station, g.map, true);
    else if (ordered !== undefined) {
      p.objective = ordered;
      // The flank party of a squad on its fix-and-flank drill walks round to
      // the side of the flag first (src/hive-section.ts).
      // A squad gathering to storm the keep walks to its forming-up point
      // and waits there for the go (src/hive-storm.ts).
      const forming = g.ctf ? null : stormPoint(g, p, squad);
      const round = g.ctf || forming ? null : flankPoint(g, p, squad);
      const goal = forming && !forming.there ? forming.at : round;
      const way = goal ? pathfind(p, goal, g.map, true, dangerCost(g, p.team)) : [];
      if (round && !way.length) flankUnreachable(p, squad);
      if (forming?.there) p.path = [];
      else if (way.length) p.path = way;
      else if (usesVillageTactics(g.map))
        planVillageMove(g, p, (a, b) => pathfind(a, b, g.map, true, dangerCost(g, p.team)));
      else p.path = pathfind(p, g.sectors[p.objective], g.map, true, dangerCost(g, p.team));
    } else {
      const ranks = g.sectors.map((s, i) => ({
        i,
        open: objectiveOpen(g, i),
        weight:
          dist(p, s) +
          (s.owner === p.team ? 32 : 0) +
          (s.contested ? -10 : 0) +
          g.players.filter(
            (q) => q !== p && q.team === p.team && q.objective === i,
          ).length *
            14,
      }));
      ranks.sort((a, b) => Number(b.open) - Number(a.open) || a.weight - b.weight);
      const current = ranks.find((rank) => rank.i === p.objective)!;
      if (!current.open || ranks[0].weight + 12 < current.weight) p.objective = ranks[0].i;
      if (usesVillageTactics(g.map))
        planVillageMove(g, p, (a, b) => pathfind(a, b, g.map, true, dangerCost(g, p.team)));
      else p.path = pathfind(p, g.sectors[p.objective], g.map, true, dangerCost(g, p.team));
    }
  }
  // In attack and defend bots open fire only at the usual reach: trading
  // shots across Ypres's wide no man's land, the attack never got over it.
  const range = g.offensive ? Math.min(botEngagementCap, botReach(g.map, g.botSettings)) : botReach(g.map, g.botSettings);
  if (
    p.target >= 0 &&
    p.focusUntil > 0 &&
    g.botSettings.focusMaxTicks > 0 &&
    g.tick >= p.focusUntil
  ) {
    const min = g.botSettings.distractionMinTicks,
      max = Math.max(min, g.botSettings.distractionMaxTicks);
    p.distractedUntil =
      g.tick +
      min +
      Math.floor(botAttentionSample(p, g.tick, 53) * (max - min + 1));
    g.emit({
      type: "botAttention",
      actor: p.id,
      target: p.target,
      phase: "distracted",
      until: p.distractedUntil,
    });
    p.distractedFrom = p.target;
    p.target = -1;
    p.spottedAt = g.tick;
    p.focusUntil = 0;
    p.awareness.confidence = 0;
    p.awareness.visible = false;
  }
  if (
    g.tick >= p.distractedUntil &&
    (g.botSettings.awareness
      ? g.tick >= p.awareness.nextLook
      : dueOn(g.tick, p.id, 3))
  ) {
    p.awareness.nextLook = g.tick + 5 + (p.id % 5);
    const visible = (q: Soldier) =>
      q.team !== p.team &&
      targetable(g, q) &&
      (canNotice(g, p, q) || (!!g.tactics && audible(g, p, q))) &&
      // At night an unlit soldier is only seen close up (src/night.ts).
      dist(q, p) < Math.min(range * senses(g, p).sight, sightLimit(g, q)) &&
      !smokeBlocks(
        g,
        { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z },
        { x: q.x, y: q.y + exposedAimHeight(g.map, q), z: q.z },
      ) &&
      g.collision.ray(
        { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z },
        { x: q.x, y: q.y + exposedAimHeight(g.map, q), z: q.z },
      ) > 0.99;
    const existing = g.players.find((q) => q.id === p.target);
    // Each enemy's distance once, not again at every comparison of the sort.
    const ranged: { q: Soldier; d: number }[] = [];
    for (const q of g.players) {
      if (q.team === p.team || Math.abs(q.x - p.x) >= range || Math.abs(q.z - p.z) >= range || !targetable(g, q)) continue;
      const d = dist(q, p);
      if (d < range) ranged.push({ q, d });
    }
    // With squad tactics, the most dangerous visible enemy among the nearest
    // few comes first; otherwise the nearest.
    // On the hive brain, a cost weighed over the nearest few (src/hive-soldier.ts).
    let target: Soldier | undefined;
    if (hiveSoldier(g, p)) target = scoredTarget(g, p, ranged, existing, visible);
    else {
      const near = ranged.sort((a, b) => a.d - b.d).slice(0, 6).map((r) => r.q);
      if (g.tactics) near.sort((a, b) => threatScore(g, p, a) - threatScore(g, p, b));
      target = existing && visible(existing) ? existing : near.find(visible);
    }
    if ((target?.id ?? -1) !== p.target)
      changeBotTarget(g, p, target?.id ?? -1);
    if (target) {
      observeTarget(g, p, target, target.y + exposedAimHeight(g.map, target));
      reportContact(g, p, target);
      reportSighting(g, p, target);
    } else listen(g, p);
  }
  let target = g.players.find((q) => q.id === p.target && targetable(g, q));
  if (target && p.focusUntil === 0 && g.botSettings.focusMaxTicks > 0)
    beginBotFocus(g, p);
  if (
    target &&
    (smokeBlocks(
      g,
      { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z },
      {
        x: target.x,
        y: target.y + exposedAimHeight(g.map, target),
        z: target.z,
      },
    ) ||
      ((target.crouched ||
        (g.tick >= p.awareness.nextTrigger && g.tick >= p.nextShot)) &&
        g.collision.ray(
          { x: p.x, y: p.y + rifleHeight(g.map, p), z: p.z },
          {
            x: target.x,
            y: target.y + exposedAimHeight(g.map, target),
            z: target.z,
          },
        ) < 0.99))
  ) {
    changeBotTarget(g, p, -1);
    target = undefined;
  }
  p.awareness.confidence = clamp(
    p.awareness.confidence + (target && p.awareness.visible ? 1 / 30 : -1 / 20),
    0,
    1,
  );
  if (startLoneCharge(g, p, target)) return chargeCommand(g, p) ?? c;
  if (botMeleeIntent(g, p, target, c)) return c;
  const objective = raid ?? station ?? p.villagePlan?.goal ?? g.sectors[p.objective];
  while (
    p.path.length &&
    (!g.map.buildings || Math.abs(p.y-(p.path[0].y ?? groundHeight(p.path[0].x,p.path[0].z,g.map)))<.24) &&
    dist(p, p.path[0]) < (station ? (p.path.length === 1 ? 0.15 : 0.6) : 1) &&
    (p.path.length === 1 || walkSegment(p, p.path[1], g.map))
  )
    p.path.shift();
  const dest = safeBotDestination(g, p);
  if (
    dest &&
    (dist(p, objective) > (p.villagePlan ? 0.8 : station ? 0.15 : raid ? 1 : 4) ||
      (usesVillageTactics(g.map) && !flagOccupant(g, p, g.sectors[p.objective])))
  ) {
    const d = dist(p, dest);
    c.x = (dest.x - p.x) / Math.max(0.1, d);
    c.z = (dest.z - p.z) / Math.max(0.1, d);
    c.sprint = !target;
    p.mode = "Navigate";
    // The next step of the route climbs through a blast hole: face it and go.
    if (d < 2.4 && !p.mantle && !p.crouched && g.tick >= p.nextMantle && !walkSegment(p, dest, g.map) && breachVault(p, dest, g.map)) {
      c.mantle = true;
      c.sprint = false;
      c.yaw = Math.atan2(dest.x - p.x, -(dest.z - p.z));
      p.mode = "Climbing through breach";
    }
    if (g.tactics && !formUp(g, p, c) && !stackAtDoor(g, p, c) && !overwatchHold(g, p, c, !!target, (at) => villageCover(g, p, at, true)) && !target)
      checkCorners(g, p, c);
  } else {
    const flag =
      g.scoring === "domination"
        ? g.sectors.find((s) => flagOccupant(g, p, s))
        : undefined;
    p.mode = flag
      ? flag.contested
        ? "Contesting flag"
        : flag.owner === p.team
          ? "Defending flag"
          : "Capturing flag"
      : station
        ? "Firing step"
        : "Capture";
    if (station) c.yaw = p.team === "blue" ? Math.PI / 2 : -Math.PI / 2;
  }
  const personal = station ? 0.75 : 1.4;
  for (const q of g.players)
    if (
      (!p.villagePlan || q.team !== p.team) &&
      q !== p &&
      q.hp > 0 &&
      // A box test first: the exact distance only for those close by.
      Math.abs(p.x - q.x) < personal && Math.abs(p.z - q.z) < personal &&
      dist(p, q) < personal
    ) {
      const d = Math.max(0.1, dist(p, q));
      c.x += ((p.x - q.x) / d) * 0.7;
      c.z += ((p.z - q.z) / d) * 0.7;
    }
  // A short lapse of attention mid-fight is not a cue to set off along the
  // route again: the enemy is still there, so keep the same footing on him.
  const lapsed = !target && !station && g.tick < p.distractedUntil
    ? g.players.find((q) => q.id === p.distractedFrom && q.hp > 0)
    : undefined;
  let holding = false;
  if (lapsed) {
    if (!p.villagePlan) {
      c.x *= 0.2;
      c.z *= 0.2;
      c.sprint = false;
    }
    respectTarget(p, lapsed, c, !!p.villagePlan);
    const range = dist(p, lapsed);
    if (!raid && !storming(g, p, squad) && holdsUnderContact(g, p, range)) { holding = true; holdStance(g, p, c, range); }
  }
  if (target) {
    p.mode = "Engage";
    const d = dist(p, target);
    // A charger runs straight at you in the open: easier to lead and to hit.
    const exposed = charging(target);
    const error = botAimOffset(
      p,
      g.tick,
      (exposed ? chargeRules.chargerAim : 1) *
      botLongAim(d) *
      g.settingsOf(p.team).aimError *
        (p.weapon === "machineGun" ? 1.35 : 1) *
        (1 +
          p.suppression * 1.5 +
          (g.botSettings.awareness
            ? (1 - p.awareness.confidence) * 0.8 + Math.hypot(p.vx, p.vz) * 0.08
            : 0)),
    );
    const seen =
      g.botSettings.awareness && p.awareness.observed
        ? p.awareness.observed
        : {
            x: target.x,
            y: target.y + exposedAimHeight(g.map, target),
            z: target.z,
          };
    const velocity = g.botSettings.awareness
      ? p.awareness.velocity
      : { x: target.vx, z: target.vz };
    // Aim from delayed observations and estimated movement, not live target velocity.
    const rx = seen.x - p.x,
      rz = seen.z - p.z;
    const speed = weaponProfile(p).projectileSpeed;
    const a = velocity.x ** 2 + velocity.z ** 2 - speed ** 2;
    const b = 2 * (rx * velocity.x + rz * velocity.z);
    const lead = clamp(
      (-b - Math.sqrt(Math.max(0, b * b - 4 * a * d * d))) / (2 * a),
      0,
      projectileRange / speed,
    );
    const estimate = g.botSettings.awareness
      ? Math.min(0.7, lead) *
        (exposed ? chargeRules.chargerLead : 0.35 + awarenessSample(p, p.spottedAt, 337) * 0.35)
      : lead;
    const aimX = rx + velocity.x * estimate,
      aimZ = rz + velocity.z * estimate;
    const aimDistance = Math.hypot(aimX, aimZ);
    const aimYaw = Math.atan2(aimX, -aimZ);
    // Engagement commands use ADS, including the optional driver in slot zero.
    const eyeHeight = p.y + eyeHeightOf(p);
    c.yaw = aimYaw + error.yaw;
    c.pitch = Math.atan2(seen.y - eyeHeight, aimDistance) + error.pitch;
    if (g.botSettings.awareness) {
      c.yaw = turnToward(p.yaw, c.yaw, 0.075);
      c.pitch = p.pitch + clamp(c.pitch - p.pitch, -0.035, 0.035);
    }
    c.aim = true;
    c.sprint = false;
    c.fire =
      g.tick - p.spottedAt >=
        g.settingsOf(p.team).reactionTicks +
          Math.floor(
            (g.settingsOf(p.team).reactionTicks > 0
              ? g.settingsOf(p.team).reactionJitterTicks + 1
              : 0) * botAttentionSample(p, p.spottedAt, 89),
          ) &&
      (g.botSettings.awareness
        ? g.botSettings.burstFireTicks > 0
        : g.tick % g.botSettings.burstPeriodTicks <
          g.botSettings.burstFireTicks) &&
      (!g.botSettings.awareness ||
        (p.awareness.confidence >= 0.75 &&
          Math.abs(angleDelta(c.yaw, aimYaw)) < 0.12));
    if (p.combatReaction && g.tick < p.combatReaction.pauseUntil) c.fire = false;
    if (c.fire) {
      c.fire = semiAutoIntent(g, p);
      if (c.fire && p.weapon === "machineGun" && botHoldsFire(p.barrel)) c.fire = false;
      if (c.fire && g.botSettings.awareness) {
        const scatter =
          maskedBotAim(p) *
          g.settingsOf(p.team).aimError *
          (p.weapon === "machineGun" ? 0.9 : 0.65) *
          (1 + p.suppression);
        c.yaw += (awarenessSample(p, g.tick, 401) * 2 - 1) * scatter;
        c.pitch += (awarenessSample(p, g.tick, 409) * 2 - 1) * scatter;
      }
    }
    // At range, half a squad holds and fires while the other half moves up
    // (src/bot-contact.ts); close in, the old footwork.
    // Raiders after an enemy flag or tank keep going (src/ctf.ts pressOn).
    // A storm of the keep, gathering or gone, keeps moving while it shoots
    // (src/hive-storm.ts): stopping to trade shots is what bled attacks out.
    const forming = stormPoint(g, p, squad);
    const pressing = storming(g, p, squad) || (!!forming && !forming.there);
    holding = !station && !raid && !pressing && holdsUnderContact(g, p, d);
    const advance = pressing ? 1 :
      p.villagePlan && dist(p, p.villagePlan.goal) > 1.4 ? 0.75 : 0.2;
    c.x *= advance;
    c.z *= advance;
    // Don't creep on along the route past (or away from) the man being shot at.
    if (!station && !pressing) respectTarget(p, target, c, !!p.villagePlan);
    if (holding) holdStance(g, p, c, d);
    else if (!station && !p.villagePlan && g.tick % 90 < 30) {
      c.x += Math.cos(c.yaw) * 0.5;
      c.z += Math.sin(c.yaw) * 0.5;
      p.mode = "Reposition";
    }
  } else if (Math.hypot(c.x, c.z) > 0.1) c.yaw = Math.atan2(c.x, -c.z);
  if (
    !target &&
    g.botSettings.awareness &&
    p.awareness.observed &&
    g.tick - p.awareness.seenAt < 60
  ) {
    const seen = p.awareness.observed;
    c.yaw = turnToward(
      p.yaw,
      Math.atan2(seen.x - p.x, p.z - seen.z) +
        Math.sin((g.tick + p.id) * 0.08) * 0.25,
      0.04,
    );
    p.mode = "Searching";
  }
  if (!target && g.tactics && !station && g.tick >= p.distractedUntil) {
    // A heard enemy, or one a squadmate saw, draws the eyes; gunners and
    // some riflemen fire at a position they can no longer see.
    const sound = heard(g, p), contact = squadContact(g, p);
    if (!suppressiveFire(g, p, c) && p.mode !== "Searching") {
      // Moving soldiers watch their way ahead; a close sound still turns them.
      const holding = Math.hypot(c.x, c.z) < 0.1;
      const toward = sound && (holding || dist(p, sound) < 15) ? sound : holding ? contact : null;
      if (toward && squadFeatures.attention && dist(p, toward) < 60) {
        c.yaw = turnToward(p.yaw, Math.atan2(toward.x - p.x, p.z - toward.z), 0.05);
        p.mode = sound ? "Listening" : "Watching contact";
      }
    }
    if (grenadeCommand(g, p, c)) return braceCommand(g, p, c);
  }
  if (g.tactics) reloadCallout(g, p, c);
  if (g.tick < p.distractedUntil) p.mode = "Scanning";
  if (
    g.map.terrain &&
    !station &&
    !p.mantle &&
    !p.hop &&
    !p.fall &&
    g.tick >= p.nextMantle &&
    Math.abs(p.x) < 34 &&
    dueOn(g.tick, p.id, 6)
  ) {
    const landing = mantleLanding(p, c, g.map);
    c.mantle ||= !!landing && dist(landing, objective) + 0.3 < dist(p, objective);
  }
  if (usesVillageTactics(g.map)) {
    villageSteering(g, p, c, target ? dist(p, target) : Infinity, holding);
    screenCrossing(g, p, c, objective);
  }
  // The anti-tank kit turns on an enemy tank in sight (src/anti-tank.ts).
  antiTankBotAim(g, p, c, target);
  return braceCommand(g, p, assaultCommand(g, p, ctfBotCommand(g, p, c)));
}
