import * as pc from "playcanvas";
import { figureLean, figureParts } from "../figure-target";
import { groundHeight } from "../map";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";

/** Basic training's pop-up plywood figures, one for each stand-in soldier (src/figure-target.ts). */
export function drawFigureTarget(self: Renderer, p: Soldier, tick: number) {
  let figure = self.figureTargets.get(p.id);
  if (!figure) {
    const root = new pc.Entity("pop-up figure"),
      board = new pc.Entity("figure hinge");
    board.setLocalPosition(0, 0.08, 0);
    root.addChild(board);
    for (const part of figureParts()) {
      const e = new pc.Entity(part.name);
      e.addComponent("render", { type: part.shape, material: self.material(part.tint), castShadows: true, receiveShadows: true });
      e.setLocalScale(...part.size);
      if (part.disc) e.setLocalEulerAngles(90, 0, 0);
      const [x, y, z] = part.at;
      e.setLocalPosition(x, part.fixed ? y : y - 0.08, z);
      (part.fixed ? root : board).addChild(e);
    }
    self.app.root.addChild(root);
    figure = { root, board };
    self.figureTargets.set(p.id, figure);
  }
  const { up, at } = p.figureTarget!;
  figure.root.setLocalScale(pc.Vec3.ONE);
  figure.root.setPosition(p.x, groundHeight(p.x, p.z, self.map), p.z);
  figure.root.setEulerAngles(0, -p.yaw * pc.math.RAD_TO_DEG, 0);
  // Falls away from the shooter, onto its back.
  figure.board.setLocalEulerAngles(figureLean(up, tick - at) * pc.math.RAD_TO_DEG, 0, 0);
}

/** Puts away the range furniture of a soldier who is no longer standing in for any. */
export function hidePracticeTargets(self: Renderer, p: Soldier) {
  if (!p.strawDummy) self.strawDummies.get(p.id)?.root.setLocalScale(pc.Vec3.ZERO);
  if (!p.figureTarget) self.figureTargets.get(p.id)?.root.setLocalScale(pc.Vec3.ZERO);
}
