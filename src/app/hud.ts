import { isPlayer } from "../missions/crew";
import { agoText, reportAge, shownFlags } from "../flag-reports";
import { type MarkLayer, setText, writeMarkup } from "./hud-text";
import { coopState } from "./coop-state";
import { holdLeft } from "../hold-line";
import { hordeFigures } from "../horde/hud";
import { buttons } from "./buttons";
import type { MapDefinition } from "../map";
import { type JobNotices, jobPrompt } from "../job-view";
import { suppliesOf } from "../engineer-works";
import { canOpenBuilding } from "./hold-view";
import type { ControlSettings } from "../controls";
import { fieldGunSpecs } from "../field-gun-stats";
import { loadingFor } from "../field-guns";
import { canPlaceBag } from "../bandage-bag";
import { emplacementRules, emplacementWeapon, kitOwns, mountedGun, nearbyGun, setsUpKit } from "../emplacements";
import { flightTicks, mortarAim, mortarSpread, mortarTargetBlocked } from "../mortar";
import { mortarRules } from "../mortar-stats";
import { ventSeconds, type BarrelHeat } from "../weapon-heat";
import type { CombatFeedback } from "../combat-feedback";
import { deathAdvice } from "../death-advice";
import { DeathNext } from "../death-next";
import type { FirstBattle } from "../first-battle";
import { type FirstBattleView, firstStepHTML } from "./first-battle-view";
import { enemyAhead, hue, ownThenEnemy } from "../team-colors";
import type { TrainingSession } from "../training";
import type { TrainingPack } from "../training-pack";
import { trainingStations } from "../training-map";
import { captureSpeed } from "../combat-rules";
import { canDropEmptyFlame, flameRules, nearestFlame } from "../flamethrower";
import { nearestDrop } from "../weapon-drops";
import { nearSlide } from "../timber-slides";
import { comingAboard } from "../section-ride";
import { machineLabel, nearbySidecar, rideOf, rulesOf, seatLabel } from "../sidecar";
import { scoped, type Loadout } from "../loadouts";
import { kitName } from "../loadout-picker";
import { ClassLine } from "./class-view";
import { spyNotices, spyPrompt } from "./spy-view";
import { equipmentNames } from "../soldier-classes";
import { masteryFor, masteryOffered } from "../class-mastery";
import { masteryWords } from "../mastery-words";
import { fittingNear } from "../fitting-near";
import { ClassHints } from "../class-hint";
import { phoneVisit } from "../phone-visit";
import { keyLabel, type ControlAction } from "../controls";
import type { HintSituation } from "../control-hints";
import { sighted } from "../player-view";
import { lmgBrace } from "../lmg-handling";
import { spreadRingRadius } from "../spread-reticle";
import type { SpreadRing } from "./spread-ring";
import { deploymentPoints } from "../deployment";
import { mateDeploy, playerSquad, squadSpawnRules } from "../player-squads";
import { weaponProfiles } from "../weapons";
import { sectionRoster } from "./section-view";
import { horseHealth, ridePanel, ridePrompt } from "../cavalry/hud";
import { missionClock, missionLabels, missionPrompt, missionStrip } from "./mission-view";
import { plateBar } from "./iron-view";
import { valourMeter, type ValourView } from "./valour-view";
import { valourReady } from "../valour";
import { turnOf } from "../gunner-turn";
import type { ArtilleryMap } from "../artillery-map";
import {
  type ArtilleryReadyWatch,
  artilleryReadiness,
  dangerBanner,
  readyBanner,
  strikeBanner,
  type ArtilleryBanner,
} from "../artillery-prompt";
import type { Minimap } from "../minimap";
import type { BotDebugView } from "../bot-debug";
import { frontLineAmmoShown, frontLineFlagShown, quietHud } from "../hud-preset";
import { flagContains } from "../domination";
import type { Renderer } from "../rendering";
import { floorsApart } from "../stairways";
import type { Game } from "../simulation";
import type { Sector, Soldier } from "../sim-types";
import { trenchClub } from "../close-quarters";
import { bodyInReach } from "../missions/bodies";
import { weaponName } from "../weapon-stats";
import { musterCount, musterOf } from "../muster";
import { chargePromptReady, someoneToCharge, whistleReadyIn } from "../charge";
import { kickTarget } from "../kick";
import { meleeReach, meleeReady, meleeRules } from "../melee";
import { playBreath } from "../melee-audio";
import type { BattleAudio } from "../battle-audio";
import { weaponAim } from "../recoil";
import { careHud, dressingHint } from "../downed-hud";
import { periscopeRaised } from "../periscope";
import { mantleLanding, dist, groundHeight, beyondPlayArea } from "../map";
import { boundaryCountdown } from "../boundary";
import { carriedFlag } from "../ctf";
import { flagLoad } from "../flag-job-state";
import { type CtfAnnouncer, ctfDeployLine, ctfLabels, ctfPrompt, ctfStrip } from "../ctf-hud";
import { gasMap } from "../gas";
import { type GasScreen, gasNotice, gasStatus } from "../gas-ui";
import { flagStatus, laneDeploy } from "../offensive";
import { aboveJob, aboveSights, bearingTo, clearOfOthers, edgePoint, markerRoom, objectiveVerb, offScreen } from "../objective-markers";
import { type OffensiveNotices, offensiveClock, offensiveFlagNote, offensiveStrip, padlock } from "../offensive-hud";
import { flagJobMark, flagJobPrompt, flagJobRingNote, flagJobTask } from "../flag-jobs-view";
import { ordersFlagNote, ordersPrompt } from "../orders-hud";
import { finalPhase } from "../reinforcements";
import { type ReinforcementNotices, outOfReinforcements, reinforcementTally } from "../reinforcement-hud";
import type { Spectator } from "../spectate";
import { shownName } from "../soldier-names";
import { casualtyNote, deployNotice, type SoldierIdentity } from "../soldier-record";
import { crewTank } from "../tanks";
import { tankPanel, tankPrompt } from "../tank-hud";
import { firesRifleGrenades } from "../rifle-grenade";
import { aimName, fireName, inputNames, pauseName } from "../input-names";

// What these read and write of the page's state (src/main.ts).
/** Both sides' scores, yours first, and the clock, as the header and the pause page show them. */
export function matchFigures(g: Game): { ours: number; theirs: number; clock: string } {
  if (g.horde) return hordeFigures(g);
  const [own, enemy] = ownThenEnemy(g),
    t = Math.ceil((g.duration - g.tick) / 30);
  const clock = g.mission
    ? missionClock(g)
    : g.offensive || g.orders
      ? offensiveClock(g)
      : `${Math.floor(t / 60)
          .toString()
          .padStart(2, "0")}:${(t % 60).toString().padStart(2, "0")}`;
  // Hold the Line counts waves beaten against the men still to be beaten.
  return g.hold ? { ours: g.hold.wave - 1, theirs: holdLeft(g), clock } : { ours: g.scores[own], theirs: g.scores[enemy], clock };
}

