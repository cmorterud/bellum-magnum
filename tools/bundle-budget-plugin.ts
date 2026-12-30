// The game's download, measured on every build, and a ceiling on it.
//
// A visit downloads the website (src/boot.ts and what it imports) and, on
// Deploy, a battle: src/main.ts, the solo battle's client, all they import and
// the workers they start. Portal players leave while that loads, so neither may
// creep up unnoticed. What is fetched only when someone asks for it (training,
// missions, a battlefield in the worker) is counted apart. The build fails when
// a total passes its budget below.
//
// Raising a budget is fine when the extra weight is worth it: change the
// number here in the same PR, and say in the PR why. BUNDLE_BUDGET=off skips
// the check (the report still prints). First see whether the new code can be
// fetched when it is needed instead (src/training-pack.ts, src/missions/scripts.ts).
//
// PlayCanvas and the physics engine get chunks of their own (vendorChunk) so
// their file names only change when those packages do: a returning player
// re-downloads only the game's own code after a deploy, not all of it.
import { gzipSync } from "node:zlib";
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname } from "node:path";

/** Gzipped kilobytes (1024 bytes). Set 2026-12-22, when the workers were first counted, about 3% over the build then.
 * Raised together again that evening (battle from 2180, own code from 1324), with the great moment of each big map (7 KB on both
 * sides), when soldiers, missions, Mons and voices had filled the first room and changes to come had none left.
 * Raised together on 2026-12-27 (battle 2148, own code 1292, later 320) for two days of fourteen changes side by side:
 * each passes alone, and two that both fit the last 3 KB stop the deploy once merged. To be set 1% over the build after.
 * Raised together again on 2026-12-28 (battle 2200, own code 1344, later 370) for the airfield, aces and clouds of the Dawn
 * Patrol, the drains of Lights Out, the vote for the next map, squad entry and the others' ranks (5 KB on both sides, 6 KB later),
 * with room for the last day's changes. */
