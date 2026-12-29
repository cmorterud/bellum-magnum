import { keyLabel, moveLabel, type ControlAction, type ControlSettings } from "./controls";
import { aimName, fireName, inputNames, lookName, pauseName } from "./input-names";

// The controls strip along the bottom of the HUD. Controls that only work in
// the player's current situation (their kit, a mounted gun, a tank, a gas
// cloud) come first and are marked `context`, so they can be drawn bold. The
// rest is only what a new player needs first: the pause page has every key.
export interface ControlHint {
  text: string;
  context?: boolean;
  /** The guns are his to call: the key is drawn as a key, and glows. */
  call?: string;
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
      /** Alone in Eye in the Sky: the gun overhead is a key away. */
      overhead?: boolean;
    }
  | { kind: "tank"; artillery?: boolean }
  | { kind: "gun" }
  | { kind: "horse" }
  | { kind: "gunship"; waiting?: boolean; alone?: boolean }
  | { kind: "fieldGun" }
  | { kind: "mortar" };

export function controlHints(settings: Pick<ControlSettings, "bindings">, s: HintSituation = { kind: "foot" }): ControlHint[] {
  const key = (action: ControlAction) => keyLabel(settings.bindings[action]);
  const move = moveLabel(settings),
    fires = fireName(),
    aims = aimName();
  const special = (text: string): ControlHint => ({ text, context: true });
  const plain = (text: string): ControlHint => ({ text });
  const call = (action: ControlAction): ControlHint => ({ ...special(`${key(action)} CALL ARTILLERY`), call: key(action) });
  if (s.kind === "tank")
    return [
      special(`${move} DRIVE`),
      special(`${fires} MACHINE GUNS`),
      special(`${aims} MAIN GUN`),
      special(`${key("interact")} GET OUT`),
      s.artillery ? call("tactical") : plain(`${key("tactical")} MAP`),
    ];
  if (s.kind === "horse")
    return [
      special(`${key("forward")}/${key("backward")} FASTER / SLOWER`),
      special(`${lookName()} STEER`),
      special(`${fires} SABRE`),
      special(`${key("mantle")} JUMP`),
      special(`${key("sprint")} SPRINT`),
      special(`${key("crouch")} LIE LOW`),
      plain(`${pauseName()} ALL KEYS`),
    ];
  // On the way in there is nothing to do yet but look.
  if (s.kind === "gunship" && s.waiting) return [special(`${lookName()} LOOK AROUND`), plain(`${pauseName()} ALL KEYS`)];
  if (s.kind === "gunship")
    return [
      special(`${lookName()} MARK ENEMIES`),
      special(`${key("interact")} CIRCLE THERE`),
      special(`${key("forward")} LOW PASS`),
      special(`${key("backward")} CLIMB`),
      special(`${key("grenade")} BOMB`),
      ...(s.alone ? [special(`${key("sidearm")} GO ON FOOT`)] : []),
      plain(`${fires} FIRE`),
      plain(`${key("reload")} RELOAD`),
    ];
  if (s.kind === "mortar")
    return [
      special(`${aims} MAP`),
      special(`${lookName()} TURN`),
      special(`${key("forward")}/${key("backward")} FARTHER / CLOSER`),
      special(`${fires} FIRE`),
      special(`${key("interact")} STAND UP`),
    ];
  if (s.kind === "fieldGun")
    return [
      special(`${lookName()} AIM`),
      special(`${fires} FIRE`),
      special(`${key("reload")} SWITCH SHELL`),
      special(`${key("interact")} STAND UP`),
    ];
  if (s.kind === "gun") return [special(`${fires} FIRE`), special(`${key("reload")} RELOAD`), special(`${key("interact")} GET OFF`)];
  const context: ControlHint[] = [];
  if (s.gas) context.push(special(`${key("mask")} GAS MASK`));
  // The battery has reloaded: the glasses key leads the bar until used.
  if (s.overhead) context.push(special(`${inputNames.pad?.again ?? key("primary")} GO TO THE PLANE'S GUN`));
  if (s.artillery) context.push(call("glasses"), special(`${key("tactical")} MAP`));
  const kit = s.mortar ? "MORTAR" : "GUN";
  if (s.emplacement === "preview") context.push(special(`${fires} SET UP ${kit}`), special(`${key("emplace")} CANCEL`));
  else if (s.emplacement === "carry") context.push(special(`${key("emplace")} SET UP ${s.mortar ? "MORTAR" : "MACHINE GUN"}`));
  else if (s.emplacement === "placed") context.push(special(`${key("emplace")} PICK UP ${kit}`));
  // Kit-specific versions of the two mouse buttons replace the general ones.
  const aim = s.scoped ? special(`${aims} SCOPE 4×`) : plain(`${aims} AIM`);
  const fire = s.flame ? special(`${fires} FLAME`) : s.antiTank ? special(`${fires} SHOOT TANKS`) : plain(`${fires} SHOOT`);
  return [
    ...context,
    plain(`${move} MOVE`),
    plain(`${key("sprint")} RUN`),
    aim,
    fire,
    plain(`${key("reload")} RELOAD`),
    plain(`${key("crouch")} CROUCH`),
    plain(`${key("interact")} USE`),
    plain(`${pauseName()} ALL KEYS`),
  ];
}
