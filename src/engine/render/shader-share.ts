import * as pc from "playcanvas";

export const shaderShareRules = {
  /** Work on new shaders in one frame behind the loading cover, ms. */
  frameMs: 30,
};

type Ask = pc.MeshInstance["getShaderInstance"];
// The engine leaves out a draw whose shader failed.
const undrawn = { shader: { failed: true } } as unknown as ReturnType<Ask>;

/**
 * Spreads the work of writing new shaders over several frames. A frame that
 * asks for a hundred at once writes them all before it ends (0.6 s on the T4).
 * Between `start` and `stop` a frame writes its share, hands each to `asked`,
 * and draws nothing with any of them; `more` tells that some are still to be
 * written. Only for frames nobody sees.
 */
export class ShaderShare {
  private spent = 0;
  private own?: Ask;
  /** The last frame left some unwritten. */
  more = false;
  constructor(
    private asked: (shader: pc.Shader) => void,
    private now: () => number = () => performance.now(),
    private rules = shaderShareRules,
    private instances: { getShaderInstance: Ask } = pc.MeshInstance.prototype,
  ) {}
  start() {
    if (this.own) return;
    const share = this,
      own = (this.own = this.instances.getShaderInstance);
    this.instances.getShaderInstance = function (this: pc.MeshInstance, ...args: Parameters<Ask>) {
      if (share.spent > share.rules.frameMs) {
        share.more = true;
        return undrawn;
      }
      const from = share.now(),
        got = own.apply(this, args);
      share.spent += share.now() - from;
      if (got.shader) share.asked(got.shader);
      return undrawn;
    };
  }
  nextFrame() {
    this.spent = 0;
    this.more = false;
  }
  stop() {
    if (this.own) this.instances.getShaderInstance = this.own;
    this.own = undefined;
  }
}
