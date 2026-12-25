import { sceneNow, sceneRules } from "./phase-scenes";
import { strafePlane, strafeTicks } from "./strafe-path";
import { BatteryPlan, batteryGuns, type BatteryShot } from "./artillery-battery";
import { distantFlashes } from "./backdrop";
import { fortThumps } from "./fort-siege";
import { flakBursts } from "./flak";
import { fallRules, raidFlak, raidGunfire, sisterPoses } from "./zeppelin-raid";
import { inCraterPond } from "./no-mans-land";
import { onFloodTrack } from "./standing-water";
import { duckboards, intactBoard } from "./duckboards";
import { floodAt, waterDepth } from "./weather";
import { groundField, villageRoad } from "./ground-surface";
import { treeHasCrown } from "./vegetation";
import { fortLevel, inFortRect } from "./fort-plan";
import { fortAcoustics } from "./fort-acoustics";
import {
  batteryPath,
  ballisticPath,
  closestApproach,
  mortarSound,
  overheadPass,
  shellVoices,
  type PathPoint,
  type ShellSound,
} from "./shell-sound";
import { dist, baseGroundHeight, groundHeight, inWire, playArea, type MapDefinition } from "./map";
import type { Vec, V3 } from "./engine/vec";
import { eyeHeightOf } from "./crouch";
import { artilleryRules, shellDrop } from "./artillery";
import { mortarRules } from "./mortar-stats";
import type { Game } from "./simulation";
import type { Event } from "./sim-types";
import { weaponDesign } from "./weapon-design";
import { brassDelay, gunReloadCues } from "./weapon-foley";
import { carGunReloadTicks } from "./lmg-rules";
import { weaponProfile } from "./weapons";
import { clipCues, clipPlan } from "./rifle-reload";
import type { ImpactKind } from "./gun-synth";
import { impactKind, shotKey, subsonic, type BlastKey } from "./gun-voices";
import { impactSurface } from "./impact-surface";
import { mapTraits } from "./map-traits";

// Sunday morning at Nimy: six bells ringing rounds, one stroke every
// `stroke` ticks with a pause of `gap` after each round, silent for good once
// a shell has landed anywhere.
export const bellRules = { bells: 6, stroke: 8, gap: 8, volume: 0.5 };
// Reports beyond 125 m: heard out to a bullet's reach, a couple a step.
export const farFireRules = { range: 420, perStep: 2 };
// Rounds striking within `range` m, at most `perStep` a step, and the share
// off stone or steel that ricochet.
export const impactRules = { range: 32, perStep: 3, volume: 0.2, ricochet: 0.22 };
const softGround = (surface: string) => surface === "mud" || surface === "sludge" || surface === "splash" || surface === "leaves";
export type SoundKind =
  | "pistol"
  | "equip"
  | "magazine"
  | "flame"
  | "meleeSwing"
  | "meleeHit"
  | "serviceRifle"
  | "bolt"
  | "clip"
  | "rifle"
  | "machineGun"
  // A mounted gun: a deeper report with the trench's slap-back and, for the
  // operator, the clatter of the belt through the feed.
  | "heavyGun"
  | "brass"
  | "steam"
  | "crack"
  | "mud"
  | "wood"
  | "concrete"
  | "splash"
  | "sludge"
  | "drip"
  | "grenade"
  | "artillery"
  | "whistle"
  // A shell or mortar bomb on its way in, with its own voice (src/shell-sound.ts).
  | "incoming"
  | "debris"
  | "timber"
  | "leaves"
  | "forestWind"
  | "forestCreak"
  | "branchSnap"
  | "distantBattle"
  | "wireWind"
  | "wireSnag"
  | "distantGun"
  // A church bell struck once, synthesised in battle-audio (Nimy's Sunday peal).
  | "churchBell"
  | "voice"
  // Sound bank voices (src/gun-synth.ts): a field gun's or a tank gun's
  // report, a trench mortar leaving its tube, a round striking something, a
  // round howling off stone or steel, a gas shell's burst.
  | "fieldGun"
  | "tankGun"
  | "mortarLaunch"
  | "impact"
  | "ricochet"
  | "gasShell";
// The two wordless co-op calls: the salute grunt and the "On me" whistle.
export type CoopVoiceLine = "hold-line" | "on-me";
export type SoundCue = {
  kind: SoundKind;
  at: V3;
  volume: number;
  local?: boolean;
  occluded?: boolean;
  distance: number;
  seed: number;
  line?: CoopVoiceLine;
  weaponId?: string;
  action?: string;
  // Seconds after now; a spent case lands a moment after its shot.
  delay?: number;
  // An incoming shell's voice and the way it comes in, from the sound's start.
  shell?: ShellSound;
  path?: PathPoint[];
  // Already timed to arrive at the listener: no speed-of-sound delay.
  arrived?: boolean;
  // What a round struck, the blast's size, a subsonic round, a case landing
  // soft, a heavy mortar, the soldier making the sound (sound bank voices).
  surface?: ImpactKind;
  blast?: BlastKey;
  subsonic?: boolean;
  soft?: boolean;
  heavy?: boolean;
  actor?: number;
  // Fired by the other side: placed more exactly, so his direction can be heard.
  hostile?: boolean;
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));

