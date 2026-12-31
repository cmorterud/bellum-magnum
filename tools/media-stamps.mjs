// Knows which of the website's pictures and clips no longer show the game as
// it is. tools/media-stamps.json keeps two hashes beside each one, from the
// source it was filmed from:
//   own   its battlefield (tools/media-map-data.ts) and its camera and staging
//         (tools/map-preview-shots.mjs, tools/readme-set-pieces.mjs)
//   look  the drawing code, models and engine that every battlefield shares
// The README media workflow asks every few hours which maps changed (own) and
// every night what the shared look put out of date too.
//
//   node tools/media-stamps.mjs stale          maps' pictures whose own hash changed
//   node tools/media-stamps.mjs stale --look   those, the clips, and all that a changed look touches
//   node tools/media-stamps.mjs all            everything there is to film
//   node tools/media-stamps.mjs write verdun gameplay ...   stamp these as filmed from this source
// --readme counts the README's GIFs too: they are the same films as the clips,
// but four times the bytes, so they are kept up weekly and stamped apart.
// The first three print {"pictures":[],"clips":[],"heat":[]}, heat being the
// maps whose bot heatmap was played on an older layout.
// tools/map-previews.mjs and tools/readme-media.mjs stamp what they write into
// the repository's own folders themselves.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, transform } from "esbuild";
import { previewShots } from "./map-preview-shots.mjs";
import { setPieces } from "./readme-set-pieces.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const stampsFile = join(root, "tools/media-stamps.json");
const hash = (text) => createHash("sha256").update(text).digest("hex").slice(0, 12);
/** A shot or set piece as text, its functions included. */
const described = (shot) => JSON.stringify(shot, (_, value) => (typeof value === "function" ? String(value) : value));

/** The clips the README media workflow films; the link preview's stills are filmed by hand (tools/brand-images.mjs). */
export const clipPieces = setPieces.filter((piece) => !piece.social);
const kinds = ["pictures", "clips", "readme"];

/** What can't be seen: sound, words on the HUD, the network, and the menus' map cards. */
const unseen = /sound|audio|acoustics|(^|[/-])hud\.ts$|^src\/(ai|coop|net)\/|^src\/maps\/|^src\/battlefields\.ts$/;
/** Shapes and colours the rules use too, so the simulation loads them as well. */
const shownRules = /(look|shape|design|geometry|surface|layers|kinds|scatter|vegetation|dressing|forest)\.ts$/;

/** Battlefields with a mission and nothing else: what the mission does is in the picture. */
const missionFields = ["beersheba", "flanders-sky"];

/** Every file `entry` loads, by the bundler's own account of who imports whom. */
export function loadedBy(inputs, entry) {
  const found = new Set(),
    queue = [entry];
  while (queue.length) {
    const file = queue.pop();
    if (found.has(file) || !inputs[file]) continue;
    found.add(file);
    for (const next of inputs[file].imports) queue.push(next.path);
  }
  return found;
}

/** The files that decide how any battlefield looks: what the renderer loads and the simulation doesn't. */
export function lookFiles(inputs) {
  const rules = loadedBy(inputs, "src/simulation.ts");
  return [...loadedBy(inputs, "src/rendering.ts")]
    .filter((file) => file.startsWith("src/") && !unseen.test(file) && (!rules.has(file) || shownRules.test(file)))
    .sort();
}

/** Hashes files with comments, spacing and types gone, so only code that runs counts. */
async function hashSource(files) {
  const parts = await Promise.all(
    files.map(async (file) => {
      const { code } = await transform(readFileSync(join(root, file), "utf8"), {
        loader: file.endsWith(".json") ? "json" : "ts",
        minify: true,
      });
      return `${file}\n${code}`;
    }),
  );
  return hash(parts.join("\n"));
}
const filesUnder = (folder) =>
  readdirSync(join(root, folder), { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name).slice(root.length))
    .sort();

