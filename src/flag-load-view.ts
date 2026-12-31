// What is carried for a flag (src/flag-loads.ts), drawn: a crate of
// explosives and a case of maps, where they lie or held before the body in
// both hands. Presentation only.
import * as pc from "playcanvas";
import { flagLoad, isLoad } from "./flag-job-state";
import type { RenderScene } from "./render/scene";
import type { Renderer } from "./rendering";
import { firstPersonView } from "./player-view";

/** Where the hands hold it, in the upper body's frame and in the view's: left, then right. */
export const loadGrip = {
  body: [new pc.Vec3(-0.27, 0.02, -0.36), new pc.Vec3(0.27, 0.02, -0.36)],
  view: [new pc.Vec3(-0.27, -0.42, -0.72), new pc.Vec3(0.27, -0.42, -0.72)],
  shoulders: [new pc.Vec3(-0.3, -0.62, -0.1), new pc.Vec3(0.3, -0.62, -0.1)],
} as const;
// Its middle between the hands, a little below them in his own view.
const held = { body: new pc.Vec3(0, -0.02, -0.38), view: new pc.Vec3(0, -0.5, -0.74) };

export class FlagLoadView {
  private models = new Map<number, pc.Entity>();
  private mine?: pc.Entity;
  constructor(private renderer: Renderer) {}

  private model(kind: "maps" | "kiln") {
    const r = this.renderer,
      e = new pc.Entity(`flag load ${kind}`);
    r.app.root.addChild(e);
    const part = (name: string, y: number, w: number, h: number, d: number, tint: string, x = 0) =>
      r.cube(name, x, y, 0, w, h, d, tint, kind === "kiln", e);
    if (kind === "kiln") {
      part("explosives crate", 0, 0.5, 0.3, 0.32, "#7a6038");
      part("explosives crate band", 0.03, 0.515, 0.06, 0.335, "#a8342a");
      part("explosives crate lid", 0.16, 0.53, 0.03, 0.35, "#5c4727");
    } else {
      part("map case", 0, 0.5, 0.32, 0.12, "#6b4426");
      part("map case strap", 0, 0.05, 0.335, 0.135, "#d8c08a", -0.14);
      part("map case strap", 0, 0.05, 0.335, 0.135, "#d8c08a", 0.14);
    }
    return e;
  }

  draw(g: RenderScene, overview: boolean) {
    this.mine = undefined;
    const jobs = g.flagJobs?.jobs;
    if (!jobs) {
      for (const e of this.models.values()) e.destroy();
      this.models.clear();
      return;
    }
    jobs.forEach((j, n) => {
      if (!isLoad(j)) return;
      const load = j.done ? undefined : j.load;
      let e = this.models.get(n);
      if (!load) {
        if (e) e.enabled = false;
        return;
      }
      if (!e) this.models.set(n, (e = this.model(j.kind)));
      e.enabled = true;
      if (load.by === undefined) {
        e.setPosition(load.at.x, load.at.y + 0.16, load.at.z);
        e.setEulerAngles(0, (n * 47) % 90, 0);
        return;
      }
      const own = load.by === g.localPlayerId && firstPersonView(g.players[load.by]) && !overview;
      const frame = own ? undefined : this.renderer.flagStaffFrame(load.by);
      if (own) this.mine = e;
      e.enabled = !!frame;
      if (frame) place(e, frame, held.body);
    });
  }
  /** The player's own, once his view is laid. */
  placeView(frame: pc.Mat4 | undefined, bob?: readonly [number, number]) {
    if (!this.mine || !frame) return;
    this.mine.enabled = true;
    place(this.mine, frame, bob ? new pc.Vec3(held.view.x + bob[0], held.view.y + bob[1], held.view.z) : held.view);
  }
}
const views = new WeakMap<Renderer, FlagLoadView>();
export function flagLoads(renderer: Renderer) {
  let view = views.get(renderer);
  if (!view) views.set(renderer, (view = new FlagLoadView(renderer)));
  return view;
}
function place(e: pc.Entity, frame: pc.Mat4, at: pc.Vec3) {
  e.setPosition(frame.transformPoint(at));
  e.setRotation(new pc.Quat().setFromMat4(frame));
}
/** Whether what he holds in both hands is such a load, not a flag. */
export const holdsLoad = (g: Pick<RenderScene, "flagJobs"> | undefined, id: number) => !!g && !!flagLoad(g, { id });
