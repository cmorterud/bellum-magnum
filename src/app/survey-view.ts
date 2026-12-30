// The one question under "Your next battle" (src/survey.ts). Fetched once the
// results are up, so the battle's own download carries none of it.
import "../survey.css";
import { countEvent, eventName } from "../analytics";
import { buildVersionLabel } from "../build-version";
import { saveStore } from "../save-store";
import {
  askNoMore,
  cleanAnswer,
  countAsk,
  longestAnswer,
  mayAsk,
  saysSomething,
  type SurveyAnswer,
  surveyPath,
  surveyQuestion,
} from "../survey";

export function askSurvey(slot: HTMLElement, endpoint: string, battle: Pick<SurveyAnswer, "map" | "mode" | "result">) {
  if (!mayAsk(saveStore)) return;
  slot.innerHTML =
    `<form class="survey"><label for="survey-text">${surveyQuestion}</label>` +
    `<input id="survey-text" type="text" maxlength="${longestAnswer}" autocomplete="off" placeholder="Optional, one line is plenty" aria-describedby="survey-note">` +
    `<button type="submit">Send</button><button type="button" class="survey-no">Don't ask again</button>` +
    `<small id="survey-note" role="status">Only the developer reads it. Please leave out names and contact details. <a href="/privacy/#survey" target="_blank" rel="noopener">Privacy</a></small></form>`;
  const form = slot.querySelector("form")!,
    input = form.querySelector("input")!,
    send = form.querySelector<HTMLButtonElement>("[type=submit]")!,
    note = form.querySelector("small")!;
  // It stands below the maps: only one who scrolls to it has been asked.
  // The bar with the main button covers the foot of the screen.
  const seen = new IntersectionObserver(
    ([entry]) => {
      if (!entry.isIntersecting) return;
      seen.disconnect();
      countAsk(saveStore);
      countEvent(eventName("survey", "shown"));
    },
    { rootMargin: "0px 0px -20% 0px" },
  );
  seen.observe(input);
  const close = (word: string) => {
    seen.disconnect();
    askNoMore(saveStore);
    const p = document.createElement("p");
    p.className = "survey";
    p.setAttribute("role", "status");
    p.tabIndex = -1;
    p.textContent = word;
    slot.replaceChildren(p);
    // The button that had the focus is gone.
    p.focus({ preventScroll: true });
  };
  form.querySelector<HTMLButtonElement>(".survey-no")!.onclick = () => {
    countEvent(eventName("survey", "refused"));
    close("You won't be asked again.");
  };
  form.onsubmit = async (e) => {
    e.preventDefault();
    const answer: SurveyAnswer = { v: 1, text: cleanAnswer(input.value), ...battle, build: (buildVersionLabel() || "dev").slice(0, 64) };
    if (!saysSomething(answer.text)) {
      note.textContent = "Write a word or two first.";
      return input.focus();
    }
    send.disabled = true;
    try {
      const reply = await fetch(new URL(surveyPath, endpoint), {
        method: "POST",
        headers: { "Content-Type": "text/plain" },
        body: JSON.stringify(answer),
        signal: AbortSignal.timeout(8000),
      });
      if (!reply.ok) throw Error(String(reply.status));
      countEvent(eventName("survey", "sent"));
      close("Thank you. The developer will read it.");
    } catch {
      send.disabled = false;
      note.textContent = "That didn't go through. You can try again.";
    }
  };
}
