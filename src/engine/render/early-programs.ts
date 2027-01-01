import type * as pc from "playcanvas";
import { glFence } from "./quiet-moment";

// Firefox keeps no program (shader) for another context and makes one after
// another (src/programs-ahead.ts), so there nobody but the page itself can
// begin early. A slow computer was still at them 47 s after its battlefield
// stood (2027-01-01), and had made none in the 10 to 40 s before. So the page
// gives the driver the programs it will need while it builds, and the engine
// finds them made when it asks for the same text.

export interface ProgramSource {
  vertex: string;
  fragment: string;
  attributes: Record<string, number>;
}
type Made = {
  glProgram: WebGLProgram | null;
  glVertexShader: WebGLShader | null;
  glFragmentShader: WebGLShader | null;
  _vsource: string;
  _fsource: string;
};
type Device = { gl: WebGL2RenderingContext; createShaderImpl(shader: unknown): Made };
type Fence = NonNullable<ReturnType<typeof glFence>>;

export const earlyRules = {
  /** Programs the driver has at a time. Whatever the page asks the driver meanwhile waits behind them, and so does its picture. */
  atOnce: 2,
  /** While somebody reads the website in front of it. */
  atOnceBehind: 1,
  /** And how long the browser then has for the website between two, ms. */
  pauseBehindMs: 60,
};

const nameOf = ({ vertex, fragment, attributes }: ProgramSource) =>
  JSON.stringify([vertex, fragment, Object.entries(attributes).sort(([a], [b]) => (a < b ? -1 : 1))]);
const rest = (ms: number) => new Promise((done) => setTimeout(done, ms));

export class EarlyPrograms {
  /** Given to the driver, and not yet asked for. */
  private begun = new Map<string, WebGLProgram>();
  /** What the engine has asked for. */
  private asked = new Set<string>();
  /** Shaders the engine holds whose program was made here: compiled only if another program needs them. */
  private unmade = new WeakSet<WebGLShader>();
  /** How many of the engine's programs were begun here. */
  used = 0;
  constructor(
    private device: Device,
    private fence: () => Fence | undefined = () => glFence(device as unknown as pc.GraphicsDevice),
    private rules = earlyRules,
  ) {
    const early = this,
      create = device.createShaderImpl;
    device.createShaderImpl = function (shader) {
      return early.answer(() => create.call(this, shader));
    };
  }
  /** Gives the driver these, a few at a time. `behind`: nobody waits for them yet. */
  async begin(programs: ProgramSource[], behind: () => boolean = () => false) {
    const { gl } = this.device,
      flying: (Fence | undefined)[] = [];
    for (const program of programs) {
      if (behind()) await rest(this.rules.pauseBehindMs);
      while (flying.length >= (behind() ? this.rules.atOnceBehind : this.rules.atOnce)) {
        if (gl.isContextLost()) return;
        if (flying[0]?.passed() === false) await rest(4);
        else flying.shift()?.drop();
      }
      if (gl.isContextLost()) return;
      const name = nameOf(program);
      if (this.asked.has(name) || this.begun.has(name)) continue;
      this.begun.set(name, this.make(program));
      flying.push(this.fence());
    }
    for (const fence of flying) fence?.drop();
  }
  private make({ vertex, fragment, attributes }: ProgramSource) {
    const { gl } = this.device,
      program = gl.createProgram();
    for (const [kind, text] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(kind)!;
      gl.shaderSource(shader, text);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      gl.deleteShader(shader);
    }
    for (const [name, at] of Object.entries(attributes)) gl.bindAttribLocation(program, at, name);
    gl.linkProgram(program);
    return program;
  }
  /** The engine makes a program: its own orders to the driver are held back until it is known whether there is one. */
  private answer(create: () => Made) {
    const { gl } = this.device,
      attributes: Record<string, number> = {},
      bind = gl.bindAttribLocation;
    let linked = false,
      made: Made;
    gl.compileShader = (shader) => void this.unmade.add(shader);
    gl.linkProgram = () => void (linked = true);
    gl.bindAttribLocation = (program, at, name) => {
      attributes[name] = at;
      bind.call(gl, program, at, name);
    };
    try {
      made = create();
    } finally {
      // The context's own again.
      for (const name of ["compileShader", "linkProgram", "bindAttribLocation"] as const)
        delete (gl as Partial<WebGL2RenderingContext>)[name];
    }
    // The card is away: the engine makes it again when it is back.
    if (!linked || !made.glProgram) return made;
    const name = nameOf({ vertex: made._vsource, fragment: made._fsource, attributes }),
      ready = this.begun.get(name);
    this.asked.add(name);
    if (ready && gl.isProgram(ready)) {
      this.begun.delete(name);
      gl.deleteProgram(made.glProgram);
      made.glProgram = ready;
      this.used++;
      return made;
    }
    for (const shader of [made.glVertexShader, made.glFragmentShader]) if (shader && this.unmade.delete(shader)) gl.compileShader(shader);
    gl.linkProgram(made.glProgram);
    return made;
  }
}
