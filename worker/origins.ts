// COOP_ORIGIN lists the live site's browser origins, comma-separated
// (scheme and host, no path), so an old address keeps working during a move.
export function originAllowed(list: string, origin: string | null): boolean {
  return (
    origin !== null &&
    list
      .split(",")
      .map((o) => o.trim())
      .filter(Boolean)
      .includes(origin)
  );
}

// The page's origin for a request. Browsers leave out the Origin header on a
// same-origin GET (the game now runs on the Worker's own domain), but always
// mark it with Sec-Fetch-Site, which page scripts cannot set.
export function requestOrigin(request: Request): string | null {
  const origin = request.headers.get("Origin");
  if (origin) return origin;
  return request.headers.get("Sec-Fetch-Site") === "same-origin" ? new URL(request.url).origin : null;
}
