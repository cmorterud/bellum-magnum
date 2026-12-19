// A solo battle's simulation, run where the page isn't: in a worker
// (src/sim-worker/sim.worker.ts), or straight in a test. It builds the same
// Game the page would, steps it on the page's inputs and hands back what the
// page draws from (src/coop/client.ts applyCoopSnapshot).
import { botCommand } from "../bot-brain";
import { WorldCollision } from "../collision-world";
import { battleSnapshot } from "../coop/room";
import { localSoldierSnapshot } from "../coop/soldier-snapshot";
import type { MapDefinition } from "../map";
import { prepareNavigation } from "../navigation";
import type { Event } from "../sim-types";
import { Game } from "../simulation";
import { takeCommand, warmTankRoutes } from "../tanks";
import type { PageMessage, SimBattle, SimInput, SimResult } from "./protocol";

export class WorkerBattle {
  readonly game: Game;
  constructor(
    readonly battle: SimBattle,
    map: MapDefinition,
  ) {
    const b = battle;
    this.game = new Game(new WorldCollision(map), b.bots, b.durationTicks, b.seed, b.botSettings, {
      map,
      teamSize: b.teamSize,
      humanPlayerIds: b.humanPlayerIds,
      humanTeam: b.humanTeam,
      ambientArtillery: b.ambientArtillery,
      tanks: b.tanks,
      rain: b.rain,
      zeroHour: b.zeroHour,
      standTo: b.standTo,
      wounds: b.wounds,
    });
    this.game.selectLoadout(this.game.localPlayer, b.loadout);
    if (b.bots) {
      prepareNavigation(this.game.map);
      warmTankRoutes(this.game);
    }
  }

  /** The state the page starts its copy from. */
  snapshot() {
    return {
      snapshot: battleSnapshot(this.game, { setup: setupOf(this.battle), salutes: [], rallies: [], spots: [] }),
      local: localSoldierSnapshot(this.game.localPlayer),
    };
  }

  step(inputs: readonly SimInput[], now: () => number = () => performance.now()): SimResult {
    const g = this.game,
      start = now(),
      events: Event[][] = [];
    // The batch's ticks share one navigation rebuild budget, as on the page.
    g.navigationDeadline = start + this.battle.navigationMs;
    for (const input of inputs) {
      // Every input gets its tick's events, empty after the end, so the page's count of ticks in flight comes back to 0.
      if (g.phase !== "playing") {
        events.push([]);
        continue;
      }
      const { command: own, bot } = input,
        command =
          bot && g.localPlayer.hp > 0 ? { ...botCommand(g, g.localPlayer), firstPerson: own.firstPerson, redeploy: own.redeploy } : own;
      g.step(command);
      if (g.tick === 1 && this.battle.tank) takeCommand(g, g.localPlayer);
      events.push(g.events);
    }
    g.navigationDeadline = Infinity;
    return { events, ...this.snapshot(), ms: now() - start };
  }

  /** The page's changes to the battle between ticks. */
  apply(message: Exclude<PageMessage, { type: "start" | "step" }>) {
    const g = this.game;
    if (message.type === "loadout") g.selectLoadout(g.localPlayer, message.kit);
    else if (message.type === "shortenStandTo") {
      g.shortenStandTo(message.ticks);
      // The intro's star shell goes out with the stand to.
      for (const f of g.flares.flares) f.endsAt = Math.min(f.endsAt, g.standTo);
    } else g.flares.flares.push({ ...message.flare, id: ++g.flares.sequence });
  }
}

function setupOf(b: SimBattle) {
  return { map: b.map, mode: b.mode, tanks: b.tanks, rain: b.rain, side: b.humanTeam, difficulty: b.botSettings?.difficulty ?? "regular" };
}
