import { expect, it } from "vitest";
import { testYard, type MapDefinition } from "../map";
import { navWorld } from "../navigation";
import { dropOtherMaps, foughtOn } from "./maps";

it("lets go of every battlefield but the one being fought on, routes and all", () => {
  const field = (id: string) => ({ ...testYard, id }) as MapDefinition;
  const left = field("left"),
    playing = field("playing");
  const routes = [navWorld(left), navWorld(playing)];
  const maps = { "left:map": { map: left }, "playing:map": { map: playing } };
  dropOtherMaps(maps, playing);
  expect(Object.keys(maps)).toEqual(["playing:map"]);
  expect(navWorld(left)).not.toBe(routes[0]);
  expect(navWorld(playing)).toBe(routes[1]);
  expect(foughtOn.has("playing") && !foughtOn.has("left")).toBe(true);
});
