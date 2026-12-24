// The README's lines-of-code badge: every build counts the game's source and
// writes a shields.io endpoint (https://shields.io/badges/endpoint-badge) to
// badges/lines.json, so each production deploy brings the number up to date.
import { readdir, readFile } from "node:fs/promises";
import { join, resolve } from "node:path";

export const linesBadgePath = "badges/lines.json";
// The game and its co-op server. Tests, tools and docs are not counted.
const sourceFolders = ["src", "worker"];

export const isGameSource = (file: string) => /\.(ts|css)$/.test(file) && !/\.test\.ts$/.test(file);

export function countLines(text: string) {
  if (!text) return 0;
  return text.split("\n").length - (text.endsWith("\n") ? 1 : 0);
}

/** 175,976 lines read "175k": rounded down, so the badge never overstates. */
export const shortCount = (lines: number) => (lines < 1000 ? String(lines) : `${Math.floor(lines / 1000)}k`);

export const linesBadge = (lines: number) => ({ schemaVersion: 1, label: "lines of code", message: shortCount(lines), color: "blue" });

export async function gameLines(root: string) {
  let lines = 0;
  for (const folder of sourceFolders)
    for (const entry of await readdir(join(root, folder), { recursive: true, withFileTypes: true }))
      if (entry.isFile() && isGameSource(entry.name)) lines += countLines(await readFile(join(entry.parentPath, entry.name), "utf8"));
  return lines;
}

export function lineCountPlugin() {
  return {
    name: "line-count",
    apply: "build" as const,
    async generateBundle(this: { emitFile(file: { type: "asset"; fileName: string; source: string }): unknown }) {
      const lines = await gameLines(resolve(import.meta.dirname, ".."));
      this.emitFile({ type: "asset", fileName: linesBadgePath, source: `${JSON.stringify(linesBadge(lines))}\n` });
    },
  };
}
