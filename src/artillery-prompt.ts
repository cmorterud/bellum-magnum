import { smokeShellRules } from "./shell-kinds";
import { artilleryRules, type FireMission } from "./artillery";
import { artillerySector } from "./artillery-sectors";
import { gasAgent } from "./gas";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { inputNames } from "./input-names";

// Telling the player when artillery is theirs to call, and what happened when
// they called it. Presentation only: everything here reads the simulation.

export interface ArtilleryReadiness {
  /** The map has a battery the player can call (not Fort Vaux or the airship). */
  offered: boolean;
  /** Ready to call now: off cooldown and no mission of the side's still firing. */
  ready: boolean;
  /** Whole seconds until the battery has reloaded. */
  readyIn: number;
}

export function artilleryReadiness(g: Game, p: Soldier): ArtilleryReadiness {
  const offered = g.map.artillery !== false && g.artillery.enabled !== false;
  const readyIn = Math.max(0, Math.ceil((g.artillery.readyAt[p.team] - g.tick) / 30));
  const busy = g.artillery.missions.some((m) => m.team === p.team) || g.gas.clouds.some((c) => c.team === p.team && g.tick < c.landAt);
  return { offered, ready: offered && readyIn === 0 && !busy, readyIn };
}

/** A banner across the middle of the screen: the battery is ready, or a strike is on its way. */
export interface ArtilleryBanner {
  tone: "ready" | "mission" | "ally";
  title: string;
  detail: string;
}

export const artilleryPromptRules = {
  /** How long the ready banner stays up. */
  readyMs: 4200,
  /** Never raise it again sooner than this, so respawning does not repeat it at once. */
  readyGapMs: 25_000,
};

/**
 * Watches for the battery becoming available to a living player and raises the
 * ready banner once each time. A player who is dead when it reloads hears it
 * when they deploy again.
 */
export class ArtilleryReadyWatch {
  private wasReady = false;
  private lastShown = -Infinity;
  until = 0;
  reset() {
    this.wasReady = false;
    this.lastShown = -Infinity;
    this.until = 0;
  }
  /** True on the frame the ready banner should go up. */
  update(g: Game, p: Soldier, now: number, quiet = false): boolean {
    const ready = g.phase === "playing" && p.hp > 0 && !p.downed && artilleryReadiness(g, p).ready;
    const rising = ready && !this.wasReady;
    this.wasReady = ready;
    if (!ready) this.until = 0;
    if (!rising || quiet || now - this.lastShown < artilleryPromptRules.readyGapMs) return false;
    this.lastShown = now;
    this.until = now + artilleryPromptRules.readyMs;
    return true;
  }
}

const secondsTo = (g: Game, tick: number) => Math.max(0, Math.ceil((tick - g.tick) / 30));

/**
 * The player's own strike in flight (high explosive or gas), or a teammate's
 * in co-op: where it is going and how long until it lands.
 */
export function strikeBanner(g: Game, p: Soldier): ArtilleryBanner | null {
  const mine = (actor: number) => actor === p.id;
  const sideMission =
    g.artillery.missions.find((m) => m.team === p.team && mine(m.actor)) ??
    g.artillery.missions.find((m) => m.team === p.team && humanActor(g, m.actor, p));
  if (sideMission) return missionBanner(g, p, sideMission);
  const cloud = g.gas.clouds.find((c) => c.team === p.team && g.tick < c.landAt && (mine(c.actor) || humanActor(g, c.actor, p)));
  if (cloud) {
    const sector = artillerySector(g.map, cloud).name,
      shells = gasAgent(g.map).shells;
    return mine(cloud.actor)
      ? { tone: "mission", title: `${shells} ON ${sector}`, detail: `Cloud in ${secondsTo(g, cloud.landAt)}s · keep your mask close` }
      : { tone: "ally", title: `TEAMMATE CALLED ${shells}`, detail: `Sector ${sector} · cloud in ${secondsTo(g, cloud.landAt)}s` };
  }
  return null;
}

function humanActor(g: Game, actor: number, p: Soldier) {
  if (actor === p.id) return false;
  return g.humanPlayerIds.includes(actor);
}

function missionBanner(g: Game, p: Soldier, m: FireMission): ArtilleryBanner {
  const sector = artillerySector(g.map, m.target).name;
  const landing = g.tick >= m.firstImpactAt;
  if (m.ranging)
    return m.actor === p.id
      ? {
          tone: "mission",
          title: `RANGING ROUND · ${sector}`,
          detail: landing
            ? "Watch where it falls, then correct or fire for effect"
            : `Lands in ${secondsTo(g, m.firstImpactAt)}s · watch for the burst`,
        }
      : { tone: "ally", title: "TEAMMATE RANGING THE GUNS", detail: `Sector ${sector}` };
  const what = m.shell === "shrapnel" ? "SHRAPNEL" : m.shell === "smoke" ? "SMOKE" : undefined;
  if (m.actor !== p.id)
    return {
      tone: "ally",
      title: what ? `TEAMMATE CALLED ${what}` : "TEAMMATE CALLED ARTILLERY",
      detail: `Sector ${sector} · ${landing ? "shells landing" : `first shell in ${secondsTo(g, m.firstImpactAt)}s`}`,
    };
  return landing
    ? {
        tone: "mission",
        title:
          m.shell === "shrapnel"
            ? `SHRAPNEL BURSTING OVER ${sector}`
            : m.shell === "smoke"
              ? `SMOKE SCREEN ON ${sector}`
              : `SHELLS LANDING ON ${sector}`,
        detail: `${artilleryRules.shellCount} rounds over about four seconds`,
      }
    : {
        tone: "mission",
        title: `${what ? `${what} ` : ""}FIRE MISSION · ${sector}`,
        detail:
          m.shell === "smoke"
            ? `First shell in ${secondsTo(g, m.firstImpactAt)}s · the screen lasts ${smokeShellRules.lifetime / 30}s`
            : `First shell in ${secondsTo(g, m.firstImpactAt)}s · keep clear of the sector`,
      };
}

export function readyBanner(glassesKey: string, mapKey: string, gas: boolean): ArtilleryBanner {
  return {
    tone: "ready",
    title: "ARTILLERY READY",
    detail: `${glassesKey} for field glasses · ${mapKey} for the map${gas ? ` · ${inputNames.pad?.call ?? "F"} for gas` : ""}`,
  };
}