// A takedown (src/melee.ts) is quiet: heard no farther than this.
export const takedownHeard = 7;
export function footSurface(
  p: Vec,
  map: MapDefinition,
  boards = duckboards(map),
  // In the rain (src/weather.ts): the flood level, so water reaches farther
  // and the mud is heavy.
  flood?: number,
): "wood" | "mud" | "concrete" | "leaves" | "splash" | "sludge" {
  if (map.fort) {
    const level = fortLevel(p.y ?? 0);
    if (level === "roof") return "mud";
    if (level === "cistern") return (p.y ?? 0) < map.fort.waterHeight && inFortRect(p, map.fort.water) ? "splash" : "concrete";
    if (map.fort.rooms.some((room) => room.id === "barracks" && inFortRect(p, room))) return "wood";
  }
  // An airship's keel, catwalks and decks are all planked.
  if (map.sky) return "wood";
  if (!map.terrain) return "concrete";
  if (map.buildings && p.y !== undefined) {
    const floor = map.boxes.find(
      (b) => b.walkable && Math.abs((b.baseY ?? 0) + b.h - p.y!) < 0.12 && Math.abs(p.x - b.x) <= b.w / 2 && Math.abs(p.z - b.z) <= b.d / 2,
    );
    if (floor) return floor.kind === "wood" ? "wood" : "concrete";
  }
  if (villageRoad(map, p.x, p.z) > 0.7 && groundHeight(p.x, p.z, map) > baseGroundHeight(p.x, p.z, map) - 0.15) return "concrete";
  const board = boards.find((b) => Math.abs(p.x - b.x) <= 0.65 && Math.abs(p.z - b.z) <= 0.9);
  if (board && intactBoard(board, map)) return "wood";
  const y = groundHeight(p.x, p.z, map);
  if (onFloodTrack(p.x, p.z, map, y)) return "wood";
  if (map.woodland && y > 1.5 && y >= baseGroundHeight(p.x, p.z, map) - 0.15 && groundField(map, p.x, p.z).litter > 0.35) return "leaves";
  if (flood !== undefined) return waterDepth(p, map, flood) > 0.03 ? "splash" : "sludge";
  return inCraterPond(p, map) ? "splash" : "mud";
}

// The trench gun works a slide where the others turn a bolt.
const shellActions: Record<string, string> = { boltOpen: "pumpBack", boltClose: "pumpHome", cartridges: "shell" };

