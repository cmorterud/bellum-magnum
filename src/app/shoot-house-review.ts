// Opens the shoot house at any position in a render review (review-hooks.ts):
// the run already so far on, that many ticks in, the player where a picture wants him.
import type { MapDefinition } from "../map";
import { groundHeight } from "../map";
import { idle } from "../command";
import type { Game } from "../simulation";
import type { TrainingSession } from "../training";

interface ReviewPage {
  training: TrainingSession | undefined;
  game: Game;
  map: MapDefinition;
  preferredFirstPerson: boolean;
  yaw: number;
  pitch: number;
  start(): void;
}
type Look = { x?: number; y?: number; z?: number; yaw?: number; pitch?: number };
export const shootHouseReview =
  (page: ReviewPage) =>
  (position = 0, ticks = 0, look: Look = {}) => {
    if (!page.training) throw Error("Not a training operation");
    page.training.startShoot();
    page.start();
    const house = page.training.shoot!,
      g = page.game,
      p = g.localPlayer;
    house.jump(g, position);
    if (look.x !== undefined && look.z !== undefined)
      Object.assign(p, { x: look.x, z: look.z, y: look.y ?? groundHeight(look.x, look.z, page.map) });
    for (let i = 0; i < ticks; i++) {
      const input = { ...idle(), yaw: look.yaw ?? p.yaw, pitch: look.pitch ?? 0, firstPerson: page.preferredFirstPerson };
      g.step(input);
      house.observe(g, input);
    }
    house.released = false;
    page.yaw = look.yaw ?? p.yaw;
    page.pitch = look.pitch ?? 0;
    return { position: house.position, state: house.state, time: house.time(g), x: p.x, y: p.y, z: p.z };
  };
