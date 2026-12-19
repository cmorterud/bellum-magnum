import type { CharacterShape } from "./character-geometry";

// Period field kit for the three national armies, as parts in a soldier's
// upper-body or hip space (metres; -z is the soldier's front). Each list is
// merged into the soldier's one torso mesh or its hip batch, so a pouch costs
// triangles but never a draw call.
export type KitFaction = "british" | "german" | "french" | "anzac" | "ottoman";
export type KitPart = {
  name: string;
  at: [number, number, number];
  size: [number, number, number];
  tint: string;
  shape: CharacterShape;
  rotation?: [number, number, number];
  parent?: "upper" | "hips";
  // Below a pixel or two beyond the far-detail distance; left out of the far mesh.
  small?: boolean;
};

// The head and everything on it (helmet, hat, face, gas mask) is modelled in
// the older, larger head's units and drawn shrunk by headScale about the
// middle of the head (y = headPivot in upper-body space), so it is life size.
export const headScale = 0.78,
  headPivot = 0.66;
type Size = [number, number, number];
// Limb and body sizes (w, h, d in metres; thigh/shin/upperArm/forearm give w, d
// only, their lengths follow the rig). The national armies are drawn life-size
// on the same joints; the training figures keep their chunky proportions.
export function bodyFit(life: boolean) {
  if (!life)
    return {
      pelvis: [0.43, 0.24, 0.3] as Size,
      torso: [0.55, 0.55, 0.34] as Size,
      neck: [0.13, 0.17, 0.14] as Size,
      thigh: [0.225, 0.25],
      knee: [0.185, 0.18, 0.2] as Size,
      shin: [0.17, 0.2],
      puttee: [0.19, 0.29, 0.215] as Size,
      boot: [0.205, 0.145, 0.32] as Size,
      shoulder: [0.195, 0.18, 0.21] as Size,
      upperArm: [0.18, 0.2],
      armband: [0.185, 0.065, 0.205] as Size,
      elbow: [0.15, 0.145, 0.17] as Size,
      forearm: [0.145, 0.17],
    };
  return {
    pelvis: [0.38, 0.24, 0.27] as Size,
    torso: [0.53, 0.55, 0.33] as Size,
    neck: [0.105, 0.16, 0.115] as Size,
    thigh: [0.19, 0.205],
    knee: [0.155, 0.15, 0.165] as Size,
    shin: [0.14, 0.155],
    puttee: [0.15, 0.31, 0.155] as Size,
    boot: [0.13, 0.16, 0.285] as Size,
    shoulder: [0.165, 0.15, 0.17] as Size,
    upperArm: [0.135, 0.145],
    armband: [0.145, 0.06, 0.155] as Size,
    elbow: [0.118, 0.118, 0.128] as Size,
    forearm: [0.112, 0.122],
  };
}
// Collar facings: the German Bluse's darker field-grey collar, the French
// horizon blue collar (its patches are kit), the Ottoman collar a shade
// darker; British and ANZAC collars are the tunic's own khaki.
export const collarTint = (faction: KitFaction, shirt: string) =>
  faction === "german" ? "#4f5f55" : faction === "ottoman" ? shadeHex(shirt, 0.86) : faction === "french" ? shadeHex(shirt, 0.93) : shirt;
// Puttees are wound from the trouser cloth: khaki, field grey or horizon blue.
export const putteeTint = (_faction: KitFaction, trousers: string) => trousers;

export const kitFactions: readonly KitFaction[] = ["british", "german", "french", "anzac", "ottoman"];
export const isKitFaction = (faction?: string): faction is KitFaction => !!faction && (kitFactions as readonly string[]).includes(faction);
// Gallipoli, 1915: no steel helmets. ANZAC soldiers wear the felt slouch hat
// (Australians) or the peaked "lemon squeezer" (New Zealanders), Ottoman
// soldiers the wrapped cloth kabalak. These armies draw their headgear as kit
// rather than as the shaped steel helmet.
// August 1914 (MapDefinition.era): the British went to war in the stiff
// service-dress cap and the Germans in the leather Pickelhaube under its cloth
// cover. Neither army had a steel helmet until 1915-16.
export type Era = 1914;
export const wearsHat = (faction?: string, era?: Era) =>
  faction === "anzac" || faction === "ottoman" || (era === 1914 && (faction === "british" || faction === "german"));
// Which ANZAC soldiers are New Zealanders in the lemon squeezer, and which have
// cut their trousers down to shorts in the August heat. Both follow the face,
// so a soldier's merged kit and its distant stand-in agree.
export const anzacDress = (look: number) => ({
  hat: look % soldierLooks.length === 1 ? ("lemonSqueezer" as const) : ("slouch" as const),
  shorts: look === 1 || look === 2,
});

