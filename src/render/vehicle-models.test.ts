import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { battlefields } from "../battlefields";
import { flandersSkyMap } from "../flight-map";
import { withGunCars } from "../gun-cars";
import { askForModel } from "../model-files";
import { aeroplaneModel, aeroplanesOf, askForVehicles, fetchAeroplanes, vehicleModel, vehiclesOf } from "./vehicle-models";

afterEach(() => void vi.unstubAllGlobals());

const map = (id: string) => battlefields.find((m) => m.id === id)!,
  names = (id: string) => [...vehiclesOf(withGunCars(map(id)))].sort();

it("asks for the vehicles a battlefield has, and no others", () => {
  expect(names("spring-offensive")).toEqual(["a7v", "fk96", "mark_iv", "patrol_car", "qf18"]);
  expect(names("sawmill")).toEqual(["motorcycle", "patrol_car"]);
  expect(names("fort-vaux")).not.toContain("saint_chamond");
});

it("keeps one shape all battle, however late the model comes", async () => {
  vi.stubGlobal("location", { search: "?blender" });
  vi.stubGlobal("fetch", async (url: string) => {
    const file = readFileSync(`public/models/${url.split("/").at(-1)}`);
    return new Response(new Uint8Array(file));
  });
  askForVehicles(map("sawmill"));
  // Needed before it has come: made in code, and so it stays.
  expect(vehicleModel("motorcycle")).toBeUndefined();
  await Promise.all(["motorcycle", "motorcycle_wreck", "patrol_car", "patrol_car_wreck"].map(askForModel));
  expect(vehicleModel("motorcycle")).toBeUndefined();
  expect(vehicleModel("patrol_car")?.whole.get("body")).toBeDefined();
  expect(vehicleModel("patrol_car")?.wreck.indices.length).toBeGreaterThan(0);
  // The next battle has it from the start.
  askForVehicles(map("sawmill"));
  expect(vehicleModel("motorcycle")?.whole.get("wheel")).toBeDefined();
});

it("waits for a mission's aeroplanes, and never swaps one in later", async () => {
  vi.stubGlobal("location", { search: "?blender" });
  vi.stubGlobal("fetch", async (url: string) => new Response(new Uint8Array(readFileSync(`public/models/${url.split("/").at(-1)}`))));
  const patrol = flandersSkyMap;
  expect(aeroplanesOf(map("sawmill"))).toEqual([]);
  // Not over the airship's field when no mission is played there.
  expect(aeroplanesOf(map("zeppelin"))).toEqual([]);
  askForVehicles(patrol);
  expect(aeroplaneModel("scout_black")).toBeUndefined();
  await fetchAeroplanes(patrol);
  expect(aeroplaneModel("scout_black")).toBeUndefined();
  for (const name of aeroplanesOf(patrol).filter((n) => n !== "scout_black"))
    for (const part of ["body", "far"]) expect(aeroplaneModel(name)?.get(part)?.indices.length, `${name} ${part}`).toBeGreaterThan(0);
  // What hangs on its own hinge, and the men aboard.
  for (const part of ["glass", "rudder", "elevator", "propeller", "pilot", "observer"])
    expect(aeroplaneModel("bristol_flown")?.get(part), part).toBeDefined();
});

it("shows today's shapes without the switch", () => {
  vi.stubGlobal("location", { search: "?blender=0" });
  askForVehicles(map("sawmill"));
  expect(vehicleModel("patrol_car")).toBeUndefined();
});
