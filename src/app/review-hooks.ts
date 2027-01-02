// The page's test and review bridge: window.sectorRenderReview (render-review,
// README filming, briefing and live-site checks drive the real game through
// it) and window.sectorCoopReview (co-op browser checks). Installed only with
// ?renderReview or ?coopReview; normal play never sees it.
//
// It reads and writes the page's state through a ReviewHost that src/main.ts
// builds from its own variables, so this file holds no state of its own.
import { againstWall } from "./against-wall";
import { shootHouseReview } from "./shoot-house-review";
import { drawBudgetReview } from "./draw-budget-review";
import { lightMoment } from "../moments";
import { printSettings } from "../print-inks";
import { printStrength } from "../print-strength";
import { dist } from "../engine/vec";
import { putDown } from "../downed";
import { putOnPlate } from "../iron-trooper";
import { coopState } from "./coop-state";
import { buttons } from "./buttons";
import type { MapDefinition } from "../map";
import { engineerReview, holdReview } from "./works-review";
import { gunRange, type Arms, type RangePage } from "./gun-range";
import type { CombatFeedback } from "../combat-feedback";
import type { Renderer } from "../rendering";
import type { TrainingArrival, TrainingSession } from "../training";
import type { Event } from "../sim-types";
import type { BattlefieldFeedback } from "../battlefield";
import type { PlaytestRecorder } from "../playtest";
import type { BattleAudio } from "../battle-audio";
import { layoutOf } from "../ypres-layout";
import type { DamageKind } from "../combat-history";
import type { HitZone } from "../weapon-stats";
import { crownLevel } from "../vegetation";
import type { DebrisKind } from "../environment-effects";
import { emplacementRules, mountedGun, placementFor } from "../emplacements";
import { fieldGunSpecs } from "../field-gun-stats";
import { flightTicks, mortarAim, mortarSpread } from "../mortar";
import type { Entity, RenderComponent } from "playcanvas";
import { trainingCue } from "../training-ui";
import { ambientArtilleryExplosionProfile, artilleryExplosionProfile, type Destructible, grenadeExplosionProfile } from "../destruction";
import { board as boardSidecar, type SeatName } from "../sidecar";
import { equipLoadout, switchWeapon, factionFor, kitFor, type Loadout, type WeaponSlot, type FactionId } from "../loadouts";
import type { Soldier } from "../sim-types";
import { idle, type Command } from "../command";
import { aircraftAt } from "../sky-life";
import { burnable, igniteFromChange } from "../timber-fire";
import { groundHeight, blocked, trenchGround, bodyBlocked, supportHeight } from "../map";
import { dugouts, signboards } from "../trench-dressing";
import { lightAt } from "../night";
import { dress, issueKit } from "../personal-kit";
import { kitUnlocks } from "../kit-unlocks";
import { flareRules } from "../flares";
import { masked } from "../gas";
import { artilleryTargetReason, requestArtillery } from "../artillery";
import { glassesMark } from "../field-glasses";
import { tankRules, toWorld } from "../tanks";
import { flagStatus } from "../offensive";
import { callScene } from "../phase-scenes";
import { coopPilot } from "./coop-pilot";
import type { Minimap } from "../minimap";

// What installReviewHooks reads and writes of the page's state (src/main.ts).
export interface ReviewHost extends RangePage {
  readonly renderReview: boolean;
  readonly map: MapDefinition;
  readonly reviewFrames: number;
  started: boolean;
  readonly paused: boolean;
  preferredFirstPerson: boolean;
  readonly combatFeedback: CombatFeedback;
  readonly firstBattle: { begin: (on: boolean) => void };
  readonly renderer: Renderer;
  readonly minimap: Minimap;
  readonly training: TrainingSession | undefined;
  reviewManual: boolean;
  readonly keys: Set<string>;
  // Field glasses at the eyes (src/field-glasses.ts).
  glasses: boolean;
  advanceReview: (ticks: number) => { tick: number; frames: number };
  handle: (e: Event) => void;
  start: (arrival?: TrainingArrival | undefined) => void;
  showTrainingDebrief: (session: TrainingSession) => void;
  combatReview: (stage: string) => { hp: number; assists: number; tick: number };
  readonly battlefield: BattlefieldFeedback;
  hud: (now: number) => void;
  filmAnchor: { x: number; z: number } | null;
  readonly params: URLSearchParams;
  readonly recording: PlaytestRecorder | undefined;
  readonly coopReview: boolean;
  readonly audio: BattleAudio | undefined;
}

