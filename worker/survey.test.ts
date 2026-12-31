import { describe, expect, it, vi } from "vitest";
import { healthRequest, type HealthEnv } from "./health";
import { answerRules, PlayerAnswers, surveyRequest, type SurveyEnv } from "./survey";
import { surveyLetter } from "./survey-mail";

vi.mock("cloudflare:workers", () => ({
  DurableObject: class {
    constructor(
      public ctx: unknown,
      public env: unknown,
    ) {}
  },
}));

const day = 24 * 60 * 60_000,
  noon = Date.UTC(2026, 11, 30, 12, 34);
const answer = { v: 1 as const, text: "More tanks", map: "verdun", mode: "domination", result: "victory", build: "abc1234" };

type Mail = { to: string; subject: string; text: string };
function object(mail?: (letter: Mail) => void) {
  const kept = new Map<string, unknown>(),
    state = { alarm: null as number | null };
  const storage = {
    get: async (k: string) => structuredClone(kept.get(k)),
    list: async ({ prefix }: { prefix: string }) => new Map([...kept].filter(([k]) => k.startsWith(prefix))),
    put: async (k: string, v: unknown) => void kept.set(k, structuredClone(v)),
    delete: async (k: string) => kept.delete(k),
    getAlarm: async () => state.alarm,
    setAlarm: async (at: number) => void (state.alarm = at),
  };
  const answers = new PlayerAnswers(
    { storage } as never,
    (mail ? { OWNER_EMAIL: "owner@example.com", OWNER_MAIL: { send: async (m: Mail) => mail(m) } } : {}) as never,
  );
  return { answers, kept, state, env: { PLAYER_ANSWERS: { getByName: () => answers } } as unknown as SurveyEnv & HealthEnv };
}

let caller = 0;
const post = (env: SurveyEnv, body: unknown, { origin = "http://localhost:5173", address = `10.0.0.${++caller}` } = {}) =>
  surveyRequest(
    new Request("https://bellummagnum.com/survey", {
      method: "POST",
      headers: { Origin: origin, "CF-Connecting-IP": address },
      body: typeof body === "string" ? body : JSON.stringify(body),
    }),
    env,
  );

