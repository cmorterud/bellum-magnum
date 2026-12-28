// What a player's soldier wears for his rank and the kit he has earned
// (src/kit-unlocks.ts), drawn on his model in third person and on his own
// sleeve in first person (src/career-insignia.ts). Other players' come from
// the room (src/player-look.ts); bots keep the plain kit. Parts are in the same upper-body/hip space as the army
// kit (src/soldier-kit.ts) and merge into the same meshes: triangles, never
// draw calls.
import { officerRank } from "./career";
import type { SoldierClass } from "./soldier-classes";
import { front, type KitFaction, type KitPart } from "./soldier-kit";

export interface PersonalKit {
  rank: number;
  worn: readonly string[];
  /** The stripes of each ribbon on his bar. */
  ribbons: readonly (readonly string[])[];
}
type Tagged = PersonalKit & { sig: string };
// What each player should wear, and what his model has on. Making a model
// again makes the whole side's batch again, a quarter of a second in one
// frame, so somebody who joins mid-battle is dressed when his model is next
// built anyway: a change of class, or the next battle.
const issued = new Map<number, Tagged>(),
  dressed = new Map<number, Tagged>();
/** What this player should wear from now on; undefined for a bot. */
export function issueKit(id: number, kit: PersonalKit | undefined) {
  if (!kit) issued.delete(id);
  else {
    // A private with nothing to show is dressed like any other soldier.
    const plain = !kit.rank && !kit.worn.length;
    issued.set(id, { ...kit, sig: plain ? "" : `r${kit.rank}.${kit.worn.join(".")}.${kit.ribbons.map((r) => r.join("")).join(".")}` });
  }
}
/** Every player's kit handed in, before a battle's own is issued. */
export const clearKits = () => issued.clear();
/** Called as a soldier's model is built: he puts on what he was issued. */
export function dress(id: number) {
  const kit = issued.get(id);
  if (kit?.sig) dressed.set(id, kit);
  else dressed.delete(id);
}
/** What this soldier's model has on; undefined for a plain soldier. */
export const personalKit = (p: { id: number }): PersonalKit | undefined => dressed.get(p.id);
/** The rank of the player who has this soldier, whatever his model has on yet; undefined when not known. */
export const issuedRank = (id: number) => issued.get(id)?.rank;
/** A short tag for a soldier's personal look, the same for the same look; "" for everyone else. */
export const personalKitSig = (p: { id: number }): string => dressed.get(p.id)?.sig ?? "";

type P3 = [number, number, number];
// A strap or cord from one point to another (as src/class-kit-look.ts draws them).
function cord(name: string, from: P3, to: P3, thick: number, tint: string, small = false): KitPart {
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
    ...(small ? { small } : {}),
  };
}
// A point on the chest's front, lifted off the cloth.
const chest = (x: number, y: number, lift = 0.012): P3 => [x, y, front(x, lift).z];
const yawAt = (x: number): [number, number, number] => [0, front(x, 0).yaw, 0];

const brass = "#c9a544",
  silver = "#c8c8bd",
  leather = "#5a3f28",
  worsted = "#d8c27a";
const hessian = "#a8946a";
// Hand-painted helmets: dull sand-brown for the British and ANZAC, dark
// green for the German 1918 pattern's base, a dull slate for the French.
const paint: Record<KitFaction, string> = {
  british: "#6f6448",
  anzac: "#6f6448",
  german: "#4f5638",
  french: "#5d6a66",
  ottoman: "#6f6448",
};
// The German 1918 pattern's patches: ochre and rust over the green.
const germanPatches = ["#8a7440", "#6e4a2e"];
// Two-tone patches: illustrative unit colours, not one named battalion's.
const patchColours: Partial<Record<KitFaction, [string, string]>> = {
  british: ["#8b2e2a", "#2b4f7a"],
  anzac: ["#3b6e3a", "#5b2a6e"],
};
// Gallantry ribbons, stripes left to right.
const gallantry: Record<KitFaction, string[]> = {
  british: ["#e8e4d8", "#5b2a6e", "#e8e4d8"],
  anzac: ["#e8e4d8", "#5b2a6e", "#e8e4d8"],
  french: ["#3f7a3a", "#b3261e", "#3f7a3a", "#b3261e", "#3f7a3a"],
  german: ["#1c1c1c", "#e8e4d8", "#1c1c1c"],
  ottoman: ["#b3261e", "#e8e4d8", "#b3261e"],
};

// Where each army's helmet sits (the shapes the helmet and sniper hood use).
function helmetShell(faction: KitFaction) {
  const brodie = faction === "british" || faction === "anzac";
  return {
    at: (brodie ? [0, 0.797, -0.008] : [0, 0.851, 0]) as P3,
    size: (brodie ? [0.495, 0.205, 0.525] : [0.432, 0.295, 0.492]) as P3,
    shape: (faction === "french" ? "adrian" : brodie ? "brodie" : "stahlhelm") as KitPart["shape"],
  };
}

