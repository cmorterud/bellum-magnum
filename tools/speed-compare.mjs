// Is this branch slower than the code it goes into? Plays the same battles on
// both (tools/room-bench.ts), the two at the same moment on the same machine,
// and compares the simulation's processor time and each player's download.
//   node tools/speed-compare.mjs <folder with the base's source> [--rounds 3]
// A battle's course follows from the code alone, so the download is exact. The
// time is not: each battle's fastest round counts, a slowdown has to be big,
// and it has to show again in a second set of rounds before the check fails.
import { execFile, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

/** The biggest attack at a full public battle, a forest at co-op size, a close village with everyone in it. */
export const battles = [
  { map: "spring-offensive", players: 32, warmup: 20, seconds: 15 },
  { map: "verdun", players: 4, warmup: 20, seconds: 20 },
  { map: "village", players: 32, warmup: 20, seconds: 15 },
];
/** How many times the base each may grow to. */
export const limits = { battleTime: 1.3, allTime: 1.2, download: 1.15 };

const fastest = (rounds) => Math.min(...rounds.map((r) => r.corePercent));

/** One battle's rounds on both sides, as rows to show and what went over its limit. */
export function judge(measured, allowed = limits) {
  const rows = measured.map(({ battle, base, head }) => ({
    map: battle.map,
    players: battle.players,
    base: fastest(base),
    head: fastest(head),
    time: fastest(head) / fastest(base),
    baseKb: base[0].kbPerSecondEach.raw,
    headKb: head[0].kbPerSecondEach.raw,
    download: head[0].kbPerSecondEach.raw / base[0].kbPerSecondEach.raw,
  }));
  const total = (side) => rows.reduce((sum, r) => sum + r[side], 0);
  const all = total("head") / total("base");
  const percent = (ratio) => `${ratio >= 1 ? "+" : ""}${Math.round((ratio - 1) * 100)}%`;
  const slow = rows
    .filter((r) => r.time > allowed.battleTime)
    .map((r) => `${r.map}: ${percent(r.time)} processor time (limit ${percent(allowed.battleTime)})`);
  if (all > allowed.allTime) slow.push(`all battles: ${percent(all)} processor time (limit ${percent(allowed.allTime)})`);
  const heavy = rows
    .filter((r) => r.download > allowed.download)
    .map((r) => `${r.map}: ${percent(r.download)} download a player (limit ${percent(allowed.download)})`);
  const table = [
    "| Battle | Share of a core, main | This PR | Change | KB/s a player, main | This PR | Change |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows.map(
      (r) =>
        `| ${r.map}, ${r.players} players | ${r.base.toFixed(1)}% | ${r.head.toFixed(1)}% | ${percent(r.time)} | ${r.baseKb} | ${r.headKb} | ${percent(r.download)} |`,
    ),
  ].join("\n");
  return { rows, all, slow, heavy, table };
}

/** The work counts (route searches, sight lines…) that moved most, to say where a slowdown comes from. */
export function changedWork(measured, least = 1.1) {
  return measured.flatMap(({ battle, base, head }) => {
    const before = base[0].counters ?? {},
      after = head[0].counters ?? {};
    return Object.keys(after)
      .filter((name) => before[name] >= 100 && after[name] / before[name] >= least)
      .sort((a, b) => after[b] / before[b] - after[a] / before[a])
      .slice(0, 5)
      .map((name) => `${battle.map}: ${name} ${before[name]} → ${after[name]}`);
  });
}

/** A line in the PR's description that accepts the slowdown, with why: "slower on purpose: <reason>". */
export const acceptedSlowdown = (description) => /^\s*slower on purpose:\s*(\S.*)$/im.exec(description ?? "")?.[1].trim();

const run = promisify(execFile);
async function main() {
  const root = resolve(fileURLToPath(import.meta.url), "../.."),
    baseRoot = resolve(process.argv[2] ?? "");
  const flagAt = process.argv.indexOf("--rounds"),
    rounds = flagAt > 0 ? Number(process.argv[flagAt + 1]) : 3;
  const say = (text) => {
    console.log(text);
    if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${text}\n`);
  };
  say("### Simulation speed against main\n");
  if (!existsSync(join(baseRoot, "tools/room-bench.ts"))) return say("Main has no room bench to compare with.");
  const out = join(root, "playtest-artifacts/speed");
  mkdirSync(out, { recursive: true });
  const bundle = (from, name) => {
    const file = join(out, `${name}.mjs`);
    const built = spawnSync(
      join(root, "node_modules/.bin/esbuild"),
      [
        "tools/room-bench.ts",
        "--bundle",
        "--platform=node",
        "--format=esm",
        "--minify-whitespace",
        `--outfile=${file}`,
        "--log-level=warning",
      ],
      { cwd: from, stdio: "inherit", shell: process.platform === "win32" },
    );
    if (built.status !== 0) throw Error(`The room bench does not build in ${from}`);
    return file;
  };
  const files = { base: bundle(baseRoot, "base"), head: bundle(root, "head") };
  const print = (file) => createHash("sha256").update(readFileSync(file)).digest("hex");
  if (print(files.base) === print(files.head)) return say("The simulation's code is the same as main's.");
  const measured = battles.map((battle) => ({ battle, base: [], head: [] }));
  const play = async (file, b) => {
    const args = [file, "--map", b.map, "--players", b.players, "--warmup", b.warmup, "--seconds", b.seconds].map(String);
    return JSON.parse((await run(process.execPath, args, { maxBuffer: 1 << 26 })).stdout);
  };
  const measure = async () => {
    for (let round = 0; round < rounds; round++)
      for (const m of measured) {
        const [base, head] = await Promise.all([play(files.base, m.battle), play(files.head, m.battle)]);
        m.base.push(base);
        m.head.push(head);
      }
    return judge(measured);
  };
  let result = await measure();
  if (result.slow.length) {
    console.log(`Slower: ${result.slow.join("; ")}. Measuring again.`);
    result = await measure();
  }
  say(result.table);
  const work = changedWork(measured);
  if (work.length) say(`\nMore work than on main:\n${work.map((line) => `- ${line}`).join("\n")}`);
  const over = [...result.slow, ...result.heavy];
  if (!over.length) return say(`\nWithin the limits (all battles ${Math.round((result.all - 1) * 100)}% on processor time).`);
  const reason = acceptedSlowdown(process.env.PR_DESCRIPTION);
  if (reason) return say(`\nOver the limits, on purpose: ${over.join("; ")}. Reason given: ${reason.replace(/[<>|`]/g, "")}`);
  say(`\n**Over the limits:** ${over.join("; ")}.`);
  console.error(
    `::error title=The simulation got slower::${over.join("; ")}. Make it faster, or say why in the PR's description on a line of its own: "slower on purpose: <reason>", then re-run this job.`,
  );
  process.exitCode = 1;
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