export interface HudHost {
  readonly artilleryNotice: string;
  readonly artilleryNoticeUntil: number;
  readonly artilleryWatch: ArtilleryReadyWatch;
  /** His field glasses are up. */
  readonly glasses: boolean;
  readonly valourView: ValourView;
  readonly audio: BattleAudio | undefined;
  readonly battleSidebar: HTMLElement;
  readonly botDebug: BotDebugView | undefined;
  readonly boundaryNotice: HTMLDivElement;
  readonly callout: string;
  readonly calloutUntil: number;
  readonly chargeVignette: HTMLElement;
  readonly chosenLoadout: Loadout;
  readonly combatFeedback: CombatFeedback;
  readonly firstBattle: FirstBattle;
  readonly firstBattleView: FirstBattleView;
  readonly coopMode: boolean;
  readonly ctfAnnouncer: CtfAnnouncer;
  readonly damageUntil: number;
  displayedFeed: string;
  readonly displayedHud: Partial<
    Record<"combat" | "notices" | "training" | "trainingAction" | "health" | "ammo" | "capture" | "sectors", string>
  >;
  displayedIdentity: string;
  displayedScoreboard: string;
  readonly el: (id: string) => HTMLElement;
  readonly emptyFlameNotice: HTMLDivElement;
  readonly flagNotice: HTMLDivElement;
  readonly jobNotice: HTMLDivElement;
  readonly jobNotices: JobNotices;
  readonly game: Game;
  readonly gasScreen: GasScreen;
  readonly spreadRing: SpreadRing;
  readonly gasWarning: HTMLDivElement;
  readonly heatGauge: (b: BarrelHeat) => string;
  readonly held: (
    action:
      | "forward"
      | "backward"
      | "left"
      | "right"
      | "sprint"
      | "crouch"
      | "reload"
      | "melee"
      | "grenade"
      | "smoke"
      | "mantle"
      | "tactical"
      | "view"
      | "scoreboard"
      | "primary"
      | "sidearm"
      | "interact"
      | "emplace"
      | "whistle"
      | "valour"
      | "mask"
      | "salute"
      | "rally"
      | "prone",
  ) => boolean;
  readonly hudTargets: {
    combat: () => HTMLDivElement;
    notices: () => HTMLDivElement;
    training: () => HTMLElement;
    trainingAction: () => HTMLElement;
    health: () => HTMLElement;
    ammo: () => HTMLElement;
    capture: () => HTMLElement;
    sectors: () => HTMLElement;
  };
  readonly identityNotice: HTMLDivElement;
  readonly identityNoticeUntil: number;
  readonly killFeed: HTMLElement;
  readonly killNotice: HTMLDivElement;
  readonly lives: SoldierIdentity[];
  readonly map: MapDefinition;
  readonly markLayer: MarkLayer;
  readonly minimap: Minimap;
  nextChargeBreath: number;
  readonly noteOpenBattle: (now: number, force?: boolean) => void;
  readonly offensiveNotices: OffensiveNotices;
  readonly params: URLSearchParams;
  paused: boolean;
  readonly periscopeNotice: HTMLDivElement;
  readonly periscopeNoticeUntil: number;
  readonly resupplyNoticeUntil: number;
  readonly resupplyNoticeText: string;
  readonly preferredFirstPerson: boolean;
  readonly reinforcementNotice: HTMLDivElement;
  readonly reinforcementNotices: ReinforcementNotices;
  readonly reinforcementTallyBox: HTMLElement;
  readonly renderer: Renderer;
  readonly root: HTMLDivElement;
  readonly settings: ControlSettings;
  readonly showArtilleryBanner: (banner: ArtilleryBanner | null) => void;
  readonly spectateLabel: HTMLDivElement;
  readonly spectator: Spectator;
  spectateStep: number;
  readonly table: () => string;
  readonly tacticalMap: ArtilleryMap;
  readonly tankHit: { kind: string; text: string; until: number } | undefined;
  /** Basic training with a squad: there is no session of this page's own. */
  readonly drill: boolean;
  readonly training: TrainingSession | undefined;
  readonly trainingPack: TrainingPack | undefined;
  readonly trainingAction: HTMLElement;
  readonly trainingOverlay: HTMLElement;
  readonly updateControlHints: (situation?: HintSituation) => void;
}

