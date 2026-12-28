// When a man cries out: turns what happens in the battle into the wordless
// sounds of the men it happens to (src/voice-bank.ts plays them). Presentation
// only: it reads the game and never writes to it.
import type { V3 } from "./engine/vec";
import { masked } from "./gas";
import type { Game } from "./simulation";
import type { Event, Soldier } from "./sim-types";
import type { VoiceCall } from "./voice-bank";
import type { VoiceSound } from "./voice-takes";

export const menVoiceRules = {
  // How far each sound is heard (m), and how loud beside the man: low enough
  // that a comrade's cries do not hide an enemy's footsteps.
  reach: { hit: 35, flinch: 16, groan: 24, cry: 70, breath: 9, shout: 40, heave: 14, last: 12, charge: 60, cheer: 70 },
  level: { hit: 0.33, flinch: 0.22, groan: 0.27, cry: 0.5, breath: 0.2, shout: 0.4, heave: 0.26, last: 0.26, charge: 0.4, cheer: 0.4 },
  // The player's own voice is in his head: quieter than a man beside him.
  own: 0.65,
  // Ticks (30 a second) before the same man makes a sound again.
  rest: { hit: 45, flinch: 200, groan: 0, cry: 90, breath: 0, shout: 300, heave: 0, last: 0, charge: 0, cheer: 0 },
  // Between one wounded man's groans, and one pull and the next.
  groans: [110, 260],
  heaves: [50, 85],
  // Only the nearest wounded are heard, and in their last seconds only breathing.
  wounded: 3,
  failing: 240,
  // Share of the men hit who are heard: the player always is.
  cries: 0.65,
  // No more new voices than this in a quarter of a second.
  burst: 2,
} as const;
const silentWounds = new Set(["gas", "melee", "redeploy"]);

export class MenVoices {
  private quietUntil = new Map<number, number>();
  private nextGroan = new Map<number, number>();
  private nextHeave = new Map<number, number>();
  private burst = { tick: -100, said: 0 };
  constructor(
    private say: (call: VoiceCall) => void,
    private random: () => number = Math.random,
  ) {}
  reset() {
    this.quietUntil.clear();
    this.nextGroan.clear();
    this.nextHeave.clear();
    this.burst = { tick: -100, said: 0 };
  }
  private between([a, b]: readonly [number, number] | readonly number[]) {
    return a + this.random() * (b - a);
  }
  private voice(g: Game, ear: Soldier, p: Soldier | undefined, sound: VoiceSound) {
    if (!p || g.tick < (this.quietUntil.get(p.id) ?? -1)) return;
    const own = p.id === g.localPlayerId,
      at: V3 = { x: p.x, y: p.y + (p.downed ? 0.3 : 1.5), z: p.z },
      head = { x: ear.x, y: ear.y + 1.5, z: ear.z },
      distance = Math.hypot(at.x - head.x, at.y - head.y, at.z - head.z),
      reach = menVoiceRules.reach[sound];
    if (!own && distance >= reach) return;
    if (g.tick - this.burst.tick >= 8 || g.tick < this.burst.tick) this.burst = { tick: g.tick, said: 0 };
    if (!own && this.burst.said >= menVoiceRules.burst) return;
    this.burst.said++;
    this.quietUntil.set(p.id, g.tick + menVoiceRules.rest[sound]);
    this.say({
      sound,
      actor: p.id,
      at: own ? null : at,
      // Fades out over the last third of its reach instead of stopping dead.
      volume: menVoiceRules.level[sound] * (own ? menVoiceRules.own : Math.min(1, (3 * (reach - distance)) / reach)),
      distance: own ? 0 : distance,
      occluded: !own && distance > 3 && g.collision.ray(head, at) < 0.98,
      masked: masked(p, g.tick),
    });
  }
  event(g: Game, e: Event, ear: Soldier) {
    if (g.phase !== "playing") return;
    if (e.type === "damage") {
      const p = g.players[e.actor];
      // The hit that kills him or puts him down has its own event.
      if (
        p &&
        p.hp > 0 &&
        !p.downed &&
        !silentWounds.has(e.kind ?? "") &&
        (p.id === g.localPlayerId || this.random() < menVoiceRules.cries)
      )
        this.voice(g, ear, p, "hit");
    } else if (e.type === "downed") {
      this.voice(g, ear, g.players[e.actor], this.random() < 0.6 ? "cry" : "hit");
      this.nextGroan.set(e.actor, g.tick + 60 + this.random() * 90);
    } else if (e.type === "death") {
      // A shot through the head makes no sound, nor do most men killed outright.
      if (e.fate === "bled" || e.fate === "gaveUp") this.voice(g, ear, g.players[e.actor], "last");
      else if (!silentWounds.has(e.report?.kind ?? "") && e.report?.zone !== "head" && this.random() < 0.5)
        this.voice(g, ear, g.players[e.actor], this.random() < 0.25 ? "cry" : "hit");
    } else if (e.type === "suppression") {
      if (this.random() < 0.4) this.voice(g, ear, g.players[e.actor], this.random() < 0.5 ? "shout" : "flinch");
    } else if (e.type === "nearMiss") {
      if (e.distance < 1 && this.random() < 0.35) this.voice(g, ear, g.players[e.actor], "flinch");
    }
  }
  step(g: Game, ear: Soldier) {
    if (g.phase !== "playing") return;
    const down: { p: Soldier; far: number }[] = [];
    for (const p of g.players) {
      if (p.hp <= 0) continue;
      const far = Math.hypot(p.x - ear.x, p.z - ear.z);
      if (p.downed && far < menVoiceRules.reach.groan) down.push({ p, far });
      const hauling = !!p.tending?.dragging && !p.tending.body;
      if (!hauling) this.nextHeave.delete(p.id);
      else if (g.tick >= (this.nextHeave.get(p.id) ?? 0)) {
        this.nextHeave.set(p.id, g.tick + this.between(menVoiceRules.heaves));
        this.voice(g, ear, p, "heave");
      }
    }
    down.sort((a, b) => a.far - b.far);
    for (const { p, far } of down.slice(0, menVoiceRules.wounded)) {
      const next = this.nextGroan.get(p.id);
      // First seen already down (a man who joined late, or walked up): not all at once.
      if (next === undefined || next > g.tick + 1000) this.nextGroan.set(p.id, g.tick + this.random() * 90);
      else if (g.tick >= next) {
        this.nextGroan.set(p.id, g.tick + this.between(menVoiceRules.groans));
        const failing = p.downed!.bleedUntil - g.tick < menVoiceRules.failing;
        this.voice(g, ear, p, far < menVoiceRules.reach.breath && (failing || this.random() < 0.3) ? "breath" : "groan");
      }
    }
  }
}
