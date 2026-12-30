import type * as pc from "playcanvas";

/**
 * What to give `scene.skyboxRotation` so that the sky turns by `world`. The engine turns the eye's
 * line by it and looks that up in the sky, so the sky itself goes the other way: with the turn given
 * as it is, the painted sun sank while the real one rose, and a pitching airship had two of them
 * (Cody, 2026-12-29).
 */
export const skyTurn = (world: pc.Quat, to: pc.Quat): pc.Quat => to.copy(world).invert();
