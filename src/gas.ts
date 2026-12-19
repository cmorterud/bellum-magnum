// Gas shells and gas masks: mustard on the 1917 maps, phosgene at Verdun in
// June 1916 (see gasAgent). Gas shells are an alternate artillery
// strike: the tactical map switches a fire mission between high explosive
// and gas, and both share the team's artillery cooldown and targeting rules.
// Gas damage over time is credited to the caller only when it burns the
// enemy; a mask cuts it to a slow burn. Everything here is plain state
// advanced by the fixed-tick simulation.
import { artillerySector } from "./artillery-sectors";
import { artilleryRules, artilleryTargetReason, barrageOffsets, launchShell, observedLay, teamHasHuman } from "./artillery";
import { sightLimit } from "./night";
import { spawnLineDistance } from "./spawn-front";
import { teamSpawn } from "./offensive";
import { baseGroundHeight, blocked, dist, playArea, walkSegment, type MapDefinition } from "./map";
import type { Vec } from "./engine/vec";
import type { Game } from "./simulation";
import { safeBotDestination } from "./bot-aim";
import { pathfind } from "./navigation";
import type { Soldier, Team } from "./sim-types";
import { idle, type Command } from "./command";
import { mapTraits } from "./map-traits";
// Which gas a map's shells carry. Mustard first came in July 1917; Verdun is set
// in June 1916, when the German "Green Cross" shells were phosgene. The rules are
// the same either way; only the names and the cloud's colour change.
export const gasAgent = (map: Pick<MapDefinition, "id">) =>
  mapTraits(map).phosgene
    ? { shells: "PHOSGENE SHELLS", weapon: "Phosgene shell", masked: "MASK LEAKING", cloud: "#c9ccb4", burst: "#d8dac6" }
    : { shells: "GAS SHELLS", weapon: "Gas shell", masked: "STILL BURNING", cloud: "#c3bd52", burst: "#cfc95a" };

// Fronts with gas shells: every map with artillery, unless it says otherwise
// (no one used gas at Gallipoli).
export const gasMap = (map: Pick<MapDefinition, "artillery" | "gas">) => map.artillery !== false && map.gas !== false;

export const gasRules = {
  damageInterval: 15,
  // Pulling the mask on takes both hands for a second; off is quicker.
  donTicks: 30,
  doffTicks: 15,
  // Half-angle in radians a masked bot notices enemies within, against 1.1
  // bare-faced: the eyepieces cut off the edges of sight, as the lens
  // overlay does for the player.
  maskedView: 0.7,
  bot: {
    // Mask up within this distance of a cloud, and take it off once this far
    // clear of every cloud for a while.
    maskWithin: 8,
    unmaskBeyond: 18,
    unmaskAfter: 5 * 30,
  },
};

// Gas shells: a cloud that lingers and drifts where the shells land. A gas
// strike fires the same salvo as a high-explosive fire mission (shell count,
// scatter and arrival pattern); each shell leaves its own patch of gas.
export const gasStrikeRules = {
  // From the call to the first shell landing and its gas starting to spread.
  flightTicks: 3 * 30,
  // How long each shell's patch of gas lasts from the moment it lands.
  lifetime: 25 * 30,
  grow: 3 * 30,
  fade: 5 * 30,
  // One shell's patch of gas at full strength.
  radius: 7,
  height: 2.2,
  // Meters per second along the front, so neither side's cloud drifts home.
  drift: 0.3,
  // Unmasked, the heart of a cloud kills from full health in about eight
  // seconds; masked, mustard still blisters skin at a slow burn.
  damagePerSecond: 12,
  maskedPerSecond: 1.5,
  // No gas onto either team's deployment: the strike's aim point stays this
  // far off (shell scatter + a patch), so no shell's patch reaches it.
  deployClearance: 21 + 7,
  edgeMargin: 6,
  // Shells per strike, landing over the same span as a fire mission, within
  // this distance of the aim point. The cloud starts with the first. Plain
  // numbers because artillery.ts imports this file; gas-shells.test.ts holds
  // them equal to artilleryRules.shellCount and scatterRadius.
  shells: 8,
  shellScatter: 21,
  // How long a shell's own jet of gas stays visible as it bursts.
  burstTicks: 3 * 30,
  // A bot caller chooses gas over high explosive only for a knot of at least
  // this many enemies, clear of its own soldiers.
  botCluster: 3,
};

