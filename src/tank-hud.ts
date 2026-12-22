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
    ? line(`NEW BELT · ${((t.mg.reloadAt - g.tick) / 30).toFixed(1)}s`)
    : !t.mg.ammo
      ? line("OUT OF BELTS", true)
      : mount
        ? line(`${mount.name.toUpperCase()} BEARS · ${fireName()}`)
        : line("NO GUN BEARS · TURN THE HULL", true);
  const mg = `<div>${line(`${t.mg.weaponId.toUpperCase()} MACHINE GUNS`)}<strong>${t.mg.ammo}<em> / ${t.mg.reserve}</em></strong>${bar(mgLoading)}${mgStatus}</div>`;
  // Main gun.
  const loading = Math.max(0, t.cannon.nextShot - g.tick);
  const bears = cannonBears(t, p.yaw);
  const refused = t.cannon.held || g.tick - t.cannon.refused < 45;
  const arc = t.model === "mark-iv" ? "SPONSONS FIRE TO THE SIDES · AIM LEFT OR RIGHT" : "NOSE GUN · TURN THE HULL TO BEAR";
  const gunStatus = !t.cannon.ammo
    ? line("NO ROUNDS LEFT", true)
    : loading
      ? line(`LOADING · ${(loading / 30).toFixed(1)}s${t.cannon.held ? " · FIRES WHEN LOADED" : ""}`)
      : !bears
        ? line(arc, refused)
        : !t.cannon.clear
          ? line("GROUND IN THE WAY · THE GUN SITS LOW · AIM FARTHER OUT", refused)
          : line(`READY · ${aimName()}`);
  const gun = `<div>${line(tankGun(t.model).toUpperCase())}<strong>${t.cannon.ammo}<em> RDS</em></strong>${bar(1 - loading / tankRules.cannonReloadTicks)}${gunStatus}</div>`;
  const kmh = Math.abs(t.speed) * 3.6;
  const drive =
    t.state !== "mobile"
      ? tankLabel(t)
      : Math.abs(t.speed) < 0.05
        ? "IDLING"
        : t.speed > 0
          ? `AHEAD · ${kmh.toFixed(1)} KM/H`
          : `ASTERN · ${kmh.toFixed(1)} KM/H`;
  return (
    `<div class="tank-plate">${tankPlan(t, p.yaw, bears && !loading && t.cannon.clear && t.cannon.ammo > 0, !!mount)}<div>` +
    `<small>${t.name.toUpperCase()} · ${Math.ceil((t.hp / tankRules.hp) * 100)}% HULL${t.splash > 0.35 ? " · SPLASH ON THE SLITS" : ""}</small>` +
    `<div class="bar hull${t.hp < tankRules.hp * 0.4 ? " low" : ""}"><i style="width:${(t.hp / tankRules.hp) * 100}%"></i></div>` +
    `<small class="tank-drive${t.state !== "mobile" ? " warn" : ""}">${drive}</small>` +
    `<div class="bar engine"><i style="width:${Math.round((t.effort ?? 0) * 100)}%"></i></div></div></div>` +
    `<div class="tank-guns">${mg}${gun}</div>` +
    `<small>${keys.forward}/${keys.backward} THROTTLE · ${keys.left}/${keys.right} STEER · ${keys.interact} · CLIMB OUT</small>`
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
  const crew = t.driver !== undefined ? " · ITS BOT CREW CLIMBS OUT" : "";
  return `<small>${interact} · TAKE COMMAND OF THE ${t.name.toUpperCase()}${crew}</small>`;
}

// A line for the status strip when something happens to a tank the player
// would care about.
export function tankNotice(g: Game, e: Event, p: Soldier): string | undefined {
  if (e.type !== "tank") return undefined;
  const own = e.team === p.team,
    mine = crewTank(g, p)?.id === e.tank;
  const name = tankModelFor(g.map, e.team).name.toUpperCase();
  switch (e.phase) {
    case "spawn":
      return own ? `OUR ${name} IS MOVING UP` : `ENEMY ${name} REPORTED`;
    case "knockedOut":
      return own ? `OUR ${name} IS KNOCKED OUT` : `ENEMY ${name} KNOCKED OUT`;
    case "immobilized":
      return mine ? "TRACK THROWN · GUNS STILL FIGHT" : own ? `OUR ${name} HAS THROWN A TRACK` : `ENEMY ${name} IMMOBILIZED`;
    case "ditched":
      return mine ? "DITCHED · THE CREW ARE WORKING HER FREE" : undefined;
    case "stalled":
      return mine ? "ENGINE STALLED · RESTARTING" : undefined;
    case "restarted":
      return mine ? "ENGINE RUNNING" : undefined;
    case "unditched":
      return mine ? "CLEAR OF THE DITCH" : undefined;
    // The shooter reads the hit at the crosshair (src/tank-hit-feedback.ts).
    case "pierced":
      return mine ? "ROUND THROUGH THE PLATE · ANTI-TANK RIFLE" : undefined;
    default:
      return undefined;
  }
}

// The briefing's switch, on the maps that have tanks.
export function tankChoice(map: Pick<MapDefinition, "id" | "offensive">, on: boolean) {
  if (!supportsTanks(map)) return "";
  const sides = (["blue", "red"] as const).filter((team) => fieldsTanks(map, team));
  const names = sides.map((team) => `${factions[factionFor(map, team)].name}: ${tankModelFor(map, team).name}`).join(" · ");
  return `<label class="tank-choice"><input id="tanks" type="checkbox" ${on ? "checked" : ""}> Tanks<small>${sides.length > 1 ? "One a side" : "One at a time for the attack"}, crewed by bots until you climb in · ${names}</small></label>`;
}

export const tankBrief = (interact: string) =>
  `With tanks on, each side fields one at a time, crewed by a bot. Tanks are slow, slower than walking, and cross ordinary trenches but ditch in wider gaps. Ordinary bullets only splash them, blurring the crew's view; knock them out with grenades on or against the plates, artillery, another tank's gun, or Support's anti-tank kit, whose rounds go through the plate and can wound the crew. Walk up to your own and press ${interact} to take command: its bot climbs out. W and S drive, A and D steer, the mouse lays the guns, left button fires whichever machine gun can swing onto the crosshair, and holding the right button fires the main gun each time it is loaded and bears. The Mark IV's 6-pounders sit in side sponsons, so aim left or right of the hull; the A7V and Saint-Chamond carry theirs in the nose.`;
