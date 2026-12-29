import { expect, it } from "vitest";
import { entryHeader, playerAddress } from "../battle-place";
import { cameIn, looked, serverPlace, whereaboutsPoint, type Whereabouts } from "./server-place";

const server = serverPlace({ CLOUDFLARE_LOCATION: "ord", CLOUDFLARE_REGION: "ENAM", CLOUDFLARE_COUNTRY_A2: "US" });

it("remembers where the server ran, who it was started for and the last round trips measured", () => {
  let seen: Whereabouts = {};
  for (const entry of ["DTW", "EWR"]) seen = cameIn(seen, entry);
  seen = looked(seen, { used: true, map: "trenches", pings: [31, null, 44], server });
  // Everybody has gone by the last look.
  seen = looked(seen, { used: false, map: null, pings: [null, null], server });
  const point = whereaboutsPoint("0123456789abcdef0123", seen);
  expect(point.indexes).toEqual(["0123456789abcdef"]);
  expect(point.blobs?.slice(0, 2)).toEqual(["server", "trenches"]);
  expect(JSON.parse(point.blobs?.[3] as string)).toEqual({ server, entries: ["DTW", "EWR"], pings: [31, 44] });
});

it("keeps no more than a full battle's arrivals", () => {
  let seen: Whereabouts = {};
  for (let i = 0; i < 100; i++) seen = cameIn(seen, "DTW");
  expect(seen.entries).toHaveLength(32);
});

it("takes the way a player came in from Cloudflare alone", () => {
  const forged = new Request("https://x/coop/r", { headers: { [entryHeader]: "LHR" } });
  expect(playerAddress(forged).headers.get(entryHeader)).toBeNull();
  expect(playerAddress(Object.assign(forged, { cf: { colo: "DTW" } })).headers.get(entryHeader)).toBe("DTW");
});