export interface GasCloud {
  id: number;
  team: Team;
  actor: number;
  x: number;
  z: number;
  heading: number;
  landAt: number;
  endsAt: number;
  // Shells fired so far, and where each burst. A cloud made without shells
  // (a test or a review scene) leaves these out.
  launched?: number;
  bursts?: (Vec & { y: number; tick: number })[];
}
export interface GasState {
  clouds: GasCloud[];
  sequence: number;
}
// `from` is how far on the mask was when this change began, so a soldier who
// changes their mind halfway does not start over.
export interface GasMask {
  worn: boolean;
  since: number;
  from: number;
}
export interface GasEscape {
  destination: Vec;
  since: number;
}
export type GasEvent =
  | { type: "gasMask"; actor: number; worn: boolean }
  | { type: "gasShellImpact"; actor: number; cloud: number; shell: number; at: { x: number; y: number; z: number } }
  | {
      type: "gasStrike";
      phase: "call" | "land" | "end";
      cloud: number;
      actor: number;
      team: Team;
      at: Vec;
      landAt: number;
      endsAt: number;
    };

export const createGasState = (): GasState => ({ clouds: [], sequence: 0 });

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

// The strike's shells land in the same jittered pattern as a fire mission's,
// the same way every time for a given strike so a replay matches.
const offsetCache = new Map<number, number[]>();
export function gasShellOffsets(cloud: Pick<GasCloud, "id">): number[] {
  let offsets = offsetCache.get(cloud.id);
  if (!offsets) {
    if (offsetCache.size > 64) offsetCache.clear();
    offsetCache.set(cloud.id, (offsets = barrageOffsets(Math.imul(cloud.id, 2654435761) ^ 0x9e3779b9)));
  }
  return offsets;
}
// The whole strike: from the first shell's gas to the last shell's fading.
export const gasStrikeSpan = () => artilleryRules.barrageDuration + gasStrikeRules.lifetime;

// One shell's patch of gas: its strength 0 to 1, from the moment it lands.
const patchDensity = (land: number, tick: number) =>
  tick < land
    ? 0
    : clamp(Math.min((tick - land) / gasStrikeRules.grow, (land + gasStrikeRules.lifetime - tick) / gasStrikeRules.fade), 0, 1);

