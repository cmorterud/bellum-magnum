import { freshAwareness } from "../awareness";
import type { Soldier } from "../sim-types";
import { idle, type Command } from "../command";
type PoseCommand = Partial<Pick<Command, "aim" | "fire" | "sprint" | "firstPerson">>;
type TransientPose = Pick<
  Soldier,
  | "melee"
  | "mantle"
  | "hop"
  | "fall"
  | "combatReaction"
  | "throwAction"
  | "throwUntil"
  | "reloadAt"
  | "recoilPitch"
  | "recoilYaw"
  | "recoilShots"
  | "lastShotAt"
  | "landedAt"
  | "staggerAt"
  | "duckUntil"
  | "barrel"
  | "lastHit"
  | "woundMarks"
  | "downed"
  | "tending"
  | "prone"
  | "proneAt"
>;

// Everyone gets the positions, visible actions, and scoreboard. All other
// simulation state stays at the Worker unless the owning client needs it.
export type SoldierSnapshot = Pick<
  Soldier,
  | "id"
  | "team"
  | "teamIndex"
  | "faction"
  | "loadout"
  | "unarmed"
  | "x"
  | "y"
  | "z"
  | "vx"
  | "vz"
  | "yaw"
  | "pitch"
  | "hp"
  | "crouched"
  | "weapon"
  | "weaponId"
  | "weaponChange"
  | "equippedSlot"
  | "ammo"
  | "mountedGun"
  | "tank"
  | "sidecar"
  | "gasMask"
  | "periscope"
  | "kills"
  | "assists"
  | "deaths"
  | "captures"
> &
  Partial<TransientPose> &
  Partial<Pick<Soldier, "weaponDropped">> & { command?: PoseCommand };

export type LocalSoldierSnapshot = Pick<
  Soldier,
  | "command"
  | "inventory"
  | "reserve"
  | "grenades"
  | "smokes"
  | "nextShot"
  | "aimBloom"
  | "aimMotion"
  | "aimSince"
  | "suppression"
  | "staggerUntil"
  | "respawnAt"
  | "protectedUntil"
  | "boundaryWarning"
  | "lastDeath"
  | "deployAt"
  | "emplacementLost"
  | "packedEmplacement"
  | "flameKit"
  | "nextMantle"
  | "nextHop"
>;

const unsetActionTick = -1000;

export function soldierSnapshot(p: Soldier, tick: number): SoldierSnapshot {
  const { aim, fire, sprint, firstPerson } = p.command;
  return {
    id: p.id,
    team: p.team,
    teamIndex: p.teamIndex,
    faction: p.faction,
    loadout: p.loadout,
    unarmed: p.unarmed,
    x: p.x,
    y: p.y,
    z: p.z,
    vx: p.vx,
    vz: p.vz,
    yaw: p.yaw,
    pitch: p.pitch,
    hp: p.hp,
    crouched: p.crouched,
    weapon: p.weapon,
    weaponId: p.weaponId,
    weaponChange: p.weaponChange,
    equippedSlot: p.equippedSlot,
    ammo: p.ammo,
    mountedGun: p.mountedGun,
    tank: p.tank,
    sidecar: p.sidecar,
    gasMask: p.gasMask ?? undefined,
    periscope: p.periscope,
    kills: p.kills,
    assists: p.assists,
    deaths: p.deaths,
    captures: p.captures,
    command:
      aim || fire || sprint || firstPerson
        ? { aim: aim || undefined, fire: fire || undefined, sprint: sprint || undefined, firstPerson: firstPerson || undefined }
        : undefined,
    melee: p.melee ?? undefined,
    mantle: p.mantle ?? undefined,
    hop: p.hop ?? undefined,
    fall: p.fall ?? undefined,
    // Keep a margin for interpolation behind the authoritative tick.
    combatReaction: p.combatReaction && tick - p.combatReaction.tick < 20 ? p.combatReaction : undefined,
    throwAction: p.throwAction ?? undefined,
    throwUntil: p.throwUntil || undefined,
    reloadAt: p.reloadAt || undefined,
    recoilPitch: p.recoilPitch || undefined,
    recoilYaw: p.recoilYaw || undefined,
    recoilShots: p.recoilShots || undefined,
    lastShotAt: p.lastShotAt !== unsetActionTick ? p.lastShotAt : undefined,
    landedAt: p.landedAt !== unsetActionTick ? p.landedAt : undefined,
    staggerAt: p.staggerAt !== unsetActionTick ? p.staggerAt : undefined,
    duckUntil: p.duckUntil || undefined,
    barrel: p.barrel.heat || p.barrel.overheated ? p.barrel : undefined,
    lastHit: p.lastHit && tick - p.lastHit.tick < 24 ? p.lastHit : undefined,
    woundMarks: p.woundMarks?.length ? p.woundMarks : undefined,
    downed: p.downed ?? undefined,
    tending: p.tending ?? undefined,
    // Flat on the belly, and when that began, while the change is still easing in.
    prone: p.prone || undefined,
    proneAt: tick - p.proneAt < 30 ? p.proneAt : undefined,
    // A dead man whose weapon fell (src/weapon-drops.ts) is drawn without it.
    weaponDropped: p.weaponDropped || undefined,
  };
}

