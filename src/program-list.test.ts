import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { listed, listPrograms, programsOf, type ProgramList } from "./program-list";

const plain = {
    vertex: "#version 300 es\nin vec3 p;\nvoid main() {}",
    fragment: "#version 300 es\nvoid main() {}\n",
    attributes: { p: 0 },
  },
  tinted = { ...plain, fragment: "#version 300 es\n#define TINT\nvoid main() {}\n" };

test("a battlefield's programs come back as they were recorded, in its own order", () => {
  const list = JSON.parse(JSON.stringify(listPrograms({ mons: [plain, tinted, plain], verdun: [tinted] }))) as ProgramList;
  expect(programsOf(list, "mons")).toEqual([plain, tinted]);
  expect(programsOf(list, "verdun")).toEqual([tinted]);
  expect(list.programs).toHaveLength(2);
  expect(new Set(list.lines).size).toBe(list.lines.length);
  // Most programs are every battlefield's.
  expect(programsOf(list, "a map drawn since")).toEqual([plain, tinted]);
});

test("Low has programs of its own, for a battlefield the list doesn't know too", () => {
  const list = listPrograms({ [listed("mons", "high")]: [plain], [listed("mons", "low")]: [tinted] });
  expect(programsOf(list, listed("mons", "medium"))).toEqual([plain]);
  expect(programsOf(list, listed("mons", "low"))).toEqual([tinted]);
  expect(programsOf(list, listed("a map drawn since", "low"))).toEqual([tinted]);
});

test("the list in the repository holds whole programs for every battlefield", () => {
  const list = JSON.parse(readFileSync(new URL("./program-list.json", import.meta.url), "utf8")) as ProgramList;
  expect(Object.keys(list.maps)[0]).toBe("spring-offensive");
  for (const map of Object.keys(list.maps).filter((name) => !name.startsWith("low:"))) expect(list.maps[listed(map, "low")]).toBeDefined();
  for (const map of Object.keys(list.maps)) {
    const programs = programsOf(list, map);
    expect(programs.length).toBeGreaterThan(30);
    for (const { vertex, fragment, attributes } of programs) {
      expect(vertex).toMatch(/^#version 300 es\n/);
      expect(fragment).toMatch(/^#version 300 es\n/);
      expect(Object.keys(attributes).length).toBeGreaterThan(0);
    }
  }
});
