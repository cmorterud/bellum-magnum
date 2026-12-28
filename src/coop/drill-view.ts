// Basic training as a squad's page has it: what the room (src/coop/drill.ts)
// sends of the course, read the way a page alone reads its own director.
import type { BasicBeat, BasicHudPart } from "../basic-beat";
import type { BasicReport } from "../basic-recruit";
import type { BasicTraining, BasicView } from "../basic-training";
import type { Game } from "../simulation";

type Marker = NonNullable<ReturnType<NonNullable<BasicBeat["marker"]>>>;
/** What one recruit's page shows. actSince: the tick this part opened. */
export type RecruitState = {
  id: number;
  view: Omit<BasicView, "actAge"> & { actSince: number };
  marker?: Marker;
  /** Once the course is over. */
  report?: BasicReport;
};
/** The course as every page is sent it (Snapshot.drill). */
export type DrillState = {
  step: string;
  /** The last assault is on: the enemy shoots back. */
  live: boolean;
  glasses: boolean;
  hud: BasicHudPart[];
  /** The sergeant's last beckon. */
  beckonAt: number;
  recruits: RecruitState[];
};

/** The course as a page of the squad has it, in the shape a page alone reads it from its own director. */
export class SquadCourse {
  constructor(
    readonly state: DrillState,
    private readonly seat: number,
  ) {}
  private get own() {
    return this.state.recruits.find((r) => r.id === this.seat);
  }
  get done() {
    return !this.own || !!this.own.report;
  }
  get live() {
    return this.state.live;
  }
  get glasses() {
    return this.state.glasses;
  }
  get beckonAt() {
    return this.state.beckonAt;
  }
  get report() {
    return this.own?.report;
  }
  get hud(): ReadonlySet<BasicHudPart> {
    return new Set(this.state.hud);
  }
  view(g: Pick<Game, "tick">): BasicView {
    const { actSince, ...view } = this.own!.view;
    return { ...view, actAge: g.tick - actSince };
  }
  marker(_g?: Game) {
    return this.own?.marker;
  }
}
/** What the page's parts read of Basic training, whoever runs it. */
export type ShownCourse = Pick<BasicTraining, "done" | "live" | "glasses" | "beckonAt" | "marker"> & {
  readonly hud: ReadonlySet<BasicHudPart>;
  view(g: Game): BasicView;
};
