import { expect, test } from "vitest";
import { runtimeMap } from "../destruction";
import { pristineNavigation } from "../engine/nav/route-graph";
import { graph, navWorld } from "../navigation";
import { loadRoomBattle, prepareRoomBattle } from "./room-battle";

test("a room draws the routes before its battle", async () => {
  const { map } = await loadRoomBattle("fort-vaux", "map");
  prepareRoomBattle(map);
  const ready = pristineNavigation.get(navWorld(map));
  expect(ready).toBeDefined();
  // What the first bot to ask for a path gets: the routes already drawn.
  expect(graph(runtimeMap(map)).edges).toBe(ready!.edges);
});
