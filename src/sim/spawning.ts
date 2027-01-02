// Soldiers entering and leaving the battle: respawn, redeploy, kit choice,
// and the wounded taken off the field.
//
// Functions here take the Game (src/simulation.ts) as `g`; the Game keeps a
// method of the same name that calls each.
import { forwardDeployment } from "../deployment";
import { squadDeployment } from "../player-squads";
import { hiddenFrontSpawn, safeSpawnRules } from "../safe-spawn";
import { respawnPlace } from "../respawn-spots";
import { dismount, kitOwns, setsUpKit } from "../emplacements";
import { soldierHealth } from "../weapon-stats";
import type { DownedFate } from "../downed";
import { resetGas } from "../gas";
import { mortarMap } from "../mortar";
import { dropFlame } from "../flamethrower";
import { equipLoadout, kitFor, loadoutIds, factionFor, pistolOnly, rosterLoadout, type Loadout } from "../loadouts";
import { kitIssued, scopedAtPerches } from "../issued-kits";
import {
  grenadesCarried,
  masteryFor,
  masteryOffered,
  reserveCarried,
  rifleGrenadesCarried,
  supply,
  type PlayerPick,
} from "../class-mastery";
import { villageSpawn, usesVillageTactics } from "../village-tactics";
import { freshAwareness } from "../awareness";
import { smokeRules } from "../smoke";
import { spiesFull } from "../spy";
import { groundHeight, supportHeight } from "../map";
import { equippedStats, weaponProfile } from "../weapons";
import { fittingFor } from "../gun-fittings";
import { hordePlace } from "../horde/mode";
import { armAttacker } from "../hold-waves";
import { holdSpawn } from "../hold-line";
import { teamSpawn } from "../offensive";
import { reinforcementsLeft } from "../reinforcements";
import { clamp } from "../engine/vec";
import { idle } from "../command";
import type { Soldier } from "../sim-types";
import { mapTraits } from "../map-traits";
import type { Game } from "../simulation";

export function selectLoadout(g: Game, p: Soldier, loadout: Loadout) {
  // The server's check too: a co-op page may only ask for a kit its army issues here.
  if (!loadoutIds.includes(loadout) || !kitIssued(g.map, p.coat?.own ?? p.faction ?? factionFor(g.map, p.team), loadout, g.tanks.enabled))
    return;
  // A side has only so many spies.
  if (loadout === "spy" && spiesFull(g, p)) return;
  p.pendingLoadout = loadout;
  if (g.tick === 0) issue(g, p, loadout);
}

/** His kit in hand at once, with what goes with it. */
export function issue(g: Game, p: Soldier, loadout: Loadout) {
  equipLoadout(p, loadout, kitFor(g.map), !masteryOffered(g.map));
  supply(p);
}

/** The gun his kit brought him. */
const primaryStats = ({ inventory }: Soldier) =>
  inventory && equippedStats({ weapon: inventory.primary.kind, weaponId: inventory.primary.id });

/** Nothing fired or thrown this life. */
const untouched = (p: Soldier) =>
  p.hp > 0 &&
  p.lastShotAt < 0 &&
  p.grenades === grenadesCarried(p) &&
  p.smokes === smokeRules.perSpawn &&
  (p.rifleGrenades ?? 0) === rifleGrenadesCarried(p);

/**
 * What his player has picked for each class and gun (src/class-mastery.ts): it comes with the next life, as a
 * kit does. Online the room hears it just after he is seated: then a life not begun has it at once.
 */
export function selectMasteries(g: Game, p: Soldier, picked: readonly PlayerPick[]) {
  const first = p.masteries === undefined;
  p.masteries = masteryOffered(g.map) ? [...picked] : [];
  if (g.tick > 0 && !(first && untouched(p) && p.weapon === p.inventory?.primary.kind)) return;
  const loadout = p.loadout ?? "rifleman";
  if (p.mastery === masteryFor(p.masteries, loadout) && p.fitting === fittingFor(p.masteries, primaryStats(p))) return;
  const next = p.pendingLoadout;
  issue(g, p, loadout);
  p.pendingLoadout = next;
}