export function localSoldierSnapshot(p: Soldier): LocalSoldierSnapshot {
  return {
    command: p.command,
    inventory: p.inventory,
    reserve: p.reserve,
    grenades: p.grenades,
    smokes: p.smokes,
    nextShot: p.nextShot,
    aimBloom: p.aimBloom,
    aimMotion: p.aimMotion,
    aimSince: p.aimSince,
    suppression: p.suppression,
    staggerUntil: p.staggerUntil,
    respawnAt: p.respawnAt,
    protectedUntil: p.protectedUntil,
    boundaryWarning: p.boundaryWarning,
    lastDeath: p.lastDeath,
    deployAt: p.deployAt,
    emplacementLost: p.emplacementLost,
    packedEmplacement: p.packedEmplacement,
    flameKit: p.flameKit,
    // When the next jump may start, so the page starts it at the press as the server will.
    nextMantle: p.nextMantle,
    nextHop: p.nextHop,
  };
}

export function decodeSoldier(pose: SoldierSnapshot, local?: LocalSoldierSnapshot): Soldier {
  // A decoded soldier can be drawn by the existing renderer. The client never
  // advances its AI or combat simulation. Rebuild omitted fields each time so
  // a skipped packet cannot leave an old aim, throw, or reload pose active.
  return {
    reserve: 0,
    grenades: 0,
    smokes: 0,
    nextShot: 0,
    aimBloom: 0,
    suppression: 0,
    staggerUntil: 0,
    respawnAt: 0,
    protectedUntil: 0,
    nextMelee: 0,
    meleeHeld: false,
    meleeThreat: null,
    nextHop: 0,
    nextMantle: 0,
    botSmokeReadyAt: 0,
    nextDuck: 0,
    nextNearMiss: 0,
    suppressionShelter: null,
    assaultId: null,
    forwardPost: null,
    nextGrenade: 0,
    triggerHeld: false,
    triggerPressed: false,
    awareness: freshAwareness(),
    objective: 0,
    path: [],
    nextThink: 0,
    target: -1,
    spottedAt: 0,
    focusUntil: 0,
    distractedUntil: 0,
    distractedFrom: -1,
    mode: "",
    artilleryEvade: null,
    ...pose,
    ...local,
    melee: pose.melee ?? null,
    mantle: pose.mantle ?? null,
    hop: pose.hop ?? null,
    fall: pose.fall ?? null,
    combatReaction: pose.combatReaction ?? null,
    throwAction: pose.throwAction ?? null,
    throwUntil: pose.throwUntil ?? 0,
    reloadAt: pose.reloadAt ?? 0,
    recoilPitch: pose.recoilPitch ?? 0,
    recoilYaw: pose.recoilYaw ?? 0,
    recoilShots: pose.recoilShots ?? 0,
    lastShotAt: pose.lastShotAt ?? unsetActionTick,
    landedAt: pose.landedAt ?? unsetActionTick,
    staggerAt: pose.staggerAt ?? unsetActionTick,
    duckUntil: pose.duckUntil ?? 0,
    barrel: pose.barrel ?? { heat: 0, overheated: false },
    lastHit: pose.lastHit ?? null,
    woundMarks: pose.woundMarks ?? [],
    downed: pose.downed ?? null,
    tending: pose.tending ?? null,
    prone: pose.prone ?? false,
    proneAt: pose.proneAt ?? unsetActionTick,
    command: local?.command ?? { ...idle(), ...pose.command },
  };
}
