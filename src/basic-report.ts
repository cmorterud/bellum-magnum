// The report card at the end of Basic training: how the recruit did, the kit
// the sergeant would give him, and a first battle to use it in.
import { sergeantName, shootingGrade } from "./basic-rules";
import type { BasicReport } from "./basic-recruit";
import { kitName } from "./loadout-picker";
import type { Loadout } from "./loadouts";

/** A first battle: six a side, a few seconds from the fight, against recruits. */
export const firstPosting = { map: "railhead", name: "Railhead", difficulty: "recruit" } as const;
export const postingLink = () => `?map=${firstPosting.map}&difficulty=${firstPosting.difficulty}&play=1`;

const accuracy = (r: BasicReport) => (r.shots ? r.hits / r.shots : 0);
/** The kit that suits what he showed. */
export function recommendKit(r: BasicReport): { kit: Loadout; why: string } {
  if (r.madHits >= 12 || (r.madHits >= 8 && accuracy(r) >= 0.7))
    return { kit: "marksman", why: "An eye like that wants a telescope on it." };
  if (r.bombs === 1 && (r.bombMiss ?? 9) < 2.5) return { kit: "sapper", why: "An arm like that belongs with the bombers." };
  return { kit: "rifleman", why: "Rifle and bayonet. It's what holds the line." };
}
export function reportWords(r: BasicReport): string {
  if (r.madHits >= 12 && !r.deaths) return "Best recruit I've had through here. Don't let it go to your head.";
  if (r.deaths > 1) return "You went down more than I'd like, and you got up every time. That's what counts.";
  if (r.skipped > 3) return "You cut a few corners. Fritz won't let you. Come back and do it properly.";
  return "You can move, shoot and look after your mates. You'll do.";
}
const clock = (ticks: number) => `${Math.floor(ticks / 1800)}:${String(Math.floor(ticks / 30) % 60).padStart(2, "0")}`;

const row = (r: BasicReport) => ({
  mad: `${r.madHits} hits · ${shootingGrade(r.madHits).name}`,
  accuracy: r.shots ? `${Math.round(accuracy(r) * 100)}% of ${r.shots} rounds` : "No rounds fired",
  bombs: r.bombMiss !== undefined && r.bombMiss < 5 ? String(r.bombs) : "Not cleared",
  assault: r.assaultTicks ? clock(r.assaultTicks) : "—",
});

/** A squad's report: each recruit's figures side by side. */
export function squadReportHTML(recruits: { name: string; report: BasicReport; own: boolean }[]): string {
  const cells = (r: BasicReport) => {
    const { mad, accuracy, bombs, assault } = row(r);
    return [mad, accuracy, bombs, assault, String(r.deaths)].map((v) => `<td>${v}</td>`).join("");
  };
  return `<section class="squad-report" aria-label="Report"><h3>How you did</h3>
    <table class="muster-table"><thead><tr><th scope="col">Recruit</th><th scope="col">Mad minute</th><th scope="col">Accuracy</th><th scope="col">Grenades to clear</th><th scope="col">Assault</th><th scope="col">Times you fell</th></tr></thead>
    <tbody>${recruits.map((r) => `<tr${r.own ? ' class="you"' : ""}><th scope="row">${escapeName(r.name)}</th>${cells(r.report)}</tr>`).join("")}</tbody></table></section>`;
}
const escapeName = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function basicReportHTML(r: BasicReport, battlefields: string): string {
  const { kit, why } = recommendKit(r),
    did = row(r);
  const rows: [string, string][] = [
    ["Mad minute", did.mad],
    ["Accuracy", did.accuracy],
    ["Grenades to clear the position", did.bombs],
    ["Assault, whistle to flag", did.assault],
    ["Times you fell", String(r.deaths)],
  ];
  return `<section class="panel basic-report" aria-labelledby="basic-report-title">
    <h1 id="basic-report-title" tabindex="-1">Passed for the front</h1>
    <p class="report-says">“${reportWords(r)}” ${sergeantName}</p>
    <dl>${rows.map(([k, v]) => `<dt>${k}</dt><dd>${v}</dd>`).join("")}</dl>
    <div class="report-posting">
      <h2>Try this first: ${firstPosting.name}, as a ${kitName(kit).toLowerCase()}</h2>
      <p>${why} Six soldiers a side in a railway yard, and the enemy is as green as you are.</p>
      <a class="report-go" id="basic-report-go" href="${postingLink()}">Go up the line</a>
    </div>
    <div class="training-actions">
      <button id="basic-report-again" class="secondary">Do it again</button>
      <button id="basic-report-trial" class="secondary">Run the timed course</button>
      <button id="basic-report-practice" class="secondary">Free practice</button>
    </div>
    <details class="training-settings"><summary>Pick another map</summary>${battlefields}</details>
  </section>`;
}