// The gun he left standing in his last life. A mortar is lost with its bombs;
// the new life carries a fresh one. A machine gun stays for his side, unless he
// comes back with the other set-up kit: he could neither pack the old gun nor
// set up the new one while it stood.
function clearLeftGun(g: Game, p: Soldier) {
  const left = g.emplacements.get(p.id);
  if (!left || !(left.mortar || (setsUpKit(p) && !kitOwns(p, left)))) return;
  const operator = left.operator === undefined ? undefined : g.players[left.operator];
  if (operator) dismount(g, operator, false);
  g.emplacements.delete(p.id);
}

export function respawn(g: Game, p: Soldier) {
  dismount(g, p, false);
  p.emplacementLost = false;
  p.packedEmplacement = undefined;
  dropFlame(g, p);
  p.burnUntil = 0;
  p.flameThreatUntil = 0;
  p.plate = undefined;
  const kept = p.pendingLoadout === p.loadout && !p.scavenged && p.mastery === masteryFor(p.masteries, p.loadout ?? "rifleman");
  const retainedPrimary = kept ? p.inventory?.primary : undefined;
  const legacyWeapon = p.inventory && p.inventory[p.equippedSlot ?? "primary"]!.kind !== p.weapon ? p.weapon : undefined;
  p.faction = factionFor(g.map, p.team);
  const rostered = rosterLoadout(p.teamIndex, g.teamSize, p.weapon, g.tanks.enabled, mortarMap(g.map));
  equipLoadout(
    p,
    p.pendingLoadout ??
      (g.humanPlayerIds.includes(p.id) ? "rifleman" : rostered === "marksman" && scopedAtPerches(g.map) ? "rifleman" : rostered),
    kitFor(g.map),
    !masteryOffered(g.map),
  );
  clearLeftGun(g, p);
  const retainedKind = legacyWeapon ?? (retainedPrimary?.kind !== "flamethrower" ? retainedPrimary?.kind : undefined);
  if (retainedKind && p.inventory && !pistolOnly(p)) {
    p.weapon = retainedKind;
    p.inventory.primary.kind = retainedKind;
    p.weaponId = retainedPrimary?.id ?? p.weaponId;
    p.inventory.primary.id = p.weaponId!;
  }
  const s = teamSpawn(g, p.team);
  if (g.teamSize <= 5 && !g.map.terrain) {
    p.x = s.x + (p.teamIndex - 2) * 1.8;
    p.z = s.z;
  } else {
    const columns = Math.ceil(Math.sqrt(g.teamSize));
    const rows = Math.ceil(g.teamSize / columns);
    p.x = s.x + ((p.teamIndex % columns) - (columns - 1) / 2) * 1.8;
    p.z = s.z + (Math.floor(p.teamIndex / columns) - (rows - 1) / 2) * 1.8;
  }
  p.slide = p.away = p.chute = p.aloft = p.burdened = p.horse = p.thrown = p.behind = undefined;
  const line = hordePlace(g, p) ?? holdSpawn(g, p) ?? hiddenFrontSpawn(g, p);
  if (line) {
    p.x = line.x;
    p.z = line.z;
  }
  const deployment = line ? null : villageSpawn(g, p);
  if (deployment) {
    p.x = deployment.x;
    p.z = deployment.z;
  }
  const spot = g.map.horde ? undefined : respawnPlace(g, p);
  if (spot) {
    p.x = spot.x;
    p.z = spot.z;
  }
  const forward = !g.map.horde && ((g.humanPlayerIds.includes(p.id) ? squadDeployment(g, p) : null) ?? forwardDeployment(g, p));
  if (forward) {
    p.x = forward.x;
    p.z = forward.z;
  }
  if (usesVillageTactics(g.map)) p.villagePlan = null;
  resetGas(p);
  const sky = g.map.sky;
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
    p.y = supportHeight(p.x, p.z, g.map, (s.y ?? 0) + 0.23, 0.45);
  } else if (s.y !== undefined) p.y = supportHeight(p.x, p.z, g.map, s.y + 0.25, 0.3);
  else p.y = groundHeight(p.x, p.z, g.map);
  p.yaw = !mapTraits(g.map).testRange ? (p.team === "blue" ? Math.PI / 2 : -Math.PI / 2) : 0;
  p.hp = soldierHealth;
  p.recentDamage = [];
  p.melee = null;
  p.nextMelee = g.tick;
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
  p.reserve = reserveCarried(p, profile.reserve);
  if (p.inventory) Object.assign(p.inventory[p.equippedSlot ?? "primary"]!, { ammo: p.ammo, reserve: p.reserve });
  supply(p);
  p.grenadeResupplyAt = 0;
  p.wireCut = p.mending = p.working = undefined;
  p.nextSupply = 0;
  p.bagging = p.bandageBag = undefined;
  p.coat = p.spying = p.bombed = p.wary = undefined;
  p.marked = null;
  p.botSmokeReadyAt = g.tick + smokeRules.botSpawnDelay;
  p.suppression = 0;
  p.combatReaction = p.combatCover = null;
  p.nextCombatReaction = p.nextCombatCover = g.tick;
  p.lastHit = null;
  p.woundMarks = [];
  p.downed = p.tending = null;
  p.downedThisLife = p.dressed = false;
  p.dressing = 0;
  p.dressingOf = undefined;
  p.rescueOf = p.rescueDrag = undefined;
  p.carrying = false;
  p.duckUntil = 0;
  p.nextDuck = g.tick;
  p.nextNearMiss = g.tick;
  p.suppressionShelter = null;
  p.assaultId = null;
  p.forwardPost = null;
  p.throwUntil = 0;
  p.throwAction = null;
  p.nextGrenade = g.tick;
  p.reloadAt = 0;
  p.mantle = null;
  p.hop = null;
  p.fall = null;
  p.dash = undefined;
  p.boundaryWarning = null;
  p.nextHop = g.tick;
  p.landedAt = -1000;
  p.nextMantle = g.tick;
  p.vx = 0;
  p.vz = 0;
  p.nextShot = g.tick;
  p.triggerHeld = p.triggerPressed = false;
  p.awareness = freshAwareness();
  p.aimBloom = 0;
  p.shock = 0;
  p.buriedUntil = undefined;
  p.recoilPitch = p.recoilYaw = p.recoilShots = 0;
  p.lastShotAt = -1000;
  p.barrel = { heat: 0, overheated: false };
  p.protectedUntil = g.tick + safeSpawnRules.protectedTicks;
  p.path = [];
  p.artilleryEvade = null;
  p.target = -1;
  p.spottedAt = g.tick;
  p.focusUntil = 0;
  p.distractedUntil = 0;
  p.distractedFrom = -1;
  p.mode = "Navigate";
  p.nextThink = g.tick + (p.teamIndex % 30);
  p.command = idle();
  armAttacker(g, p);
  g.emit({ type: "respawn", actor: p.id });
}

