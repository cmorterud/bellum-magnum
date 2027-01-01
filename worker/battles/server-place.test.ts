import { expect, it } from "vitest";
import { entryHeader, playerEntry } from "../battle-place";
import { serverPlaces } from "../health-report";
import { cameIn, looked, serverLine, serverPlace, whereaboutsPoint, type Whereabouts } from "./server-place";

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

it("tells the players' pages where the server runs, when it knows", () => {
  expect(serverLine({ CLOUDFLARE_LOCATION: "ord06", CLOUDFLARE_COUNTRY_A2: "US" })).toBe("ord06 US");
  expect(serverLine({ CLOUDFLARE_LOCATION: "ord06" })).toBe("ord06");
  for (const none of [{}, { CLOUDFLARE_LOCATION: "", CLOUDFLARE_COUNTRY_A2: "US" }, { CLOUDFLARE_LOCATION: "local test" }])
    expect(serverLine(none)).toBeUndefined();
});

it("shows the owner where each battle ran", () => {
  const line = whereaboutsPoint("r", {
    ...looked({ entries: ["DTW"], tried: ["ord 9+1 ms"] }, { map: "trenches", pings: [31], server }),
    object: "ORD",
  }).blobs![3] as string;
  expect(
    serverPlaces([
      { at: 1, map: "trenches", line },
      { at: 2, map: "trenches", line: "cut sho" },
    ]),
  ).toEqual([{ at: 1, map: "trenches", server: "ord", object: "ORD", entries: ["DTW"], pings: [31], tried: ["ord 9+1 ms"] }]);
});

it("keeps no more than a full battle's arrivals", () => {
  let seen: Whereabouts = {};
  for (let i = 0; i < 100; i++) seen = cameIn(seen, "DTW");
  expect(seen.entries).toHaveLength(32);
});

it("takes the way a player came in from Cloudflare alone", () => {
  const forged = new Request("https://x/coop/r", { headers: { [entryHeader]: "LHR" } });
  expect(playerEntry(forged).headers.get(entryHeader)).toBeNull();
  expect(playerEntry(Object.assign(forged, { cf: { colo: "DTW" } })).headers.get(entryHeader)).toBe("DTW");
});
