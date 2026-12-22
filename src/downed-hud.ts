import { bandageProgress, bleedLeft, casualtyInReach, downedRules } from "./downed";
import { isMedic, medicRules, patientInReach } from "./medic";
import { sapperRules, wireInReach } from "./sapper";
import { shownName } from "./soldier-names";
import { partyOf } from "./stretcher";
import { dist } from "./map";
import type { Game } from "./simulation";
import type { Soldier } from "./sim-types";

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
        ? `${shownName(g, tending).toUpperCase()} IS DRAGGING YOU INTO COVER`
        : `${shownName(g, tending).toUpperCase()} IS BANDAGING YOU${bar(bandageProgress(tending))}`
      : helper
        ? `${shownName(g, helper).toUpperCase()} IS COMING FOR YOU`
        : "CRAWL TO COVER · PISTOL ONLY";
    const giving = p.downed.giveUp / downedRules.giveUpTicks;
    const party = partyOf(g, p);
    if (party) {
      const lifted = party.liftedAt !== undefined;
      return (
        `<h2 class="downed-title">WOUNDED</h2><p>${lifted ? "On a stretcher to the aid post · bleeding stopped" : `Bleeding out in ${seconds}s`}</p>` +
        `<small>${lifted ? `${Math.round(dist(p, party.aidPost))} m TO GO · BACK IN THE FIGHT WHEN YOU ARRIVE` : `STRETCHER BEARERS COMING · ${Math.round(dist(p, g.players[party.front]))} m`}</small>` +
        `<small>HOLD ${use} · GIVE UP AND REDEPLOY</small>${giving > 0 ? bar(giving) : ""}`
      );
    }
    return (
      `<h2 class="downed-title">WOUNDED</h2><p>Bleeding out in ${seconds}s${tending ? " · bleeding stopped while tended" : ""}</p>` +
      `<small>${help}</small>${g.mission ? "" : `<small>HOLD ${use} · GIVE UP AND REDEPLOY</small>${giving > 0 ? bar(giving) : ""}`}`
    );
  }
  if (p.tending) {
    const q = g.players[p.tending.target];
    const name = q ? shownName(g, q).toUpperCase() : "";
    return p.tending.dragging
      ? `<small>DRAGGING ${name} · STOP MOVING TO BANDAGE</small>`
      : `<small>BANDAGING ${name} · KEEP HOLDING ${use}</small>${bar(bandageProgress(p))}`;
  }
  const casualty = casualtyInReach(g, p);
  if (casualty)
    return `<small class="care-prompt">HOLD ${use} · BANDAGE ${shownName(g, casualty).toUpperCase()} · MOVE WHILE HOLDING TO DRAG</small>`;
  if (p.dressing && p.dressingOf !== undefined) {
    const q = g.players[p.dressingOf];
    return `<small>DRESSING ${q ? shownName(g, q).toUpperCase() : ""}'S WOUNDS · KEEP HOLDING ${use}</small>${bar(p.dressing / medicRules.dressTicks)}`;
  }
  if (p.dressing)
    return `<small>DRESSING YOUR WOUND</small>${bar(p.dressing / (isMedic(p) ? medicRules.dressTicks : downedRules.dressTicks))}`;
  // A sapper at the wire (src/sapper.ts).
  if (p.wireCut) return `<small>CUTTING WIRE · KEEP HOLDING ${use}</small>${bar(p.wireCut.ticks / sapperRules.cutTicks)}`;
  if (wireInReach(g, p)) return `<small class="care-prompt">HOLD ${use} · CUT WIRE</small>`;
  // A stretcher bearer beside a hurt comrade on his feet.
  const patient = patientInReach(g, p);
  if (patient) return `<small class="care-prompt">HOLD ${use} · DRESS ${shownName(g, patient).toUpperCase()}'S WOUNDS</small>`;
  return "";
}

// A quieter line under the vitals for a light wound you can still dress.
export function dressingHint(p: Soldier, use: string): string {
  if (isMedic(p)) return p.hp > 0 && !p.downed && p.hp < 100 ? `<small>HOLD ${use} · DRESS WOUND</small>` : "";
  return p.hp > 0 && !p.downed && !p.dressed && p.hp < downedRules.dressHp ? `<small>HOLD ${use} · DRESS WOUND (ONCE)</small>` : "";
}