describe("answers to the one question", () => {
  it("keeps the words and the battle, and nothing about who wrote them", async () => {
    const { env, kept } = object();
    expect((await post(env, { ...answer, text: "Mail jo@example.org", visit: "0123456789abcdef" }))!.status).toBe(204);
    const [one] = [...kept.values()] as Record<string, unknown>[];
    expect(Object.keys(one).sort()).toEqual(["at", "build", "id", "map", "mode", "result", "text"]);
    expect(one.text).toBe("Mail [email]");
    expect((one.at as number) % 3_600_000).toBe(0);
  });
  it("refuses other sites, floods and nonsense", async () => {
    const { env, kept } = object();
    expect((await post(env, answer, { origin: "https://elsewhere.example" }))!.status).toBe(403);
    expect((await post(env, "{"))!.status).toBe(400);
    expect((await post(env, { ...answer, text: "" }))!.status).toBe(422);
    expect((await post(env, "x".repeat(3000)))!.status).toBe(413);
    expect(kept.size).toBe(0);
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await post(env, answer, { address: "10.9.9.9" }))!.status);
    expect(statuses).toEqual([204, 204, 204, 204, 204, 429]);
    expect((await post({}, answer))!.status).toBe(503);
  });
  it("keeps nothing from our own tests", async () => {
    const { env, kept } = object();
    for (const build of ["dev", "df7b4f2+ · local"]) expect((await post(env, { ...answer, build }))!.status).toBe(204);
    expect(kept.size).toBe(0);
  });
  it("stops at the day's limit without losing an earlier answer", async () => {
    const { answers } = object();
    for (let i = 0; i < answerRules.aDay; i++) expect(await answers.keep({ ...answer, text: `Answer no ${i}` }, noon)).toBe(true);
    expect(await answers.keep(answer, noon)).toBe(false);
    expect((await answers.report(noon)).count).toBe(answerRules.aDay);
    expect(await answers.keep(answer, noon + 2 * day)).toBe(true);
  });
  it("deletes each after three months", async () => {
    const { answers, kept, state } = object();
    await answers.keep(answer, noon);
    await answers.keep({ ...answer, text: "Later" }, noon + 10 * day);
    const first = state.alarm!;
    expect(first).toBeLessThanOrEqual(noon + answerRules.keepMs);
    await answers.ring(first);
    expect([...kept.values()]).toMatchObject([{ text: "Later" }]);
    expect(state.alarm).toBeGreaterThan(first);
    await answers.ring(state.alarm!);
    expect(kept.size).toBe(0);
  });
  it("shows and deletes them only for the owner", async () => {
    const { env, answers, kept } = object();
    await answers.keep(answer);
    const { latest } = await answers.report();
    const ask = (path: string, method: string, allowed: boolean) =>
      healthRequest(new Request(`https://bellummagnum.com${path}`, { method }), env, async () => allowed);
    const forget = `/health/forget-answer?id=${latest[0].id}`;
    expect((await ask(forget, "POST", false))!.status).toBe(403);
    expect((await ask(forget, "GET", true))!.status).toBe(405);
    expect(kept.size).toBe(1);
    const data = (await (await ask("/health/data", "GET", true))!.json()) as { answers: unknown };
    expect(data.answers).toMatchObject({ count: 1, latest: [{ text: "More tanks" }] });
    expect((await ask(forget, "POST", true))!.status).toBe(204);
    expect(kept.size).toBe(0);
  });
  describe("emails", () => {
    const minute = 60_000;
    it("tells the first at once and those that follow a quarter of an hour later", async () => {
      const sent: Mail[] = [],
        { answers, state } = object((m) => sent.push(m));
      await answers.keep(answer, noon);
      expect(state.alarm).toBe(noon);
      await answers.ring(noon);
      expect(sent).toHaveLength(1);
      expect(sent[0].to).toBe("owner@example.com");
      expect(sent[0].text).toContain('"More tanks"\nAfter a battle, Verdun sector, domination, won');
      await answers.keep({ ...answer, text: "Second" }, noon + minute);
      await answers.keep({ ...answer, text: "Third" }, noon + 2 * minute);
      expect(state.alarm).toBe(noon + 15 * minute);
      await answers.ring(state.alarm!);
      expect(sent).toHaveLength(2);
      expect(sent[1].text).toContain("Second");
      expect(sent[1].text).toContain("Third");
      expect(sent[1].text).not.toContain("More tanks");
      // Nothing is left but to delete them in three months.
      expect(state.alarm).toBeGreaterThan(noon + 80 * day);
    });
    it("says so when a message came from the website and not from a battle", () => {
      const { subject, text } = surveyLetter([{ text: "The page is blank", map: "", mode: "website-report", result: "" }]);
      expect(subject).toBe("A player wrote to you");
      expect(text.startsWith('"The page is blank"\nFrom the What\'s new page\n')).toBe(true);
    });
    it("leaves out an answer deleted before its email", async () => {
      const sent: Mail[] = [],
        { answers } = object((m) => sent.push(m));
      await answers.keep(answer, noon);
      await answers.forget((await answers.report(noon)).latest[0].id);
      await answers.ring(noon);
      expect(sent).toHaveLength(0);
    });
    it("tries again when mail is down, and loses no answer", async () => {
      let down = true;
      const sent: Mail[] = [],
        { answers, state } = object((m) => {
          if (down) throw Error("mail is down");
          sent.push(m);
        });
      await answers.keep(answer, noon);
      await answers.ring(noon);
      expect(state.alarm).toBe(noon + 15 * minute);
      expect((await answers.report(noon)).count).toBe(1);
      down = false;
      await answers.ring(state.alarm!);
      expect(sent).toHaveLength(1);
    });
  });
});
