// Tanks on the HUD and in the briefing: strings only (src/tanks.ts).
import { factionFor, factions } from "./loadouts";
import type { MapDefinition } from "./map";
import type { Game } from "./simulation";
import type { Event, Soldier } from "./sim-types";
import { angleDelta } from "./awareness";
import {
  cannonBears,
  crewTank,
  machineGunMounts,
  nearbyTank,
  fieldsTanks,
  supportsTanks,
  tankGun,
  tankLabel,
  tankModelFor,
  tankRules,
  type Tank,
} from "./tanks";
import { aimName, fireName } from "./input-names";
import { saveKeys } from "./save-store";

export const tankStorageKey = saveKeys.tanks;

// The commander's panel in place of the weapon panel: the hull, then the
// machine guns and the main gun side by side, each with its ammunition, a
// loading bar and whether it can bear on the crosshair.
export function tankPanel(g: Game, p: Soldier, keys: { interact: string; forward: string; backward: string; left: string; right: string }) {
  const t = crewTank(g, p);
  if (!t) return "";
  const bar = (fraction: number) => `<div class="bar"><i style="width:${Math.max(0, Math.min(1, fraction)) * 100}%"></i></div>`;
  const line = (text: string, warn = false) => `<small${warn ? ' class="warn"' : ""}>${text}</small>`;
  // Machine guns.
  const mount = machineGunMounts[t.model][t.mg.mount];
  const mgLoading = t.mg.reloadAt ? 1 - (t.mg.reloadAt - g.tick) / tankRules.mgReloadTicks : 1;
  const mgStatus = t.mg.reloadAt
    ? line(`RELOADING · ${((t.mg.reloadAt - g.tick) / 30).toFixed(1)}s`)
    : !t.mg.ammo
      ? line("OUT OF BULLETS", true)
      : mount
        ? line(`READY · ${fireName()}`)
        : line("CAN'T AIM THERE · TURN THE TANK", true);
  const mg = `<div>${line(`${t.mg.weaponId.toUpperCase()} MACHINE GUNS`)}<strong>${t.mg.ammo}<em> / ${t.mg.reserve}</em></strong>${bar(mgLoading)}${mgStatus}</div>`;
  // Main gun.
  const loading = Math.max(0, t.cannon.nextShot - g.tick);
  const bears = cannonBears(t, p.yaw);
  const refused = t.cannon.held || g.tick - t.cannon.refused < 45;
  const arc = t.model === "mark-iv" ? "SIDE GUNS · AIM LEFT OR RIGHT" : "FRONT GUN · TURN THE TANK";
  const gunStatus = !t.cannon.ammo
    ? line("OUT OF SHELLS", true)
    : loading
      ? line(`LOADING · ${(loading / 30).toFixed(1)}s${t.cannon.held ? " · FIRES WHEN LOADED" : ""}`)
      : !bears
        ? line(arc, refused)
        : !t.cannon.clear
          ? line("GROUND IN THE WAY · AIM FARTHER", refused)
          : line(`READY · ${aimName()}`);
  const gun = `<div>${line(tankGun(t.model).toUpperCase())}<strong>${t.cannon.ammo}<em> SHELLS</em></strong>${bar(1 - loading / tankRules.cannonReloadTicks)}${gunStatus}</div>`;
  const kmh = Math.abs(t.speed) * 3.6;
  const drive =
    t.state !== "mobile"
      ? tankLabel(t)
      : Math.abs(t.speed) < 0.05
        ? "STOPPED"
        : t.speed > 0
          ? `FORWARD · ${kmh.toFixed(1)} KM/H`
          : `BACK · ${kmh.toFixed(1)} KM/H`;
  return (
    `<div class="tank-plate">${tankPlan(t, p.yaw, bears && !loading && t.cannon.clear && t.cannon.ammo > 0, !!mount)}<div>` +
    `<small>${t.name.toUpperCase()} · ${Math.ceil((t.hp / tankRules.hp) * 100)}% HEALTH${t.splash > 0.35 ? " · VIEW BLOCKED BY HITS" : ""}</small>` +
    `<div class="bar hull${t.hp < tankRules.hp * 0.4 ? " low" : ""}"><i style="width:${(t.hp / tankRules.hp) * 100}%"></i></div>` +
    `<small class="tank-drive${t.state !== "mobile" ? " warn" : ""}">${drive}</small>` +
    `<div class="bar engine"><i style="width:${Math.round((t.effort ?? 0) * 100)}%"></i></div></div></div>` +
    `<div class="tank-guns">${mg}${gun}</div>` +
    `<small>${keys.forward}/${keys.backward} DRIVE · ${keys.left}/${keys.right} STEER · ${keys.interact} · GET OUT</small>`
  );
}

