import { smokeShellRules } from "./shell-kinds";
import { artilleryRules, type FireMission } from "./artillery";
import { artillerySector } from "./artillery-sectors";
import { gasAgent } from "./gas";
import { dist } from "./engine/vec";
import { clickName } from "./input-names";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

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
  tone: "ready" | "mission" | "ally" | "danger";
  title: string;
  detail: string;
  /** The key that answers it, drawn as a key beside the words. */
  key?: string;
  /** Stands over the news of the battle, not in its turn below it. */
  first?: boolean;
  /** Danger: which way the shell fell, turned right from where he looks (radians). */
  bearing?: number;
}

export const artilleryPromptRules = {
  /** How long the ready banner stays up. */
  readyMs: 8000,
  /** For someone new, who has never called it. */
  newcomerMs: 20_000,
  /** Still not called this long after the banner went up: it comes back once, without the bell. */
  remindMs: 22_000,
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
  private remindAt = Infinity;
  until = 0;
  reset() {
    this.wasReady = false;
    this.lastShown = -Infinity;
    this.answer();
  }
  /** He has his glasses or the map up: he knows. */
  answer() {
    this.until = 0;
    this.remindAt = Infinity;
  }
  /** True on the frame the ready banner should go up with its bell. While `quiet` it waits, and goes up afterwards. */
  update(g: Game, p: Soldier, now: number, quiet = false, learning = false): boolean {
    const r = artilleryPromptRules;
    const ready = !quiet && g.phase === "playing" && p.hp > 0 && !p.downed && artilleryReadiness(g, p).ready;
    const rising = ready && !this.wasReady;
    this.wasReady = ready;
    if (!ready) this.answer();
    if (ready && now >= this.remindAt) {
      this.until = now + r.readyMs;
      this.remindAt = Infinity;
    }
    if (!rising || now - this.lastShown < r.readyGapMs) return false;
    this.lastShown = now;
    this.until = now + (learning ? r.newcomerMs : r.readyMs);
    this.remindAt = now + (learning ? r.newcomerMs : 0) + r.remindMs;
    return true;
  }
}

const secondsTo = (g: Game, tick: number) => Math.max(0, Math.ceil((tick - g.tick) / 30));

/**
 * The player's own strike in flight (high explosive or gas), or one a teammate
 * or his side's bots called: where it is going and how long until it lands.
 */
export function strikeBanner(g: Game, p: Soldier): ArtilleryBanner | null {
  const mine = (actor: number) => actor === p.id;
  const sideMission =
    g.artillery.missions.find((m) => m.team === p.team && mine(m.actor)) ??
    g.artillery.missions.find((m) => m.team === p.team && m.actor >= 0);
  if (sideMission) return missionBanner(g, p, sideMission);
  const cloud = g.gas.clouds.find((c) => c.team === p.team && g.tick < c.landAt && c.actor >= 0);
  if (cloud) {
    const sector = artillerySector(g.map, cloud).name,
      shells = gasAgent(g.map).shells;
    return mine(cloud.actor)
      ? { tone: "mission", title: `${shells} ON ${sector}`, detail: `Gas in ${secondsTo(g, cloud.landAt)}s · keep your mask ready` }
      : { tone: "ally", title: `${caller(g, cloud.actor)} ${shells}`, detail: `Square ${sector} · gas in ${secondsTo(g, cloud.landAt)}s` };
  }
  return null;
}

// Who called it: another player, or the side's own bots (src/bot-guns.ts).
const caller = (g: Game, actor: number) => (g.humanPlayerIds.includes(actor) ? "TEAMMATE CALLED" : "YOUR SIDE CALLED");

function missionBanner(g: Game, p: Soldier, m: FireMission): ArtilleryBanner {
  const sector = artillerySector(g.map, m.target).name;
  const landing = g.tick >= m.firstImpactAt;
  const smoke = m.shell === "smoke";
  if (m.actor !== p.id)
    return {
      tone: "ally",
      title: `${caller(g, m.actor)} ${smoke ? "SMOKE" : "ARTILLERY"}`,
      detail: `Square ${sector} · ${landing ? "shells landing" : `first shell in ${secondsTo(g, m.firstImpactAt)}s`}`,
    };
  return landing
    ? {
        tone: "mission",
        title: `${smoke ? "SMOKE" : "SHELLS"} LANDING ON ${sector}`,
        detail: `${artilleryRules.shellCount} shells in ${artilleryRules.barrageDuration / 30} seconds`,
      }
    : {
        tone: "mission",
        title: `${smoke ? "SMOKE" : "SHELLS"} COMING · ${sector}`,
        detail: `First shell in ${secondsTo(g, m.firstImpactAt)}s · ${smoke ? `smoke lasts ${smokeShellRules.lifetime / 30}s` : "stay away"}`,
      };
}

/** `onMap`: in a tank or a car there are no glasses to raise, and the map calls it. */
export function readyBanner(key: string, onMap = false): ArtilleryBanner {
  return {
    tone: "ready",
    title: "CALL ARTILLERY",
    detail: `${onMap ? "OPEN THE MAP, PICK A SPOT" : "RAISE YOUR GLASSES, AIM"}, ${clickName()}`,
    key,
  };
}

/**
 * The first shell of a strike has landed and he is inside its circle: seven
 * more are coming. Only a strike that can hurt him: the enemy's, or his own.
 */
export function dangerBanner(g: Game, p: Soldier, proneKey: string): ArtilleryBanner | null {
  if (p.hp <= 0 || p.tank !== undefined) return null;
  const m = g.artillery.missions.find(
    (m) =>
      !m.shell &&
      (m.team !== p.team || m.actor === p.id) &&
      g.tick >= m.firstImpactAt &&
      g.tick <= m.firstImpactAt + artilleryRules.barrageDuration &&
      dist(p, m.target) < m.dangerRadius,
  );
  if (!m) return null;
  const first = m.impacts[0];
  return {
    tone: "danger",
    title: "SHELLS · GET DOWN",
    detail: p.prone ? "STAY FLAT" : `${proneKey} TO LIE FLAT, OR RUN`,
    bearing: Math.atan2(first.x - p.x, p.z - first.z) - p.yaw,
  };
}