// Four faces per army: skin tone, hair colour and moustache. Picked from the
// soldier's id, so a squad is not one face repeated.
export const soldierLooks = [
  { skin: "#bba185", hair: "#4a3a2a", moustache: "none" },
  { skin: "#c6aa8c", hair: "#5e4a33", moustache: "clipped" },
  { skin: "#ad9073", hair: "#2e261e", moustache: "full" },
  { skin: "#b89b7c", hair: "#6f5a42", moustache: "none" },
] as const;
// Faces for the Gallipoli armies: sunburnt Australians and New Zealanders,
// and Ottoman soldiers, nearly all of whom wore a moustache.
const factionLooks: Partial<Record<KitFaction, readonly { skin: string; hair: string; moustache: "none" | "clipped" | "full" }[]>> = {
  anzac: [
    { skin: "#a87d58", hair: "#6a5236", moustache: "none" },
    { skin: "#b48a66", hair: "#4a3a2a", moustache: "clipped" },
    { skin: "#9b7250", hair: "#7c6142", moustache: "none" },
    { skin: "#ae845f", hair: "#3a2e22", moustache: "full" },
  ],
  ottoman: [
    { skin: "#a8865f", hair: "#231d17", moustache: "full" },
    { skin: "#b59470", hair: "#2e261e", moustache: "clipped" },
    { skin: "#9b7a57", hair: "#1c1814", moustache: "full" },
    { skin: "#ae8c68", hair: "#3a2f24", moustache: "none" },
  ],
};
export const looksFor = (faction?: string) => factionLooks[faction as KitFaction] ?? soldierLooks;
export const soldierLookFor = (id: number) => {
  const n = Math.sin((id + 1) * 91.7 + 17.3) * 43758.5453;
  return Math.floor((n - Math.floor(n)) * soldierLooks.length);
};

const webbing = { british: "#8d8466", german: "#4b4136", french: "#5a4a37", anzac: "#958a69", ottoman: "#5a4732" };
const brass = "#7d7556";
// A point on the front of the torso at height-independent width x, standing
// `lift` off the cloth, with the yaw that turns a part's face along the curve.
export function front(x: number, lift: number, rx = 0.29, rz = 0.175) {
  const u = Math.min(0.97, Math.abs(x) / rx),
    surface = rz * Math.sqrt(1 - u * u);
  const yaw = (-Math.atan2(x / (rx * rx), surface / (rz * rz)) * 180) / Math.PI;
  return { z: -(surface + lift), yaw };
}
function sideStrap(name: string, from: [number, number, number], to: [number, number, number], width: number, tint: string): KitPart {
  const dx = to[0] - from[0],
    dy = to[1] - from[1],
    dz = to[2] - from[2];
  const length = Math.hypot(dx, dy, dz);
  // Roll in the xy plane, then pitch toward the body's curve.
  const roll = (Math.atan2(-dx, dy) * 180) / Math.PI,
    pitch = (Math.atan2(dz, Math.hypot(dx, dy)) * 180) / Math.PI;
  return {
    name,
    at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    size: [width, length, 0.016],
    tint,
    shape: "limb",
    rotation: [pitch, 0, roll],
  };
}

export function faceParts(look: number, faction?: string): KitPart[] {
  const looks = looksFor(faction);
  const { skin, hair, moustache } = looks[look % looks.length];
  const lip = shadeHex(skin, 0.78);
  const parts: KitPart[] = [
    // A shaped nose (bridge, tip and nostril wings), a little broader on some faces.
    { name: "nose", at: [0, 0.662, -0.142], size: [0.046 + (look % 2) * 0.008, 0.082, 0.05], tint: skin, shape: "nose", small: true },
    { name: "lip", at: [0, 0.594, -0.131], size: [0.06, 0.016, 0.018], tint: lip, shape: "soft", small: true },
  ];
  for (const side of [-1, 1]) {
    parts.push({
      name: "eye white",
      at: [side * 0.053, 0.694, -0.12],
      size: [0.034, 0.018, 0.016],
      tint: "#aea38f",
      shape: "soft",
      small: true,
    });
    parts.push({
      name: "eye",
      at: [side * 0.051, 0.694, -0.1265],
      size: [0.016, 0.017, 0.008],
      tint: "#2e251c",
      shape: "soft",
      small: true,
    });
    parts.push({
      name: "brow",
      at: [side * 0.056, 0.724, -0.137],
      size: [0.058, 0.012, 0.016],
      tint: hair,
      shape: "limb",
      rotation: [-6, side * 14, side * (look % 2 ? 4 : 9)],
      small: true,
    });
  }
  if (moustache === "clipped")
    parts.push({ name: "moustache", at: [0, 0.617, -0.141], size: [0.05, 0.016, 0.02], tint: hair, shape: "soft", small: true });
  if (moustache === "full") {
    parts.push({ name: "moustache", at: [0, 0.616, -0.14], size: [0.1, 0.024, 0.028], tint: hair, shape: "soft", small: true });
    for (const side of [-1, 1])
      parts.push({
        name: "moustache end",
        at: [side * 0.05, 0.604, -0.132],
        size: [0.03, 0.022, 0.022],
        tint: hair,
        shape: "soft",
        rotation: [0, 0, side * 30],
        small: true,
      });
  }
  return parts;
}
// A colour `k` times as bright (k < 1 darker).
export const shadeHex = (hex: string, k: number) =>
  "#" +
  [1, 3, 5]
    .map((i) =>
      Math.round(Math.min(255, parseInt(hex.slice(i, i + 2), 16) * k))
        .toString(16)
        .padStart(2, "0"),
    )
    .join("");

