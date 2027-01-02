import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { expect, it } from "vitest";
import { createPhysicsWorld, loadPhysics, physicsMemory } from "./physics";

// Its own file: the library loads once in a page, and here as the page loads it.
it("has a long battle's memory from the start, so no crater makes it grow", async () => {
  const file = readFileSync(createRequire(import.meta.url).resolve("ammojs-typed/ammo.wasm.wasm"));
  await loadPhysics(`data:application/wasm;base64,${file.toString("base64")}`);
  const { Ammo } = globalThis as unknown as { Ammo: { HEAP8: Int8Array; btTriangleMesh: new () => object; destroy(o: object): void } };
  expect(Ammo.HEAP8.length).toBe(physicsMemory(false));
  createPhysicsWorld().destroy();
  const kept = Array.from({ length: 2000 }, () => new Ammo.btTriangleMesh());
  for (const mesh of kept) Ammo.destroy(mesh);
  expect(Ammo.HEAP8.length).toBe(physicsMemory(false));
});

it("starts smaller on a phone", () => expect(physicsMemory(true)).toBeLessThan(physicsMemory(false)));

it("says so when its file cannot be read", async () => {
  const { loadPhysics: again } = (await import(/* @vite-ignore */ `./physics?${"again"}`)) as typeof import("./physics");
  await expect(again("data:application/wasm;base64,AAAA")).rejects.toThrow();
});
