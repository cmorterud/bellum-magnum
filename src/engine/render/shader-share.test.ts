import { expect, test } from "vitest";
import { ShaderShare } from "./shader-share";

test("a frame writes its share of new shaders, and the next ones the rest", () => {
  let clock = 0;
  const made = new Set<number>(),
    handed = new Set<number>();
  const asked = {
    getShaderInstance(id: number) {
      if (!made.has(id)) clock += 10;
      made.add(id);
      return { shader: { id, failed: false } };
    },
  };
  const own = asked.getShaderInstance;
  const share = new ShaderShare(
    (shader) => handed.add(shader.id),
    () => clock,
    { frameMs: 25 },
    asked as never,
  );
  const frame = () => {
    share.nextFrame();
    // Nothing is drawn with them yet.
    for (let id = 0; id < 7; id++) expect(asked.getShaderInstance(id).shader.failed).toBe(true);
    return handed.size;
  };
  share.start();
  share.start();
  expect(frame()).toBe(3);
  expect(share.more).toBe(true);
  expect(frame()).toBe(6);
  expect(frame()).toBe(7);
  expect(share.more).toBe(false);
  share.stop();
  expect(asked.getShaderInstance).toBe(own);
});