// The strongest of the strike's patches, 0 to 1.
export function cloudDensity(cloud: GasCloud, tick: number) {
  if (tick < cloud.landAt || tick >= cloud.endsAt) return 0;
  let best = 0;
  for (const offset of gasShellOffsets(cloud)) best = Math.max(best, patchDensity(cloud.landAt + offset, tick));
  return best;
}
// The strike's aim point, drifting with the wind.
export function cloudPosition(cloud: GasCloud, tick: number): Vec {
  const seconds = Math.max(0, tick - cloud.landAt) / 30;
  return {
    x: cloud.x + Math.cos(cloud.heading) * gasStrikeRules.drift * seconds,
    z: cloud.z + Math.sin(cloud.heading) * gasStrikeRules.drift * seconds,
  };
}
export const cloudRadius = (density: number) => gasStrikeRules.radius * (0.45 + 0.55 * density);
// Phosgene is about three and a half times heavier than air (proposal item 6,
// 2026-12-09): at Verdun each shell's gas slides down to the lowest ground
// near where it burst and lies there to `depth` metres, filling trenches,
// craters and the ravine; a soldier standing higher than its top breathes
// little of it, and it reaches further along ground lower than where it lies.
// Measured on the authored ground (baseGroundHeight), so a replay or a co-op
// guest settles it the same way whatever has been blown in since.
export const gasPoolRules = { depth: 1.8, settleSeconds: 8, search: 1.3, reach: 0.18, above: 0.7, pushOnAbove: 55 };
export const gasPools = (map?: Pick<MapDefinition, "id">) => !!map && !!mapTraits(map).gasPools;
const poolCache = new WeakMap<GasCloud, Map<number, Vec & { floor: number }>>();
// Where one shell's gas comes to rest: the lowest authored ground within
// `search` patch radii of the burst, nearer ground preferred on a tie.
function poolTarget(cloud: GasCloud, index: number, burst: Vec, map: MapDefinition) {
  let targets = poolCache.get(cloud);
  if (!targets) poolCache.set(cloud, (targets = new Map()));
  let target = targets.get(index);
  if (!target) {
    const reach = gasStrikeRules.radius * gasPoolRules.search;
    let best = { x: burst.x, z: burst.z, floor: baseGroundHeight(burst.x, burst.z, map) },
      score = best.floor;
    for (let ring = 1; ring <= 4; ring++)
      for (let k = 0; k < 12; k++) {
        const a = (k / 12) * Math.PI * 2 + ring * 0.4,
          r = (reach * ring) / 4;
        const x = burst.x + Math.cos(a) * r,
          z = burst.z + Math.sin(a) * r,
          floor = baseGroundHeight(x, z, map);
        if (floor + r * 0.02 < score) {
          best = { x, z, floor };
          score = floor + r * 0.02;
        }
      }
    targets.set(index, (target = best));
  }
  return target;
}
export interface GasPatch extends Vec {
  density: number;
  radius: number;
  index: number;
  floor?: number;
}
// A strike's patches for the tick last asked about. Route searches ask once
// per graph edge, thousands of times a tick, and the answer only changes
// from tick to tick.
const patchCache = new WeakMap<GasCloud, { tick: number; width?: number; depth?: number; pools: boolean; patches: readonly GasPatch[] }>();
// Each shell's patch of gas that is live at `tick`, drifting with the wind.
// `map` settles the gas into low ground where it pools (gasPools).
export function cloudPatches(
  cloud: GasCloud,
  tick: number,
  area?: { width: number; depth: number },
  map?: MapDefinition,
): readonly GasPatch[] {
  const cached = patchCache.get(cloud),
    pools = gasPools(map);
  if (cached && cached.tick === tick && cached.width === area?.width && cached.depth === area?.depth && cached.pools === pools)
    return cached.patches;
  const patches = livePatches(cloud, tick, area, pools ? map : undefined);
  patchCache.set(cloud, { tick, width: area?.width, depth: area?.depth, pools, patches });
  return patches;
}
function livePatches(cloud: GasCloud, tick: number, area?: { width: number; depth: number }, map?: MapDefinition): GasPatch[] {
  if (tick < cloud.landAt || tick >= cloud.endsAt) return [];
  const offsets = gasShellOffsets(cloud),
    seconds = Math.max(0, tick - cloud.landAt) / 30;
  const dx = Math.cos(cloud.heading) * gasStrikeRules.drift * seconds,
    dz = Math.sin(cloud.heading) * gasStrikeRules.drift * seconds;
  const patches: GasPatch[] = [];
  for (let i = 0; i < gasStrikeRules.shells; i++) {
    const density = patchDensity(cloud.landAt + offsets[i], tick);
    if (density <= 0) continue;
    const at = gasShellTarget(cloud, i, area);
    if (!map) {
      patches.push({ x: at.x + dx, z: at.z + dz, density, radius: cloudRadius(density), index: i });
      continue;
    }
    // Heavy gas runs downhill to where it pools, and the wind barely stirs it there.
    const pool = poolTarget(cloud, i, at, map),
      u = clamp((tick - cloud.landAt - offsets[i]) / (gasPoolRules.settleSeconds * 30), 0, 1),
      e = u * (2 - u);
    patches.push({
      x: at.x + (pool.x - at.x) * e + dx * 0.4,
      z: at.z + (pool.z - at.z) * e + dz * 0.4,
      density,
      radius: cloudRadius(density),
      index: i,
      floor: baseGroundHeight(at.x, at.z, map) + (pool.floor - baseGroundHeight(at.x, at.z, map)) * e,
    });
  }
  return patches;
}
// The strongest gas over a point, 0 to 1 (1 at the heart of a full patch),
// with the strike and patch responsible. `pad` widens each patch for bots
// keeping clear.
export function cloudExposure(g: Pick<Game, "gas" | "tick"> & { map?: MapDefinition }, v: Vec, pad = 0) {
  let best: { cloud: GasCloud; strength: number; at: Vec } | null = null;
  const area = g.map && playArea(g.map);
  for (const cloud of g.gas.clouds) {
    for (const patch of cloudPatches(cloud, g.tick, area, g.map)) {
      // Pooled gas reaches further along ground lower than its floor, and
      // thins to nothing on ground standing above its top.
      let r = patch.radius + pad,
        d = dist(v, patch),
        lift = 1;
      if (patch.floor !== undefined && d < r * (1 + gasPoolRules.reach * 3)) {
        const ground = baseGroundHeight(v.x, v.z, g.map!),
          below = patch.floor - ground;
        r *= 1 + gasPoolRules.reach * clamp(below, 0, 3);
        lift = clamp((patch.floor + gasPoolRules.depth - ground) / gasPoolRules.above, 0, 1);
      }
      if (d >= r || lift <= 0) continue;
      const strength = lift * patch.density * Math.min(1, 1.3 * (1 - d / r) + 0.25);
      if (!best || strength > best.strength) best = { cloud, strength, at: { x: patch.x, z: patch.z } };
    }
  }
  return best;
}

