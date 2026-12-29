// The page's fixed parts: the HUD's markup, the notices over it and the views drawn into it.
import { novelLook } from "../art-look";
import { HudBeat } from "./hud-beat";
import { HitMark } from "./hit-mark";
import { SpreadRing } from "./spread-ring";
import { onUnlessOff } from "../visual-switches";
import { takeAboutGame } from "../about-game";
import { hudColumns } from "../hud-layout";
import { TankHitFeedback } from "../tank-hit-feedback";
import { CombatFeedback } from "../combat-feedback";
import { CtfAnnouncer } from "../ctf-hud";
import { FirstBattle } from "../first-battle";
import { FirstBattleView } from "./first-battle-view";
import { KillerPin } from "./killer-pin";
import { JobPin } from "./job-pin";
import { MomentPin } from "./moment-pin";
import { ValourView } from "./valour-view";
import { SectionView } from "./section-view";
import { AidPostView } from "./aid-post-view";
import { MortarMap } from "./mortar-map";
import { FriendMarksView } from "./friend-marks-view";
import { MusterView } from "./muster-view";
import { HoldView } from "./hold-view";
import { IronView } from "./iron-view";
import { GasScreen, GasOverlay } from "../gas-ui";
import { JobNotices } from "../job-view";
import { OffensiveNotices } from "../offensive-hud";
import { ReinforcementNotices } from "../reinforcement-hud";
import { Minimap } from "../minimap";
import { ScopeSight } from "./scope-sight";
import { FieldGlassesView } from "./field-glasses-view";

export const root = document.querySelector<HTMLDivElement>("#ui")!;
if (novelLook()) {
  document.documentElement.classList.add("novel");
  void import("../novel.css");
}
// The static about article leaves the page before the HUD replaces the loading card.
takeAboutGame();
root.innerHTML = `<div id="hud"><header><div class="brand">BM <span>BELLUM MAGNUM</span></div><div class="match"><div><b class="blue" id="blue">0</b><span id="clock">08:00</span><b class="red" id="red">0</b></div><nav id="sectors"></nav><section class="hud-news"></section></div><div class="hint">TAB · SCORES<br>ESC · PAUSE</div></header><div id="labels"></div><div id="reticle">＋</div><div id="spread-ring" class="hidden"></div><div id="hit"></div><div class="hud-under"><div class="hud-feedback"><div id="tank-hit"></div></div><div class="hud-prompts"><div id="capture"></div></div></div><footer><div id="health"></div><div class="hud-foot"><div class="controls">WASD MOVE　 SHIFT RUN　 RMB AIM　 LMB SHOOT　 R RELOAD</div></div><div class="hud-corner"><div id="ammo"></div></div></footer><div id="suppression"></div><div id="charge-vignette"></div><div id="death-veil"></div><div id="damage"></div></div><div id="intro" class="intro" hidden></div><div id="menu" class="overlay"></div><div id="scoreboard" class="overlay hidden"></div>`;
export const el = (id: string) => document.getElementById(id)!;
export const columns = hudColumns(el("hud"));
export const tankHits = new TankHitFeedback();
export const combatFeedback = new CombatFeedback(),
  combatOverlay = document.createElement("div");
combatOverlay.id = "combat-feedback";
el("hud").append(combatOverlay);
// Assist notices: one persistent live region beside the overlay (src/app/hud.ts).
export const combatNotices = document.createElement("div");
combatNotices.className = "combat-notices";
combatNotices.setAttribute("role", "status");
columns.corner.prepend(combatNotices);
export const battleSidebar = document.createElement("aside");
battleSidebar.className = "battle-sidebar";
battleSidebar.hidden = true;
battleSidebar.innerHTML =
  '<div id="minimap" role="img" aria-label="Battlefield minimap, turned to the way you face"></div><ol id="kill-feed" aria-label="Kill feed"></ol>';
