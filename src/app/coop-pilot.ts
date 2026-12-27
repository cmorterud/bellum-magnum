// The scripted player ?coopReview=play puts at a co-op page's controls: the
// stand-ins that measure how hard missions and battles are, one kind a seat.
import { idle, type Command } from "../command";
import { coopSeats } from "../coop/protocol";
import { playsItself } from "../missions/director";
import { missionPlayers } from "../missions/stand-in";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { standInKinds, standInPlayers } from "../stand-in-players";

export function coopPilot() {
  const mission = missionPlayers(playsItself),
    battle = standInPlayers(new Map(coopSeats.map((seat) => [seat, standInKinds[seat % standInKinds.length]])));
  return (g: Game, p: Soldier): Command => (g.mission ? mission(g, p) : battle(g, p)) ?? { ...idle(), yaw: p.yaw, pitch: p.pitch };
}