// --- Masks -----------------------------------------------------------------
// How far on the mask is, 0 (off) to 1 (sealed).
export function maskProgress(p: Pick<Soldier, "gasMask">, tick: number) {
  const m = p.gasMask;
  if (!m) return 0;
  const t = Math.max(0, tick - m.since);
  return m.worn ? Math.min(1, m.from + t / gasRules.donTicks) : Math.max(0, m.from - t / gasRules.doffTicks);
}
export const masked = (p: Pick<Soldier, "gasMask">, tick: number) => !!p.gasMask?.worn && maskProgress(p, tick) >= 1;
export function toggleMask(g: Game, p: Soldier) {
  if (p.hp <= 0 || p.mantle || p.melee || p.mountedGun !== undefined || !gasMap(g.map)) return false;
  const from = maskProgress(p, g.tick),
    worn = !p.gasMask?.worn;
  const busy = Math.ceil((worn ? 1 - from : from) * (worn ? gasRules.donTicks : gasRules.doffTicks));
  p.gasMask = { worn, since: g.tick, from };
  // Both hands are at the face: no firing, throwing, aiming or climbing, and
  // a reload in progress waits.
  if (p.reloadAt) p.reloadAt += busy;
  p.throwUntil = Math.max(p.throwUntil, g.tick + busy);
  g.emit({ type: "gasMask", actor: p.id, worn });
  return true;
}

// A soldier redeploys bare-faced.
export function resetGas(p: Soldier) {
  p.gasMask = p.gasEscape = null;
  p.gasClearSince = p.gasNoticed = undefined;
}

