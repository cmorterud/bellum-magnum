import { expect, it } from "vitest";
import { ticksPerSecond } from "../../src/engine/tick";
import { applyPatch, SentFields, SentTree } from "../../src/net/delta";
import { Skirmish } from "./skirmish";

// A server sends each tick's changes; a client rebuilds the whole from them.
class Mirror {
  soldiers = new Map<number, Record<string, unknown>>();
  rest: Record<string, unknown> = {};
  read(changes: Record<string, unknown>[], tree: ReturnType<SentTree["change"]>) {
    for (const change of changes) {
      const was = { ...(this.soldiers.get(change.id as number) ?? {}) };
      for (const key in change) if (key !== "-") was[key] = change[key];
      for (const key of (change["-"] as string[] | undefined) ?? []) delete was[key];
      this.soldiers.set(change.id as number, was);
    }
    Object.assign(this.rest, tree.changed);
    for (const key in tree.patch) this.rest[key] = applyPatch(this.rest[key], tree.patch[key]);
    for (const key of tree.gone) delete this.rest[key];
  }
}

function play(seconds: number) {
  const match = new Skirmish();
  const fields = new SentFields<{ id: number }>(),
    tree = new SentTree(),
    mirror = new Mirror();
  let full = 0,
    sent = 0,
    mismatches = 0;
  for (let t = 0; t < seconds * ticksPerSecond; t++) {
    match.step();
    const snap = match.snapshot();
    const changes = snap.soldiers.map((s) => fields.change(s)).filter((c) => Object.keys(c).length > 1);
    const rest = tree.change({ flags: snap.flags, tick: match.tick });
    full += JSON.stringify(snap).length;
    sent += JSON.stringify({ changes, rest }).length;
    mirror.read(changes, rest);
    const round = (v: unknown) => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "number" ? Math.round(x * 1000) / 1000 : x)));
    if (JSON.stringify(round([...mirror.soldiers.values()])) !== JSON.stringify(round(snap.soldiers))) mismatches++;
    if (JSON.stringify(round(mirror.rest.flags)) !== JSON.stringify(round(snap.flags))) mismatches++;
  }
  return { match, full, sent, mismatches };
}

it("plays a modern skirmish on the engine, AI and net layers alone", () => {
  const { match, full, sent, mismatches } = play(150);
  const kills = match.players.reduce((n, p) => n + p.kills, 0);
  // Both sides move out, fight and take ground.
  expect(kills).toBeGreaterThan(5);
  expect(match.captures.length).toBeGreaterThan(0);
  expect(match.players.some((p) => p.team === "blue" && p.kills > 0)).toBe(true);
  expect(match.players.some((p) => p.team === "red" && p.kills > 0)).toBe(true);
  // The client's copy, rebuilt from delta snapshots, matches the server every tick.
  expect(mismatches).toBe(0);
  expect(sent).toBeLessThan(full * 0.7);
  // The same match twice: the layers are deterministic.
  const again = play(150).match;
  expect(again.players.map((p) => [p.x, p.z, p.hp, p.kills])).toEqual(match.players.map((p) => [p.x, p.z, p.hp, p.kills]));
}, 120_000);
