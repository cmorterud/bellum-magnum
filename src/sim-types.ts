import type { Collider } from "./engine/collision";
import type { ShellKind } from "./shell-kinds";
import type { ArtilleryEvade } from "./artillery";
import type { Awareness } from "./awareness";
import type { BoundaryWarning } from "./boundary";
import type { SoldierCharge, Shaken, ChargeEvent } from "./charge";
import type { MusterEvent } from "./muster";
import type { Wound, DeathReport, DamageDetails } from "./combat-history";
import type { CombatReaction, CombatCover } from "./combat-reaction";
import type { Horse } from "./cavalry/horse";
import type { Command } from "./command";
import type { CtfEvent } from "./ctf";
import type { ValourEvent } from "./valour";
import type { IronEvent } from "./iron-trooper";
import type { MineEvent } from "./mine";
import type { MomentEvent } from "./moment-plan";
import type { DrillEvent } from "./basic-rules";
import type { GunnerEvent } from "./gunner-turn";
import type { SectionEvent } from "./section-roster";
import type { DestructionChange } from "./destruction";
import type { Downed, DownedEvent, DownedFate, Tending } from "./downed";
import type { Vec, V3 } from "./engine/vec";
import type { GasMask, GasEscape, GasEvent } from "./gas";
import type { HitRecord, WoundMark } from "./hit-reaction";
import type { WeaponSlot, FactionId, Loadout, WeaponState } from "./loadouts";
import type { Mark } from "./soldier-classes";
import type { MapDefinition } from "./map";
import type { MeleeAttack } from "./melee";
import type { PeriscopeState } from "./periscope";
import type { SidecarEvent } from "./sidecar";
import type { CalloutLine } from "./squads";
import type { StretcherEvent } from "./stretcher";
import type { TankEvent } from "./tanks";
import type { VillagePlan } from "./village-tactics";
import type { BarrelHeat } from "./weapon-heat";
import type { HitZone } from "./weapon-stats";
import type { MasteryId, PlayerPick } from "./class-mastery";
import type { FittingId } from "./gun-fittings";
import type { WeaponKind } from "./weapons";

