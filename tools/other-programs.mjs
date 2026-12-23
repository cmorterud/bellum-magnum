// What else kept the processor busy while a profile ran. A run on a laptop with
// another program at work read 26 FPS for a version that gives 42 (2026-12-23),
// and nothing in the report said so. Only program names and their share of a
// core go into the report, never a path or an argument.
import { execFile } from "node:child_process";
import { basename } from "node:path";
import { platform } from "node:os";
import { promisify } from "node:util";

/** @typedef {{ parent: number, seconds: number, name: string }} Program */

// The screen's compositor and the kernel work for the game too.
const partOfTheGame = new Set(["WindowServer", "kernel_task", "ps"]);
// Together this much of one core is enough to spoil a run.
export const spoilsAt = 50;

/** Seconds from ps's CPU time: 75:01.23 on a Mac, 1-02:03:04 on Linux. @param {string} text */
export function cpuSeconds(text) {
  const [clock, days] = text.split("-").reverse();
  return clock.split(":").reduce((sum, part) => sum * 60 + Number(part), 0) + Number(days ?? 0) * 86400;
}

/** @param {string} text @returns {Map<number, Program>} */
export function readPrograms(text) {
  const programs = new Map();
  for (const line of text.split("\n")) {
    const m = /^\s*(\d+)\s+(\d+)\s+([\d:.-]+)\s+(.+?)\s*$/.exec(line);
    if (m) programs.set(Number(m[1]), { parent: Number(m[2]), seconds: cpuSeconds(m[3]), name: basename(m[4]) });
  }
  return programs;
}

/**
 * Percent of one core each program used between two looks, busiest first,
 * without the profile's own (`ours` and all they started).
 * @param {Map<number, Program>} before @param {Map<number, Program>} after @param {number} seconds @param {number[]} ours
 */
export function busyBetween(before, after, seconds, ours) {
  /** @param {number} pid */
  const own = (pid) => {
    for (let at = pid, i = 0; at > 1 && i < 50; at = after.get(at)?.parent ?? 0, i++) if (ours.includes(at)) return true;
    return false;
  };
  /** @type {Map<string, number>} */
  const used = new Map();
  for (const [pid, p] of after) {
    if (partOfTheGame.has(p.name) || own(pid)) continue;
    const was = before.get(pid),
      spent = p.seconds - (was?.name === p.name ? was.seconds : 0);
    if (spent > 0) used.set(p.name, (used.get(p.name) ?? 0) + spent);
  }
  const programs = [...used]
    .map(([name, spent]) => ({ name, percent: Math.round((spent / seconds) * 100) }))
    .filter((p) => p.percent >= 3)
    .sort((a, b) => b.percent - a.percent);
  return { percent: programs.reduce((sum, p) => sum + p.percent, 0), programs: programs.slice(0, 6) };
}

/** @param {{ percent: number, programs: { name: string, percent: number }[] } | null | undefined} busy */
export function busyLine(busy) {
  if (!busy) return "";
  const list = busy.programs.map((p) => `${p.name} ${p.percent}%`).join(", ");
  if (busy.percent < spoilsAt) return `Other programs used ${busy.percent}% of one core${list ? ` (${list})` : ""}.`;
  return `**Other programs used ${busy.percent}% of one core during this run (${list}). Its numbers are too low to compare: close them and run it again.**`;
}

const run = promisify(execFile);
/** Every program and the CPU time it has used, or null where ps can't say. */
export async function look() {
  if (platform() === "win32") return null;
  try {
    const { stdout } = await run("ps", ["-Ao", "pid=,ppid=,time=,comm="], { maxBuffer: 1 << 24 });
    return { at: Date.now(), programs: readPrograms(stdout) };
  } catch {
    return null;
  }
}
