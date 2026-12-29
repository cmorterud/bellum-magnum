// Each weapon's voice for the sound bank (src/gun-synth.ts), from what is
// known of the real thing: the .303 SMLE's sharp crack, the Gewehr 98's
// heavier 7.92 mm boom, the Lebel's slow-burning 8 mm, the short carbines'
// harsh bark; the Lewis's tight clatter, the Chauchat's clunking long-recoil
// action, the water-jacketed Maxims' steady thud; the Webley's big subsonic
// .455 thump against the Luger's snap; the Tankgewehr's 13 mm concussion.
import type { BlastVoice, ImpactKind, Range, ShotVoice, Space } from "./gun-synth";
import type { ImpactMaterial } from "./impact-surface";
import { groundHeight, type MapDefinition } from "./map";
import { mapTraits } from "./map-traits";

const rifle = (o: Partial<ShotVoice>): ShotVoice => ({
  weight: 1,
  crack: 0.8,
  body: 560,
  thump: 130,
  bright: 0.55,
  decay: 0.009,
  tail: 0.55,
  gain: 0.95,
  ...o,
});
const mg = (o: Partial<ShotVoice>): ShotVoice => rifle({ tail: 0.32, decay: 0.008, gain: 0.85, ...o });
const pistol = (o: Partial<ShotVoice>): ShotVoice => ({
  weight: 0.45,
  crack: 0,
  body: 760,
  thump: 160,
  bright: 0.45,
  decay: 0.006,
  tail: 0.3,
  gain: 0.8,
  ...o,
});

