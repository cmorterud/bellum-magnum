// The light a burst throws on the ground, trees, smoke and men round it
// (drawn by src/engine/render/scene-glow.ts): a white flash gone in a tenth of
// a second, then the fireball's orange, dying as the fireball does.
import type { GlowLight } from "./engine/render/scene-glow";
import { visualSwitch } from "./visual-switches";

export const burstLightRules = {
  /** Seconds it lasts. */
  life: 1.1,
  /** Metres it reaches for each metre of the burst's flash (blastLooks), and besides. */
  reach: 4.5,
  reachMore: 4,
  /** Times as bright beside the burst as before, less one. */
  bright: 4.5,
  /** How much of it hangs in the air. */
  air: 0.05,
  /** Bursts remembered: a barrage lands about ten in this time. */
  most: 16,
};

/** How bright a burst's light is at an age: 1 as it goes off, 0 once over. */
export function burstGlow(age: number, life = burstLightRules.life) {
  if (age < 0 || age >= life) return 0;
  const end = 1 - age / life;
  return (0.5 * Math.exp(-age / 0.07) + 0.5 * Math.exp(-age / 0.45)) * Math.min(1, end * 3);
}

interface Burst {
  x: number;
  y: number;
  z: number;
  reach: number;
  age: number;
}

export class BurstLights {
  private bursts: Burst[] = [];
  private readonly on: boolean;
  /** For a player who asked for fewer flashes. */
  calm = false;
  /** Night fields have lights of their own for it (buildNight, src/render/sky-light.ts). */
  constructor(night = false) {
    this.on = !night && visualSwitch("burstlight");
  }
  add(at: { x: number; y: number; z: number }, flash: number) {
    if (!this.on || this.calm) return;
    if (this.bursts.length >= burstLightRules.most) this.bursts.shift();
    // Its heart stands over the ground, or the ground round it would only be grazed.
    this.bursts.push({ x: at.x, y: at.y + flash * 0.3, z: at.z, reach: flash * burstLightRules.reach + burstLightRules.reachMore, age: 0 });
  }
  advance(dt: number) {
    if (!this.bursts.length) return;
    for (const b of this.bursts) b.age += dt;
    this.bursts = this.bursts.filter((b) => b.age < burstLightRules.life);
  }
  /** What burns now, the light that counts most at `eye` first. */
  lights(eye: { x: number; y: number; z: number }): GlowLight[] {
    if (!this.bursts.length || this.calm) return [];
    const seen = (b: GlowLight) => (b.r * b.reach) / (b.reach + Math.hypot(b.x - eye.x, b.y - eye.y, b.z - eye.z));
    return this.bursts
      .map(({ x, y, z, reach, age }) => {
        const k = burstLightRules.bright * burstGlow(age),
          cool = Math.min(1, age / 0.3);
        return { x, y, z, reach, r: k, g: k * (0.8 - 0.28 * cool), b: k * (0.52 - 0.34 * cool), air: burstLightRules.air };
      })
      .sort((a, b) => seen(b) - seen(a));
  }
  clear() {
    this.bursts = [];
  }
}