/** Rank badges seen on the third-person model: the upper sleeve, collar and shoulders. */
export function rankParts(faction: KitFaction, rank: number): KitPart[] {
  const parts: KitPart[] = [];
  if (rank <= 0) return parts;
  const officer = rank >= officerRank;
  if ((faction === "british" || faction === "anzac") && !officer) {
    // Chevrons, points down, on the right upper sleeve above the recognition
    // band: one for a Lance Corporal, two for a Corporal, three for a
    // Sergeant, with a crown above them for a Colour Sergeant. A Company
    // Sergeant Major wore the crown alone.
    const chevrons = rank === 5 ? 0 : Math.min(3, rank);
    for (let i = 0; i < chevrons; i++)
      for (const arm of [-1, 1])
        parts.push({
          name: "rank chevron",
          at: [0.287, 0.322 + i * 0.022, arm * 0.022],
          size: [0.008, 0.012, 0.056],
          tint: worsted,
          shape: "pouch",
          rotation: [arm * -32, 0, 0],
        });
    if (rank >= 4)
      parts.push({
        name: "rank crown",
        at: [0.288, rank === 5 ? 0.34 : 0.4, 0],
        size: [0.008, 0.026, 0.03],
        tint: worsted,
        shape: "disc",
        rotation: [0, 0, 90],
      });
  }
  if (faction === "german" && !officer) {
    // A Gefreiter's collar buttons; braid (Tresse) round the collar from
    // Unteroffizier, and the large collar button from Sergeant.
    if (rank >= 2) parts.push({ name: "collar Tresse", at: [0, 0.452, 0.005], size: [0.172, 0.014, 0.162], tint: worsted, shape: "disc" });
    if (rank === 1 || rank >= 3)
      for (const side of [-1, 1])
        parts.push({
          name: "collar button",
          at: [side * 0.072, 0.49, -0.058],
          size: rank === 1 ? [0.014, 0.014, 0.008] : [0.02, 0.02, 0.01],
          tint: brass,
          shape: "disc",
          rotation: [90, 0, 0],
          small: true,
        });
  }
  if (officer && faction !== "french") {
    // Shoulder straps: pips for British and ANZAC officers (one to three,
    // a crown for a Major), silver boards for German officers, gold for Ottoman.
    const board = faction === "german" ? silver : faction === "ottoman" ? brass : undefined;
    for (const side of [-1, 1]) {
      if (board)
        parts.push({ name: "shoulder board", at: [side * 0.19, 0.505, 0.0], size: [0.06, 0.014, 0.13], tint: board, shape: "pouch" });
      else {
        const pips = rank === 9 ? 1 : rank - officerRank + 1;
        for (let i = 0; i < pips; i++)
          parts.push({
            name: rank === 9 ? "rank crown" : "rank pip",
            at: [side * 0.19, 0.507, -0.035 + i * 0.035],
            size: rank === 9 ? [0.032, 0.012, 0.032] : [0.022, 0.01, 0.022],
            tint: worsted,
            shape: "disc",
            small: true,
          });
      }
    }
  }
  return parts;
}

