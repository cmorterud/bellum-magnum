// What each event of the simulation sounds and looks like to the player.
import { hordeHeard } from "./horde-events";
import { witnessed } from "../flag-reports";
import type { Event } from "../sim-types";
import { shownName } from "../soldier-names";
import { battlePerformance } from "../engine/battle-performance";
import { placeOfDeath, soldierIdentity } from "../soldier-record";
import { dist } from "../map";
import { earthRainStrength, earthRainRules, earthFallSeconds } from "../earth-rain";
import { blastKind } from "../battle-fx";
import { splashReport } from "../mortar";
import { tankNotice } from "../tank-hud";
import { sectionNotice } from "./section-view";
import { playWhistle, playChargeYell, playStandToRattle } from "../charge-audio";
import { spyNotices } from "./spy-view";
import { burstSounds } from "../burst-sound";
import { missionNotice } from "./mission-view";
import { ironNotice } from "./iron-view";
import { playPlate } from "../iron-audio";
import { gunnerNotice } from "./valour-view";
import { momentWords } from "../moment-view";
import { mineHeard } from "../mine-view";
import { whistleNotice } from "../charge";
import { musterNotice } from "../muster";
import { coopState } from "./coop-state";
import { takedownHeard } from "../battlefield";
import { playThrust, playBladeHit } from "../melee-audio";
import { blunt } from "../melee";
import { firstVisit } from "../first-visit";
import { calloutText } from "../squads";
import { battleEnding } from "../battle-endings";
import {
  firstBattle,
  combatFeedback,
  jobNotices,
  reinforcementNotices,
  offensiveNotices,
  valourView,
  tankHits,
  gasScreen,
  ctfAnnouncer,
} from "./page-shell";
import { coopMode } from "./params";
import { training, map } from "./page-map";
import {
  game,
  roundLedger,
  setResupplyNoticeUntil,
  setResupplyNoticeText,
  setPeriscopeNoticeUntil,
  setIdentityNoticeUntil,
  crouchInput,
  sprintInput,
  renderer,
  setArtilleryNotice,
  setArtilleryNoticeUntil,
  audio,
  setCallout,
  setCalloutUntil,
  preferredFirstPerson,
  setPreferredFirstPerson,
  setChuteView,
  setMineTrembled,
  setYaw,
  setPitch,
  setTankHit,
  setDamageUntil,
  gasAudio,
  last,
} from "./battle-state";
import { hearKillcam } from "./killcam-view";
import { sound, battlefield, soundCues } from "./sounds";
import { padPlay } from "./controls";
import { hitFeel } from "./hit-feel";
import { overUnseen } from "./battle-goes-on";
import { wakeId } from "../round-wakes";
import { teamworkThisMatch, lives, recordSeed, matchSerial, careerRank, ownName, setWoundedThisMatch } from "./soldier";
import { battleNotes, fieldReports, visitBattleEnds } from "./reports";
import { showCoopDebrief } from "./coop-page";
import { clipKeeper } from "./clip-keeper";
import { countDeeds } from "./mastery-view";
import { countGunKill } from "./fitting-view";
import { showResults } from "./results";
import { hearDrill } from "./training-page";

