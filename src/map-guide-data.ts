// The map guide's facts (map-guide/index.html, src/map-guide-page.ts): what
// each battlefield and mode lays out, read from the maps themselves so the
// guide can't drift from the game. Also the stamps that tell the guide
// whether a rendered overhead or bot heatmap still shows today's layout
// (tools/map-overheads.mjs, tools/map-guide-heat.mjs write them).
import { battleModes } from "./battlefields";
import { ctfLayout, ctfRules } from "./ctf";
import { dominationScoreLimit } from "./domination";
import { groundHeight, playArea, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import { phaseSpawn } from "./offensive";
import { supportsTanks } from "./tanks";
import { mapTraits } from "./map-traits";

export type Team = "blue" | "red";
export interface GuideMode {
  id: string;
  label: string;
  map: MapDefinition;
}

/** A mode's name as the guide shows it: a map's own scoring says what "default" is. */
export function modeLabel(field: MapDefinition, id: string, map: MapDefinition): string {
  if (mapTraits(field).practice) return "Training exercises";
  if (id === "domination") return "Domination";
  if (id === "hold") return "Hold the Line";
  if (id === "ctf") return "Capture the flag";
  if (map.offensive) return "Attack and defend";
  return map.scoring === "ctf" ? "Capture the flag" : "Domination";
}
export const guideModes = (field: MapDefinition): GuideMode[] =>
  battleModes(field).map(({ id, map }) => ({ id, map, label: modeLabel(field, id, map) }));

export interface GuideFlag extends Vec {
  id: string;
  name: string;
  side: Team | null;
  phase?: number;
}
export interface GuideSpawn extends Vec {
  team: Team;
  phases: number[];
}
export interface GuidePoint extends Vec {
  team?: Team;
  label: string;
}
export interface GuideMarks {
  flags: GuideFlag[];
  spawns: GuideSpawn[];
  deployments: GuidePoint[];
  pickups: (GuidePoint & { team: Team; drop: boolean })[];
  drops: (GuidePoint & { team: Team })[];
  vehicles: GuidePoint[];
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const at = (p: Vec) => ({ x: r1(p.x), z: r1(p.z) });

/** Everything the guide draws over a mode's map: flags, spawns (per phase in an attack), CTF points, vehicles. */
export function guideMarks(map: MapDefinition): GuideMarks {
  const plan = map.offensive;
  const phaseOf = new Map<string, number>();
  plan?.phases.forEach((p, i) => p.flags.forEach((id) => phaseOf.set(id, i + 1)));
  const defender: Team | null = plan ? (plan.attacker === "red" ? "blue" : "red") : null;
  const ctf = map.scoring === "ctf" ? ctfLayout(map) : undefined;
  const flags: GuideFlag[] = ctf
    ? []
    : map.sectors.map((s) => ({
        id: s.id,
        name: s.name ?? s.id,
        ...at(s),
        // Every attacked flag starts in the defender's hands (src/offensive.ts createOffensive).
        side: plan ? (plan.held?.includes(s.id) ? plan.attacker : defender) : (s.home ?? null),
        ...(phaseOf.has(s.id) ? { phase: phaseOf.get(s.id) } : {}),
      }));
  const spawns: GuideSpawn[] = [];
  const add = (team: Team, p: Vec, phase: number) => {
    const same = spawns.find((s) => s.team === team && Math.hypot(s.x - p.x, s.z - p.z) < 1);
    if (same) same.phases.push(phase);
    else spawns.push({ team, ...at(p), phases: phase ? [phase] : [] });
  };
  for (const team of ["blue", "red"] as const) {
    if (plan) plan.phases.forEach((_, i) => add(team, phaseSpawn(map, i, team), i + 1));
    else add(team, map.spawn[team], 0);
  }
  const near = (p: Vec) => (ctf ? Object.values(ctf.drops).some((d) => Math.hypot(d.x - p.x, d.z - p.z) < 4) : false);
  const vehicles: GuidePoint[] = [
    ...(map.tankDepot ? (["blue", "red"] as const).map((team) => ({ team, label: "Tank depot", ...at(map.tankDepot![team]) })) : []),
    ...(map.motorcycles ?? []).map((m) => ({ team: m.team, label: "Patrol car", ...at(m) })),
    ...(map.nests ?? []).map((n) => ({ label: "MG nest", ...at(n) })),
    ...(map.weaponPickups ?? []).map((w) => ({ team: w.team, label: w.kind === "scoped" ? "Scoped rifle" : w.kind, ...at(w) })),
  ];
  return {
    flags,
    spawns,
    vehicles,
    deployments: (map.deployments ?? []).map((d) => ({ label: `Forward spawn (${d.sector})`, ...at(d) })),
    pickups: ctf ? ctf.pickups.map((p) => ({ team: p.team, label: p.name, drop: near(p), ...at(p) })) : [],
    drops: ctf
      ? (["blue", "red"] as const)
          .filter((t) => !ctf.pickups.some((p) => Math.hypot(ctf.drops[t].x - p.x, ctf.drops[t].z - p.z) < 4))
          .map((team) => ({ team, label: ctf.drops[team].name, ...at(ctf.drops[team]) }))
      : [],
  };
}

/** Points a domination match is played to. */
export const dominationTarget = (map: MapDefinition) => dominationScoreLimit(map.sectors.length);
export const ctfTarget = (map: MapDefinition) => map.ctfCaptureLimit ?? ctfRules.captureLimit;

/** Which weapons and effects a battlefield allows. */
export const guideFeatures = (map: MapDefinition): [string, boolean][] => [
  ["Tanks", supportsTanks(map)],
  ["Artillery", map.artillery !== false],
  ["Naval guns", !!map.navalGunfire],
  ["Gas", map.gas !== false],
  ["Flamethrower", map.flamethrower !== false],
  ["Night", !!map.night],
  ["1914 rules", map.era === 1914],
];

// The overview camera (src/rendering.ts, ?overview) looks straight down,
// orthographic, `depth / 2 + 5` m either side of the centre. An overhead
// render framed to the map's aspect shows exactly this rectangle.
export const overheadFrame = (map: Pick<MapDefinition, "width" | "depth">) => ({
  x0: -map.width / 2,
  z0: -(map.depth + 10) / 2,
  width: map.width,
  height: map.depth + 10,
});

function fnv(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return (h >>> 0).toString(36);
}
const round = (n: number | undefined) => (n === undefined ? "" : (Math.round(n * 10) / 10).toFixed(1));

/**
 * A short fingerprint of what an overhead render shows: the map's size, its
 * solid boxes and its ground heights (sampled, to 0.1 m). Two maps with the
 * same ground (Ypres by day and at night) share it.
 */
export function groundStamp(map: MapDefinition): string {
  const parts = [map.width, map.depth, playArea(map).width, playArea(map).depth, map.boxes.length, map.vegetation?.length ?? 0].join(",");
  const boxes = map.boxes.map((b) => [b.x, b.z, b.w, b.d, b.h].map(round).join(" ") + b.kind).join(";");
  const step = Math.max(2, Math.ceil(Math.max(map.width, map.depth) / 64));
  const heights: string[] = [];
  for (let z = -map.depth / 2 + step / 2; z < map.depth / 2; z += step)
    for (let x = -map.width / 2 + step / 2; x < map.width / 2; x += step) heights.push(round(groundHeight(x, z, map)));
  return fnv(parts + "|" + boxes + "|" + heights.join(","));
}

/** The ground plus the flags, spawns and CTF points: what a bot heatmap was played on. */
export const layoutStamp = (map: MapDefinition) => fnv(groundStamp(map) + JSON.stringify(guideMarks(map)) + (map.defaultTeamSize ?? 50));
