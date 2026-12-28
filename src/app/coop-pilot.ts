// The scripted player ?coopReview=play puts at a co-op page's controls: the
// stand-ins that measure how hard missions and battles are, one kind a seat.
import { idle, type Command } from "../command";
import { DrillPilot } from "../coop/drill-pilot";
import { coopState } from "./coop-state";
import { coopSeats } from "../coop/protocol";
import { playsItself } from "../missions/director";
import { missionPlayers } from "../missions/stand-in";
import type { Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { standInKinds, standInPlayers } from "../stand-in-players";

export function coopPilot() {
  const recruit = new DrillPilot();
  const mission = missionPlayers(playsItself),
    battle = standInPlayers(new Map(coopSeats.map((seat) => [seat, standInKinds[seat % standInKinds.length]])));
  return (g: Game, p: Soldier): Command => {
    const { drill } = coopState,
      own = drill?.state.recruits.find((r) => r.id === p.id);
    if (drill && own) return recruit.command(g, p, drill.state.step, own.view.passed, drill.state.recruits[0] === own);
    const c = (g.mission ? mission(g, p) : battle(g, p)) ?? { ...idle(), yaw: p.yaw, pitch: p.pitch };
    // The page holds a person's look within this, and the room puts out whoever sends more.
    return { ...c, pitch: Math.max(-1.1, Math.min(1.1, c.pitch)) };
  };
}
