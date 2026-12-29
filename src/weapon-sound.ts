import { weaponDesign } from "./weapon-design";
const designFor = (id?: string) =>
  (["serviceRifle", "machineGun", "pistol", "shotgun", "smg", "rifle"] as const)
    .map((weapon) => weaponDesign({ weapon, weaponId: id }))
    .find(Boolean);
// Mounted guns have no handheld design: the Vickers barks, the MG 08 is the
// deepest, and the Hotchkiss's slower air-cooled action sounds sharper.
const mountedPitch: Record<string, number> = {
  Vickers: 0.96,
  "Maxim .303": 0.93,
  "MG 08": 0.84,
  "Maxim M1909": 0.88,
  "Hotchkiss M1914": 1.1,
};
export const shotVoice = (id?: string) => mountedPitch[id ?? ""] ?? designFor(id)?.soundPitch ?? 1;
export function mechanicalVoice(kind: string, action?: string, id?: string) {
  const pitch = shotVoice(id);
  const spec =
    action === "holster"
      ? [0.18, 650, 0.8, 0.65]
      : action === "draw"
        ? [0.16, 1200, 1, 0.8]
        : action === "magazineOut"
          ? [0.11, 1500, 0.9, 0.85]
          : action === "magazineIn"
            ? [0.12, 2700, 1.1, 1]
            : action === "cylinderOpen"
              ? [0.14, 1100, 0.85, 1]
              : action === "cylinderClose"
                ? [0.1, 1900, 0.9, 1]
                : action === "rack"
                  ? [0.16, 2300, 0.85, 1]
                  : action === "cartridges"
                    ? [0.17, 3600, 1.2, 0.8]
                    : action === "seat"
                      ? [0.07, 3200, 1.15, 0.8]
                      : action === "strip"
                        ? [0.2, 3900, 1.25, 0.75]
                        : action === "clipEject"
                          ? [0.06, 5200, 1.4, 0.55]
                          : action === "enbloc"
                            ? [0.13, 1700, 0.9, 1]
                            : action === "cartridge"
                              ? [0.12, 2400, 0.8, 0.9]
                              : kind === "clip"
                                ? [0.16, 2800, 1.1, 1]
                                : [0.09, 1800, 0.95, 1];
  return { length: spec[0], frequency: spec[1] * pitch, rate: spec[2] * pitch, volume: spec[3] };
}
