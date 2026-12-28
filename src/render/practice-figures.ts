import * as pc from "playcanvas";
import { figureLean } from "../figure-target";
import { groundHeight } from "../map";
import type { Renderer } from "../rendering";
import type { Soldier } from "../sim-types";

/**
 * The camp's pop-up plywood figures, one for each stand-in soldier (src/figure-target.ts).
 * Their art comes with the camp's own kit (training-kit.ts).
 */
export function drawFigureTarget(self: Renderer, p: Soldier, tick: number) {
  const friend = !!p.figureTarget!.friend;
  let figure = self.figureTargets.get(p.id);
  if (figure && figure.friend !== friend) {
    figure.root.destroy();
    figure = undefined;
  }
  if (!figure) {
    if (!self.practiceFigure) return;
    const root = new pc.Entity("pop-up figure"),
      board = new pc.Entity("figure hinge");
    board.setLocalPosition(0, 0.08, 0);
    root.addChild(board);
    self.practiceFigure(friend, root, board);
    self.app.root.addChild(root);
    figure = { root, board, friend };
    self.figureTargets.set(p.id, figure);
  }
  const { up, at } = p.figureTarget!;
  figure.root.setLocalScale(pc.Vec3.ONE);
  // He may stand on something: the gun pit's step, a plank.
  figure.root.setPosition(p.x, Math.max(p.y, groundHeight(p.x, p.z, self.map)), p.z);
  figure.root.setEulerAngles(0, -p.yaw * pc.math.RAD_TO_DEG, 0);
  // Falls away from the shooter, onto its back.
  figure.board.setLocalEulerAngles(figureLean(up, tick - at) * pc.math.RAD_TO_DEG, 0, 0);
}

/** Puts away the range furniture of a soldier who is no longer standing in for any. */
export function hidePracticeTargets(self: Renderer, p: Soldier) {
  if (!p.strawDummy) self.strawDummies.get(p.id)?.root.setLocalScale(pc.Vec3.ZERO);
  if (!p.figureTarget) self.figureTargets.get(p.id)?.root.setLocalScale(pc.Vec3.ZERO);
}
