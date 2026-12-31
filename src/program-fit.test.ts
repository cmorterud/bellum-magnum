import { Preprocessor } from "../node_modules/playcanvas/build/playcanvas/src/core/preprocessor.js";
import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { chipOf, fitted, type Chip } from "./program-fit";
import { programsOf, type ProgramList } from "./program-list";

const list = JSON.parse(readFileSync(new URL("./program-list.json", import.meta.url), "utf8")) as ProgramList,
  [program] = programsOf(list, "railhead"),
  desktop: Chip = { floatFilterable: true, floatRenderable: true, colorAttachments: 8, platforms: ["DESKTOP"], usedOutputsOnly: false };

test("on the chip the list was recorded on, a program stays as it is", () => {
  for (const each of programsOf(list, "railhead")) expect(fitted(each, desktop)).toEqual(each);
});

test("a program is headed with what the visitor's own chip can do, and nothing else of it changes", () => {
  const phone = fitted(program, {
      floatFilterable: false,
      floatRenderable: true,
      colorAttachments: 4,
      platforms: ["MOBILE", "IOS"],
      usedOutputsOnly: false,
    }),
    lines = program.fragment.split("\n"),
    own = phone.fragment.split("\n");
  expect(lines.filter((line) => !own.includes(line))).toEqual([
    ...[4, 5, 6, 7].flatMap((i) => [`#define COLOR_ATTACHMENT_${i}`, `#define outType_${i} vec4`]),
    ...[4, 5, 6, 7].map((i) => `layout(location = ${i}) out highp outType_${i} pcFragColor${i};`),
    "#define CAPS_TEXTURE_FLOAT_FILTERABLE",
    "#define PLATFORM_DESKTOP",
  ]);
  expect(own.filter((line) => !lines.includes(line))).toEqual(["#define PLATFORM_MOBILE", "#define PLATFORM_IOS"]);
  expect(phone.attributes).toEqual(program.attributes);
});

test("the platform is named as the engine names it", () => {
  const gl = { getExtension: () => null, getParameter: () => 4 } as unknown as WebGL2RenderingContext,
    named = (userAgent: string) => chipOf(gl, userAgent).platforms;
  expect(named("Mozilla/5.0 (Linux; Android 14; Pixel 8)")).toEqual(["MOBILE", "ANDROID"]);
  expect(named("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toEqual(["MOBILE", "IOS"]);
  expect(named("Mozilla/5.0 (X11; CrOS x86_64 14541.0.0)")).toEqual(["DESKTOP"]);
  expect(chipOf(gl, "")).toEqual({
    floatFilterable: false,
    floatRenderable: false,
    colorAttachments: 4,
    platforms: [],
    usedOutputsOnly: false,
  });
  const trimmed = (userAgent: string) => chipOf(gl, userAgent).usedOutputsOnly;
  expect(trimmed("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)")).toBe(true);
  expect(trimmed("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(true);
  expect(trimmed("Mozilla/5.0 (Windows NT 10.0; Win64; x64)")).toBe(false);
});

test("on a Mac the outputs nobody writes to are left out, as the engine itself leaves them out", () => {
  for (const each of Object.keys(list.maps).flatMap((map) => programsOf(list, map))) {
    const byEngine = Preprocessor.stripUnusedColorAttachments(each.fragment, { stripUnusedColorAttachments: true });
    expect(fitted(each, { ...desktop, usedOutputsOnly: true }).fragment).toBe(byEngine);
  }
  expect(fitted(program, { ...desktop, usedOutputsOnly: true }).fragment).not.toBe(program.fragment);
});
