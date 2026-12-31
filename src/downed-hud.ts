import { aidPostAt, aidPostFor, aidPostsOpen } from "./aid-posts";
import { bagBy, bagsOut, hasBandageBag } from "./bandage-bag";
import { canDress, bandageProgress, bleedLeft, casualtyInReach, downedRules } from "./downed";
import { barricadeAt, barricadeRules } from "./barricades";
import { bodyInReach } from "./missions/bodies";
import { isMedic, medicRules, patientInReach } from "./medic";
import { isSapper, sapperRules, wireInReach } from "./sapper";
import { shownName } from "./soldier-names";
import { partyOf } from "./stretcher";
import { suppliesOf, engineerRules, wireHurts } from "./engineer-works";
import { brokenWalls, mendSite, repairRules } from "./repair";
import { dist, enemyWire } from "./map";
import { momentPrompt } from "./moment-view";
import { soldierHealth } from "./weapon-stats";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";
import { dressLimit } from "./lull";

const bar = (share: number) =>
  `<div class="bar care-bar"><i style="width:${Math.round(Math.max(0, Math.min(1, share)) * 100)}%"></i></div>`;

// The prompt line for the wounded: down and bleeding, beside a downed
// comrade, tending one, or with a light wound of your own to dress. Empty
// when none applies. `use` is the Interact key's label.
export function careHud(g: Game, p: Soldier, use: string): string {
  if (p.aloft) return "";
  if (p.hp <= 0) return "";
  if (p.downed) {
    const seconds = Math.ceil(bleedLeft(g, p));
    const helper = p.downed.rescuer !== undefined ? g.players[p.downed.rescuer] : undefined;
    const tending = helper?.tending?.target === p.id ? helper : undefined;
    const help = tending
      ? tending.tending!.dragging
        ? `${shownName(g, tending).toUpperCase()} IS PULLING YOU TO SAFETY`
        : `${shownName(g, tending).toUpperCase()} IS SAVING YOU${bar(bandageProgress(tending))}`
      : helper
        ? `${shownName(g, helper).toUpperCase()} IS COMING TO HELP`
        : "CRAWL TO A FRIEND";
    const giving = p.downed.giveUp / downedRules.giveUpTicks;
    const party = partyOf(g, p);
    if (party) {
      const lifted = party.liftedAt !== undefined;
      return (
        `<h2 class="downed-title">YOU'RE DOWN${lifted ? "" : ` · ${seconds}s`}</h2>` +
        `<small>${lifted ? `${Math.round(dist(p, party.aidPost))} m TO THE MEDICS · THEN YOU'RE BACK` : `MEDICS COMING · ${Math.round(dist(p, g.players[party.front]))} m`}</small>` +
        `<small>HOLD ${use} · GIVE UP</small>${giving > 0 ? bar(giving) : ""}`
      );
    }
    return (
      `<h2 class="downed-title">YOU'RE DOWN · ${seconds}s</h2>` +
      `<small>${help}</small>${g.mission ? "" : `<small>HOLD ${use} · GIVE UP</small>${giving > 0 ? bar(giving) : ""}`}`
    );
  }
  if (p.tending?.body) return `<small>DRAGGING THE BODY · LET GO OF ${use} TO DROP IT</small>`;
  if (p.tending) {
    const q = g.players[p.tending.target];
    const name = q ? shownName(g, q).toUpperCase() : "";
    return p.tending.dragging
      ? `<small>DRAGGING ${name} · STAND STILL TO HELP</small>`
      : `<small>HELPING ${name} · KEEP HOLDING ${use}</small>${bar(bandageProgress(p))}`;
  }
  const casualty = casualtyInReach(g, p);
  if (casualty) return `<small class="care-prompt">HOLD ${use} · HELP ${shownName(g, casualty).toUpperCase()}</small>`;
  if (bodyInReach(g, p)) return `<small class="care-prompt">HOLD ${use} · DRAG THE BODY</small>`;
  if (p.dressing && p.dressingOf !== undefined) {
    const q = g.players[p.dressingOf];
    return `<small>HEALING ${q ? shownName(g, q).toUpperCase() : ""} · KEEP HOLDING ${use}</small>${bar(p.dressing / medicRules.dressTicks)}`;
  }
  if (p.dressing)
    return `<small>HEALING YOURSELF</small>${bar(p.dressing / (isMedic(p) ? medicRules.dressTicks : downedRules.dressTicks))}`;
  // A sapper at the wire (src/sapper.ts).
  if (p.wireCut) return `<small>CUTTING WIRE · KEEP HOLDING ${use}</small>${bar(p.wireCut.ticks / sapperRules.cutTicks)}`;
  if (wireInReach(g, p)) return `<small class="care-prompt">HOLD ${use} · CUT WIRE</small>`;
  // An engineer beside a broken wall (src/repair.ts).
  if (p.mending) return `<small>REPAIRING · KEEP HOLDING ${use}</small>${bar(p.mending.ticks / repairRules.ticks)}`;
  const broken = isSapper(p) && !canDress(g, p) ? brokenWalls(g, p, repairRules.reach)[0] : undefined;
  if (broken)
    return `<small class="care-prompt">${suppliesOf(p) < repairRules.cost ? "NO SUPPLIES TO REPAIR SANDBAGS" : mendSite(g, broken.wall) ? `HOLD ${use} · REPAIR SANDBAGS` : "STEP BACK TO REPAIR SANDBAGS"}</small>`;
  // An engineer at work (src/engineer-works.ts).
  if (p.working) return `<small>BUILDING · STAND STILL</small>${bar(p.working.ticks / engineerRules.ticks[p.working.kind])}`;
  // The charge of the battlefield's great moment (src/moments.ts).
  const charge = momentPrompt(g, p, use);
  if (charge)
    return charge.done === undefined
      ? `<small class="care-prompt">${charge.text}</small>`
      : `<small>${charge.text}</small>${bar(charge.done)}`;
  // A gallery of Fort Vaux to shut or clear (src/barricades.ts).
  const wall = barricadeAt(g, p);
  if (wall && p.bagging) {
    const doing = wall.work === "build" ? "STACKING SANDBAGS" : "PULLING DOWN SANDBAGS";
    return `<small>${doing} · KEEP HOLDING ${use}</small>${bar(p.bagging / (barricadeRules[wall.work] * 30))}`;
  }
  if (wall && !wall.trouble)
    return `<small class="care-prompt">HOLD ${use} · ${wall.work === "build" ? "STACK SANDBAGS" : "PULL DOWN SANDBAGS"}</small>`;
  // A stretcher bearer beside a hurt comrade on his feet.
  const patient = patientInReach(g, p);
  if (patient) return `<small class="care-prompt">HOLD ${use} · HEAL ${shownName(g, patient).toUpperCase()}</small>`;
  const post = p.hp < soldierHealth ? aidPostAt(aidPostsOpen(g), p) : undefined;
  const bag = p.hp < soldierHealth && !post ? bagBy(bagsOut(g.players), p) : undefined;
  if (bag) return `<small>BANDAGE BAG · HEALING</small>${bar(p.hp / soldierHealth)}`;
  if (post) return `<small>AID POST · HEALING</small>${bar(p.hp / soldierHealth)}`;
  if (wireHurts(g) && enemyWire(p.x, p.z, g.map, p.team)) return `<small class="care-prompt">WIRE CUTS YOU · FIND A GAP</small>`;
  return "";
}

// A quieter line under the vitals for a light wound you can still dress.
export function dressingHint(g: Pick<Game, "aidPosts" | "offensive" | "sectors" | "tick" | "phase">, p: Soldier, use: string): string {
  const post = aidPostFor(aidPostsOpen(g), p),
    way = post && !aidPostAt([post], p) ? `<small>AID POST · ${Math.round(dist(post, p))} m</small>` : "";
  if (isMedic(p) && !hasBandageBag(p)) return p.hp > 0 && !p.downed && p.hp < 100 ? `<small>HOLD ${use} · HEAL</small>` : way;
  return p.hp > 0 && !p.downed && !p.dressed && p.hp < dressLimit(g, downedRules.dressBelow)
    ? `<small>HOLD ${use} · HEAL (ONCE)</small>`
    : way;
}