// The national kit, on top of the shared tunic, belt, braces and pack.
export function factionKit(faction: KitFaction, shirt: string, helmet: string, look = 0, era?: Era): KitPart[] {
  const parts: KitPart[] = [],
    strap = webbing[faction];
  const pouch = (name: string, x: number, y: number, w: number, h: number, d: number, tint: string, lift = 0.03) => {
    const { z, yaw } = front(x, lift + d / 2);
    parts.push({ name, at: [x, y, z], size: [w, h, d], tint, shape: "pouch", rotation: [0, yaw, 0] });
    parts.push({
      name: "pouch flap",
      at: [x, y + h * 0.36, z - d * 0.5],
      size: [w * 1.04, h * 0.3, 0.012],
      tint,
      shape: "pouch",
      rotation: [0, yaw, 0],
      small: true,
    });
  };
  if (faction === "british") {
    // 1908 web equipment: five pockets a side in two tiers on the chest.
    for (const side of [-1, 1]) {
      for (const x of [0.065, 0.13, 0.195]) pouch("ammunition pouch", side * x, 0.12, 0.062, 0.11, 0.07, strap);
      for (const x of [0.095, 0.165]) pouch("ammunition pouch", side * x, 0.235, 0.066, 0.1, 0.062, strap);
      parts.push({
        name: "breast pocket",
        at: [side * 0.12, 0.4, front(0.12, 0.008).z],
        size: [0.11, 0.04, 0.016],
        tint: shirt,
        shape: "pouch",
        rotation: [0, front(side * 0.12, 0).yaw, 0],
        small: true,
      });
    }
    // The Brodie's bowl and brim are one pressed shell (the helmet part);
    // its rolled rim and the liner rivet catch the light.
    if (era === 1914) parts.push(...serviceCap(shirt));
    else parts.push({ name: "helmet rivet", at: [0, 0.87, -0.008], size: [0.03, 0.016, 0.03], tint: helmet, shape: "disc", small: true });
    parts.push({ name: "water bottle", at: [0.255, -0.02, 0.07], size: [0.085, 0.17, 0.075], tint: "#6c6650", shape: "limb" });
    parts.push({ name: "spade carrier", at: [0, -0.03, 0.2], size: [0.19, 0.13, 0.06], tint: strap, shape: "pouch" });
    parts.push({
      name: "spade helve",
      at: [-0.245, -0.06, 0.1],
      size: [0.032, 0.34, 0.032],
      tint: "#6e5338",
      shape: "limb",
      rotation: [-14, 0, 0],
    });
    parts.push({
      name: "bayonet scabbard",
      at: [-0.235, -0.13, 0.02],
      size: [0.034, 0.42, 0.022],
      tint: "#3b3428",
      shape: "limb",
      rotation: [-18, 0, 4],
    });
  }
  if (faction === "german") {
    // M1909 belt pouches, three a side, on Y-straps.
    for (const side of [-1, 1])
      for (const x of [0.085, 0.15, 0.215]) pouch("ammunition pouch", side * x, 0.075, 0.062, 0.105, 0.078, "#4f4436");
    if (era === 1914) parts.push(...pickelhaube());
    else {
      for (const side of [-1, 1])
        parts.push({
          name: "helmet lug",
          at: [side * 0.197, 0.835, -0.03],
          size: [0.034, 0.016, 0.034],
          tint: helmet,
          shape: "disc",
          rotation: [0, 0, 90],
          small: true,
        });
      // Fluted gas mask canister on its sling across the chest (none in 1914).
      parts.push({
        name: "gas mask canister",
        at: [-0.235, 0.14, -0.07],
        size: [0.098, 0.16, 0.098],
        tint: "#59604f",
        shape: "limb",
        rotation: [0, 0, -6],
      });
      parts.push({
        name: "gas mask canister lid",
        at: [-0.239, 0.225, -0.07],
        size: [0.104, 0.02, 0.104],
        tint: "#4b5143",
        shape: "disc",
        rotation: [0, 0, -6],
        small: true,
      });
      parts.push(sideStrap("gas mask sling", [0.15, 0.47, -0.15], [-0.215, 0.23, -0.115], 0.022, "#5d5546"));
    }
    parts.push({ name: "bread bag", at: [0.235, -0.05, 0.09], size: [0.1, 0.19, 0.2], tint: "#6f6852", shape: "pouch" });
    parts.push({ name: "canteen", at: [0.29, -0.05, 0.14], size: [0.07, 0.16, 0.11], tint: "#5d4e3b", shape: "pouch" });
    parts.push({
      name: "spade blade",
      at: [-0.2, -0.09, 0.15],
      size: [0.04, 0.17, 0.14],
      tint: "#3d352a",
      shape: "pouch",
      rotation: [-8, 0, 0],
    });
    parts.push({
      name: "spade haft",
      at: [-0.2, 0.07, 0.15],
      size: [0.03, 0.2, 0.03],
      tint: "#6e5338",
      shape: "limb",
      rotation: [-8, 0, 0],
    });
    parts.push({
      name: "bayonet scabbard",
      at: [-0.25, -0.12, 0.0],
      size: [0.034, 0.38, 0.022],
      tint: "#2f2b25",
      shape: "limb",
      rotation: [-16, 0, 4],
    });
  }
  if (faction === "french") {
    // Three Lebel pouches: two in front, one behind.
    for (const side of [-1, 1]) pouch("ammunition pouch", side * 0.14, 0.075, 0.12, 0.12, 0.085, "#5f4c37");
    parts.push({ name: "back ammunition pouch", at: [0, 0.03, 0.21], size: [0.13, 0.11, 0.075], tint: "#5f4c37", shape: "pouch" });
    // Musette and round bidon, their slings crossing on the chest.
    parts.push({ name: "musette bag", at: [-0.245, -0.05, 0.07], size: [0.09, 0.2, 0.22], tint: "#7a7258", shape: "pouch" });
    parts.push({
      name: "canteen",
      at: [0.265, -0.03, 0.06],
      size: [0.19, 0.07, 0.19],
      tint: "#5b5444",
      shape: "disc",
      rotation: [0, 0, 90],
    });
    parts.push(sideStrap("musette sling", [0.16, 0.47, -0.145], [-0.235, 0.06, -0.1], 0.026, "#6d664f"));
    parts.push(sideStrap("canteen sling", [-0.16, 0.47, -0.145], [0.25, 0.07, -0.1], 0.022, "#4c4232"));
    // Double-breasted greatcoat: the second row of buttons.
    for (let i = 0; i < 5; i++)
      parts.push({
        name: "coat button",
        at: [-0.07, 0.09 + i * 0.073, front(-0.07, 0.002).z],
        size: [0.017, 0.017, 0.009],
        tint: "#515345",
        shape: "disc",
        rotation: [90, 0, 0],
        small: true,
      });
    parts.push({
      name: "bayonet scabbard",
      at: [-0.23, -0.16, 0.03],
      size: [0.03, 0.5, 0.02],
      tint: "#2f2f2a",
      shape: "limb",
      rotation: [-16, 0, 4],
    });
    // The skirts buttoned back for marching, showing the lighter lining.
    for (const side of [-1, 1])
      parts.push({
        name: "turned coat tail",
        at: [side * 0.2, -0.02, -0.07],
        size: [0.12, 0.16, 0.03],
        tint: "#7d97a3",
        shape: "pouch",
        rotation: [4, side * -55, side * -8],
        parent: "hips",
      });
  }
  if (faction === "anzac") {
    // 1908 web equipment over the khaki shirt, as the British wore it.
    for (const side of [-1, 1]) {
      for (const x of [0.065, 0.13, 0.195]) pouch("ammunition pouch", side * x, 0.12, 0.062, 0.11, 0.07, strap);
      for (const x of [0.095, 0.165]) pouch("ammunition pouch", side * x, 0.235, 0.066, 0.1, 0.062, strap);
      parts.push({
        name: "shirt pocket",
        at: [side * 0.12, 0.4, front(0.12, 0.008).z],
        size: [0.1, 0.045, 0.016],
        tint: shirt,
        shape: "pouch",
        rotation: [0, front(side * 0.12, 0).yaw, 0],
        small: true,
      });
    }
    parts.push({ name: "water bottle", at: [0.255, -0.02, 0.07], size: [0.085, 0.17, 0.075], tint: "#6c6650", shape: "limb" });
    parts.push({ name: "haversack", at: [-0.24, -0.06, 0.08], size: [0.09, 0.19, 0.21], tint: "#8f8664", shape: "pouch" });
    parts.push({
      name: "bayonet scabbard",
      at: [-0.235, -0.13, 0.02],
      size: [0.034, 0.42, 0.022],
      tint: "#3b3428",
      shape: "limb",
      rotation: [-18, 0, 4],
    });
    parts.push({
      name: "spade helve",
      at: [0.235, -0.08, 0.13],
      size: [0.032, 0.3, 0.032],
      tint: "#6e5338",
      shape: "limb",
      rotation: [-14, 0, 0],
    });
    parts.push(...anzacHat(look, helmet));
  }
  if (faction === "ottoman") {
    // Leather cartridge pouches on the belt, three a side, German pattern.
    for (const side of [-1, 1])
      for (const x of [0.085, 0.15, 0.215]) pouch("ammunition pouch", side * x, 0.075, 0.062, 0.1, 0.075, "#5e4a33");
    parts.push({ name: "bread bag", at: [0.235, -0.05, 0.09], size: [0.1, 0.19, 0.2], tint: "#7b6f52", shape: "pouch" });
    parts.push({
      name: "canteen",
      at: [-0.27, -0.05, 0.12],
      size: [0.16, 0.07, 0.16],
      tint: "#5d4e3b",
      shape: "disc",
      rotation: [0, 0, 90],
    });
    parts.push(sideStrap("canteen sling", [0.16, 0.47, -0.145], [-0.25, 0.06, -0.1], 0.022, "#4c4232"));
    parts.push({
      name: "bayonet scabbard",
      at: [-0.23, -0.13, 0.0],
      size: [0.034, 0.4, 0.022],
      tint: "#2f2b25",
      shape: "limb",
      rotation: [-16, 0, 4],
    });
    // The kabalak: cloth wound in overlapping bands round a light frame, with
    // no brim, so a man could press his forehead to the ground in prayer.
    parts.push({ name: "kabalak", at: [0, 0.83, -0.006], size: [0.29, 0.21, 0.31], tint: helmet, shape: "kabalak" });
    // The wound bands cross the crown on a slant, alternately left and right.
    for (const [i, y] of [0.77, 0.81, 0.85, 0.885].entries())
      parts.push({
        name: "kabalak wrap",
        at: [0, y, -0.006],
        size: [0.305 - i * 0.03, 0.032, 0.325 - i * 0.032],
        tint: i % 2 ? "#6f6243" : "#a19066",
        shape: "disc",
        rotation: [i % 2 ? 9 : -8, 0, i % 2 ? -6 : 5],
        small: i > 1,
      });
  }
  return parts;
}

