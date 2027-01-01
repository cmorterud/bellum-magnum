// Where a player and his battle's server roughly are, for the owner's health
// page (worker/health-report.ts): a far server is what a high ping comes from.

// A country, and no closer, but for the two whose width alone makes a ping:
// "US east". Degrees of longitude where the middle and the east begin.
const wide: Record<string, [number, number]> = { US: [-104, -87], CA: [-104, -87] };

/** What is kept of where a request came from: never a city, an address or coordinates. */
export function playerArea(cf: unknown): string {
  const { country, longitude } = (cf ?? {}) as { country?: unknown; longitude?: unknown };
  // XX is Cloudflare's "unknown".
  if (typeof country !== "string" || !/^[A-Z]{2}$/.test(country) || country === "XX") return "";
  const parts = wide[country],
    east = parseFloat(String(longitude));
  if (!parts || !Number.isFinite(east)) return country;
  return `${country} ${east < parts[0] ? "west" : east < parts[1] ? "middle" : "east"}`;
}

const countries = new Intl.DisplayNames(["en"], { type: "region" });
const countryName = (code: string) => {
  try {
    return countries.of(code) ?? code;
  } catch {
    return code;
  }
};
/** "US east" as "United States, east". */
export function areaName(area = ""): string {
  const [country, part] = area.split(" ");
  return country ? countryName(country) + (part ? `, ${part}` : "") : "";
}

// Cloudflare names a data centre by its nearest airport. One that isn't here shows its code and country.
const cities: Record<string, string> = Object.fromEntries(
  `AKL Auckland|AMS Amsterdam|ARN Stockholm|ATL Atlanta|BKK Bangkok|BOG Bogotá|BOM Mumbai|BOS Boston|BRU Brussels|CDG Paris|CPH Copenhagen|DEL Delhi|DEN Denver|DFW Dallas|DTW Detroit|DUB Dublin|DUS Düsseldorf|EWR Newark|EZE Buenos Aires|FRA Frankfurt|GRU São Paulo|HAM Hamburg|HEL Helsinki|HKG Hong Kong|IAD Washington|IAH Houston|ICN Seoul|JNB Johannesburg|KIX Osaka|LAX Los Angeles|LHR London|LIS Lisbon|MAD Madrid|MAN Manchester|MEL Melbourne|MIA Miami|MRS Marseille|MSP Minneapolis|MUC Munich|MXP Milan|NRT Tokyo|ORD Chicago|OSL Oslo|OTP Bucharest|PDX Portland|PHL Philadelphia|PHX Phoenix|PRG Prague|QRO Querétaro|SCL Santiago|SEA Seattle|SIN Singapore|SJC San Jose|SLC Salt Lake City|SMF Sacramento|SOF Sofia|SYD Sydney|TPE Taipei|VIE Vienna|WAW Warsaw|YUL Montreal|YVR Vancouver|YYC Calgary|YYZ Toronto|ZRH Zurich`
    .split("|")
    .map((line) => [line.slice(0, 3), line.slice(4)]),
);
/** "ord06 US" as "Chicago (ORD)". */
export function serverName(server = ""): string {
  const [location, country] = server.split(" "),
    code = location.slice(0, 3).toUpperCase();
  return !code ? "" : cities[code] ? `${cities[code]} (${code})` : code + (country ? `, ${countryName(country)}` : "");
}
