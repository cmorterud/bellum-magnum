// Basic training for a squad: the room runs the sergeant's course
// (src/basic-training.ts) and sends each recruit's page what to show him. The
// course's code comes when a room first needs it (loadDrill), as missions do.
import type { BasicTraining } from "../basic-training";
import { endBattle } from "../battle-close";
import { idle, type Command } from "../command";
import type { Event } from "../sim-types";
import type { Game } from "../simulation";
import type { DrillState } from "./drill-view";

let course: typeof import("../basic-training") | undefined;
export const loadDrill = async () => {
  course ??= await import("../basic-training");
};

const hundredths = (v: number) => Math.round(v * 100) / 100;

export class RoomDrill {
  readonly basic: BasicTraining;
  // Between whole ticks: what has happened so far, and what each recruit last asked for.
  private events: Event[] = [];
  private readonly commands = new Map<number, Command>();

  constructor(private readonly g: Game) {
    if (!course) throw Error("Basic training has not been loaded (loadDrill)");
    this.basic = new course.BasicTraining();
    this.basic.begin(g);
  }

  /** After each step of the room, before its events are sent. */
  step(commands: ReadonlyMap<number, Command>) {
    const { g, basic } = this;
    if (g.phase !== "playing") return;
    // The Enter key, which brings on the next wave elsewhere.
    for (const [id, c] of commands) if (c.callWave) basic.skip(g, id);
    this.events.push(...g.events);
    if (!Number.isInteger(g.tick)) return;
    const events = this.events;
    this.events = [];
    basic.observe(g, (id) => commands.get(id) ?? idle(), events);
    for (const { cue, to } of basic.sounds.splice(0)) g.emit({ type: "drill", cue, ...(to === undefined ? {} : { to }) });
    for (const r of basic.recruits) {
      if (!r.released) continue;
      r.released = false;
      g.emit({ type: "drill", cue: "placed", to: r.id, yaw: g.players[r.id].yaw });
    }
    if (!basic.done) return;
    g.winner = "blue";
    endBattle(g);
  }

  state(): DrillState {
    const { g, basic } = this;
    return {
      step: basic.beat.id,
      live: basic.live,
      glasses: basic.glasses,
      hud: [...basic.hud],
      beckonAt: basic.beckonAt,
      recruits: basic.recruits.map((r) => {
        const { actAge, progress, ...view } = basic.view(g, r),
          marker = basic.marker(g, r);
        return {
          id: r.id,
          view: { ...view, ...(progress === undefined ? {} : { progress: hundredths(progress) }), actSince: g.tick - actAge },
          // A marker may be a soldier or a tank: only where he is goes out.
          ...(marker ? { marker: { ...marker, at: { x: marker.at.x, z: marker.at.z, y: marker.at.y } } } : {}),
          ...(basic.done ? { report: r.report } : {}),
        };
      }),
    };
  }
}
