import { keyLabel, moveLabel, type ControlAction, type ControlSettings } from "./controls";
import { aimName, fireName, lookName } from "./input-names";

// The controls strip along the bottom of the HUD. Controls that only work in
// the player's current situation (their kit, a mounted gun, a tank, a gas
// cloud) come first and are marked `context`, so they can be drawn bold.
export interface ControlHint {
  text: string;
  context?: boolean;
}
export type HintSituation =
  | {
      kind: "foot";
      scoped?: boolean;
      antiTank?: boolean;
      flame?: boolean;
      emplacement?: "carry" | "placed" | "preview";
      mortar?: boolean;
      gas?: boolean;
      artillery?: boolean;
    }
  | { kind: "tank"; artillery?: boolean }
  | { kind: "gun" }
  | { kind: "fieldGun" }
  | { kind: "mortar" };

export function controlHints(settings: Pick<ControlSettings, "bindings">, s: HintSituation = { kind: "foot" }): ControlHint[] {
  const key = (action: ControlAction) => keyLabel(settings.bindings[action]);
  const move = moveLabel(settings),
    fires = fireName(),
    aims = aimName();
  const special = (text: string): ControlHint => ({ text, context: true });
  const plain = (text: string): ControlHint => ({ text });
  if (s.kind === "tank")
    return [
      special(`${move} DRIVE`),
      special(`${fires} MACHINE GUNS`),
      special(`${aims} MAIN GUN`),
      special(`${key("interact")} CLIMB OUT`),
      s.artillery ? special(`${key("tactical")} CALL ARTILLERY`) : plain(`${key("tactical")} TACTICAL MAP`),
    ];
  if (s.kind === "mortar")
    return [
      special(`${lookName()} TRAVERSE`),
      special(`${key("forward")}/${key("backward")} RANGE`),
      special(`${fires} DROP BOMB`),
      special(`${key("interact")} STAND UP`),
    ];
  if (s.kind === "fieldGun")
    return [
      special(`${lookName()} LAY GUN`),
      special(`${fires} FIRE`),
      special(`${key("reload")} SWITCH AP / HE`),
      special(`${key("interact")} STAND UP`),
    ];
  if (s.kind === "gun") return [special(`${fires} FIRE`), special(`${key("reload")} RELOAD`), special(`${key("interact")} DISMOUNT`)];
  const context: ControlHint[] = [];
  if (s.gas) context.push(special(`${key("mask")} GAS MASK`));
  // The battery has reloaded: the glasses and map keys lead the bar until used.
  if (s.artillery) context.push(special(`${key("glasses")} FIELD GLASSES`), special(`${key("tactical")} ARTILLERY MAP`));
  const kit = s.mortar ? "MORTAR" : "GUN";
  if (s.emplacement === "preview") context.push(special(`${fires} SET UP ${kit}`), special(`${key("emplace")} CANCEL`));
  else if (s.emplacement === "carry") context.push(special(`${key("emplace")} SET UP ${s.mortar ? "MORTAR" : "MACHINE GUN"}`));
  else if (s.emplacement === "placed") context.push(special(`${key("emplace")} PACK UP ${kit}`));
  // Kit-specific versions of the two mouse buttons replace the general ones.
  const aim = s.scoped ? special(`${aims} SCOPE 4×`) : plain(`${aims} AIM`);
  const fire = s.flame ? special(`${fires} FLAME`) : s.antiTank ? special(`${fires} FIRE AP ROUND`) : plain(`${fires} FIRE`);
  return [
    ...context,
    plain(`${move} MOVE`),
    plain(`${key("sprint")} SPRINT`),
    aim,
    fire,
    plain(`${key("reload")} RELOAD`),
    plain(`${key("melee")} BAYONET`),
    plain(`${key("sprint")} + ${key("melee")} BAYONET CHARGE`),
    plain(`${key("whistle")} WHISTLE SQUAD CHARGE`),
    plain(`${key("grenade")} GRENADE`),
    plain(`${key("smoke")} SMOKE`),
    plain(`${key("crouch")} CROUCH`),
    plain(`${key("prone")} PRONE`),
    plain(`${key("sprint")} + ${key("crouch")} SLIDE`),
    plain(`${key("sprint")} + ${key("prone")} DIVE`),
    plain(`${key("mantle")} HOP / MANTLE`),
    plain(`${key("view")} CHANGE VIEW`),
    plain(`${key("primary") === key("sidearm") ? key("primary") : `${key("primary")} / ${key("sidearm")}`} WEAPONS`),
    plain(`${key("interact")} INTERACT`),
    ...(s.artillery ? [] : [plain(`${key("glasses")} FIELD GLASSES`), plain(`${key("tactical")} TACTICAL MAP`)]),
  ];
}