// --- Gas shells ------------------------------------------------------------
// The same rules as a high-explosive fire mission (range, view, the shared
// cooldown, one mission at a time), plus no gas onto a deployment.
export function gasStrikeReason(g: Game, p: Soldier, target: Vec & { area?: boolean }): string | null {
  if (!gasMap(g.map)) return "NO GAS ON THIS FRONT";
  const reason = artilleryTargetReason(g, p, target);
  if (reason) return reason;
  const at = target.area ? artillerySector(g.map, target) : target;
  if ((["blue", "red"] as const).some((team) => spawnLineDistance(g.map, team, at, teamSpawn(g, team)) < gasStrikeRules.deployClearance))
    return "Too close to a deployment area";
  return null;
}
export function requestGasStrike(g: Game, p: Soldier, target: Vec & { area?: boolean }) {
  if (gasStrikeReason(g, p, target)) return false;
  const gas = g.gas,
    area = playArea(g.map),
    m = gasStrikeRules.edgeMargin;
  let at: Vec = target.area ? artillerySector(g.map, target) : target;
  // Through field glasses the battery lays with what ranging taught it.
  if (!target.area && g.humanPlayerIds.includes(p.id)) {
    const error = observedLay(g, p, target);
    at = { x: at.x + error.x, z: at.z + error.z };
  }
  if (g.artillery.spotting) delete g.artillery.spotting[p.team];
  const cloud: GasCloud = {
    id: ++gas.sequence,
    team: p.team,
    actor: p.id,
    x: clamp(at.x, -area.width / 2 + m, area.width / 2 - m),
    z: clamp(at.z, -area.depth / 2 + m, area.depth / 2 - m),
    // The wind runs along the front, turning a little from shell to shell.
    heading: ((gas.sequence % 2 ? 1 : -1) * Math.PI) / 2 + 0.3 * Math.sin(gas.sequence * 1.7),
    landAt: g.tick + gasStrikeRules.flightTicks,
    endsAt: g.tick + gasStrikeRules.flightTicks + gasStrikeSpan(),
    launched: 0,
    bursts: [],
  };
  gas.clouds.push(cloud);
  // Gas instead of high explosive: the battery reloads either way.
  g.artillery.readyAt[p.team] = g.tick + artilleryRules.cooldown;
  p.protectedUntil = 0;
  g.emit({
    type: "gasStrike",
    phase: "call",
    cloud: cloud.id,
    actor: p.id,
    team: p.team,
    at: { x: cloud.x, z: cloud.z },
    landAt: cloud.landAt,
    endsAt: cloud.endsAt,
  });
  return true;
}
// Where each shell of a strike falls: scattered over the same circle as a
// fire mission's shells, the same way every time for a given strike so a
// replay matches. The first lands close to the aim point, so the ground
// marked is always gassed. `area` keeps shells inside the play area, as a
// fire mission's are.
const frac = (v: number) => v - Math.floor(v);
export function gasShellTarget(cloud: Pick<GasCloud, "id" | "x" | "z">, index: number, area?: { width: number; depth: number }): Vec {
  const a = (cloud.id * 2.39996 + index * 2.39996 * 1.618) % (Math.PI * 2);
  const u = frac(Math.sin(cloud.id * 12.9898 + index * 78.233) * 43758.5453);
  const r = gasStrikeRules.shellScatter * (index ? Math.sqrt(0.01 + 0.99 * u) : 0.1 * u);
  const v = { x: cloud.x + Math.cos(a) * r, z: cloud.z + Math.sin(a) * r };
  if (!area) return v;
  return { x: clamp(v.x, -area.width / 2 + 1, area.width / 2 - 1), z: clamp(v.z, -area.depth / 2 + 1, area.depth / 2 - 1) };
}
// A bot team's caller picks gas over high explosive only for a tight knot of
// enemies 30 to 70 m away, clear of its own soldiers; otherwise it leaves the
// battery to the ordinary fire mission.
export function botGasTarget(g: Game, p: Soldier): Vec | null {
  if (!g.artillery.enabled || !gasMap(g.map) || g.tick < g.artillery.readyAt[p.team] || g.tick % 30 !== p.id % 30 || teamHasHuman(g, p))
    return null;
  let best: Vec | null = null,
    most = gasStrikeRules.botCluster - 1;
  for (const q of g.players) {
    if (q.hp <= 0 || q.team === p.team || g.tick < q.protectedUntil || dist(p, q) < 30 || dist(p, q) > 70) continue;
    if (dist(p, q) >= sightLimit(g, q)) continue;
    let enemies = 0,
      friends = 0;
    // The shells scatter as far as a fire mission's: keep the whole circle clear of friends.
    for (const o of g.players)
      if (o.hp > 0 && o.team === p.team ? dist(o, q) < gasStrikeRules.shellScatter + gasStrikeRules.radius : dist(o, q) < 8)
        o.team === p.team ? friends++ : enemies++;
    if (friends || enemies <= most || gasStrikeReason(g, p, q)) continue;
    most = enemies;
    best = { x: q.x, z: q.z };
  }
  return best;
}

