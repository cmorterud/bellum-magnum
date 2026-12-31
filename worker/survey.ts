import { DurableObject } from "cloudflare:workers";
import { callerAddress, overLimit } from "./limits";
import { originAllowed, requestOrigin } from "./origins";
import { surveyLetter, surveyMailEveryMs, type SurveyMailEnv } from "./survey-mail";
import { cleanAnswer, maxSurveyBytes, type SurveyAnswer, surveyPath, surveyProblem } from "../src/survey";
import { isTestRun } from "../src/test-run";
import { RateLimit } from "../src/war-tally";

// POST /survey: what a player typed after a battle (src/survey.ts), kept three
// months in one Durable Object, where the owner can delete one: Analytics
// Engine, which holds the other reports, can't. Read on /health, and emailed
// to the owner (worker/survey-mail.ts).
export interface SurveyEnv extends SurveyMailEnv {
  PLAYER_ANSWERS?: DurableObjectNamespace<PlayerAnswers>;
  // Shared with the visits, under a key of its own; missing in unit tests.
  VISITS_LIMIT?: globalThis.RateLimit;
  COOP_ORIGIN?: string;
}
const localOrigins = new Set(["http://127.0.0.1:5173", "http://localhost:5173", "http://127.0.0.1:4173", "http://localhost:4173"]);
// A browser answers once; a household or a school behind one address fits.
const perAddress = new RateLimit(5, 10 * 60_000);
const day = 24 * 60 * 60_000;
export const answerRules = {
  keepMs: 90 * day,
  /** Anyone can send made-up answers: a flood stops here and pushes no earlier one out. */
  aDay: 100,
  most: 2_000,
  /** The latest, as the page shows them. */
  shown: 100,
};

/** Handles /survey; returns null for any other path. */
export async function surveyRequest(request: Request, env: SurveyEnv): Promise<Response | null> {
  if (new URL(request.url).pathname !== surveyPath) return null;
  const origin = requestOrigin(request) ?? "";
  if (!(env.COOP_ORIGIN ? originAllowed(env.COOP_ORIGIN, origin) : localOrigins.has(origin)))
    return new Response("Origin not allowed", { status: 403 });
  const headers = { "Access-Control-Allow-Origin": origin, Vary: "Origin" };
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405, headers });
  if (Number(request.headers.get("Content-Length") ?? 0) > maxSurveyBytes) return new Response("Too large", { status: 413, headers });
  const address = callerAddress(request);
  if (!perAddress.take(address, Date.now()) || (await overLimit(env.VISITS_LIMIT, `survey:${address}`)))
    return new Response("Too many answers", { status: 429, headers });
  const body = await request.text();
  if (body.length > maxSurveyBytes) return new Response("Too large", { status: 413, headers });
  let answer: unknown;
  try {
    answer = JSON.parse(body);
  } catch {
    return new Response("Not JSON", { status: 400, headers });
  }
  const problem = surveyProblem(answer);
  if (problem) return new Response(problem, { status: 422, headers });
  // Our own tests get a yes and leave nothing.
  if (isTestRun(request.headers.get("User-Agent") ?? "", (answer as SurveyAnswer).build))
    return new Response(null, { status: 204, headers });
  try {
    if (!(await env.PLAYER_ANSWERS!.getByName("answers").keep(answer as SurveyAnswer)))
      return new Response("Enough answers for today", { status: 429, headers });
  } catch {
    return new Response("Not kept", { status: 503, headers });
  }
  return new Response(null, { status: 204, headers });
}

export interface KeptAnswer extends Omit<SurveyAnswer, "v"> {
  id: string;
  /** To the hour, so that it can't be matched with a visit by its time. */
  at: number;
}
const hour = 60 * 60_000;

export class PlayerAnswers extends DurableObject<SurveyEnv> {
  private async all(now: number): Promise<KeptAnswer[]> {
    const kept = [...(await this.ctx.storage.list<KeptAnswer>({ prefix: "answer " })).values()];
    return kept.filter((a) => a.at > now - answerRules.keepMs);
  }

  /** False when there are enough. */
  async keep({ text, map, mode, result, build }: SurveyAnswer, now = Date.now()): Promise<boolean> {
    const all = await this.all(now);
    if (all.length >= answerRules.most || all.filter((a) => a.at > now - day).length >= answerRules.aDay) return false;
    const id = crypto.randomUUID();
    const answer: KeptAnswer = { id, at: Math.floor(now / hour) * hour, text: cleanAnswer(text), map, mode, result, build };
    await this.ctx.storage.put(`answer ${id}`, answer);
    // From the alarm, so that nobody's page waits for an email.
    if (this.mails) await this.ctx.storage.put("unsent", [...(await this.unsent()), id]);
    await this.wake(now);
    return true;
  }
  private get mails() {
    return !!this.env.OWNER_MAIL && !!this.env.OWNER_EMAIL?.trim();
  }
  private unsent = async () => (await this.ctx.storage.get<string[]>("unsent")) ?? [];

  async report(now = Date.now()): Promise<{ count: number; latest: KeptAnswer[] }> {
    const all = await this.all(now);
    return { count: all.length, latest: all.sort((a, b) => b.at - a.at).slice(0, answerRules.shown) };
  }

  async forget(id: string): Promise<void> {
    await this.ctx.storage.delete(`answer ${id}`);
  }

  async alarm(): Promise<void> {
    await this.ring(Date.now());
  }
  /** Emails the new ones, deletes what is three months old, and sets the alarm for whichever comes next. */
  async ring(now: number): Promise<void> {
    if ((await this.mailDue()) <= now) await this.tell(now);
    const kept = [...(await this.ctx.storage.list<KeptAnswer>({ prefix: "answer " })).values()];
    for (const a of kept) if (a.at <= now - answerRules.keepMs) await this.forget(a.id);
    await this.wake(now);
  }

  private async mailDue(): Promise<number> {
    if (!this.mails || !(await this.unsent()).length) return Infinity;
    return ((await this.ctx.storage.get<number>("mailed")) ?? 0) + surveyMailEveryMs;
  }
  private async wake(now: number) {
    const oldest = Math.min(...(await this.all(now)).map((a) => a.at)),
      at = Math.max(now, Math.min(await this.mailDue(), oldest + answerRules.keepMs));
    if (at < Infinity) await this.ctx.storage.setAlarm(at);
  }

  private async tell(now: number) {
    // Kept first: an email that fails is tried again in a quarter of an hour, not at once.
    await this.ctx.storage.put("mailed", now);
    const ids = await this.unsent(),
      // One the owner has deleted meanwhile is not sent.
      answers = (await this.all(now)).filter((a) => ids.includes(a.id));
    try {
      if (answers.length)
        await this.env.OWNER_MAIL!.send({
          ...{ from: { email: "alerts@bellummagnum.com", name: "Bellum Magnum" }, to: this.env.OWNER_EMAIL!.trim() },
          ...surveyLetter(answers),
        });
      // One may have come in while it was on its way.
      await this.ctx.storage.put(
        "unsent",
        (await this.unsent()).filter((id) => !ids.includes(id)),
      );
    } catch (error) {
      // The code only: the message may name the address.
      console.warn("Survey email not sent", (error as { code?: unknown } | null)?.code ?? "");
    }
  }
}
