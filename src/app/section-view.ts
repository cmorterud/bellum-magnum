// A player's section on his screen (src/section.ts): who they are and how they
// fare beside his health, what the order key would tell them now, their names
// over their heads close to, and a mark where he has sent them.
import { eyeHeightOf } from "../crouch";
import { dist } from "../map";
import type { Renderer } from "../rendering";
import { orderFor, sectionRules } from "../section";
import type { SectionMan, SectionOrder, Veteran } from "../section-roster";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { soldierName } from "../soldier-names";

export const sectionViewRules = { nameRange: 20 };

const stripes = (n: number) => "›".repeat(n);
const surname = (name: string) => name.replace(/^.*?\. /, "");
function flagName(g: Game, order: SectionOrder) {
  const s = order.kind !== "form" && order.sector ? g.sectors.find((q) => q.id === order.sector) : undefined;
  return s ? ` FLAG ${s.id}` : "";
}
/** An order as the key would give it, or as it stands. */
export function orderText(g: Game, order: SectionOrder) {
  if (order.kind === "form") return "FORM ON ME";
  if (order.kind === "gun") return "MAN THAT GUN";
  if (order.kind === "storm") return `STORM${flagName(g, order)}`;
  return `HOLD${flagName(g, order) || " THERE"}`;
}

export function sectionRoster(g: Game, key: string, yaw: number, pitch: number): string {
  const p = g.localPlayer,
    section = g.sections[p.id];
  if (!section?.men.length || p.hp <= 0) return "";
  const next = orderFor(g, p, yaw, pitch),
    same = next.kind === "form" && section.order.kind === "form";
  const man = (m: SectionMan) => {
    const q = g.players[m.id];
    const state = q.hp <= 0 ? "gone" : q.downed ? "down" : q.hp < 50 ? "hurt" : "";
    return `<span class="${state}">${surname(soldierName(q, g.map))}${m.stripes ? `<b>${stripes(m.stripes)}</b>` : ""}</span>`;
  };
  const line = same ? "SECTION WITH YOU" : `${key} · ${orderText(g, next)}`;
  return `<div class="section-roster"><small${same ? "" : ' class="order"'}>${line}</small><div>${section.men.map(man).join("")}</div></div>`;
}

/** What he is told of them: a man lost, a stripe earned. */
export function sectionNotice(g: Game, e: Event): string | undefined {
  if (e.type !== "section" || e.phase === "order" || e.actor !== g.localPlayerId) return;
  const q = g.players[e.man];
  if (!q) return;
  const name = soldierName(q, g.map).toUpperCase();
  if (e.phase === "joined") {
    // Those who have just come up from his last battle, told in one line.
    const back = (g.sections[e.actor]?.men ?? []).filter((m) => m.battles && m.since + m.stripes * sectionRules.stripeTicks > g.tick - 30);
    if (!back.some((m) => m.id === e.man)) return;
    return `${listed(back.map((m) => surname(soldierName(g.players[m.id], g.map)).toUpperCase()))} ${back.length > 1 ? "ARE" : "IS"} BACK WITH YOU`;
  }
  return e.phase === "stripe" ? `${name} EARNS A STRIPE` : `${name} IS GONE · A REPLACEMENT IS COMING UP`;
}

const listed = (names: string[]) => (names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} AND ${names.at(-1)}`);

/** The end of a battle: who of them goes on to the next. */
export function sectionReturn(men: readonly Veteran[]): string {
  if (!men.length) return "";
  const row = (v: Veteran) =>
    `<li>${v.name}${v.stripes ? ` <b>${stripes(v.stripes)}</b>` : ""} <small>${v.battles === 1 ? "first battle" : `${v.battles} battles`}</small></li>`;
  return `<section class="section-return" aria-label="Your section"><small>YOUR SECTION</small><p>${men.length === 1 ? "One man" : `${["", "", "Two", "Three", "Four", "Five"][men.length]} men`} came through with you. They will be there in the next battle.</p><ul>${men.map(row).join("")}</ul></section>`;
}

export class SectionView {
  private readonly names: HTMLElement[] = [];
  // Whether each man could be seen when last looked at, a few times a second.
  private readonly seen = new Map<number, { tick: number; clear: boolean }>();
  private readonly mark = document.createElement("div");
  constructor(private readonly parent: HTMLElement) {
    this.mark.className = "section-mark";
    this.mark.hidden = true;
    parent.append(this.mark);
  }
  private inSight(g: Game, eye: { x: number; y: number; z: number }, q: Soldier) {
    let s = this.seen.get(q.id);
    if (!s || g.tick < s.tick || g.tick - s.tick >= 8) {
      const head = { x: q.x, y: q.y + eyeHeightOf(q), z: q.z };
      this.seen.set(q.id, (s = { tick: g.tick, clear: g.collision.ray({ x: eye.x, y: eye.y, z: eye.z }, head) > 0.97 }));
    }
    return s.clear;
  }
  draw(renderer: Renderer, g: Game, show: boolean) {
    const p = g.localPlayer,
      section = show && p.hp > 0 ? g.sections[p.id] : undefined;
    const eye = renderer.camera.getPosition(),
      look = renderer.camera.forward;
    const ahead = (at: { x: number; y: number; z: number }) =>
      (at.x - eye.x) * look.x + (at.y - eye.y) * look.y + (at.z - eye.z) * look.z > 0.5;
    const men = section?.men ?? [];
    const range = (m?: SectionMan) => (m && g.players[m.id] ? dist(g.players[m.id], p) : Infinity);
    while (this.names.length < men.length) {
      const el = document.createElement("div");
      el.className = "section-name";
      el.setAttribute("aria-hidden", "true");
      this.parent.append(el);
      this.names.push(el);
    }
    // Nearest first, so that where two would overlap the nearer one's name stands.
    const placed: { x: number; y: number }[] = [];
    const order = section?.order;
    const nearest = this.names.map((_, i) => i).sort((a, b) => range(men[a]) - range(men[b]));
    for (const i of nearest) {
      const el = this.names[i];
      const q = men[i] && g.players[men[i].id];
      const near = !!q && q.hp > 0 && dist(q, p) < sectionViewRules.nameRange && ahead(q) && this.inSight(g, eye, q);
      const at = near ? renderer.projectSoldier(q) : undefined;
      el.hidden = !at || placed.some((o) => Math.abs(o.x - at.x) < 56 && Math.abs(o.y - at.y) < 14);
      if (!at || el.hidden) continue;
      placed.push({ x: at.x, y: at.y });
      const text = `${surname(soldierName(q, g.map))} ${stripes(men[i].stripes)}`.trim();
      if (el.textContent !== text) el.textContent = text;
      el.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
    const at = order && order.kind !== "form" && !order.sector ? { x: order.x, y: (order.y ?? p.y) + 0.4, z: order.z } : undefined;
    this.mark.hidden = !at || !ahead(at);
    if (at && !this.mark.hidden) {
      const s = renderer.project(at),
        text = order!.kind === "gun" ? "GUN" : "HOLD";
      if (this.mark.textContent !== text) this.mark.textContent = text;
      this.mark.style.transform = `translate(${s.x.toFixed(1)}px, ${s.y.toFixed(1)}px) translate(-50%, -100%)`;
    }
  }
}
