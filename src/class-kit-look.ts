// What each class wears on top of its army's kit (src/soldier-kit.ts), so a
// sniper, a gunner or a sapper reads as one across a field before his gun
// does. Parts are in the same upper-body/hip space as the army kit and merge
// into the same meshes: triangles, never draw calls.
import { chestStrap, type KitFaction, type KitPart } from "./soldier-kit";
import type { SoldierClass } from "./soldier-classes";

type P3 = [number, number, number];
// A strap, roll or helve from one point to another.
function roll(name: string, from: P3, to: P3, thick: number, tint: string, parent?: "hips"): KitPart {
  const dx = to[0] - from[0],
    dy = to[1] - from[1],
    dz = to[2] - from[2],
    length = Math.hypot(dx, dy, dz);
  return {
    name,
    at: [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2, (from[2] + to[2]) / 2],
    size: [thick, length + thick * 0.6, thick],
    tint,
    shape: "limb",
    rotation: [(Math.atan2(dz, Math.hypot(dx, dy)) * 180) / Math.PI, 0, (Math.atan2(-dx, dy) * 180) / Math.PI],
    ...(parent ? { parent } : {}),
  };
}

const hessian = ["#a8946a", "#8f8258", "#b3a072", "#7d7650"];
const canvas = "#7f7756",
  leather = "#4a3b2c",
  steel = "#565c55";

