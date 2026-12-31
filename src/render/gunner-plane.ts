// The aeroplane a player's score buys (src/gunner-turn.ts), fetched and built a piece a frame once he has
// part of the price: nobody else downloads her, and nothing is made in the frame he takes his seat.
import type { Work } from "../engine/sliced-work";
import { gunnerOffered } from "../gunner-turn";
import type { Renderer } from "../rendering";
import type { RenderScene } from "./scene";
import { valourOf, valourRules } from "../valour";
import { planePaint, warmPaint, type PlanePaint } from "./plane-paint";
import { fetchVehicle } from "./vehicle-models";
import type * as pc from "playcanvas";

/** Her paint, and how far she has come, for each renderer. */
const making = new WeakMap<Renderer, { paint?: PlanePaint; asked?: boolean; work?: Work }>();
const makingOf = (self: Renderer) => {
  let made = making.get(self);
  if (!made) making.set(self, (made = {}));
  return made;
};
export const paintOf = (self: Renderer) => (makingOf(self).paint ??= planePaint());
/** Another battlefield: she went with the last. */
export function dropGunnerPlane(self: Renderer) {
  self.eyePlane?.destroy();
  self.eyePlane = undefined;
  const made = makingOf(self);
  made.asked = false;
  made.work = undefined;
}

/** This share of the price in hand, she is made ready. */
const readyAt = 0.3;

/** Each frame: what is still to be done for her. */
export function readyGunnerPlane(self: Renderer, g: RenderScene) {
  if (self.eyePlane?.built || g.mission || !self.app.graphicsDevice || !gunnerOffered(self.map)) return;
  const p = g.players[self.localPlayerId];
  if (!p || (!p.aloft && valourOf(p) < valourRules.cost * readyAt)) return;
  const map = self.map;
  const made = makingOf(self);
  if (!made.asked) {
    made.asked = true;
    Promise.all([import("./eye-plane"), fetchVehicle("bristol")]).then(
      ([kit]) => {
        if (self.map !== map || self.eyePlane) return;
        self.eyePlane = new kit.EyePlaneView(self.app, self.mapRoot, paintOf(self));
        made.work = self.eyePlane.build();
      },
      // Out of reach just now: asked for again with the next battle. Till then he has the gun without her.
      () => undefined,
    );
  }
  const { work } = made;
  if (work && self.spare.give("aeroplane", 2, () => work.next().done)) made.work = undefined;
}
/** Her paint in the warm-up's drawing. Returns what takes it away. */
export const warmGunnerPlane = (self: Renderer, at: pc.Vec3) =>
  gunnerOffered(self.map) ? warmPaint(self.app, paintOf(self), at) : () => {};
