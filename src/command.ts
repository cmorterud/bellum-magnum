import type { ShellKind } from "./shell-kinds";
import type { Vec } from "./engine/vec";
import type { Veteran } from "./section-roster";
import type { PlayerPick } from "./class-mastery";
import type { WeaponSlot, Loadout } from "./loadouts";

export interface Command {
  x: number;
  z: number;
  yaw: number;
  pitch: number;
  sprint: boolean;
  aim: boolean;
  fire: boolean;
  reload: boolean;
  mantle: boolean;
  grenade: boolean;
  artillery?: Vec & { area?: boolean; shell?: ShellKind };
  // Night maps: send up a flare over this point (src/flares.ts).
  flare?: Vec & { area?: boolean };
  smoke?: boolean;
  melee?: boolean;
  crouch?: boolean;
  // Wanted flat on the belly (src/crouch.ts proneRules); wins over crouch.
  prone?: boolean;
  firstPerson?: boolean;
  // Looking through the field glasses (src/observation-posts.ts): his lenses
  // glint to the enemy, and at a post he is worth an enemy strike.
  observing?: boolean;
  // Has the map open, picking a target: his side's bots leave the guns to him
  // (src/artillery.ts botsMayCall).
  planning?: boolean;
  equip?: WeaponSlot;
  loadout?: Loadout;
  /** What he has picked for each class and gun, until the room has it (src/class-mastery.ts). */
  masteries?: PlayerPick[];
  interact?: boolean;
  deployGun?: boolean;
  packGun?: boolean;
  redeploy?: boolean;
  // Pressed this tick: put the gas mask on or take it off; call gas shells.
  gasMask?: boolean;
  gasStrike?: Vec & { area?: boolean };
  // Bots only: launch speed for a planned short or lobbed frag.
  throwSpeed?: number;
  // Blow the whistle for a squad bayonet charge (src/charge.ts).
  whistle?: boolean;
  // Spend valour (src/valour.ts): up to the gun of the aeroplane.
  valour?: boolean;
  // An order to his section, by what he looks at (src/section.ts).
  order?: boolean;
  // The boot, at an enemy at arm's length (src/kick.ts).
  kick?: boolean;
  /** The men who lived through his last battle (src/section-veterans.ts), until his section forms. */
  veterans?: Veteran[];
  /** The number behind his own name (src/soldier-name.ts), until the room has it. */
  nameSeed?: number;
  // Hold the Line: put this up here (src/hold-works.ts), and call for the next wave early.
  build?: import("./hold-works").WorkOrder;
  callWave?: boolean;
  // Where to deploy after death: a home flag's point (its sector id), a
  // squadmate ("mate:<id>", src/player-squads.ts) or "" for the rear lines.
  deploy?: string;
  // Raw drive keys for a tank commander: forward/back and steer (src/tanks.ts).
  // On a mortar, forward/back wind the range card.
  // A vehicle's throttle and wheel keys; toward, when set, is the camera's
  // heading, and a patrol car's driver goes where he looks (src/sidecar.ts).
  drive?: { throttle: number; turn: number; toward?: number };
  // Bots on a mortar: the range they want the tube laid at (src/mortar.ts).
  mortarRange?: number;
  // At a field gun: load this round next (src/field-guns.ts).
  shell?: import("./field-gun-stats").FieldGunShell;
}
// Every field is there from the start, so that all commands have one shape and
// the bots' loops over them stay quick (src/sim/soldier-shape.ts).
export const idle = (): Command => ({
  x: 0,
  z: 0,
  yaw: 0,
  pitch: 0,
  sprint: false,
  aim: false,
  fire: false,
  reload: false,
  mantle: false,
  grenade: false,
  artillery: undefined,
  flare: undefined,
  smoke: undefined,
  melee: undefined,
  crouch: undefined,
  prone: undefined,
  firstPerson: undefined,
  observing: undefined,
  planning: undefined,
  equip: undefined,
  loadout: undefined,
  masteries: undefined,
  interact: undefined,
  deployGun: undefined,
  packGun: undefined,
  redeploy: undefined,
  gasMask: undefined,
  gasStrike: undefined,
  throwSpeed: undefined,
  whistle: undefined,
  valour: undefined,
  order: undefined,
  kick: undefined,
  veterans: undefined,
  nameSeed: undefined,
  build: undefined,
  callWave: undefined,
  deploy: undefined,
  drive: undefined,
  mortarRange: undefined,
  shell: undefined,
});

// One-shot presses survive a fold; held state comes from the newer command.
const pressKeys = [
  "fire",
  "reload",
  "mantle",
  "grenade",
  "smoke",
  "melee",
  "interact",
  "deployGun",
  "packGun",
  "redeploy",
  "whistle",
  "order",
  "kick",
  "callWave",
  "valour",
] as const;
const orderKeys = ["artillery", "flare", "gasStrike", "loadout", "masteries", "veterans", "build"] as const;
/** Two commands in one: how the player stands and looks now, and everything either pressed. */
export function foldCommands(older: Command, newer: Command): Command {
  const command: Command = { ...newer };
  for (const key of pressKeys) if (older[key]) command[key] = true;
  command.equip = newer.equip ?? older.equip;
  command.nameSeed = newer.nameSeed ?? older.nameSeed;
  for (const key of orderKeys) if (!command[key] && older[key]) Object.assign(command, { [key]: older[key] });
  if (older.gasMask) command.gasMask = true;
  if (!command.shell && older.shell) command.shell = older.shell;
  return command;
}
