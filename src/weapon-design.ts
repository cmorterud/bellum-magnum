import type { RiflePart, RifleShape } from "./rifle-geometry";
import type { WeaponKind } from "./weapons";
import type { ClipLoading } from "./rifle-reload";

type V = [number, number, number];
/** How far the line through the sights runs above the bore's frame, unless a weapon says otherwise. */
export const sightHeight = 0.1125;
export type ReloadStyle = "clip" | "tube" | "pan" | "belt" | "crescent" | "box" | "revolver" | "shells" | "strip";
export interface WeaponDesign {
  family: string;
  kind: WeaponKind;
  parts: RiflePart[];
  actionParts: RiflePart[];
  viewParts?: RiflePart[];
  magazine: RiflePart;
  reload: ReloadStyle;
  // How a bolt-action rifle's rounds go in (see rifle-reload.ts).
  clip?: ClipLoading;
  muzzle: number;
  front: number;
  rear: number;
  // The height of this weapon's own sight line.
  sight?: number;
  feed: V;
  grip: V;
  actionOrigin: V;
  boltGrip: V;
  lift: number;
  travel: number;
  soundPitch: number;
  trigger?: V;
  // A feed cover hinged at its front edge, its size and how far it swings up (degrees).
  cover?: { hinge: V; size: V; open: number };
}
const part = (name: string, shape: RifleShape, at: V, size: V, tint = "steel", rotation?: V): RiflePart => ({
  name,
  shape,
  at,
  size,
  tint,
  ...(rotation ? { rotation } : {}),
});
const round = (name: string, at: V, size: V, tint = "steel") =>
  part(
    name,
    name.includes("barrel") || name === "Ruby muzzle" || name === "Lewis cooling shroud" ? "barrel" : "shroud",
    at,
    size,
    tint,
    [90, 0, 0],
  );
const box = (name: string, at: V, size: V, tint = "steel") => part(name, "slot", at, size, tint);
const stock = (length: number, width = 0.105, height = 0.17, z = 0.04) =>
  part("wooden stock", "stock", [0, -0.045, z], [width, length, height], "walnut", [90, 0, 0]);
const guard = () => part("open trigger guard", "guard", [0, -0.105, 0.18], [0.012, 0.09, 0.14]);
// A band hugs the wood and metal it wraps, a few millimetres proud of them. Each
// piece is [width, bottom, top]: one around the stock or fore-end, and where the
// barrel or handguard rides above the wood, a second around that.
type BandPiece = [number, number, number];
const band = (z: number, pieces: BandPiece[]) =>
  pieces.map(([width, bottom, top]) => round("barrel band", [0, (bottom + top) / 2, z], [width, 0.025, top - bottom]));