// --- The match -------------------------------------------------------------
type Damage = (p: Soldier, amount: number, source: number, team: Team | null, weapon: string) => void;
export function advanceGas(g: Game, damage: Damage) {
  const gas = g.gas;
  if (g.phase !== "playing") return;
  for (const p of g.players) {
    if (p.hp <= 0) continue;
    if (p.command.gasMask) toggleMask(g, p);
    if (!g.humanPlayerIds.includes(p.id)) botMask(g, p);
  }
  for (const cloud of gas.clouds) {
    // The battery fires so the first shell lands as the cloud starts.
    const offsets = gasShellOffsets(cloud);
    while (
      cloud.launched !== undefined &&
      cloud.launched < gasStrikeRules.shells &&
      g.tick >= cloud.landAt - artilleryRules.flightTicks + offsets[cloud.launched]
    ) {
      launchShell(g, gasShellTarget(cloud, cloud.launched, playArea(g.map)), -cloud.id, cloud.actor, cloud.team, false, false, cloud.id);
      cloud.launched++;
    }
    if (cloud.bursts?.length) cloud.bursts = cloud.bursts.filter((b) => g.tick - b.tick < gasStrikeRules.burstTicks);
    if (g.tick === cloud.landAt)
      g.emit({
        type: "gasStrike",
        phase: "land",
        cloud: cloud.id,
        actor: cloud.actor,
        team: cloud.team,
        at: cloudPosition(cloud, g.tick),
        landAt: cloud.landAt,
        endsAt: cloud.endsAt,
      });
  }
  gas.clouds = gas.clouds.filter((cloud) => {
    if (g.tick < cloud.endsAt) return true;
    g.emit({
      type: "gasStrike",
      phase: "end",
      cloud: cloud.id,
      actor: cloud.actor,
      team: cloud.team,
      at: cloudPosition(cloud, g.tick),
      landAt: cloud.landAt,
      endsAt: cloud.endsAt,
    });
    return false;
  });
  if (!gas.clouds.length || g.tick % gasRules.damageInterval) return;
  const seconds = gasRules.damageInterval / 30;
  for (const p of g.players) {
    if (p.hp <= 0) continue;
    const cloud = cloudExposure(g, p);
    if (!cloud) continue;
    // Only an enemy's shell earns its caller credit; a cloud blown onto your
    // own side is the wind's doing.
    const caller = g.players.find((q) => q.id === cloud.cloud.actor && q.team !== p.team);
    const perSecond = masked(p, g.tick) ? gasStrikeRules.maskedPerSecond : gasStrikeRules.damagePerSecond * cloud.strength;
    damage(p, perSecond * seconds, caller?.id ?? -1, caller?.team ?? null, gasAgent(g.map).weapon);
  }
}

// Bots mask up when a cloud is close, after a short reaction that differs
// from soldier to soldier, and unmask once they have been clear of it a while.
function botMask(g: Game, p: Soldier) {
  if ((g.tick + p.id) % 6) return;
  if (!p.gasMask?.worn && !g.gas.clouds.length) return;
  const rules = gasRules.bot;
  const near = !!cloudExposure(g, p, rules.maskWithin);
  const clear = !cloudExposure(g, p, rules.unmaskBeyond);
  if (clear) p.gasClearSince ??= g.tick;
  else p.gasClearSince = undefined;
  const worn = !!p.gasMask?.worn;
  if (!worn && near) {
    // About a third of a second to react, staggered so a line does not move as one.
    p.gasNoticed ??= g.tick;
    if (g.tick - p.gasNoticed >= 6 + (p.id % 4) * 3) toggleMask(g, p);
    return;
  }
  p.gasNoticed = undefined;
  if (worn && clear && g.tick - p.gasClearSince! >= rules.unmaskAfter) toggleMask(g, p);
}