// What each army carries on its back, in battle order. These shapes are what
// tells the armies apart at a distance, from behind and in silhouette.
export function backKit(faction: KitFaction, shirt: string): KitPart[] {
  const roll = (name: string, from: [number, number, number], to: [number, number, number], thick: number, tint: string): KitPart => {
    const dx = to[0] - from[0],
      dy = to[1] - from[1],
      dz = to[2] - from[2],
      length = Math.hypot(dx, dy, dz);
    const roll = (Math.atan2(-dx, dy) * 180) / Math.PI,
      pitch = (Math.atan2(dz, Math.hypot(dx, dy)) * 180) / Math.PI;
    return {
      name,
      at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
      size: [thick, length + thick * 0.6, thick],
      tint,
      shape: "limb",
      rotation: [pitch, 0, roll],
    };
  };
  const strap = webbing[faction];
  if (faction === "british" || faction === "anzac")
    return [
      // 1908 pattern haversack worn on the back, the mess tin in its khaki
      // cover strapped to the flap; the straps over the shoulders.
      {
        name: "haversack",
        at: [0, 0.29, 0.225],
        size: [0.3, 0.27, 0.11],
        tint: faction === "anzac" ? "#8f8664" : "#857d5e",
        shape: "pouch",
      },
      {
        name: "haversack top",
        at: [0, 0.385, 0.277],
        size: [0.31, 0.1, 0.022],
        tint: faction === "anzac" ? "#867d5c" : "#7c7457",
        shape: "pouch",
        small: true,
      },
      { name: "mess kit cover", at: [0, 0.27, 0.292], size: [0.18, 0.13, 0.05], tint: "#77704f", shape: "pouch" },
      { name: "groundsheet roll", at: [0, 0.13, 0.235], size: [0.085, 0.3, 0.085], tint: "#5e5b46", shape: "limb", rotation: [0, 0, 90] },
      ...[-1, 1].map((side) => roll("webbing brace", [side * 0.13, 0.5, -0.06], [side * 0.12, 0.42, 0.2], 0.045, strap)),
    ];
  if (faction === "german")
    return [
      // Sturmgepäck (1916 on): the greatcoat rolled in the Zeltbahn and bent
      // in a horseshoe round the mess tin, on the back straps.
      { name: "mess tin kochgeschirr", at: [0, 0.3, 0.245], size: [0.2, 0.18, 0.12], tint: "#4f5a4e", shape: "pouch" },
      { name: "mess tin lid", at: [0, 0.4, 0.245], size: [0.205, 0.03, 0.125], tint: "#475045", shape: "pouch", small: true },
      roll("greatcoat roll", [-0.17, 0.2, 0.24], [-0.15, 0.44, 0.25], 0.09, "#5d6458"),
      roll("greatcoat roll", [0.17, 0.2, 0.24], [0.15, 0.44, 0.25], 0.09, "#5d6458"),
      roll("greatcoat roll", [-0.17, 0.47, 0.25], [0.17, 0.47, 0.25], 0.095, "#5d6458"),
      { name: "zeltbahn strap", at: [0, 0.47, 0.25], size: [0.05, 0.1, 0.1], tint: "#2f2a24", shape: "limb", small: true },
      ...[-1, 1].map((side) => roll("webbing brace", [side * 0.13, 0.5, -0.06], [side * 0.12, 0.42, 0.2], 0.04, strap)),
    ];
  if (faction === "french")
    return [
      // The tall Mle 1893 pack, the blanket rolled over its top and down its
      // sides, the gamelle strapped above.
      { name: "pack", at: [0, 0.27, 0.245], size: [0.33, 0.42, 0.15], tint: "#4d4a3f", shape: "pouch" },
      roll("blanket roll", [-0.19, 0.1, 0.25], [-0.18, 0.48, 0.25], 0.085, "#7a6d5c"),
      roll("blanket roll", [0.19, 0.1, 0.25], [0.18, 0.48, 0.25], 0.085, "#7a6d5c"),
      roll("blanket roll", [-0.19, 0.51, 0.25], [0.19, 0.51, 0.25], 0.09, "#7a6d5c"),
      { name: "mess tin gamelle", at: [0, 0.6, 0.25], size: [0.11, 0.14, 0.09], tint: "#6f7466", shape: "pouch" },
      { name: "tent canvas", at: [0, 0.25, 0.33], size: [0.3, 0.2, 0.03], tint: "#6c6957", shape: "pouch", small: true },
      ...[-1, 1].map((side) => roll("shoulder strap", [side * 0.13, 0.5, -0.06], [side * 0.12, 0.42, 0.21], 0.04, "#4a3b2c")),
    ];
  // Ottoman: the blanket rolled and slung over the left shoulder to the
  // right hip, front and back, over a small canvas pack.
  return [
    { name: "haversack", at: [0, 0.3, 0.215], size: [0.27, 0.24, 0.09], tint: "#6d6247", shape: "pouch" },
    roll("blanket roll", [-0.2, 0.5, -0.12], [0.24, 0.06, -0.19], 0.085, "#6f5d44"),
    roll("blanket roll", [-0.2, 0.5, 0.14], [0.24, 0.06, 0.2], 0.085, "#6f5d44"),
    { name: "blanket roll", at: [-0.22, 0.51, 0.01], size: [0.085, 0.3, 0.1], tint: "#6f5d44", shape: "limb", rotation: [90, 0, 0] },
  ];
}

