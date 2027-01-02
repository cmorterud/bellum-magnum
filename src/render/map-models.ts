// Models that only some battlefields use, fetched before one that has them is
// built (src/main.ts), so nobody else downloads them.
import { soldierClothes } from "../blender-soldier";
import type { MapDefinition } from "../map";
import { mapTraits } from "../map-traits";
import { handsInTime } from "./held-models";
import { loadYardKit } from "./yard-kits";

type RideKit = typeof import("./ride-kit");
let rides: RideKit | undefined;
type AirshipKit = typeof import("./zeppelin");
let airship: AirshipKit | undefined;
type FortKit = typeof import("./fort");
let fort: FortKit | undefined;
type CavalryKit = typeof import("../cavalry/view");
let cavalry: CavalryKit | undefined;
type RaidKit = typeof import("./raid-kit");
let raid: RaidKit | undefined;
type FlightKit = typeof import("../flight/kit");
let flight: FlightKit | undefined;
type GunshipKit = typeof import("./eye-plane");
let gunship: GunshipKit | undefined;
type FleetKit = typeof import("./fleet-view");
let fleet: FleetKit | undefined;
type HordeKit = typeof import("./horde-view");
let horde: HordeKit | undefined;

export async function loadMapModels(map: MapDefinition) {
  void handsInTime();
  const wanted = !!map.motorcycles || !!map.slides || !!map.streams;
  await Promise.all([
    loadYardKit(map),
    soldierClothes(),
    wanted && import("./ride-kit").then((kit) => (rides = kit)),
    map.zeppelin && import("./zeppelin").then((kit) => (airship = kit)),
    // The airship's walkways are clad with the fort's own surfaces.
    (map.fort || map.zeppelin) && import("./fort").then((kit) => (fort = kit)),
    map.power && import("./raid-kit").then((kit) => (raid = kit)),
    mapTraits(map).cavalry && import("../cavalry/view").then((kit) => (cavalry = kit)),
    mapTraits(map).flight && import("../flight/kit").then((kit) => (flight = kit)),
    map.navalGunfire && import("./fleet-view").then((kit) => (fleet = kit)),
    map.mission?.gunship && import("./eye-plane").then((kit) => (gunship = kit)),
    map.horde && import("./horde-view").then((kit) => (horde = kit)),
  ]);
}

/** The patrol car's, motorcycle's and timber slides' models. */
export function rideKit(): RideKit {
  if (!rides) throw Error("loadMapModels comes before the battlefield");
  return rides;
}

/** The Zeppelin's skin, interior, raid and course. */
export function airshipKit(): AirshipKit {
  if (!airship) throw Error("loadMapModels comes before the battlefield");
  return airship;
}

/** Fort Vaux's stone, yard and siege. */
export function fortKit(): FortKit {
  if (!fort) throw Error("loadMapModels comes before the battlefield");
  return fort;
}

/** The horses and riders of a cavalry charge. */
export function cavalryKit(): CavalryKit {
  if (!cavalry) throw Error("loadMapModels comes before the battlefield");
  return cavalry;
}

/** The dugout, the generator and the electric light of a night raid. */
export function raidKit(): RaidKit {
  if (!raid) throw Error("loadMapModels comes before the battlefield");
  return raid;
}

/** The country from the air, the aeroplanes over it and the crew's marks and dials. */
export function flightKit(): FlightKit {
  if (!flight) throw Error("loadMapModels comes before the battlefield");
  return flight;
}

/** The two-seater a gunner rides over the field. */
export function gunshipKit(): GunshipKit {
  if (!gunship) throw Error("loadMapModels comes before the battlefield");
  return gunship;
}

/** The ships offshore and their turrets. */
export function fleetKit(): FleetKit {
  if (!fleet) throw Error("loadMapModels comes before the battlefield");
  return fleet;
}

/** The dead of Last Trench. */
export function hordeKit(): HordeKit {
  if (!horde) throw Error("loadMapModels comes before the battlefield");
  return horde;
}
