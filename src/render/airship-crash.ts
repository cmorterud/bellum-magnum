// The aeroplane that comes down burning into the airship's side, and the hole
// it leaves (src/missions/airship-crash.ts). Every material of hers that
// crosses the place drops what the hole takes from it, by one box and its
// ragged edge, so nothing is built or thrown away as it strikes.
import type * as pc from "playcanvas";
import { deviceChunks, setMaterialChunk } from "../engine/render/shader-chunks";
import { crashRules, diver, girder, torn } from "../missions/airship-crash";
import { onMachine } from "../missions/airship-ride";
import type { Renderer } from "../rendering";
import { lieOf, spareMachine } from "./airship-ride";
import type { RenderScene } from "./scene";

const f = (n: number) => n.toFixed(2);
/** Drops what the hole takes. For the head of a material's albedo chunk; `airshipTorn` is 1 once she is open. */
export const tornChunk = `
#ifndef AIRSHIP_TORN
#define AIRSHIP_TORN
uniform float airshipTorn;
void tearOut() {
  if (airshipTorn > 0.5) {
    vec3 at = vPositionW;
    float rag = 0.3 * sin(at.y * 2.3 + at.z * 1.7) + 0.22 * sin(at.z * 5.1 - at.y * 4.3 + at.x * 3.7);
    if (at.x > ${f(torn.x0)} - rag && at.x < ${f(torn.x1)} + rag && at.z < ${f(torn.z1 - 0.03)} && at.y > ${f(torn.y0)} && at.y < ${f(torn.y1)} + rag * 2.0
      && !(abs(at.z - ${f(girder.z)}) < ${f(girder.wide / 2 + 0.02)} && at.y > ${f(-girder.thick - 0.02)} && at.y < 0.02)) discard;
  }
}
#endif
`;
/** Makes a material of hers one the hole takes from. */
export function tears(self: Renderer, m: pc.StandardMaterial) {
  const albedo = self.app.graphicsDevice && deviceChunks(self.app.graphicsDevice)?.get("diffusePS");
  if (!albedo?.includes("void getAlbedo()")) return;
  setMaterialChunk(
    m,
    "diffusePS",
    `${tornChunk}${albedo.replace("void getAlbedo()", "void wholeAlbedo()")}
void getAlbedo() {
  wholeAlbedo();
  tearOut();
}
`,
  );
}

const seen = new WeakMap<Renderer, boolean>();
export function drawCrash(self: Renderer, g: RenderScene, tick: number, dt: number) {
  const device = self.app.graphicsDevice,
    machine = spareMachine(self),
    m = g.mission,
    open = m?.tally.torn !== undefined;
  device.scope.resolve("airshipTorn").setValue(open ? 1 : 0);
  if (!machine) return;
  const dive = m?.tally.dive;
  machine.body.enabled = dive !== undefined && !m!.result;
  if (!machine.body.enabled) {
    seen.delete(self);
    return;
  }
  const t = open ? crashRules.flight : Math.min(crashRules.flight, (tick - dive!) / 30),
    at = diver(t),
    core = self.battle().core;
  machine.body.setLocalPosition(at.x, at.y, at.z);
  machine.body.setLocalRotation(lieOf(at));
  if (!open) machine.prop.setLocalEulerAngles(0, 0, (tick * 197) % 360);
  // On the first frame after it struck: once, however the ticks fall.
  if (open && seen.get(self) === false) core.skyBurst({ x: 16.4, y: 3.5, z: -8 }, 311);
  seen.set(self, open);
  const since = open ? (tick - m!.tally.torn) / 30 : 0;
  core.skyFire(4770, onMachine(at, { x: 0, y: 0.5, z: -0.8 }), open ? Math.max(0.45, 1 - since / 20) : 1, dt, 0.34);
  if (open) {
    // The edges of the hole smoulder on, and for a while burn.
    const heat = Math.max(0.22, 0.8 - since / 25);
    core.skyFire(4771, { x: torn.x0 - 0.2, y: 5.6, z: -4.5 }, heat, dt, 0.18);
    core.skyFire(4772, { x: torn.x1 + 0.2, y: 1.2, z: -4.8 }, heat, dt, 0.18);
  }
}
/** Seconds since the aeroplane was first seen, while it still flies. */
export const diving = (g: RenderScene) => {
  const m = g.mission;
  return m?.tally.dive !== undefined && m.tally.torn === undefined ? (g.tick - m.tally.dive) / 30 : undefined;
};
/** How she shudders and heaves over, degrees, `t` seconds after it struck. */
export const heave = (t: number | undefined) => (t === undefined || t < 0 ? 0 : 9 * Math.exp(-t / 1.9) * Math.sin(t * 2.3));