export type Team = "blue" | "red";
// Who he is: side, place in the team, army and kit.
export interface SoldierIdentity {
  id: number;
  team: Team;
  teamIndex: number;
  faction?: FactionId;
  loadout?: Loadout;
  pendingLoadout?: Loadout;
  // What his player has picked for each class and each type of gun, and what this life
  // carries of it (src/class-mastery.ts, src/gun-fittings.ts).
  masteries?: PlayerPick[];
  mastery?: MasteryId;
  fitting?: FittingId;
  // Unarmed model for the scripted Training Grounds instructor.
  unarmed?: boolean;
  // A Training Grounds straw sack on its frame (src/training.ts): drawn as a
  // dummy, never killed, never moved.
  strawDummy?: boolean;
  // A pop-up plywood figure on Basic training's ranges: up to be shot at, or
  // lying back, since this tick (src/figure-target.ts).
  figureTarget?: { up: boolean; at: number; friend?: boolean };
  // The forward deployment point (a home flag id) this player chose, if any.
  deployAt?: string;
}
// His body in the world: position, facing, stance and movement.
export interface SoldierBody extends Vec {
  y: number;
  yaw: number;
  pitch: number;
  vx: number;
  vz: number;
  crouched: boolean;
  // Flat on the belly; a prone soldier is also crouched. proneAt: the tick
  // the last change of stance (down or up) began.
  prone: boolean;
  proneAt: number;
  // Bots: gone to ground in the open under fire until this tick (src/combat-reaction.ts).
  groundUntil?: number;
  nextGround?: number;
  mantle: Mantle | null;
  hop: Hop | null;
  fall: Fall | null;
  // Sliding or diving (src/dash.ts), and when he may again.
  dash?: Dash;
  nextDash?: number;
  nextHop: number;
  landedAt: number;
  nextMantle: number;
  command: Command;
}
// What he carries and how he is using it.
export interface SoldierWeapons {
  weapon: WeaponKind;
  weaponId?: string;
  weaponChange?: { tick: number; from: WeaponKind; fromId?: string; fromSlot?: WeaponSlot; startLower?: number };
  equippedSlot?: WeaponSlot;
  /** Not every class has a pistol (src/soldier-classes.ts). */
  inventory?: { primary: WeaponState; sidearm?: WeaponState };
  // The weapon in hand fell at death (src/weapon-drops.ts): draw the body without it.
  weaponDropped?: boolean;
  // Carrying a weapon taken from the ground; the next life brings the chosen kit's own.
  scavenged?: boolean;
  // Carries a trench club, swung with the melee key (src/close-quarters.ts).
  club?: boolean;
  // A spy (src/spy.ts): the enemy's coat on his back, what his hands are at and that a job is done with
  // Interact still held, the one bomb of this life spent, and the bots who have doubts about him.
  coat?: import("./spy").Coat;
  spying?: { kind: import("./spy").SpyWork; ticks: number; watched?: true };
  spied?: true;
  bombed?: boolean;
  wary?: import("./spy").Doubt[];
  // On a raid: the club is in his fist and the rifle on his back (src/missions/raider.ts).
  slung?: boolean;
  // Players only: valour earned this battle and not yet spent (src/valour.ts).
  valour?: number;
  // A kick under way, and a man thrown back by one (src/kick.ts).
  kick?: Kick;
  shove?: Shove;
  // The name he brought from a player's last battle (src/section.ts), in place of the one the rolls give him.
  name?: string;
  // Off the field and not drawn: a wave's man who has not come up yet, or has run (src/hold-line.ts).
  away?: boolean;
  // When a wave's man came up (src/hold-line.ts).
  upAt?: number;
  // The tick he jumped with a parachute (src/missions/).
  chute?: number;
  // Up in an aeroplane, or otherwise out of reach of the fight (src/missions/).
  aloft?: true;
  // The horse he rides (src/cavalry/horse.ts), and the tick he was thrown from one, while he lies where he fell.
  horse?: Horse;
  thrown?: number;
  // Up behind the rider with this id (src/missions/pillion.ts).
  behind?: number;
  // Has a wounded man across his shoulders.
  burdened?: true;
  // Steel plate left on an iron trooper (src/iron-rules.ts).
  plate?: number;
  commandInteractHeld?: boolean;
  aimMotion?: { tick: number; from: number; to: number; duration: number };
  aimSince?: number;
  ammo: number;
  reserve: number;
  grenades: number;
  smokes: number;
  // The rifleman's rifle grenades left this life (src/rifle-grenade.ts).
  rifleGrenades?: number;
  // A gunner's ammunition box (src/ammo-box.ts): when it may next hand this man a grenade.
  grenadeResupplyAt?: number;
  // The bandage bag a medic has put down this life (src/bandage-bag.ts).
  bandageBag?: import("./bandage-bag").BandageBag;
  // An engineer putting a broken wall back (src/repair.ts): which, and ticks so far.
  mending?: { id: string; ticks: number };
  // A sapper cutting wire (src/sapper.ts): which length, and ticks cut so far.
  wireCut?: { id: string; ticks: number };
  // An engineer's supplies this life, when an ammunition box may next add to them, and what he is putting up (src/engineer-works.ts).
  supplies?: number;
  nextSupply?: number;
  working?: { kind: "sandbags" | "wire"; x: number; z: number; yaw: number; ticks: number };
  // Ticks so far at a sandbag wall, putting it up or pulling it down (src/barricades.ts),
  // or at a great moment's charge (src/moments.ts).
  bagging?: number;
  reloadAt: number;
  nextShot: number;
  triggerHeld: boolean;
  triggerPressed: boolean;
  aimBloom: number;
  // Shell shock (src/shell-shock.ts): how shaken by shelling, 0..1, and the
  // last blast that concussed him (its tick and strength).
  shock?: number;
  concussedAt?: number;
  concussion?: number;
  // Half-buried by a close burst in a trench until this tick (src/shell-shock.ts).
  buriedUntil?: number;
  buriedAt?: number;
  // The periscope rifle's frame: how high it is raised, and whether its mirror is smashed.
  periscope?: PeriscopeState;
  recoilPitch: number;
  recoilYaw: number;
  recoilShots: number;
  lastShotAt: number;
  // Heat of the carried primary's barrel (src/weapon-heat.ts).
  barrel: BarrelHeat;
  throwUntil: number;
  throwAction: {
    startTick: number;
    releaseTick: number;
    smoke: boolean;
    released: boolean;
    /** How hard a bot means to throw. */
    speed?: number;
  } | null;
  nextGrenade: number;
}
// The guns and vehicles he crews.
export interface SoldierMounts {
  mountedGun?: number;
  // The tank this soldier is crewing (src/tanks.ts).
  tank?: number;
  // The timber slide he is riding down, and since when (src/timber-slides.ts).
  slide?: import("./timber-slides").SlideRide;
  // The sidecar motorcycle this soldier rides (src/sidecar.ts).
  sidecar?: number;
  emplacementLost?: boolean;
  packedEmplacement?: { ammo: number; reserve: number; hp: number; range?: number };
}
// Bayonet and butt-stroke fighting.
export interface SoldierMelee {
  melee: MeleeAttack | null;
  nextMelee: number;
  meleeHeld: boolean;
  meleeThreat: { target: number; since: number; lastTick: number } | null;
  staggerAt: number;
  staggerUntil: number;
}
// The flamethrower he carries and the fire on him.
export interface SoldierFlame {
  flameKit?: number;
  flamePrimary?: WeaponState;
  burnUntil?: number;
  burnSource?: number;
  burnTeam?: Team | null;
  burnFrom?: V3;
  lastFlameHitAt?: number;
  flameThreatUntil?: number;
  flameThreatFrom?: V3;
}
// Being shot at: suppression, ducking and taking cover.
export interface SoldierUnderFire {
  suppression: number;
  combatReaction?: CombatReaction | null;
  combatCover?: CombatCover | null;
  // Presentation only (src/hit-reaction.ts): the last hit that didn't kill, for
  // the flinch, and where the soldier has been wounded, for the dark patches.
  // Nothing in the simulation reads these.
  lastHit?: HitRecord | null;
  woundMarks?: WoundMark[];
  // Hit by an enemy sniper: marked for that side for a while (src/soldier-classes.ts).
  marked?: Mark | null;
  nextCombatReaction?: number;
  nextCombatCover?: number;
  duckUntil: number;
  nextDuck: number;
  nextNearMiss: number;
  suppressionShelter: Vec | null;
  awareness: Awareness;
}
// Health, death and the wounded: downed, dressing, rescue, gas.
export interface SoldierLife {
  hp: number;
  respawnAt: number;
  protectedUntil: number;
  // Set while outside the play area; see boundary.ts.
  boundaryWarning?: BoundaryWarning | null;
  recentDamage?: Wound[];
  lastDeath?: DeathReport;
  // Wounded and down, bleeding out (src/downed.ts); once a life.
  downed?: Downed | null;
  downedThisLife?: boolean;
  // Dragging or bandaging a downed comrade.
  tending?: Tending | null;
  // Self-dressing a light wound: ticks held, and whether this life's is used.
  dressing?: number;
  dressed?: boolean;
  // A stretcher bearer dressing a comrade on his feet (src/medic.ts): whom.
  dressingOf?: number;
  // Bots: the casualty this one is sent to help, and where to drag them.
  rescueOf?: number;
  rescueDrag?: { goal?: Vec; until: number };
  // Bearing a stretcher with a casualty on it (src/stretcher.ts).
  carrying?: boolean;
  gasMask?: GasMask | null;
  gasEscape?: GasEscape | null;
  gasClearSince?: number;
  gasNoticed?: number;
}
// His tally for the match.
export interface SoldierScore {
  kills: number;
  assists: number;
  deaths: number;
  captures: number;
}
// What a bot is thinking (the player's own soldier carries these unused).
export interface SoldierBrain {
  botSmokeReadyAt: number;
  assaultId: number | null;
  forwardPost: Vec | null;
  objective: number;
  villagePlan?: VillagePlan | null;
  path: Vec[];
  nextThink: number;
  target: number;
  spottedAt: number;
  focusUntil: number;
  distractedUntil: number;
  // The enemy a bot was fighting when its attention broke (src/ai/engage.ts).
  distractedFrom: number;
  mode: string;
  artilleryEvade: ArtilleryEvade | null;
  // Bayonet charges and the shock of one arriving (src/charge.ts).
  charge?: SoldierCharge | null;
  shaken?: Shaken | null;
  nextLoneCharge?: number;
}
// A soldier, player or bot: every part above in one record, which is what the
// simulation, snapshots and renderer pass around.
export interface Soldier
  extends SoldierIdentity,
    SoldierBody,
    SoldierWeapons,
    SoldierMounts,
    SoldierMelee,
    SoldierFlame,
    SoldierUnderFire,
    SoldierLife,
    SoldierScore,
    SoldierBrain {}