const classLines = new ClassLine();
export function hud(host: HudHost, now: number) {
  host.noteOpenBattle(now);
  if (host.botDebug && !coopState.client) {
    const me = host.game.localPlayer,
      look = weaponAim(me).yaw;
    host.botDebug.draw(host.game, { x: me.x + Math.sin(look) * 20, z: me.z - Math.cos(look) * 20 });
  }
  // Build this tick's HUD markup first and touch the DOM only where it changed:
  // rewriting unchanged innerHTML every 50 ms reparses and relayouts it.
  const staged: Partial<Record<keyof typeof host.hudTargets, string>> = {};
  let deferredCountdown = "";
  const p = host.game.localPlayer;
  const playing = !host.paused && !host.held("scoreboard");
  const aimingScope = p.hp > 0 && !host.paused && !host.tacticalMap.open && scoped(p) && sighted(p, host.game.tick, true);
  const periscopeView = p.hp > 0 && !host.paused && !host.tacticalMap.open && periscopeRaised(p);
  // The bayonet reach cue (src/melee.ts): an enemy V would strike right now.
  const meleeCue =
    playing &&
    p.hp > 0 &&
    !host.tacticalMap.open &&
    !periscopeView &&
    !aimingScope &&
    !p.unarmed &&
    p.tank === undefined &&
    p.mountedGun === undefined &&
    !(host.game.ctf && carriedFlag(host.game, p)) &&
    !flagLoad(host.game, p) &&
    meleeReady(host.game, p)
      ? meleeReach(host.game, p)
      : undefined;
  // A spy in his own army's coat is not given away by it (src/spy.ts).
  const meleeTarget = meleeCue?.target && !meleeCue.target.coat ? meleeCue : undefined;
  // A player's charge (src/melee.ts meleeRules.rush): the breath left, the
  // closing vignette and the breathing that quickens as it runs out.
  const charging = playing && p.hp > 0 && p.melee?.kind === "charge" && !p.melee.struck && host.game.humanPlayerIds.includes(p.id);
  const chargeAge = charging ? (host.game.tick - p.melee!.startTick) / meleeRules.rush.maxTicks : 0;
  const chargeBreath = Math.max(0, 1 - chargeAge);
  host.chargeVignette.style.opacity = charging ? (0.45 + 0.5 * Math.min(1, chargeAge)).toFixed(2) : "0";
  if (charging && host.audio && now >= host.nextChargeBreath) {
    playBreath(host.audio, Math.min(1, chargeAge), undefined, p.id);
    host.nextChargeBreath = now + 720 - 300 * Math.min(1, chargeAge);
  } else if (!charging) host.nextChargeBreath = 0;
  // A newcomer sees what he needs to reach and take his first flag; the rest comes in after it.
  const plain = host.firstBattle.plain(host.game);
  const mirrorText = host.paused
    ? ""
    : now < host.periscopeNoticeUntil
      ? "PERISCOPE BROKEN · AIM NORMALLY"
      : now < host.resupplyNoticeUntil
        ? host.resupplyNoticeText
        : spyNotices.now(now) && playing
          ? spyNotices.now(now)
          : playing && !plain && !host.firstBattle.teachingShot
            ? classLines.now(
                host.game,
                now,
                {
                  interact: keyLabel(host.settings.bindings.interact),
                  emplace: keyLabel(host.settings.bindings.emplace),
                  grenade: keyLabel(host.settings.bindings.grenade),
                },
                host.chosenLoadout,
              )
            : "";
  if (host.periscopeNotice.textContent !== mirrorText) host.periscopeNotice.textContent = mirrorText;
  const clearHUD = playing && !host.tacticalMap.open;
  const practice = !!host.training || host.drill;
  const frontLine = frontLinePreset(host);
  host.root.classList.toggle("hud-frontline", frontLine);
  const quiet = quietHud({
    preset: host.settings.hud,
    practice,
    tick: host.game.tick,
    now,
    peekUntil: buttons.ammoPeekUntil,
  });
  host.root.classList.toggle("hud-quiet", quiet);
  host.root.classList.toggle("dead", p.hp <= 0);
  // The card is rebuilt only when it changes; its countdown ticks in place and
  // the notices keep one live region, so screen readers aren't re-read the card.
  const combat = playing
    ? host.combatFeedback.parts(
        host.game,
        host.renderer.deathView?.yaw ?? weaponAim(p).yaw,
        p.hp <= 0 && !host.game.mission
          ? comeBackFor(host, plain) + (classHintLine(host, p) || nextTime(host, p)) + deploymentChoice(host, p) + nextKitLine(host, p)
          : "",
        p.hp <= 0 && host.lives.length ? casualtyNote(host.lives.at(-1)!) : "",
        // His advice takes the place of the score with his killer.
        !host.firstBattle.learning,
      )
    : { view: "", countdown: "", notices: "" };
  staged.combat = combat.view;
  staged.notices = combat.notices;
  deferredCountdown = combat.countdown;
  const identityText =
    playing && !host.tacticalMap.open && p.hp > 0 && host.lives.length > 0 && host.game.tick < host.identityNoticeUntil
      ? deployNotice(host.lives.at(-1)!) + (host.game.ctf ? ctfDeployLine(host.game) : "")
      : "";
  if (identityText !== host.displayedIdentity) host.identityNotice.innerHTML = host.displayedIdentity = identityText;
  // Through a scope or periscope the kill feed stays (players asked to see
  // their kills land); the stylesheet hides the minimap there instead.
  host.battleSidebar.hidden = !clearHUD || frontLine;
  if (!host.battleSidebar.hidden) {
    if (!aimingScope && !periscopeView) {
      host.minimap.update(host.game, !host.game.mission && host.game.scoring !== "eliminations" && (!practice || !!host.training?.combat));
    }
    const feed = (host.game.ctf ? host.ctfAnnouncer.killFeed(host.game) : "") + host.combatFeedback.killFeed(host.game);
    if (feed !== host.displayedFeed) {
      host.killFeed.innerHTML = host.displayedFeed = feed;
    }
  }
  const confirmation = clearHUD ? host.combatFeedback.killConfirmation(host.game) : "";
  if (host.killNotice.textContent !== confirmation) host.killNotice.textContent = confirmation;
  const flagLine = clearHUD && host.game.ctf ? host.ctfAnnouncer.notice(host.game) : "";
  if (host.flagNotice.innerHTML !== flagLine) host.flagNotice.innerHTML = flagLine;
  host.root.classList.toggle("flag-carrier", p.hp > 0 && ((!!host.game.ctf && !!carriedFlag(host.game, p)) || !!flagLoad(host.game, p)));
  const countdown = boundaryCountdown(host.game, p),
    outside = !host.paused && p.hp > 0 && countdown !== null && beyondPlayArea(p.x, p.z, host.game.map) > 0,
    boundaryText = outside ? `TURN BACK · ${countdown || "SHELLS COMING"}` : "";
  if (host.boundaryNotice.textContent !== boundaryText) host.boundaryNotice.textContent = boundaryText;
  const gasLine = host.paused ? { text: "", danger: false } : gasNotice(host.game, p, keyLabel(host.settings.bindings.mask));
  const canDropFlame = clearHUD && canDropEmptyFlame(host.game, p);
  const emptyFlameText = canDropFlame ? `OUT OF FUEL · PRESS ${keyLabel(host.settings.bindings.interact)} TO DROP` : "";
  if (host.emptyFlameNotice.textContent !== emptyFlameText) host.emptyFlameNotice.textContent = emptyFlameText;
  host.gasScreen.update(host.game, p, host.preferredFirstPerson && !host.renderer.deathView, !host.paused && !host.tacticalMap.open);
  host.root.classList.toggle("out-of-bounds", outside);
  host.offensiveNotices.tick(host.game, now);
  const attackNotice = host.paused ? "" : host.offensiveNotices.text(now);
  const tally = practice || (plain && !finalPhase(host.game)) ? "" : reinforcementTally(host.game),
    notice = host.paused ? "" : attackNotice || host.reinforcementNotices.text(now);
  if (host.reinforcementTallyBox.innerHTML !== tally) host.reinforcementTallyBox.innerHTML = tally;
  if (host.reinforcementNotice.textContent !== notice) host.reinforcementNotice.textContent = notice;
  host.reinforcementNotice.classList.toggle(
    "urgent",
    attackNotice ? host.offensiveNotices.urgent(now) : host.reinforcementNotices.urgent(now),
  );
  const job = host.paused ? undefined : host.jobNotices.show(host.game, keyLabel(host.settings.bindings.rally), now),
    jobHTML = job?.html ?? "";
  if (host.jobNotice.innerHTML !== jobHTML) host.jobNotice.innerHTML = jobHTML;
  host.jobNotice.classList.toggle("urgent", !!job?.urgent);
  host.renderer.spectating = host.spectator.update(host.game, host.paused ? 0 : host.spectateStep);
  host.spectateStep = 0;
  const watched = host.renderer.spectating === null ? undefined : host.game.players[host.renderer.spectating];
  const watching = watched && !host.paused ? watchLine(host.game, watched) : "";
  if (host.spectateLabel.innerHTML !== watching) host.spectateLabel.innerHTML = watching;
  host.el("reticle").classList.toggle("hidden", sighted(p, host.game.tick, true) && !scoped(p) && !periscopeView);
  host.el("reticle").classList.toggle("melee-reach", !!meleeTarget);
  host.spreadRing.aim(
    host.paused || host.tacticalMap.open || host.renderer.deathView
      ? 0
      : Math.round(
          spreadRingRadius(
            p,
            host.game.tick,
            host.renderer.camera.camera!.fov,
            innerHeight,
            true,
            p.weapon === "machineGun" ? lmgBrace(p, host.game.map) : undefined,
          ),
        ),
    now,
  );
  // Your side's score sits on the left in blue, the enemy's on the right in red.
  const [ownSide] = ownThenEnemy(host.game),
    figures = matchFigures(host.game);
  let score = [String(figures.ours), String(figures.theirs), practice ? "TRAINING" : figures.clock];
  host.root.classList.toggle("on-mission", !!host.game.mission);
  staged.sectors = host.game.mission
    ? missionStrip(host.game, host.settings)
    : host.game.ctf
      ? ctfStrip(host.game)
      : host.game.offensive || host.game.orders || host.game.horde
        ? offensiveStrip(host.game)
        : host.game.scoring === "eliminations"
          ? '<span class="sector">MOST KILLS WINS</span>'
          : (host.game.scoring === "domination"
              ? `<span class="mode-tag domination-mode">DOMINATION<small>FIRST TO ${host.game.scoreLimit}</small></span>`
              : "") +
            shownFlags(host.game)
              .map(
                (s) =>
                  `<span class="sector flag-sector${oldReport(host.game, s) ? " old-report" : ""} ${s.contested ? "contested" : s.owner ? hue(host.game, s.owner) : ""}" title="${s.id}${s.name ? " · " + s.name : ""} · ${s.contested ? "Contested · scoring paused" : s.owner ? (s.owner === ownSide ? "Held by your side" : "Held by the enemy") : "Neutral"}${oldReport(host.game, s)}">${s.id}<div class="bar"><i class="${enemyAhead(s.control, ownSide) ? "redbar" : ""}" style="width:${Math.abs(s.control) * 100}%"></i></div></span>`,
              )
              .join("");
  if (host.drill || host.training?.basic) {
    // The last assault counts men still on their feet; the flag strip is a battle's own.
    const left = (team: Soldier["team"]) => String(host.game.players.filter((q) => q.team === team && q.hp > 0).length);
    score = [left("blue"), left("red"), "MEN LEFT"];
    host.trainingOverlay.hidden = host.trainingAction.hidden = true;
  } else if (host.training?.shoot) {
    host.trainingOverlay.hidden = host.trainingAction.hidden = true;
  } else if (host.training) {
    score = [String(host.training.completed), String(trainingStations.length), "TRAINING"];
    staged.sectors = '<span class="mode-tag">FIELD EXERCISES<small>NO TIME LIMIT</small></span>';
    host.trainingOverlay.hidden = !clearHUD;
    host.trainingAction.hidden = !clearHUD || p.hp <= 0 || host.training.free || host.params.has("overview");
    if (!host.trainingOverlay.hidden) staged.training = host.trainingPack!.trainingHUD(host.training, host.game);
    if (!host.trainingAction.hidden) staged.trainingAction = host.trainingPack!.trainingPrompt(host.training, host.game, host.settings);
  }
  ["blue", "red", "clock"].forEach((id, i) => setText(host.el(id), score[i]));
  staged.health = `${sectionRoster(host.game, keyLabel(host.settings.bindings.order), p.yaw, p.pitch)}${quiet && p.hp >= 100 ? "" : `<small>HEALTH</small><strong>${Math.ceil(p.hp)}</strong><div class="bar"><i style="width:${p.hp}%"></i></div>`}${plateBar(p)}${host.game.tick < p.protectedUntil && p.hp > 0 ? "<small>YOU CAN'T BE HURT YET</small>" : ""}${(quiet || plain) && !valourReady(p) && !host.valourView.earning(now) ? "" : valourMeter(host.game, p, keyLabel(host.settings.bindings.valour))}`;
  host.root.classList.toggle("scoped", aimingScope);
  host.root.classList.toggle("periscope", periscopeView);
  const busy = weaponState(host.game, p);
  const raid = host.map.mission?.raid;
  staged.ammo = `${classLine(host, p, plain)}<small>${p.slung ? trenchClub : weaponName(p.weaponId ?? weaponProfiles[p.weapon].label)}</small>${p.slung ? "" : `<strong>${Math.max(0, p.ammo - (coopState.client?.fire.unconfirmed ?? 0))}<em> / ${p.reserve}</em></strong>`}${busy ? `<small>${busy}</small>` : ""}${p.weapon === "machineGun" && !p.slung && p.hp > 0 && !p.reloadAt ? host.heatGauge(p.barrel) : ""}<small>${keyLabel(host.settings.bindings.grenade)} · GRENADES ${p.grenades}　 ${keyLabel(host.settings.bindings.smoke)} · ${raid ? "TINS" : "SMOKE"} ${p.smokes}</small>${raid && p.club && p.equippedSlot !== "sidearm" ? `<small>${keyLabel(host.settings.bindings.primary)} · ${p.slung ? "RIFLE" : "CLUB"}</small>` : ""}${firesRifleGrenades(p) && !plain ? `<small>AIM + ${keyLabel(host.settings.bindings.grenade)} · RIFLE GRENADES ${p.rifleGrenades ?? 0}</small>` : ""}`;
  // Training holds the guns back with a date that never comes: no countdown to show.
  const gunsHeld = host.game.artillery.readyAt[p.team] === Number.MAX_SAFE_INTEGER;
  const readyIn = Math.max(0, Math.ceil((host.game.artillery.readyAt[p.team] - host.game.tick) / 30));
  const flareIn = Math.max(0, Math.ceil((host.game.flares.readyAt[p.team] - host.game.tick) / 30));
  const flaresLeft = host.game.flares.left?.[p.team];
  const whistleIn = Math.ceil(whistleReadyIn(host.game, p.team) / 30);
  const forming = musterOf(host.game, p),
    line = forming && musterCount(host.game, forming);
  // On his own, or with only other players by him, there is nobody to answer it.
  const heard = !host.game.mission || host.game.players.some((q) => q.team === p.team && q.hp > 0 && !isPlayer(host.game, q));
  if (!line && !quiet && !plain && !raid && heard)
    staged.ammo += `<small>${keyLabel(host.settings.bindings.whistle)} · CALL A CHARGE${whistleIn ? ` · ${whistleIn}s` : ""}</small>`;
  const battery = artilleryReadiness(host.game, p);
  // Ready guns have their banner and their key in the strip; at night this line counts the flares.
  if ((!quiet && !plain) || host.game.map.night)
    staged.ammo += `<small${battery.ready ? ' class="artillery-ready"' : ""}>${keyLabel(host.settings.bindings[host.game.map.artillery === false ? "tactical" : "glasses"])} · ${
      host.game.map.artillery === false
        ? `MAP${host.game.map.night && !raid ? ` · ${flaresLeft === undefined ? "FLARE" : `FLARES ${flaresLeft}`}${flaresLeft === 0 ? "" : ` · ${flareIn ? flareIn + "s" : "READY"}`}` : ""}`
        : `${battery.ready ? "CALL ARTILLERY · READY" : `ARTILLERY ${gunsHeld ? "NOT READY" : readyIn ? readyIn + "s" : "FIRING"}`}${host.game.map.night ? ` · FLARE ${flareIn ? flareIn + "s" : "READY"}` : ""}`
    }</small>`;
  // Someone new hears of the guns once he has killed somebody. At a mounted gun neither key works, so it waits until he gets off.
  const { fought, learning } = host.firstBattle,
    toCall = !(plain && !fought) && p.mountedGun === undefined && !p.aloft;
  if (!host.paused && host.artilleryWatch.update(host.game, p, now, practice || !toCall, learning)) host.audio?.fieldTelephone("ready");
  // Opening the map or raising the glasses answers the prompt; it does not come back afterwards.
  if (host.tacticalMap.open || host.glasses) host.artilleryWatch.answer();
  const onMap = p.tank !== undefined || !!rideOf(host.game, p);
  host.showArtilleryBanner(
    !playing || host.tacticalMap.open || p.hp <= 0
      ? null
      : (dangerBanner(host.game, p, keyLabel(host.settings.bindings.prone)) ??
          strikeBanner(host.game, p) ??
          (line
            ? {
                tone: "ready" as const,
                title: `${line.up} OF ${line.all} MEN READY`,
                detail: `${keyLabel(host.settings.bindings.whistle)} TO GO`,
              }
            : null) ??
          host.valourView.banner(host.game, p, keyLabel(host.settings.bindings.valour), now) ??
          (now < host.artilleryWatch.until ? readyBanner(keyLabel(host.settings.bindings[onMap ? "tactical" : "glasses"]), onMap) : null)),
  );
  const maskLine = gasMap(host.game.map) ? gasStatus(host.game, p, keyLabel(host.settings.bindings.mask)) : "";
  if (maskLine) staged.ammo += `<small>${maskLine}</small>`;
  host.tacticalMap.update();
  setText(
    host.el("artillery-status"),
    now < host.artilleryNoticeUntil ? host.artilleryNotice : now < host.calloutUntil ? host.callout : "",
  );
  const sector =
    host.game.scoring !== "eliminations" && !host.game.ctf
      ? host.game.sectors.find((s) => (host.game.scoring === "domination" ? flagContains(host.game, p, s) : dist(s, p) <= 8))
      : undefined;
  if (sector && !quiet)
    staged.health += `<small>FLAG ${sector.id}${sector.name ? " · " + sector.name.toUpperCase() : ""} · ${sector.contested ? "BOTH SIDES HERE" : !sector.owner ? "NOBODY'S" : sector.owner === p.team ? "YOURS" : "ENEMY"}</small>`;
  const ledge =
    host.map.terrain &&
    !host.game.mission?.result &&
    !p.mantle &&
    !p.hop &&
    !p.fall &&
    mantleLanding(p, { x: Math.sin(p.yaw), z: -Math.cos(p.yaw) }, host.game.map);
  const chargeReady = chargePromptReady(host.game, p) && (practice || someoneToCharge(host.game, p));
  staged.capture =
    p.hp <= 0
      ? outOfReinforcements(host.game, p)
        ? "<h2>NO LIVES LEFT</h2>"
        : `<h2>YOU DIED</h2><p>Back in ${Math.ceil((p.respawnAt - host.game.tick) / 30)}s</p>`
      : p.mantle
        ? "<small>CLIMBING</small>"
        : ledge && !(host.game.scoring === "domination" && sector)
          ? `<small>${keyLabel(host.settings.bindings.mantle)} · CLIMB</small>`
          : p.melee?.kind === "charge" && !p.melee.struck
            ? `<small class="charge-prompt">BAYONET CHARGE · KEEP RUNNING</small><div class="bar"><i style="width:${Math.round(chargeBreath * 100)}%"></i></div>`
            : meleeTarget && !chargeReady
              ? `<small class="charge-prompt">${keyLabel(host.settings.bindings.melee)} · ${meleeTarget.kind === "takedown" ? "TAKE HIM DOWN" : meleeTarget.kind === "bayonet" ? "BAYONET" : meleeTarget.kind === "club" ? "CLUB" : "RIFLE BUTT"}${meleeTarget.kind !== "takedown" && kickTarget(host.game, p) ? ` · ${keyLabel(host.settings.bindings.mantle).toUpperCase()} · KICK` : ""}</small>`
              : chargeReady
                ? `<small class="charge-prompt">${keyLabel(host.settings.bindings.melee)} · BAYONET CHARGE</small>`
                : sector
                  ? `<small>${flagPrompt(host.game, p, sector)}${!phoneVisit.on && !host.game.offensive && !sector.contested && sector.owner !== p.team && (sector.capturers ?? 0) > 1 ? ` · ×${captureSpeed(sector.capturers!)} SPEED` : ""}</small><div class="bar"><i class="${enemyAhead(sector.control, p.team) ? "redbar" : ""}" style="width:${Math.abs(sector.control) * 100}%"></i></div>`
                  : "";
  const carryPrompt = host.game.ctf && !p.mantle ? ctfPrompt(host.game, p) : "";
  if (carryPrompt) staged.capture = carryPrompt + (ledge ? `<small>${keyLabel(host.settings.bindings.mantle)} · CLIMB</small>` : "");
  const gun = mountedGun(host.game, p);
  const nearby = p.hp > 0 && !gun && !canDropFlame && host.game.emplacements.size ? nearbyGun(host.game, p) : undefined;
  const deployKey = keyLabel(host.settings.bindings.emplace),
    useKey = keyLabel(host.settings.bindings.interact);
  const placement = buttons.building ? undefined : host.renderer.machineGunPreview;
  if (gun?.mortar) {
    const aim = mortarAim(host.game, gun),
      refused = mortarTargetBlocked(host.game, aim);
    const loading = refused
      ? "TOO CLOSE TO A SPAWN"
      : gun.ammo === 0
        ? "NO BOMBS · MORE AFTER YOU DIE"
        : host.game.tick < gun.readyAt
          ? `SETTING UP · ${((gun.readyAt - host.game.tick) / 30).toFixed(1)}s`
          : host.game.tick < gun.nextShot
            ? `LOADING · ${((gun.nextShot - host.game.tick) / 30).toFixed(1)}s`
            : `READY · ${fireName()} FIRE`;
    const traverse = 50 + ((gun.yaw - gun.baseYaw) / emplacementRules.traverse) * 50;
    const key = (action: ControlAction) => keyLabel(host.settings.bindings[action]);
    staged.ammo =
      `<small>${gun.weaponId} · ${Math.ceil(gun.hp)} HEALTH</small><strong>${gun.ammo}<em> / ${mortarRules.bombs} BOMBS</em></strong>` +
      `<small class="mortar-card">${Math.round(gun.mortar.range)} m AWAY · LANDS IN ${(flightTicks(gun.mortar.range) / 30).toFixed(1)} s · ±${mortarSpread(gun).toFixed(1)} m</small>` +
      `<small${refused ? ' class="mortar-refused"' : ""}>${loading}</small><div class="gun-traverse" aria-label="Mortar traverse"><i style="left:${traverse}%"></i></div>` +
      `<small>${key("forward")}/${key("backward")} · FARTHER / CLOSER　 HOLD ${aimName()} · MAP</small><small>${useKey} · STAND UP</small>`;
  } else if (gun?.field) {
    const field = gun.field,
      spec = fieldGunSpecs[field.model];
    const loaded = field.loaded ? field.loaded.toUpperCase() : "—";
    const state = gun.reloadAt
      ? `LOADING ${field.shell.toUpperCase()} · ${((gun.reloadAt - host.game.tick) / 30).toFixed(1)}s${field.assisted ? " · FRIEND HELPING" : ""}`
      : `${loaded} LOADED · ${fireName()} FIRE`;
    const other = field.shell === "ap" ? "HE" : "AP";
    staged.ammo =
      `<small>${spec.name} · ${Math.ceil(gun.hp)} HEALTH</small><strong>${loaded}<em> ${field.shell === "ap" ? "FOR TANKS" : "FOR SOLDIERS"} NEXT</em></strong>` +
      `<small>${state}</small><small>${keyLabel(host.settings.bindings.reload)} · LOAD ${other}　 ${useKey} · STAND UP</small>`;
  } else if (gun) {
    const loading = gun.reloadAt
      ? `RELOADING · ${((gun.reloadAt - host.game.tick) / 30).toFixed(1)}s`
      : gun.barrel.overheated
        ? `TOO HOT · COOLING ${ventSeconds(gun.barrel).toFixed(1)}s`
        : "HOLD TO FIRE";
    const traverse = 50 + ((gun.yaw - gun.baseYaw) / emplacementRules.traverse) * 50;
    staged.ammo = `<small>${gun.weaponId} · ${Math.ceil(gun.hp)} HEALTH</small><strong>${gun.ammo}<em> / ${gun.reserve}</em></strong><small>${loading}</small>${host.heatGauge(gun.barrel)}<div class="gun-traverse" aria-label="Gun traverse"><i style="left:${traverse}%"></i></div><small>${useKey} · GET OFF</small>`;
  } else if (placement) {
    staged.capture = placement.valid
      ? `<small>${fireName()} · SET UP ${emplacementWeapon(p, host.game.map.era).toUpperCase()}　 ${deployKey} · CANCEL</small>`
      : `<small>${placement.reason}　 ${deployKey} · CANCEL</small>`;
  } else if (nearby) {
    const setup = nearby.readyAt - host.game.tick;
    const pack = nearby.owner === p.id && kitOwns(p, nearby) ? `　 ${deployKey} · PICK UP` : "";
    const action =
      setup > 0
        ? `SETTING UP · ${(setup / 30).toFixed(1)}s`
        : nearby.operator !== undefined
          ? "IN USE"
          : nearby.field
            ? `${useKey} · USE FIELD GUN`
            : `${useKey} · USE ${nearby.mortar ? "MORTAR" : "MACHINE GUN"}${pack}`;
    staged.capture = `<small>${action}</small>`;
  } else if (p.hp > 0 && setsUpKit(p)) {
    const mortar = p.loadout === "mortar",
      packed = p.packedEmplacement;
    staged.ammo += `<small>${
      p.emplacementLost
        ? `${mortar ? "MORTAR" : "GUN"} LOST · NEW ONE AFTER YOU DIE`
        : host.game.emplacements.has(p.id)
          ? `${deployKey} · PICK UP ${mortar ? "MORTAR" : "GUN"} WHEN NEAR IT`
          : `${deployKey} · ${mortar ? `SET UP MORTAR · ${packed?.ammo ?? mortarRules.bombs} BOMBS` : "SET UP GUN"}`
    }</small>`;
  }
  if (!gun && !buttons.building && canOpenBuilding(host.game, p) && !host.game.hold)
    staged.ammo += `<small>SUPPLIES ${suppliesOf(p)}${suppliesOf(p) ? ` · ${deployKey} · BUILD` : " · MORE AFTER YOU DIE"}</small>`;
  const loading = !gun && !nearby && p.hp > 0 ? loadingFor(host.game, p) : undefined;
  if (loading) staged.capture = `<small>STAY HERE · YOU MAKE THIS GUN FIRE FASTER</small>`;
  const pickup = !gun && !nearby && !placement && p.hp > 0 && p.flameKit === undefined && nearestFlame(host.game, p);
  if (pickup)
    staged.capture = `<small>${keyLabel(host.settings.bindings.interact)} · SWAP FOR FLAMETHROWER · ${(pickup.fuel / 30).toFixed(1)}s FUEL</small>`;
  // A weapon on the ground within reach: take it in place of the primary.
  const ground =
    !gun && !nearby && !placement && !pickup && !crewTank(host.game, p) && !bodyInReach(host.game, p)
      ? nearestDrop(host.game, p)
      : undefined;
  if (ground) {
    const rounds = ground.weapon.ammo + ground.weapon.reserve;
    if (ground.weapon.kind === "club")
      staged.capture = `<small><b>${keyLabel(host.settings.bindings.interact)} · TAKE CLUB</b> · ${keyLabel(host.settings.bindings.melee)} SWINGS IT</small>`;
    else
      staged.capture = `<small><b>${keyLabel(host.settings.bindings.interact)} · SWAP FOR ${weaponName(ground.weapon.id).toUpperCase()}</b> · ${rounds ? `${rounds} ROUNDS` : "EMPTY"}</small>`;
  }
  const crewed = p.hp > 0 ? crewTank(host.game, p) : undefined;
  if (crewed) {
    const key = (action: ControlAction) => keyLabel(host.settings.bindings[action]);
    staged.ammo =
      tankPanel(host.game, p, {
        interact: useKey,
        forward: key("forward"),
        backward: key("backward"),
        left: key("left"),
        right: key("right"),
      }) + (maskLine ? `<small>${maskLine}</small>` : "");
    staged.capture = "";
  } else if (!gun && !nearby && !placement && !pickup && !ground && !canDropFlame && p.hp > 0 && host.game.tanks.list.length) {
    const prompt = tankPrompt(host.game, p, useKey);
    if (prompt) staged.capture = prompt;
  }
  // The patrol car (src/sidecar.ts): a seat in reach, or the ride.
  const ride = p.hp > 0 ? rideOf(host.game, p) : undefined;
  if (ride) {
    const { bike, seat } = ride,
      key = (action: ControlAction) => keyLabel(host.settings.bindings[action]);
    const kmh = Math.round(Math.abs(bike.speed) * 3.6);
    const head = `<small>${machineLabel(bike)} · ${seatLabel[seat]} · ${Math.ceil((bike.hp / rulesOf(bike).hp) * 100)}%</small>`;
    if (seat === "driver")
      staged.ammo = `${head}<strong>${kmh}<em> km/h</em></strong><small>${key("forward")} · DRIVE WHERE YOU LOOK　 ${key("backward")} · BRAKE / BACK　 ${useKey} · GET OFF</small>`;
    else if (seat === "gunner")
      staged.ammo = `${head}<strong>${bike.gun.ammo}<em> / ${bike.gun.reserve}</em></strong><small>${bike.gun.reloadAt ? "RELOADING" : "HOLD TO FIRE"}　 ${useKey} · GET OFF</small>`;
    else staged.ammo += `${head}<small>${useKey} · GET OFF</small>`;
    const coming = comingAboard(host.game, p);
    staged.capture = coming ? `<small><b>${coming === 1 ? "ONE" : "TWO"} OF YOUR MEN GETTING IN</b></small>` : "";
  } else if (p.hp > 0 && !gun && !nearby && !ground && host.game.sidecars.list.length) {
    const near = nearbySidecar(host.game, p);
    if (near) {
      const machine = machineLabel(near.bike);
      staged.capture = `<small><b>${useKey} · ${near.seat === "driver" ? `DRIVE ${machine}` : near.seat === "gunner" ? `USE ${machine}'S GUN` : `RIDE ${near.bike.solo ? "ON" : "IN"} ${machine}`}</b></small>`;
    }
  }
  // The timber slide (src/timber-slides.ts): on it, or within reach of its head.
  if (p.slide) staged.capture = `<small><b>${keyLabel(host.settings.bindings.mantle)} · JUMP OFF</b></small>`;
  else if (p.hp > 0 && !ride && nearSlide(host.game.map, p)) staged.capture = "<small><b>WALK ON</b> · SLIDE DOWN TO THE MILL</small>";
  // Wounded: down and bleeding, tending a comrade, or dressing your own.
  const care = careHud(host.game, p, useKey);
  if (care) staged.capture = care;
  else {
    const spy = spyPrompt(host.game, p, useKey);
    if (spy)
      staged.capture = `<small${spy.done === undefined ? ' class="care-prompt"' : ""}>${spy.text}</small>${spy.done === undefined ? "" : `<div class="bar care-bar"><i style="width:${Math.round(spy.done * 100)}%"></i></div>`}`;
  }
  const mission =
    host.game.mission && (!care || p.downed) ? missionPrompt(host.game, p, useKey, keyLabel(host.settings.bindings.mantle)) : "";
  if (mission) staged.capture = mission;
  const bomb = ordersPrompt(host.game, p, useKey) || flagJobPrompt(host.game, p, useKey) || jobPrompt(host.game, p, useKey);
  if (bomb) staged.capture = bomb;
  staged.health += dressingHint(host.game, p, useKey);
  if (host.game.mission?.ride) {
    const key = (action: ControlAction) => keyLabel(host.settings.bindings[action]);
    if (p.horse) {
      staged.health += horseHealth(p);
      staged.ammo = ridePanel(p, key("sprint"));
    }
    const prompt = ridePrompt(host.game, p, { forward: key("forward"), backward: key("backward"), interact: useKey, jump: key("mantle") });
    if (prompt && !staged.capture.includes("CUT THE FUSE")) staged.capture = prompt;
    else if (p.horse) staged.capture = "";
  }
  // In the observer's seat there is the gun, the bombs and the aeroplane, and nothing to be hit but her.
  if (p.aloft && host.game.mission?.stage !== "ride") {
    staged.health = "";
    staged.ammo = `<small>${p.weaponId ?? weaponProfiles[p.weapon].label}</small><strong>${p.ammo}<em> / ${p.reserve}</em></strong><small>${p.reloadAt ? `RELOADING · ${((p.reloadAt - host.game.tick) / 30).toFixed(1)}s` : "HOLD TO FIRE"}</small>`;
  }
  host.root.classList.toggle("riding", !!p.horse);
  // Riding in from beyond the map there is no minimap yet. The browser builds what it paints it with the first time
  // it shows, 150 ms on a T4 (2026-12-28), so it shows too faintly to see in the first second, not first at the trench.
  const offMap = Math.abs(p.x) > host.game.map.width / 2 + 4,
    early = offMap && host.game.tick < 30;
  host.root.classList.toggle("map-early", early);
  host.root.classList.toggle("off-map", offMap && !early);
  host.root.classList.toggle("downed", !!p.downed);
  host.root.classList.toggle(
    "ammo-hidden",
    frontLine &&
      !frontLineAmmoShown({
        crewing: !!crewed || !!gun,
        reloading: !!p.reloadAt,
        overheated: p.weapon === "machineGun" && p.barrel.overheated,
        now,
        peekUntil: buttons.ammoPeekUntil,
      }),
  );
  const firstStep = host.firstBattle.step(host.game);
  const stepLine = clearHUD && !staged.capture ? firstStepHTML(firstStep, host.settings, host.firstBattle.knowsRun) : "";
  host.firstBattleView.show(stepLine);
  // Someone new is told of his mask where he is looking, and once.
  const gasText = stepLine && firstStep?.do === "mask" ? "" : gasLine.text;
  if (host.gasWarning.textContent !== gasText) host.gasWarning.textContent = gasText;
  host.gasWarning.classList.toggle("danger", gasLine.danger);
  const artilleryReady = toCall && !flagLoad(host.game, p) && p.hp > 0 && !p.downed && artilleryReadiness(host.game, p).ready;
  host.updateControlHints(
    p.horse
      ? { kind: "horse" }
      : p.aloft && (host.game.mission?.eye || turnOf(host.game, p.id))
        ? { kind: "gunship", waiting: host.game.mission?.stage === "in", alone: host.game.mission?.partner !== undefined }
        : crewed
          ? { kind: "tank", artillery: artilleryReady }
          : gun
            ? { kind: gun.mortar ? "mortar" : gun.field ? "fieldGun" : "gun" }
            : {
                kind: "foot",
                overhead: !!host.game.mission?.eye && host.game.mission.partner !== undefined && !host.game.mission.result,
                scoped: scoped(p),
                flame: p.weapon === "flamethrower",
                gas: gasLine.danger,
                antiTank: p.loadout === "antiTank" && p.equippedSlot !== "sidearm",
                emplacement: placement
                  ? "preview"
                  : !setsUpKit(p) || p.emplacementLost
                    ? undefined
                    : host.game.emplacements.has(p.id)
                      ? "placed"
                      : "carry",
                mortar: p.loadout === "mortar",
                artillery: artilleryReady,
              },
  );
  if (!gun && !crewed && p.weapon === "flamethrower")
    staged.ammo = `<small>FLAMETHROWER · ${flameRules.range}m</small><strong>${(p.ammo / 30).toFixed(1)}<em>s FUEL</em></strong><small>${p.ammo > 0 ? "HOLD TO FIRE" : "OUT OF FUEL"}${p.inventory?.sidearm ? ` · ${keyLabel(host.settings.bindings.sidearm)} PISTOL` : ""}</small>`;
  host.el("suppression").style.opacity = p.hp > 0 ? String(Math.max(p.suppression * 0.22, (crewed?.splash ?? 0) * 0.55)) : "0";
  const plate = host.tankHit && host.game.tick < host.tankHit.until ? host.tankHit : undefined;
  const plateLabel = host.el("tank-hit");
  setText(plateLabel, plate?.text ?? "");
  plateLabel.className = plate ? plate.kind : "";
  host.el("damage").style.opacity = now < host.damageUntil ? ".65" : "0";
  const scoreboard = host.el("scoreboard");
  const showScoreboard = host.held("scoreboard");
  scoreboard.classList.toggle("hidden", !showScoreboard);
  document.body.classList.toggle("scores-on", showScoreboard);
  if (showScoreboard) {
    const standings = host.table();
    if (standings !== host.displayedScoreboard) {
      const scroll = scoreboard.querySelector(".rosters")?.scrollTop ?? 0;
      scoreboard.innerHTML = `<section class="panel"><div class="eyebrow">THIS BATTLE</div><h2>Scoreboard</h2>${standings}</section>`;
      scoreboard.querySelector(".rosters")!.scrollTop = scroll;
      host.displayedScoreboard = standings;
    }
  }
  hudMarks(host);
  for (const key of Object.keys(staged) as (keyof typeof host.hudTargets)[]) {
    host.displayedHud[key] = writeMarkup(host.hudTargets[key](), host.displayedHud[key], staged[key]!);
  }
  const countdownLine = host.hudTargets.combat().querySelector(".death-countdown");
  if (countdownLine && countdownLine.textContent !== deferredCountdown) countdownLine.textContent = deferredCountdown;
}