// Tunic details for each army: shoulder straps, skirt pockets and buttons.
export function uniformParts(faction: KitFaction, shirt: string, look: number): KitPart[] {
  const parts: KitPart[] = [],
    dark = shadeHex(shirt, 0.86);
  for (const side of [-1, 1]) {
    if (faction !== "anzac")
      parts.push({
        name: "shoulder board",
        at: [side * 0.19, 0.51, -0.005],
        size: [0.06, 0.014, 0.15],
        tint: faction === "german" ? "#56665c" : dark,
        shape: "pouch",
        rotation: [0, 0, side * -18],
      });
    parts.push({
      name: "shoulder strap button",
      at: [side * 0.155, 0.528, -0.06],
      size: [0.016, 0.008, 0.016],
      tint: faction === "british" || faction === "anzac" ? brass : "#585a4d",
      shape: "disc",
      rotation: [0, 0, side * -18],
      small: true,
    });
    if (faction === "british" || faction === "german" || faction === "ottoman") {
      // Skirt pockets: the German Bluse's flaps sit on a slant.
      const slant = faction === "german" ? side * 14 : 0;
      parts.push({
        name: "skirt pocket",
        at: [side * 0.14, 0.0, -0.172],
        size: [0.12, 0.1, 0.02],
        tint: shirt,
        shape: "pouch",
        rotation: [6, side * -24, slant],
        parent: "hips",
        small: true,
      });
      parts.push({
        name: "skirt pocket lid",
        at: [side * 0.14, 0.045, -0.18],
        size: [0.125, 0.04, 0.02],
        tint: dark,
        shape: "pouch",
        rotation: [6, side * -24, slant],
        parent: "hips",
      });
    }
    if (faction === "ottoman")
      parts.push({
        name: "breast pocket",
        at: [side * 0.12, 0.4, front(0.12, 0.008).z],
        size: [0.1, 0.045, 0.016],
        tint: dark,
        shape: "pouch",
        rotation: [0, front(side * 0.12, 0).yaw, 0],
        small: true,
      });
    if (faction === "french") {
      // Collar patches with the regimental number.
      parts.push({
        name: "collar patch",
        at: [side * 0.07, 0.49, -0.075],
        size: [0.035, 0.04, 0.012],
        tint: "#3d4d6b",
        shape: "pouch",
        rotation: [0, side * -40, 0],
        small: true,
      });
      parts.push({
        name: "collar number",
        at: [side * 0.072, 0.49, -0.083],
        size: [0.016, 0.02, 0.006],
        tint: "#a8904e",
        shape: "pouch",
        rotation: [0, side * -40, 0],
        small: true,
      });
    }
    if (faction === "german" && look % 2)
      // Some men wore the Litzen of a Guards or long-service regiment.
      parts.push({
        name: "collar patch",
        at: [side * 0.065, 0.495, -0.078],
        size: [0.03, 0.03, 0.01],
        tint: "#9aa093",
        shape: "pouch",
        rotation: [0, side * -40, 0],
        small: true,
      });
  }
  return parts;
}

