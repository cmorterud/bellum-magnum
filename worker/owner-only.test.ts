import { createHash } from "node:crypto";
import { generateKeyPair, SignJWT } from "jose";
import { expect, it } from "vitest";
import { hasKey, ownerAllowed, signedIn } from "./owner-only";

const page = "https://bellummagnum.com/health";

it("knows the owner by the key in the link", async () => {
  const hash = createHash("sha256").update("the-owners-key").digest("hex");
  const allowed = (query: string) => hasKey(new Request(page + query), hash);
  expect(await allowed("?key=the-owners-key")).toBe(true);
  for (const query of ["", "?key=", "?key=another-key", `?key=${hash}`, `?key=${"x".repeat(5000)}`])
    expect(await allowed(query)).toBe(false);
});

it("lets in only a token Cloudflare Access signed for these pages", async () => {
  const pair = await generateKeyPair("RS256"),
    other = await generateKeyPair("RS256"),
    by = { team: "https://my-team.cloudflareaccess.com", audience: "abc123" };
  const token = (over: { iss?: string; aud?: string; exp?: string; key?: CryptoKey } = {}) =>
    new SignJWT({})
      .setProtectedHeader({ alg: "RS256" })
      .setIssuer(over.iss ?? by.team)
      .setAudience(over.aud ?? by.audience)
      .setExpirationTime(over.exp ?? "1h")
      .sign(over.key ?? pair.privateKey);
  const request = (jwt?: string) => new Request(page, jwt ? { headers: { "Cf-Access-Jwt-Assertion": jwt } } : {});
  const allowed = (jwt?: string) => signedIn(request(jwt), by, () => async () => pair.publicKey);
  expect(await allowed(await token())).toBe(true);
  expect(await allowed()).toBe(false);
  expect(await allowed("nonsense")).toBe(false);
  expect(await allowed(await token({ iss: "https://their-team.cloudflareaccess.com" }))).toBe(false);
  expect(await allowed(await token({ aud: "another-app" }))).toBe(false);
  expect(await allowed(await token({ exp: "-1h" }))).toBe(false);
  expect(await allowed(await token({ key: other.privateKey }))).toBe(false);
  // Before it is switched on, and for a token that isn't ours, nobody gets in.
  expect(await signedIn(request(await token()), null)).toBe(false);
  expect(await ownerAllowed(request(await token()))).toBe(false);
});
