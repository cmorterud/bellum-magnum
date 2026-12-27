// What one soldier hears in a real bot battle: every sound the game would play
// for him, where he stood and which way he faced, saved for the listening
// clips and the mix measurement (tools/audio-mix.mjs renders it).
//   npx esbuild tools/battle-ear.ts --bundle --platform=node --format=esm --outfile=/tmp/battle-ear.mjs
//   node /tmp/battle-ear.mjs <map> <seed> <from s> <seconds> <out.json> [teamSize]
import { writeFileSync } from "node:fs";
import { Game } from "../src/simulation";
import { botCommand } from "../src/bot-brain";
import { WorldCollision } from "../src/collision-world";
import { prepareNavigation } from "../src/navigation";
import { idle } from "../src/command";
import { battlefields } from "../src/battlefields";
import { battleModes } from "../src/battle-modes";
import { supportsTanks } from "../src/tanks";
import { BattlefieldFeedback, type SoundCue } from "../src/battlefield";
import { enclosure, mapSpace } from "../src/gun-voices";
import { eyeHeightOf } from "../src/crouch";
import { MenVoices } from "../src/men-voices";
import type { VoiceCall } from "../src/voice-bank";

const [mapId = "spring-offensive", seed = "1", from = "60", seconds = "30", out = "/tmp/ear.json", size] = process.argv.slice(2);
const field = battlefields.find((m) => m.id === mapId);
if (!field) throw Error(`Unknown map ${mapId}`);
const map = battleModes(field)[0].map;
const g = new Game(
  new WorldCollision(map),
  true,
  480 * 30,
  Number(seed),
  { difficulty: "regular" },
  {
    map,
    // He counts as a player, so rounds passing him are heard, though a bot moves him.
    humanPlayerIds: [0],
    tanks: supportsTanks(map),
    ...(size ? { teamSize: Number(size) } : {}),
  },
);
prepareNavigation(g.map);
const start = (g.offensive?.zeroHour?.at ?? 0) + Number(from) * 30,
  end = start + Number(seconds) * 30;
const cues: (SoundCue & { t: number; danger: string })[] = [];
// Who last sent a round close by him, or hit him, and when.
const shotAt = new Map<number, number>();
const steps = new Set(["mud", "wood", "concrete", "leaves", "splash", "sludge"]);
// The sounds a player most needs to hear, judged here apart from the game's
// own mixing so that a change to the mix can't move its own goalposts.
function danger(cue: SoundCue): string {
  const p = g.localPlayer;
  if (cue.local || p.hp <= 0) return "";
  if (cue.kind === "crack") return "crack";
  if (cue.kind === "incoming") {
    const lands = cue.path?.at(-1)?.at;
    return lands && Math.hypot(lands.x - p.x, lands.z - p.z) < 25 ? "shell" : "";
  }
  if (cue.hostile && shotKinds.has(cue.kind)) {
    const by = g.players.find((q) => q.team !== p.team && Math.hypot(q.x - cue.at.x, q.z - cue.at.z) < 2.5 && g.tick - q.lastShotAt < 3);
    if (by && g.tick - (shotAt.get(by.id) ?? -999) < 75) return "shotAtMe";
    return cue.distance < 45 ? "nearShot" : "";
  }
  if (steps.has(cue.kind) && cue.distance < 14) {
    const by = g.players[cue.seed - g.tick];
    return by && by.team !== p.team ? "steps" : "";
  }
  return "";
}
const shotKinds = new Set(["rifle", "serviceRifle", "machineGun", "pistol", "heavyGun"]);
const ears: { t: number; x: number; y: number; z: number; yaw: number; pitch: number; muffle: number; enclosed: number; hp: number }[] = [];
const voices: (VoiceCall & { t: number })[] = [];
const ear = new BattlefieldFeedback(
  (cue) => {
    if (g.tick >= start) cues.push({ ...cue, danger: danger(cue), t: +((g.tick - start) / 30).toFixed(4) });
  },
  new MenVoices((call) => {
    if (g.tick >= start) voices.push({ ...call, t: +((g.tick - start) / 30).toFixed(4) });
  }),
);
ear.reset(g);
while (g.phase === "playing" && g.tick < end) {
  g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
  if (g.tick < start - 150) continue;
  for (const e of g.events) {
    if (e.type === "nearMiss" && e.actor === g.localPlayerId) shotAt.set(e.source, g.tick);
    if (e.type === "damage" && e.actor === g.localPlayerId && e.source !== undefined) shotAt.set(e.source, g.tick);
    ear.event(g, e);
  }
  ear.step(g);
  if (g.tick < start) continue;
  const p = g.localPlayer;
  ears.push({
    t: +((g.tick - start) / 30).toFixed(4),
    x: p.x,
    y: p.y + eyeHeightOf(p),
    z: p.z,
    yaw: p.yaw,
    pitch: p.pitch,
    muffle: ear.state(g.tick).muffle,
    enclosed: g.tick % 6 === 0 ? enclosure(g.map, p) : -1,
    hp: p.hp,
  });
}
writeFileSync(
  out,
  JSON.stringify({
    map: mapId,
    seed,
    seconds: Number(seconds),
    space: mapSpace(map),
    weapons: [...new Set(g.players.map((p) => p.weaponId))],
    cues,
    voices,
    ears,
  }),
);
const kinds: Record<string, number> = {};
for (const c of cues) kinds[c.danger || "other"] = (kinds[c.danger || "other"] ?? 0) + 1;
console.log(mapId, seed, `${cues.length} sounds, alive ${ears.filter((e) => e.hp > 0).length}/${ears.length} ticks`, JSON.stringify(kinds));
const said: Record<string, number> = {};
for (const v of voices) said[v.sound] = (said[v.sound] ?? 0) + 1;
console.log("voices", voices.length, JSON.stringify(said));
