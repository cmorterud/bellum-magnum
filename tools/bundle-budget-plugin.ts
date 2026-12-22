// The game's download, measured on every build, and a ceiling on it.
//
// A first visit downloads the landing page's boot code, then the game:
// everything reachable from src/boot.ts, its dynamic import of main.ts
// included. Portal players leave while that loads, so it must not creep up
// unnoticed. The build fails when a total passes its budget below.
//
// Raising a budget is fine when the extra weight is worth it: change the
// number here in the same PR, and say in the PR why. BUNDLE_BUDGET=off skips
// the check (the report still prints).
//
// PlayCanvas and the physics engine get chunks of their own (vendorChunk) so
// their file names only change when those packages do: a returning player
// re-downloads only the game's own code after a deploy, not all of it.
import { gzipSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/** Gzipped kilobytes (1024 bytes). Set 2026-12-18 about 5% over the build then (boot 5.5, game 1681, own code 722). */
export const bundleBudgets = {
  /** The boot entry and what it imports statically: the landing's first screen. */
  bootKb: 12,
  /** Every chunk a visit to the game can load (boot + game + vendors).
   * 1780 with the own-code raise for the first-person hands below. */
  // 1820 since the WebGPU port (?gpu=webgpu) took it from 1760 to 1790: the
  // engine's WebGPU shaders (24 KB) and the twins of ours (6 KB).
  // 1840 with the own-code raise for the battlefield polish below.
  gameKb: 1840,
  /** The game's own code (all of the above but PlayCanvas and the physics engine).
   * 780 since the artillery round 1 (PR 579: field glasses, shell shock,
   * shrapnel and smoke shells) took it to 762 KB. 800 since TAA and eye
   * adaptation (PRs 609, 610: two GLSL resolves shipped as strings) reached
   * 780 with the day's other merges. 820 since the first-person hands and
   * sleeves (PR 632: meshes generated in code, no model download) reached 802.
   * 840 since the battlefield polish of 2026-12-22 (turf, leaf crowns, walls
   * and landmark shapes, all generated in code) reached 824. */
  ownCodeKb: 840,
};

/** Which vendor chunk a module goes in, or undefined to leave it to Rollup. */
export function vendorChunk(id: string): string | undefined {
  // Vite's dynamic-import helper: PlayCanvas uses it too, and left alone it
  // lands in the PlayCanvas chunk, which the landing's boot code then has to
  // load before anything else (2 MB for a 1 KB helper).
  if (id.includes("vite/preload-helper")) return "preload-helper";
  if (/[\\/]node_modules[\\/]playcanvas[\\/]/.test(id)) return "playcanvas";
  if (/[\\/]node_modules[\\/]sync-ammo[\\/]/.test(id)) return "physics-engine";
  return undefined;
}

export interface ChunkInfo {
  fileName: string;
  name: string;
  isEntry: boolean;
  facadeModuleId: string | null;
  imports: string[];
  dynamicImports: string[];
  bytes: number;
  gzipBytes: number;
}

export interface BudgetReport {
  bootKb: number;
  gameKb: number;
  ownCodeKb: number;
  chunks: { file: string; kb: number; gzipKb: number }[];
  over: string[];
}

const kb = (bytes: number) => Math.round(bytes / 102.4) / 10;

/** Sizes of what the entry (its module path, or the end of it) loads, checked against budgets. */
export function budgetReport(chunks: ChunkInfo[], entrySuffix: string, budgets = bundleBudgets): BudgetReport {
  const byFile = new Map(chunks.map((c) => [c.fileName, c]));
  const entry = chunks.find((c) => c.isEntry && c.facadeModuleId?.replace(/\\/g, "/").endsWith(entrySuffix.replace(/\\/g, "/")));
  if (!entry) throw new Error(`Bundle budget: no entry chunk for ${entrySuffix}`);
  const walk = (start: ChunkInfo, dynamic: boolean) => {
    const seen = new Set<string>();
    const stack = [start.fileName];
    while (stack.length) {
      const file = stack.pop()!;
      if (seen.has(file)) continue;
      seen.add(file);
      const c = byFile.get(file);
      if (!c) continue;
      stack.push(...c.imports, ...(dynamic ? c.dynamicImports : []));
    }
    return [...seen].map((f) => byFile.get(f)).filter((c): c is ChunkInfo => !!c);
  };
  const sum = (list: ChunkInfo[]) => list.reduce((s, c) => s + c.gzipBytes, 0);
  const boot = walk(entry, false);
  const game = walk(entry, true);
  const vendors = new Set(["playcanvas", "physics-engine"]);
  const own = game.filter((c) => !vendors.has(c.name));
  const report: BudgetReport = {
    bootKb: kb(sum(boot)),
    gameKb: kb(sum(game)),
    ownCodeKb: kb(sum(own)),
    chunks: game.sort((a, b) => b.gzipBytes - a.gzipBytes).map((c) => ({ file: c.fileName, kb: kb(c.bytes), gzipKb: kb(c.gzipBytes) })),
    over: [],
  };
  if (report.bootKb > budgets.bootKb) report.over.push(`landing boot ${report.bootKb} KB > ${budgets.bootKb} KB`);
  if (report.gameKb > budgets.gameKb) report.over.push(`whole game ${report.gameKb} KB > ${budgets.gameKb} KB`);
  if (report.ownCodeKb > budgets.ownCodeKb) report.over.push(`game's own code ${report.ownCodeKb} KB > ${budgets.ownCodeKb} KB`);
  return report;
}

interface RollupChunkLike {
  type: "chunk" | "asset";
  fileName: string;
  name?: string;
  isEntry?: boolean;
  facadeModuleId?: string | null;
  imports?: string[];
  dynamicImports?: string[];
  code?: string;
}

/** Vite plugin: reports the game's gzipped download after each build and fails it over budget. */
export function bundleBudgetPlugin(options: { entry: string; reportFile?: string; enforce?: boolean }) {
  return {
    name: "bundle-budget",
    apply: "build" as const,
    generateBundle(_: unknown, bundle: Record<string, RollupChunkLike>) {
      const chunks: ChunkInfo[] = Object.values(bundle)
        .filter((c) => c.type === "chunk")
        .map((c) => ({
          fileName: c.fileName,
          name: c.name ?? "",
          isEntry: !!c.isEntry,
          facadeModuleId: c.facadeModuleId ?? null,
          imports: c.imports ?? [],
          dynamicImports: c.dynamicImports ?? [],
          bytes: Buffer.byteLength(c.code ?? ""),
          gzipBytes: gzipSync(c.code ?? "", { level: 9 }).length,
        }));
      const report = budgetReport(chunks, options.entry);
      const b = bundleBudgets;
      console.log(
        `\nGame download (gzip): landing boot ${report.bootKb}/${b.bootKb} KB, whole game ${report.gameKb}/${b.gameKb} KB, own code ${report.ownCodeKb}/${b.ownCodeKb} KB`,
      );
      if (options.reportFile) {
        mkdirSync(dirname(options.reportFile), { recursive: true });
        writeFileSync(options.reportFile, JSON.stringify({ budgets: b, ...report }, null, 1));
      }
      if (report.over.length && options.enforce !== false)
        throw new Error(
          `Bundle budget exceeded: ${report.over.join("; ")}. Make the download smaller, or raise the budget in tools/bundle-budget-plugin.ts and say why in the PR (BUNDLE_BUDGET=off skips this check).`,
        );
    },
  };
}