/** The marks over flags and jobs. They hang on the field, so they keep up with the view where the rest of the HUD needn't. */
export function hudMarks(host: HudHost) {
  const p = host.game.localPlayer;
  host.el("labels").classList.toggle("aiming", buttons.aim);
  const marks = host.game.mission
    ? missionLabels(
        host.game,
        p,
        (v) => host.renderer.project(v),
        host.renderer.camera.getPosition(),
        host.renderer.camera.forward,
        innerWidth,
        innerHeight,
      )
    : host.game.ctf
      ? ctfLabels(host.game, (v) => host.renderer.project(v), p, { width: innerWidth, height: innerHeight })
      : host.game.scoring === "eliminations" ||
          host.drill ||
          (host.training && (!host.training.combat || (!host.training.free && host.training.nextGoal === "capture")))
        ? []
        : objectiveLabels(host, p, frontLinePreset(host));
  host.markLayer.write(host.el("labels"), marks, { width: innerWidth, height: innerHeight });
}
// Training teaches the standard HUD, so the Front line preset waits for a battle.
const frontLinePreset = (host: HudHost) => host.settings.hud === "frontLine" && !host.training && !host.drill;

// What the weapon in hand is busy with. Nothing to say means it is ready to fire.
/** His class and what is his alone, over his weapon. Missions and training hand out their own kit. */
function classLine(host: HudHost, p: Soldier, plain: boolean) {
  if (p.hp <= 0 || !p.loadout || !masteryOffered(host.game.map)) return "";
  const use = keyLabel(host.settings.bindings.interact);
  const own =
    p.loadout === "sapper"
      ? `${use} · CUT WIRE, REPAIR`
      : p.loadout === "medic"
        ? canPlaceBag(p)
          ? `${keyLabel(host.settings.bindings.emplace)} · PUT DOWN BAG`
          : `${use} · HEAL FRIENDS`
        : p.coat
          ? "IN THE ENEMY'S COAT"
          : p.mastery === "trenchGun"
            ? masteryWords.trenchGun.name.toUpperCase()
            : equipmentNames[p.loadout].toUpperCase();
  return `<small class="class-line"><b>${kitName(p.loadout).toUpperCase()}</b>${plain ? "" : ` · ${own}`}</small>`;
}
function weaponState(g: Game, p: Soldier) {
  const wait = (until: number) => `${((until - g.tick) / 30).toFixed(1)}s`;
  if (g.ctf && p.hp > 0 && carriedFlag(g, p)) return "CARRYING THE FLAG";
  if (p.hp > 0 && flagLoad(g, p)) return "BOTH HANDS FULL";
  if (p.melee) return p.melee.kind === "charge" ? "BAYONET CHARGE" : "STRIKING";
  if (p.reloadAt) return `RELOADING · ${wait(p.reloadAt)}`;
  if (p.weapon === "serviceRifle" && g.tick < p.nextShot) return `NEXT SHOT · ${wait(p.nextShot)}`;
  if (p.weapon === "machineGun" && p.barrel.overheated) return `TOO HOT · COOLING ${ventSeconds(p.barrel).toFixed(1)}s`;
  return "";
}

