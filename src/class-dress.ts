// What tells the classes apart from across a field, before anybody's gun does:
// each has a cut and a dye of cloak and a tunic front of his own, over his
// army's sleeves, trousers, armband and cloak patch, which still say whose he
// is. The rifleman wears his army's own. The kit that gives each his outline
// is in src/class-kit-look.ts. Render-only.
import { soldierClassIds, type SoldierClass } from "./soldier-classes";

export interface ClassDress {
  /** The cloak's dye, in place of the army's. Never near own-side blue or enemy red. */
  cloak?: string;
  /** The hem's drop as a share of the army's, and how wide it hangs. */
  length: number;
  width: number;
  /** Dyed in blotches, as a man who hides wears it, or with fleece over the collar and shoulders. */
  finish?: "blotched" | "fleece";
  /** The front of the tunic: a jerkin, a smock, an apron. */
  chest?: string;
  leather?: boolean;
}

export const classDress: Record<SoldierClass, ClassDress> = {
  rifleman: { length: 1, width: 1 },
  // Cut to the elbow, and dark: nothing to catch on wire.
  assault: { cloak: "#40352a", length: 0.46, width: 0.9, chest: "#54473a" },
  // Sacking, down to his boots.
  sniper: { cloak: "#8c8460", length: 1.12, width: 1.1, finish: "blotched", chest: "#7f7752" },
  // Heavy leather under a fleece collar.
  gunner: { cloak: "#63401f", length: 0.8, width: 1.14, finish: "fleece", chest: "#6e4826", leather: true },
  // Clean linen, the palest thing on the field.
  medic: { cloak: "#cdc4ae", length: 0.86, width: 1, chest: "#cbc2ac" },
  // A short yellow oilskin.
  sapper: { cloak: "#c1902f", length: 0.64, width: 1.02, chest: "#967838" },
  // Narrow and nearly black, collar to ankle: a man of the night. In an enemy's coat he shows none of it (src/spy.ts).
  spy: { cloak: "#24262b", length: 1.08, width: 0.8, chest: "#2f3136" },
};
/** How the shader knows a finish; 0 is the army's own cloak. */
export const cloakFinish = (d: ClassDress) => (!d.cloak ? 0 : d.finish === "blotched" ? 2 : d.finish === "fleece" ? 3 : 1);
export const classIndex = (cls: SoldierClass) => soldierClassIds.indexOf(cls);
