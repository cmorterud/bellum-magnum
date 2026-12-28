import { expect, it } from "vitest";
import { buildPiece } from "./built-pieces";
import { runtimeMap } from "./destruction";
import { finish } from "./engine/sliced-work";
import { kitVillage } from "./kit-village.fixture";
import { askForPieces, awaitPiece, pieceShape } from "./render/relight";
import type { Renderer } from "./rendering";
import { SurfaceBaker, type BakeRequest } from "./surface-bake";

it("hands every standing piece of a building over as the page would make it", () => {
  const self = { map: runtimeMap(kitVillage) } as Renderer,
    sent: BakeRequest[] = [];
  let port!: { onmessage: ((e: MessageEvent) => void) | null };
  const baker = new SurfaceBaker(() => {
    port = { onmessage: null };
    return Object.assign(port, { onerror: null, terminate() {}, postMessage: (m: BakeRequest) => void sent.push(m) });
  }, 1);
  askForPieces(self, baker);
  for (let i = 0; i < sent.length; i++) {
    const message = sent[i];
    // As it crosses to a worker: nothing in it may be a function.
    if (message.type === "pieces") port.onmessage!({ data: structuredClone(message).pieces.map(buildPiece) } as MessageEvent);
  }
  let checked = 0;
  for (const object of Object.values(self.map.destruction!.objects)) {
    finish(awaitPiece(self, baker, object));
    if (!object.original.architecture) continue;
    const { key, bake } = pieceShape(self, object, object.original.h, 0),
      made = baker.built(key);
    // One shape may stand in many places.
    if (!made) continue;
    checked++;
    const page = bake();
    expect(made.map((s) => s.surface)).toEqual(page.map((s) => s.surface));
    if (checked % 10) continue;
    for (const [i, sheet] of page.entries())
      for (const part of ["positions", "normals", "uvs", "colors"] as const)
        expect(Buffer.from(made[i][part].buffer).equals(Buffer.from(Float32Array.from(sheet[part]).buffer))).toBe(true);
  }
  expect(checked).toBeGreaterThan(50);
});
