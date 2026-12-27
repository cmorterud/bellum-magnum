// The player's own name: one number (the seed), kept in the service record,
// that each army writes in its own way. The same man is Pte. J. Smith in a
// British battalion, Musketier J. Schmidt in a German regiment and Soldat
// J. Lefèvre with the French: the surnames below are rows of the same trade
// or meaning in each language, so a name keeps its sense across fronts.
//
// Players choose from generated names and never type one, so nothing anyone
// else sees is free text and there is nothing to moderate.
import { factionFor, type FactionId } from "./loadouts";
import { newNameSeed } from "./name-seed";
import { anzac, british, french, german, ottoman } from "./soldier-names";
import type { Soldier } from "./sim-types";
import type { Game } from "./simulation";

export { isNameSeed, newNameSeed } from "./name-seed";

// [English, German, French]. Ordinary surnames of each country, matched by
// meaning (Miller, Müller, Meunier) or, where no common match exists, by sound.
export const surnameRows: readonly (readonly [string, string, string])[] = [
  ["Smith", "Schmidt", "Lefèvre"],
  ["Miller", "Müller", "Meunier"],
  ["Baker", "Becker", "Boulanger"],
  ["Taylor", "Schneider", "Tailleur"],
  ["Fisher", "Fischer", "Pêcheur"],
  ["Carpenter", "Zimmermann", "Charpentier"],
  ["Cooper", "Böttcher", "Tonnelier"],
  ["Weaver", "Weber", "Tisserand"],
  ["Hunter", "Jäger", "Chasseur"],
  ["Shepherd", "Schäfer", "Berger"],
  ["Wainwright", "Wagner", "Charron"],
  ["Turner", "Dreher", "Tourneur"],
  ["Butcher", "Metzger", "Boucher"],
  ["Mason", "Steinmetz", "Maçon"],
  ["Cook", "Koch", "Cuisinier"],
  ["Young", "Jung", "Lejeune"],
  ["King", "König", "Leroy"],
  ["Brown", "Braun", "Lebrun"],
  ["White", "Weiss", "Leblanc"],
  ["Black", "Schwarz", "Lenoir"],
  ["Little", "Klein", "Petit"],
  ["Long", "Lang", "Lelong"],
  ["Newman", "Neumann", "Neuville"],
  ["Fox", "Fuchs", "Renard"],
  ["Bird", "Vogel", "Loiseau"],
  ["Hill", "Berg", "Dumont"],
  ["Field", "Feld", "Deschamps"],
  ["Forster", "Förster", "Forestier"],
  ["Bishop", "Bischof", "Lévêque"],
  ["Granger", "Bauer", "Grange"],
  ["Hartley", "Hartmann", "Hardy"],
  ["Wolfe", "Wolf", "Leloup"],
];

const rows = surnameRows.length;
// The parts of a seed: which surname row, which initial, which number.
const row = (seed: number) => seed % rows;
const initialIndex = (seed: number) => Math.floor(seed / rows) % 8;
const numberPart = (seed: number) => Math.floor(seed / (rows * 8)) % 49000;

const language = (faction: FactionId): 0 | 1 | 2 => (faction === "german" || faction === "trainingRed" ? 1 : faction === "french" ? 2 : 0);
const initials = (faction: FactionId) =>
  (faction === "french" ? french : faction === "german" || faction === "trainingRed" ? german : faction === "anzac" ? anzac : british)
    .initials;

export interface PlayerName {
  name: string;
  // British and Dominion soldiers were known by a regimental number.
  number?: string;
}

/** The player's name as this army writes it. */
export function playerName(seed: number, faction: FactionId): PlayerName {
  if (faction === "ottoman") {
    // No surnames until 1934: "Mehmed oğlu Ali", Ali son of Mehmed.
    const own = ottoman.names[row(seed) % ottoman.names.length];
    const fathers = ottoman.fathers.filter((f) => f !== own);
    return { name: `${fathers[initialIndex(seed) % fathers.length]} oğlu ${own}` };
  }
  const name = `${initials(faction)[initialIndex(seed)]}. ${surnameRows[row(seed)][language(faction)]}`;
  const numbered = faction === "british" || faction === "anzac" || faction === "trainingBlue";
  return numbered ? { name, number: String(1000 + numberPart(seed)) } : { name };
}

/** As much of the seed as the name itself needs: what a page tells an online room, without the regimental number. */
export const nameOnly = (seed: number) => seed % (rows * 8);

/** Added to a seed, the same surname with the next initial. */
export const sameNameStep = rows;

/**
 * Writes an online player's name on his soldier, where every screen reads it.
 * The names are few, so if another person here has the same one he takes his
 * next initial.
 */
export function takeName(g: Pick<Game, "map" | "players" | "humanPlayerIds">, p: Soldier, seed: number) {
  const faction = p.faction ?? factionFor(g.map, p.team);
  const taken = new Set(g.humanPlayerIds.filter((id) => id !== p.id).map((id) => g.players[id]?.name));
  for (let i = 0; i < 8; i++) {
    const { name } = playerName(seed + i * rows, faction);
    if (taken.has(name)) continue;
    p.name = name;
    return;
  }
}

/** One line: "4127 J. Hartley", or the name alone where the army used no number. */
export const playerNameLine = (seed: number, faction: FactionId) => {
  const n = playerName(seed, faction);
  return n.number ? `${n.number} ${n.name}` : n.name;
};

/**
 * Names to choose from: `count` seeds whose names, as this army writes them,
 * never share a surname (or, for Ottoman soldiers, a given name).
 */
export function nameChoices(count = 5, faction: FactionId = "british", random?: () => number): number[] {
  const seen = new Set<string>(),
    out: number[] = [];
  for (let tries = 0; out.length < count && tries < 400; tries++) {
    const seed = newNameSeed(random);
    const key = playerName(seed, faction).name.split(" ").at(-1)!;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(seed);
  }
  return out;
}

/** The name on the Training Grounds board: the depot's (British) form, "J. Hartley 4127". */
export function boardName(seed: number) {
  const n = playerName(seed, "trainingBlue");
  return n.number ? `${n.name} ${n.number}` : n.name;
}