export function classKitLook(cls: SoldierClass, faction: KitFaction, hat: boolean): KitPart[] {
  const brodie = faction === "british" || faction === "anzac";
  if (cls === "sniper") {
    // A sacking hood over his bare head, which leaves nothing of a helmet's
    // shine or outline (src/render/soldier-build.ts takes the helmet off).
    const parts: KitPart[] = [
      { name: "sniper sacking hood", at: [0, 0.69, 0.02], size: [0.42, 0.56, 0.42], tint: "#8c855d", shape: "hood" },
    ];
    // The telescope case on the belt.
    parts.push(roll("observer telescope case", [0.2, 0.06, -0.15], [0.24, 0.3, -0.15], 0.06, leather));
    return parts;
  }
  if (cls === "rifleman")
    // The bomber's canvas bag of Mills bombs, stick grenades or petards on the
    // left hip, its strap from the right shoulder.
    return [
      { name: "grenade bag", at: [-0.23, -0.07, -0.05], size: [0.21, 0.23, 0.14], tint: "#9a8f66", shape: "pouch", parent: "hips" },
      {
        name: "grenade bag flap",
        at: [-0.23, 0.0, -0.123],
        size: [0.215, 0.08, 0.014],
        tint: "#857b56",
        shape: "pouch",
        parent: "hips",
        small: true,
      },
      chestStrap("grenade bag strap", 0.17, [-0.22, 0.02], 0.05, "#9a8f66", 0.006),
    ];
  if (cls === "assault")
    // The storm trooper: a sack of bombs slung under each arm, straps crossed
    // on the chest, and rows of loaded magazines across it. Nothing on his back.
    return [
      ...[-1, 1].map(
        (side): KitPart => ({
          name: "bomb sack",
          at: [side * 0.29, -0.06, 0.02],
          size: [0.19, 0.34, 0.27],
          tint: "#c2b083",
          shape: "soft",
        }),
      ),
      chestStrap("bomb sack strap", 0.17, [-0.22, 0.05], 0.05, "#c9b98a", 0.006),
      chestStrap("bomb sack strap", -0.17, [0.22, 0.05], 0.05, "#c9b98a", 0.008),
      // The same straps over his short cape, the mark of him from behind.
      ...[-1, 1].map((side) => roll("bomb sack back strap", [side * 0.3, 0.47, 0.24], [side * -0.25, 0.0, 0.33], 0.06, "#c9b98a")),
      ...[-0.1, 0, 0.1].map(
        (x): KitPart => ({ name: "magazine pouch", at: [x, 0.13, -0.205], size: [0.085, 0.13, 0.05], tint: leather, shape: "pouch" }),
      ),
    ];
  if (cls === "gunner")
    // A steel box of belted or panned rounds on the right hip and the leather
    // case of spare parts and the barrel tool on the left.
    return [
      { name: "ammunition canister", at: [0.25, -0.12, 0.0], size: [0.12, 0.2, 0.27], tint: "#4b5444", shape: "pouch", parent: "hips" },
      {
        name: "ammunition canister lid",
        at: [0.25, -0.01, 0.0],
        size: [0.125, 0.025, 0.275],
        tint: "#3f473a",
        shape: "pouch",
        parent: "hips",
        small: true,
      },
      chestStrap("ammunition canister strap", -0.16, [0.23, 0.02], 0.042, "#6d6247", 0.006),
      // A belt of brass rounds over the other shoulder: the gunner's mark at any range.
      roll("ammunition belt cartridge", [0.17, 0.52, -0.175], [-0.22, 0.03, -0.205], 0.06, "#b08d48"),
      roll("ammunition belt cartridge", [0.15, 0.52, 0.17], [-0.22, 0.03, 0.2], 0.06, "#b08d48"),
      // The drum of rounds on his back, over the cloak.
      { name: "cartridge drum", at: [0, 0.03, 0.35], size: [0.33, 0.1, 0.33], tint: "#4a4338", shape: "disc", rotation: [90, 0, 0] },
      { name: "cartridge drum hub", at: [0, 0.03, 0.405], size: [0.13, 0.04, 0.13], tint: "#b08d48", shape: "disc", rotation: [90, 0, 0] },
      { name: "spare parts case", at: [-0.215, -0.06, -0.05], size: [0.08, 0.15, 0.12], tint: leather, shape: "pouch", parent: "hips" },
    ];
  if (cls === "medic")
    // The stretcher bearer: a white brassard with a red cross on the left
    // arm, the haversack of field dressings, and the stretcher's two poles
    // rolled in its canvas on the back.
    return [
      { name: "red cross armband", at: [-0.279, 0.25, 0], size: [0.02, 0.1, 0.3], tint: "#e8e4d8", shape: "soft" },
      { name: "red cross armband cross", at: [-0.291, 0.25, 0], size: [0.006, 0.075, 0.022], tint: "#b3261e", shape: "soft", small: true },
      {
        name: "red cross armband cross bar",
        at: [-0.291, 0.25, 0],
        size: [0.006, 0.022, 0.075],
        tint: "#b3261e",
        shape: "soft",
        small: true,
      },
      { name: "dressing haversack", at: [0.23, -0.07, -0.04], size: [0.2, 0.21, 0.13], tint: "#9a9070", shape: "pouch", parent: "hips" },
      {
        name: "dressing haversack cross",
        at: [0.23, -0.06, -0.108],
        size: [0.06, 0.06, 0.006],
        tint: "#b3261e",
        shape: "pouch",
        parent: "hips",
        small: true,
      },
      chestStrap("dressing haversack strap", -0.17, [0.22, 0.02], 0.045, "#9a9070", 0.006),
      // Upright behind his right shoulder and well over his head, clear of the cloak's patch.
      roll("stretcher pole", [0.17, -0.12, 0.31], [0.21, 0.92, 0.33], 0.05, "#7a5a36"),
      roll("stretcher pole", [0.24, -0.12, 0.31], [0.28, 0.92, 0.33], 0.05, "#7a5a36"),
      roll("stretcher canvas", [0.21, -0.02, 0.33], [0.24, 0.76, 0.35], 0.13, "#b8ad8a"),
      // White on his head too, over the helmet or as the band of his hat.
      hat
        ? { name: "white hat band", at: [0, 0.785, -0.006], size: [0.325, 0.05, 0.345], tint: "#e8e4d8", shape: "disc" }
        : {
            name: "white helmet cover",
            at: brodie ? [0, 0.797, -0.008] : [0, faction === "french" ? 0.822 : 0.851, 0],
            size: brodie ? [0.495, 0.205, 0.525] : [0.432, 0.295, 0.492],
            tint: "#e8e4d8",
            shape: faction === "french" ? "adrian" : brodie ? "brodie" : "stahlhelm",
          },
    ];
  if (cls === "spy")
    // The coat he means to wear, rolled thick over one shoulder and tied at
    // the hip, front and back, and the satchel with his bomb.
    return [
      roll("rolled coat", [0.2, 0.55, -0.16], [-0.24, 0.0, -0.2], 0.13, "#a39c80"),
      roll("coat rolled on his back", [0.2, 0.55, 0.32], [-0.24, 0.0, 0.36], 0.14, "#a39c80"),
      { name: "rolled coat tie", at: [-0.06, 0.24, -0.2], size: [0.16, 0.05, 0.15], tint: leather, shape: "soft", rotation: [0, 0, -40] },
      { name: "bomb satchel", at: [0.25, -0.08, 0.02], size: [0.13, 0.22, 0.26], tint: "#5b4a35", shape: "pouch", parent: "hips" },
    ];
  // Sapper: a coil of wire on the back over his short oilskin, the spade
  // standing over his shoulder, wire cutters in their frog.
  return [
    // The spade worn high on the back, blade up, over the pack: a sapper's outline.
    {
      name: "entrenching spade blade",
      // No higher, or it would be drawn with the head: shrunk to its scale and pulled in to the neck.
      at: [0.22, 0.6, 0.33],
      size: [0.21, 0.27, 0.03],
      tint: steel,
      shape: "pouch",
      rotation: [-6, 0, -10],
    },
    roll("entrenching tool helve", [0.1, -0.05, 0.32], [0.2, 0.52, 0.33], 0.045, "#6b4a2a"),
    { name: "wire coil", at: [-0.04, 0.06, 0.4], size: [0.46, 0.46, 0.12], tint: "#3f3c36", shape: "ring" },
    { name: "wire cutter frog", at: [0.205, -0.07, -0.1], size: [0.06, 0.2, 0.05], tint: leather, shape: "pouch", parent: "hips" },
    {
      name: "wire cutter handles",
      at: [0.205, 0.06, -0.1],
      size: [0.05, 0.1, 0.03],
      tint: "#3b3f3a",
      shape: "limb",
      parent: "hips",
      small: true,
    },
  ];
}
