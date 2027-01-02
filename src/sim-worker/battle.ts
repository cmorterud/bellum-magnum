// A solo battle's simulation, run where the page isn't: in a worker
// (src/sim-worker/sim.worker.ts), or straight in a test. It builds the same
// Game the page would, steps it on the page's inputs and hands back what the
// page draws from (src/coop/client.ts applyCoopSnapshot).
import { autoWalk } from "../auto-walk";
import { skipClose } from "../battle-close";
import { skipScene } from "../phase-scenes";
import { botCommand } from "../bot-brain";
import { WorldCollision } from "../collision-world";
import { battleSnapshot } from "../coop/room";
import { localSoldierSnapshot, soldierSnapshot } from "../coop/soldier-snapshot";
import type { MapDefinition } from "../map";
import { playsItself } from "../missions/director";
import { friendCommand } from "../horde/men";
import { prepareNavigation } from "../navigation";
import type { Event } from "../sim-types";
import { Game } from "../simulation";
import { takeCommand, warmTankRoutes } from "../tanks";
import type { PageMessage, SimBattle, SimHalfTick, SimInput, SimResult } from "./protocol";

// Steeper, quicker or further than this in a tick, a climb, turn or step (a respawn) isn't carried on.
const carried = { climb: 0.3, turn: 0.3, step: 0.6 };

export class WorkerBattle {
  readonly game: Game;
  // Where each soldier stood before the last whole tick: x, y, z and yaw.
  private before = new Float64Array();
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
      greenSide: b.greenSide,
      noBotGasTicks: b.noBotGasTicks,
      ambientArtillery: b.ambientArtillery,
      tanks: b.tanks,
      rain: b.rain,
      zeroHour: b.zeroHour,
      scenes: b.scenes,
      lulls: b.lulls,
      presetWalls: b.presetWalls,
      standTo: b.standTo,
      missionFrom: b.missionFrom,
      wounds: b.wounds,
      stepTicks: b.stepTicks,
    });
    this.game.closingTicks = b.closingTicks ?? 0;
    this.game.selectMasteries(this.game.localPlayer, b.masteries);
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
      events: Event[][] = [],
      last = inputs.length - 1;
    let state: Pick<SimResult, "snapshot" | "half"> = {};
    // The batch's steps share one navigation rebuild budget, as on the page.
    g.navigationDeadline = start + this.battle.navigationMs;
    for (const [i, input] of inputs.entries()) {
      // Every input gets its step's events, empty after the end, so the page's count of steps in flight comes back to 0.
      if (g.phase === "ended") {
        events.push([]);
        continue;
      }
      const { command: own, bot, walks } = input,
        command =
          bot && g.localPlayer.hp > 0
            ? {
                ...(playsItself(g, g.localPlayer) ?? (g.horde ? friendCommand : botCommand)(g, g.localPlayer)),
                firstPerson: own.firstPerson,
                redeploy: own.redeploy,
              }
            : walks
              ? autoWalk(g, g.localPlayer, own)
              : own;
      if (g.tick + g.stepTicks === Math.ceil(g.tick + 0.25)) this.before = posesOf(g);
      g.screenTick = input.screen;
      g.step(command);
      if (g.tick === 1 && this.battle.tank) takeCommand(g, g.localPlayer);
      events.push(g.events);
      // The state goes out as it is posted, so a whole tick's half step may
      // move on what its snapshot holds: the page lays the half over it anyway.
      if (Number.isInteger(g.tick)) {
        if (i >= last - 1) state = { snapshot: this.snapshot().snapshot };
      } else if (i === last) state.half = this.halfTick(g.events);
    }
    // Over before the batch began: the state as it ended.
    if (!state.snapshot && !state.half) state = { snapshot: this.snapshot().snapshot };
    g.navigationDeadline = Infinity;
    return {
      events,
      tick: g.tick,
      ...state,
      local: localSoldierSnapshot(g.localPlayer),
      world: g.map.destruction!.revision,
      ms: now() - start,
    };
  }

  private halfTick(events: readonly Event[]): SimHalfTick {
    const g = this.game,
      touched = new Set([g.localPlayerId, ...g.halfStepped]);
    for (const e of events)
      for (const key of ["actor", "target", "killer"] as const) {
        const id = (e as { [key: string]: unknown })[key];
        if (typeof id === "number" && g.players[id]) touched.add(id);
      }
    const poses = posesOf(g),
      { before } = this;
    for (const p of g.players) {
      // A rider goes with his machine, which the page carries on itself.
      if (p.hp <= 0 || p.tank !== undefined || p.sidecar !== undefined || g.halfStepped.has(p.id)) continue;
      const at = p.id * 4,
        [x, y, z, yaw] = [0, 1, 2, 3].map((k) => poses[at + k] - before[at + k]),
        turn = Math.atan2(Math.sin(yaw), Math.cos(yaw));
      if (!(Math.hypot(x, z) < carried.step)) continue;
      poses[at] += x / 2;
      poses[at + 2] += z / 2;
      if (Math.abs(y) < carried.climb) poses[at + 1] += y / 2;
      if (Math.abs(turn) < carried.turn) poses[at + 3] += turn / 2;
    }
    return {
      tick: g.tick,
      projectiles: g.projectiles,
      grenades: g.grenades,
      soldiers: [...touched].map((id) => soldierSnapshot(g.players[id], g.tick)),
      poses,
    };
  }

  /** The page's changes to the battle between ticks. */
  apply(message: Exclude<PageMessage, { type: "prepare" | "survey" | "start" | "step" }>) {
    const g = this.game;
    if (message.type === "loadout") {
      g.selectMasteries(g.localPlayer, message.masteries);
      g.selectLoadout(g.localPlayer, message.kit);
    } else if (message.type === "shortenStandTo") {
      g.shortenStandTo(message.ticks);
      // The intro's star shell goes out with the stand to.
      if (g.standTo) for (const f of g.flares.flares) f.endsAt = Math.min(f.endsAt, g.standTo);
    } else if (message.type === "skipScene") skipScene(g);
    else if (message.type === "skipClose") skipClose(g);
    else g.flares.flares.push({ ...message.flare, id: ++g.flares.sequence });
  }
}

function posesOf(g: Game) {
  const poses = new Float64Array(g.players.length * 4);
  for (const p of g.players) poses.set([p.x, p.y, p.z, p.yaw], p.id * 4);
  return poses;
}

function setupOf(b: SimBattle) {
  return { map: b.map, mode: b.mode, tanks: b.tanks, rain: b.rain, side: b.humanTeam, difficulty: b.botSettings?.difficulty ?? "regular" };
}