// Presentation only: never writes commands, simulation state or gameplay RNG.
export class BattlefieldFeedback {
  private feet = new Map<number, { x: number; z: number; stride: number }>();
  private shock = { tick: -1000, strength: 0 };
  private boards: Vec[] = [];
  private nextCrack = 0;
  private farTick = -1;
  private farFires = 0;
  private impactTick = -1;
  private impacts = 0;
  private nextMechanism = 0;
  // Where each soldier's clip reload had got to on the last step.
  private reloads = new Map<number, { at: number; elapsed: number }>();
  private gunLoads = new Map<string, { at: number; t: number }>();
  private held = { fire: false, aim: false };
  private lastLife = -1;
  private nextWind = 0;
  private nextCreak = 0;
  private nextDistant = 0;
  private nextWireWind = 0;
  private nextSnag = 0;
  private nextGun = 0;
  private nextBell = 0;
  private bellStroke = 0;
  bellsSilenced = false;
  private nextOverhead = 0;
  private nextDrip = 0;
  // The field batteries behind the spawns (src/artillery-battery.ts): each
  // gun's report, heard when its sound has come the distance.
  private battery = new BatteryPlan();
  private heard = new Set<string>();
  // Shells heard on their way in, by voice (for tests and audits).
  incomingByShell: Partial<Record<ShellSound, number>> = {};
  // Planned shells already heard on their way in.
  private voiced = new Set<string>();
  stats = {
    footsteps: 0,
    woodSteps: 0,
    mudSteps: 0,
    concreteSteps: 0,
    leafSteps: 0,
    waterSteps: 0,
    forestSounds: 0,
    trenchSounds: 0,
    cracks: 0,
    rifles: 0,
    distantRifles: 0,
    whistles: 0,
    blastReactions: 0,
    peakBlastStrength: 0,
    occluded: 0,
    callouts: 0,
  };
  recent: {
    tick: number;
    kind: SoundKind;
    distance: number;
    occluded: boolean;
    line?: CoopVoiceLine;
  }[] = [];
  constructor(private play: (cue: SoundCue) => void) {}
  reset(g: Game) {
    this.feet.clear();
    this.boards = duckboards(g.map);
    this.shock = { tick: -1000, strength: 0 };
    this.nextCrack = 0;
    this.nextMechanism = 0;
    this.reloads.clear();
    this.lastLife = g.localPlayer.deaths;
    this.nextWind = 60;
    this.nextCreak = 210;
    this.nextDistant = 400;
    this.nextWireWind = 90;
    this.nextSnag = 0;
    this.nextGun = 240;
    this.nextOverhead = 900;
    this.nextDrip = 60;
    this.heard.clear();
    this.voiced.clear();
    this.incomingByShell = {};
    for (const key of Object.keys(this.stats) as (keyof typeof this.stats)[]) this.stats[key] = 0;
    this.recent = [];
  }
  /** The comrade on screen while the player waits to come back (src/spectate.ts): the battle is heard from there. */
  watching: number | null = null;
  private ear(g: Game) {
    const watched = this.watching === null || g.localPlayer.hp > 0 ? undefined : g.players[this.watching];
    return watched && watched.hp > 0 ? watched : g.localPlayer;
  }
  private cue(
    g: Game,
    kind: SoundKind,
    at: V3,
    volume: number,
    local = false,
    occlusion = true,
    seed = g.tick,
    line?: CoopVoiceLine,
    weapon?: Partial<Omit<SoundCue, "kind" | "at" | "volume" | "local" | "occluded" | "distance" | "seed" | "line">>,
  ) {
    const p = this.ear(g);
    const ear = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
    const distance = Math.hypot(at.x - ear.x, at.y - ear.y, at.z - ear.z);
    const occluded = !local && occlusion && distance > 3 && g.collision.ray(ear, at) < 0.98;
    this.stats.occluded += Number(occluded);
    this.recent.push({
      tick: g.tick,
      kind,
      distance: Math.round(distance),
      occluded,
      ...(line ? { line } : {}),
    });
    if (this.recent.length > 160) this.recent.shift();
    this.play({
      ...weapon,
      kind,
      at: { ...at },
      volume,
      local,
      distance,
      occluded,
      seed,
      ...(line ? { line } : {}),
    });
  }
  coopVoice(g: Game, actor: number, line: CoopVoiceLine, at: V3 = g.players[actor]) {
    const speaker = g.players[actor],
      listener = g.localPlayer;
    if (!speaker || speaker.hp <= 0 || listener.hp <= 0) return;
    const local = actor === g.localPlayerId;
    const reach = clamp((32 - dist(at, listener)) / 8);
    if (!local && reach <= 0) return;
    this.cue(
      g,
      "voice",
      { x: at.x, y: at.y + eyeHeightOf(speaker) - 0.12, z: at.z },
      local ? 0.25 : 0.48 * reach,
      local,
      true,
      actor,
      line,
    );
  }
  event(g: Game, e: Event) {
    const p = this.ear(g);
    if (e.type === "respawn" && e.actor === g.localPlayerId) {
      this.shock = { tick: -1000, strength: 0 };
      this.nextCrack = 0;
    }
    if (e.type === "destruction") {
      if (e.change.collapses?.length) this.cue(g, "debris", e.change.at, 0.32, false, true, e.id);
      // A creak of timber as unsupported pieces start to fail.
      const failing = e.change.failing?.map((id) => g.map.destruction?.objects[id]?.original).find((b) => !!b);
      if (failing) this.cue(g, "timber", { x: failing.x, y: (failing.baseY ?? 0) + 0.5, z: failing.z }, 0.25, false, true, e.id);
      const fallen = e.change.objects
        .filter((o) => g.map.destruction?.objects[o.id]?.original.kind === "tree" && o.stage === 2)
        .map((o) => g.map.destruction!.objects[o.id].original)
        .sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))
        .slice(0, 4);
      for (const tree of fallen) this.cue(g, "timber", { x: tree.x, y: (tree.baseY ?? 0) + 0.5, z: tree.z }, 0.55, false, true, e.id);
      for (const changed of e.change.objects
        .filter((o) => e.change.geometry !== false && o.stage === 1 && g.map.destruction?.objects[o.id]?.original.kind === "tree")
        .slice(0, 3)) {
        const tree = g.map.destruction!.objects[changed.id].original;
        if (Math.hypot(tree.x - p.x, tree.z - p.z) < 45)
          this.cue(g, "branchSnap", { x: tree.x, y: (tree.baseY ?? 0) + tree.h * 0.6, z: tree.z }, 0.24, false, true, e.id);
      }
    }
    if (e.type === "overheat" && Math.hypot(p.x - e.at.x, p.z - e.at.z) < 40)
      this.cue(g, "steam", e.at, e.actor === g.localPlayerId ? 0.3 : 0.2, e.actor === g.localPlayerId, true, e.id);
    // Rifle fire carries a long way: out to a bullet's reach a report is
    // heard as a far pop and roll. Beyond 125 m only a couple a step are
    // voiced, without the cover check, so a 64-a-side battle stays cheap.
    const hostile = e.type === "fire" && !!g.players[e.actor] && g.players[e.actor].team !== p.team;
    const fireRange = e.type === "fire" ? Math.hypot(p.x - e.from.x, p.z - e.from.z) : 0;
    if (
      e.type === "fire" &&
      fireRange >= 125 &&
      fireRange < farFireRules.range &&
      e.actor !== g.localPlayerId &&
      e.weapon !== "flamethrower"
    ) {
      if (this.farTick !== g.tick) {
        this.farTick = g.tick;
        this.farFires = 0;
      }
      if (this.farFires < farFireRules.perStep) {
        this.farFires++;
        const kind =
          e.emplacement !== undefined
            ? "heavyGun"
            : e.weapon === "pistol"
              ? "pistol"
              : e.weapon === "machineGun"
                ? "machineGun"
                : e.weapon === "serviceRifle"
                  ? "serviceRifle"
                  : "rifle";
        this.cue(g, kind, e.from, e.emplacement !== undefined ? 0.38 : 0.3, false, false, e.id, undefined, {
          weaponId: e.weaponId,
          hostile,
        });
        this.stats.distantRifles++;
      }
    }
    if (e.type === "fire" && Math.hypot(p.x - e.from.x, p.z - e.from.z) < 125) {
      this.cue(
        g,
        e.emplacement !== undefined
          ? "heavyGun"
          : e.weapon === "pistol"
            ? "pistol"
            : e.weapon === "machineGun"
              ? "machineGun"
              : e.weapon === "serviceRifle"
                ? "serviceRifle"
                : "rifle",
        e.from,
        e.actor === g.localPlayerId
          ? e.emplacement !== undefined
            ? 0.55
            : e.weapon === "serviceRifle" || e.weapon === "shotgun"
              ? 0.5
              : 0.4
          : e.emplacement !== undefined
            ? 0.38
            : 0.3,
        e.actor === g.localPlayerId,
        true,
        e.id,
        undefined,
        { weaponId: e.weaponId, hostile },
      );
      this.stats.rifles++;
      // The player's spent case lands a moment later; a machine gun's every third.
      const round = e.projectile ?? 0;
      if (
        e.actor === g.localPlayerId &&
        e.weapon !== "flamethrower" &&
        e.weaponId !== "Webley Mk VI" &&
        (e.weapon !== "machineGun" || round % 3 === 0)
      )
        this.cue(
          g,
          "brass",
          { x: p.x, y: p.y + 0.1, z: p.z },
          e.weapon === "machineGun" ? 0.07 : 0.09,
          true,
          false,
          e.id + 0.5,
          undefined,
          {
            delay: brassDelay(e, round),
            // A shotgun's hull is mostly paper.
            soft: e.weapon === "shotgun" || softGround(footSurface(p, g.map, this.boards)),
          },
        );
      if (Math.hypot(p.x - e.from.x, p.z - e.from.z) > 35) this.stats.distantRifles++;
    }
    // A fighter's two guns down the whole of its line, from where it is by then.
    if (e.type === "strafe" && e.phase === "fire") {
      const run = g.strafes.find((s) => s.id === e.run);
      for (let i = 0; i < strafeTicks; i += 2) {
        const at = (run && strafePlane(run, run.start + i)) ?? e.at,
          range = Math.hypot(at.x - p.x, at.z - p.z);
        if (range < 260)
          this.cue(g, "machineGun", at, range < 90 ? 0.42 : 0.28, false, false, e.id + i / 100, undefined, { delay: i / 30 });
      }
    }
    if (
      e.type === "melee" &&
      (e.kind !== "takedown" || Math.hypot(e.at.x - p.x, e.at.z - p.z) < takedownHeard) &&
      (e.phase === "start" || (e.phase === "strike" && e.target !== null))
    ) {
      const actor = g.players.find((q) => q.id === e.actor);
      const at = e.phase === "start" && actor ? { x: actor.x, y: actor.y + 1.3, z: actor.z } : e.at;
      if (Math.hypot(at.x - p.x, at.z - p.z) < 18)
        this.cue(
          g,
          e.phase === "start" ? "meleeSwing" : "meleeHit",
          at,
          e.phase === "start" ? 0.16 : 0.32,
          e.actor === g.localPlayerId || e.target === g.localPlayerId,
          true,
          e.id,
        );
    }
    if (e.type === "flame") this.cue(g, "flame", e.from, 0.17, e.actor === g.localPlayerId, false, e.id, undefined, { actor: e.actor });
    if (e.type === "weaponAction") {
      const actor = g.players.find((q) => q.id === e.actor);
      // Clip-loaded rifles voice their own reload steps (clipReloads below).
      if (e.action === "clip" && actor && weaponDesign(actor)?.clip) return;
      if (
        actor &&
        actor.hp > 0 &&
        Math.hypot(actor.x - p.x, actor.z - p.z) <= 10 &&
        (actor.id === g.localPlayerId || g.tick >= this.nextMechanism)
      ) {
        const shells = actor.weapon === "shotgun";
        this.cue(
          g,
          ["holster", "draw"].includes(e.action)
            ? "equip"
            : ["magazineOut", "magazineIn"].includes(e.action)
              ? "magazine"
              : ["clip", "cartridges"].includes(e.action)
                ? "clip"
                : "bolt",
          { x: actor.x, y: actor.y + 1.3, z: actor.z },
          actor.id === g.localPlayerId ? 0.17 : 0.08,
          actor.id === g.localPlayerId,
          true,
          e.id,
          undefined,
          { weaponId: e.weaponId ?? actor.weaponId, action: (shells && shellActions[e.action]) || e.action },
        );
        this.nextMechanism = g.tick + 4;
      }
    }
    if (e.type === "nearMiss" && e.actor === g.localPlayerId && g.tick >= this.nextCrack) {
      const shooter = g.players.find((q) => q.id === e.source);
      this.cue(g, "crack", e.at, 0.21 + 0.12 * clamp(1 - e.distance / 1.8), false, false, e.id, undefined, {
        subsonic: !!shooter && subsonic(shotKey(shooter.weapon, shooter.weaponId)),
      });
      this.nextCrack = g.tick + 4;
      this.stats.cracks++;
    }
    // Rounds striking near the listener: earth, timber, stone, steel, water.
    // A few a step at most; some off stone or steel go howling away.
    if (e.type === "impact") {
      const d = Math.hypot(p.x - e.at.x, p.y - e.at.y, p.z - e.at.z);
      if (d < impactRules.range && (e.target !== g.localPlayerId || e.actor === g.localPlayerId)) {
        if (this.impactTick !== g.tick) {
          this.impactTick = g.tick;
          this.impacts = 0;
        }
        if (this.impacts < impactRules.perStep) {
          this.impacts++;
          const material = impactSurface(g.map, e.at, { soldier: e.hit && e.target !== null, tank: e.tank !== undefined });
          const surface = impactKind(material);
          this.cue(g, "impact", e.at, impactRules.volume * (surface === "flesh" ? 0.8 : 1), false, d > 4, e.id, undefined, { surface });
          if ((surface === "stone" || surface === "metal") && Math.abs(Math.sin(e.id * 91.7)) < impactRules.ricochet)
            this.cue(g, "ricochet", e.at, impactRules.volume * 0.9, false, false, e.id + 0.3);
        }
      }
    }
    // A lamp shot out in Fort Vaux, and sandbags stacked or falling there.
    if (e.type === "lampOut" && Math.hypot(p.x - e.at.x, p.y - e.at.y, p.z - e.at.z) < 45)
      this.cue(g, "impact", e.at, 0.34, false, true, e.id, undefined, { surface: "glass" });
    if (e.type === "barricade" && Math.hypot(p.x - e.at.x, p.y - e.at.y, p.z - e.at.z) < 35)
      this.cue(g, e.phase === "down" ? "debris" : "impact", e.at, e.phase === "down" ? 0.3 : 0.4, false, true, e.id, undefined, {
        surface: "sandbag",
      });
    // A trench mortar's bomb leaving the tube: the hollow thoonk.
    if (e.type === "mortar" && e.phase === "launch") {
      const at = e.from ?? e.at;
      if (Math.hypot(p.x - at.x, p.z - at.z) < 260) {
        const shooter = g.players.find((q) => q.id === e.actor);
        const sound = mortarSound(shooter?.weaponId);
        this.cue(g, "mortarLaunch", at, e.actor === g.localPlayerId ? 0.5 : 0.4, e.actor === g.localPlayerId, true, e.id, undefined, {
          heavy: sound === "crapouillot" || sound === "garland",
        });
      }
    }
    // A shell the battery plan does not follow (a boundary salvo, or any
    // shell while the plan is off) is heard from its launch over its drop.
    if (e.type === "artilleryLaunch" && !this.followed(g, e.shell)) {
      const shell = g.artillery.shells.find((s) => s.id === e.shell);
      const velocity = shell ? { x: shell.vx, y: shell.vy, z: shell.vz } : { x: 0, y: 0, z: 0 };
      this.incoming(
        g,
        e.ambient ? "heavy" : shell?.gas !== undefined ? "gas" : "field",
        ballisticPath(e.from, velocity, shellDrop.gravity, artilleryRules.flightTicks / 30),
        e.id,
      );
    }
    // A mortar bomb's voice over its last second and more, along its real flight.
    if (e.type === "mortar" && e.phase === "whistle") {
      const bomb = g.mortars.bombs.find((b) => b.id === e.bomb);
      const seconds = ((e.landsAt ?? g.tick) - g.tick) / 30;
      const path = bomb
        ? ballisticPath({ x: bomb.x, y: bomb.y, z: bomb.z }, { x: bomb.vx, y: bomb.vy, z: bomb.vz }, mortarRules.gravity, seconds)
        : [
            { t: 0, at: { ...e.at, y: e.at.y + 20 } },
            { t: seconds, at: e.at },
          ];
      this.incoming(g, mortarSound(bomb?.weaponId), path, e.id, 0.7);
    }
    // A gas shell lands with a dull plop, not a blast.
    if (e.type === "gasShellImpact" && Math.hypot(p.x - e.at.x, p.z - e.at.z) < 160)
      this.cue(g, "gasShell", e.at, 0.32, false, true, e.shell);
    // A smoke shell's is a dull pop.
    if (e.type === "smokeShellImpact" && Math.hypot(p.x - e.at.x, p.z - e.at.z) < 160)
      this.cue(g, "gasShell", e.at, 0.32, false, true, e.shell);
    // A field gun's report: the battery's crack, close to.
    if (e.type === "fieldGun" && e.phase === "fire" && Math.hypot(p.x - e.at.x, p.z - e.at.z) < 420)
      this.cue(g, "fieldGun", e.at, 0.6, false, true, e.id);
    // A tank gun's report at the muzzle; its shell's burst is a grenadeExplosion.
    if (e.type === "tank" && e.phase === "cannon" && Math.hypot(p.x - e.at.x, p.z - e.at.z) < 320)
      this.cue(g, "tankGun", e.at, 0.5, false, true, e.id);
    if (e.type === "mine" && e.phase === "blow" && p.hp > 0) {
      const strength = clamp(1 - Math.hypot(p.x - e.at.x, p.z - e.at.z) / 110);
      if (strength > 0) this.shock = { tick: g.tick, strength: Math.min(1, this.state(g.tick).muffle + strength) };
    }
    if (e.type === "grenadeExplosion" || e.type === "artilleryImpact") {
      const artillery = e.type === "artilleryImpact";
      const distance = Math.hypot(p.x - e.at.x, p.y + 1 - e.at.y, p.z - e.at.z);
      // Shell bursts are heard right across the battlefield; past 140 m
      // as a far boom, without the cover check.
      if (distance < (artillery ? 420 : 220))
        this.cue(
          g,
          artillery ? "artillery" : "grenade",
          e.at,
          artillery ? (e.ambient ? 1 : 0.85) : 0.65,
          false,
          distance < 140,
          e.id,
          undefined,
          { blast: artillery ? (e.ambient ? "heavy" : "field") : e.type === "grenadeExplosion" && e.mortar ? "mortar" : "grenade" },
        );
      const range = artillery ? (e.ambient ? 60 : 30) : 16;
      if (p.hp > 0 && distance < range) {
        const covered = g.collision.ray({ x: p.x, y: p.y + eyeHeightOf(p), z: p.z }, e.at) < 0.98;
        const strength = clamp((1 - distance / range) * (covered ? 0.45 : 1));
        this.shock = {
          tick: g.tick,
          strength: Math.min(1, this.state(g.tick).muffle + strength),
        };
        this.stats.blastReactions++;
        this.stats.peakBlastStrength = Math.max(this.stats.peakBlastStrength, this.shock.strength);
        this.cue(g, "debris", { x: p.x, y: p.y + 0.3, z: p.z }, strength * 0.13, true, false, e.id);
      }
    }
  }
  // The tick last stepped to, and the one before it: a battle at 60 Hz steps by half
  // ticks, and a page short of frames by several at once, so what happens on
  // a given tick is looked for in all the time between.
  private steppedTo = 0;
  private steppedFrom = -1;
  step(g: Game) {
    const gap = g.tick - this.steppedTo;
    this.steppedFrom = gap > 0 && gap <= 4 ? this.steppedTo : g.tick - 1;
    this.steppedTo = g.tick;
    const wholeFrom = Math.floor(this.steppedFrom) + 1;
    if (g.localPlayer.deaths !== this.lastLife || g.localPlayer.hp <= 0) {
      this.shock = { tick: -1000, strength: 0 };
      this.lastLife = g.localPlayer.deaths;
    }
    const listener = this.ear(g);
    if (this.planned(g)) {
      this.batteryReports(g);
      if (listener.hp > 0) this.overhead(g);
    }
    if (g.map.woodland && g.phase === "playing" && listener.hp > 0) this.forestAmbience(g);
    // A landmark struck in its scene (src/phase-scenes.ts), heard as near as it is seen: the shell, and its bell.
    const scene = sceneNow(g),
      strikes = scene?.lands === undefined ? -1 : scene.lands - sceneRules.drop,
      near = { x: listener.x, y: listener.y + 8, z: listener.z - 12 };
    if (strikes >= wholeFrom && strikes <= g.tick) {
      this.cue(g, "artillery", near, 0.7, true, false, strikes);
      this.cue(g, "churchBell", near, 0.8, true, false, 5);
    }
    if (scene?.lands !== undefined && scene.lands >= wholeFrom && scene.lands <= g.tick)
      this.cue(g, "debris", near, 0.7, true, false, scene.lands);
    if (g.map.bells && g.phase === "playing" && !this.bellsSilenced) this.churchBells(g, g.map.bells);
    if (g.map.backdrop && g.phase === "playing" && listener.hp > 0) {
      this.backdropRumble(g);
      this.trenchAmbience(g);
    }
    if (mapTraits(g.map).practice && g.phase === "playing" && listener.hp > 0) this.campAmbience(g);
    // Fort Vaux: heavy shells on the slopes, heard as muffled thumps (polish E6).
    if (g.map.fort && g.phase === "playing" && listener.hp > 0)
      for (const t of fortThumps(wholeFrom, g.tick, g.standTo))
        this.cue(
          g,
          "distantBattle",
          { x: listener.x + (t.x - listener.x) * 0.2, y: g.map.fort.levels.roof, z: listener.z + (t.z - listener.z) * 0.2 },
          0.35 + t.strength * 0.4,
          false,
          false,
          g.tick,
        );
    // The Zeppelin raid's opening: Archie cracking round the airship (src/flak.ts).
    if (g.map.sky && g.phase === "playing" && g.standTo > g.tick)
      for (const b of flakBursts(wholeFrom, g.tick, g.standTo))
        this.cue(g, "distantGun", { x: b.x, y: b.y, z: b.z }, 0.75, false, false, b.seed);
    // The rest of the raid (src/zeppelin-raid.ts): Archie farther off, the
    // French scouts' guns as they pass, and L 44's hydrogen going up.
    if (g.map.zeppelin && g.phase === "playing") {
      for (const b of raidFlak(wholeFrom, g.tick, g.standTo))
        this.cue(g, "distantGun", { x: b.x, y: b.y, z: b.z }, 0.45, false, false, b.seed);
      const t1 = g.tick / 30,
        t0 = this.steppedFrom / 30;
      raidGunfire(t0, t1).forEach((at, i) => {
        if (i % 2 === 0 && Math.hypot(at.x - listener.x, at.y - listener.y, at.z - listener.z) < 150)
          this.cue(g, "machineGun", at, 0.35, false, false, g.tick * 7 + i);
      });
      if (t0 < fallRules.hit && t1 >= fallRules.hit) {
        const l44 = sisterPoses(t1).find((p) => p.name === "L 44")!;
        this.cue(
          g,
          "distantBattle",
          { x: listener.x + (l44.x - listener.x) * 0.25, y: l44.y * 0.25, z: listener.z + (l44.z - listener.z) * 0.25 },
          1,
          false,
          false,
          4417,
        );
      }
    }
    // Pushing through wire snags and rattles it.
    if (
      g.phase === "playing" &&
      listener.hp > 0 &&
      g.tick >= this.nextSnag &&
      Math.hypot(listener.vx, listener.vz) > 0.4 &&
      inWire(listener.x, listener.z, g.map, listener.team)
    ) {
      this.nextSnag = g.tick + 10 + Math.floor(Math.abs(Math.sin(g.tick * 3.1)) * 9);
      this.cue(g, "wireSnag", { x: listener.x, y: listener.y + 0.6, z: listener.z }, 0.1, true, false, g.tick);
      this.stats.trenchSounds++;
    }
    if (g.map.fort && g.phase === "playing" && listener.hp > 0 && g.tick >= this.nextDrip) {
      const { cistern } = fortAcoustics(g.map.fort, listener);
      if (cistern > 0) {
        const offset = Math.sin(g.tick * 7.27);
        this.nextDrip = g.tick + 42 + Math.floor(Math.abs(offset) * 85);
        this.cue(g, "drip", { x: offset * 5, y: g.map.fort.waterHeight, z: offset * 3 }, 0.043 * cistern);
      } else this.nextDrip = g.tick + 6;
    }
    const nearby = g.players
      .filter((p) => p.hp > 0 && Math.hypot(p.x - listener.x, p.z - listener.z) < 18)
      .sort((a, b) => Math.hypot(a.x - listener.x, a.z - listener.z) - Math.hypot(b.x - listener.x, b.z - listener.z))
      .slice(0, 8);
    const audible = new Set(nearby.map((p) => p.id));
    this.clipReloads(g, nearby);
    this.gunReloads(g);
    this.ownHands(g);
    // One bag after another going up on a wall, or coming off it.
    for (const p of nearby)
      if (p.bagging && p.bagging % 24 === 12)
        this.cue(g, "impact", { x: p.x, y: p.y + 0.5, z: p.z }, 0.2, p.id === g.localPlayerId, false, g.tick + p.id, undefined, {
          surface: "sandbag",
        });
    for (const p of g.players) {
      const old = this.feet.get(p.id);
      const travel = old ? Math.hypot(p.x - old.x, p.z - old.z) : 0;
      const grounded = p.hp > 0 && !p.hop && !p.fall && !p.mantle && !p.aloft && !p.horse && p.thrown === undefined;
      let stride = old?.stride ?? (p.id % 5) * 0.12;
      if (!grounded || travel > 0.7 || !audible.has(p.id)) stride = 0;
      else if (travel > 0.002) {
        stride += travel;
        const length = p.crouched ? 0.9 : p.command.sprint ? 1.8 : 1.35;
        if (stride >= length) {
          stride %= length;
          const surface = footSurface(p, g.map, this.boards, g.rain ? floodAt(g.tick - g.rainSince) : undefined);
          this.cue(
            g,
            surface,
            { x: p.x, y: p.y + 0.1, z: p.z },
            (p.crouched ? 0.045 : p.command.sprint ? 0.16 : 0.11) * (p.id === g.localPlayerId ? 1 : 0.65),
            p.id === g.localPlayerId,
            p.id !== g.localPlayerId,
            g.tick + p.id,
          );
          this.stats.footsteps++;
          this.stats[
            surface === "wood"
              ? "woodSteps"
              : surface === "splash"
                ? "waterSteps"
                : surface === "leaves"
                  ? "leafSteps"
                  : surface === "mud" || surface === "sludge"
                    ? "mudSteps"
                    : "concreteSteps"
          ]++;
        }
      }
      this.feet.set(p.id, { x: p.x, z: p.z, stride });
    }
  }
  // The steps of a clip reload within 10 m: the clip seating in the guides,
  // the rounds stripping down, the empty clip flicked out, a Berthier packet
  // going home, one Tankgewehr round.
  private clipReloads(g: Game, nearby: Game["players"]) {
    const listener = this.ear(g);
    for (const p of nearby) {
      const design = p.reloadAt ? weaponDesign(p) : undefined;
      if (!design?.clip || Math.hypot(p.x - listener.x, p.z - listener.z) > 10) {
        this.reloads.delete(p.id);
        continue;
      }
      const profile = weaponProfile(p),
        elapsed = g.tick - (p.reloadAt - profile.reloadTicks);
      const last = this.reloads.get(p.id),
        from = last?.at === p.reloadAt ? last.elapsed : elapsed - 1;
      this.reloads.set(p.id, { at: p.reloadAt, elapsed });
      for (const action of clipCues(clipPlan(design.clip, profile.magazine - p.ammo), profile.reloadTicks, from, elapsed)) {
        const local = p.id === g.localPlayerId;
        if (!local && g.tick < this.nextMechanism) continue;
        this.cue(g, "clip", { x: p.x, y: p.y + 1.3, z: p.z }, local ? 0.17 : 0.08, local, true, g.tick + p.id, undefined, {
          weaponId: p.weaponId,
          action,
        });
        this.nextMechanism = g.tick + 4;
      }
    }
  }
  // A crewed gun near by being loaded: its cover, belt and crank, or a field gun's breech.
  private gunReloads(g: Game) {
    const listener = this.ear(g);
    const hear = (
      key: string,
      gun: { weaponId: string; reloadAt: number; field?: unknown; mortar?: unknown },
      ticks: number,
      at: V3,
      own: boolean,
    ) => {
      if (!gun.reloadAt || Math.hypot(at.x - listener.x, at.z - listener.z) > 12) {
        this.gunLoads.delete(key);
        return;
      }
      const now = 1 - (gun.reloadAt - g.tick) / ticks,
        last = this.gunLoads.get(key),
        from = last?.at === gun.reloadAt ? last.t : now - 1 / ticks;
      this.gunLoads.set(key, { at: gun.reloadAt, t: now });
      for (const action of gunReloadCues(gun, from, now))
        this.cue(g, "bolt", at, own ? 0.2 : 0.12, own, true, g.tick + gun.reloadAt, undefined, { weaponId: gun.weaponId, action });
    };
    for (const gun of g.emplacements.values())
      hear(
        `gun:${gun.owner}`,
        gun,
        weaponProfile({ weapon: "machineGun", weaponId: gun.weaponId }).reloadTicks,
        { ...gun.at, y: gun.at.y + 1 },
        gun.operator === g.localPlayerId,
      );
    for (const car of g.sidecars.list)
      hear(`car:${car.id}`, car.gun, carGunReloadTicks, { x: car.x, y: car.y + 1.4, z: car.z }, car.seats.gunner === g.localPlayerId);
  }
  // What only the man holding the weapon hears: the striker falling on an
  // empty chamber, and the weapon coming up to the eye or down from it.
  private ownHands(g: Game) {
    const p = g.localPlayer,
      free = p.id === g.localPlayerId && p.hp > 0 && !p.downed && !p.melee && !p.mantle && p.weapon !== "club";
    const fire = free && p.command.fire,
      aim = free && p.command.aim && !p.reloadAt;
    const say = (action: string, volume: number) =>
      this.cue(g, "bolt", { x: p.x, y: p.y + 1.3, z: p.z }, volume, true, false, g.tick, undefined, { weaponId: p.weaponId, action });
    const crewing = [...g.emplacements.values()].some((gun) => gun.operator === p.id);
    if (!crewing && p.weapon !== "flamethrower") {
      if (fire && !this.held.fire && p.ammo <= 0 && !p.reloadAt && g.tick - p.lastShotAt > 3) say("dry", 0.15);
      if (free && aim !== this.held.aim && !p.reloadAt) say("raise", aim ? 0.07 : 0.045);
    }
    this.held = { fire, aim };
  }
  // Each distant burst on the horizon is heard when its sound would arrive.
  private backdropRumble(g: Game) {
    const p = this.ear(g);
    for (const flash of distantFlashes(g.map, g.tick - 36, g.tick + 1)) {
      const delay = Math.round((Math.hypot(flash.x - p.x, flash.z - p.z) / 343) * 30);
      if (flash.tick + delay > this.steppedFrom && flash.tick + delay <= g.tick)
        this.cue(g, "distantBattle", { x: flash.x, y: flash.y + 3, z: flash.z }, 0.45, false, false, g.tick, undefined, { arrived: true });
    }
  }
  // Wind keening through the boundary wire (louder near it), a machine gun
  // far up or down the line.
  private trenchAmbience(g: Game) {
    const p = this.ear(g),
      n = Math.abs(Math.sin(g.tick * 2.113 + 0.7)),
      bank = g.map.terrain?.bankHeight ?? 0;
    if (g.tick >= this.nextWireWind) {
      this.nextWireWind = g.tick + 210 + Math.floor(n * 210);
      const area = playArea(g.map),
        toX = area.width / 2 - Math.abs(p.x),
        toZ = area.depth / 2 - Math.abs(p.z);
      const at = toX < toZ ? { x: (Math.sign(p.x || 1) * area.width) / 2, z: p.z } : { x: p.x, z: (Math.sign(p.z || 1) * area.depth) / 2 };
      const volume = 0.014 + 0.05 * Math.max(0, 1 - Math.max(0, Math.min(toX, toZ)) / 30);
      this.cue(g, "wireWind", { ...at, y: bank + 1 }, volume, false, false, g.tick);
      this.stats.trenchSounds++;
    }
    if (g.tick >= this.nextGun) {
      this.nextGun = g.tick + 270 + Math.floor(n * 330);
      this.cue(g, "distantGun", { x: (n - 0.5) * 140, y: bank + 1, z: (n < 0.5 ? -1 : 1) * (130 + n * 80) }, 0.22, false, false, g.tick);
      this.stats.trenchSounds++;
    }
  }
  private campAmbience(g: Game) {
    const p = this.ear(g),
      n = Math.abs(Math.sin(g.tick * 1.731));
    if (g.tick >= this.nextWind) {
      this.nextWind = g.tick + 165 + Math.floor(n * 120);
      this.cue(g, "forestWind", { x: p.x, y: p.y + 2, z: p.z }, 0.022, true, false, g.tick);
    }
  }
  private forestAmbience(g: Game) {
    const p = this.ear(g),
      n = Math.abs(Math.sin(g.tick * 1.731 + g.map.width));
    if (g.tick >= this.nextWind) {
      this.nextWind = g.tick + 165 + Math.floor(n * 120);
      let canopy = 0;
      for (const tree of g.map.vegetation ?? [])
        if (tree.kind === "tree" && treeHasCrown(tree) && (g.map.destruction?.objects[tree.id!]?.stage ?? 0) === 0)
          canopy += Math.max(0, 1 - Math.hypot(tree.x - p.x, tree.z - p.z) / 24);
      const volume = (0.012 + Math.min(1, canopy / 4) * 0.025) * (p.y < 1.5 ? 0.45 : 1);
      this.cue(g, "forestWind", { x: p.x, y: p.y + 2, z: p.z }, volume, true, false, g.tick);
      this.stats.forestSounds++;
    }
    if (g.tick >= this.nextCreak) {
      this.nextCreak = g.tick + 240 + Math.floor(n * 330);
      const trees = (g.map.vegetation ?? []).filter(
        (b) => b.kind === "tree" && (g.map.destruction?.objects[b.id!]?.stage ?? 0) < 2 && Math.hypot(b.x - p.x, b.z - p.z) < 25,
      );
      const tree = trees[Math.floor(n * trees.length)];
      if (tree) {
        this.cue(g, "forestCreak", { x: tree.x, y: (tree.baseY ?? 0) + 3, z: tree.z }, 0.12, false, true, g.tick);
        this.stats.forestSounds++;
      }
    }
    // A map with a backdrop times its distant rumble to the bursts on its horizon.
    if (!g.map.backdrop && g.tick >= this.nextDistant) {
      this.nextDistant = g.tick + 540 + Math.floor(n * 480);
      const side = n < 0.5 ? -1 : 1;
      this.cue(g, "distantBattle", { x: side * (g.map.width / 2 + 45), y: 3, z: (n - 0.5) * g.map.depth }, 0.4, false, false, g.tick);
      this.stats.forestSounds++;
    }
  }
  // The peal from the church tower, rounds from the treble down to the tenor,
  // until the first shell lands (proposal item 7, 2026-12-09).
  private churchBells(g: Game, at: V3) {
    if (g.events.some((e) => e.type === "artilleryImpact")) {
      this.bellsSilenced = true;
      return;
    }
    if (g.tick < this.nextBell) return;
    const bell = this.bellStroke % bellRules.bells;
    this.bellStroke++;
    this.nextBell = g.tick + bellRules.stroke + (bell === bellRules.bells - 1 ? bellRules.gap : 0);
    this.cue(g, "churchBell", at, bellRules.volume, false, false, bell);
  }
  private batteryReports(g: Game) {
    const p = this.ear(g),
      ear = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z },
      guns = batteryGuns(g.map);
    const shots = this.battery.update(g);
    for (const shot of shots) {
      this.shellOnItsWay(g, shot);
      if (this.heard.has(shot.key)) continue;
      const distance = Math.hypot(shot.muzzle.x - ear.x, shot.muzzle.y - ear.y, shot.muzzle.z - ear.z);
      const late = g.tick - (shot.fireTick + Math.round((distance / 343) * 30));
      if (late < 0) continue;
      this.heard.add(shot.key);
      if (late < 3 && distance < 340)
        this.cue(g, "fieldGun", { ...guns[shot.gun], y: shot.muzzle.y }, 0.42, false, false, shot.fireTick * 3 + shot.gun, undefined, {
          arrived: true,
        });
    }
    if (this.heard.size > 64) for (const key of this.heard) if (!shots.some((s) => s.key === key)) this.heard.delete(key);
    if (this.voiced.size > 64) for (const key of this.voiced) if (!shots.some((s) => s.key === key)) this.voiced.delete(key);
  }
  // Whether every planned shell (fire missions, gas, strays) is voiced from
  // the battery plan, which hears it coming earlier than its launch event.
  private planned(g: Game) {
    return g.phase === "playing" && g.artillery.enabled && !g.map.sky;
  }
  // Each planned shell is heard coming for its voice's lead before it lands:
  // a heavy for seconds, a warship's flat shell for a quarter of one.
  private shellOnItsWay(g: Game, shot: BatteryShot) {
    if (this.voiced.has(shot.key)) return;
    const stray = shot.key.startsWith("a");
    const shell: ShellSound = shot.gas ? "gas" : stray ? "heavy" : g.map.navalGunfire?.team === shot.team ? "naval" : "field";
    const impact = shot.handoffTick + artilleryRules.flightTicks;
    if (g.tick < impact - Math.round(shellVoices[shell].lead * 30) || g.tick >= impact) return;
    this.voiced.add(shot.key);
    this.incoming(g, shell, batteryPath(shot, g.tick, artilleryRules.flightTicks), shot.handoffTick * 7 + shot.gun);
  }
  // Now and then a heavy shell passes high over the sector for the rear
  // areas, and lands far off a few seconds later: the war beyond this sector.
  private overhead(g: Game) {
    if (g.tick < this.nextOverhead) return;
    const n = Math.abs(Math.sin(g.tick * 1.913 + g.map.width * 0.37)) % 1;
    this.nextOverhead = g.tick + 750 + Math.floor(n * 900);
    const p = this.ear(g),
      path = overheadPass({ x: p.x, y: p.y, z: p.z }, n);
    this.incoming(g, "overhead", path, g.tick, 1.4);
    const far = path.at(-1)!.at;
    this.cue(g, "artillery", { x: far.x * 1.4, y: 3, z: far.z }, 0.25, false, false, g.tick + 1, undefined, {
      delay: shellVoices.overhead.lead + 1.1,
      arrived: true,
      blast: "heavy",
    });
  }
  // Whether the battery plan already voiced this shell: a fire mission's,
  // a gas strike's (negative mission ids) or a stray. Boundary salvos are not
  // in the plan, so they are voiced from their launch.
  private followed(g: Game, id: number) {
    const shell = g.artillery.shells.find((s) => s.id === id);
    if (!shell || shell.boundary || !this.planned(g)) return false;
    return !!shell.ambient || !!shell.barrage || shell.gas !== undefined || g.artillery.missions.some((m) => m.id === shell.mission);
  }
  // A shell or bomb on its way in, heard if its path comes close enough.
  private incoming(g: Game, shell: ShellSound, path: PathPoint[], seed: number, volume = 1) {
    const p = this.ear(g),
      ear = { x: p.x, y: p.y + eyeHeightOf(p), z: p.z };
    const voice = shellVoices[shell];
    if (path.length < 2 || closestApproach(path, ear) > voice.reach) return;
    // In the air there is nothing between, so no cover muffling; the voice
    // is placed where it lands and moves along the path as it plays.
    this.cue(g, "incoming", path.at(-1)!.at, 0.3 * volume, false, false, seed, undefined, { shell, path });
    this.stats.whistles++;
    this.incomingByShell[shell] = (this.incomingByShell[shell] ?? 0) + 1;
  }
  state(tick: number, enabled = true) {
    const age = Math.max(0, (tick - this.shock.tick) / 30);
    const strength = this.shock.strength;
    const jolt = enabled ? strength * Math.exp(-age * 7) : 0;
    return {
      muffle: age < 3.5 ? strength * Math.exp(-age * 1.6) : 0,
      pitch: Math.sin(age * 47) * jolt * 0.009,
      yaw: Math.sin(age * 39 + 1) * jolt * 0.006,
      roll: Math.sin(age * 31) * jolt * 0.45,
    };
  }
}