// The ANZAC hat on soldier look `look`, in upper-body space. The Australian
// slouch hat has its left brim turned up and pinned with the Rising Sun; the New
// Zealand hat is pinched to a peak and wears a coloured band in its puggaree.
export function anzacHat(look: number, felt: string): KitPart[] {
  const puggaree = "#9a8d68";
  if (anzacDress(look).hat === "lemonSqueezer")
    return [
      { name: "hat crown", at: [0, 0.85, -0.006], size: [0.28, 0.2, 0.29], tint: felt, shape: "lemonSqueezer" },
      { name: "hat brim", at: [0, 0.758, -0.006], size: [0.56, 0.02, 0.58], tint: felt, shape: "disc" },
      { name: "hat puggaree", at: [0, 0.783, -0.006], size: [0.3, 0.04, 0.31], tint: puggaree, shape: "disc" },
      { name: "hat flash", at: [0, 0.785, -0.006], size: [0.302, 0.014, 0.312], tint: "#8c3b2e", shape: "disc", small: true },
    ];
  return [
    { name: "hat crown", at: [0, 0.835, -0.006], size: [0.3, 0.17, 0.32], tint: felt, shape: "slouchCrown" },
    { name: "hat brim", at: [0.04, 0.756, -0.006], size: [0.5, 0.02, 0.6], tint: felt, shape: "disc" },
    // The turned-up side stands against the crown.
    { name: "turned-up hat brim", at: [-0.19, 0.825, -0.006], size: [0.16, 0.02, 0.44], tint: felt, shape: "disc", rotation: [0, 0, -78] },
    { name: "hat puggaree", at: [0, 0.775, -0.006], size: [0.31, 0.035, 0.33], tint: puggaree, shape: "disc" },
    {
      name: "hat badge",
      at: [-0.205, 0.85, -0.006],
      size: [0.012, 0.05, 0.06],
      tint: "#8f8a72",
      shape: "disc",
      rotation: [0, 0, 90],
      small: true,
    },
  ];
}