export const shotVoices = {
  rifle: rifle({}),
  smle: rifle({ body: 610, thump: 138, bright: 0.65, crack: 0.9 }),
  gewehr: rifle({ weight: 1.1, body: 500, thump: 118, bright: 0.5, tail: 0.62 }),
  gewehrCarbine: rifle({ weight: 1.1, body: 540, bright: 0.85, decay: 0.012, tail: 0.6, gain: 1 }),
  lebel: rifle({ weight: 1.1, body: 450, thump: 110, bright: 0.38, decay: 0.011, tail: 0.68 }),
  berthier: rifle({ body: 520, thump: 122, bright: 0.5 }),
  berthierCarbine: rifle({ body: 560, bright: 0.8, decay: 0.012, gain: 1 }),
  mauser: rifle({ weight: 0.95, body: 650, thump: 140, bright: 0.7, crack: 0.95, tail: 0.5 }),
  tankgewehr: rifle({ weight: 1.75, crack: 1, body: 330, thump: 85, bright: 0.7, decay: 0.018, tail: 1.2, ring: 410, gain: 1 }),
  // The self-loaders: a rifle's crack with the action running behind it, and
  // the Winchester's fat, slow .351 without the crack.
  farquhar: rifle({ body: 630, thump: 140, bright: 0.6, tail: 0.5, mech: [[0.045, 1800, 0.55]] }),
  mondragon: rifle({ weight: 0.95, body: 700, thump: 145, bright: 0.72, crack: 0.95, tail: 0.5, mech: [[0.04, 2600, 0.5]] }),
  winchester: rifle({ weight: 0.9, crack: 0.45, body: 480, thump: 125, bright: 0.45, tail: 0.5, mech: [[0.035, 1500, 0.65]] }),
  machineGun: mg({}),
  lewis: mg({
    body: 640,
    thump: 140,
    bright: 0.6,
    mech: [
      [0.028, 2600, 0.5],
      [0.04, 3400, 0.35],
    ],
  }),
  mg08: mg({
    weight: 1.05,
    body: 500,
    thump: 118,
    bright: 0.45,
    mech: [
      [0.03, 1900, 0.55],
      [0.05, 2600, 0.3],
    ],
  }),
  chauchat: mg({
    weight: 1.05,
    body: 470,
    thump: 112,
    bright: 0.45,
    tail: 0.38,
    mech: [
      [0.035, 900, 0.9],
      [0.07, 1500, 0.7],
    ],
  }),
  heavyGun: mg({
    weight: 1.15,
    body: 470,
    thump: 104,
    decay: 0.01,
    tail: 0.45,
    ring: 760,
    mech: [
      [0.028, 1700, 0.6],
      [0.045, 2500, 0.45],
    ],
  }),
  vickers: mg({
    weight: 1.15,
    body: 520,
    thump: 108,
    decay: 0.01,
    tail: 0.45,
    ring: 820,
    mech: [
      [0.027, 1800, 0.6],
      [0.044, 2700, 0.45],
    ],
  }),
  maxim08: mg({
    weight: 1.22,
    body: 430,
    thump: 96,
    bright: 0.4,
    decay: 0.011,
    tail: 0.5,
    ring: 690,
    mech: [
      [0.03, 1500, 0.65],
      [0.05, 2300, 0.45],
    ],
  }),
  hotchkiss: mg({
    weight: 1.1,
    body: 640,
    thump: 120,
    bright: 0.7,
    tail: 0.4,
    ring: 1650,
    mech: [
      [0.026, 2900, 0.6],
      [0.05, 3600, 0.35],
    ],
  }),
  // A big charge behind slow buckshot: all boom, no crack.
  trenchGun: rifle({ weight: 1.55, crack: 0, body: 300, thump: 82, bright: 0.6, decay: 0.02, tail: 0.95, gain: 1 }),
  mp18: mg({ weight: 0.6, crack: 0, body: 820, thump: 165, bright: 0.55, decay: 0.006, tail: 0.24, gain: 0.8, mech: [[0.03, 1700, 0.6]] }),
  pistol: pistol({}),
  webley: pistol({ weight: 0.65, body: 430, thump: 110, bright: 0.3, decay: 0.009, tail: 0.38, gain: 0.85 }),
  luger: pistol({
    body: 900,
    thump: 170,
    bright: 0.65,
    mech: [
      [0.012, 3000, 0.45],
      [0.034, 2400, 0.35],
    ],
  }),
  c96: pistol({ weight: 0.5, crack: 0.4, body: 980, thump: 175, bright: 0.75, mech: [[0.015, 3200, 0.4]] }),
  ruby: pistol({ weight: 0.35, body: 1050, thump: 190, bright: 0.55, tail: 0.24, gain: 0.72, mech: [[0.014, 3500, 0.35]] }),
  // A field gun's report behind the lines, and a tank's 6-pounder or 57 mm.
  fieldGun: rifle({ weight: 2.6, crack: 0.9, body: 240, thump: 70, bright: 0.45, decay: 0.03, tail: 2.1, gain: 1 }),
  tankGun: rifle({ weight: 2.2, crack: 0.9, body: 300, thump: 78, bright: 0.55, decay: 0.022, tail: 1.6, ring: 300, gain: 1 }),
} satisfies Record<string, ShotVoice>;
export type ShotKey = keyof typeof shotVoices;

