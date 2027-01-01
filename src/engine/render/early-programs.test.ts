import { expect, it } from "vitest";
import { EarlyPrograms, earlyRules } from "./early-programs";

const text = (n: number) => ({ vertex: "v", fragment: `f${n}`, attributes: { b: 1, a: 0 } });

/** A driver that makes a program each time `work` is called, and an engine that asks as PlayCanvas does. */
function setUp() {
  const queue: object[] = [],
    done = new Set<object>(),
    compiled: string[] = [];
  let lost = false,
    most = 0;
  const gl = Object.create({
    VERTEX_SHADER: 1,
    FRAGMENT_SHADER: 2,
    createProgram: () => ({}),
    createShader: () => ({ text: "" }),
    shaderSource: (shader: { text: string }, source: string) => void (shader.text = source),
    compileShader: (shader: { text: string }) => void compiled.push(shader.text),
    attachShader() {},
    deleteShader() {},
    deleteProgram() {},
    bindAttribLocation() {},
    isProgram: () => !lost,
    isContextLost: () => lost,
    linkProgram(program: object) {
      queue.push(program);
      most = Math.max(most, queue.length);
    },
  });
  const cache = new Map<string, object>();
  const device = {
    gl,
    createShaderImpl(shader: unknown) {
      const { vertex, fragment, attributes } = shader as ReturnType<typeof text>,
        compile = (source: string) => {
          if (!cache.has(source)) {
            const made = gl.createShader();
            gl.shaderSource(made, source);
            gl.compileShader(made);
            cache.set(source, made);
          }
          return cache.get(source)!;
        };
      const made = {
        glVertexShader: compile(vertex),
        glFragmentShader: compile(fragment),
        glProgram: gl.createProgram() as object,
        _vsource: vertex,
        _fsource: fragment,
      };
      for (const [name, at] of Object.entries(attributes).reverse()) gl.bindAttribLocation(made.glProgram, at, name);
      if (!lost) gl.linkProgram(made.glProgram);
      return made;
    },
  };
  const early = new EarlyPrograms(
    device as unknown as ConstructorParameters<typeof EarlyPrograms>[0],
    () => {
      const last = queue.at(-1)!;
      return { passed: () => done.has(last) || !queue.includes(last), drop() {} };
    },
    { ...earlyRules, pauseBehindMs: 0 },
  );
  return {
    early,
    device,
    compiled,
    queue,
    most: () => most,
    lose: () => (lost = true),
    async drain() {
      for (let quiet = 0; quiet < 5; quiet++) {
        if (queue.length) {
          done.add(queue.shift()!);
          quiet = 0;
        }
        await new Promise((next) => setTimeout(next, 5));
      }
    },
  };
}

it("answers the engine with a program begun early, and has the driver make no second one", async () => {
  const { early, device, drain, compiled, queue } = setUp(),
    begun = early.begin([text(1), text(2)]);
  const given = [...queue];
  expect(given).toHaveLength(2);
  await drain();
  await begun;
  const before = compiled.length;
  expect(given).toContain(device.createShaderImpl(text(1)).glProgram);
  expect(given).toContain(device.createShaderImpl(text(2)).glProgram);
  expect(early.used).toBe(2);
  expect(compiled).toHaveLength(before);
  expect(queue).toHaveLength(0);
});

it("makes what was not begun as the engine would, with a shader it was spared before", async () => {
  const { early, device, drain, compiled, queue } = setUp(),
    begun = early.begin([text(1)]);
  await drain();
  await begun;
  device.createShaderImpl(text(1));
  compiled.length = 0;
  const own = device.createShaderImpl(text(9));
  expect(queue).toEqual([own.glProgram]);
  expect(compiled).toEqual(["v", "f9"]);
  // The same text with its attributes elsewhere is another program.
  device.createShaderImpl({ ...text(1), attributes: { a: 5, b: 1 } });
  expect(queue).toHaveLength(2);
});

it("keeps the driver few programs behind, fewer while the website is read, and begins none the engine has", async () => {
  for (const [behind, most] of [
    [false, earlyRules.atOnce],
    [true, earlyRules.atOnceBehind],
  ] as const) {
    const { early, device, drain, most: seen } = setUp();
    device.createShaderImpl(text(3));
    await drain();
    const begun = early.begin(
      Array.from({ length: 8 }, (_, n) => text(n)),
      () => behind,
    );
    await drain();
    await begun;
    expect(seen()).toBe(most);
    expect(device.createShaderImpl(text(3))).toBeTruthy();
    expect(early.used).toBe(0);
  }
});

it("leaves it to the engine once the graphics card has been away", async () => {
  const { early, drain, lose, queue } = setUp(),
    begun = early.begin(Array.from({ length: 8 }, (_, n) => text(n)));
  lose();
  await drain();
  await begun;
  expect(queue).toHaveLength(0);
  expect(early.used).toBe(0);
});
