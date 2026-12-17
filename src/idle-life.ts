// Idle life (polish A5 PR 1). Presentation only. A soldier who has stood
// still for a few seconds, not aiming, firing or reloading, fidgets now and
// then: shifts his weight, adjusts his helmet, checks his bolt or glances
// along the trench. Bots waiting next to a trench wall lean on it.

export type FidgetKind = "weight" | "helmet" | "bolt" | "glance";
export const idleRules = {
  // Seconds of stillness before the first fidget.
  after: 3,
  // Each soldier gets one fidget slot this long; the fidget plays at its start.
  slot: 5.5,
  play: 2.2,
  // A wall this much higher than the soldier's feet, this close, is leant on.
  wallRise: 1.1,
  wallReach: 0.65,
  // Seconds between wall checks per soldier.
  wallEvery: 1,
};
const kinds: FidgetKind[] = ["weight", "helmet", "bolt", "glance"];

const hash = (a: number, b: number) => {
  const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453;
  return s - Math.floor(s);
};
const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};

export type Fidget = { kind: FidgetKind; weight: number; side: number; slot: number };
// `idle` is seconds the soldier has been still and at ease. Null between fidgets.
export function idleFidget(id: number, idle: number): Fidget | null {
  if (idle < idleRules.after) return null;
  // Stagger soldiers so a row never fidgets in step.
  const t = idle - idleRules.after + hash(id, 0) * idleRules.slot;
  const slot = Math.floor(t / idleRules.slot),
    at = t - slot * idleRules.slot;
  // Some slots stay still.
  if (at > idleRules.play || hash(id, slot + 1) < 0.25) return null;
  const weight = ease(at / 0.45) * (1 - ease((at - (idleRules.play - 0.5)) / 0.5));
  if (weight <= 0) return null;
  return {
    kind: kinds[Math.floor(hash(id, slot + 7) * kinds.length) % kinds.length],
    weight,
    side: hash(id, slot + 13) < 0.5 ? -1 : 1,
    slot,
  };
}

// Which way a nearby trench wall lies, in the soldier's own frame (right,
// forward), or null. `ground(x, z)` is the terrain height; yaw in the game's
// convention (forward is (sin, -cos)).
export function wallBeside(x: number, z: number, y: number, yaw: number, ground: (x: number, z: number) => number) {
  let best: { right: number; forward: number; rise: number } | null = null;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      wx = Math.sin(a),
      wz = -Math.cos(a);
    const rise = ground(x + wx * idleRules.wallReach, z + wz * idleRules.wallReach) - y;
    if (rise < idleRules.wallRise || (best && rise <= best.rise)) continue;
    // To the soldier's frame: right is (cos yaw, sin yaw), forward (sin yaw, -cos yaw).
    best = { right: wx * Math.cos(yaw) + wz * Math.sin(yaw), forward: wx * Math.sin(yaw) - wz * Math.cos(yaw), rise };
  }
  return best;
}