const weaponIds: Record<string, ShotKey> = {
  "SMLE Mk III": "smle",
  "Scoped SMLE": "smle",
  "Periscope rifle": "smle",
  "SMLE Mk III · AP": "smle",
  "Gewehr 98": "gewehr",
  "Scoped Gewehr 98": "gewehr",
  "Karabiner 98AZ": "gewehrCarbine",
  "Berthier Mle 1916": "berthier",
  "Berthier Mle 1916 · AP": "berthier",
  "Berthier Mle 1892 M16": "berthierCarbine",
  "Scoped Lebel": "lebel",
  Lebel: "lebel",
  "Lebel Mle 1886": "lebel",
  "Mauser 1903": "mauser",
  "Scoped Mauser 1903": "mauser",
  "Tankgewehr M1918": "tankgewehr",
  "Lewis Mk I": "lewis",
  "MG 08/15": "mg08",
  Chauchat: "chauchat",
  Vickers: "vickers",
  "Maxim .303": "vickers",
  "MG 08": "maxim08",
  "Maxim M1909": "maxim08",
  "Hotchkiss M1914": "hotchkiss",
  "Webley Mk VI": "webley",
  P08: "luger",
  "P08 Luger": "luger",
  "Mauser C96": "c96",
  "Farquhar-Hill": "farquhar",
  "Mondragón FSK 15": "mondragon",
  "Winchester 1907": "winchester",
  "Trench gun": "trenchGun",
  "MP 18": "mp18",
  Ruby: "ruby",
};
// The voice for a shot: its own weapon's if known, else its kind's.
export function shotKey(kind: string, weaponId?: string): ShotKey {
  const own = weaponId ? weaponIds[weaponId] : undefined;
  if (own) return own;
  return kind === "heavyGun"
    ? "heavyGun"
    : kind === "machineGun"
      ? "machineGun"
      : kind === "pistol"
        ? "pistol"
        : kind === "smg"
          ? "mp18"
          : kind === "shotgun"
            ? "trenchGun"
            : "rifle";
}
// Far off every gun of a class sounds alike, so the far voices are shared.
export function farKey(key: ShotKey): ShotKey {
  const v = shotVoices[key];
  if (key === "fieldGun" || key === "tankGun" || key === "tankgewehr") return key;
  return v.weight < 0.8 ? "pistol" : v.tail < 0.5 ? "machineGun" : "rifle";
}
// Subsonic rounds whizz past; the rest snap.
export const subsonic = (key: ShotKey) => shotVoices[key].crack === 0;

export const blastVoices = {
  grenade: { weight: 0.8, crack: 0.8, roar: 5200, debris: 0.6, length: 1.9 },
  mortar: { weight: 1.05, crack: 0.85, roar: 4800, debris: 0.9, length: 2.3 },
  field: { weight: 1.4, crack: 1, roar: 4400, debris: 1, length: 2.8 },
  heavy: { weight: 2, crack: 1, roar: 3600, debris: 1.3, length: 3.6 },
  gas: { weight: 0.45, crack: 0.3, roar: 1800, debris: 0.15, length: 1.8, hiss: 1 },
} satisfies Record<string, BlastVoice>;
export type BlastKey = keyof typeof blastVoices;

export function impactKind(material: ImpactMaterial): ImpactKind {
  switch (material) {
    case "earth":
      return "earth";
    case "mud":
      return "mud";
    case "sand":
      return "sand";
    case "chalk":
      return "chalk";
    case "wood":
      return "wood";
    case "leaf":
      return "leaf";
    case "sandbag":
      return "sandbag";
    case "cloth":
      return "flesh";
    case "metal":
      return "metal";
    case "water":
      return "water";
    default:
      return "stone";
  }
}

// How many takes of each sound are kept: more where repetition would show.
export const takes: Record<Range, number> = { near: 4, mid: 3, far: 2 };

// Where a shot is heard from decides which range's take is played.
export const rangeOf = (distance: number): Range => (distance < 28 ? "near" : distance < 150 ? "mid" : "far");

// The space a battlefield is heard in: open country with echoes off distant
// tree lines, Verdun's standing woods, Gallipoli's gullies throwing reports
// back from wall to wall, the empty sky round an airship, a fort's yard.
export function mapSpace(map: { id: string; woodland?: unknown; sky?: unknown; fort?: unknown }): Space {
  if (map.sky) return "sky";
  if (map.fort) return "yard";
  if (mapTraits(map).gully) return "gully";
  if (map.woodland) return "woods";
  return "open";
}

// How shut in a listener is, 0 on open ground to 1 at the bottom of a
// trench or a deep crater: the ground around them standing above their feet.
export function enclosure(map: MapDefinition, at: { x: number; y: number; z: number }) {
  if (map.sky || !map.terrain) return 0;
  const floor = groundHeight(at.x, at.z, map);
  if (at.y > floor + 0.6) return 0;
  let walls = 0;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const rise = groundHeight(at.x + Math.cos(a) * 2.2, at.z + Math.sin(a) * 2.2, map) - floor;
    walls += Math.max(0, Math.min(1, (rise - 0.3) / 1.2));
  }
  return walls / 8;
}
