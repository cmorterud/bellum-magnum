import { mapCards } from "../src/maps/cards";
import { surveyQuestion } from "../src/survey";
import type { JoinMailEnv } from "./join-mail";
import type { KeptAnswer } from "./survey";

// Emails players' answers (worker/survey.ts) to the owner, from the sender of
// the error emails. Plain text only: these are a stranger's own words.
export type SurveyMailEnv = JoinMailEnv;
export const surveyMailEveryMs = 15 * 60_000;
/** Told in full in one email; the page has the rest. */
export const mostInAMail = 30;

/** What the "What's new" page sends has no battle, only this for its mode. */
export const websiteReport = "website-report";
const results: Record<string, string> = { victory: "won", defeat: "lost", draw: "drawn" };
export function surveyLetter(answers: Pick<KeptAnswer, "text" | "map" | "mode" | "result">[]): { subject: string; text: string } {
  const told = answers.slice(0, mostInAMail),
    more = answers.length - told.length;
  const lines = told.map(({ text, map, mode, result }) => {
    const where =
      mode === websiteReport
        ? ["From the What's new page"]
        : ["After a battle", mapCards.find((card) => card.id === map)?.name ?? map, mode, results[result] ?? result];
    return `"${text}"\n${where.filter(Boolean).join(", ")}`;
  });
  return {
    subject: answers.length === 1 ? "A player wrote to you" : `${answers.length} messages from players`,
    text:
      `${answers.some((a) => a.mode !== websiteReport) ? `After a battle the game asks: ${surveyQuestion}\n\n` : ""}${lines.join("\n\n")}\n\n${more ? `And ${more} more on your health page.\n\n` : ""}` +
      `To delete one, open your health page, under "What players say". You get at most one of these every 15 minutes.`,
  };
}