// `swivel` is the underside of the stock where the front sling swivel hangs.
const furniture: Record<string, { rear: [number, BandPiece[]]; front: [number, BandPiece[]]; swivel: number }> = {
  smle: {
    rear: [-0.56, [[0.095, -0.08, 0.045]]],
    front: [
      -0.32,
      [
        [0.088, -0.0775, 0.0055],
        [0.085, 0, 0.05],
      ],
    ],
    swivel: -0.0722,
  },
  gewehr: {
    rear: [
      -0.42,
      [
        [0.075, -0.074, 0.007],
        [0.05, 0.003, 0.0455],
      ],
    ],
    front: [-0.55, [[0.04, 0.005, 0.045]]],
    swivel: -0.0728,
  },
  berthier: {
    rear: [
      -0.42,
      [
        [0.06, -0.069, 0.005],
        [0.05, 0.003, 0.0455],
      ],
    ],
    front: [-0.55, [[0.08, -0.0675, 0.0475]]],
    swivel: -0.0672,
  },
  lebel: {
    rear: [
      -0.42,
      [
        [0.072, -0.0792, 0.0144],
        [0.05, 0.003, 0.0455],
      ],
    ],
    front: [
      -0.55,
      [
        [0.065, -0.0675, 0.001],
        [0.04, 0.002, 0.045],
      ],
    ],
    swivel: -0.0778,
  },
  mauser: {
    rear: [
      -0.4,
      [
        [0.075, -0.074, 0.007],
        [0.05, 0.003, 0.0455],
      ],
    ],
    front: [-0.56, [[0.07, -0.07, 0.045]]],
    swivel: -0.0728,
  },
};
// The bayonet is fixed at the muzzle: the blade runs forward tucked beneath the
// barrel, and its guard covers the blade's root and reaches up to ring the barrel.
export function bayonetMount(muzzle: number): { blade: { at: V; size: V }; guard: { at: V; size: V } } {
  return {
    blade: { at: [0, -0.012, muzzle - 0.12], size: [0.009, 0.3, 0.03] },
    guard: { at: [0, 0.0035, muzzle + 0.03], size: [0.03, 0.083, 0.014] },
  };
}
// The models were laid out for a figure seen across a field, with everything
// about half as wide again as life. Seen past the eye that is a drainpipe, so
// a finished design is narrowed here: widths and sideways places by `by`, and
// parts that are round stay round.
function slim(design: WeaponDesign, by: number): WeaponDesign {
  const across = ([x, y, z]: V): V => [x * by, y, z];
  const part = (p: RiflePart): RiflePart => {
    const turned = Math.abs(p.rotation?.[2] ?? 0) > 85 && !p.rotation?.[0],
      round =
        p.rotation?.[0] === 90 &&
        Math.abs(p.size[0] - p.size[2]) <= 0.01 &&
        p.tint !== "walnut" &&
        (p.name !== "barrel band" || p.size[0] <= 0.05);
    const size: V = turned ? [p.size[0], p.size[1] * by, p.size[2]] : [p.size[0] * by, p.size[1], round ? p.size[2] * by : p.size[2]];
    return { ...p, at: across(p.at), size };
  };
  return {
    ...design,
    parts: design.parts.map(part),
    actionParts: design.actionParts.map(part),
    ...(design.viewParts && { viewParts: design.viewParts.map(part) }),
    magazine: part(design.magazine),
    feed: across(design.feed),
    grip: across(design.grip),
    actionOrigin: across(design.actionOrigin),
    boltGrip: across(design.boltGrip),
  };
}
// A straight handle runs all the way from the bolt body into its knob, however
// far out that rifle's knob stands; the SMLE's turns down to it.
const rifleAction = (straight: boolean, knob: V): RiflePart[] => [
  round("bolt body", [-0.05, 0.005, 0.02], [0.052, 0.24, 0.052]),
  straight
    ? part("bolt handle", "steel", [(knob[0] - 0.03) / 2, 0, 0], [0.0125, knob[0] + 0.03, 0.0125], "steel", [0, 0, -90])
    : part("bolt handle", "steel", [0.015, 0, 0], [0.015, 0.075, 0.015], "steel", [0, 0, -90]),
  ...(!straight ? [part("bolt handle bend", "shroud", [0.075, -0.028, 0], [0.0125, 0.07, 0.0125], "steel", [0, 0, -140])] : []),
  part("bolt knob", "knob", knob, [0.031, 0.031, 0.031]),
  round("cocking piece", [-0.05, 0.005, 0.15], [0.06, 0.075, 0.06]),
];
// A carbine is its rifle with 18 cm off the barrel and no cleaning rod under it.
function rifle(family: string, carbine = false): WeaponDesign {
  const smle = family === "smle",
    berthier = family === "berthier",
    lebel = family === "lebel",
    mauser = family === "mauser";
  const muzzle = (smle ? -0.7 : berthier ? -0.79 : lebel ? -0.8 : -0.78) + (carbine ? 0.18 : 0);
  const grip: V = smle ? [0.105, -0.055, 0] : [0.115, 0, 0];
  const receiver = round("receiver", [0, 0.025, 0.055], [smle ? 0.075 : 0.068, 0.29, 0.075]);
  const fit = furniture[family],
    rearBand = band(...fit.rear),
    frontBand = band(...fit.front);
  const parts: RiflePart[] = [
    stock(smle ? 0.94 : lebel ? 1.02 : 1, smle ? 0.11 : 0.095, lebel ? 0.19 : 0.165),
    receiver,
    round("barrel", [0, 0.025, (muzzle + 0.03) / 2], [0.035, Math.abs(muzzle - 0.03), 0.035]),
    part(
      "upper handguard",
      "handguard",
      [0, 0.025, smle ? -0.3 : -0.23],
      [smle ? 0.08 : 0.065, smle ? 0.49 : 0.37, 0.045],
      "walnut",
      [90, 0, 0],
    ),
    guard(),
    ...rearBand,
    ...frontBand,
    box("ejection port", [0.026, 0.05, 0.035], [0.012, 0.012, 0.13], "dark"),
    ...(carbine ? [] : [round("cleaning rod", [0, -0.035, -0.53], [0.007, 0.36, 0.007])]),
    // The top of the loop is sunk 3 mm into the underside of the stock.
    part("sling swivel", "sling", [0, fit.swivel - 0.012, -0.38], [0.009, 0.03, 0.05]),
    part("buttplate", "buttplate", [0, -0.09, 0.54], [0.1, 0.015, 0.17], "steel", [90, 0, 0]),
  ];
  if (smle) {
    parts.push(round("SMLE full wooden fore-end", [0, -0.02, -0.51], [0.09, 0.21, 0.115], "walnut"));
    parts.push(round("SMLE full nose cap", [0, 0.005, -0.61], [0.106, 0.1, 0.14]));
    for (const side of [-1, 1]) parts.push(box("SMLE protective sight wing", [side * 0.026, 0.095, -0.65], [0.012, 0.08, 0.055]));
    parts.push(box("SMLE charger bridge", [0, 0.07, 0.035], [0.07, 0.018, 0.04]));
  } else if (lebel) {
    parts.push(round("Lebel tubular magazine", [0, -0.035, -0.34], [0.06, 0.65, 0.06], "walnut"));
    parts.push(box("Lebel side loading gate", [-0.039, 0.012, -0.015], [0.008, 0.055, 0.09], "dark"));
  } else if (berthier) {
    parts.push(box("Berthier charger guide", [0, 0.066, 0.07], [0.065, 0.028, 0.04]));
    // The nose ferrule closes over the tip of the stock and the barrel above it.
    parts.push(round("Berthier long nose ferrule", [0, -0.01, -0.5175], [0.075, 0.105, 0.11]));
  } else if (mauser) {
    // The Ottoman Model 1903: the Mauser 98 action with a plain tangent rear
    // sight instead of the Lange ramp, and a handguard reaching back to the
    // receiver ring.
    parts.push(box("Mauser 1903 tangent sight", [0, 0.062, -0.115], [0.042, 0.02, 0.085]));
    parts.push(part("Mauser 1903 long handguard", "handguard", [0, 0.036, -0.105], [0.06, 0.13, 0.04], "walnut", [90, 0, 0]));
    parts.push(round("Mauser 1903 nose cap", [0, 0.005, -0.66], [0.07, 0.07, 0.1]));
  } else {
    parts.push(part("Gewehr Lange sight ramp", "handguard", [0, 0.067, -0.16], [0.055, 0.16, 0.047], "steel", [90, 0, 0]));
    parts.push(box("Gewehr straight bolt stop", [-0.04, 0.034, 0.12], [0.014, 0.026, 0.045]));
  }
  const upgraded = berthier || family === "gewehr" || mauser;
  const sightLeaf = box("rear sight leaf seat", [0, 0.054, -0.172], [0.048, 0.034, 0.14]);
  if (upgraded) {
    const furniture = parts[0];
    furniture.shape = berthier ? "berthierStock" : "gewehrStock";
    furniture.size = [berthier ? 0.091 : 0.102, berthier ? 1.03 : 1.01, berthier ? 0.17 : 0.18];
    // The rails are machined into the receiver. Their inner edges stay inside
    // its curved side through the full length of each rail, including during reloads.
    const railX = receiver.size[0] * 0.36;
    parts.push(box("receiver left rail", [-railX, 0.052, 0.025], [0.017, 0.015, 0.18]));
    parts.push(box("receiver right rail", [railX, 0.052, 0.025], [0.017, 0.015, 0.18]));
    parts.push(sightLeaf);
    parts.push(part("rear sling loop", "sling", [0.034, -0.105, 0.38], [0.009, 0.04, 0.055]));
    parts.push(box("recessed stock channel", [-furniture.size[0] * 0.3, -0.021, -0.13], [0.01, 0.012, 0.24], "dark"));
    parts.push(box("stock wrist transition", [0, -0.05, 0.24], [0.067, 0.07, 0.11], "walnut"));
  }
  const viewParts: RiflePart[] = !upgraded
    ? []
    : [
        ...[-0.1, 0.31].flatMap((z) => {
          const x = parts[0].size[0] * (z < 0 ? 0.33 : 0.27);
          return [
            part("flush stock screw", "screw", [x, -0.048, z], [0.018, 0.009, 0.018], "edge", [0, 0, 90]),
            box("engraved screw slot", [x + 0.004, -0.048, z], [0.001, 0.003, 0.012], "dark"),
          ];
        }),
        box("receiver proof stamp", [-0.033, 0.031, 0.035], [0.003, 0.008, 0.025], "dark"),
        ...Array.from({ length: 5 }, (_, i) =>
          box("sight graduation", [-sightLeaf.size[0] / 2, 0.064, sightLeaf.at[2] + (i - 2) * 0.014], [0.002, 0.005, 0.003], "edge"),
        ),
        part("rear sling washer", "band", [parts[0].size[0] * 0.4, -0.09, 0.4], [0.027, 0.01, 0.027], "steel", [0, 0, 90]),
        box("barrel band spring", [-frontBand[0].size[0] * 0.43, frontBand[0].at[1], frontBand[0].at[2] + 0.014], [0.011, 0.022, 0.045]),
      ];
  return slim(
    {
      family: carbine ? `${family}Carbine` : family,
      kind: "serviceRifle",
      parts,
      viewParts,
      actionParts: rifleAction(!smle, grip),
      magazine: box(
        "weapon magazine",
        [0, smle ? -0.115 : berthier ? -0.12 : -0.08, 0.09],
        [smle ? 0.09 : 0.067, smle ? 0.13 : berthier ? 0.15 : 0.025, smle ? 0.18 : 0.13],
      ),
      reload: lebel ? "tube" : "clip",
      ...(lebel ? {} : { clip: smle ? ("charger" as const) : berthier ? ("enbloc" as const) : ("stripper" as const) }),
      muzzle,
      front: muzzle + 0.055,
      rear: smle ? -0.17 : -0.13,
      feed: lebel ? [-0.045, 0.09, -0.015] : [0.015, 0.15, 0.035],
      grip: [-0.035, -0.06, -0.17],
      actionOrigin: [0.05, 0.045, 0.13],
      boltGrip: grip,
      lift: smle ? 55 : 75,
      travel: smle ? 0.1 : 0.14,
      soundPitch: (smle ? 1.12 : berthier ? 1.03 : lebel ? 0.9 : mauser ? 1.01 : 0.97) + (carbine ? 0.05 : 0),
    },
    0.72,
  );
}
// The Tankgewehr M1918: a scaled-up single-shot Mauser, 1.69 m long. A long
// heavy barrel, a pistol-grip stock and a bipod under the barrel's middle.
// One round goes in by hand through the open bolt.
function tankgewehr(): WeaponDesign {
  const muzzle = -1.16,
    grip: V = [0.125, 0, 0];
  const receiver = round("receiver", [0, 0.03, 0.05], [0.085, 0.32, 0.09]);
  const parts: RiflePart[] = [
    part("wooden stock", "gewehrStock", [0, -0.05, 0.1], [0.11, 0.86, 0.19], "walnut", [90, 0, 0]),
    receiver,
    round("heavy barrel", [0, 0.03, (muzzle + 0.03) / 2], [0.042, Math.abs(muzzle - 0.03), 0.042]),
    round("barrel reinforce", [0, 0.03, -0.28], [0.052, 0.3, 0.052]),
    round("muzzle crown", [0, 0.03, muzzle + 0.02], [0.05, 0.04, 0.05], "edge"),
    part("upper handguard", "handguard", [0, 0.03, -0.22], [0.07, 0.3, 0.05], "walnut", [90, 0, 0]),
    box("pistol grip", [0, -0.135, 0.16], [0.07, 0.16, 0.075], "walnut"),
    guard(),
    box("ejection port", [0.03, 0.06, 0.04], [0.01, 0.014, 0.1], "dark"),
    box("rear sight leaf seat", [0, 0.062, -0.17], [0.036, 0.026, 0.12]),
    box("tall front sight", [0, 0.072, muzzle + 0.07], [0.01, 0.045, 0.018]),
    ...band(-0.42, [
      [0.075, -0.074, 0.007],
      [0.068, 0.005, 0.058],
    ]),
    part("rear sling loop", "sling", [0.034, -0.105, 0.38], [0.009, 0.04, 0.055]),
    part("buttplate", "buttplate", [0, -0.09, 0.53], [0.1, 0.015, 0.18], "steel", [90, 0, 0]),
  ];
  // The bipod clamps round the barrel, legs splayed and folded forward.
  parts.push(round("bipod clamp", [0, 0.03, -0.62], [0.075, 0.06, 0.075]));
  for (const side of [-1, 1])
    parts.push(part("bipod leg", "steel", [side * 0.07, -0.13, -0.68], [0.022, 0.34, 0.022], "steel", [62, 0, side * 14]));
  return slim(
    {
      family: "tankgewehr",
      kind: "serviceRifle",
      parts,
      viewParts: [],
      actionParts: rifleAction(true, grip),
      magazine: round("weapon magazine", [0, 0.06, 0.03], [0.03, 0.13, 0.03], "edge"),
      reload: "clip",
      clip: "single",
      muzzle,
      front: muzzle + 0.07,
      rear: -0.13,
      feed: [0.02, 0.15, 0.03],
      grip: [-0.035, -0.07, -0.3],
      actionOrigin: [0.05, 0.05, 0.13],
      boltGrip: grip,
      lift: 80,
      travel: 0.16,
      soundPitch: 0.62,
    },
    0.78,
  );
}
function support(family: string): WeaponDesign {
  const lewis = family === "lewis",
    chauchat = family === "chauchat",
    mg08 = !lewis && !chauchat;
  // Real proportions: the receivers are a hand's width, not a brick.
  const parts: RiflePart[] = [
    stock(0.46, 0.105, 0.17, 0.22),
    guard(),
    round("barrel", [0, 0.025, -0.39], [0.032, 0.82, 0.032]),
    box(
      "receiver",
      [0, mg08 ? 0.03 : 0.018, -0.02],
      [lewis ? 0.072 : mg08 ? 0.092 : 0.07, lewis ? 0.105 : mg08 ? 0.118 : 0.11, lewis ? 0.3 : 0.36],
    ),
  ];
  if (lewis) {
    parts.push(round("Lewis cooling shroud", [0, 0.02, -0.49], [0.13, 0.56, 0.13]));
    for (let i = 0; i < 12; i++) parts.push(round("Lewis radiator ring", [0, 0.02, -0.25 - i * 0.035], [0.138, 0.007, 0.138]));
    parts.push(box("Lewis pan spindle", [0, 0.075, -0.055], [0.022, 0.03, 0.022]));
    // The shroud's mouth narrows to the muzzle, and the gas cylinder runs beneath.
    parts.push(round("Lewis shroud mouth", [0, 0.02, -0.79], [0.07, 0.06, 0.07]));
    parts.push(round("Lewis gas cylinder", [0, -0.035, -0.4], [0.026, 0.5, 0.026], "dark"));
    parts.push(box("Lewis cocking slide", [0.04, 0.0, 0.02], [0.012, 0.02, 0.12], "edge"));
    for (const side of [-1, 1])
      parts.push(part("Lewis receiver pin", "pin", [side * 0.037, 0.0, -0.08], [0.014, 0.006, 0.014], "edge", [0, 0, 90]));
  } else if (chauchat) {
    parts.push(round("Chauchat perforated jacket", [0, 0.025, -0.44], [0.075, 0.62, 0.075]));
    for (const side of [-1, 1])
      for (let i = 0; i < 7; i++)
        parts.push(box("Chauchat cooling slot", [side * 0.036, 0.025, -0.22 - i * 0.07], [0.006, 0.03, 0.04], "dark"));
    parts.push(round("Chauchat radiator", [0, 0.025, -0.21], [0.095, 0.1, 0.095]));
    for (let i = 0; i < 6; i++) parts.push(round("Chauchat radiator fin", [0, 0.025, -0.17 - i * 0.016], [0.11, 0.005, 0.11]));
    parts.push(box("Chauchat forward grip", [0, -0.13, -0.27], [0.045, 0.18, 0.06], "walnut"));
    parts.push(box("Chauchat pistol grip", [0, -0.11, 0.16], [0.045, 0.16, 0.065], "walnut"));
    parts.push(box("Chauchat side plate", [0.037, 0.01, -0.02], [0.006, 0.08, 0.3], "dark"));
    parts.push(box("Chauchat rear sight", [0, 0.074, 0.06], [0.026, 0.02, 0.05]));
  } else {
    parts.push(round("MG08 water jacket", [0, 0.03, -0.44], [0.112, 0.58, 0.112]));
    for (const z of [-0.16, -0.72]) parts.push(round("MG08 jacket collar", [0, 0.03, z], [0.122, 0.025, 0.122]));
    for (let i = 0; i < 5; i++) parts.push(round("MG08 jacket seam", [0, 0.03, -0.24 - i * 0.1], [0.115, 0.004, 0.115], "dark"));
    parts.push(round("MG08 muzzle booster", [0, 0.03, -0.77], [0.06, 0.1, 0.06]));
    parts.push(box("MG08 pistol grip", [0, -0.115, 0.17], [0.048, 0.17, 0.07], "walnut"));
    parts.push(round("water filler cap", [0.025, 0.088, -0.24], [0.03, 0.03, 0.03], "edge"));
    // The feed block on the right side, the belt entering it, the side plates riveted on.
    parts.push(box("MG08 feed block", [0.058, 0.03, -0.15], [0.03, 0.065, 0.075]));
    parts.push(box("MG08 side plate", [-0.047, 0.03, -0.02], [0.004, 0.09, 0.3], "dark"));
    for (const side of [-1, 1])
      for (let i = 0; i < 6; i++)
        parts.push(part("MG08 rivet", "knob", [side * 0.048, 0.074, -0.15 + i * 0.05], [0.009, 0.009, 0.009], "edge"));
    parts.push(box("MG08 tangent sight", [0, 0.096, 0.06], [0.03, 0.016, 0.07]));
  }
  for (const side of [-1, 1])
    parts.push(part("folded bipod", "steel", [side * 0.05, -0.055, -0.45], [0.02, 0.36, 0.02], "steel", [88, 0, side * 5]));
  return {
    family,
    kind: "machineGun",
    parts,
    actionParts: [
      // The arm runs into the receiver's side, the knob stands clear of it.
      box("charging handle", [0, 0, 0], [0.05, 0.014, 0.018]),
      part("charging handle knob", "knob", [0.032, 0, 0], [0.024, 0.026, 0.026], "edge"),
    ],
    magazine: lewis
      ? part("weapon magazine", "band", [0, 0.085, -0.055], [0.23, 0.034, 0.23])
      : chauchat
        ? part("weapon magazine", "crescent", [0, -0.19, -0.06], [0.045, 0.55, 0.36])
        : // The hundred-round drum hooked to the receiver's right side.
          part("weapon magazine", "shroud", [0.122, -0.045, -0.13], [0.2, 0.085, 0.2], "edge", [0, 0, 90]),
    reload: lewis ? "pan" : chauchat ? "crescent" : "belt",
    muzzle: -0.8,
    front: -0.73,
    rear: 0.09,
    ...(chauchat ? { sight: 0.1 } : {}),
    feed: lewis ? [0, 0.2, -0.055] : chauchat ? [0, -0.16, -0.06] : [0.16, 0.02, -0.1],
    grip: chauchat ? [-0.025, -0.18, -0.27] : [-0.035, -0.07, -0.2],
    actionOrigin: [0.05, 0.045, 0.03],
    boltGrip: [0.036, 0, 0],
    lift: 0,
    travel: 0.08,
    ...(mg08 ? { cover: { hinge: [0, 0.093, -0.145] as V, size: [0.094, 0.02, 0.2] as V, open: 78 } } : {}),
    soundPitch: lewis ? 1.13 : chauchat ? 0.79 : 0.92,
  };
}
function pistol(family: string): WeaponDesign {
  const webley = family === "webley",
    luger = family === "luger",
    c96 = family === "c96";
  const origin: V = webley ? [0, -0.035, -0.065] : [0, 0.045, 0.025];
  // The C96's round "broomhandle" grip is upright; the Luger's rakes back.
  const parts = [
    part("pistol grip", "handguard", [0, -0.085, 0.09], [c96 ? 0.036 : 0.042, 0.19, c96 ? 0.07 : 0.085], "walnut", [
      luger ? -28 : c96 ? -6 : -12,
      0,
      0,
    ]),
    part("open trigger guard", "guard", [0, -0.065, -0.015], [0.01, 0.075, 0.12]),
    box("pistol frame", [0, -0.005, 0.025], [0.036, 0.07, 0.18]),
  ];
  const absoluteAction: RiflePart[] = [];
  if (webley) {
    absoluteAction.push(round("Webley heavy barrel", [0, 0.025, -0.225], [0.032, 0.31, 0.032]));
    absoluteAction.push(box("Webley top strap", [0, 0.066, -0.015], [0.03, 0.018, 0.16]));
    parts.push(box("Webley stirrup latch", [0, 0.064, 0.095], [0.036, 0.024, 0.04]));
    parts.push(box("Webley hammer", [0, 0.06, 0.14], [0.012, 0.046, 0.02]));
  } else if (luger) {
    parts.push(round("P08 slender barrel", [0, 0.025, -0.225], [0.024, 0.31, 0.024]));
    absoluteAction.push(box("Luger toggle rear link", [0, 0.035, 0.035], [0.03, 0.026, 0.085]));
    absoluteAction.push(box("Luger toggle front link", [0, 0.035, -0.045], [0.03, 0.026, 0.085]));
    for (const side of [-1, 1])
      absoluteAction.push(part("knurled toggle knob", "knob", [side * 0.022, 0.035, 0.04], [0.016, 0.026, 0.026], "edge"));
  } else if (c96) {
    // The "broomhandle" Mauser: a long thin barrel, a deep frame and the fixed
    // ten-round magazine ahead of the trigger guard; the bolt runs in the frame top.
    parts.push(round("C96 long barrel", [0, 0.035, -0.25], [0.03, 0.38, 0.03]));
    parts.push(box("C96 deep frame", [0, 0.02, -0.03], [0.034, 0.1, 0.2]));
    parts.push(box("C96 tangent sight", [0, 0.072, -0.06], [0.026, 0.016, 0.06]));
    parts.push(box("C96 front sight", [0, 0.06, -0.43], [0.008, 0.025, 0.015]));
    parts.push(box("C96 hammer", [0, 0.066, 0.118], [0.014, 0.044, 0.022]));
    absoluteAction.push(box("C96 bolt", [0, 0.065, 0.045], [0.03, 0.032, 0.1]));
    for (const side of [-1, 1]) absoluteAction.push(box("C96 bolt grip", [side * 0.019, 0.065, 0.085], [0.01, 0.026, 0.026], "edge"));
  } else {
    absoluteAction.push(box("Ruby slide", [0, 0.034, -0.07], [0.04, 0.06, 0.31]));
    parts.push(round("Ruby muzzle", [0, 0.025, -0.19], [0.027, 0.12, 0.027]));
    for (const side of [-1, 1])
      for (let i = 0; i < 6; i++)
        absoluteAction.push(box("Ruby slide serration", [side * 0.0205, 0.04, 0.045 - i * 0.012], [0.002, 0.035, 0.004], "edge"));
  }
  const magazine = webley
    ? round("weapon magazine", [0, 0.023, 0.025], [0.066, 0.11, 0.066])
    : c96
      ? box("weapon magazine", [0, -0.065, -0.075], [0.032, 0.1, 0.1])
      : box("weapon magazine", [0, -0.1, 0.09], [0.032, 0.15, 0.065]);
  return {
    family,
    kind: "pistol",
    parts,
    actionParts: absoluteAction.map((p) => ({ ...p, at: p.at.map((v, i) => v - origin[i]) as V })),
    magazine,
    reload: webley ? "revolver" : c96 ? "strip" : "box",
    muzzle: c96 ? -0.44 : webley || luger ? -0.38 : -0.25,
    front: c96 ? -0.43 : webley || luger ? -0.345 : -0.225,
    rear: 0.085,
    sight: webley ? 0.094 : luger ? 0.072 : c96 ? 0.1 : 0.083,
    feed: webley ? [0.035, 0.04, 0.025] : c96 ? [0, 0.14, -0.005] : [0, -0.18, 0.09],
    grip: [-0.035, -0.075, 0.08],
    actionOrigin: origin,
    boltGrip: [0, 0, 0],
    lift: 0,
    travel: 0.035,
    soundPitch: webley ? 0.83 : luger ? 1.18 : c96 ? 1.08 : 1.3,
    trigger: [0, -0.045, 0.07],
  };
}
// Beech's periscope rifle: the SMLE clamped on top of a wooden frame that
// drops 0.9 m (periscopeRules.lift) to a lower butt and grip, a box periscope down its left side
// and a wire from the lower grip to the trigger. Raised, the shooter's
// shoulder is at the lower butt and the rifle rides above his head.
function periscopeRifle(): WeaponDesign {
  const base = rifle("smle"),
    drop = 0.9;
  return {
    ...base,
    family: "periscope",
    parts: [
      ...base.parts,
      box("periscope frame upright", [0, -drop / 2 - 0.04, 0.44], [0.05, drop, 0.06], "walnut"),
      box("periscope frame foot", [0, -drop / 2 - 0.04, -0.02], [0.045, drop * 0.85, 0.045], "walnut"),
      part("periscope lower butt", "stock", [0, -drop - 0.02, 0.3], [0.1, 0.42, 0.15], "walnut", [90, 0, 0]),
      box("periscope lower grip", [0, -drop - 0.1, 0.14], [0.04, 0.12, 0.05], "walnut"),
      box("periscope box", [-0.075, -drop / 2 + 0.02, 0.14], [0.055, drop + 0.12, 0.07], "dark"),
      box("periscope top mirror", [-0.075, 0.1, 0.14], [0.07, 0.07, 0.075], "edge"),
      box("periscope lower mirror", [-0.075, -drop + 0.06, 0.14], [0.07, 0.07, 0.075], "edge"),
      box("periscope trigger wire", [0, -drop / 2 - 0.06, 0.17], [0.006, drop - 0.06, 0.006], "steel"),
    ],
  };
}
// The Winchester M1897 cut down for the trenches: a slotted heat shield over
// the barrel, the tube magazine beneath it and the ribbed wooden slide the
// left hand works for every shot.
function trenchGun(): WeaponDesign {
  const parts: RiflePart[] = [
    part("wooden stock", "stock", [0, -0.05, 0.3], [0.085, 0.46, 0.165], "walnut", [90, 0, 0]),
    box("receiver", [0, 0.018, 0.02], [0.052, 0.118, 0.25]),
    box("ejection port", [0.024, 0.04, 0.0], [0.008, 0.03, 0.085], "dark"),
    part("exposed hammer", "steel", [0, 0.06, 0.155], [0.013, 0.04, 0.018], "steel", [-35, 0, 0]),
    guard(),
    round("barrel", [0, 0.03, -0.37], [0.032, 0.6, 0.032]),
    round("heat shield", [0, 0.036, -0.4], [0.05, 0.36, 0.05]),
    round("magazine cap", [0, -0.018, -0.6], [0.042, 0.04, 0.042], "edge"),
    round("barrel band", [0, 0.008, -0.56], [0.052, 0.024, 0.09]),
    box("bayonet lug", [0, -0.035, -0.62], [0.018, 0.02, 0.05]),
    part("buttplate", "buttplate", [0, -0.09, 0.53], [0.08, 0.015, 0.16], "steel", [90, 0, 0]),
  ];
  for (let i = 0; i < 6; i++)
    for (const side of [-1, 1]) parts.push(box("heat shield slot", [side * 0.018, 0.05, -0.27 - i * 0.052], [0.012, 0.012, 0.03], "dark"));
  return slim(
    {
      family: "trenchGun",
      kind: "shotgun",
      parts,
      actionParts: [
        round("pump slide", [0, 0, 0], [0.058, 0.17, 0.058], "walnut"),
        ...[-0.06, -0.03, 0, 0.03, 0.06].map((z) => round("pump groove", [0, 0, z], [0.0605, 0.007, 0.0605], "dark")),
        box("action bar", [-0.024, 0.012, 0.14], [0.005, 0.012, 0.14]),
      ],
      magazine: round("weapon magazine", [0, -0.018, -0.35], [0.034, 0.5, 0.034]),
      reload: "shells",
      muzzle: -0.67,
      front: -0.63,
      rear: 0.08,
      sight: 0.09,
      feed: [0, -0.07, 0.03],
      grip: [-0.02, -0.045, -0.3],
      actionOrigin: [0, -0.018, -0.3],
      boltGrip: [0, 0, 0],
      lift: 0,
      travel: 0.11,
      soundPitch: 0.74,
    },
    0.8,
  );
}
// Bergmann's MP 18: a tube receiver in a short wooden stock, a perforated
// jacket over the barrel and the snail drum standing out to the left.
function mp18(): WeaponDesign {
  const parts: RiflePart[] = [
    part("wooden stock", "stock", [0, -0.045, 0.17], [0.09, 0.66, 0.16], "walnut", [90, 0, 0]),
    round("receiver", [0, 0.035, 0.05], [0.052, 0.36, 0.052]),
    round("receiver cap", [0, 0.035, 0.24], [0.056, 0.03, 0.056]),
    round("barrel jacket", [0, 0.035, -0.3], [0.046, 0.34, 0.046]),
    round("jacket mouth", [0, 0.035, -0.48], [0.034, 0.03, 0.034], "edge"),
    guard(),
    box("magazine housing", [-0.05, 0.03, -0.06], [0.07, 0.036, 0.05]),
    box("drum neck", [-0.115, 0.02, -0.06], [0.08, 0.028, 0.034], "dark"),
    part("buttplate", "buttplate", [0, -0.085, 0.5], [0.085, 0.015, 0.155], "steel", [90, 0, 0]),
  ];
  for (let i = 0; i < 6; i++)
    for (const side of [-1, 0, 1])
      parts.push(
        box(
          "jacket hole",
          [side * 0.02, side ? 0.035 : 0.056, -0.17 - i * 0.05],
          [side ? 0.009 : 0.018, side ? 0.018 : 0.006, 0.024],
          "dark",
        ),
      );
  return slim(
    {
      family: "mp18",
      kind: "smg",
      parts,
      actionParts: [part("charging handle", "steel", [0.02, 0, 0], [0.012, 0.05, 0.012], "edge", [0, 0, -90])],
      magazine: part("weapon magazine", "band", [-0.2, -0.005, -0.06], [0.12, 0.05, 0.12], "steel", [90, 0, 0]),
      reload: "box",
      muzzle: -0.5,
      front: -0.44,
      rear: -0.02,
      sight: 0.092,
      feed: [-0.16, -0.06, -0.06],
      grip: [-0.02, -0.055, -0.13],
      actionOrigin: [0.03, 0.04, 0.02],
      boltGrip: [0.045, 0, 0],
      lift: 0,
      travel: 0.09,
      soundPitch: 1.22,
    },
    0.82,
  );
}
// The Assault class's self-loading rifles, each its own outline: Britain's
// Farquhar-Hill hangs on a round drum, the Mondragon is long and slim with its
// gas tube under a bare barrel, the Winchester short and deep-bodied.
function selfLoader(family: "farquhar" | "mondragon" | "winchester"): WeaponDesign {
  const farquhar = family === "farquhar",
    winchester = family === "winchester";
  const muzzle = farquhar ? -0.74 : winchester ? -0.58 : -0.76;
  const parts: RiflePart[] = [
    winchester
      ? stock(0.52, 0.1, 0.17, 0.28)
      : part("wooden stock", "stock", [0, -0.05, farquhar ? 0.12 : 0.07], [0.1, farquhar ? 0.82 : 0.94, 0.165], "walnut", [90, 0, 0]),
    box("receiver", [0, winchester ? 0.01 : 0.022, 0.03], [winchester ? 0.066 : 0.058, winchester ? 0.125 : 0.08, winchester ? 0.32 : 0.3]),
    round("receiver bridge", [0, winchester ? 0.05 : 0.045, 0.03], [0.06, winchester ? 0.3 : 0.28, 0.056]),
    round("barrel", [0, 0.028, (muzzle - 0.1) / 2], [0.034, Math.abs(muzzle) - 0.1, 0.034]),
    round("muzzle crown", [0, 0.028, muzzle + 0.015], [0.04, 0.03, 0.04], "edge"),
    box("ejection port", [0.029, 0.052, 0.0], [0.008, 0.02, 0.09], "dark"),
    guard(),
    ...(winchester ? [] : [part("rear sling loop", "sling", [0.02, -0.12, 0.38], [0.009, 0.04, 0.055])]),
    part("buttplate", "buttplate", [0, -0.09, 0.54], [0.1, 0.015, 0.165], "steel", [90, 0, 0]),
  ];
  if (farquhar) {
    // The barrel runs in a long wooden hand-guard, its spring cylinder beneath.
    parts.push(part("Farquhar long handguard", "handguard", [0, 0.034, -0.3], [0.064, 0.34, 0.046], "walnut", [90, 0, 0]));
    parts.push(round("Farquhar fore-end", [0, -0.012, -0.37], [0.07, 0.3, 0.076], "walnut"));
    parts.push(round("Farquhar spring tube", [0, -0.018, -0.585], [0.03, 0.15, 0.03]));
    parts.push(...band(-0.51, [[0.074, -0.054, 0.056]]));
    parts.push(box("Farquhar drum saddle", [0, -0.05, -0.045], [0.05, 0.05, 0.12]));
  } else if (winchester) {
    // A stubby fore-end over the heavy sliding weight, and the plunger that cocks it.
    parts.push(round("Winchester fore-end", [0, -0.012, -0.25], [0.08, 0.27, 0.1], "walnut"));
    parts.push(round("Winchester fore-end tip", [0, -0.012, -0.392], [0.07, 0.02, 0.084]));
    parts.push(round("Winchester plunger", [0, -0.022, -0.425], [0.026, 0.05, 0.026], "edge"));
    parts.push(box("Winchester magazine well", [0, -0.058, -0.05], [0.05, 0.03, 0.09]));
  } else {
    parts.push(part("Mondragon handguard", "handguard", [0, 0.034, -0.25], [0.056, 0.24, 0.04], "walnut", [90, 0, 0]));
    parts.push(round("Mondragon gas tube", [0, -0.02, -0.5], [0.022, 0.32, 0.022]));
    parts.push(box("Mondragon gas block", [0, 0.002, -0.62], [0.034, 0.066, 0.05]));
    parts.push(...band(-0.38, [[0.066, -0.07, 0.054]]));
    parts.push(box("Mondragon magazine well", [0, -0.09, -0.03], [0.05, 0.03, 0.095]));
  }
  return slim(
    {
      family,
      kind: "rifle",
      parts,
      actionParts: [
        part("bolt handle", "steel", [0.014, 0, 0], [0.012, 0.038, 0.012], "steel", [0, 0, -90]),
        part("bolt knob", "knob", [0.036, 0, 0], [0.024, 0.024, 0.024], "edge"),
      ],
      magazine: farquhar
        ? // The clockwork drum, lying across the rifle.
          part("weapon magazine", "band", [0, -0.128, -0.045], [0.15, 0.085, 0.15], "steel", [0, 0, 90])
        : box("weapon magazine", [0, winchester ? -0.12 : -0.145, winchester ? -0.05 : -0.03], [0.038, 0.12, 0.078]),
      reload: "box",
      muzzle,
      front: muzzle + 0.05,
      rear: -0.1,
      // Low enough that the notch stands on the receiver.
      sight: 0.095,
      feed: [0, -0.2, -0.04],
      grip: [-0.03, -0.055, winchester ? -0.24 : -0.26],
      actionOrigin: [0.034, 0.05, 0.03],
      boltGrip: [0.036, 0, 0],
      lift: 0,
      travel: 0.09,
      soundPitch: farquhar ? 1.05 : winchester ? 0.88 : 1.14,
    },
    0.8,
  );
}
// A trench club: a turned handle, an iron-bound head and rows of hobnails.
// The fist closes at z 0.2, the head points down -z.
function club(): WeaponDesign {
  const parts: RiflePart[] = [
    round("club handle", [0, 0, 0.1], [0.034, 0.42, 0.034], "walnut"),
    round("club pommel", [0, 0, 0.31], [0.05, 0.035, 0.05], "walnut"),
    round("club head", [0, 0, -0.15], [0.078, 0.18, 0.078], "walnut"),
    round("club band", [0, 0, -0.075], [0.084, 0.022, 0.084]),
    round("club band", [0, 0, -0.225], [0.084, 0.022, 0.084]),
  ];
  for (let row = 0; row < 3; row++)
    for (let i = 0; i < 7; i++) {
      const a = ((i + (row % 2) / 2) / 7) * Math.PI * 2;
      parts.push(part("club stud", "knob", [Math.cos(a) * 0.041, Math.sin(a) * 0.041, -0.112 - row * 0.038], [0.02, 0.02, 0.02], "edge"));
    }
  return {
    family: "club",
    kind: "club",
    parts,
    actionParts: [],
    magazine: round("club cord", [0, 0, 0.285], [0.04, 0.012, 0.04], "dark"),
    reload: "box",
    muzzle: -0.25,
    front: -0.2,
    rear: 0.2,
    feed: [0, 0, 0],
    grip: [0, 0, 0.2],
    actionOrigin: [0, 0, 0],
    boltGrip: [0, 0, 0],
    lift: 0,
    travel: 0,
    soundPitch: 1,
  };
}
const designs = {
  trenchGun: trenchGun(),
  mp18: mp18(),
  farquhar: selfLoader("farquhar"),
  mondragon: selfLoader("mondragon"),
  winchester: selfLoader("winchester"),
  club: club(),
  smle: rifle("smle"),
  periscope: periscopeRifle(),
  gewehr: rifle("gewehr"),
  berthier: rifle("berthier"),
  lebel: rifle("lebel"),
  gewehrCarbine: rifle("gewehr", true),
  berthierCarbine: rifle("berthier", true),
  lewis: support("lewis"),
  mg08: support("mg08"),
  chauchat: support("chauchat"),
  webley: pistol("webley"),
  luger: pistol("luger"),
  ruby: pistol("ruby"),
  c96: pistol("c96"),
  mauser: rifle("mauser"),
  tankgewehr: tankgewehr(),
};
const ids: Record<string, keyof typeof designs> = {
  "SMLE Mk III": "smle",
  "Scoped SMLE": "smle",
  "Periscope rifle": "periscope",
  "Gewehr 98": "gewehr",
  "Scoped Gewehr 98": "gewehr",
  "Karabiner 98AZ": "gewehrCarbine",
  "Berthier Mle 1892 M16": "berthierCarbine",
  "Berthier Mle 1916": "berthier",
  "Scoped Lebel": "lebel",
  "Lewis Mk I": "lewis",
  "MG 08/15": "mg08",
  Chauchat: "chauchat",
  "Webley Mk VI": "webley",
  "Mauser 1903": "mauser",
  "Scoped Mauser 1903": "mauser",
  "Mauser C96": "c96",
  "SMLE Mk III · AP": "smle",
  "Berthier Mle 1916 · AP": "berthier",
  "Tankgewehr M1918": "tankgewehr",
  "Trench gun": "trenchGun",
  "MP 18": "mp18",
  "Farquhar-Hill": "farquhar",
  "Mondragón FSK 15": "mondragon",
  "Winchester 1907": "winchester",
  "Trench club": "club",
  P08: "luger",
  "P08 Luger": "luger",
  Ruby: "ruby",
};
export function weaponDesign(p: { weapon: WeaponKind; weaponId?: string }): WeaponDesign | undefined {
  const key = p.weaponId && ids[p.weaponId],
    design = key ? designs[key] : undefined;
  return design?.kind === p.weapon ? design : undefined;
}
