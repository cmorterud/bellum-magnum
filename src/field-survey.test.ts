import { expect, it } from "vitest";
import { everyField } from "./battlefields";
import { loadRoomBattle } from "./coop/room-battle";
import { isCoopMap } from "./coop/protocol";
import { patchJobs, surveyField } from "./field-survey";
import { withFlagJobs } from "./flag-jobs";
import { fingerprint } from "./kept-pictures";
import { withGunCars } from "./gun-cars";
import { withLayoutPatch } from "./map-layout-patch";
import { terrainPatchKeys } from "./terrain-geometry";

// The store goes by name: a battle finds the ground the website had made only if both say the same of it.
it("surveys a battlefield alike on the website and in the battle", async () => {
  for (const field of everyField) {
    if (!isCoopMap(field.id)) continue;
    void field.width;
    const page = withLayoutPatch(withFlagJobs(withGunCars(field))),
      { map: site, mode } = await loadRoomBattle(field.id, "map");
    if (mode !== "map") continue;
    expect(fingerprint(surveyField(site)), field.id).toBe(fingerprint(surveyField(page)));
    expect(terrainPatchKeys(site), field.id).toEqual(terrainPatchKeys(page));
  }
}, 60_000);

it("cuts the ground into jobs, each patch once and in order", () => {
  const keys = Array.from({ length: 50 }, (_, i) => `${i},0`),
    jobs = patchJobs(keys, () => undefined, true);
  expect(jobs.flatMap((job) => job.keys)).toEqual(keys);
  expect(jobs.every((job) => job.craters.length === job.keys.length && job.keep)).toBe(true);
});
