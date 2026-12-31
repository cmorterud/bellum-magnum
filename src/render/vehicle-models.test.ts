import { readFileSync } from "node:fs";
import { afterEach, expect, it, vi } from "vitest";
import { battlefields } from "../battlefields";
import { withGunCars } from "../gun-cars";
import { askForModel } from "../model-files";
import { askForVehicles, vehicleModel, vehiclesOf } from "./vehicle-models";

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

it("shows today's shapes without the switch", () => {
  vi.stubGlobal("location", { search: "?blender=0" });
  askForVehicles(map("sawmill"));
  expect(vehicleModel("patrol_car")).toBeUndefined();
});
