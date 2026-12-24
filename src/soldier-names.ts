import { factionFor } from "./loadouts";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

export const british = {
  initials: "AEJTWCRH",
  surnames: [
    "Smith",
    "Taylor",
    "Wilson",
    "Brown",
    "Davies",
    "Evans",
    "Walker",
    "Wright",
    "Thompson",
    "Green",
    "Roberts",
    "Hall",
    "Clarke",
    "Wood",
    "Hughes",
    "Lewis",
    "Turner",
    "Harris",
    "Jackson",
    "Cooper",
    "Hill",
    "Ward",
    "Morris",
    "Baker",
    "Cook",
  ],
};
export const french = {
  initials: "JPLMECAH",
  surnames: [
    "Martin",
    "Bernard",
    "Thomas",
    "Petit",
    "Robert",
    "Richard",
    "Durand",
    "Dubois",
    "Moreau",
    "Laurent",
    "Simon",
    "Michel",
    "Lefèvre",
    "Leroy",
    "Roux",
    "David",
    "Bertrand",
    "Morel",
    "Fournier",
    "Girard",
    "Bonnet",
    "Dupont",
    "Lambert",
    "Fontaine",
    "Rousseau",
  ],
};
export const german = {
  initials: "FWHOKEGP",
  surnames: [
    "Müller",
    "Schmidt",
    "Schneider",
    "Fischer",
    "Weber",
    "Meyer",
    "Wagner",
    "Becker",
    "Hoffmann",
    "Schulz",
    "Koch",
    "Bauer",
    "Richter",
    "Klein",
    "Wolf",
    "Neumann",
    "Schwarz",
    "Zimmermann",
    "Braun",
    "Krüger",
    "Hofmann",
    "Hartmann",
    "Lange",
    "König",
    "Werner",
  ],
};
// Australians and New Zealanders, with a few names from the Māori Contingent
// that reached Anzac in July 1915.
export const anzac = {
  initials: "JWAHGTCR",
  surnames: [
    "Murphy",
    "Kelly",
    "Ryan",
    "Campbell",
    "Stewart",
    "Macdonald",
    "Robertson",
    "Anderson",
    "Mitchell",
    "Kennedy",
    "Fraser",
    "Sullivan",
    "McKenzie",
    "Walsh",
    "Hunter",
    "Reid",
    "Morrison",
    "Tamihana",
    "O'Brien",
    "Gallagher",
    "Scott",
    "Paewai",
    "Ross",
    "Bell",
    "Rangi",
  ],
};
// Ottoman soldiers had no surnames until 1934; records named a man by his
// father, "Mehmed oğlu Ali": Ali, son of Mehmed.
export const ottoman = {
  fathers: ["Mehmed", "Ahmed", "Hüseyin", "Mustafa", "İbrahim", "Osman", "Halil", "Yusuf"],
  names: [
    "Ali",
    "Hasan",
    "Mehmed",
    "Ahmed",
    "Hüseyin",
    "Mustafa",
    "İsmail",
    "Osman",
    "Süleyman",
    "Halil",
    "Ömer",
    "Yusuf",
    "Salih",
    "Recep",
    "Musa",
    "Ramazan",
    "Abdullah",
    "Hamdi",
    "Kâzım",
    "Rıza",
    "Şükrü",
    "Nuri",
    "Hakkı",
    "Veli",
    "Bekir",
  ],
};
const pools = { british, french, german, anzac, trainingBlue: british, trainingRed: german };

/**
 * A soldier as this page's player reads him: "YOU", and everyone else by his
 * own name. Another person online is "Player 3" until the room has his name.
 */
export function shownName(g: Pick<Game, "map" | "localPlayerId" | "humanPlayerIds">, p: Soldier): string {
  if (p.id === g.localPlayerId) return "YOU";
  return g.humanPlayerIds.includes(p.id) ? (p.name ?? `Player ${p.id + 1}`) : soldierName(p, g.map);
}
/** The name his army's rolls give a soldier, the same on every screen. */
export function soldierName(p: Soldier, map: Game["map"]): string {
  // A man from a player's last battle brings his own (src/section.ts).
  if (p.name) return p.name;
  const faction = p.faction ?? factionFor(map, p.team);
  if (faction === "ottoman") {
    const name = ottoman.names[p.teamIndex % ottoman.names.length];
    const father =
      ottoman.fathers[((p.teamIndex % ottoman.names.length) + Math.floor(p.teamIndex / ottoman.names.length)) % ottoman.fathers.length];
    return `${father === name ? ottoman.fathers[(ottoman.fathers.indexOf(father) + 1) % ottoman.fathers.length] : father} oğlu ${name}`;
  }
  const { initials, surnames } = pools[faction];
  const surname = surnames[p.teamIndex % surnames.length];
  // Stable across respawns. Each pass through the surname list uses different initials.
  const initial = initials[((p.teamIndex % surnames.length) + Math.floor(p.teamIndex / surnames.length)) % initials.length];
  return `${initial}. ${surname}`;
}

const rolls = new Map<string, string[]>();
// Every name an army's rolls can give.
function rollOf(faction: keyof typeof pools | "ottoman") {
  let roll = rolls.get(faction);
  if (!roll) {
    if (faction === "ottoman") roll = ottoman.fathers.flatMap((f) => ottoman.names.filter((n) => n !== f).map((n) => `${f} oğlu ${n}`));
    else {
      const { initials, surnames } = pools[faction];
      roll = [...initials].flatMap((i) => surnames.map((s) => `${i}. ${s}`));
    }
    rolls.set(faction, roll);
  }
  return roll;
}
/** Whether any army's rolls hold this name. */
export const isRollName = (name: string) =>
  (["british", "french", "german", "anzac", "ottoman"] as const).some((faction) => rollOf(faction).includes(name));
/** A name from his own army's rolls that nobody has. */
export function spareName(p: Soldier, map: Game["map"], taken: ReadonlySet<string>): string | undefined {
  return rollOf(p.faction ?? factionFor(map, p.team)).find((name) => !taken.has(name));
}
