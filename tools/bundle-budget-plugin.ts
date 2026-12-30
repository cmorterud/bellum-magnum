// The game's download, measured on every build, and a ceiling on it.
//
// A visit downloads the website (src/boot.ts and what it imports) and, on
// Deploy, a battle: src/main.ts, the solo battle's client, all they import and
// the workers they start. Portal players leave while that loads, so neither may
// grow past what a visitor would notice. What is fetched only when someone asks
// for it (training, missions, a battlefield in the worker) is counted apart.
// The build fails when a total passes its limit below.
//
// The limits are waits, not the size of the last build, so ordinary changes
// never touch them. One that fails has made visitors wait: fetch the new code
// when it is needed instead (src/training-pack.ts, src/missions/scripts.ts),
// or find what came in by mistake. src/loads-later.test.ts keeps the big parts
// that not every battle needs out of it. BUNDLE_BUDGET=off skips the check
// (the report still prints).
//
// PlayCanvas and the physics engine get chunks of their own (vendorChunk) so
// their file names only change when those packages do: a returning player
// re-downloads only the game's own code after a deploy, not all of it.
import { gzipSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/** Kilobytes (1024 bytes) that arrive in a second: on an ordinary phone connection (10 Mbit/s), and on a slow one (1.6 Mbit/s). */
const perSecond = { phone: 10_000 / 8.192, slowPhone: 1_600 / 8.192 };

/** Gzipped kilobytes. Until 2026-12-30 these sat about 1% over the build and were raised in 62 changes in a week,
 * and two changes that each fitted could stop a release together. Now each is a wait that a visitor feels. */
export const bundleBudgets = {
  /** The whole website (home, co-op and PvP pages alike): there within a second even on a slow phone connection. 93 KB, half a
   * second, when this was set. */
  bootKb: Math.round(perSecond.slowPhone),
  /** All that a visitor who deploys to a battle has fetched: website, game, engine, physics and every worker. Within two and a half
   * seconds on an ordinary phone connection. 2355 KB, just under two seconds, when this was set. */
  battleKb: Math.round(perSecond.phone * 2.5),
  /** All that is fetched only when it is needed, together: within a second, though nobody fetches it all. 430 KB when this was set. */
  laterKb: Math.round(perSecond.phone),
};

/** What Deploy fetches beyond the boot entry, by the end of the module's path. */
export const battleModules = ["src/main.ts", "src/sim-worker/client.ts"];

/** Which vendor chunk a module goes in, or undefined to leave it to Rollup. */
export function vendorChunk(id: string): string | undefined {
  // Vite's dynamic-import helper: PlayCanvas uses it too, and left alone it
  // lands in the PlayCanvas chunk, which the website then has to
  // load before anything else (2 MB for a 1 KB helper).
  if (id.includes("vite/preload-helper")) return "preload-helper";
  if (/[\\/]node_modules[\\/]playcanvas[\\/]/.test(id)) return "playcanvas";
  if (/[\\/]node_modules[\\/]ammojs-typed[\\/]/.test(id)) return "physics-engine";
  return undefined;
}

export interface ChunkInfo {
  fileName: string;
  name: string;
  isEntry: boolean;
  facadeModuleId: string | null;
  imports: string[];
  dynamicImports: string[];
  /** Workers this chunk starts. */
  workers?: string[];
  bytes: number;
  gzipBytes: number;
}

export interface BudgetReport {
  bootKb: number;
  battleKb: number;
  /** Of the battle: all but PlayCanvas and the physics engine. The worker holds its own copy of the simulation, so code both use counts twice. */
  ownCodeKb: number;
  laterKb: number;
  chunks: { file: string; kb: number; gzipKb: number; later?: true }[];
  over: string[];
}

const kb = (bytes: number) => Math.round(bytes / 102.4) / 10;
const slashes = (path: string) => path.replace(/\\/g, "/");

/** Sizes of what the entry (its module path, or the end of it) loads, checked against budgets. */
export function budgetReport(chunks: ChunkInfo[], entrySuffix: string, budgets = bundleBudgets, battle = battleModules): BudgetReport {
  const byFile = new Map(chunks.map((c) => [c.fileName, c]));
  const from = (suffix: string) => chunks.find((c) => c.facadeModuleId && slashes(c.facadeModuleId).endsWith(slashes(suffix)));
  const entry = from(entrySuffix);
  if (!entry?.isEntry) throw new Error(`Bundle budget: no entry chunk for ${entrySuffix}`);
  // A module that stops being a chunk of its own would quietly leave the count.
  const deployed = battle.map((suffix) => {
    const c = from(suffix);
    if (!c) throw new Error(`Bundle budget: no chunk for ${suffix}`);
    return c;
  });
  const walk = (starts: ChunkInfo[], next: (c: ChunkInfo) => string[]) => {
    const seen = new Set<ChunkInfo>();
    const stack = [...starts];
    while (stack.length) {
      const c = stack.pop()!;
      if (seen.has(c)) continue;
      seen.add(c);
      stack.push(...next(c).flatMap((file) => byFile.get(file) ?? []));
    }
    return seen;
  };
  const sum = (list: Iterable<ChunkInfo>) => [...list].reduce((s, c) => s + c.gzipBytes, 0);
  const boot = walk([entry], (c) => c.imports);
  const now = walk([entry, ...deployed], (c) => [...c.imports, ...(c.workers ?? [])]);
  const all = walk([entry, ...deployed], (c) => [...c.imports, ...c.dynamicImports, ...(c.workers ?? [])]);
  const vendors = new Set(["playcanvas", "physics-engine"]);
  const report: BudgetReport = {
    bootKb: kb(sum(boot)),
    battleKb: kb(sum(now)),
    ownCodeKb: kb(sum([...now].filter((c) => !vendors.has(c.name)))),
    laterKb: kb(sum([...all].filter((c) => !now.has(c)))),
    chunks: [...all]
      .sort((a, b) => b.gzipBytes - a.gzipBytes)
      .map((c) => ({ file: c.fileName, kb: kb(c.bytes), gzipKb: kb(c.gzipBytes), ...(now.has(c) ? {} : { later: true as const }) })),
    over: [],
  };
  const check = (what: string, size: number, budget: number) => {
    if (size > budget) report.over.push(`${what} ${size} KB > ${budget} KB`);
  };
  check("website", report.bootKb, budgets.bootKb);
  check("a battle", report.battleKb, budgets.battleKb);
  check("fetched later", report.laterKb, budgets.laterKb);
  return report;
}

/**
 * The files a worker's built code imports, straight away and on demand. Vite
 * builds workers apart and hands them over as finished files, so their imports
 * are read from the code.
 */
export function workerImports(fileName: string, code: string) {
  const folder = fileName.slice(0, fileName.lastIndexOf("/") + 1);
  const files = (pattern: RegExp) => [...new Set([...code.matchAll(pattern)].map((m) => folder + m[1]))];
  return {
    imports: files(/(?:\bfrom|\bimport)\s*["']\.\/([\w.-]+\.js)["']/g),
    dynamicImports: files(/\bimport\(\s*["'`]\.\/([\w.-]+\.js)["'`]/g),
  };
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
  source?: string | Uint8Array;
}

export function chunkInfos(bundle: Record<string, RollupChunkLike>): ChunkInfo[] {
  type File = { c: RollupChunkLike; code: string; wasm?: Buffer };
  const files = Object.values(bundle).flatMap((c): File[] => {
    const code = c.type === "chunk" ? (c.code ?? "") : c.fileName.endsWith(".js") && c.source ? String(c.source) : undefined;
    // The physics engine is a WebAssembly file, fetched by the script that names it as a worker is started.
    if (c.fileName.endsWith(".wasm") && c.source) return [{ c, code: "", wasm: Buffer.from(c.source as Uint8Array) }];
    return code === undefined ? [] : [{ c, code }];
  });
  const base = (file: string) => file.slice(file.lastIndexOf("/") + 1);
  const pages = files.filter(({ c }) => c.type === "chunk");
  // The scripts pages start as workers, among all the files Vite built for workers.
  const started = files
    .filter(({ c }) => c.type === "asset" && pages.some(({ code }) => code.includes(base(c.fileName))))
    .map(({ c }) => c.fileName);
  return files.map(({ c, code, wasm }) => {
    const links =
      c.type === "asset" ? workerImports(c.fileName, code) : { imports: c.imports ?? [], dynamicImports: c.dynamicImports ?? [] };
    // A started script fetches the rest of its worker at once (src/sim-worker/sim.worker.ts says why it is apart).
    if (started.includes(c.fileName)) links.imports.push(...links.dynamicImports.splice(0));
    return {
      fileName: c.fileName,
      name: wasm ? "physics-engine" : (c.name ?? ""),
      isEntry: !!c.isEntry,
      facadeModuleId: c.facadeModuleId ?? null,
      ...links,
      workers: c.type === "asset" ? [] : started.filter((file) => code.includes(base(file))),
      bytes: Buffer.byteLength(wasm ?? code),
      gzipBytes: gzipSync(wasm ?? code, { level: 9 }).length,
    };
  });
}

/** Vite plugin: reports the game's gzipped download after each build and fails it over budget. */
export function bundleBudgetPlugin(options: { entry: string; reportFile?: string; enforce?: boolean }) {
  const report = (r: BudgetReport) => {
    const b = bundleBudgets;
    console.log(
      `\nDownload (gzip): website ${r.bootKb}/${b.bootKb} KB, a battle ${r.battleKb}/${b.battleKb} KB, of it the game's own code ${r.ownCodeKb} KB, fetched later ${r.laterKb}/${b.laterKb} KB`,
    );
    if (options.reportFile) {
      mkdirSync(dirname(options.reportFile), { recursive: true });
      writeFileSync(options.reportFile, JSON.stringify({ budgets: b, ...r }, null, 1));
    }
    if (r.over.length && options.enforce !== false)
      throw new Error(
        `Bundle budget exceeded: ${r.over.join("; ")}. A visitor would notice that wait: fetch the new code when it is needed, or find what came in by mistake (tools/bundle-budget-plugin.ts; BUNDLE_BUDGET=off skips this check).`,
      );
  };
  // Vite drops the HTML entry's own chunk before it hands over the workers'
  // files, so the chunks are kept from before and the files read after.
  let written: Record<string, RollupChunkLike> = {};
  return [
    {
      name: "bundle-budget:chunks",
      apply: "build" as const,
      generateBundle(_: unknown, bundle: Record<string, RollupChunkLike>) {
        written = Object.fromEntries(Object.entries(bundle).map(([file, c]) => [file, { ...c }]));
      },
    },
    {
      name: "bundle-budget",
      apply: "build" as const,
      generateBundle: {
        order: "post" as const,
        handler(_: unknown, bundle: Record<string, RollupChunkLike>) {
          report(budgetReport(chunkInfos({ ...written, ...bundle }), options.entry));
        },
      },
    },
  ];
}
