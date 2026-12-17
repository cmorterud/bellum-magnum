// The service record on paper: the briefing's record card and the entry
// written under a finished battle.
import {
  fronts,
  frontRibbon,
  insigniaFor,
  nextRank,
  rankFor,
  rankNames,
  rankTitle,
  ribbons,
  unlocks,
  type Entry,
  type ServiceRecord,
} from "./career";
import type { FactionId } from "./loadouts";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const number = (n: number) => n.toLocaleString("en-GB");

interface RibbonView {
  id: string;
  name: string;
  how: string;
  stripes: string[];
  bar?: boolean;
  leaves?: number;
}
export function ribbonViews(record: ServiceRecord): RibbonView[] {
  const views: RibbonView[] = [];
  for (const r of ribbons)
    if (record.ribbons.includes(r.id)) views.push({ ...r, leaves: r.id === "mention" ? record.mentions : undefined });
  for (const f of fronts)
    if (record.ribbons.includes(frontRibbon(f.map)))
      views.push({
        id: frontRibbon(f.map),
        name: f.name,
        how: record.bars.includes(f.map) ? "Fought there, with a bar for a victory." : "Fought there. Win there for a bar.",
        stripes: f.stripes,
        bar: record.bars.includes(f.map),
      });
  return views;
}
function ribbon(v: RibbonView) {
  const stops = v.stripes
    .map((c, i, a) => `${c} ${((i / a.length) * 100).toFixed(1)}% ${(((i + 1) / a.length) * 100).toFixed(1)}%`)
    .join(", ");
  const title = `${v.name}${v.leaves && v.leaves > 1 ? ` (${v.leaves} mentions)` : ""}. ${v.how}`;
  return `<i class="ribbon${v.bar ? " with-bar" : ""}${v.leaves ? " with-leaf" : ""}" style="background:linear-gradient(90deg, ${stops})" title="${escape(title)}" aria-label="${escape(title)}"></i>`;
}
export const ribbonBar = (record: ServiceRecord) => {
  const views = ribbonViews(record);
  return views.length ? `<div class="ribbon-bar" role="list" aria-label="Ribbons">${views.map(ribbon).join("")}</div>` : "";
};

/** Under a gold Training run, the first time: the badge it unlocks. */
export function courseGoldHTML() {
  const u = unlocks.find((x) => x.id === "crossedRifles")!;
  return `<p class="course-gold" role="status"><b>Now worn: ${escape(u.name)}</b> · ${escape(u.how)}</p>`;
}

/** The briefing's service record card. */
export function recordCard(record: ServiceRecord, faction: FactionId, firstPerson: boolean) {
  const rank = rankFor(record.merit),
    next = nextRank(record.merit),
    insignia = insigniaFor(record);
  const worn = unlocks
    .map((u) => {
      const have = insignia[u.id];
      const label = have && u.id !== "crossedRifles" ? `${u.name} · ${have}` : u.name;
      return `<li class="${have ? "worn" : "locked"}" title="${escape(u.how)}">${escape(label)}</li>`;
    })
    .join("");
  return `<section class="service-record" aria-label="Service record">
    <div class="record-head"><small>SERVICE RECORD</small><strong>${escape(rankNames[rank])}</strong><span>${escape(rankTitle(rank, faction))} on this front · ${number(record.merit)} merit</span></div>
    ${next ? `<div class="merit-bar" title="${number(next.need)} merit to ${next.name}"><i style="width:${Math.round(next.progress * 100)}%"></i></div><small class="merit-next">${number(next.need)} merit to ${escape(next.name)}</small>` : `<small class="merit-next">Highest rank on the field</small>`}
    <p class="record-tally">${record.battles ? `${record.battles} ${record.battles === 1 ? "battle" : "battles"} · ${record.victories} won · ${record.kills} kills · ${record.captures} captures${record.mentions ? ` · ${record.mentions} ${record.mentions === 1 ? "mention" : "mentions"} in despatches` : ""}` : "No battles yet. Fight one to open your record."}</p>
    ${ribbonBar(record)}
    <ul class="insignia" aria-label="Insignia">${worn}</ul>
  </section>`;
}

/** Under a finished battle: what it added to the record. */
export function entryReport(entry: Entry, faction: FactionId, firstPerson: boolean, honour?: string) {
  const r = entry.record,
    lines: string[] = [];
  if (entry.promotedTo !== undefined)
    lines.push(
      `<li class="promotion"><b>Promoted ${escape(rankNames[entry.promotedTo])}</b> (${escape(rankTitle(entry.promotedTo, faction))})</li>`,
    );
  if (entry.mentioned) lines.push(`<li><b>Mentioned in despatches</b> for leading your side</li>`);
  const views = ribbonViews(r);
  for (const id of entry.newRibbons) {
    const v = views.find((x) => x.id === id);
    if (v && id !== "mention") lines.push(`<li>${ribbon(v)} <b>${escape(v.name)}</b></li>`);
  }
  if (entry.bar) {
    const v = views.find((x) => x.id === frontRibbon(entry.bar!));
    if (v) lines.push(`<li>${ribbon(v)} Bar to <b>${escape(v.name)}</b> for the victory</li>`);
  }
  for (const id of entry.newUnlocks) {
    const u = unlocks.find((x) => x.id === id)!;
    lines.push(`<li><b>Now worn: ${escape(u.name)}</b></li>`);
  }
  const next = nextRank(r.merit);
  return `<section class="service-entry" aria-label="Service record entry"><small>SERVICE RECORD · +${number(entry.merit)} MERIT</small>${honour ? `<p class="service-honour"><b>${escape(honour)}</b></p>` : ""}${lines.length ? `<ul>${lines.join("")}</ul>` : ""}<p>${escape(rankNames[rankFor(r.merit)])} · ${number(r.merit)} merit${next ? ` · ${number(next.need)} to ${escape(next.name)}` : ""}</p></section>`;
}
