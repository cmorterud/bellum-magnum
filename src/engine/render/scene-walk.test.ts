import * as pc from "playcanvas";
import { expect, it } from "vitest";
import { crowd, installSceneWalk } from "./scene-walk";

const seeded = (seed: number) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

/** A crowded map, stirred at random the ways the game stirs it; where everything stood after each walk. */
function play() {
  const random = seeded(7),
    pick = <T>(list: T[]) => list[Math.floor(random() * list.length)],
    root = new pc.GraphNode("root"),
    map = new pc.GraphNode("map");
  (root as unknown as { _enabledInHierarchy: boolean })._enabledInHierarchy = true;
  root.addChild(map);
  const all: pc.GraphNode[] = [];
  const grow = (parent: pc.GraphNode, depth: number) => {
    const node = new pc.GraphNode(`${all.length}`);
    node.setLocalPosition(random() * 9, random() * 9, random() * 9);
    // Some are asked where they are before they have a parent, or stand switched off.
    if (random() < 0.3) node.getWorldTransform();
    if (random() < 0.1) node.enabled = false;
    parent.addChild(node);
    all.push(node);
    if (depth) for (let i = 0; i < 2; i++) grow(node, depth - 1);
  };
  for (let i = 0; i < crowd + 20; i++) grow(map, i % 10 ? 0 : 2);
  const seen: number[][] = [];
  for (let frame = 0; frame < 400; frame++) {
    for (let n = Math.floor(random() * 4); n > 0; n--) {
      const node = pick(all),
        what = random();
      if (what < 0.45) node.setLocalPosition(random() * 9, random() * 9, random() * 9);
      else if (what < 0.6) node.setLocalEulerAngles(random() * 90, 0, 0);
      else if (what < 0.7) node.getWorldTransform();
      else if (what < 0.85) node.enabled = !node.enabled;
      else if (what < 0.9) node.reparent(random() < 0.5 ? map : root);
      else if (what < 0.93) map.setLocalPosition(random(), 0, 0);
      else if (what < 0.95) map.enabled = !map.enabled;
      else if (what < 0.97) map.getWorldTransform();
      else grow(map, 1);
    }
    root.syncHierarchy();
    // As they stand, without asking: asking would work out what the walk left undone.
    seen.push(all.flatMap((n) => [...(n as unknown as { worldTransform: pc.Mat4 }).worldTransform.data.slice(12, 15)]));
  }
  return { seen, map, root };
}

it("puts everything where the engine's own walk puts it", () => {
  const before = play();
  installSceneWalk();
  const after = play();
  expect(after.seen.length).toBe(before.seen.length);
  after.seen.forEach((frame, i) => expect(frame, `after walk ${i}`).toEqual(before.seen[i]));
});

it("asks only the pieces that moved", () => {
  installSceneWalk();
  const { map, root } = play();
  map.enabled = true;
  root.syncHierarchy();
  root.syncHierarchy();
  let asked = 0;
  for (const child of map.children) {
    const walk = child.syncHierarchy;
    child.syncHierarchy = function () {
      asked++;
      walk.call(this);
    };
  }
  map.children[3].setLocalPosition(1, 2, 3);
  root.syncHierarchy();
  expect(asked).toBe(1);
  // The whole map moved: everything in it did.
  map.setLocalPosition(5, 0, 0);
  root.syncHierarchy();
  expect(asked).toBe(1 + map.children.length);
});