// Extra route cost through gas, so bots plan around clouds.
// A route search asks this of every graph edge it opens, so most calls are
// far from any gas. A box round everything the gas could reach this tick
// (each patch at its widest pooled reach, src/gas.ts cloudExposure) answers
// those at once, exactly: cloudExposure finds nothing outside it. Without
// it, searches under a gas strike ran a second and more in one tick.
const gasCostPad = 3;
// Every live patch with the furthest its pooled gas reaches (`reach`), for gasCost.
type GasReach = {
  tick: number;
  clouds: readonly GasCloud[];
  count: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  patches: { patch: GasPatch; reach: number }[];
};
const gasReach = new WeakMap<Game, GasReach>();
export function gasReachBox(g: Game, pad: number) {
  const cached = gasReach.get(g);
  if (cached && cached.tick === g.tick && cached.clouds === g.gas.clouds && cached.count === g.gas.clouds.length) return cached;
  const area = playArea(g.map),
    box: GasReach = {
      tick: g.tick,
      clouds: g.gas.clouds,
      count: g.gas.clouds.length,
      minX: Infinity,
      maxX: -Infinity,
      minZ: Infinity,
      maxZ: -Infinity,
      patches: [],
    };
  for (const cloud of g.gas.clouds)
    for (const patch of cloudPatches(cloud, g.tick, area, g.map)) {
      const r = (patch.radius + pad) * (patch.floor === undefined ? 1 : 1 + gasPoolRules.reach * 3) + 0.01;
      box.patches.push({ patch, reach: r });
      box.minX = Math.min(box.minX, patch.x - r);
      box.maxX = Math.max(box.maxX, patch.x + r);
      box.minZ = Math.min(box.minZ, patch.z - r);
      box.maxZ = Math.max(box.maxZ, patch.z + r);
    }
  gasReach.set(g, box);
  return box;
}
export function gasCost(g: Game): ((a: Vec, b: Vec) => number) | undefined {
  if (!g.gas.clouds.length) return undefined;
  const box = gasReachBox(g, gasCostPad);
  if (box.minX > box.maxX) return undefined;
  return (a, b) => {
    const x = (a.x + b.x) / 2,
      z = (a.z + b.z) / 2;
    if (x <= box.minX || x >= box.maxX || z <= box.minZ || z >= box.maxZ) return 0;
    // Whether cloudExposure would find any patch here, stopping at the first
    // and skipping patches whose furthest reach is clear of the point: the
    // full check per graph edge was 40% of bots' route searches in a gas attack.
    const v = { x, z };
    for (const { patch, reach } of box.patches) {
      if (Math.abs(x - patch.x) >= reach || Math.abs(z - patch.z) >= reach) continue;
      let r = patch.radius + gasCostPad,
        lift = 1;
      const d = dist(v, patch);
      if (patch.floor !== undefined && d < r * (1 + gasPoolRules.reach * 3)) {
        const ground = baseGroundHeight(x, z, g.map),
          below = patch.floor - ground;
        r *= 1 + gasPoolRules.reach * clamp(below, 0, 3);
        lift = clamp((patch.floor + gasPoolRules.depth - ground) / gasPoolRules.above, 0, 1);
      }
      if (d < r && lift > 0) return dist(a, b) * 4;
    }
    return 0;
  };
}