// " · seen 2 min ago" once your side's last report of a flag is old (src/flag-reports.ts).
function oldReport(g: Game, s: Sector) {
  const age = reportAge(g, s);
  return age === undefined ? "" : ` · seen ${agoText(age)}`;
}

// What to do on the flag he stands on.
function flagPrompt(g: Game, p: Soldier, s: Sector) {
  const order = ordersFlagNote(g, p, s.id) ?? flagJobRingNote(g, p, s.id);
  if (order) return order;
  const shut = offensiveFlagNote(g, s);
  if (shut) return `FLAG ${s.id} · ${shut}`;
  if (s.contested) return "ENEMY ON THE FLAG · CLEAR THEM OUT";
  return s.owner === p.team ? `DEFEND FLAG ${s.id}` : `TAKING FLAG ${s.id} · STAY HERE`;
}

const stairWords = (stair: { up: boolean }, range: number) =>
  range < 4 ? (stair.up ? "UP HERE" : "DOWN HERE") : `STAIRS ${stair.up ? "UP" : "DOWN"} · ${range}m`;

// Floating flag labels. On attack and defend the open phase's flags are the
// objectives: a large marker with what to do there, pinned to the screen edge
// with an arrow when off screen; locked and taken flags stay small and faint.
function objectiveLabels(host: HudHost, p: Soldier, frontLine: boolean) {
  const g = host.game,
    width = innerWidth,
    height = innerHeight,
    room = markerRoom(width, height, phoneVisit.on);
  const camera = host.renderer.camera,
    eye = camera.getPosition(),
    forward = camera.forward;
  const pinned: { x: number; y: number }[] = [];
  // While a flag's job has a mark of its own (src/app/flag-job-pin.ts), the flag's marker leaves the words to it.
  const jobMark = g.flagJobs && flagJobMark(g, keyLabel(host.settings.bindings.interact)),
    jobAt =
      jobMark && host.renderer.project({ x: jobMark.at.x, y: groundHeight(jobMark.at.x, jobMark.at.z, g.map) + 1.6, z: jobMark.at.z });
  return shownFlags(g).map((s, i) => {
    const { goal } = host.firstBattle,
      // The stair that leads a newcomer to a flag on another floor carries the flag's marker until he is down it.
      stair = goal?.flag.id === s.id ? goal.stair : undefined,
      mark = stair ? { x: stair.x, y: stair.y + 1.8, z: stair.z } : { x: s.x, y: (s.y ?? groundHeight(s.x, s.z, g.map)) + 4, z: s.z };
    const v = host.renderer.project(mark);
    const range = Math.round(dist(p, stair ?? s)),
      apart = floorsApart(g.map, p, s),
      arrow = apart ? `${apart > 0 ? "▲" : "▼"} ` : "",
      way = `${arrow}${range}m`;
    if (frontLine && !frontLineFlagShown(range)) return "";
    const status = flagStatus(g, i),
      old = oldReport(g, s),
      tone = s.contested ? "contested" : s.owner ? hue(g, s.owner) : "";
    // Someone new has the flag his line names marked like an objective.
    const verb = objectiveVerb(g, g.sectors[i]) ?? (goal?.flag.id === s.id ? (goal.defend ? "DEFEND" : "TAKE") : undefined);
    if (verb) {
      const marked = jobMark && jobMark.flag === i,
        job = marked ? undefined : flagJobTask(g, i);
      // On the flag itself its prompt says to stay: an arrow would send him off it.
      const out = offScreen(v, width, height, room.seen);
      if (out && flagContains(g, p, g.sectors[i])) return "";
      const edge = out
        ? clearOfOthers(edgePoint(bearingTo(eye, forward, mark), width, height, room.edge), pinned, width, room.edge)
        : undefined;
      const lifted = !edge && (phoneVisit.on || goal?.flag.id === s.id) ? aboveSights(v, width, height) : v,
        free = lifted === v ? v : clearOfOthers(lifted, pinned, width, room.edge),
        at = edge ?? (marked && jobAt && jobAt.z > 0 ? aboveJob(free, jobAt, jobMark.text.length * 3.7 + 12) : free);
      return `<div class="objective active ${verb.toLowerCase()} ${tone}${edge ? " edge" : ""}" aria-label="${verb} ${s.id}${s.name ? " · " + s.name : ""}${s.contested ? " · Contested" : ""}" style="left:${at.x.toFixed(0)}px;top:${at.y.toFixed(0)}px${edge ? `;--bearing:${edge.angle.toFixed(3)}rad` : ""}">${edge ? '<i class="pointer"></i>' : ""}<b class="verb">${verb}</b><span class="pin">${s.id}</span><small>${s.contested ? "CONTESTED · " : job ? `${job} · ` : ""}${stair && !edge ? stairWords(stair, range) : way}</small></div>`;
    }
    if (v.z <= 0) return "";
    return `<div class="objective ${tone} ${status}${old ? " old-report" : ""}" aria-label="${s.id}${s.name ? " · " + s.name : ""}${s.contested ? " · Contested" : ""}${status === "open" ? "" : " · Locked"}" style="left:${v.x}px;top:${v.y}px">${s.id}${status === "open" ? "" : padlock}${s.contested ? " · !" : ""}${status === "open" ? `<small>${way}</small>` : ""}${old ? `<small>${old.slice(3)}</small>` : ""}</div>`;
  });
}

