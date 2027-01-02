// What the renderer reads from a match, and nothing more.
//
// The renderer draws a `RenderScene`: the match state below (soldiers,
// rounds, shells, vehicles, smoke, gas, objectives, the map) plus
// `RenderHooks`, the few game rules a picture depends on (which gun a man
// mans, which seat he rides, whether a bayonet lunge is on). The running
// `Game` satisfies it as it stands (its hooks come from src/render-hooks.ts),
// and so can any other host: a replay, a co-op client's copy, or another
// game's world drawn with these systems. It is the renderer's counterpart of
// src/ai/world.ts.
import type { BatteryPlan } from "../artillery-battery";
import type { Vec } from "../engine/vec";
import type { Emplacement, mountedGun } from "../emplacements";
import type { mortarAim } from "../mortar";
import type { rideOf } from "../sidecar";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import type { crewTank } from "../tanks";

export interface RenderHooks {
  /** The emplaced gun a soldier mans, if any. */
  mountedGun(p: Soldier): ReturnType<typeof mountedGun>;
  /** The tank a soldier crews, if any. */
  crewTank(p: Soldier): ReturnType<typeof crewTank>;
  /** The motorcycle seat a soldier rides, if any. */
  rideOf(p: Pick<Soldier, "id" | "sidecar">): ReturnType<typeof rideOf>;
  /** Whether a bayonet lunge would find a man now. */
  lunges(p: Soldier): boolean;
  /** Whether a point stands inside an objective's ring. */
  flagContains(point: Vec & { y: number }, s: Vec): boolean;
  /** Where a mortar laid this way lands, and whether that spot is refused. */
  mortarAim(gun: Emplacement): ReturnType<typeof mortarAim>;
  mortarTargetBlocked(at: Vec): boolean;
  /** The shots a field battery's plan has its guns fire, as of this tick. */
  batteryShots(plan: BatteryPlan): ReturnType<BatteryPlan["update"]>;
}

export type RenderScene = Pick<
  Game,
  | "players"
  | "horde"
  | "tick"
  | "phase"
  | "close"
  | "localPlayerId"
  | "localPlayer"
  | "humanPlayerIds"
  | "scoring"
  | "scores"
  | "scoreLimit"
  | "winner"
  | "map"
  | "standTo"
  | "projectiles"
  | "grenades"
  | "artillery"
  | "weaponDrops"
  | "tanks"
  | "sidecars"
  | "aidPosts"
  | "telephones"
  | "linesCut"
  | "stretchers"
  | "smokeClouds"
  | "gas"
  | "flares"
  | "gunners"
  | "mine"
  | "job"
  | "moment"
  | "mission"
  | "sections"
  | "flames"
  | "fires"
  | "emplacements"
  | "mortars"
  | "sectors"
  | "reports"
  | "lampsOut"
  | "ctf"
  | "rain"
  | "rainSince"
  | "hold"
  | "offensive"
  | "orders"
  | "flagJobs"
> & { readonly drawRules: RenderHooks };
