import { readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { chipOf, fitted, type Chip } from "./program-fit";
import { programsOf, type ProgramList } from "./program-list";

const list = JSON.parse(readFileSync(new URL("./program-list.json", import.meta.url), "utf8")) as ProgramList,
  [program] = programsOf(list, "railhead"),
  desktop: Chip = { floatFilterable: true, floatRenderable: true, colorAttachments: 8, platforms: ["DESKTOP"] };

test("on the chip the list was recorded on, a program stays as it is", () => {
  for (const each of programsOf(list, "railhead")) expect(fitted(each, desktop)).toEqual(each);
});

test("a program is headed with what the visitor's own chip can do, and nothing else of it changes", () => {
  const phone = fitted(program, { floatFilterable: false, floatRenderable: true, colorAttachments: 4, platforms: ["MOBILE", "IOS"] }),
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
  expect(chipOf(gl, "")).toEqual({ floatFilterable: false, floatRenderable: false, colorAttachments: 4, platforms: [] });
});