// Who is on screen while you wait: name, kit, health and his battle so far.
export function watchLine(g: Game, q: Soldier) {
  const tally = `${q.kills} ${q.kills === 1 ? "KILL" : "KILLS"}${q.captures && g.scoring !== "eliminations" ? ` · ${q.captures} ${q.captures === 1 ? "CAPTURE" : "CAPTURES"}` : ""}`;
  return `<b>WATCHING ${shownName(g, q).toUpperCase()}</b><span>${q.loadout ? `${kitName(q.loadout).toUpperCase()} · ` : ""}${Math.ceil(q.hp)} HEALTH · ${tally}</span><small>${fireName()} NEXT · ${aimName()} BACK</small>`;
}

// What he comes back for (src/death-next.ts).
const deathNexts = new DeathNext();
function comeBackFor(host: HudHost, plain: boolean) {
  const line =
    host.training || host.drill || outOfReinforcements(host.game, host.game.localPlayer)
      ? ""
      : deathNexts.of(host.game, !plain) || fittingNear(host.game.map, host.game.localPlayer);
  return line ? `<p class="come-back">${line}</p>` : "";
}

// What to do about it next time, for someone in his first battles.
function nextTime(host: HudHost, p: Soldier) {
  if (!host.firstBattle.learning || !p.lastDeath) return "";
  const key = (action: ControlAction) => keyLabel(host.settings.bindings[action]);
  const keys = { crouch: key("crouch"), prone: key("prone"), mask: key("mask"), melee: key("melee"), smoke: key("smoke") };
  const line = deathAdvice(p.lastDeath, keys);
  return line ? `<p class="next-time">${line}</p>` : "";
}

