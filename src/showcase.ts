// The landing page's live battle: the battlefield you are about to deploy to,
// fought by bots behind the title while the briefing is read, filmed by
// src/showcase-director.ts. It is a real match on the real renderer, so what a
// visitor sees first is the game itself, running in their browser.
//
// It costs nothing once the hero scrolls away or the tab is hidden (the
// renderer stops drawing), and it hands its soldiers to the match deployed
// from it, so Begin is no slower than without it.
import { groundHeight, playArea, type MapDefinition } from "./map";
import type { Game } from "./simulation";
import { botCommand } from "./bot-brain";
import type { Event } from "./sim-types";
import type { Renderer } from "./rendering";
import type { BattlefieldFeedback } from "./battlefield";
import { ShowcaseDirector, type ShowcaseScene, type V3 } from "./showcase-director";
import { foliageEntry } from "./vegetation";

export interface ShowcaseOptions {
  renderer: Renderer;
  battlefield: BattlefieldFeedback;
  map: MapDefinition;
  /** A fresh bots-only match on the battlefield, from a seed. */
  create: (seed: number) => Game;
  /** Called with each new frame's black dip at a cut (0..1). */
  onDip?: (opacity: number) => void;
  /** Whether the renderer should draw on its own once the showcase stops. */
  autoRender: boolean;
  /** The machine can't draw the battle smoothly behind the page: give it up. */
  onSlow?: () => void;
}

/** A computer that draws the live battle slower than this gives it up for the
 * still picture, so the page stays quick to scroll and click. */
export const showcasePace = { graceSeconds: 3, windowSeconds: 4, slowestFrame: 1 / 18 };

/** Why the landing shows the still picture instead of the live battle. */
export function showcaseRefusal(
  params: URLSearchParams,
  context: {
    landing: boolean;
    phone: boolean;
    reducedMotion: boolean;
    scripted: boolean;
  },
) {
  if (params.get("showcase") === "0") return "turned off";
  if (params.get("showcase") === "1") return null;
  if (!context.landing) return "not the landing page";
  if (context.phone) return "phone";
  if (context.reducedMotion) return "reduced motion";
  // Reviews, demos, profiles and captures drive the page themselves.
  if (context.scripted) return "scripted";
  return null;
}

const blastTypes = new Set<Event["type"]>(["artilleryImpact", "grenadeExplosion"]);
const tick = 1 / 30;

export class LandingShowcase {
  game: Game;
  private director: ShowcaseDirector;
  private blasts: (V3 & { at: number })[] = [];
  private accumulator = 0;
  private seed: number;
  private visible = true;
  private stopped = false;
  private scene: ShowcaseScene;

  constructor(
    private options: ShowcaseOptions,
    seed = 1,
  ) {
    this.seed = seed;
    const { map, renderer } = options;
    const area = playArea(map);
    this.scene = {
      soldiers: [],
      blasts: this.blasts,
      ground: (x, z) => (map.sky ? Number.NaN : groundHeight(x, z, this.game.map)),
      // Walls and trunks from physics, and tree crowns, which have none.
      ray: (from, to) => Math.min(renderer.ray(from, to), foliageEntry(this.game.map, from, to)),
      spawn: map.spawn,
      extent: { x: area.width / 2, z: area.depth / 2 },
      enclosed: !!map.fort,
    };
    this.game = this.deploy();
    this.director = new ShowcaseDirector(!!map.fort, seed);
  }

  private deploy() {
    const game = this.options.create(this.seed);
    this.options.renderer.reset(game);
    this.options.battlefield.reset(game);
    this.blasts.length = 0;
    this.accumulator = 0;
    return game;
  }

  /** Whether the hero is on screen and the tab showing. */
  show(visible: boolean) {
    if (this.stopped || visible === this.visible) return;
    this.visible = visible;
    // A hidden hero costs nothing: the renderer stops drawing until it returns.
    this.options.renderer.app.autoRender = visible;
    if (visible) {
      this.accumulator = 0;
      this.paced = { seconds: 0, frames: 0, total: 0 };
    }
  }

  get running() {
    return this.visible && !this.stopped;
  }

  private paced = { seconds: 0, frames: 0, total: 0 };

  frame(dt: number) {
    if (!this.running) return;
    const { renderer } = this.options;
    if (this.tooSlow(dt)) {
      this.options.onSlow?.();
      return;
    }
    this.accumulator += Math.min(Math.max(dt, 0), 0.1);
    let steps = 0;
    while (this.accumulator >= tick && steps++ < 2) {
      this.accumulator -= tick;
      this.step();
    }
    this.accumulator = Math.min(this.accumulator, 2 * tick);
    if (this.game.phase !== "playing") {
      // The battle was decided: fight it again from the start, a new day.
      renderer.keepAsStandIns(this.game);
      this.seed++;
      this.game = this.deploy();
      this.director = new ShowcaseDirector(!!this.options.map.fort, this.seed);
    }
    const alpha = Math.min(1, this.accumulator * 30);
    this.scene.soldiers = this.game.players;
    const now = (this.game.tick + alpha) / 30;
    renderer.tickSpan = 1;
    renderer.filmCamera = this.director.frame(this.scene, now, dt);
    renderer.draw(this.game, alpha, dt, false);
    this.options.onDip?.(this.director.dip(now));
  }

  // The first seconds compile shaders and build soldiers; after that, the
  // average frame over a few seconds decides.
  private tooSlow(dt: number) {
    const pace = this.paced;
    if (!(dt > 0)) return false;
    // A frame of seconds (a software GPU) counts as one very slow frame.
    dt = Math.min(dt, 2);
    pace.seconds += dt;
    if (pace.seconds < showcasePace.graceSeconds) return false;
    pace.frames++;
    pace.total += dt;
    if (pace.total < showcasePace.windowSeconds) return false;
    const slow = pace.total / pace.frames > showcasePace.slowestFrame;
    pace.frames = 0;
    pace.total = 0;
    return slow;
  }

  private step() {
    const { renderer, battlefield } = this.options,
      game = this.game;
    renderer.remember(game);
    game.navigationDeadline = performance.now() + 3;
    game.step({ ...botCommand(game, game.players[0]), firstPerson: false });
    game.navigationDeadline = Infinity;
    const now = game.tick / 30;
    for (const e of game.events) {
      renderer.effect(e);
      battlefield.event(game, e);
      if (blastTypes.has(e.type) && "at" in e && e.at) this.blasts.push({ ...(e.at as V3), at: now });
    }
    battlefield.step(game);
    while (this.blasts.length && now - this.blasts[0].at > 6) this.blasts.shift();
  }

  /** Stop before a match deploys: the match takes over the renderer and soldiers. */
  stop() {
    if (this.stopped) return;
    this.stopped = true;
    const { renderer } = this.options;
    renderer.filmCamera = null;
    renderer.app.autoRender = this.options.autoRender;
    renderer.keepAsStandIns(this.game);
  }
}
