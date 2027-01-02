import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { everyField } from "../battlefields";
import { battleModes } from "../battle-modes";
import { resolveTeamSize } from "../combat-rules";
import { battleRotation, coopMapIds, coopMaxTeamSize, coopSquadSeats, roomSeats } from "../coop/protocol";
import { ctfOnly } from "../ctf";
import { gasMap } from "../gas";
import { issuedKits } from "../issued-kits";
import { factionFor, kitFor } from "../loadouts";
import { battlefieldModeNames } from "../fronts-map";
import { missionBriefs } from "../missions/brief";
import { missionOf } from "../missions/scripts";
import { hordeForEverybody } from "../horde/offered";
import { mapTraits } from "../map-traits";
import { mapCard } from "../maps/cards";
import { supportsTanks } from "../tanks";
import { supportsRain } from "../weather";
import { kitDetail } from "../loadout-picker";
import {
  asKitMap,
  coopLargest,
  fieldInfo,
  fields,
  hasRain,
  hasTanks,
  kitNames,
  missions,
  publicRotation,
  publicSeats,
  sizeIn,
  squadPlaces,
  type ModeId,
} from "./catalogue";

const real = (id: string) => everyField.find((m) => m.id === id)!;
describe("the website's battlefields", () => {
  it("offers every battlefield but the training camp, each under its own name", () => {
    expect(fields.map((f) => f.id).sort()).toEqual(
      everyField
        .filter((m) => !mapTraits(m).practice && !mapCard(m.id)?.phone && (hordeForEverybody || !mapTraits(m).horde))
        .map((m) => m.id)
        .sort(),
    );
    for (const f of fields) expect(f.name, f.id).toBe(real(f.id).name);
  });

  it("offers the modes and sides each battlefield plays", () => {
    for (const f of fields) {
      const map = real(f.id);
      expect(
        f.modes.map((m) => m.id),
        f.id,
      ).toEqual(battleModes(map).map((m) => m.id));
      expect(f.attacker, f.id).toBe(map.offensive?.attacker);
      expect(
        f.modes.map((m) => m.name),
        f.id,
      ).toEqual(battlefieldModeNames[f.id]);
      if (ctfOnly(map)) expect(f.modes[0].name).toBe("Capture the flag");
      expect(fieldInfo(f).description, f.id).toBeTruthy();
    }
  });

  it("offers sizes the battle really fights at, its own among them", () => {
    for (const f of fields) {
      const map = real(f.id);
      expect(f.size, f.id).toBe(resolveTeamSize(map));
      expect(f.sizes, f.id).toContain(f.size);
      // Hold the Line and the missions set their own.
      for (const mode of battleModes(map))
        if (!mode.map.hold && !mode.map.mission) expect(sizeIn(f, mode.id as ModeId), `${f.id} ${mode.id}`).toBe(resolveTeamSize(mode.map));
      for (const size of f.sizes) expect(resolveTeamSize(map, size), `${f.id} ${size}`).toBe(size);
    }
  });

  it("issues the same kits, strikes, tanks and rain as the battle", () => {
    for (const f of fields) {
      const map = real(f.id),
        stand = asKitMap(f);
      for (const side of ["blue", "red"] as const)
        expect(issuedKits(stand, factionFor(f, side)), `${f.id} ${side}`).toEqual(issuedKits(map, factionFor(map, side)));
      expect(kitFor(stand), f.id).toEqual(kitFor(map));
      expect(gasMap(stand), f.id).toBe(gasMap(map));
      expect(f.artillery !== false, f.id).toBe(map.artillery !== false);
      expect(hasTanks(f), f.id).toBe(supportsTanks(map));
      expect(hasRain(f), f.id).toBe(supportsRain(map));
    }
  });

  it("names the kits as the kit screen does", () => {
    for (const [id, { name, tagline }] of Object.entries(kitNames)) {
      const kit = kitDetail(real("trenches"), id as keyof typeof kitNames);
      expect([kit.name, kit.tagline]).toEqual([name, tagline]);
    }
  });

  it("shows every mission, each with a picture", () => {
    expect(missions.map((m) => m.id).sort()).toEqual(Object.keys(missionBriefs).sort());
    for (const { id, field } of missions) {
      expect(missionOf(real(field.id))).toBe(id);
      expect(existsSync(new URL(`../../public/previews/mission-${id}.jpg`, import.meta.url)), id).toBe(true);
      expect(existsSync(new URL(`../../public/covers/mission-${id}.webp`, import.meta.url)), id).toBe(true);
    }
  });

  it("tells co-op and public battles as the server runs them", () => {
    for (const f of fields) expect(coopMapIds, f.id).toContain(f.id);
    expect(coopLargest).toBe(coopMaxTeamSize);
    expect(publicRotation).toEqual(battleRotation);
    expect(publicSeats).toBe(roomSeats({ public: true }, 64));
    expect(squadPlaces).toBe(coopSquadSeats);
  });
});