export const bundleBudgets = {
  /** The boot entry and what it imports statically: the whole website, home, co-op and PvP pages alike.
   * Up from 83 for what the loading screen tells a newcomer: his goal and the six keys.
   * Up from 84, which main had reached to the last tenth: the name of one more file to fetch took it over.
   * Up from 85 for what each visit says about its loading (src/visits.ts): it has to be there before the
   * game is, or a battle that never opens would go unheard.
   * Up from 89 for finding out whether this is a basic computer (src/basic-computer.ts), 0.3 KB: the page shows the battle it starts with;
   * and for the door to the phone version (src/phone-visit.ts), 0.2 KB, whose page and controls are fetched only on ?phone=1.
   * Up from 90: the two and the loading steps (src/loading-steps.ts) each fitted alone, and came to 90.1 KB together on main.
   * Up from 91: what players do in a battle (PR 1169) filled it, and it came to 91.1 KB under the longer addresses of a PR's preview;
   * and for the five classes on the PvP page, with their guns inside them (src/soldier-classes.ts), 0.6 KB.
   * Up from 92 for the Assault class and its three rifles, 1.2 KB: the site reads the same table of weapons as the battle.
   * Up from 93, which main filled to the last 0.1 KB: the names of the files the aeroplane's gun is fetched from came to 93.1.
   * Up from 94, which the links that tell clips apart (src/visits.ts) filled: one more saved key and the name of the file
   * the question after a battle is fetched from came to 94.1 under a preview's longer addresses. */
  bootKb: 95,
  /** What a visitor who deploys to a battle has fetched: website, game, engine, physics and every worker.
   * Up from 2130 for the cavalry charge's rules, which the bots' worker and the page both hold.
   * Up from 2138 for the raid of Lights Out: its ground, the gong and the notices are the page's. Down from
   * 2140 when the Dawn Patrol's country, machines and dials moved out of every battle (src/flight/kit.ts).
   * Up from 2122 for the 1.2 KB that src/seat-cover.ts and its like added to our own code. Up from 2124
   * for the mortar's map, below. Up from 2128 for Changing Orders, and from 2136 for the scenes between phases, below.
   * Up from 2143 for the missions' shared director, below, from 2225 for the build's workers, below, and from 2272
   * for the ground they shape while the visitor still reads the website (src/field-survey.ts).
   * Up from 2290 for the engine changes that load a battle sooner (src/engine/render/late-upload.ts).
   * Up from 2296, reached to within 0.2 KB, for the turrets of Gallipoli's ships, below.
   * Up from 2298 for the church tower's statue and stones, below.
   * Up from 2300 for Basic training with a friend, below, and from 2302 for squad jobs.
   * Up from 2309 for the same visit events as the website's, and each minute of play (src/visit-minutes.ts).
   * Up from 2313 for a squad's jobs about men, below,
   * and from 2320 for scenery that can be laid on Ypres's bent front (src/ypres-bend-point.ts), 3 KB,
   * and from 2324 for a phone's battle, below.
   * Up from 2325, which main had reached to within 0.3 KB, for where a loading's time went (src/loading-steps.ts),
   * 0.2 KB: it watches from the first moment, so it can't be fetched later.
   * Up from 2326 for the comic look on trial (src/engine/render/comic-look.ts), 4 KB,
   * and from 2330 for squads that come round behind a flag together (src/ai/section.ts), 1 KB.
   * Up from 2331, which main had reached to within 0.1 KB, for a field gun that turns with the mouse (src/gun-look.ts), 0.2 KB,
   * and from 2332 for weak computers that begin on plain surfaces (src/plain-surfaces.ts), 2 KB, which spares them half of the wait,
   * and from 2334 for what a player does in a battle (src/battle-notes.ts), 1 KB: it counts from the first moment.
   * Up from 2335 for the class a death card suggests (src/class-hint.ts), 0.6 KB: it is wanted the moment he falls.
   * Up from 2336 for the Assault class: three rifles with their models, reloads and voices, 3 KB.
   * Up from 2340 for a section that rides in the car (src/section-ride.ts), 1 KB on both sides.
   * Up from 2342 for the cheaper ground and light of a weak computer (src/plain-ground.ts), 2 KB: chosen before anything is drawn.
   * Up from 2344 for the maps and modes offered on the results (src/app/next-battle-view.ts), under 1 KB:
   * they have to be there when a battle ends, even if a release has replaced the files meanwhile,
   * and for bots that ride along with players who share a side (src/section-ride.ts), 0.5 KB.
   * Up from 2346 for a turn at the aeroplane's gun (src/gunship.ts, src/gunner-turn.ts), 7 KB on both sides: flying her was only in the
   * mission's download before. She herself still comes later.
   * Up from 2354 for comrades who step aside and a parachute jumper's own pose (src/render/make-way.ts, jumper-pose.ts), 1 KB:
   * both are part of drawing any soldier.
   * Up from 2355, which main had filled to within 0.2 KB, for the way to the one question after a battle (src/app/results.ts), 0.3 KB:
   * the question itself (src/app/survey-view.ts) is fetched once the results are up. */
  battleKb: 2356,
  /** The game's own code in that (all but PlayCanvas and the physics engine). The solo battle's worker
   * holds its own copy of the simulation, so code both sides use counts twice, as it downloads.
   * Up from 1235 for Fort Vaux on three levels: its rules (lamps, sandbag walls, the plan
   * of each floor) run on both sides, 10 KB in all. Up from 1245 for Mons as a city: its fronts,
   * spires, trams and barricades, and the bots' house fighting on both sides, 5 KB in all. Up from 1250 for the attack
   * going over in waves (src/ai/wave.ts), on both sides, 3 KB in all. Up from 1255 for the men who form
   * up on a player's whistle (src/muster.ts), on both sides, 4 KB in all. Up from 1259 for
   * the defenders' line and the attack's big push (src/ai/stand.ts, src/ai/wave.ts), on both sides, 4 KB in all.
   * Up from 1263 for the cavalry charge at Beersheba: the horse's paces, his wounds and the ride's rules on both
   * sides, 19 KB in all. Up from 1282 for the raid of Lights Out, 1 KB. Down from 1284 with the Dawn
   * Patrol's drawing fetched only with it. Up from 1267 for cover, boards, roofs and wire that
   * stand on the ground they are over (src/seat-cover.ts), 1.2 KB. Up from 1269 for the map the mortar is
   * laid on (src/app/mortar-map.ts), which any battle can call for. Up from 1270 for the bots'
   * room to stand (src/bot-elbow-room.ts), on both sides. Up from 1272 for Changing Orders (src/orders.ts, src/bot-orders.ts,
   * src/orders-hud.ts): its rules and bots on both sides, and what the HUD says, 7 KB in all. Up from 1280 for the scenes
   * between phases (src/phase-scenes.ts), their rules on both sides and the falling tower on the page, 7 KB in all.
   * Up from 1287 for the rhythm and variety of missions (src/missions/pacing.ts), on both sides, and starting again from
   * the last big step, which follows. Up from 1368 for the workers that shape and paint the ground, the sky and the
   * player's hands while the page builds the rest (src/surface-bake.worker.ts): they hold their own copy of that code,
   * 22 KB, and take seconds off every wait for a battle. That leaves 1% for the rest of the second round, side by side as before.
   * Up from 1391 for the shapes of the buildings, which those workers now make as well: 22 KB,
   * and from 1415 for the end of a battle on the field (src/battle-close.ts), which has to start on the tick that decides it.
   * Up from 1420 for the ground shaped ahead (src/field-survey.ts), 1 KB, with room for the freezes still to come out of loading.
   * Up from 1432 for textures drawn with 40% less work (tables, colours mixed in place): 1 KB on each side.
   * Up from 1436 for pictures that wait for the graphics driver (src/surface-bake.ts) and programs shared between
   * materials (src/engine/render/one-program.ts), 1 KB, and headroom for the fixes of the round's last day.
   * Up from 1440, which main had all but reached, for where Gallipoli's ships lie and the turrets that turn on them, 0.3 KB.
   * Up from 1442 for the statue on the church tower, sculpted (src/gilded-virgin.ts), and the piles of stone the tower leaves,
   * 2 KB. Up from 1444 for what a page needs to follow the course a squad's room runs (src/coop/drill.ts), 1 KB,
   * and from 1446 for controllers the browser doesn't know (src/engine/gamepad.ts) and their button names, 1.5 KB.
   * Up from 1448 for a co-op squad's jobs (src/squad-job.ts): their rules, the bots that guard the gun, and what is shown, 5 KB.
   * Up from 1454 for the same, 0.6 KB.
   * Up from 1456 for the jobs about an officer and a lost patrol (src/job-men.ts), which the page and the solo battle's worker
   * both hold, with the walking they share with the stand-in players: 9 KB in all.
   * Up from 1467 for scenery that can be laid on Ypres's bent front (src/ypres-bend-point.ts), 3 KB,
   * and from 1470 for what a battle asks of a phone: its view held upright, its prompts, no mouse, 0.5 KB.
   * And from 1471 for the shaders of the comic look on trial (src/engine/render/comic-look.ts), 3 KB,
   * and from 1474 for squads that come round behind a flag together (src/ai/section.ts), 1 KB on both sides.
   * Up from 1475 for the setting that chooses the look (src/look-choice.ts), 0.4 KB,
   * and from 1476 for weak computers that begin on plain surfaces (src/plain-surfaces.ts), 2 KB,
   * and from 1478 for what a player does in a battle (src/battle-notes.ts), 1 KB,
   * and from 1479 for the class a death card suggests (src/class-hint.ts), 0.6 KB; it came to 1480.1 KB on GitHub.
   * Up from 1481 for the Assault class: three rifles with their models, reloads and voices, 3 KB.
   * Up from 1485 for a section that rides in the car (src/section-ride.ts), 1 KB on both sides,
   * and from 1487 for the cheaper ground and light of a weak computer (src/plain-ground.ts), 2 KB.
   * Up from 1489 for bots that ride along with players who share a side (src/section-ride.ts), 0.5 KB.
   * Up from 1490 for a turn at the aeroplane's gun (src/gunship.ts, src/gunner-turn.ts), 7.3 KB on both sides.
   * Up from 1498 for comrades who step aside and a jumper's pose (src/render/make-way.ts, jumper-pose.ts), 1 KB.
   * Up from 1499, which main filled to the last 0.2 KB, for which maps are light and which heavy on a weak computer (src/maps/map-card.ts), 0.3 KB. */
  ownCodeKb: 1500,
  /** All that is fetched only when it is needed. Up from 130 when Railhead's models,
   * and then the patrol car's and the slides', the Zeppelin's and Fort Vaux's, moved here out of
   * every other battle's download (src/render/map-models.ts), and from 165 when the duckboards
   * left an import cycle that had held the airship's layout in every battle, and from 170 for
   * St Eloi's own ground and layout, and from 175 for the streets of Mons, fetched with that map,
   * and from 181 for the cavalry charge: the horse, his gait and the town, fetched with its mission,
   * and from 212 for the guards, the patrol and the flares of Lights Out, fetched with the missions.
   * From 215 when all that draws the Dawn Patrol moved here out of every battle, 35 KB, and its squadron joined it.
   * Up from 268 for the riders and horses in full detail and the Dawn Patrol's railway, tunnel and gun wagon.
   * Up from 272 for the raid's dugout, generator and searchlight, 6 KB,
   * and from 279 for the airship burning and breaking up: its rules, wreck and roar, fetched with that map.
   * Up from 289 for the Dawn Patrol's engine fire, ground crew and weather, 4 KB.
   * Up from 293 for the airship's engine car, bombs and wheel, and the ship she rams.
   * Up from 298 for the ride in to her on the wing, and its engine.
   * Up from 303 for the charge's guns and gunners, its camp and roadside, and a finer town at Beersheba, 6 KB,
   * all fetched with that mission. Up from 309 for the review hook that calls a scene between phases, 0.2 KB.
   * Up from 310 for what may happen in a mission from one go to the next (src/missions/charge-beats.ts), with room
   * for the other four missions to get theirs. Up from 345, which main passed with the places up close and Eye in the Sky
   * together, for those, the Dawn Patrol's second crew (5 KB) and the mission and map work still to merge by 2026-12-29.
   * Up from 385 for the models of Gallipoli's ships (src/fleet-mesh.ts), 5 KB, fetched with that battlefield alone.
   * Up from 392 for the course's steps with a friend at each one, 2 KB, fetched with the Training Grounds alone.
   * Up from 395 for the shoot house and the camp's own models (src/render/training-kit.ts), 29 KB, fetched with the
   * Training Grounds alone. The camp's old model came out of every battle to join them.
   * Up from 426 for the bent Ypres while it was on trial (src/ypres-bend.ts), 5 KB; every battle holds it now,
   * and from 429 for the phone version's page and touch controls (src/phone/), 4 KB, fetched on ?phone=1 alone.
   * Up from 434 for aeroplanes with real wings, 6 KB: the overhead ones' shapes are fetched after a battle has begun. */
  laterKb: 437,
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
  check("its own code", report.ownCodeKb, budgets.ownCodeKb);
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
      `\nDownload (gzip): website ${r.bootKb}/${b.bootKb} KB, a battle ${r.battleKb}/${b.battleKb} KB, its own code ${r.ownCodeKb}/${b.ownCodeKb} KB, fetched later ${r.laterKb}/${b.laterKb} KB`,
    );
    if (options.reportFile) {
      mkdirSync(dirname(options.reportFile), { recursive: true });
      writeFileSync(options.reportFile, JSON.stringify({ budgets: b, ...r }, null, 1));
    }
    if (r.over.length && options.enforce !== false)
      throw new Error(
        `Bundle budget exceeded: ${r.over.join("; ")}. Make the download smaller, fetch the new code when it is needed, or raise the budget in tools/bundle-budget-plugin.ts and say why in the PR (BUNDLE_BUDGET=off skips this check).`,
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