// Clean air just beyond the cloud: of points around its edge that are open
// ground inside the play area and clear of every cloud, the nearest, with
// ground toward the enemy counted dear so a bot steps back or along its
// line rather than over the parapet.
function safePoint(g: Game, p: Soldier, cloud: GasCloud, patch: Vec): Vec {
  const area = playArea(g.map),
    m = gasStrikeRules.edgeMargin,
    home = Math.sign(g.map.spawn[p.team].x) || -1;
  const c = cloudPosition(cloud, g.tick);
  let best: Vec | null = null,
    cost = Infinity;
  // First just past the patch the bot stands in, then clear of the whole strike.
  for (const [from, r] of [
    [patch, cloudRadius(1) + 6],
    [c, gasStrikeRules.shellScatter + cloudRadius(1) + 4],
  ] as const) {
    for (let i = 0; i < 12; i++) {
      const a = (i * Math.PI) / 6,
        v = { x: from.x + Math.cos(a) * r, z: from.z + Math.sin(a) * r };
      if (Math.abs(v.x) > area.width / 2 - m || Math.abs(v.z) > area.depth / 2 - m) continue;
      if (blocked(v.x, v.z, 0.6, g.map) || cloudExposure(g, v, 2)) continue;
      const forward = Math.max(0, (v.x - p.x) * -home);
      const score = dist(p, v) + forward * 3;
      if (score < cost) {
        cost = score;
        best = v;
      }
    }
    if (best) return best;
  }
  const r = gasStrikeRules.shellScatter + cloudRadius(1) + 4;
  return { x: clamp(c.x + home * r, -area.width / 2 + m, area.width / 2 - m), z: c.z };
}
// A bot in a cloud, or at its edge, walks out of it first.
export function escapeGas(g: Game, p: Soldier): Command | null {
  if (!g.gas.clouds.length && !p.gasEscape) return null;
  // Where phosgene pools (Verdun), a masked soldier still fit to fight holds
  // his ground or goes on through it: the gas fills the trench he must take,
  // and the mask keeps most of it out.
  const threat = gasPools(g.map) && masked(p, g.tick) && p.hp > gasPoolRules.pushOnAbove ? null : cloudExposure(g, p, 1);
  let escape = p.gasEscape;
  if (!threat) {
    if (!escape) return null;
    p.gasEscape = null;
    p.path = [];
    p.nextThink = g.tick;
    return null;
  }
  // Replan when the chosen ground turns out to be gassed too, at most once a second.
  const spoiled = !!escape && g.tick - escape.since >= 30 && !!cloudExposure(g, escape.destination, 1);
  if (!escape || g.tick - escape.since > 300 || spoiled) {
    const destination = safePoint(g, p, threat.cloud, threat.at);
    escape = p.gasEscape = { destination, since: g.tick };
    p.path = pathfind(p, destination, g.map, true, gasCost(g));
    if (!p.path.length && walkSegment(p, destination, g.map)) p.path = [destination];
    p.nextThink = g.tick + 30;
  }
  if (!p.path.length && g.tick >= p.nextThink && dist(p, escape.destination) > 1) {
    p.path = pathfind(p, escape.destination, g.map, true, gasCost(g));
    p.nextThink = g.tick + 30;
  }
  while (p.path.length && dist(p, p.path[0]) < 0.35 && (p.path.length === 1 || walkSegment(p, p.path[1], g.map))) p.path.shift();
  const c = idle();
  // Without a route yet, head straight for clean air rather than stand in it.
  const toward = safeBotDestination(g, p) ?? (p.path.length ? undefined : escape.destination);
  if (toward) {
    const d = Math.max(0.7, dist(p, toward));
    c.x = (toward.x - p.x) / d;
    c.z = (toward.z - p.z) / d;
    c.yaw = Math.atan2(c.x, -c.z);
    c.sprint = true;
  } else c.yaw = p.yaw;
  c.pitch = 0;
  c.reload = p.ammo < (p.weapon === "serviceRifle" ? 5 : 30) && p.reserve > 0;
  p.mode = "Escape gas";
  return c;
}
