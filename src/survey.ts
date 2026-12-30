// The one question after a battle played alone, a pilot: "What would make this
// better?" (src/app/survey-view.ts asks it, worker/survey.ts keeps the
// answers for the owner's private page). Nobody has to answer, it is asked
// after three battles at most, and an answer or "don't ask again" ends it.
// No id of any kind goes with an answer (privacy/index.html says what does).
import { saveKeys, type SaveStore } from "./save-store";

export const surveyPath = "/survey";
export const surveyQuestion = "What would make this better?";
export const longestAnswer = 300;
export const maxSurveyBytes = 2048;
/** After this many battles without an answer it stays away for good. */
export const mostAsks = 3;
const done = "done";

export interface SurveyAnswer {
  v: 1;
  text: string;
  map: string;
  mode: string;
  result: string;
  build: string;
}

type Store = Pick<SaveStore, "available" | "get" | "set">;
const asked = (store: Store) => Number(store.get(saveKeys.survey) ?? 0);
/** Whether to ask after this battle. Never where nothing can be kept: he would be asked after every one. */
export const mayAsk = (store: Store) => store.available && asked(store) < mostAsks;
/** He has the question in front of him. */
export const countAsk = (store: Store) => mayAsk(store) && store.set(saveKeys.survey, String(asked(store) + 1));
export const askNoMore = (store: Store) => store.set(saveKeys.survey, done);

/** One line of plain text, with what could tell who wrote it or lead elsewhere taken out. */
export function cleanAnswer(text: string): string {
  return text
    .replace(/[\p{Cc}\p{Zl}\p{Zp}\s]+/gu, " ")
    .replace(/[\p{Cf}\p{Co}\p{Cs}]/gu, "")
    .replace(/[^\s@]+@[^\s@]+\.[^\s@]+/g, "[email]")
    .replace(/\b(?:https?:\/\/|www\.)\S+/gi, "[link]")
    .replace(/\+?\d(?:[\s().-]*\d){6,}/g, "[number]")
    .trim()
    .slice(0, longestAnswer);
}

/** Whether there is a word in it. */
export const saysSomething = (text: string) => /\p{L}{2}|\p{Lo}/u.test(text);

const namePattern = /^[a-z0-9-]{0,40}$/;
/** Why the Worker refuses an answer, or null when it is kept. */
export function surveyProblem(a: unknown): string | null {
  if (!a || typeof a !== "object") return "Not an answer";
  const x = a as Record<string, unknown>;
  if (x.v !== 1) return "Old game version";
  if (typeof x.text !== "string" || x.text.length > longestAnswer) return "Bad text";
  if (!saysSomething(cleanAnswer(x.text))) return "Nothing said";
  for (const key of ["map", "mode", "result"] as const) if (typeof x[key] !== "string" || !namePattern.test(x[key])) return `Bad ${key}`;
  if (typeof x.build !== "string" || !/^[\w.+ ·-]{0,64}$/.test(x.build)) return "Bad build";
  return null;
}
