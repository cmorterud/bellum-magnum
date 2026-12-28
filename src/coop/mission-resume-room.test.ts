import { expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { missionScript } from "../missions/scripts";
import { Game } from "../simulation";
import { applyCoopDestruction } from "./client";
import { loadCoopBattle } from "./maps";
import type { CoopMapId, CoopSetup } from "./protocol";
import { readChange } from "./protocol";
import { CoopRoom } from "./room";

// A squad that failed after the hole in the airship's deck started again from there. The room tore the deck
// before its first step and told nobody, so every page rejoined for the missing change, once a second, all round.
it.each<CoopMapId>(["zeppelin", "beersheba", "night-raid", "flanders-sky", "spring-offensive"])(
  "tells pages what a mission taken up part way has changed: %s",
  async (id) => {
    const { map, mode } = await loadCoopBattle(id, "mission");
    expect(mode).toBe("mission");
    const setup: CoopSetup = { map: id, tanks: false, rain: false, side: map.mission!.team, difficulty: "regular", mode };
    const steps = missionScript(map.mission!.id).steps!.map((s) => s.id);
    expect(steps.length).toBeGreaterThan(0);
    for (const step of steps) {
      const room = new CoopRoom(["rifleman", "rifleman"], undefined, setup, map, 0, 1, 0, 7, { step, seed: 7, spent: 3000, goes: 1 });
      const here = room.game.map.destruction!;
      const told = room.takeEvents().flatMap((e) => (e.type === "destruction" ? [e.change] : []));
      expect([step, told.length, room.changes]).toEqual([step, here.revision, here.revision]);
      // The page builds its battle on the untouched map, whether it was there from the start or rejoins.
      const page = new Game(new WorldCollision(map), true, 480, 12345, undefined, { map, humanPlayerIds: [0, 1], humanTeam: setup.side });
      expect(applyCoopDestruction(page, room.history().map(readChange))).toBe(true);
      const world = (g: Game) => ({
        revision: g.map.destruction!.revision,
        gone: Object.values(g.map.destruction!.objects)
          .filter((o) => o.stage === 2)
          .map((o) => o.id)
          .sort(),
      });
      expect(world(page)).toEqual(world(room.game));
    }
  },
);
