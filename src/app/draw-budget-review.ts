// The scenes tools/draw-budget.mjs counts triangles in (review-hooks.ts): the
// player at each flag in turn, with everyone on the battlefield standing round
// him. They are laid out rather than fought, so the count only moves when what
// is drawn does: a change to the bots leaves it alone.
import { idle } from "../command";
import { bodyBlocked, supportHeight, type MapDefinition } from "../map";
import { dead } from "../horde/crowd";
import { hordeRules } from "../horde/plan";
import { packCrowd } from "../horde/wire";
import type { Renderer } from "../rendering";
import type { Game } from "../simulation";

interface ReviewPage {
  readonly game: Game;
  readonly map: MapDefinition;
  readonly renderer: Renderer;
  preferredFirstPerson: boolean;
  reviewManual: boolean;
  yaw: number;
  pitch: number;
}

/** Metres from the player to the nearest and the farthest man round him: within the 40 m where men are drawn in full, and past it. */
const crowd = { near: 4, far: 60 };
const goldenAngle = Math.PI * (3 - Math.sqrt(5));
/** Where man `i` of `count` stands from the middle: a sunflower's seeds, as many to every square metre. */
export function crowdPlace(i: number, count: number) {
  const r = Math.sqrt(crowd.near ** 2 + ((i + 0.5) / count) * (crowd.far ** 2 - crowd.near ** 2)),
    a = i * goldenAngle;
  return { x: Math.cos(a) * r, z: Math.sin(a) * r };
}

/** The clear place nearest to a point, on the floor at about height `level`. */
function footing(x: number, z: number, level: number | undefined, map: MapDefinition) {
  const top = level === undefined ? Infinity : level + 0.5,
    floor = (px: number, pz: number) => supportHeight(px, pz, map, top, 0.3);
  for (let ring = 0; ring <= 6; ring++)
    for (let k = 0; k < (ring ? 8 : 1); k++) {
      const px = x + Math.cos((k * Math.PI) / 4) * ring,
        pz = z + Math.sin((k * Math.PI) / 4) * ring,
        y = floor(px, pz);
      if (!bodyBlocked(px, pz, y, 0.5, map)) return { x: px, y, z: pz };
    }
  return undefined;
}

/** As many of the dead as ever come at once, round the same flag. */
function standHorde(game: Game, map: MapDefinition, flag: { x: number; z: number }) {
  const { crowd: them, horde } = game;
  if (!them || !horde) return;
  them.top = hordeRules.crowdMost;
  for (let i = 0; i < them.top; i++) {
    const at = crowdPlace(i, them.top);
    them.state[i] = dead.run;
    them.x[i] = flag.x + at.x;
    them.z[i] = flag.z + at.z;
    them.y[i] = supportHeight(them.x[i], them.z[i], map, Infinity, 0.3);
  }
  horde.crowd = packCrowd(them, game.tick);
}

export const drawBudgetReview = (page: ReviewPage) => ({
  /** The flags to stand at; a mission without any is counted from where it starts. */
  places: () => (page.game.sectors.length ? page.game.sectors.map((s) => s.id) : ["start"]),
  /** Puts everyone round flag `id`, the player at it looking along `yaw`. */
  stand: (id: string, yaw: number, settle = true) => {
    const { game, map, renderer } = page,
      p = game.localPlayer,
      flag = game.sectors.find((s) => s.id === id);
    page.reviewManual = true;
    page.preferredFirstPerson = true;
    if (flag) {
      const level = (flag as { y?: number }).y,
        others = game.players.filter((q) => q !== p);
      Object.assign(p, footing(flag.x, flag.z, level, map) ?? { x: flag.x, z: flag.z });
      others.forEach((q, i) => {
        const at = crowdPlace(i, others.length),
          spot = footing(flag.x + at.x, flag.z + at.z, level, map);
        // No room there, so off the field's edge or inside a wall: beside the player instead.
        Object.assign(q, spot ?? { x: p.x, y: p.y, z: p.z }, { vx: 0, vz: 0, hp: 100, yaw: i, pitch: 0, command: idle() });
      });
    }
    if (flag) standHorde(game, map, flag);
    Object.assign(p, { hp: 100, vx: 0, vz: 0, yaw, pitch: -0.04, command: { ...idle(), firstPerson: true } });
    page.yaw = yaw;
    page.pitch = -0.04;
    renderer.remember(game);
    // Men far off change to their plain models one a frame.
    for (let i = 0; settle && i < game.players.length; i++) renderer.draw(game, 1, 1 / 30, false);
  },
  /** Draws the scene as it stands, with every shadow brought up to date at once: the dearest a frame gets. */
  draw: () => {
    page.renderer.scheduleShadowCascades = () => {
      const light = page.renderer.sun?.light;
      if (light?.castShadows && (light.numCascades > 1 || light.shadowUpdateOverrides))
        light.shadowUpdateOverrides = Array(light.numCascades).fill(1);
    };
    page.renderer.draw(page.game, 1, 1 / 30, false);
  },
});
