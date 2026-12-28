// The ground worker's message handling (the worker itself is
// ground.worker.ts, which loads this).
import { GroundShaper } from "../ground-work";
import type { GroundAnswer, GroundRequest } from "./protocol";

const scope = self as unknown as { postMessage(message: GroundAnswer, transfer?: Transferable[]): void };
let ground: GroundShaper | undefined;

export function handle(e: MessageEvent<GroundRequest>) {
  const message = e.data;
  if (message.type === "map") {
    ground = new GroundShaper(message.map, message.cuts);
    // The first patch works out tables for the whole map: do that now, before
    // a shell waits on it.
    ground.shape("0,0");
    scope.postMessage({ type: "ready", battlefield: message.battlefield });
  } else if (message.type === "cuts") ground?.restore(message.cuts);
  else if (message.type === "change") ground?.change(message.change);
  else if (ground) {
    const patch = ground.shape(message.key, message.craters),
      arrays = [patch.positions, patch.normals, patch.uvs, patch.colors, patch.indices];
    if (patch.tangents) arrays.push(patch.tangents);
    if (patch.heights) arrays.push(patch.heights);
    scope.postMessage(
      { type: "patch", ticket: message.ticket, patch },
      arrays.map((a) => a.buffer as ArrayBuffer),
    );
  }
}