// A plan of the hull from above, nose up: the main gun's arc (gold when it
// bears), each machine gun's arc, and a line where the commander is looking.
export function tankPlan(t: Pick<Tank, "model" | "yaw" | "state">, aimYaw: number, cannonReady: boolean, mgBears: boolean) {
  const rel = angleDelta(t.yaw, aimYaw),
    size = 84,
    c = size / 2,
    scale = 7;
  const wedge = (bearing: number, arc: number, r: number, cls: string, ox = 0, oy = 0) => {
    const a0 = bearing - arc,
      a1 = bearing + arc;
    const p = (a: number) => `${(c + ox + Math.sin(a) * r).toFixed(1)},${(c + oy - Math.cos(a) * r).toFixed(1)}`;
    return `<path class="${cls}" d="M${(c + ox).toFixed(1)},${(c + oy).toFixed(1)} L${p(a0)} A${r},${r} 0 ${arc * 2 > Math.PI ? 1 : 0},1 ${p(a1)} Z"/>`;
  };
  const arcs =
    t.model === "mark-iv"
      ? wedge(Math.PI / 2 + 0.2, 1.2, 36, `gun${cannonReady ? " ready" : ""}`) +
        wedge(-Math.PI / 2 - 0.2, 1.2, 36, `gun${cannonReady ? " ready" : ""}`)
      : wedge(0, t.model === "a7v" ? 0.8 : 0.55, 38, `gun${cannonReady ? " ready" : ""}`);
  const mgs = machineGunMounts[t.model]
    .map((m) => wedge(m.bearing, m.arc, 18, `mg${mgBears ? " live" : ""}`, m.s * scale * 0.6, -m.f * scale * 0.6))
    .join("");
  const w = tankRules.width * scale * 0.6,
    l = tankRules.length * scale * 0.6;
  const aim = `<line class="aim" x1="${c}" y1="${c}" x2="${(c + Math.sin(rel) * 40).toFixed(1)}" y2="${(c - Math.cos(rel) * 40).toFixed(1)}"/>`;
  return `<svg class="tank-plan" viewBox="0 0 ${size} ${size}" aria-hidden="true">${arcs}${mgs}<rect class="hull${t.state === "immobilized" ? " hurt" : ""}" x="${c - w / 2}" y="${c - l / 2}" width="${w}" height="${l}" rx="2"/><path class="nose" d="M${c - 4},${c - l / 2 + 5} L${c},${c - l / 2 + 1} L${c + 4},${c - l / 2 + 5}"/>${aim}</svg>`;
}

// The prompt beside a friendly tank.
export function tankPrompt(g: Game, p: Soldier, interact: string) {
  const t = nearbyTank(g, p);
  if (!t) return "";
  return `<small>${interact} · DRIVE TANK</small>`;
}

// A line for the status strip when something happens to a tank the player
// would care about.
export function tankNotice(g: Game, e: Event, p: Soldier): string | undefined {
  if (e.type !== "tank") return undefined;
  const own = e.team === p.team,
    mine = crewTank(g, p)?.id === e.tank;
  switch (e.phase) {
    case "spawn":
      return own ? "OUR TANK IS COMING" : "ENEMY TANK COMING";
    case "knockedOut":
      return own ? "OUR TANK IS DESTROYED" : "ENEMY TANK DESTROYED";
    case "immobilized":
      return mine ? "YOU CAN'T MOVE · GUNS STILL WORK" : own ? "OUR TANK CAN'T MOVE" : "ENEMY TANK CAN'T MOVE";
    case "ditched":
      return mine ? "STUCK · THE CREW IS FREEING IT" : undefined;
    case "stalled":
      return mine ? "ENGINE STOPPED · RESTARTING" : undefined;
    case "restarted":
      return mine ? "ENGINE RUNNING" : undefined;
    case "unditched":
      return mine ? "FREE AGAIN" : undefined;
    // The shooter reads the hit at the crosshair (src/tank-hit-feedback.ts).
    case "pierced":
      return mine ? "HIT BY AN ANTI-TANK RIFLE" : undefined;
    default:
      return undefined;
  }
}

// The briefing's switch, on the maps that have tanks.
export function tankChoice(map: Pick<MapDefinition, "id" | "offensive">, on: boolean) {
  if (!supportsTanks(map)) return "";
  const sides = (["blue", "red"] as const).filter((team) => fieldsTanks(map, team));
  const names = sides.map((team) => `${factions[factionFor(map, team)].name}: ${tankModelFor(map, team).name}`).join(" · ");
  return `<label class="tank-choice"><input id="tanks" type="checkbox" ${on ? "checked" : ""}> Tanks<small>${sides.length > 1 ? "One each side" : "One for the attackers"}. Bots drive until you get in · ${names}</small></label>`;
}

export const tankBrief = (interact: string) =>
  `Walk up to your own tank and press ${interact} to drive it. Bullets don't hurt tanks. Stop them with grenades, artillery or the Anti-tank class.`;
