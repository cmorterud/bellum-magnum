import { it } from "vitest";
import { CoopRoom } from "./room";
import { loadCoopMap } from "./maps";
import { coopSetup, encodeState } from "./protocol";
import { deflateRawSync } from "node:zlib";
const out: unknown[][] = [];
it("sizes", async () => {
  const setup = coopSetup("spring-offensive", true, false);
  const room = new CoopRoom(["rifleman", "rifleman"], 480, setup, await loadCoopMap(setup.map));
  let wire: any;
  for (let i = 0; i < 2400; i++) { room.step(i * 33); if (i % 1 === 0) wire = room.publishSnapshot().wire; room.takeEvents(); }
  const total = encodeState(wire).length;
  out.push(["total", total, "deflated", deflateRawSync(encodeState(wire)).length, "soldiers", wire.players.length, "teamSize", room.game.teamSize]);
  for (const [k, v] of Object.entries(wire)) out.push([k.padEnd(20), String(encodeState(v as any)).length]);
  const keys: Record<string, number> = {};
  for (const p of wire.players) for (const [k, v] of Object.entries(p)) keys[k] = (keys[k] ?? 0) + k.length + 3 + String(encodeState(v as any)).length;
  out.push([Object.entries(keys).sort((a, b) => b[1] - a[1]).slice(0, 40).map(([k, n]) => `${k}:${n}`).join(" ")]);
  out.push([encodeState(wire.players[3])]);
  (await import("node:fs")).writeFileSync("/tmp/scratch/sizes.txt", out.map(a => a.join(" ")).join("\n"));
}, 300_000);
