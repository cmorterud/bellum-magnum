import type { ShellKind } from "./shell-kinds";
import type { Vec } from "./engine/vec";
import type { Veteran } from "./section-roster";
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
  // `ranging`: one ranging round onto ground marked through field glasses.
  artillery?: Vec & { area?: boolean; ranging?: boolean; shell?: ShellKind; plan?: "sos" | "lift" };
  // Night maps: send up a flare over this point (src/flares.ts).
  flare?: Vec & { area?: boolean };
  smoke?: boolean;
  melee?: boolean;
  crouch?: boolean;
  // Wanted flat on the belly (src/crouch.ts proneRules); wins over crouch.
  prone?: boolean;
  firstPerson?: boolean;
  // Looking through the field glasses (src/observation-posts.ts): his lenses
  // glint to the enemy, and at a post he is the enemy spotters' first mark.
  observing?: boolean;
  equip?: WeaponSlot;
  loadout?: Loadout;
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
  // Spend valour (src/valour.ts): a trench gun, or a fighter along this line.
  valour?: import("./valour").ValourOrder;
  // An order to his section, by what he looks at (src/section.ts).
  order?: boolean;
  // The boot, at an enemy at arm's length (src/kick.ts).
  kick?: boolean;
  /** The men who lived through his last battle (src/section-veterans.ts), until his section forms. */
  veterans?: Veteran[];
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
});