// Profiling switches (npm run profile -- --ab ...): ?minimap=0 hides the
// turning minimap, ?hud=0 hides every page layer over the 3D view. They isolate
// what the page's own layers cost the frame; normal play never sets them.
{
  const look = new URLSearchParams(location.search);
  if (look.get("minimap") === "0") document.documentElement.classList.add("profile-no-minimap");
  if (look.get("hud") === "0") document.documentElement.classList.add("profile-no-hud");
}
export const killNotice = document.createElement("div");
killNotice.className = "kill-notice";
killNotice.setAttribute("role", "status");
export const boundaryNotice = document.createElement("div");
boundaryNotice.className = "boundary-warning";
boundaryNotice.setAttribute("role", "alert");
// Capture the flag's announcer line, across the upper middle of the screen.
export const flagNotice = document.createElement("div");
flagNotice.className = "ctf-announcer";
flagNotice.setAttribute("role", "status");
export const ctfAnnouncer = new CtfAnnouncer();
export const reinforcementNotice = document.createElement("div");
reinforcementNotice.className = "reinforcement-notice";
reinforcementNotice.setAttribute("role", "status");
export const reinforcementTallyBox = document.createElement("section");
reinforcementTallyBox.className = "reinforcement-box";
export const spectateLabel = document.createElement("div");
spectateLabel.className = "spectate-label";
spectateLabel.setAttribute("role", "status");
// Where the round that killed you came from.
export const killerPin = new KillerPin(el("hud"));
export const momentPin = new MomentPin(el("hud")),
  jobPin = new JobPin(el("hud"));
export const valourView = new ValourView(el("hud"), columns);
export const sectionView = new SectionView(el("hud"));
export const aidPostView = new AidPostView(el("hud"));
export const mortarMap = new MortarMap(el("hud"));
export const friendMarks = new FriendMarksView(el("hud"), el("reticle"));
export const musterView = new MusterView(el("hud"));
export const holdView = new HoldView(el("hud"), columns.foot);
export const ironView = new IronView(el("hud"));
export const gasWarning = document.createElement("div");
gasWarning.className = "field-notice gas-warning";
gasWarning.setAttribute("role", "status");
export const emptyFlameNotice = document.createElement("div");
emptyFlameNotice.className = "field-notice flame-warning";
emptyFlameNotice.setAttribute("role", "status");
// The periscope rifle's mirror shot away.
export const periscopeNotice = document.createElement("div");
periscopeNotice.className = "periscope-notice";
periscopeNotice.setAttribute("role", "status");
// Each life's name and unit, shown for five seconds of match time as it deploys.
export const identityNotice = document.createElement("div");
identityNotice.className = "identity-notice";
identityNotice.setAttribute("role", "status");
// A co-op squad's job: the offer, and how it goes (src/job-view.ts).
export const jobNotice = document.createElement("div"),
  jobNotices = new JobNotices();
jobNotice.className = "job-notice";
jobNotice.setAttribute("role", "status");
// The banner for the guns, and the line for what is called out (src/app/hud.ts).
const artilleryBanner = document.createElement("div");
artilleryBanner.id = "artillery-banner";
artilleryBanner.hidden = true;
const artilleryStatus = document.createElement("div");
artilleryStatus.id = "artillery-status";
el("hud").append(battleSidebar);
columns.feedback.prepend(killNotice);
columns.prompts.append(periscopeNotice, artilleryStatus);
columns.foot.append(spectateLabel);
// What to do next, for someone in his first battles.
export const firstBattle = new FirstBattle(),
  firstBattleView = new FirstBattleView(columns.prompts);
// Most urgent first: the column shows only the first two it has.
columns.news.append(
  boundaryNotice,
  gasWarning,
  reinforcementNotice,
  jobNotice,
  flagNotice,
  artilleryBanner,
  emptyFlameNotice,
  identityNotice,
);
export const gasScreen = new GasScreen(el("hud")),
  tacticalGas = new GasOverlay();
export const offensiveNotices = new OffensiveNotices();
export const reinforcementNotices = new ReinforcementNotices();
export const hudBeat = onUnlessOff("hudbeat") ? new HudBeat(el("hud")) : undefined;
export const spreadRing = new SpreadRing(el("spread-ring"));
export const hitMark = new HitMark(el("hit"));
export const minimap = new Minimap(el("minimap")),
  killFeed = el("kill-feed");
// The closing vignette and next breath of a player's bayonet charge.
export const chargeVignette = el("charge-vignette");
// The marksman's telescope: the sight picture and the rifle's wander and breath.
export const scopeSight = new ScopeSight(el("hud"));
// Field glasses (src/field-glasses.ts): Q raises and lowers them; N is the map.
export const glassesView = new FieldGlassesView(el("hud"));
el("reticle").after(scopeSight.root);
// The player's own death (src/death-sequence.ts): the canvas loses colour and
// focus, a veil closes in from the edges, the heart slows and stops.
export const deathVeil = el("death-veil");
export const soundCueLayer = document.createElement("div");
soundCueLayer.id = "sound-cues";
soundCueLayer.setAttribute("aria-hidden", "true");
el("hud").append(soundCueLayer);