export function handle(e: Event) {
  combatFeedback.event(game, e);
  firstBattle.event(game, e);
  firstVisit.event(e, game.localPlayer);
  battleNotes?.event(game, e);
  padPlay?.event(e);
  clipKeeper.event(game, e);
  if (!coopMode && !training) roundLedger.event(game, e);
  // Team work for the service record: a downed comrade bandaged back into
  // the fight, or a hurt one dressed on his feet by a stretcher bearer.
  if (e.type === "revived" && e.rescuer === game.localPlayerId && e.actor !== game.localPlayerId) teamworkThisMatch.revives++;
  if (e.type === "dressed" && e.by === game.localPlayerId && e.actor !== game.localPlayerId) teamworkThisMatch.dressings++;
  countDeeds(e);
  countGunKill(e);
  reinforcementNotices.event(game, e, performance.now());
  offensiveNotices.event(game, e, performance.now());
  jobNotices.event(game, e, performance.now());
  spyNotices.event(game, e, performance.now());
  // A spy found out: whoever knew him cries out.
  if (e.type === "spy" && e.phase === "off" && e.why !== "own" && audio && dist(game.localPlayer, e.at) < 60) {
    const by = e.by === undefined ? undefined : game.players[e.by];
    playChargeYell(audio, by ? { x: by.x, y: by.y + 1.6, z: by.z } : e.at, 1);
  }
  if (e.type === "spy" && e.actor === game.localPlayerId) sound(e.phase === "off" ? 300 : 660, 0.4, 0.05);
  if (e.type === "resupplied" && e.actor === game.localPlayerId) {
    setResupplyNoticeUntil(performance.now() + 2500);
    setResupplyNoticeText(
      `${[e.rounds && "AMMO", e.grenade && "A GRENADE", e.supplies && "SUPPLIES"].filter(Boolean).join(" AND ")} FROM ${shownName(game, game.players[e.by]).toUpperCase()}`,
    );
  }
  if (e.type === "periscope" && e.owner === 0) {
    setPeriscopeNoticeUntil(performance.now() + 3500);
    sound(2400, 0.18, 0.05);
    sound(3400, 0.3, 0.02);
  }
  if (e.type === "offensive" && e.phase === "taken" && e.next !== null)
    sound(game.localPlayer.team === game.offensive?.attacker ? 660 : 300, 0.7, 0.05);
  if (["death", "artilleryImpact", "grenadeExplosion", "destruction"].includes(e.type)) battlePerformance.count(e.type);
  if (e.type === "death" && e.actor === game.localPlayerId && lives.length) {
    const p = game.localPlayer;
    lives.at(-1)!.fate = { kind: e.report?.kind === "redeploy" ? "redeployed" : "killed", place: placeOfDeath(game, p) };
  }
  if (e.type === "respawn" && e.actor === game.localPlayerId && lives.length) {
    lives.push(soldierIdentity(map, game.localPlayer.team, recordSeed + matchSerial - 1, lives.length, careerRank(), ownName()));
    setIdentityNoticeUntil(game.tick + 150);
  }
  if ((e.type === "death" || e.type === "respawn") && e.actor === game.localPlayerId) {
    crouchInput.reset();
    sprintInput.reset();
    const look = e.type === "respawn" ? firstBattle.lookBack(game) : undefined;
    if (look !== undefined) {
      setYaw((game.localPlayer.yaw = look));
      setPitch(0);
    }
  }
  // His own hits, gathered into one beat for the next picture. One felt as it
  // arrived from the room has had its puff: only the round's streak ends here.
  if (hitFeel.event(e) && e.type === "impact") renderer.battle().core.wakes.end(wakeId.round(e.projectile), e.at);
  else if (!coopMode || !overUnseen(e.type, performance.now() - last)) renderer.effect(e);
  battlefield.event(game, e);
  hearKillcam(e);
  if (e.type === "drill") hearDrill(e);
  if (soundCues.enabled) {
    const p = game.localPlayer,
      now = performance.now();
    if (e.type === "fire" && game.players[e.actor]?.team !== p.team) soundCues.hear("gunfire", e.from, p, now);
    if (e.type === "nearMiss" && e.actor === game.localPlayerId) {
      const shooter = game.players[e.source];
      soundCues.hear("nearMiss", shooter ?? e.at, p, now);
    }
  }
  if (e.type === "smokeThrow" && e.actor === game.localPlayerId) sound(300, 0.12, 0.035);
  if (e.type === "smokeBloom" && dist(game.localPlayer, e.at) < 45) sound(200, 0.9, 0.025);
  // The pop of the burst and the hiss of it burning, heard across the field.
  if (e.type === "flare" && e.phase === "burst" && dist(game.localPlayer, e.at) < 130) {
    const near = Math.max(0.25, 1 - dist(game.localPlayer, e.at) / 130);
    sound(1500, 0.1, 0.05 * near);
    sound(2700, 2.4, 0.012 * near);
  }
  if (e.type === "flare" && e.phase === "call" && e.actor === game.localPlayerId) {
    setArtilleryNotice("FLARE · LIGHT IN 3s");
    setArtilleryNoticeUntil(performance.now() + 3000);
    sound(880, 0.2, 0.05);
  }
  // The banner follows the mission; the telephone rings back to confirm it.
  if (e.type === "horde") hordeHeard(e);
  if (e.type === "artilleryCall" && e.actor === game.localPlayerId) audio?.fieldTelephone("confirm", 0.06);
  if (e.type === "artilleryImpact") {
    // The earth it threw up patters down round him as it lands.
    const rain = earthRainStrength(e.at, game.localPlayer, blastKind(e));
    if (rain > 0) audio?.earthPatter(earthRainRules.delay + earthFallSeconds(earthRainRules.lowest), rain);
  }
  if (e.type === "grenadeThrow" && e.actor === game.localPlayerId) sound(320, 0.12, 0.035);
  // The mortarman reads each splash against the aim point and brackets onto it.
  if (e.type === "mortar" && e.owner === 0 && e.phase === "impact" && e.aim && e.from) {
    setArtilleryNotice(`${splashReport(e.from, e.aim, e.at)}${e.hits?.some((h) => h.target !== 0) ? " · HIT" : ""}`);
    setArtilleryNoticeUntil(performance.now() + 2200);
  }
  if (e.type === "mortar" && e.actor === game.localPlayerId && e.phase === "refused") {
    setArtilleryNotice("TOO CLOSE TO A SPAWN · AIM ELSEWHERE");
    setArtilleryNoticeUntil(performance.now() + 2000);
  }
  // The hollow cough of a bomb leaving a tube.
  if (e.type === "mortar" && e.phase === "launch" && dist(game.localPlayer, e.at) < 70) {
    const near = Math.max(0.2, 1 - dist(game.localPlayer, e.at) / 70);
    sound(95, 0.18, 0.07 * near);
    sound(210, 0.06, 0.03 * near);
  }
  const listener = game.localPlayer;
  const armour = tankNotice(game, e, listener);
  if (armour) {
    setCallout(armour);
    setCalloutUntil(performance.now() + 3000);
  }
  if (e.type === "work" && dist(listener, e.at) < 30) {
    audio?.bodyFall(e.actor === game.localPlayerId ? 0.5 : 0.25);
    if (e.actor === game.localPlayerId) audio?.slideScrape();
  }
  if (valourView.event(game, e, performance.now())) audio?.fieldTelephone("confirm", 0.05);
  const told = sectionNotice(game, e);
  if (told) {
    setCallout(told);
    setCalloutUntil(performance.now() + 2600);
  }
  // One short blast gives a section its order, and calls men to form up.
  if (((e.type === "section" && e.phase === "order") || (e.type === "muster" && e.phase === "call")) && audio && dist(listener, e.at) < 50)
    playWhistle(audio, e.actor === game.localPlayerId ? null : e.at, 0.07, true);
  // Under the canopy he is seen from outside, with the airship going up behind him.
  if (e.type === "mission" && e.phase === "away" && e.actor === game.localPlayerId && preferredFirstPerson) {
    setPreferredFirstPerson(false);
    setChuteView(true);
  }
  if (e.type === "mission" && e.phase === "burst" && audio) for (const cue of burstSounds(e, listener)) audio.play(cue);
  if (e.type === "mission" && e.phase === "tin" && audio) {
    const d = dist(listener, e.at);
    if (d < 45)
      audio.play({ kind: "impact", surface: "metal", at: e.at, volume: 0.6 * (1 - d / 50), distance: d, seed: game.tick, arrived: true });
  }
  if (e.type === "mission" && audio) renderer?.chargeView?.heardEvent(audio, e, game.localPlayerId);
  if (e.type === "mission" && e.phase === "eye" && e.news === "whistle" && audio) playWhistle(audio, null, 0.12);
  if (e.type === "mission" && e.phase === "alarm" && game.mission?.id === "lights-out") gasAudio.gong(0.9);
  const mission = missionNotice(game, e);
  if (mission) {
    setCallout(mission.text);
    setCalloutUntil(performance.now() + 3600);
    sound(mission.good ? 620 : 240, 0.4, 0.05);
  }
  const plated = ironNotice(game, e);
  if (plated) {
    setCallout(plated);
    setCalloutUntil(performance.now() + 3200);
  }
  if (e.type === "iron" && audio && dist(listener, e.at) < 80) playPlate(audio, e.actor === game.localPlayerId ? null : e.at, e.phase);
  const overhead = gunnerNotice(game, e, listener);
  if (overhead) {
    setCallout(overhead);
    setCalloutUntil(performance.now() + 3000);
  }
  if (e.type === "mine" && e.phase === "warning") {
    audio?.fieldTelephone("ready", 0.05);
    setMineTrembled(0);
  }
  if (e.type === "mine" && e.phase === "blow") {
    const heard = mineHeard(e.at, listener);
    audio?.mineBlast(heard.delay, heard.level);
  }
  // The battlefield's great moment (src/moments.ts); its noise from near is src/battlefield.ts.
  if (e.type === "moment") {
    const heard = mineHeard(e.at, listener);
    if (e.phase === "lit") audio?.fieldTelephone("ready", 0.05);
    if (e.phase === "cut") {
      const words = momentWords(game.map.moment!);
      setCallout(e.team === game.localPlayer.team ? words.saved : words.lost);
      setCalloutUntil(performance.now() + 3000);
    }
    if (e.phase === "groan") audio?.mineTremble(2.5, 0.5 * heard.level);
    // Her girders groan as she leaps, and her bombs are heard far down.
    if (e.phase === "bang" && game.map.moment?.fall.kind === "bombs") {
      audio?.mineTremble(4, 0.8);
      audio?.mineBlast(8, 0.3);
    } else if (e.phase === "bang") audio?.mineBlast(heard.delay, heard.level * (game.map.moment?.fall.kind === "bridge" ? 1 : 0.55));
  }
  const whistled = musterNotice(e, listener) ?? whistleNotice(game, e, listener);
  if (whistled) {
    setCallout(whistled);
    setCalloutUntil(performance.now() + 2600);
  }
  // Zero hour: whistles all along the line, a beat apart, then the roar of
  // the men going over (wordless, as every call in the game).
  // Every later wave sounds the same (src/ai/wave.ts).
  if (((e.type === "zeroHour" && e.phase === "whistle") || e.type === "wave") && audio) {
    const heard = e.at.filter((at) => dist(listener, at) < 160).sort((a, b) => dist(listener, a) - dist(listener, b));
    // A big push is whistled over twice.
    const calls = e.type === "wave" && e.big ? [...heard, ...heard] : heard;
    calls.forEach((at, i) =>
      window.setTimeout(
        () => audio && playWhistle(audio, at, 0.16 * Math.max(0.35, 1 - dist(listener, at) / 160)),
        120 + i * 260 + (i % 2) * 90,
      ),
    );
    if (listener.team === e.team && heard.length) window.setTimeout(() => audio && playChargeYell(audio, heard[0], 8), 900);
    // The defenders' line: the stand-to rattle, they're coming.
    if (listener.team !== e.team) window.setTimeout(() => audio && playStandToRattle(audio, null), 600);
  }
  // Hold the Line: their whistles along the far line and our stand-to as a wave
  // comes on, and ours, long, when it is beaten.
  if (e.type === "hold" && audio) {
    if (e.phase === "wave") {
      const o = game.offensive!,
        flag = game.sectors[o.phases[o.phase][0]],
        on = Math.sign(game.map.spawn[o.attacker].x - game.map.spawn[o.defender].x);
      for (const i of [0, 1, 2]) {
        const at = { x: flag.x + on * 60, y: 2, z: flag.z + (i - 1) * 30 };
        window.setTimeout(() => audio && playWhistle(audio, at, 0.11), 100 + i * 320);
      }
      window.setTimeout(() => audio && playStandToRattle(audio, null), 700);
    } else if (e.phase === "beaten") window.setTimeout(() => audio && playWhistle(audio, null, 0.08, true), 500);
  }
  // Changing Orders: our whistle sends us to the next place and starts the fight there; a bomb set or stopped is a short call.
  if (e.type === "orders") {
    if (audio && (e.phase === "next" || e.phase === "open"))
      window.setTimeout(() => audio && playWhistle(audio, null, 0.08, e.phase === "next"), e.phase === "next" ? 900 : 0);
    if (e.phase === "laid" || e.phase === "pulled") sound(e.team === game.localPlayer.team ? 660 : 300, 0.5, 0.05);
  }
  // A flag's job (src/flag-jobs.ts): a short call as each step of it is done.
  if (e.type === "flagJob" && ["begun", "cleared", "set", "stopped"].includes(e.phase))
    sound(e.team === game.localPlayer.team ? 660 : 300, 0.5, 0.05);
  // A squad's job (src/squad-job.ts): the field telephone brings it, a short call at the bomb or when the men are found, and our whistle when it is done.
  if (e.type === "job") {
    if (e.phase === "offered") audio?.fieldTelephone("ready", 0.05);
    if (e.phase === "set" || e.phase === "stopped" || e.phase === "found") sound(e.phase === "stopped" ? 300 : 660, 0.5, 0.05);
    if (e.phase === "won" && audio) playWhistle(audio, null, 0.08, true);
  }
  if (e.type === "whistle" && audio && dist(listener, e.at) < 120) {
    playWhistle(audio, e.actor === game.localPlayerId ? null : e.at);
    const men = e.recruits.map((id) => game.players.find((q) => q.id === id)!).filter((q) => q && q.hp > 0);
    const voices = men.length + Number(e.actor !== game.localPlayerId);
    if (voices) {
      const at = [...men, ...(e.actor !== game.localPlayerId ? [game.players.find((q) => q.id === e.actor)!] : [])].reduce(
        (a, q) => ({ x: a.x + q.x / voices, y: a.y + (q.y + 1.6) / voices, z: a.z + q.z / voices }),
        { x: 0, y: 0, z: 0 },
      );
      playChargeYell(audio, at, voices);
    }
  }
  // Close combat within earshot (src/melee-audio.ts): the thrust and its
  // breath, the blow landing, and a charger's own yell as he levels the bayonet.
  if (e.type === "melee" && audio && (e.phase === "start" || (e.phase === "strike" && e.damage))) {
    const own = e.actor === game.localPlayerId,
      struck = e.target === game.localPlayerId;
    const actor = game.players.find((q) => q.id === e.actor);
    const from = actor ? { x: actor.x, y: actor.y + 1.4, z: actor.z } : e.at;
    // A co-op thrust of our own was already heard at the key press.
    const heard = own && e.phase === "start" && !!coopState.client?.melee.claims(e.kind);
    // A takedown is quiet: only a few steps away does anyone hear it.
    const carries = e.kind === "takedown" ? takedownHeard : 24;
    if (!heard && dist(listener, e.phase === "start" ? from : e.at) < carries) {
      if (e.phase === "start" && e.kind === "charge") playChargeYell(audio, own ? null : from, 1, own ? 0.045 : 0.05, e.actor);
      else if (e.phase === "start") playThrust(audio, own ? null : from, blunt(e.kind), undefined, e.actor);
      else
        playBladeHit(
          audio,
          own || struck ? null : e.at,
          blunt(e.kind),
          !!e.killed,
          undefined,
          !!game.players.find((q) => q.id === e.target)?.strawDummy,
          e.target ?? undefined,
        );
    }
  }
  if (e.type === "kick" && audio && dist(listener, e.at) < 24) {
    const near = e.actor === game.localPlayerId || e.target === game.localPlayerId;
    if (e.phase === "start") playThrust(audio, near ? null : e.at, true, undefined, e.actor);
    else playBladeHit(audio, near ? null : e.at, true, false, undefined, false, e.target ?? undefined);
  }
  if (e.type === "callout" && listener.hp > 0 && e.actor !== game.localPlayerId) {
    const speaker = game.players.find((q) => q.id === e.actor);
    if (speaker?.team === listener.team && dist(listener, e.at) < 30) {
      // With his name: "RELOADING!" alone read as the player's own rifle.
      setCallout(`${shownName(game, speaker)}: ${calloutText[e.line]}`.toUpperCase());
      setCalloutUntil(performance.now() + 2200);
    }
  }
  // Every bot frag is called out: the thrower shouts within earshot.
  if (e.type === "grenadeThrow" && e.actor !== game.localPlayerId && listener.hp > 0) {
    const thrower = game.players.find((q) => q.id === e.actor);
    if (thrower && thrower.team !== listener.team && dist(listener, e.from) < 30) {
      setCallout("GRENADE!");
      setCalloutUntil(performance.now() + 2500);
    }
  }
  if (e.type === "grenadeBounce" && dist(game.localPlayer, e.at) < 25) sound(180, 0.04, 0.025);
  // A round on an enemy tank: through the plate, or rung off it.
  const plate = tankHits.event(game, e, 0);
  if (plate) {
    // Timed in match ticks, so a pause holds it.
    setTankHit({ ...plate, until: game.tick + (plate.kind === "ricochet" ? 18 : 42) });
    if (plate.kind === "ricochet") sound(2300, 0.05, 0.012);
    else {
      hitFeel.pierced();
      sound(190, 0.12, 0.06);
      sound(900, 0.06, 0.03);
    }
  }
  if (e.type === "damage" && e.actor === game.localPlayerId) {
    setDamageUntil(performance.now() + 250);
    // Hit and still fighting: a wound for the service record.
    if (e.kind !== "gas" && game.localPlayer.hp > 0) setWoundedThisMatch(true);
    // Gas burns every half second; a thud each time would drown everything.
    if (e.kind !== "gas") sound(60, 0.2, 0.12);
  }
  if (e.type === "dash" && e.kind === "slide" && e.actor === game.localPlayerId) audio?.slideScrape();
  // A dive comes down on chest and elbows.
  if (e.type === "hop" && e.phase === "land" && e.actor === game.localPlayerId && game.localPlayer.prone) {
    audio?.bodyFall(0.3);
    audio?.slideScrape();
  }
  if (e.type === "gasMask" && e.actor === game.localPlayerId) gasAudio.don(e.worn, gasScreen.kind);
  if (e.type === "gasStrike" && e.phase === "call" && e.actor === game.localPlayerId) {
    audio?.fieldTelephone("confirm", 0.06);
  }
  // The shells pop in battle audio; close by, someone shouts it.
  if (e.type === "gasStrike" && e.phase === "land" && game.localPlayer.hp > 0 && dist(game.localPlayer, e.at) < 40) {
    if (dist(game.localPlayer, e.at) < 25) {
      setCallout("GAS! GAS!");
      setCalloutUntil(performance.now() + 2500);
      gasAudio.gong(0.5);
    }
  }
  // Nobody of yours was there to see it, so you are not told (src/flag-reports.ts).
  const unseen = e.type === "capture" && !witnessed(game, game.localPlayer.team, e.sector);
  if (e.type === "capture" && !unseen) sound(740, 0.35);
  // Word comes back from a crater, and it is not as the map said.
  if (e.type === "report" && e.team === game.localPlayer.team && game.localPlayer.hp > 0) {
    const flag = game.sectors.find((s) => s.id === e.sector),
      name = (flag?.name ?? `Flag ${e.sector}`).toUpperCase();
    setCallout(`${name}: ${!e.owner ? "NOBODY HOLDS IT" : e.owner === e.team ? "OURS" : "THE ENEMY HAS IT"}`);
    setCalloutUntil(performance.now() + 3000);
  }
  if (e.type === "flag") {
    ctfAnnouncer.event(game, e);
    const ours = e.team === game.localPlayer.team;
    // A rising call for good news, a low one for bad.
    if (e.action === "capture") {
      sound(ours ? 330 : 880, 0.5, 0.05);
      sound(ours ? 247 : 1175, 0.6, 0.03);
    } else if (e.action === "take" || e.action === "pickup") sound(ours ? 280 : 660, 0.3, 0.04);
    else if (e.action === "return") sound(ours ? 620 : 360, 0.25, 0.035);
    else if (e.action === "overtime") sound(500, 0.8, 0.05);
  }
  if (e.type === "end") {
    fieldReports.endBattle();
    visitBattleEnds(e.winner === "draw" ? "draw" : e.winner === game.localPlayer.team ? "won" : "lost", game.localPlayer);
    // Heard already where the battle played out on the field (src/app/battle-close.ts).
    if (!game.close) {
      sound(440, 0.6);
      const ending = battleEnding(map, e.winner);
      if (ending?.call) audio?.bugle(ending.call);
    }
    if (coopMode) {
      showCoopDebrief();
      return;
    }
    showResults(e.winner);
  }
}