// The deploy choice shown while down: the main spawn and every open forward point.
// The death card names the kit the next life brings and where to change it.
export function nextKitLine(host: HudHost, p: Soldier) {
  if (host.training || host.drill || outOfReinforcements(host.game, p)) return "";
  const next = nextKit(host, p),
    choice = masteryFor(p.masteries, next);
  // Once a battle, on the second death: the help there is for hearing where fire comes from.
  const sounds =
    p.deaths === 2 && !host.settings.soundCues && !host.firstBattle.learning
      ? `<small class="deploy-heading next-kit">CAN'T TELL WHERE SHOTS COME FROM? <kbd>${pauseName()}</kbd> CONTROLS · SHOW SOUNDS ON SCREEN</small>`
      : "";
  return `<small class="deploy-heading next-kit">BACK AS ${(choice ? `${kitName(next)}, ${masteryWords[choice].name}` : kitName(next)).toUpperCase()} · <kbd>${pauseName()}</kbd> TO CHANGE</small>${sounds}`;
}
const nextKit = (host: HudHost, p: Soldier) => (host.coopMode ? host.chosenLoadout : (p.pendingLoadout ?? host.chosenLoadout));

// The class that answers what just killed him, taken with one key (src/class-hint.ts).
const classHints = new ClassHints();
export function classHint(host: HudHost, p: Soldier) {
  if (host.training || host.drill || host.game.mission || p.hp > 0 || outOfReinforcements(host.game, p)) return undefined;
  return classHints.of(host.game, p, nextKit(host, p), host.firstBattle.learning);
}
function classHintLine(host: HudHost, p: Soldier) {
  const hint = classHint(host, p);
  // A phone has no key for it.
  if (!hint || phoneVisit.on) return "";
  return `<p class="next-time class-hint"><kbd>${keyLabel(host.settings.bindings.interact)}</kbd>Come back as <b>${kitName(hint.kit)}</b>. ${hint.why}</p>`;
}