// 1914 British: the service-dress cap in the tunic's khaki, its stiffened
// crown wider than the band, a leather peak and the regimental badge.
export function serviceCap(khaki: string): KitPart[] {
  return [
    { name: "cap crown", at: [0, 0.82, -0.004], size: [0.31, 0.13, 0.34], tint: khaki, shape: "serviceCap" },
    { name: "cap top", at: [0, 0.884, -0.004], size: [0.29, 0.012, 0.32], tint: shadeHex(khaki, 1.06), shape: "disc" },
    { name: "cap band", at: [0, 0.775, -0.004], size: [0.28, 0.04, 0.3], tint: shadeHex(khaki, 0.86), shape: "disc" },
    { name: "cap peak", at: [0, 0.763, -0.17], size: [0.22, 0.014, 0.11], tint: "#2f281f", shape: "disc", rotation: [-14, 0, 0] },
    {
      name: "cap badge",
      at: [0, 0.8, -0.162],
      size: [0.034, 0.042, 0.01],
      tint: "#8f8a72",
      shape: "disc",
      rotation: [90, 0, 0],
      small: true,
    },
  ];
}
// 1914 German: the leather Pickelhaube under its reed-green cloth cover, with
// the front and neck peaks, the spike on its base, and the regiment's number
// in red on the front of the cover.
export const pickelhaubeCover = "#7c7d63";
export function pickelhaube(): KitPart[] {
  const cover = pickelhaubeCover;
  return [
    { name: "pickelhaube", at: [0, 0.835, -0.004], size: [0.31, 0.22, 0.36], tint: cover, shape: "pickelhaube" },
    {
      name: "pickelhaube front peak",
      at: [0, 0.742, -0.165],
      size: [0.25, 0.014, 0.12],
      tint: "#2a241d",
      shape: "disc",
      rotation: [-16, 0, 0],
    },
    { name: "pickelhaube neck peak", at: [0, 0.748, 0.17], size: [0.26, 0.014, 0.12], tint: cover, shape: "disc", rotation: [14, 0, 0] },
    { name: "pickelhaube spike base", at: [0, 0.948, -0.004], size: [0.075, 0.03, 0.075], tint: cover, shape: "disc" },
    { name: "pickelhaube spike", at: [0, 0.99, -0.004], size: [0.032, 0.08, 0.032], tint: shadeHex(cover, 0.9), shape: "limb" },
    {
      name: "pickelhaube regiment number",
      at: [0, 0.8, -0.172],
      size: [0.06, 0.03, 0.01],
      tint: "#8a3a2c",
      shape: "pouch",
      rotation: [-12, 0, 0],
      small: true,
    },
  ];
}

