// Staged hits, deaths and kills for the render review.
import { buttons } from "./buttons";
import { idle } from "../command";
import { equipLoadout } from "../loadouts";
import { groundHeight } from "../map";
import type { Soldier } from "../sim-types";
import { eyeHeightOf } from "../crouch";
import { redeployTicks } from "../offensive";
import { renderReview } from "./params";
import { map } from "./page-map";
import { setReviewManual, keys, setPreferredFirstPerson, game, setYaw, setPitch, renderer } from "./battle-state";
import { setChosenLoadout } from "./kit-choice";
import { start } from "./battle-flow";
import { handle } from "./battle-events";
import { hud } from "./hud-host";
import { advanceReview } from "./frame";

export function combatReview(stage: string) {
  if (!renderReview || map.id !== "railhead" || !["hit", "dying", "death", "respawn", "assist", "kill"].includes(stage))
    throw Error("Unknown combat review");
  setReviewManual(true);
  keys.clear();
  buttons.triggerDown =
    buttons.fire =
    buttons.aim =
    buttons.reload =
    buttons.mantle =
    buttons.grenade =
    buttons.smoke =
    buttons.melee =
      false;
  buttons.pendingEquip = buttons.pendingArtillery = undefined;
  buttons.pendingRedeploy = false;
  setPreferredFirstPerson(true);
  setChosenLoadout("rifleman");
  start();
  game.commandOverride = () => idle();
  const player = game.localPlayer,
    ally = game.players[1],
    enemy = game.players[game.teamSize];
  // An open lane in Railhead's north-west corner, clear of both spawns.
  for (const [p, x, z] of [
    [player, -20, -1],
    [ally, -17, -1],
    [enemy, -20, -13],
  ] as const) {
    // The training rifle takes four rounds to kill, so one hit leaves a wound to show.
    const faction = p.faction;
    p.faction = "trainingBlue";
    equipLoadout(p, "rifleman", "trainer");
    p.faction = faction;
    Object.assign(p, {
      x,
      y: groundHeight(x, z, map),
      z,
      vx: 0,
      vz: 0,
      protectedUntil: 0,
      command: { ...idle(), firstPerson: p.id === game.localPlayerId },
    });
  }
  if (stage === "death" || stage === "dying") {
    game.selectLoadout(player, "marksman");
    buttons.aim = true;
  }
  setYaw((player.yaw = 0));
  setPitch((player.pitch = 0));
  renderer.remember(game);
  const shoot = (source: Soldier, target: Soldier, count: number) => {
    for (let i = 0; i < count; i++) {
      if (game.tick < source.nextShot) advanceReview(source.nextShot - game.tick);
      const dx = target.x - source.x,
        dz = target.z - source.z;
      source.yaw = Math.atan2(dx, -dz) - source.recoilYaw;
      source.pitch = Math.atan2(target.y + 1.1 - source.y - eyeHeightOf(source), Math.hypot(dx, dz)) - source.recoilPitch;
      if (source.id === 0) {
        setYaw(source.yaw);
        setPitch(source.pitch);
      }
      // Sights up, so the review round is aimed rather than spread from the hip.
      source.aimMotion = { tick: -1e9, from: 1, to: 1, duration: 6 };
      const hp = target.hp;
      game.events = [];
      game.fire(source);
      for (const e of game.events) handle(e);
      advanceReview(2);
      if (target.hp >= hp) throw Error("Combat review round did not hit its target");
    }
  };
  if (stage === "assist") {
    shoot(player, enemy, 1);
    shoot(ally, enemy, 3);
  } else if (stage === "kill") shoot(player, enemy, 4);
  else {
    shoot(enemy, player, stage === "hit" ? 1 : 4);
    if (stage !== "hit") advanceReview(stage === "respawn" ? redeployTicks : stage === "dying" ? 1 : 20);
  }
  renderer.remember(game);
  hud(performance.now());
  return { hp: player.hp, assists: player.assists, tick: game.tick };
}