export function redeploy(g: Game, actor = 0): boolean {
  const p = g.players[actor];
  // With the pool spent there is nobody to redeploy as.
  if (g.phase !== "playing" || !p || p.hp <= 0 || !reinforcementsLeft(g, p.team)) return false;
  // Down and bleeding, redeploying is giving up.
  if (p.downed) {
    g.finishDowned(p, "gaveUp");
    return true;
  }
  // Intentional self-death follows the same corpse/action/respawn lifecycle,
  // without awarding anyone a kill or changing domination team scores.
  g.damage(p, p.hp, -1, null, { kind: "redeploy", weapon: "Redeploy" });
  return true;
}

// A downed soldier dies of the wound that put them down: the soldier who
// fired it gets the kill, as if it had killed outright.
export function finishDowned(g: Game, p: Soldier, fate: DownedFate) {
  const d = p.downed;
  if (!d || p.hp <= 0) return;
  g.dyingFate = fate;
  try {
    g.damage(p, p.hp, d.wound.source, d.team, { kind: d.wound.kind, weapon: d.wound.weapon, from: d.wound.from, zone: d.wound.zone });
  } finally {
    g.dyingFate = undefined;
  }
}

// Brought in by stretcher bearers: back in the fight from the aid post at
// once, without a death or a reinforcement.
export function evacuate(g: Game, p: Soldier) {
  if (!p.downed || p.hp <= 0) return;
  p.downed = null;
  g.respawn(p);
}