/** What every picture and clip would be stamped with if it were filmed now. */
export async function currentStamps() {
  const { metafile } = await build({
    absWorkingDir: root,
    entryPoints: ["src/rendering.ts", "src/simulation.ts"],
    bundle: true,
    write: false,
    metafile: true,
    format: "esm",
    outdir: "out",
    packages: "external",
    external: ["*.wasm"],
    logLevel: "error",
  });
  const engine = JSON.parse(readFileSync(join(root, "package-lock.json"), "utf8")).packages["node_modules/playcanvas"].version;
  const models = filesUnder("public/models").map((file) => file + hash(readFileSync(join(root, file))));
  const look = hash([await hashSource(lookFiles(metafile.inputs)), engine, ...models].join("\n"));
  const missions = await hashSource(
    ["src/missions", "src/flight", "src/cavalry"].flatMap(filesUnder).filter((file) => /(?<!\.test)\.ts$/.test(file) && !unseen.test(file)),
  );

  const work = mkdtempSync(join(tmpdir(), "media-stamps-"));
  let maps;
  try {
    const bundle = join(work, "maps.mjs");
    await build({
      absWorkingDir: root,
      entryPoints: ["tools/media-map-data.ts"],
      bundle: true,
      platform: "node",
      format: "esm",
      outfile: bundle,
      logLevel: "warning",
    });
    maps = JSON.parse(execFileSync("node", [bundle], { encoding: "utf8", maxBuffer: 1 << 26 }));
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  const own = (map, shot, staged) => {
    if (!maps[map]) throw Error(`No battlefield ${map} to film`);
    return hash([maps[map].hash, described(shot), staged ? missions : ""].join("\n"));
  };
  const clips = Object.fromEntries(
    clipPieces.map((piece) => [piece.name, { own: own(piece.map, piece, missionFields.includes(piece.map)), look }]),
  );
  return {
    pictures: Object.fromEntries(
      Object.entries(previewShots).map(([id, shot]) => {
        const map = shot.map ?? id;
        return [id, { own: own(map, shot, shot.mission || missionFields.includes(map)), look }];
      }),
    ),
    clips,
    readme: Object.fromEntries(clipPieces.filter((piece) => !piece.clipOnly).map((piece) => [piece.name, clips[piece.name]])),
    layouts: Object.fromEntries(Object.entries(maps).map(([id, map]) => [id, map.layouts])),
  };
}

/** What to film again: only maps that changed themselves, or with `look` everything out of date (`readme`: the GIFs too). */
export function staleMedia(stamped, now, { look = false, readme = false } = {}) {
  const changed = (kind) =>
    Object.keys(now[kind]).filter((id) => {
      const before = stamped[kind]?.[id];
      return before?.own !== now[kind][id].own || (look && before.look !== now[kind][id].look);
    });
  const clips = new Set([...(look ? changed("clips") : []), ...(readme ? changed("readme") : [])]);
  return { pictures: changed("pictures"), clips: Object.keys(now.clips).filter((id) => clips.has(id)) };
}

/** Maps whose bot heatmap (public/map-guide/heat) was played on another layout. */
export function staleHeat(layouts, heatOf) {
  return Object.keys(layouts).filter((id) => {
    if (id === "training") return false;
    const heat = heatOf(id);
    return Object.entries(layouts[id]).some(([mode, layout]) => heat?.modes?.[mode]?.layout !== layout);
  });
}

const read = (file) => (existsSync(file) ? JSON.parse(readFileSync(file, "utf8")) : {});

/** Marks pictures and clips as filmed from this source. A line each, so two pull requests rarely collide. */
export async function writeStamps(names, { readme = false } = {}) {
  const now = await currentStamps(),
    stamped = read(stampsFile),
    unknown = names.filter((name) => !now.pictures[name] && !now.clips[name]);
  if (unknown.length) throw Error("Nothing is filmed as " + unknown.join(", "));
  const text = kinds.map((kind) => {
    const filmed = kind === "readme" && !readme ? [] : names;
    const lines = Object.keys(now[kind])
      .sort()
      .map((id) => [id, filmed.includes(id) ? now[kind][id] : stamped[kind]?.[id]])
      .filter(([, stamp]) => stamp)
      .map(([id, { own, look }]) => `    ${JSON.stringify(id)}: { "own": "${own}", "look": "${look}" }`);
    return `  "${kind}": {\n${lines.join(",\n")}\n  }`;
  });
  writeFileSync(stampsFile, `{\n${text.join(",\n")}\n}\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  const [command, ...rest] = process.argv.slice(2),
    names = rest.filter((arg) => !arg.startsWith("--")),
    look = rest.includes("--look"),
    readme = rest.includes("--readme");
  if (command === "write") await writeStamps(names, { readme });
  else if (command === "stale" || command === "all") {
    const now = await currentStamps();
    const film =
      command === "all"
        ? { pictures: Object.keys(now.pictures), clips: Object.keys(now.clips) }
        : staleMedia(read(stampsFile), now, { look, readme });
    const heat = staleHeat(now.layouts, (id) => read(join(root, "public/map-guide/heat", id + ".json")));
    console.log(JSON.stringify({ ...film, heat }));
  } else throw Error("Usage: media-stamps.mjs stale [--look] [--readme] | all | write [--readme] <name>...");
}
