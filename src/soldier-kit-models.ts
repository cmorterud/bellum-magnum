// Puts the helmets, hats and kit made in Blender (art/soldier_kit.py) on a
// soldier, in place of the shapes of src/soldier-kit.ts and
// src/class-kit-look.ts. Those lists stay what a man wears; this only says
// which model stands for which of them.
import { kitCame, kitLayers, type KitPiece } from "./blender-soldier";
import type { KitFaction, KitPart } from "./soldier-kit";

export type WornPart = Omit<KitPart, "shape"> & { shape: KitPart["shape"] | KitPiece };

/** A model in the place of one shape, at the same size and turn. `grown` where it takes in what sat on top of it. */
const swaps: Record<string, { piece: string | ((p: KitPart) => string | undefined); grown?: Pick<KitPart, "at" | "size"> }> = {
  "water bottle": { piece: "bottle" },
  // The one at his side; a pack on his back is under the cloak.
  haversack: { piece: (p) => (Math.abs(p.at[0]) > 0.15 ? "side_bag" : undefined) },
  "bread bag": { piece: "side_bag" },
  "musette bag": { piece: "side_bag" },
  canteen: { piece: (p) => (p.shape === "disc" ? "bidon" : "flask") },
  "bayonet scabbard": { piece: "scabbard" },
  "spade helve": { piece: "helve" },
  "gas mask canister": { piece: "canister", grown: { at: [-0.237, 0.148, -0.07], size: [0.104, 0.176, 0.104] } },
  "observer telescope case": { piece: "tube_case" },
  "grenade bag": { piece: "sack" },
  "dressing haversack": { piece: "sack" },
  "bomb sack": { piece: "bomb_sack" },
  "magazine pouch": { piece: "pouch" },
  "spare parts case": { piece: "pouch" },
  "wire cutter frog": { piece: "pouch" },
  "ammunition canister": { piece: "ammo_box", grown: { at: [0.25, -0.109, 0], size: [0.125, 0.223, 0.275] } },
  "cartridge drum": { piece: "drum" },
  "cartridge drum hub": { piece: "hub" },
  "bomb sack back strap": { piece: "web_strap" },
  "rolled coat": { piece: "roll" },
  "coat rolled on his back": { piece: "roll" },
  "wire coil": { piece: "wire_coil" },
  "bomb satchel": { piece: "satchel" },
};
/** What a model already has on it. */
const taken = new Set([
  "helmet rivet",
  "helmet lug",
  "gas mask canister lid",
  "grenade bag flap",
  "ammunition canister lid",
  "rolled coat tie",
]);
/** Several shapes that one model takes the place of, made where it is worn. */
const wholes: { parts: RegExp; piece: (p: KitPart, faction: KitFaction) => string }[] = [
  {
    parts: /^(ammunition pouch|pouch flap)$/,
    piece: (_, faction) =>
      faction === "british" || faction === "anzac" ? "web_pouches" : faction === "french" ? "lebel_pouches" : "belt_pouches",
  },
  { parts: /^(hat |turned-up hat )/, piece: (p) => (p.shape === "lemonSqueezer" ? "squeezer" : "slouch") },
  { parts: /^kabalak/, piece: () => "kabalak" },
  { parts: /^cap /, piece: () => "service_cap" },
  { parts: /^pickelhaube/, piece: () => "pickelhaube" },
  { parts: /^sniper sacking hood/, piece: () => "hood" },
  { parts: /^helmet paint patch/, piece: () => "painted" },
  { parts: /^ammunition belt cartridge/, piece: () => "gun_belt" },
  { parts: /^stretcher/, piece: () => "stretcher" },
  { parts: /^entrenching (spade blade|tool helve)/, piece: () => "spade" },
];
/** Layers that the shapes made in code have no colour for. */
const tints: Record<string, string> = {
  "helmet paint patch rust": "#6e4a2e",
  "sniper sacking hood strip": "#6b6741",
  "ammunition belt": "#6d6247",
  "stretcher strap": "#4a3b2c",
};

/** Where each army's steel helmet sits. */
export const helmetAt = (faction: KitFaction): Pick<KitPart, "at" | "size"> =>
  faction === "british"
    ? { at: [0, 0.79, -0.008], size: [0.47, 0.19, 0.5] }
    : { at: [0, faction === "french" ? 0.803 : 0.83, 0], size: [0.41, 0.28, 0.47] };
const ownBand = /^(hat puggaree|cap band)$/;
const cover = /^(white helmet cover|sandbag helmet cover|painted helmet)$/;
/** Whether what he wears over his helmet takes its place: one shell in the cover's colour, so the steel never shows through. */
export const helmetCovered = (parts: readonly KitPart[]) => kitCame() && parts.some((p) => cover.test(p.name));

export function modelledKit(parts: readonly KitPart[], faction: KitFaction): readonly WornPart[] {
  if (!kitCame()) return parts;
  const out: WornPart[] = [],
    done = new Set<RegExp>(),
    covers = parts.filter((p) => cover.test(p.name)),
    // The medic's hat has its own band in white, not a second one over it. A kabalak and a Pickelhaube have none.
    band = parts.find((p) => p.name === "white hat band"),
    white = parts.some((p) => ownBand.test(p.name)) ? band?.tint : undefined;
  for (const p of parts) {
    if (taken.has(p.name) || (white && p === band) || (p.name === "helmet paint patch" && covers[0].name !== "painted helmet")) continue;
    if (p === band) {
      out.push({ ...p, size: [0.348, 0.05, 0.37] });
      continue;
    }
    if (cover.test(p.name)) {
      if (p === covers[0]) out.push({ ...p, ...helmetAt(faction) });
      continue;
    }
    const whole = wholes.find((w) => w.parts.test(p.name));
    if (whole) {
      if (done.has(whole.parts)) continue;
      done.add(whole.parts);
      const same = parts.filter((q) => whole.parts.test(q.name));
      for (const layer of kitLayers(whole.piece(p, faction))) {
        if (white && layer.name === "hat flash") continue;
        const banded = white && ownBand.test(layer.name) ? white : undefined;
        out.push({ ...layer, tint: banded ?? tints[layer.name] ?? (same.find((q) => q.name === layer.name) ?? p).tint });
      }
      continue;
    }
    const swap = swaps[p.name],
      piece = typeof swap?.piece === "function" ? swap.piece(p) : swap?.piece;
    out.push(piece ? { ...p, ...swap.grown, shape: `kit:${piece}${p.parent === "hips" ? "~plain" : ""}` } : p);
  }
  return out;
}