export interface Sector extends Vec {
  name?: string;
  id: string;
  home?: Team;
  draw?: number;
  control: number;
  owner: Team | null;
  contested: boolean;
  /** Soldiers of the one side moving the flag this tick (0 when contested or empty). */
  capturers?: number;
  /** In a side's own reports (src/flag-reports.ts): the tick it last saw this flag. */
  seenAt?: number;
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
  // The hive's links (src/ai/picture.ts): how long a report takes to reach
  // the side's shared picture, and how long the picture keeps it.
  linkDelayTicks: number;
  pictureMemoryTicks: number;
  // How hard losses and fire hit a hive soldier's nerve (src/ai/morale.ts):
  // every drain is multiplied by it.
  nerve: number;
  // Senses and fieldcraft: how far a soldier spots an enemy, as a share of the map's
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
export const difficultyProfiles: Record<
  Difficulty,
  {
    reaction: number;
    aim: number;
    grenadeGapTicks: number;
    squadMemoryTicks: number;
    overwatch: boolean;
    hearingRange: number;
    linkDelayTicks: number;
    pictureMemoryTicks: number;
    nerve: number;
    sight: number;
    view: number;
    shotNotice: number;
    coverSense: number;
  }
> = {
  recruit: {
    reaction: 1.6,
    aim: 1.35,
    grenadeGapTicks: 600,
    squadMemoryTicks: 75,
    overwatch: false,
    hearingRange: 10,
    linkDelayTicks: 90,
    pictureMemoryTicks: 300,
    nerve: 1.15,
    sight: 0.8,
    view: 0.9,
    shotNotice: 30,
    coverSense: 0.6,
  },
  regular: {
    reaction: 1,
    aim: 1,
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
  },
  veteran: {
    reaction: 0.75,
    aim: 0.8,
    grenadeGapTicks: 150,
    squadMemoryTicks: 240,
    overwatch: true,
    hearingRange: 20,
    linkDelayTicks: 0,
    pictureMemoryTicks: 900,
    nerve: 0.75,
    sight: 1,
    view: 1.3,
    shotNotice: 50,
    coverSense: 1.3,
  },
};
export const difficulties = Object.keys(difficultyProfiles) as Difficulty[];
export type Event = { id: number; tick: number } & (
  | import("./horde/plan").HordeEvent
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
      // Smoke; high explosive when absent (src/shell-kinds.ts).
      shell?: ShellKind;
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
  // A mate pulled a half-buried man out of the earth (src/shell-shock.ts).
  | { type: "dugOut"; actor: number; target: number }
  | { type: "smokeShellImpact"; actor: number; mission: number; shell: number; at: V3 }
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
      reason: "deploy" | "objective" | "stuck" | "underFire" | "coverLost" | "reposition";
    }
  | { type: "smokeEnd"; cloud: number }
  | { type: "suppression"; actor: number; source: number; level: number }
  | { type: "wave"; team: Team; flag: number; men: number[]; big?: true; at: V3[] }
  | { type: "morale"; actor: number; state: import("./ai/morale").MoraleState; nerve: number }
  | {
      type: "combatReaction";
      actor: number;
      kind: import("./combat-reaction").ReactionKind;
      from: V3;
      strength: number;
      pauseUntil: number;
      braceUntil: number;
    }
  | {
      type: "reactionCover";
      actor: number;
      phase: "move" | "arrived" | "resume";
      kind: import("./combat-reaction").ReactionKind;
      goal: Vec;
    }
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
      // Fired from a rifle's cup discharger (src/rifle-grenade.ts), not thrown.
      launched?: boolean;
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
      action:
        | "boltOpen"
        | "boltClose"
        | "clip"
        | "holster"
        | "draw"
        | "magazineOut"
        | "magazineIn"
        | "rack"
        | "cylinderOpen"
        | "cylinderClose"
        | "cartridges";
    }
  | { type: "flamePickup" | "flameDrop"; actor: number; kit: number; fuel: number }
  | { type: "weaponDrop"; actor: number; weaponId: string }
  | { type: "weaponPickup"; actor: number; weaponId: string; ammo: number; reserve: number; owner: number }
  | { type: "flame"; actor: number; from: V3; to: V3; fuel: number; impact: boolean }
  | {
      type: "damage";
      actor: number;
      source: number;
      amount?: number;
      at?: V3;
      from?: V3;
      kind?: DamageDetails["kind"];
      weapon?: string;
      zone?: DamageDetails["zone"];
    }
  | { type: "death"; actor: number; report?: DeathReport; killer?: number; fate?: DownedFate }
  | DownedEvent
  // A gunner's ammunition box filled this man's pouches (src/ammo-box.ts).
  | { type: "resupplied"; actor: number; by: number; rounds: number; grenade: boolean; supplies?: true }
  // A sapper cut a length of wire (src/sapper.ts).
  | { type: "wireCut"; actor: number; wire: string }
  | StretcherEvent
  | { type: "assist"; actor: number; target: number; damage: number }
  | { type: "respawn" | "reload"; actor: number }
  | { type: "hop"; actor: number; phase: "start" | "land"; at: V3 }
  | { type: "dash"; actor: number; kind: Dash["kind"]; at: V3 }
  | { type: "boundary"; actor: number; phase: "warning" | "clear" | "salvo"; deadline?: number }
  | GasEvent
  | { type: "mantle"; actor: number; phase: "start" | "end"; from: V3; to: V3 }
  | { type: "capture"; sector: string; team: Team }
  | { type: "neutralized"; sector: string; previous: Team; team: Team }
  | { type: "contested"; sector: string }
  // Word reaches a side that a flag is not held by whom it thought (src/flag-reports.ts).
  | { type: "report"; team: Team; sector: string; owner: Team | null }
  | { type: "stance"; actor: number; crouched: boolean; prone?: boolean }
  | { type: "fall"; actor: number; phase: "start" | "land"; at: V3 }
  | {
      type: "score";
      points?: Record<Team, number>;
      held?: Record<Team, number>;
    }
  // The battle is won or lost, and plays out for this long before it is over (src/battle-close.ts).
  | { type: "decided"; winner: Team | "draw"; ticks: number }
  | { type: "end"; winner: Team | "draw" }
  | import("./reinforcements").ReinforcementEvent
  | import("./offensive").OffensiveEvent
  | import("./hold-line").HoldEvent
  | import("./orders").OrdersEvent
  | import("./job-state").JobEvent
  | import("./flag-job-state").FlagJobEvent
  | import("./hold-works").WorkEvent
  | import("./barricades").BarricadeEvent
  | import("./fort-lamps").LampEvent
  | import("./missions/types").MissionEvent
  | import("./zero-hour").ZeroHourEvent
  | { type: "periscope"; phase: "broken"; owner: number; actor: number; at: V3 }
  | { type: "emplacement"; actor: number; phase: "deploy" | "mount" | "dismount" | "reload" | "pack" | "destroy"; owner: number }
  // Trench mortar bombs: leaving the tube, whistling down, bursting, or an
  // aim point refused for being on a deployment line.
  | {
      type: "mortar";
      phase: "launch" | "whistle" | "impact" | "refused";
      actor: number;
      owner: number;
      at: V3;
      bomb?: number;
      landsAt?: number;
      aim?: Vec;
      from?: V3;
      hits?: { target: number; damage: number }[];
    }
  | { type: "callout"; actor: number; line: CalloutLine; at: Vec }
  | TankEvent
  // A field gun (src/field-guns.ts): a round fired, the gun knocked out or
  // put right again.
  | {
      type: "fieldGun";
      phase: "fire" | "knockedOut" | "restored";
      gun: number;
      actor: number;
      at: V3;
      to?: V3;
      shell?: import("./field-gun-stats").FieldGunShell;
    }
  | SidecarEvent
  | CtfEvent
  | ValourEvent
  | import("./spy").SpyEvent
  | IronEvent
  | { type: "kick"; phase: "start" | "strike"; actor: number; target: number | null; at: V3 }
  | GunnerEvent
  | MineEvent
  | MomentEvent
  | DrillEvent
  | SectionEvent
  | ChargeEvent
  | MusterEvent
);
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
  // How many of the horde it has gone through (src/horde/hits.ts).
  pierced?: number;
  // Co-op: judged against the soldiers as they stood this many ticks ago,
  // where the shooter's screen showed them (src/lag-compensation.ts).
  rewind?: number;
}
export interface Grenade extends V3 {
  // A smoke canister, a rifle grenade that bursts where it lands (src/rifle-grenade.ts),
  // a sapper's bundled charge (src/sapper.ts),
  // or a raider's empty tin, which only makes a noise (src/missions/raider.ts).
  kind?: "smoke" | "rifle" | "charge" | "tin";
  // The engineer's one big charge (src/class-mastery.ts).
  big?: true;
  // A spy's bomb under a gun (src/spy.ts): the gun, by its owner.
  gun?: number;
  id: number;
  actor: number;
  team: Team;
  vx: number;
  vy: number;
  vz: number;
  bornAt: number;
  explodeAt: number;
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
// A slide on the hip or a dive onto the belly (src/dash.ts), along (x, z).
export interface Dash {
  kind: "slide" | "dive";
  startTick: number;
  // A slide's last tick; a dive's, once it has landed (-1 until then).
  until: number;
  x: number;
  z: number;
}
export interface Kick {
  startTick: number;
  struck: boolean;
}
export interface Shove {
  startTick: number;
  x: number;
  z: number;
}
export interface Fall {
  startTick: number;
  velocity: number;
}
// The engine's Collider (src/engine/collision.ts) plus map swaps and destruction.
export interface CollisionWorld extends Collider {
  setMap?(map: MapDefinition): void;
  updateWorld?(change: DestructionChange): void;
  /** Boxes of the map have moved where they are (src/rolling-stock.ts). */
  boxesMoved?(): void;
}
