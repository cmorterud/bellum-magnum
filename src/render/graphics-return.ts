import { installGraphicsReset } from "../engine/render/graphics-reset";
import { runSliced } from "../engine/sliced-work";
import type { Renderer } from "../rendering";
import { hangSkySteps } from "./sky-light";

/** What the battle does when the browser gives the graphics card back: the picture was black until then. */
export function readyForReturn(self: Renderer) {
  const device = self.app.graphicsDevice;
  installGraphicsReset(device);
  device.on("devicerestored", () => {
    self.quiet?.hurry();
    // The sky's light was drawn on the card and went with it, which left all shade dark.
    if (self.app.scene.envAtlas) void runSliced(hangSkySteps(self), { budgetMs: 8 });
  });
}