// Where a dead player may come back: the rear lines, each home flag their side
// holds (maps with forward deployment) and each squadmate (src/player-squads.ts).
// deployPick.choice is sent with every command while dead; the room decides.
export const deployPick = { choice: "" };
type DeployOption = { id: string; label: string; open: boolean };
export function deployOptions(host: HudHost, p: Soldier): DeployOption[] {
  const { game, map } = host;
  const points = map.deployments && !map.offensive ? deploymentPoints(game, p.team) : [];
  const lanes = game.offensive?.lanes?.map((l, i) => ({ id: laneDeploy(i), label: `${l.name} lane`, open: l.at < l.flags.length })) ?? [];
  const humans = host.coopMode ? coopState.humans : game.humanPlayerIds;
  const mates = humans.flatMap((id) => {
    const q = game.players[id];
    if (!q || q.id === p.id || q.team !== p.team || playerSquad(q.id) !== playerSquad(p.id)) return [];
    const why =
      q.hp <= 0 || q.downed
        ? "down"
        : map.sky
          ? "aboard"
          : game.players.some(
                (e) => e.team !== q.team && e.hp > 0 && !e.coat && Math.hypot(e.x - q.x, e.z - q.z) < squadSpawnRules.enemyClear,
              )
            ? "in a fight"
            : "";
    return [{ id: mateDeploy(q.id), label: `${shownName(game, q)}${why ? ` (${why})` : ""}`, open: !why }];
  });
  return [
    { id: "", label: lanes.length ? "Any lane" : "Base", open: true },
    ...lanes.filter((l) => l.open),
    ...points.map((q) => ({ id: q.sector, label: `${q.sector} ${q.name}`, open: true })),
    ...mates,
  ].slice(0, 9);
}

export function deploymentChoice(host: HudHost, p: Soldier) {
  const options = deployOptions(host, p);
  if (!options.some((o) => o.id === deployPick.choice)) deployPick.choice = "";
  p.deployAt = deployPick.choice || undefined;
  if (options.length === 1)
    return host.map.deployments?.length && !host.map.offensive
      ? `<small class="deploy-heading">HOLD A FLAG TO COME BACK CLOSER</small>`
      : "";
  const option = (key: number, o: DeployOption) =>
    `<span class="deploy-option${o.id === deployPick.choice ? " chosen" : ""}${o.open ? "" : " closed"}">${inputNames.pad ? "" : `<kbd>${key}</kbd>`}${o.label}</span>`;
  return `<small class="deploy-heading">WHERE TO COME BACK · ${inputNames.pad ? "<kbd>D-PAD ◀ ▶</kbd>" : `PRESS <kbd>1</kbd>–<kbd>${options.length}</kbd>`}</small><p class="deploy-choice">${options.map((o, i) => option(i + 1, o)).join("")}</p>`;
}
