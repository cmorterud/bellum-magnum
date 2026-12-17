import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readClientMessage } from "./protocol";

const resume = "0123abcd-0123-4567-89ab-0123456789ab";
const join = (extra: object) =>
  readClientMessage(JSON.stringify({ type: "join", version: 1, mapRevision: "r", kit: "rifleman", setup: { map: "verdun" }, ...extra }));

describe("a co-op room that restarts mid-battle", () => {
  it("knows a resuming player was fighting, so it starts a fresh round for them", () => {
    expect(join({ resume, playing: true })).toMatchObject({ type: "join", resume, playing: true });
    // Only a resume can say so, and only with a plain true.
    expect(join({ playing: true })).not.toHaveProperty("playing");
    expect(join({ resume, playing: "yes" })).not.toHaveProperty("playing");
  });

  it("isn't reset by a deploy while a round runs", () => {
    // A ticking room never hibernates, so Cloudflare's default (deferred, 300 s)
    // reset every live room five minutes after each production deploy.
    const config = readFileSync(new URL("../../worker/wrangler.jsonc", import.meta.url), "utf8")
      .split("\n")
      .map((line) => line.replace(/^\s*\/\/.*$/, ""))
      .join("\n");
    const strategy = JSON.parse(config).durable_objects.code_update_strategy;
    expect(strategy).toEqual({ mode: "deferred", max_delay: 86400 });
    // A separate `wrangler secret put` is a second deployment with the default strategy.
    expect(readFileSync(new URL("../../.github/workflows/ci.yml", import.meta.url), "utf8")).not.toMatch(/wrangler secret put/);
  });
});