/** The earned kit (src/kit-unlocks.ts ids) as parts. `ribbons`: stripes of each service ribbon, for the ribbon bar. */
export function earnedKitParts(
  faction: KitFaction,
  cls: SoldierClass,
  hat: boolean,
  worn: readonly string[],
  ribbons: readonly (readonly string[])[] = [],
): KitPart[] {
  const parts: KitPart[] = [];
  const wearing = (id: string) => worn.includes(id);
  // Helmet: the sniper already wears his sacking hood, and a hat has no shell.
  if (!hat && cls !== "sniper") {
    const shell = helmetShell(faction);
    if (wearing("painted-helmet")) {
      parts.push({ name: "painted helmet", at: shell.at, size: shell.size, tint: paint[faction], shape: shell.shape });
      // The 1918 German pattern: broad fields of ochre and rust over the
      // green, one on each side of the shell and one over the crown.
      if (faction === "german")
        for (const [i, patch] of [
          { at: [-0.205, 0.83, 0.02], size: [0.03, 0.15, 0.24], rotation: [0, 0, -16] },
          { at: [0.205, 0.83, -0.02], size: [0.03, 0.15, 0.24], rotation: [0, 0, 16] },
          { at: [0, 0.99, 0.05], size: [0.22, 0.03, 0.2], rotation: [0, 0, 0] },
        ].entries())
          parts.push({
            name: "helmet paint patch",
            at: patch.at as P3,
            size: patch.size as P3,
            tint: germanPatches[i % 2],
            shape: "soft",
            rotation: patch.rotation as P3,
          });
    } else if (wearing("sandbag-cover"))
      parts.push({ name: "sandbag helmet cover", at: shell.at, size: shell.size, tint: hessian, shape: shell.shape });
  }
  if (wearing("unit-patch")) {
    const colours = patchColours[faction];
    if (colours)
      // Two-tone patches high on both upper sleeves.
      for (const side of [-1, 1])
        for (const [i, tint] of colours.entries())
          parts.push({
            name: "unit patch",
            at: [side * 0.287, 0.4 + (i ? -0.016 : 0.016), 0],
            size: [0.008, 0.032, 0.06],
            tint,
            shape: "pouch",
          });
    else if (faction === "french") {
      // The fourragère: a braided green cord looped from the left shoulder
      // under the arm, with its brass tag hanging at the chest.
      parts.push(cord("fourragère", [-0.21, 0.5, -0.06], [-0.24, 0.3, -0.14], 0.022, "#4a7a3e"));
      parts.push(cord("fourragère", [-0.24, 0.3, -0.14], [-0.15, 0.36, -0.19], 0.02, "#4a7a3e"));
      parts.push({
        name: "fourragère tag",
        at: [-0.15, 0.335, -0.196],
        size: [0.012, 0.04, 0.012],
        tint: brass,
        shape: "limb",
        small: true,
      });
    }
    // German Litzen (two braid bars each side of the collar), Ottoman
    // collar patches in the infantry's olive.
    else
      for (const side of [-1, 1])
        for (const k of faction === "german" ? [0, 1] : [0.5])
          parts.push({
            name: faction === "german" ? "collar Litzen" : "collar patch",
            at: [side * 0.062, 0.478 + (k - 0.5) * 0.016, -0.086],
            size: faction === "german" ? [0.04, 0.007, 0.008] : [0.045, 0.03, 0.008],
            tint: faction === "german" ? "#d8d4c4" : "#5d6b3a",
            shape: "pouch",
            rotation: [0, side * 30, 0],
            small: faction === "german",
          });
  }
  if (wearing("whistle")) {
    // From the left shoulder strap to the left breast pocket.
    parts.push(cord("whistle lanyard", [-0.15, 0.49, -0.13], chest(-0.11, 0.39), 0.01, "#d8d4c4", true));
    parts.push({
      name: "trench whistle",
      at: chest(-0.11, 0.38, 0.02),
      size: [0.014, 0.04, 0.014],
      tint: silver,
      shape: "limb",
      small: true,
    });
  }
  if (wearing("field-glasses")) {
    parts.push({
      name: "field glasses case",
      at: chest(0.0, 0.31, 0.045),
      size: [0.12, 0.09, 0.06],
      tint: leather,
      shape: "pouch",
      rotation: yawAt(0),
    });
    for (const side of [-1, 1])
      parts.push(cord("field glasses strap", [side * 0.07, 0.49, -0.09], chest(side * 0.05, 0.35, 0.03), 0.014, leather, true));
  }
  if (wearing("cross-strap")) {
    // Over the right shoulder to the belt at the left front, on a brown belt.
    parts.push(cord("cross strap", [0.16, 0.51, -0.14], chest(-0.17, 0.05, 0.03), 0.04, leather));
    parts.push({ name: "officer's belt", at: [0, 0.03, 0], size: [0.575, 0.08, 0.395], tint: leather, shape: "disc" });
    parts.push({
      name: "officer's belt buckle",
      at: chest(0, 0.03, 0.02),
      size: [0.06, 0.05, 0.016],
      tint: brass,
      shape: "pouch",
      small: true,
    });
  }
  if (wearing("map-case"))
    parts.push({
      name: "map case",
      at: [0.17, -0.09, 0.16],
      size: [0.2, 0.24, 0.04],
      tint: leather,
      shape: "pouch",
      parent: "hips",
      rotation: [0, 35, 0],
    });
  // Ribbons on the left breast: the gallantry ribbon first, then the service
  // record's, three to a row.
  const bar: (readonly string[])[] = [];
  if (wearing("gallantry-ribbon")) bar.push(gallantry[faction]);
  if (wearing("ribbon-bar")) bar.push(...ribbons);
  const shown = bar.slice(0, 9);
  for (const [i, stripes] of shown.entries()) {
    const row = Math.floor(i / 3),
      col = i % 3,
      inRow = Math.min(3, shown.length - row * 3);
    const x = -0.12 + (col - (inRow - 1) / 2) * 0.034,
      y = 0.45 + row * 0.016;
    for (const [s, tint] of stripes.entries()) {
      const w = 0.032 / stripes.length;
      const sx = x - 0.016 + w * (s + 0.5);
      parts.push({
        name: "medal ribbon",
        at: chest(sx, y, 0.01),
        size: [w * 1.02, 0.013, 0.006],
        tint,
        shape: "pouch",
        rotation: yawAt(sx),
        small: true,
      });
    }
  }
  return parts;
}