export function installReviewHooks(host: ReviewHost) {
  // Explicit diagnostic mode: advance the real simulation and presentation
  // without waiting for a software GPU to display every intermediate frame.
  // Normal play never installs this bridge or changes its frame loop.
  const reviewScripts = new Map<number, (tick: number, soldier: Soldier) => Partial<Command>>();
  /** Sets pieces of the map to a stage of damage, to be looked at. */
  const setStage = (which: (o: Destructible) => boolean, at: { x: number; y: number; z: number }, stage: 1 | 2) => {
    const state = host.game.map.destruction!,
      objects = Object.values(state.objects).filter(which);
    for (const o of objects) {
      o.stage = stage;
      o.hp = stage === 2 ? 0 : o.maxHp / 2;
    }
    state.revision++;
    host.renderer.updateWorld({
      revision: state.revision,
      kind: "review",
      at,
      crater: null,
      terrain: [],
      objects: objects.map((o) => ({ id: o.id, hp: o.hp, stage: o.stage })),
      patches: [],
      geometry: false,
    });
    host.advanceReview(2);
    return objects.map((o) => o.id);
  };
  if (host.renderReview)
    Object.assign(window, {
      sectorRenderReview: {
        minimap: () => host.minimap.shown(performance.now()),
        playArea: () => host.map.playArea ?? { width: host.map.width, depth: host.map.depth },
        state: () => ({
          frames: host.reviewFrames,
          tick: host.started ? host.game.tick : 0,
          paused: host.paused,
          ...(host.started
            ? {
                teamSize: host.game.teamSize,
                player: {
                  x: host.game.localPlayer.x,
                  z: host.game.localPlayer.z,
                  crouched: host.game.localPlayer.crouched,
                  firstPerson: host.preferredFirstPerson,
                  ammo: host.game.localPlayer.ammo,
                  hp: host.game.localPlayer.hp,
                  assists: host.game.localPlayer.assists,
                },
                combat: {
                  marker: host.combatFeedback.marker(host.game),
                  view: host.renderer.deathView,
                  report: host.game.localPlayer.lastDeath,
                  fov: host.renderer.camera.camera!.fov,
                },
              }
            : {}),
          ...(host.training && host.started
            ? {
                training: {
                  id: host.training.id,
                  loadout: host.game.localPlayer.loadout,
                  faction: host.game.localPlayer.faction,
                  free: host.training.free,
                  collapses: host.renderer.soldierStats.collapses,
                },
              }
            : {}),
        }),
        emplacement: () => ({
          count: host.game.emplacements.size,
          preview: host.renderer.machineGunPreview?.valid,
          gun: host.game.emplacements.get(0),
          mounted: host.game.localPlayer.mountedGun !== undefined,
          goals: host.training ? [...host.training.progress[host.training.lesson]] : [],
        }),
        manual: () => {
          host.reviewManual = true;
        },
        newcomer: (on = true) => host.firstBattle.begin(on),
        // The match itself, and events told to the page as if they had just
        // happened in it, to bring up any part of the HUD (tools/hud-overlap.mjs).
        game: () => host.game,
        tell: (...events: Record<string, unknown>[]) => {
          for (const e of events) host.handle({ id: -1, tick: host.game.tick, ...e } as Event);
        },
        // The live local soldier, to stage a pose (a reload, a weapon) for a capture.
        local: () => host.game.localPlayer,
        // The co-op mission under way (src/missions/), to look at any stage of one.
        mission: (look?: { yaw: number; pitch: number }) => {
          if (look) Object.assign(host, look);
          return host.game.mission;
        },
        // Seat the player (and teammates in the other seats) on their side's
        // motorcycle (src/sidecar.ts); returns the machine. seat null leaves the
        // player off it, to film bots riding.
        ride: (seat: SeatName | null = "driver", others: SeatName[] = []) => {
          const p = host.game.localPlayer,
            b = host.game.sidecars.list.find((o) => o.team === p.team && o.state === "ready");
          if (!b) return undefined;
          if (seat) boardSidecar(host.game, b, p, seat);
          for (const s of others) {
            const q = host.game.players.find((o) => o.team === p.team && o.hp > 0 && o !== p && o.sidecar === undefined);
            if (q) boardSidecar(host.game, b, q, s);
          }
          return b;
        },
        // Autoplay has no human soldier: count the local one as human, for
        // player-only behaviour such as the bayonet lunge (src/melee.ts).
        // Steel plate on the nearest enemy (src/iron-trooper.ts).
        iron: () => {
          const p = host.game.localPlayer;
          const q = host.game.players.filter((o) => o.team !== p.team && o.hp > 0).sort((a, b) => dist(a, p) - dist(b, p))[0];
          putOnPlate(host.game, q);
          return q.id;
        },
        human: () => {
          const h = host.game.humanPlayerIds as number[];
          if (!h.includes(host.game.localPlayerId)) h.push(host.game.localPlayerId);
          return h;
        },
        // Print the battlefield as players see it, in natural colours, or at a
        // strength from 0 to 1 (src/print-inks.ts).
        style: (style: "poster" | "natural" | number) => {
          printSettings.strength = typeof style === "number" ? style : style === "natural" ? 0 : printStrength;
        },
        // Kill a soldier by a shot from a point (default: the player), to watch
        // its weapon fall (src/weapon-drops.ts). Returns the live drop list.
        // With `by`, that soldier fires, for `damage`, and the page is told of
        // it: a fight as the death card recaps it.
        kill: (
          id: number,
          from?: { x: number; y: number; z: number },
          kind: "bullet" | "grenade" = "bullet",
          by?: number,
          damage = 1000,
        ) => {
          const p = by === undefined ? host.game.localPlayer : host.game.players[by],
            q = host.game.players[id];
          (
            host.game as unknown as {
              damage: (
                v: Soldier,
                n: number,
                s: number,
                t: Soldier["team"],
                d: { kind: string; weapon: string; from: { x: number; y: number; z: number } },
              ) => void;
            }
          ).damage(q, damage, p.id, p.team, {
            kind,
            weapon: by === undefined ? "review" : (p.weaponId ?? p.weapon),
            from: from ?? { x: p.x, y: p.y + 1.6, z: p.z },
          });
          if (by !== undefined) for (const e of host.game.events.splice(0)) host.handle(e);
          return host.game.weaponDrops.list;
        },
        drops: () => host.game.weaponDrops.list,
        // Stand a row of one side's soldiers in front of the player, facing it, to
        // look at their uniforms (?factions= picks the armies). Slot `loadouts`
        // cycles through the kits; nobody moves or fires.
        lineup: (
          team: "blue" | "red" = "red",
          count = 5,
          distance = 4,
          loadouts: Loadout[] = ["rifleman", "marksman", "emplacement"],
          // Stand them there to be fought instead, facing the player or with their backs to him.
          fight?: "front" | "back",
        ) => {
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = buttons.aim = false;
          host.preferredFirstPerson = true;
          host.game.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
          const p = host.game.localPlayer,
            heading = p.yaw;
          const row = host.game.players.filter((q) => q.team === team && q.id !== 0).slice(0, Math.max(1, Math.min(12, count)));
          row.forEach((q, i) => {
            equipLoadout(q, loadouts[i % loadouts.length], kitFor(host.map));
            const side = (i - (row.length - 1) / 2) * 1.1,
              x = p.x + Math.sin(heading) * distance + Math.cos(heading) * side,
              z = p.z - Math.cos(heading) * distance + Math.sin(heading) * side;
            Object.assign(q, {
              x,
              z,
              y: groundHeight(x, z, host.game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              yaw: heading + (fight === "back" ? 0 : Math.PI) - (i - (row.length - 1) / 2) * 0.25,
              pitch: 0,
              protectedUntil: fight ? 0 : Infinity,
              crouched: false,
              command: idle(),
            });
          });
          Object.assign(p, { protectedUntil: Infinity });
          host.yaw = p.yaw;
          host.pitch = p.pitch = -0.06;
          host.renderer.remember(host.game);
          host.advanceReview(12);
          return row.map((q) => ({ id: q.id, faction: q.faction, loadout: q.loadout, weapon: q.weaponId }));
        },
        // The wounded (src/downed.ts), in front of the player: one down with the
        // pistol, one kneeling to bandage another, and one dragging a fourth
        // away to the player's right.
        wounded: (distance = 4.5, turn = 0, self = false) => {
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = buttons.aim = false;
          host.preferredFirstPerson = true;
          const p = host.game.localPlayer,
            h = p.yaw,
            t = host.game.tick;
          const row = host.game.players.filter((q) => q.team === "blue" && q.id !== 0).slice(0, 5);
          if (row.length < 5) throw Error("Needs five soldiers on the blue side");
          const at = (side: number, ahead: number) => ({
            x: p.x + Math.sin(h) * ahead + Math.cos(h) * side,
            z: p.z - Math.cos(h) * ahead + Math.sin(h) * side,
          });
          const put = (q: Soldier, side: number, ahead: number, heading: number) => {
            const a = at(side, ahead);
            Object.assign(q, {
              ...a,
              y: groundHeight(a.x, a.z, host.game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              yaw: heading,
              pitch: 0,
              protectedUntil: Infinity,
              crouched: false,
              command: idle(),
              downed: null,
              tending: null,
              downedThisLife: false,
              rescueOf: undefined,
            });
          };
          const down = (q: Soldier) => {
            q.hp = 20;
            q.downed = {
              since: t - 40,
              bleedUntil: t + 1e6,
              wound: { kind: "bullet", weapon: "Rifle", source: -1, tick: t, damage: 85 },
              team: null,
              giveUp: 0,
            };
            if (q.inventory && q.equippedSlot !== "sidearm") switchWeapon(q, "sidearm", t);
          };
          const face = (q: Soldier, r: Soldier) => Math.atan2(r.x - q.x, -(r.z - q.z));
          const [a, b, c, d, e] = row;
          put(a, -2.4, distance, h + Math.PI - 0.6 + turn);
          down(a);
          a.lastShotAt = t;
          a.command = { ...idle(), aim: true };
          put(c, 0, distance + 0.3, h + Math.PI / 2 + turn);
          down(c);
          put(b, 0.05, distance - 0.75, 0);
          b.yaw = face(b, c);
          b.tending = { target: c.id, since: t - 20, progress: 50, dragging: false };
          c.downed!.rescuer = b.id;
          put(e, 2.0, distance + 0.5, 0);
          down(e);
          put(d, 2.9, distance + 0.9, 0);
          d.yaw = face(d, e);
          d.tending = { target: e.id, since: t - 20, progress: 0, dragging: true };
          e.downed!.rescuer = d.id;
          e.yaw = face(d, e) + Math.PI;
          const away = { x: Math.cos(h), z: Math.sin(h) };
          host.game.commandOverride = (_, q) =>
            q === a
              ? { ...idle(), yaw: q.yaw, aim: true }
              : q === b
                ? { ...idle(), yaw: q.yaw, interact: true }
                : q === d
                  ? { ...idle(), yaw: face(d, e), interact: true, x: away.x, z: away.z }
                  : { ...idle(), yaw: q.yaw };
          Object.assign(p, { protectedUntil: Infinity });
          host.yaw = p.yaw;
          host.pitch = p.pitch = -0.12;
          if (self) {
            down(p);
            p.downed!.bleedUntil = t + 19 * 30;
          }
          host.renderer.remember(host.game);
          host.advanceReview(30);
          return row.map((q) => ({
            id: q.id,
            weapon: q.weapon,
            downed: !!q.downed,
            tending: q.tending?.dragging ? "drag" : q.tending ? "bandage" : "",
          }));
        },
        // A stretcher party crossing in front of the player, left to right
        // (src/stretcher.ts); `waiting` leaves the casualty on the ground with the
        // stretcher beside them and the bearers arriving.
        stretcher: (distance = 5, waiting = false) => {
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = buttons.aim = false;
          host.preferredFirstPerson = true;
          const p = host.game.localPlayer,
            h = p.yaw,
            t = host.game.tick;
          const [q, front, back] = host.game.players.filter((o) => o.team === "blue" && o.id !== 0).slice(5, 8);
          if (!back) throw Error("Needs eight soldiers on the blue side");
          const across = { x: Math.cos(h), z: Math.sin(h) },
            ahead = { x: Math.sin(h) * distance, z: -Math.cos(h) * distance };
          const put = (o: Soldier, along: number) => {
            const x = p.x + ahead.x + across.x * along,
              z = p.z + ahead.z + across.z * along;
            Object.assign(o, {
              x,
              z,
              y: groundHeight(x, z, host.game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              pitch: 0,
              yaw: Math.atan2(across.x, -across.z),
              protectedUntil: Infinity,
              command: idle(),
              downed: null,
              tending: null,
              rescueOf: undefined,
              carrying: false,
            });
          };
          put(front, waiting ? -0.6 : 1.05);
          put(back, waiting ? -2.6 : -1.05);
          put(q, 0);
          q.hp = 20;
          q.downed = {
            since: t - 60,
            bleedUntil: t + 1e6,
            wound: { kind: "bullet", weapon: "Rifle", source: -1, tick: t, damage: 85 },
            team: null,
            giveUp: 0,
            rescuer: front.id,
          };
          if (q.inventory && q.equippedSlot !== "sidearm") switchWeapon(q, "sidearm", t);
          host.game.stretchers.parties = [
            {
              id: ++host.game.stretchers.sequence,
              team: "blue",
              casualty: q.id,
              front: front.id,
              back: back.id,
              aidPost: { x: p.x + ahead.x + across.x * 60, z: p.z + ahead.z + across.z * 60 },
              route: [],
              routeAt: Infinity,
              ...(waiting ? {} : { liftedAt: t - 60 }),
            },
          ];
          host.game.stretchers.parties[0].route = [host.game.stretchers.parties[0].aidPost];
          host.game.commandOverride = (_, o) => (o === front || o === back ? (undefined as unknown as Command) : { ...idle(), yaw: o.yaw });
          Object.assign(p, { protectedUntil: Infinity });
          host.yaw = p.yaw;
          host.pitch = p.pitch = -0.12;
          host.renderer.remember(host.game);
          host.advanceReview(waiting ? 4 : 20);
          return { casualty: q.id, front: front.id, back: back.id };
        },
        // Stand the player still at a point, looking along yaw/pitch (radians),
        // for close views of the ground (scatter, decals, puddles).
        stand: (x: number, z: number, heading: number, tilt = -0.25) => {
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = buttons.aim = false;
          host.preferredFirstPerson = true;
          host.game.commandOverride = () => ({ ...idle(), firstPerson: true, yaw: heading, pitch: tilt });
          const p = host.game.localPlayer;
          Object.assign(p, {
            x,
            z,
            y: groundHeight(x, z, host.game.map),
            vx: 0,
            vz: 0,
            yaw: heading,
            pitch: tilt,
            protectedUntil: Infinity,
          });
          host.yaw = heading;
          host.pitch = tilt;
          host.renderer.remember(host.game);
          host.advanceReview(6);
          return { x: p.x, z: p.z, y: p.y };
        },
        // Field glasses (src/field-glasses.ts): stand at a point looking
        // along heading/tilt with the glasses up and, optionally, call shells
        // or smoke onto the ground under the cross, then let `ticks` pass.
        glasses: (x: number, z: number, heading: number, tilt: number, call?: "shell" | "smoke", ticks = 0) => {
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = buttons.aim = false;
          host.preferredFirstPerson = true;
          host.game.commandOverride = () => ({ ...idle(), firstPerson: true, yaw: heading, pitch: tilt });
          const p = host.game.localPlayer;
          Object.assign(p, {
            x,
            z,
            y: groundHeight(x, z, host.game.map),
            vx: 0,
            vz: 0,
            yaw: heading,
            pitch: tilt,
            protectedUntil: Infinity,
          });
          host.yaw = heading;
          host.pitch = tilt;
          host.glasses = true;
          host.game.artillery.readyAt[p.team] = Math.min(host.game.artillery.readyAt[p.team], host.game.tick);
          host.renderer.remember(host.game);
          host.advanceReview(12);
          const mark = glassesMark(host.game.map, (a, b) => host.game.collision.ray(a, b), p, heading, tilt);
          const called =
            !!mark &&
            !!call &&
            requestArtillery(host.game, p, {
              x: mark.x,
              z: mark.z,
              ...(call === "smoke" ? { shell: call } : {}),
            });
          if (ticks) host.advanceReview(ticks);
          return { mark, called };
        },
        // Shell shock (src/shell-shock.ts): a field shell bursts `distance`
        // metres in front of the player standing at a point; `ticks` pass.
        shellShock: (x: number, z: number, heading: number, distance: number, ticks = 2) => {
          host.reviewManual = true;
          host.keys.clear();
          host.preferredFirstPerson = true;
          host.game.commandOverride = () => ({ ...idle(), firstPerson: true, yaw: heading, pitch: -0.05 });
          const p = host.game.localPlayer;
          Object.assign(p, {
            x,
            z,
            y: groundHeight(x, z, host.game.map),
            vx: 0,
            vz: 0,
            yaw: heading,
            pitch: -0.05,
            protectedUntil: 0,
            hp: 100,
          });
          host.yaw = heading;
          host.pitch = -0.05;
          host.renderer.remember(host.game);
          host.advanceReview(4);
          const bx = x + Math.sin(heading) * distance,
            bz = z - Math.cos(heading) * distance;
          host.game.explode({ x: bx, y: groundHeight(bx, bz, host.game.map) + 0.1, z: bz }, -1, null, artilleryExplosionProfile);
          p.protectedUntil = Infinity;
          host.advanceReview(ticks);
          return { hp: p.hp, concussion: p.concussion, shock: p.shock, stagger: p.staggerUntil - host.game.tick };
        },
        // Arm the player (first person) with one army's kit to look at the view
        // weapon: `loadout`, the slot in hand, aimed or at the hip, and `idle`
        // seconds already stood still (for the grip shifts). "flame" hands the
        // flame kit over instead.
        arms: (
          faction: FactionId,
          loadout: Loadout | "flame" = "rifleman",
          slot: WeaponSlot = "primary",
          aimed = false,
          idleTicks = 6,
          tilt = -0.05,
        ) => {
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = false;
          buttons.aim = aimed;
          host.preferredFirstPerson = true;
          const p = host.game.localPlayer;
          p.faction = faction;
          equipLoadout(p, loadout === "flame" ? "rifleman" : loadout, kitFor(host.map));
          if (loadout === "flame" && p.inventory) {
            p.inventory.primary = {
              kind: "flamethrower",
              id: "Wex-inspired flame kit",
              ammo: 100,
              reserve: 0,
              nextShot: 0,
              lastShotAt: -1000,
            };
            p.weapon = "flamethrower";
            p.weaponId = p.inventory.primary.id;
            p.ammo = 100;
          } else if (p.equippedSlot !== slot) {
            p.throwUntil = 0;
            p.melee = null;
            switchWeapon(p, slot, host.game.tick);
            p.weaponChange = undefined;
          }
          Object.assign(p, {
            vx: 0,
            vz: 0,
            pitch: tilt,
            protectedUntil: Infinity,
            crouched: false,
            aimSince: aimed ? host.game.tick - 60 : -1,
          });
          host.yaw = p.yaw;
          host.pitch = tilt;
          host.game.commandOverride = (_, q) =>
            q.id === p.id ? { ...idle(), firstPerson: true, yaw: host.yaw, pitch: tilt, aim: aimed } : { ...idle(), yaw: q.yaw };
          host.renderer.remember(host.game);
          host.advanceReview(idleTicks);
          return { weapon: p.weaponId, kind: p.weapon, slot: p.equippedSlot };
        },
        // Drive one soldier by a script of the review tick (others stand idle and
        // face where they are), to film gait and turns from the player's view.
        // `also` keeps soldiers already driven, to film several at once.
        drive: (id: number, script: (tick: number, soldier: Soldier) => Partial<Command>, also = false) => {
          if (!also) reviewScripts.clear();
          reviewScripts.set(id, script);
          host.reviewManual = true;
          host.game.commandOverride = (_, q) => {
            const run = reviewScripts.get(q.id);
            return run ? { ...idle(), yaw: q.yaw, ...run(host.game.tick, q) } : { ...idle(), yaw: q.yaw };
          };
        },
        // Kill soldiers in place, each by a given cause (src/death-style.ts), to
        // film the death styles: [id, kind, zone?, automatic?] per soldier.
        // The killing round comes from the player.
        deaths: (list: [number, string, string?, boolean?][]) => {
          host.reviewManual = true;
          for (const [id, kind, zone, automatic] of list) {
            const q = host.game.players[id];
            if (!q || q.hp <= 0) continue;
            const amount = q.hp;
            Object.assign(q, { hp: 0, downed: null, mode: "Respawn", respawnAt: host.game.tick + 100000 });
            const weapon = host.game.localPlayer.weapon;
            if (automatic) host.game.localPlayer.weapon = "machineGun";
            host.handle({
              id: -1,
              tick: host.game.tick,
              type: "damage",
              actor: id,
              source: 0,
              amount,
              kind: kind as DamageKind,
              ...(zone ? { zone: zone as HitZone } : {}),
            });
            host.game.localPlayer.weapon = weapon;
            host.handle({ id: -1, tick: host.game.tick, type: "death", actor: id });
          }
          return host.advanceReview(1);
        },
        // Put soldiers down wounded where they stand, hit from the player's
        // side, to film the fall (src/downed-pose.ts); `deaths` then finishes them.
        putDown: (ids: number[]) => {
          host.reviewManual = true;
          const g = host.game;
          for (const id of ids) {
            const q = g.players[id];
            host.handle({ id: -1, tick: g.tick, type: "damage", actor: id, source: id ? 0 : 1, amount: 80, kind: "bullet", zone: "chest" });
            putDown(g, q, { kind: "bullet", weapon: "Rifle", source: -1, tick: g.tick, damage: 85 }, null);
          }
          return host.advanceReview(1);
        },
        training: (index: number) => {
          if (!host.training) throw Error("Not a training operation");
          host.training.select(index, true);
          host.start();
          return host.training.id;
        },
        // Basic training at one of its steps, `ticks` into it, the recruit standing where the step finds him.
        basicTraining: (id: string, ticks = 0, look?: { yaw?: number; pitch?: number; x?: number; z?: number }) => {
          if (!host.training) throw Error("Not a training operation");
          host.training.startBasic();
          host.start();
          const basic = host.training.basic!,
            g = host.game,
            p = g.localPlayer;
          // "report": the last step already won, for the card that follows it.
          basic.jump(g, id === "report" ? "assault" : id);
          if (id === "report") {
            Object.assign(g.sectors[0], { owner: "blue", control: 1 });
            Object.assign(p, { x: g.sectors[0].x, z: g.sectors[0].z + 2 });
            Object.assign(basic.report, { ticks: 11600, shots: 31, hits: 19, madHits: 13, bombs: 2, bombMiss: 2.1, deaths: 0, skipped: 0 });
            basic.report.assaultTicks = g.tick - 1240;
          }
          if (look?.x !== undefined) p.x = look.x;
          if (look?.z !== undefined) p.z = look.z;
          p.y = groundHeight(p.x, p.z, host.map);
          for (let i = 0; i < ticks; i++) {
            const input = { ...idle(), yaw: look?.yaw ?? p.yaw, pitch: look?.pitch ?? 0, firstPerson: host.preferredFirstPerson };
            g.step(input);
            basic.observe(g, input);
          }
          host.yaw = look?.yaw ?? p.yaw;
          host.pitch = look?.pitch ?? 0;
          return { step: basic.beat.id, x: p.x, z: p.z, yaw: host.yaw };
        },
        trainingRoute: () => ({ point: host.training && trainingCue(host.training, host.game)?.at, yaw: host.yaw }),
        trainingDebrief: () => {
          if (!host.training) throw Error("Not a training operation");
          host.showTrainingDebrief(host.training);
        },
        shootHouse: shootHouseReview(host),
        engineer: engineerReview(host),
        drawBudget: drawBudgetReview(host),
        hold: holdReview(host),
        advance: host.advanceReview,
        // One shot at one man, by parts of a tick (tools/gun-film.mjs).
        range: gunRange(host, () => (window as unknown as { sectorRenderReview: { arms: Arms } }).sectorRenderReview.arms),
        // Attack and defend: each flag's place and status, and the player's side.
        objectives: () => ({
          team: host.game.localPlayer.team,
          attacker: host.game.offensive?.attacker,
          player: { x: host.game.localPlayer.x, z: host.game.localPlayer.z },
          flags: host.game.sectors.map((s, i) => ({ id: s.id, x: s.x, z: s.z, owner: s.owner, status: flagStatus(host.game, i) })),
        }),
        // Rain: show the water as it stands this many seconds into the downpour.
        flood: (seconds: number) => {
          if (!host.game.rain) throw Error("No rain on this operation");
          host.game.rainSince = host.game.tick - Math.round(seconds * 30);
          host.renderer.draw(host.game, 1, 0, false);
          return { tick: host.game.tick };
        },
        // Night maps: put a flare over a point at once, and read the light the rule sees there.
        flare: (x: number, z: number) => {
          host.game.flares.flares.push({
            id: ++host.game.flares.sequence,
            team: "blue",
            actor: 0,
            x,
            z,
            heading: Math.PI / 2,
            burstAt: host.game.tick,
            endsAt: host.game.tick + flareRules.burnTicks,
          });
        },
        light: (x: number, z: number) => lightAt(host.game, { x, z }),
        combat: host.combatReview,
        // The anti-tank kit: stand off an enemy tank's flank with the kit raised,
        // as a German (Tankgewehr) or British (armour-piercing SMLE) soldier.
        // The periscope rifle on Gallipoli. "first": the player in a captured
        // Lone Pine bay with the frame raised, looking through the mirror.
        // "third": three ANZAC soldiers a few metres off, frames raised, facing the player.
        periscope: (view: "first" | "third" = "first") => {
          host.reviewManual = true;
          host.keys.clear();
          const p = host.game.localPlayer;
          if (view === "first") {
            host.game.commandOverride = () => idle();
            p.faction = factionFor(host.map, "blue");
            equipLoadout(p, "periscope");
            const x = 14,
              z = 42;
            Object.assign(p, {
              x,
              z,
              y: groundHeight(x, z, host.game.map),
              vx: 0,
              vz: 0,
              yaw: Math.PI / 2,
              pitch: 0.05,
              protectedUntil: Infinity,
            });
            host.yaw = p.yaw;
            host.pitch = p.pitch;
            host.preferredFirstPerson = true;
            buttons.aim = true;
            p.command = { ...idle(), firstPerson: true, aim: true, yaw: host.yaw, pitch: host.pitch };
            host.renderer.remember(host.game);
            host.advanceReview(24);
            return { lift: p.periscope?.lift, weapon: p.weaponId };
          }
          host.preferredFirstPerson = true;
          buttons.aim = false;
          const row = host.game.players.filter((q) => q.team === "blue" && q.id !== 0).slice(0, 3);
          const ids = new Set(row.map((q) => q.id));
          host.game.commandOverride = (_, q) =>
            ids.has(q.id) ? { ...idle(), aim: true, yaw: q.yaw, pitch: 0 } : { ...idle(), yaw: q.yaw };
          row.forEach((q, i) => {
            equipLoadout(q, "periscope");
            const x = p.x + Math.sin(p.yaw) * 4 + Math.cos(p.yaw) * (i - 1) * 1.4,
              z = p.z - Math.cos(p.yaw) * 4 + Math.sin(p.yaw) * (i - 1) * 1.4;
            Object.assign(q, {
              x,
              z,
              y: groundHeight(x, z, host.game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              yaw: p.yaw + Math.PI * 0.75,
              pitch: 0,
              protectedUntil: Infinity,
              command: idle(),
            });
          });
          Object.assign(p, { protectedUntil: Infinity });
          host.yaw = p.yaw;
          host.pitch = p.pitch = -0.05;
          host.renderer.remember(host.game);
          host.advanceReview(24);
          return row.map((q) => ({ id: q.id, lift: q.periscope?.lift, weapon: q.weaponId }));
        },
        // Capture the flag: carriers holding their flags. "first": the player
        // carries flag E in first person. "third": two Blue carriers and a Red
        // one a few metres in front of the player, and a fourth far off (`far` m).
        // Capture the flag: the player stands `distance` m from a flag's stand,
        // looking at it (`side` metres off the line from the stand to the map's centre).
        ctfLook: (id: string, distance = 12, side = 0, tilt = 0.05) => {
          const f = host.game.ctf?.flags.find((q) => q.id === id);
          if (!f) throw Error("No such flag");
          const dx = -f.home.x,
            dz = -f.home.z,
            l = Math.hypot(dx, dz) || 1,
            x = f.home.x + (dx / l) * distance - (dz / l) * side,
            z = f.home.z + (dz / l) * distance + (dx / l) * side;
          const heading = Math.atan2(f.home.x - x, -(f.home.z - z));
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = buttons.aim = false;
          host.preferredFirstPerson = true;
          host.game.commandOverride = (_, q) =>
            q.id === host.game.localPlayerId ? { ...idle(), firstPerson: true, yaw: heading, pitch: tilt } : { ...idle(), yaw: q.yaw };
          const p = host.game.localPlayer;
          Object.assign(p, {
            x,
            z,
            y: groundHeight(x, z, host.game.map),
            vx: 0,
            vz: 0,
            yaw: heading,
            pitch: tilt,
            protectedUntil: Infinity,
          });
          host.yaw = heading;
          host.pitch = tilt;
          host.renderer.remember(host.game);
          host.advanceReview(6);
          return { x, z, flag: f.home };
        },
        ctfCarry: (view: "first" | "third" = "third", far = 45, walk = false) => {
          if (!host.game.ctf) throw Error("Not a capture the flag match");
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = buttons.aim = false;
          host.preferredFirstPerson = true;
          const p = host.game.localPlayer,
            flag = (id: string) => host.game.ctf!.flags.find((f) => f.id === id)!;
          const carry = (q: Soldier, id: string) => {
            const f = flag(id);
            f.state = "carried";
            f.carrier = q.id;
            f.at = null;
          };
          for (const f of host.game.ctf.flags)
            if (f.state === "carried") {
              f.state = "home";
              f.carrier = null;
            }
          Object.assign(p, { protectedUntil: Infinity, vx: 0, vz: 0 });
          if (view === "first") {
            carry(p, "E");
            host.game.commandOverride = (_, q) =>
              q.id === p.id
                ? { ...idle(), firstPerson: true, yaw: host.yaw, pitch: host.pitch, z: walk ? -1 : 0 }
                : { ...idle(), yaw: q.yaw };
            host.renderer.remember(host.game);
            host.advanceReview(walk ? 30 : 12);
            return { carrying: "E", weapon: p.weaponId };
          }
          const blue = host.game.players.filter((q) => q.team === "blue" && q.id !== p.id && q.hp > 0).slice(0, 3),
            red = host.game.players.filter((q) => q.team === "red" && q.hp > 0).slice(0, 1);
          const row = [
            [blue[0], "D", -2.2, 6],
            [blue[1], "E", 0.4, 7.5],
            [red[0], "A", 2.6, 6.5],
            [blue[2], "F", 3, far],
          ] as const;
          const ids = new Set<number>();
          for (const [q, id, side, ahead] of row) {
            if (!q) continue;
            ids.add(q.id);
            const x = p.x + Math.sin(p.yaw) * ahead + Math.cos(p.yaw) * side,
              z = p.z - Math.cos(p.yaw) * ahead + Math.sin(p.yaw) * side;
            Object.assign(q, {
              x,
              z,
              y: groundHeight(x, z, host.game.map),
              vx: 0,
              vz: 0,
              hp: 100,
              yaw: p.yaw + (id === "E" ? Math.PI * 0.5 : id === "A" ? Math.PI * 1.2 : Math.PI * 0.8),
              pitch: 0,
              protectedUntil: Infinity,
              command: idle(),
              downed: undefined,
            });
            carry(q, id);
          }
          host.game.commandOverride = (_, q) =>
            q.id === p.id
              ? { ...idle(), firstPerson: true, yaw: host.yaw, pitch: host.pitch }
              : ids.has(q.id) && walk
                ? { ...idle(), yaw: q.yaw, z: -Math.cos(q.yaw), x: Math.sin(q.yaw) }
                : { ...idle(), yaw: q.yaw };
          host.renderer.remember(host.game);
          host.advanceReview(walk ? 20 : 6);
          return row.map(([q, id]) => ({ id: q?.id, flag: id }));
        },
        antiTank: (stage: "aim" | "fire" | "status", side: "german" | "british" = "german", range = 22) => {
          const p = host.game.localPlayer;
          host.reviewManual = true;
          host.keys.clear();
          host.preferredFirstPerson = true;
          if (stage === "aim") {
            p.team = side === "german" ? "red" : "blue";
            p.faction = side;
            equipLoadout(p, "antiTank");
          }
          const t = host.game.tanks.list.find((t) => t.team !== p.team && (stage === "status" || t.state !== "wreck"));
          if (!t) throw Error("No enemy tank in the field");
          if (stage === "status") return { weapon: p.weaponId, tank: t.name, hull: t.hp, state: t.state };
          if (stage === "aim") {
            const spot = toWorld(t, 1.2, -(tankRules.width / 2 + range));
            Object.assign(p, { ...spot, y: groundHeight(spot.x, spot.z, host.game.map), vx: 0, vz: 0, protectedUntil: Infinity });
          }
          p.yaw = Math.atan2(t.x - p.x, -(t.z - p.z));
          p.pitch = Math.atan2(t.y + 1.3 - (p.y + 1.65), Math.hypot(t.x - p.x, t.z - p.z));
          host.yaw = p.yaw;
          host.pitch = p.pitch;
          buttons.aim = true;
          p.command = { ...idle(), firstPerson: true, aim: true };
          if (stage === "fire") {
            p.nextShot = 0;
            p.ammo = Math.max(1, p.ammo);
            buttons.fire = true;
          }
          if (stage === "aim") host.renderer.remember(host.game);
          host.advanceReview(stage === "aim" ? 24 : 3);
          return { weapon: p.weaponId, tank: t.name, hull: t.hp, state: t.state };
        },
        // The trench mortar: set up behind Blue's line, laid on a few Red soldiers
        // in the next line ahead, then fire and watch the bomb in flight and land.
        mortar: (stage: "aim" | "fire" | "status" | "look" | "turn", range = 60) => {
          const p = host.game.localPlayer;
          host.reviewManual = true;
          host.keys.clear();
          host.preferredFirstPerson = true;
          if (stage === "aim") {
            host.game.commandOverride = () => idle();
            p.faction = factionFor(host.map, "blue");
            equipLoadout(p, "mortar");
            const spot = host.map.terrain?.firingPositions?.find((f) => f.team === "blue") ?? { x: -30, z: 0 };
            const heading = Math.atan2(host.map.spawn.red.x - spot.x, -(host.map.spawn.red.z - spot.z));
            for (let back = 2; back < 14; back += 0.5) {
              const x = spot.x - Math.sin(heading) * back,
                z = spot.z + Math.cos(heading) * back;
              Object.assign(p, {
                x,
                z,
                y: groundHeight(x, z, host.game.map),
                vx: 0,
                vz: 0,
                yaw: heading,
                pitch: 0.08,
                protectedUntil: Infinity,
              });
              if (placementFor(host.game, p, heading).valid) break;
            }
            host.yaw = p.yaw;
            host.pitch = p.pitch;
            p.command = { ...idle(), firstPerson: true, yaw: host.yaw, pitch: host.pitch };
            buttons.kitCommand = "deploy";
            host.advanceReview(1);
            host.advanceReview(emplacementRules.setupTicks + 1);
            buttons.pendingInteract = true;
            host.advanceReview(2);
            const gun = mountedGun(host.game, p);
            if (!gun?.mortar) throw Error("Mortar did not set up");
            gun.mortar.range = range;
            const aim = mortarAim(host.game, gun);
            host.game.players
              .filter((q) => q.team === "red")
              .slice(0, 3)
              .forEach((q, i) =>
                Object.assign(q, {
                  x: aim.x + (i - 1) * 1.6,
                  z: aim.z + (i % 2) * 1.2,
                  y: groundHeight(aim.x, aim.z, host.game.map),
                  vx: 0,
                  vz: 0,
                  hp: 100,
                  protectedUntil: 0,
                }),
              );
            host.renderer.remember(host.game);
            host.advanceReview(75);
          }
          if (stage === "turn") {
            host.yaw = p.yaw + 0.3;
            host.advanceReview(3);
          }
          if (stage === "look") {
            // Stand up and step round to look back at the laid tube.
            const own = host.game.emplacements.get(0);
            if (!own) throw Error("No mortar laid");
            buttons.pendingInteract = true;
            host.advanceReview(2);
            const x = own.at.x + Math.cos(own.baseYaw) * 1.9 + Math.sin(own.baseYaw) * 0.9,
              z = own.at.z + Math.sin(own.baseYaw) * 1.9 - Math.cos(own.baseYaw) * 0.9;
            Object.assign(p, { x, z, y: own.at.y, vx: 0, vz: 0, yaw: Math.atan2(own.at.x - x, -(own.at.z - z)), pitch: -0.42 });
            host.yaw = p.yaw;
            host.pitch = p.pitch;
            p.command = { ...idle(), firstPerson: true, yaw: host.yaw, pitch: host.pitch };
            host.renderer.remember(host.game);
            host.advanceReview(3);
            return { weapon: own.weaponId };
          }
          const gun = mountedGun(host.game, p);
          if (stage === "fire") {
            buttons.fire = true;
            host.advanceReview(1);
            buttons.fire = false;
            host.advanceReview(Math.round(flightTicks(gun?.mortar?.range ?? range) * 0.55));
          }
          return {
            weapon: gun?.weaponId,
            range: gun?.mortar?.range,
            bombs: gun?.ammo,
            spread: gun ? mortarSpread(gun) : undefined,
            flying: host.game.mortars.bombs.length,
            x: p.x,
            z: p.z,
          };
        },
        // Capture the flag: stand a few metres from Red's north stand, or carry Red's centre flag.
        ctf: (stage: "pickup" | "carry") => {
          const ctf = host.game.ctf;
          if (!ctf) throw Error("Not a capture-the-flag operation");
          host.reviewManual = true;
          host.keys.clear();
          host.preferredFirstPerson = false;
          const p = host.game.localPlayer,
            f = ctf.flags.find((f) => f.id === (stage === "pickup" ? "D" : "E"))!;
          const [x, z, tx, tz] = stage === "pickup" ? [f.home.x + 0.6, f.home.z + 5, f.home.x, f.home.z] : [-20.5, -12, -20.5, -30];
          if (stage === "carry") Object.assign(f, { state: "carried", carrier: 0, at: null });
          Object.assign(p, {
            x,
            z,
            y: groundHeight(x, z, host.game.map),
            vx: 0,
            vz: 0,
            yaw: Math.atan2(tx - x, -(tz - z)),
            pitch: -0.12,
            protectedUntil: Infinity,
          });
          host.yaw = p.yaw;
          host.pitch = p.pitch;
          p.command = { ...idle(), firstPerson: false };
          host.renderer.remember(host.game);
          host.advanceReview(2);
          return { flag: f.id, state: f.state, carrier: f.carrier };
        },
        // Debris: throw each kind a few metres in front of the player (first person,
        // nobody moving), then let it land, to check colours and litter.
        debris: (
          kinds: DebrisKind[] = ["earth", "chalk", "sand", "stone", "brick", "concrete", "wood", "leaf", "metal"],
          count = 12,
          distance = 4,
        ) => {
          host.reviewManual = true;
          host.keys.clear();
          buttons.triggerDown = buttons.fire = buttons.aim = false;
          host.preferredFirstPerson = true;
          host.game.commandOverride = (_, q) => ({ ...idle(), yaw: q.yaw });
          const p = host.game.localPlayer;
          Object.assign(p, { protectedUntil: Infinity });
          host.pitch = p.pitch = -0.35;
          host.yaw = p.yaw;
          const x = p.x + Math.sin(p.yaw) * distance,
            z = p.z - Math.cos(p.yaw) * distance;
          const result = host.renderer.reviewDebris({ x, y: groundHeight(x, z, host.game.map) + 1.2, z }, kinds, count);
          host.advanceReview(45);
          return { ...result, drawn: host.renderer.debrisDrawn };
        },
        // Mud on every soldier's legs (0..1), and the match light at a moment of
        // match time (the sun's climb, Ypres showers; undefined releases it).
        // Set the nearest timber to the player alight (src/timber-fire.ts) and
        // run the fire for `ticks`; reports the sites and the timber's state.
        fire: (ticks = 60, count = 1) => {
          host.reviewManual = true;
          const p = host.game.localPlayer,
            objects = host.game.map.destruction?.objects ?? {};
          const wood = Object.values(objects)
            .filter((o) => burnable(o.original) && o.stage < 2)
            .sort((a, b) => Math.hypot(a.original.x - p.x, a.original.z - p.z) - Math.hypot(b.original.x - p.x, b.original.z - p.z))
            .slice(0, count);
          igniteFromChange(
            host.game.fires,
            host.game.map,
            { kind: "flame", objects: wood.map((o) => ({ id: o.id, hp: o.hp, stage: o.stage })) } as never,
            host.game.tick,
          );
          host.advanceReview(ticks);
          return {
            fires: host.game.fires.list.map((f) => ({ ...f })),
            wood: wood.map((o) => ({ id: o.id, hp: o.hp, stage: o.stage, x: o.original.x, z: o.original.z, y: o.original.baseY ?? 0 })),
          };
        },
        mud: (level: number) => {
          host.reviewManual = true;
          host.renderer.reviewMud(level);
          host.advanceReview(2);
        },
        sun: (seconds?: number) => {
          host.reviewManual = true;
          host.renderer.reviewMatchLight(seconds);
          host.advanceReview(1);
          const sun = host.renderer.reviewMatchLight(seconds, true);
          host.advanceReview(1);
          return sun;
        },
        // Aircraft and rats (src/sky-life.ts) at a moment of match time.
        skyLife: (seconds: number) => {
          host.reviewManual = true;
          const placed = host.renderer.reviewSkyLife(seconds);
          host.advanceReview(2);
          return { ...placed, planes: aircraftAt(host.game.map, seconds), stats: host.renderer.skyLifeStats };
        },
        // Torn crowns: a pinpoint blast in each of the nearest crowned trees takes
        // them past crownThinAt but not to a snapped trunk, so they shed and thin.
        crowns: (count = 8, damage = 50) => {
          host.reviewManual = true;
          const p = host.game.localPlayer,
            pin = {
              ...artilleryExplosionProfile,
              damage: 0,
              structuralDamage: damage,
              structuralRadius: 0.05,
              craterRadius: 0,
              craterDepth: 0,
              terrainReach: 0,
            };
          const trees = Object.values(host.game.map.destruction?.objects ?? {})
            .filter((o) => crownLevel(o.original, o) === 2)
            .sort((a, b) => Math.hypot(a.original.x - p.x, a.original.z - p.z) - Math.hypot(b.original.x - p.x, b.original.z - p.z))
            .slice(0, count);
          for (const o of trees) {
            const b = o.original;
            host.game.explode(againstWall(b), -1, null, pin);
          }
          host.advanceReview(2);
          return trees.map((o) => ({
            id: o.id,
            x: o.original.x,
            z: o.original.z,
            h: o.original.h,
            hp: o.hp,
            crown: crownLevel(o.original, o),
          }));
        },
        // Visible shadow casters grouped by name, for shadow-budget checks.
        shadowCasters: (culled = false) => host.renderer.shadowCasters(culled),
        // Last frame's draw calls and triangles, for draw-budget checks.
        renderStats: () => {
          const st = host.renderer.app.stats as unknown as { drawCalls: { total: number; shadow: number }; frame: { triangles: number } };
          return { drawCalls: st.drawCalls.total, shadowDraws: st.drawCalls.shadow, triangles: st.frame.triangles };
        },
        // Hold the camera at eye, looking at target, for overviews (null releases it).
        aerial: (eye: { x: number; y: number; z: number } | null, target?: { x: number; y: number; z: number }) => {
          host.reviewManual = true;
          host.renderer.reviewCamera = eye && target ? { eye, target } : undefined;
          host.advanceReview(2);
          const weapon = host.renderer.app.root.findByName("first-person weapon and arms") as Entity | null;
          for (const component of weapon?.findComponents("render") ?? []) component.enabled = !eye;
        },
        // Land a field-gun shell on the ground at x, z (polish D4: spray, fading
        // scorch, rain filling the crater); returns the crater it cut.
        shell: (x: number, z: number, heavy: boolean | "grenade" = false) => {
          const at = { x, y: groundHeight(x, z, host.game.map) + 0.1, z },
            profile = heavy === "grenade" ? grenadeExplosionProfile : heavy ? ambientArtilleryExplosionProfile : artilleryExplosionProfile;
          host.game.explode(at, -1, null, profile);
          // The burst itself, as the renderer sees a real one.
          host.renderer.effect(
            heavy === "grenade"
              ? {
                  id: -1,
                  tick: host.game.tick,
                  type: "grenadeExplosion",
                  actor: -1,
                  grenade: 900000 + host.game.tick,
                  at,
                  radius: profile.radius,
                  hits: [],
                }
              : {
                  id: -1,
                  tick: host.game.tick,
                  type: "artilleryImpact",
                  actor: -1,
                  mission: -1,
                  shell: 900000 + host.game.tick,
                  at,
                  radius: profile.radius,
                  hits: [],
                  ...(heavy ? { ambient: true } : {}),
                },
          );
          host.advanceReview(2);
          return host.game.map.destruction?.craters.at(-1) ?? null;
        },
        // The battlefield's great moment (src/moments.ts), `seconds` from now.
        moment: (seconds = 0) => {
          if (host.game.moment) lightMoment(host.game, host.game.localPlayerId, host.game.localPlayer.team, seconds);
          return host.game.moment ?? null;
        },
        // Call one of the scenes between phases (src/phase-scenes.ts), with a squad stood at its last flag.
        scene: (plan = 1) => {
          const g = host.game,
            flags = g.map.offensive!.scenes![plan].flags,
            flag = g.sectors.findIndex((q) => q.id === flags.at(-1)),
            at = g.sectors[flag];
          const men = g.players.filter((p) => p.team === g.offensive!.attacker && p.hp > 0).slice(-6);
          men.forEach((p, i) => {
            p.x = at.x + (i % 3) * 1.6 - 1.6;
            p.z = at.z + 2 + Math.floor(i / 3) * 2;
            p.y = groundHeight(p.x, p.z, g.map);
            p.path = [];
          });
          at.owner = g.offensive!.attacker;
          const lane = g.offensive!.lanes?.find((l) => l.flags.includes(flag));
          callScene(g, g.offensive!, plan, flag, lane?.flags[lane.flags.indexOf(flag) + 1]);
          return g.offensive!.scene;
        },
        // Kit buildings' solid exterior wall panels (no window or door), to aim
        // blast() at; out is the side the street is on (+1/-1 along the thin axis).
        walls: (building?: string) =>
          host.game.map.boxes
            .filter(
              (b) =>
                b.architecture?.part === "wall" &&
                b.architecture.exterior !== undefined &&
                !b.architecture.opening &&
                !b.architecture.gableSlope &&
                !b.architecture.fragment &&
                (building === undefined || b.architecture.building === building) &&
                host.game.map.buildings?.some((q) => q.kit && q.id === b.architecture!.building),
            )
            .map((b) => ({
              id: b.id!,
              building: b.architecture!.building,
              level: b.architecture!.level,
              row: b.architecture!.wallRow,
              x: b.x,
              z: b.z,
              w: b.w,
              d: b.d,
              h: b.h,
              baseY: b.baseY ?? 0,
              out: b.architecture!.exterior!,
              stage: host.game.map.destruction?.objects[b.id!]?.stage,
            })),
        // A burst at a point in the air, such as against a house wall (round
        // blast holes, src/wall-holes.ts); returns the hole it broke, if any.
        blast: (x: number, y: number, z: number, kind: "grenade" | "shell" = "grenade") => {
          const at = { x, y, z },
            profile = kind === "grenade" ? grenadeExplosionProfile : artilleryExplosionProfile;
          const before = host.game.map.destruction?.revision ?? 0;
          host.game.explode(at, -1, null, profile);
          host.renderer.effect(
            kind === "grenade"
              ? {
                  id: -1,
                  tick: host.game.tick,
                  type: "grenadeExplosion",
                  actor: -1,
                  grenade: 900000 + host.game.tick,
                  at,
                  radius: profile.radius,
                  hits: [],
                }
              : {
                  id: -1,
                  tick: host.game.tick,
                  type: "artilleryImpact",
                  actor: -1,
                  mission: -1,
                  shell: 900000 + host.game.tick,
                  at,
                  radius: profile.radius,
                  hits: [],
                },
          );
          const breaks = host.game.events.flatMap((e) =>
            e.type === "destruction" && e.change.revision > before && e.change.breaks ? [e.change.breaks] : [],
          );
          host.advanceReview(2);
          return breaks;
        },
        // Trench lining (polish D3): set the panels within 1.6 m of x, z to a
        // damage stage, as shellfire would, to look at broken revetments.
        lining: (x: number, z: number, stage: 1 | 2 = 1) =>
          setStage((o) => o.lining && Math.hypot(o.original.x - x, o.original.z - z) < 1.6, { x, y: 0, z }, stage),
        // Any piece of scenery whose name begins with `id` (tools/model-compare.mjs).
        breakPieces: (id: string, stage: 1 | 2 = 1) => setStage((o) => o.id.startsWith(id), { x: 0, y: 0, z: 0 }, stage),
        // Kit collapse: knock out one wing's bearing walls of a kit building (by
        // id, or the first) with pinpoint blasts, so the rest of the wing leans
        // and falls; "step" advances that many ticks and reports what moved.
        collapse: (stage: "start" | "step" = "start", building?: string | number, wing?: string) => {
          if (stage === "step") {
            const ticks = Number(building ?? 1);
            host.advanceReview(ticks);
            return {
              tick: host.game.tick,
              failing: Object.keys(host.game.map.destruction?.failing ?? {}).length,
              view: host.renderer.kitCollapseStats,
            };
          }
          const target = host.game.map.buildings?.find((b) => b.kit && (building === undefined || b.id === building));
          if (!target?.kit) throw Error("No kit building on this operation");
          const kit = target.kit,
            chosen = kit.wings.find((w) => w.id === wing) ?? kit.wings[0];
          const others = new Set(kit.wings.filter((w) => w !== chosen).flatMap((w) => w.parts)),
            pin = {
              ...artilleryExplosionProfile,
              damage: 0,
              structuralDamage: 300,
              structuralRadius: 0.05,
              craterRadius: 0,
              craterDepth: 0,
              terrainReach: 0,
            };
          for (const id of chosen.bearing.filter((id) => !others.has(id) && !kit.survivors.includes(id))) {
            const o = host.game.map.destruction!.objects[id];
            if (!o || o.stage === 2) continue;
            const b = o.original;
            host.game.explode(againstWall(b), -1, null, pin);
          }
          const parts = chosen.parts.map((id) => host.game.map.destruction!.objects[id]?.original).filter((b) => !!b);
          const at = { x: parts.reduce((n, b) => n + b.x, 0) / parts.length, z: parts.reduce((n, b) => n + b.z, 0) / parts.length };
          return { building: target.id, wing: chosen.id, at, failing: Object.keys(host.game.map.destruction?.failing ?? {}).length };
        },
        // Blow `count` ground-floor outer walls (not bearing ones) out of a kit
        // building with pinpoint blasts, so daylight comes in (polish D8);
        // returns the building's centre and floor height to look from.
        breach: (building?: string, count = 3, stage: 1 | 2 = 2) => {
          host.reviewManual = true;
          const target = host.game.map.buildings?.find((b) => b.kit && (building === undefined || b.id === building));
          if (!target?.kit) throw Error("No kit building on this operation");
          const pin = {
            ...artilleryExplosionProfile,
            damage: 0,
            structuralDamage: stage === 2 ? 300 : 30,
            structuralRadius: 0.05,
            craterRadius: 0,
            craterDepth: 0,
            terrainReach: 0,
          };
          const walls = Object.values(host.game.map.destruction!.objects)
            .filter(
              (o) =>
                o.stage < stage &&
                o.original.architecture?.building === target.id &&
                o.original.architecture.part === "wall" &&
                o.original.architecture.exterior !== undefined &&
                o.original.architecture.level === 0 &&
                !o.original.architecture.bearing &&
                !target.kit!.wings.some((w) => w.bearing.includes(o.id)),
            )
            .slice(0, count);
          for (const o of walls) {
            const b = o.original;
            host.game.explode(againstWall(b), -1, null, pin);
          }
          host.advanceReview(45);
          return {
            building: target.id,
            relit: host.renderer.roomRelights,
            x: target.x,
            z: target.z,
            y: target.baseY,
            w: target.w,
            d: target.d,
            walls: walls.map((o) => ({ id: o.id, stage: o.stage, x: o.original.x, z: o.original.z })),
          };
        },
        survey: (firstPerson: boolean, detail?: string) => {
          const poses: Record<string, [number, number, number, number, number?]> = {
            training: [0, 66, 0, 47],
            trenches: [-10, -16, 8, -8],
            "night-raid": [-10, -16, 8, -8],
            "last-trench": [-45, 8, -33, 13],
            "st-eloi": [-19, 3, 0, 0],
            verdun: [-10, -18, 8, 0],
            souville: [-16, -14, 19, 12],
            "spring-offensive": [-30, -4, 0, 0],
            gallipoli: [-80, 0, -40, 8],
            village: [60, 2, 10, 0],
            sawmill: [-74, -4, 20, 6],
            railhead: [-20.5, -20.5, 4, 4],
            "fort-vaux": [-9, 9, 18, -3, 10.625],
          };
          const villageDetails: Record<string, [number, number, number, number]> = {
            street: [45, -4, 18, 14],
            "grand-place": [-54, -9, -92, 2],
            lane: [20, -41.5, -40, -41.5],
            nave: [29.5, 23, 29.5, 8],
          };
          // Fort Vaux: the roof, the galleries under it and the Cistern under those.
          const fortDetails: Record<string, [number, number, number, number, number]> = {};
          if (host.map.fort) {
            const {
              yard,
              yardPassage: { z },
              levels: { roof, gallery, cistern },
            } = host.map.fort;
            Object.assign(fortDetails, {
              roof: poses["fort-vaux"],
              dome: [-33, 6, -20, 0, roof],
              cistern: [-6.4, 5.6, 5, -3, cistern],
              "cistern-stair": [-18, -3.2, -10, -3.3, gallery],
              powder: [0, 25.5, 0, 16, cistern],
              barracks: [-35.4, 2, -23, -1, gallery],
              casemate: [34.5, 1, 23, -1, gallery],
              central: [-6.4, 5.6, 5, -3, gallery],
              yard: [-6, 19, 7, 18, gallery],
              "roof-stair": [-56, 3, -48, 6, gallery],
              "store-ramp": [-25, -18, -31, -13, gallery],
              "yard-west": [yard.x0 - 5.5, z, 0, z, gallery],
              "yard-east": [yard.x1 + 5.5, z, 0, z, gallery],
              "barracks-junction": [-29, 1.7, -29, 7.04, gallery],
              "service-junction": [-5.5, -16, 0, -15.5, gallery],
              "service-cistern": [0, -11.5, 0, -7, gallery],
              "cistern-court": [3.4, -3, 0, 7, gallery],
              "court-cistern": [2, 22, 0, 14, gallery],
            });
          }
          // Across the boundary wire behind Blue's spawn, and up Blue's front line to its trench block.
          // "no-mans-land" looks from the centre over a crater pond to Blue's wire belt.
          // Authored on the old 45 m layout; layoutOf carries them to Ypres's wider one.
          // The boundary views also step back over Ypres's rear (map.layoutRear), where the west wire now stands.
          const { widen: wideX, widened } = layoutOf(host.map),
            rearX = host.map.layoutRear ?? 0,
            trenchDetails: Record<string, [number, number, number, number]> = Object.fromEntries(
              Object.entries({
                "boundary-wire": [-76, 30, -84, 42],
                "trench-block": [-28, 70, -28, 88],
                "boundary-walk": [-76, 22, -92, 22],
                "no-mans-land": [-3, -25, -12, -17],
                "flooded-crater": [-12, 29, -7, 34],
              }).map(([k, [x, z, tx, tz]]) => {
                const back = k.startsWith("boundary-") ? rearX : 0;
                // Between the lines and in them they move with Ypres's bent front.
                const lie = (x: number, z: number) => (back ? wideX(x) - back : widened({ x, z }).x);
                return [k, [lie(x, z), z, lie(tx, tz), tz]];
              }),
            );
          // Along a rear trench to its first dugout, and in front of the first signboard.
          const dressed = host.map.backdrop && !!host.map.terrain?.trenchLines?.length,
            dugout = dressed ? dugouts(host.map)[0] : undefined,
            sign = dressed ? signboards(host.map)[0] : undefined;
          // From the trench floor behind a Blue firing step, east toward the parapet
          // and the low sun: the shadowed bank a Blue player looks at most.
          const step = host.map.terrain?.firingPositions?.find((f) => f.team === "blue" && Math.abs(f.z) < 12);
          if (step) trenchDetails["firing-step"] = [step.x - 2.6, step.z + 0.6, step.x + 40, step.z + 0.6];
          if (dugout) trenchDetails["trench-dugout"] = [dugout.x - dugout.rear * 1.2, dugout.z + 4.5, dugout.x, dugout.z];
          if (sign) trenchDetails["trench-sign"] = [sign.x + sign.facing * 1.6, sign.z + 1.6, sign.x, sign.z];
          // Zeppelin viewpoints carry the deck they stand on: [x, z, toward x, toward z, deck].
          const zeppelinDetails: Record<string, [number, number, number, number, number]> = {
            keel: [-47, -1, -20, -1, 0],
            station: [-35, 3, -25, -3, 0],
            gallery: [-48, 0, -30, 0, 5.1],
            "bomb-bay": [-8.5, -3.5, 3, 2, 0],
            top: [-50, -1.2, 0, 0, 12.75],
            "engine-car": [-25.5, 9.6, 40, 8.5, 0],
          };
          // Verdun: across the boundary wire behind Blue's spawn, and a walk out through it;
          // north out of the woods past the wire; west to the village, east to the fort's
          // ridge; and south along the continuing front.
          // Authored on the 208 m field; they step back with the west edge (verdunRear since PR 359).
          const verdunBack = host.map.playArea ? host.map.playArea.width / 2 - 104 : 0;
          const verdunDetails: Record<string, [number, number, number, number]> = {
            "boundary-wire": [-99 - verdunBack, 22, -108 - verdunBack, 32],
            "boundary-walk": [-100 - verdunBack, 6, -116 - verdunBack, 6],
            "dead-zone-woods": [-52, -57, -58, -96],
            "west-horizon": [-97, 30, -186, 46],
            "east-horizon": [97, -36, 222, -46],
            "south-front": [58, 56, 68, 140],
            // Through the woods to Chapitre Wood (B), across Thiaumont (C), and along Blue's front trench.
            woods: [-36, -53, -54, -36],
            relay: [-15, 5, 0, 0],
            "front-trench": [-67, -28, -67, -48],
            // Past a flooded shell scar to Blue's wire in front of its front line.
            "no-mans-land": [-46, -12, -58, -21],
          };
          if (host.map.id === "verdun") {
            if (trenchDetails["trench-dugout"]) verdunDetails["trench-dugout"] = trenchDetails["trench-dugout"];
            if (trenchDetails["trench-sign"]) verdunDetails["trench-sign"] = trenchDetails["trench-sign"];
          }
          // Gallipoli: up from the beach, across the Nek and Lone Pine, along Monash Valley and down from the summit.
          const gallipoliDetails: Record<string, [number, number, number, number]> = {
            beach: [-84, -24, -20, -30],
            "north-lane": [-70, -50, 10, -40],
            "south-lane": [-70, 40, 10, 42],
            monash: [-21, 30, -21, -20],
            nek: [-12, -42, 30, -42],
            "lone-pine": [-14, 42, 30, 42],
            summit: [70, -38, -60, 10],
            "pine-roofs": [13, 53, 15, 22],
            pier: [-82, 16, -120, -4],
          };
          // Sawmill Valley: from Blue's hide over the valley, across the mill bridge,
          // into Blue's blockhouse and its flag ring, along the stream and from the east knoll back west.
          const sawmillDetails: Record<string, [number, number, number, number]> = {
            perch: [-63, -69, -48, -55],
            hide: [-60, -71, -63, -66],
            nest: [-6, 5, 0, 0],
            inside: [-138, 2, -144, -1],
            steps: [-132, -10, -142, -4],
            floor: [-90, 5, -30, -5],
            logs: [-86, -8, -93, -14.4],
            bridge: [-14, 10, 10, -8],
            blockhouse: [-121, 6, -141, 0],
            stream: [22, -41, -4, 18],
            east: [111, 5, -30, -8],
            shed: [-129, 8, -140, 14],
            lane: [-74, -45, -40, -46],
            "east-hide": [66, 75, 60, 60],
          };
          // St Eloi: a home trench, a dugout, and craters from the lip and from the water.
          const craterDetails: Record<string, [number, number, number, number]> = {
            trench: [-65, -20, -65, 0],
            dugout: [-58, 5, -51, 3.5],
            lip: [-26, -21, -8, -34],
            bowl: [6, 3, -6, -3],
            line: [-62, -6, -40, -21],
          };
          const view = detail
            ? host.map.id === "sawmill"
              ? sawmillDetails[detail]
              : host.map.id === "st-eloi"
                ? craterDetails[detail]
                : host.map.fort
                  ? fortDetails[detail]
                  : host.map.sky
                    ? zeppelinDetails[detail]
                    : host.map.id === "village"
                      ? villageDetails[detail]
                      : host.map.id === "verdun"
                        ? verdunDetails[detail]
                        : host.map.id === "gallipoli"
                          ? gallipoliDetails[detail]
                          : trenchGround(host.map)
                            ? trenchDetails[detail]
                            : undefined
            : host.map.sky
              ? zeppelinDetails.keel
              : poses[host.map.id];
          if (!view) throw Error("Unknown review viewpoint");
          const [x, z, tx, tz] = view,
            p = host.game.localPlayer,
            deck = host.map.sky || host.map.fort ? view[4] : undefined;
          const floor = (x: number, z: number) =>
            deck === undefined ? groundHeight(x, z, host.game.map) : supportHeight(x, z, host.game.map, deck + 0.23, 0.45);
          const unclear = (x: number, z: number) =>
            deck === undefined
              ? blocked(x, z, 0.7, host.game.map)
              : Math.abs(floor(x, z) - deck) > 0.3 || bodyBlocked(x, z, floor(x, z), 0.6, host.game.map);
          let at = { x, z };
          for (const dx of [0, -2, 2, -4, 4])
            for (const dz of [0, -2, 2, -4, 4]) if (!unclear(x + dx, z + dz) && unclear(at.x, at.z)) at = { x: x + dx, z: z + dz };
          if (unclear(at.x, at.z)) throw Error("Review camera has no clear footing");
          host.game.respawn(p);
          Object.assign(p, {
            ...at,
            y: floor(at.x, at.z),
            yaw: Math.atan2(tx - at.x, -(tz - at.z)),
            pitch: -0.04,
            protectedUntil: Infinity,
          });
          host.yaw = p.yaw;
          host.pitch = p.pitch;
          host.preferredFirstPerson = firstPerson;
          p.command = { ...idle(), firstPerson };
          host.battlefield.reset(host.game);
          host.renderer.remember(host.game);
          host.renderer.draw(host.game, 1, 0, false);
          host.hud(performance.now());
          const weapon = host.renderer.app.root.findByName("first-person weapon and arms") as Entity | null;
          for (const component of weapon?.findComponents("render") ?? []) component.enabled = !detail;
          return { tick: host.game.tick, frames: host.reviewFrames };
        },
        // Gas shells: skip ahead and stand the player at a point looking at
        // another, masked or not, optionally beside a gas shell cloud.
        // With cloud.shells, the cloud is still a second out and arrives by shell.
        gas: (
          tick: number,
          x: number,
          z: number,
          tx: number,
          tz: number,
          mask: boolean,
          firstPerson = true,
          cloud?: { x: number; z: number; shells?: boolean },
          opts: { maskAge?: number; doff?: boolean; faces?: number } = {},
        ) => {
          host.reviewManual = true;
          host.game.tick = Math.max(host.game.tick, Math.round(tick));
          const p = host.game.localPlayer;
          host.game.respawn(p);
          Object.assign(p, {
            x,
            z,
            y: groundHeight(x, z, host.game.map),
            yaw: Math.atan2(tx - x, -(tz - z)),
            pitch: -0.04,
            protectedUntil: Infinity,
            vx: 0,
            vz: 0,
          });
          p.gasMask = mask ? { worn: !opts.doff, since: host.game.tick - (opts.maskAge ?? 60), from: opts.doff ? 1 : 0 } : null;
          // `faces` masked comrades standing in a row facing the camera, for close looks.
          const mates = host.game.players.filter((o) => o !== p && o.team === p.team);
          mates.slice(0, opts.faces ?? 0).forEach((s, i) => {
            const side = (i - (opts.faces! - 1) / 2) * 0.75,
              fx = Math.sin(p.yaw),
              fz = -Math.cos(p.yaw);
            const sx = x + fx * 2.2 + fz * -side,
              sz = z + fz * 2.2 - fx * -side;
            host.game.respawn(s);
            Object.assign(s, {
              x: sx,
              z: sz,
              y: groundHeight(sx, sz, host.game.map),
              yaw: p.yaw + Math.PI,
              pitch: 0,
              protectedUntil: Infinity,
              vx: 0,
              vz: 0,
              gasMask: { worn: true, since: host.game.tick - 60, from: 1 },
            });
            s.command = { ...idle() };
          });
          if (cloud)
            host.game.gas.clouds.push({
              id: ++host.game.gas.sequence,
              team: "red",
              actor: host.game.teamSize,
              x: cloud.x,
              z: cloud.z,
              heading: Math.PI / 2,
              ...(cloud.shells
                ? { landAt: host.game.tick + 30, endsAt: host.game.tick + 900, launched: 0, bursts: [] }
                : { landAt: host.game.tick - 150, endsAt: host.game.tick + 720 }),
            });
          host.yaw = p.yaw;
          host.pitch = p.pitch;
          host.preferredFirstPerson = firstPerson;
          p.command = { ...idle(), firstPerson };
          host.renderer.remember(host.game);
          host.renderer.draw(host.game, 1, 0, false);
          host.hud(performance.now());
          return { tick: host.game.tick, hp: p.hp, masked: masked(p, host.game.tick) };
        },
        // Field batteries: with `target`, Blue's tactical-map fire mission on that
        // point; then stand the player at (x, z) looking at (tx, ty, tz) and run on.
        // Field batteries: with `target`, a tactical-map fire mission on that point
        // (Blue's, or Red's with target.red); then stand the player at (x, z)
        // looking at (tx, ty, tz) and run on.
        battery: (
          x: number,
          z: number,
          tx: number,
          ty: number,
          tz: number,
          ticks: number,
          target?: { x: number; z: number; red?: boolean },
          firstPerson = true,
        ) => {
          host.reviewManual = true;
          const p = host.game.localPlayer;
          if (target) {
            const team = target.red ? "red" : "blue",
              caller = target.red ? host.game.players.find((q) => q.team === "red")! : p,
              side = target.red ? 1 : -1;
            host.game.respawn(caller);
            host.game.artillery.readyAt[team] = 0;
            host.game.artillery.missions = host.game.artillery.missions.filter((m) => m.team !== team);
            Object.assign(caller, {
              x: target.x + side * 40,
              z: target.z,
              y: groundHeight(target.x + side * 40, target.z, host.game.map),
              hp: 100,
            });
            // Autoplay has no human soldier; stand one in for the call only.
            const humans = host.game.humanPlayerIds as number[],
              stand = !humans.includes(caller.id);
            if (stand) humans.push(caller.id);
            const spot = { x: target.x, z: target.z, area: true },
              why = artilleryTargetReason(host.game, caller, spot),
              called = !why && requestArtillery(host.game, caller, spot);
            if (stand) humans.splice(humans.indexOf(caller.id), 1);
            if (!called) throw Error("Fire mission refused: " + why);
          }
          const y = groundHeight(x, z, host.game.map),
            eye = y + 1.6;
          Object.assign(p, {
            x,
            z,
            y,
            yaw: Math.atan2(tx - x, -(tz - z)),
            pitch: Math.atan2(ty - eye, Math.hypot(tx - x, tz - z)),
            protectedUntil: Infinity,
            vx: 0,
            vz: 0,
            hp: 100,
          });
          host.yaw = p.yaw;
          host.pitch = p.pitch;
          host.preferredFirstPerson = firstPerson;
          p.command = { ...idle(), firstPerson, yaw: host.yaw, pitch: host.pitch };
          const weapon = host.renderer.app.root.findByName("first-person weapon and arms") as Entity | null;
          for (const component of weapon?.findComponents("render") ?? []) component.enabled = false;
          host.renderer.remember(host.game);
          host.advanceReview(Math.round(ticks));
          return { tick: host.game.tick, ...host.renderer.batteries };
        },
        // The first vehicle of a kind in the field, whole or destroyed where it stands (tools/model-compare.mjs):
        // a tank's model, "car" or "motorcycle".
        stageVehicle: (kind: string, wreck: boolean) => {
          // A field gun: the first in the field, of whichever make is asked for.
          const make = Object.values(fieldGunSpecs).find((s) => s.model === kind),
            gun = make && [...host.game.emplacements.values()].find((e) => e.field);
          if (make && !gun) throw Error(`No field gun on this map`);
          if (make && gun) {
            gun.weaponId = make.name;
            gun.field!.model = make.model;
            if (wreck) gun.field!.downUntil = Infinity;
          }
          const { tanks, sidecars } = host.game,
            // No map fields the French tank: another stands in, under a new number so that it is built afresh.
            french = kind === "saint-chamond" && !tanks.list.some((t) => t.model === kind) && tanks.list[0];
          if (french) Object.assign(french, { model: kind, id: 9000 });
          const v = gun
            ? { x: gun.at.x, z: gun.at.z, yaw: gun.yaw, name: make!.name }
            : (tanks.list.find((t) => t.model === kind) ?? sidecars.list.find((b) => (b.solo ? "motorcycle" : "car") === kind));
          if (!v)
            throw Error(
              `No ${kind} in the field: ${tanks.list.map((t) => t.model).join(", ") || "no tanks"}, ${sidecars.list.length} cars`,
            );
          if (wreck && !gun)
            Object.assign(v, { state: "wreck", hp: 0, speed: 0, wreckedAt: host.game.tick }, "driver" in v ? { driver: undefined } : {});
          // No new car from the shed, which would clear this one away.
          if (wreck && "shed" in v) sidecars.due[v.shed] = Infinity;
          // What it is drawn with, as it stands now.
          const root = host.renderer.app.root.findByName(
            gun ? gun.weaponId : "model" in v ? `${v.name} tank` : kind === "car" ? "patrol car" : kind,
          ) as Entity | null;
          let triangles = 0;
          for (const part of (root?.findComponents("render") ?? []) as RenderComponent[])
            if (part.enabled && part.entity.enabled)
              for (const { mesh } of part.meshInstances) triangles += (mesh?.primitive[0].count ?? 0) / 3;
          return { x: v.x, z: v.z, yaw: v.yaw, triangles };
        },
        // README set pieces (tools/readme-media.mjs). Put a free camera at
        // (x, y, z) looking at (tx, ty, tz), heights in metres above the ground
        // under each point, then run the battle on `ticks`. With `follow`, x/z
        // and tx/tz are offsets from that soldier or the first live tank or
        // motorcycle of a side. The player stands idle and unseen; null hands the view back.
        // With follow.fixed, the anchor is where that was on the first call, so
        // a still camera can frame someone who then walks through the shot.
        film: (
          shot: {
            x: number;
            y: number;
            z: number;
            tx: number;
            ty: number;
            tz: number;
            fov?: number;
            follow?: { tank?: "blue" | "red"; sidecar?: "blue" | "red"; soldier?: number; fixed?: boolean };
          } | null,
          ticks = 0,
        ) => {
          if (!shot) {
            host.renderer.filmCamera = null;
            host.filmAnchor = null;
            return host.advanceReview(ticks);
          }
          if (!host.reviewManual) {
            host.reviewManual = true;
            host.keys.clear();
            buttons.triggerDown =
              buttons.fire =
              buttons.aim =
              buttons.reload =
              buttons.mantle =
              buttons.grenade =
              buttons.smoke =
              buttons.melee =
                false;
          }
          host.preferredFirstPerson = true;
          Object.assign(host.game.localPlayer, { protectedUntil: Infinity });
          const live = shot.follow?.tank
            ? host.game.tanks.list.find((t) => t.team === shot.follow!.tank && t.state !== "wreck")
            : shot.follow?.sidecar
              ? host.game.sidecars.list.find((b) => b.team === shot.follow!.sidecar && b.state !== "wreck")
              : shot.follow?.soldier !== undefined
                ? host.game.players[shot.follow.soldier]
                : undefined;
          if (shot.follow && !live && !host.filmAnchor) throw Error("Nothing to follow");
          const anchor = shot.follow?.fixed ? (host.filmAnchor ??= { x: live!.x, z: live!.z }) : live;
          const ox = anchor?.x ?? 0,
            oz = anchor?.z ?? 0,
            x = ox + shot.x,
            z = oz + shot.z,
            tx = ox + shot.tx,
            tz = oz + shot.tz;
          host.renderer.filmCamera = {
            x,
            y: groundHeight(x, z, host.game.map) + shot.y,
            z,
            tx,
            ty: groundHeight(tx, tz, host.game.map) + shot.ty,
            tz,
            fov: shot.fov ?? 60,
          };
          const result = host.advanceReview(Math.round(ticks));
          // Place the camera now: the next frame may render before the loop draws.
          host.renderer.draw(host.game, 1, 0, host.params.has("overview"));
          return { ...result, camera: host.renderer.filmCamera };
        },
        // Field guns on the map (src/field-guns.ts); manGun seats the local
        // soldier at one, laid at (yaw, pitch), and runs `ticks`. fireGun fires it.
        fieldGuns: () =>
          [...host.game.emplacements.values()]
            .filter((g) => g.field)
            .map((g) => ({
              owner: g.owner,
              at: g.at,
              baseYaw: g.baseYaw,
              yaw: g.yaw,
              pitch: g.pitch,
              team: g.team,
              weaponId: g.weaponId,
              operator: g.operator,
              field: g.field,
              reloadAt: g.reloadAt,
              ammo: g.ammo,
            })),
        manGun: (owner: number, look?: { yaw?: number; pitch?: number }, ticks = 10) => {
          if (!host.reviewManual) {
            host.reviewManual = true;
            host.keys.clear();
            buttons.triggerDown =
              buttons.fire =
              buttons.aim =
              buttons.reload =
              buttons.mantle =
              buttons.grenade =
              buttons.smoke =
              buttons.melee =
                false;
          }
          const gun = host.game.emplacements.get(owner);
          if (!gun?.field) throw Error("No field gun " + owner);
          const p = host.game.localPlayer,
            humans = host.game.humanPlayerIds as number[];
          if (!humans.includes(p.id)) humans.push(p.id);
          if (gun.operator !== undefined && gun.operator !== p.id) {
            const q = host.game.players[gun.operator];
            q.mountedGun = undefined;
          }
          Object.assign(p, gun.seat, { protectedUntil: Infinity, hp: 100, mountedGun: owner, team: p.team });
          gun.operator = p.id;
          gun.team = p.team;
          gun.yaw = look?.yaw ?? gun.yaw;
          gun.pitch = look?.pitch ?? gun.pitch;
          host.yaw = gun.yaw;
          host.pitch = gun.pitch;
          host.preferredFirstPerson = true;
          host.renderer.filmCamera = null;
          host.renderer.remember(host.game);
          return host.advanceReview(Math.round(ticks));
        },
        fireGun: (ticks = 6) => {
          buttons.fire = true;
          buttons.triggerDown = true;
          const r = host.advanceReview(1);
          buttons.triggerDown = false;
          buttons.fire = false;
          host.advanceReview(Math.max(0, ticks - 1));
          return r;
        },
        // The canvas as the next frame leaves it (no HUD), as a data URL.
        // Dress a soldier in the player's rank and earned kit (src/personal-kit.ts),
        // to film it on any model: every item up to `rank` unless `worn` names them. ribbons: service ribbon stripes.
        earnedKit: (soldier: number, rank: number, worn?: string[], ribbons: string[][] = []) => {
          const kit = { rank, worn: worn ?? kitUnlocks.filter((u) => u.rank <= rank).map((u) => u.id), ribbons };
          issueKit(soldier, kit);
          dress(soldier);
          return kit;
        },
        still: (type = "image/png", quality = 0.92) =>
          new Promise<string>((done) =>
            host.renderer.app.once("postrender", () => done(host.renderer.app.graphicsDevice.canvas.toDataURL(type, quality))),
          ),
        finish: () => host.recording?.stop(),
      },
    });
  // A scripted player at each page's controls, for whole rounds with nobody at the keys (tools/play-together.mjs).
  if (host.coopReview && host.params.get("coopReview") === "play") coopState.pilot = coopPilot();
  if (host.coopReview)
    Object.assign(window, {
      sectorCoopReview: () =>
        !host.started
          ? null
          : {
              seat: host.game.localPlayerId,
              round: coopState.client?.round,
              tick: host.game.tick,
              phase: host.game.phase,
              players: host.game.players.map(({ id, team, faction, x, z, yaw, hp, ammo, loadout, reloadAt }) => ({
                id,
                team,
                faction,
                x,
                z,
                yaw,
                hp,
                ammo,
                loadout,
                reloadAt,
              })),
              scores: host.game.scores,
              winner: host.game.winner,
              mission: host.game.mission && { stage: host.game.mission.stage, result: host.game.mission.result },
              humans: coopState.humans,
              cover: host.game.map.destruction!.revision,
              map: host.game.map.id,
              craters: host.game.map.destruction!.craters.length,
              // What is left of walls that broke in ways made ahead (src/wall-presets.ts).
              wallEdges: host.game.map.boxes.flatMap((b) => (b.architecture?.preset ? [b.id] : [])),
              cuts: Object.keys(host.game.map.destruction!.cuts).length,
              tanks: host.game.tanks.list.length,
              offensive: host.game.offensive?.phase,
              frames: host.reviewFrames,
              net: coopState.client?.connection(performance.now()),
              paused: host.paused,
              scoring: host.game.scoring,
              ctfFlags: host.game.ctf?.flags.length ?? 0,
              gestureHands: host.renderer.reviewGestureHands(),
              drill: coopState.drill?.state,
              coopVoicesPlayed: host.audio?.stats.byKind.voice ?? 0,
              rallies: coopState.rallies,
              marks: coopState.marks,
              salutes: coopState.salutes,
            },
    });
}