// First person only: the cuffs and wrists of your own arms, which fill the
// bottom of the screen. y is measured up the forearm from the wrist.
export function viewCuffParts(faction: KitFaction, shirt: string, skin: string): KitPart[] {
  const cuff = {
    // Field-grey Brandenburg cuff, a shade darker than the sleeve.
    german: { at: 0.046, size: [0.164, 0.08, 0.184], tint: "#56665c", rotation: [0, 0, 0] },
    // Horizon blue, cut at a slant.
    french: { at: 0.04, size: [0.162, 0.06, 0.182], tint: "#7d96a3", rotation: [0, 0, 9] },
    // Plain khaki band.
    british: { at: 0.044, size: [0.16, 0.05, 0.18], tint: "#6c6749", rotation: [0, 0, 0] },
    // Ottoman khaki, plain.
    ottoman: { at: 0.044, size: [0.16, 0.05, 0.18], tint: "#6c6245", rotation: [0, 0, 0] },
    // ANZAC sleeves are rolled above the elbow: the wrist is bare.
    anzac: undefined,
  }[faction];
  if (!cuff) return [{ name: "wrist", at: [0, 0.004, 0], size: [0.074, 0.07, 0.068], tint: skin, shape: "limb" }];
  return [
    { name: "wrist", at: [0, 0.004, 0], size: [0.074, 0.07, 0.068], tint: skin, shape: "limb" },
    {
      name: "turned cuff",
      at: [0, cuff.at, 0],
      size: cuff.size as [number, number, number],
      tint: cuff.tint,
      shape: "pouch",
      rotation: cuff.rotation as [number, number, number],
    },
    {
      name: "cuff seam",
      at: [0, cuff.at + cuff.size[1] / 2, 0],
      size: [cuff.size[0] * 1.01, 0.008, cuff.size[2] * 1.01],
      tint: shirt,
      shape: "disc",
      rotation: cuff.rotation as [number, number, number],
    },
  ];
}
