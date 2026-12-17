import { expect, it } from "vitest";
import { fortAcoustics } from "./fort-acoustics";
import { fortVauxMap } from "./fort-vaux-map";

const at = (x: number, z: number) => fortAcoustics(fortVauxMap.fort!, { x, z });

it("distinguishes the Fort Vaux rooms using the listener position", () => {
  expect(at(-29, 0)).toEqual({ passage: 0, cistern: 0, yard: 0 });
  expect(at(-48, -17)).toEqual({ passage: 0, cistern: 0, yard: 0 });
  expect(at(-10, -16)).toEqual({ passage: 1, cistern: 0, yard: 0 });
  expect(at(0, -9)).toEqual({ passage: 1, cistern: 0, yard: 0 });
  expect(at(0, -6)).toEqual({ passage: 0, cistern: 1, yard: 0 });
  expect(at(0, 19)).toEqual({ passage: 0, cistern: 0, yard: 1 });
});

it("blends at the cistern and both yard thresholds", () => {
  expect(at(0, -7)).toEqual({ passage: 0.5, cistern: 0.5, yard: 0 });
  for (const side of [-1, 1]) {
    expect(at(side * 8.5, 19).yard).toBe(0);
    expect(at(side * 8, 19).yard).toBe(0.5);
    expect(at(side * 7.5, 19).yard).toBe(1);
  }
});
