import { describe, expect, it } from "vitest";
import type { Renderer } from "../rendering";
import type { SurfaceBaker } from "../surface-bake";
import { askForHands, handIsLate, lateHands, setViewHand, viewHandMeshes, type ViewHand } from "./view-arms";

describe("hands on a weak computer", () => {
  it("waits for the two that hold a rifle, and keeps a pose until the next has come", async () => {
    const asked: string[] = [];
    let working = true;
    const baker = {
      make: ({ poses }: { poses: typeof viewHandMeshes }) => {
        asked.push(poses.map((hand) => hand.join(" ")).join(", "));
        return Promise.resolve(working ? poses.map(() => ({ uvs: new Float32Array() })) : undefined);
      },
    } as unknown as SurfaceBaker;
    await askForHands(baker, true);
    expect(asked).toEqual(["left cradle, right trigger"]);
    const made: string[] = [],
      self = { modelMesh: (name: string) => (made.push(name), name) } as unknown as Renderer,
      skin = { render: { meshInstances: [{ mesh: "view-hand-right-trigger" }] }, setLocalPosition() {}, setLocalRotation() {} };
    const { Vec3, Quat } = await import("playcanvas");
    const hand = { side: "right", pose: "trigger", skin, wrist: new Vec3(), turn: new Quat() } as unknown as ViewHand;
    setViewHand(self, hand, "pinch", 1);
    expect(hand.pose).toBe("trigger");
    expect(made).toEqual([]);
    // One lost with its worker is not made on the page, in the middle of the battle.
    const jobs = lateHands(self, baker);
    expect(jobs).toHaveLength(viewHandMeshes.length - 2);
    working = false;
    await jobs[0]();
    expect(handIsLate(...viewHandMeshes[0])).toBe(true);
    working = true;
    for (const job of jobs) await job();
    expect(viewHandMeshes.some((late) => handIsLate(...late))).toBe(false);
    setViewHand(self, hand, "pinch", 1);
    expect(hand.pose).toBe("pinch");
  });
});
