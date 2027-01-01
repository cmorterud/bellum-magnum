// A mission on the screen (src/missions/): what to do and how far along it is
// in the strip under the clock, a mark on each job, the prompt while it is
// done, and the page at the end. Strings only.
import { type ControlSettings, ownKeys } from "../controls";
import { dist } from "../map";
import { flareLight } from "../flares";
import { bearingTo, edgePoint, offScreen, type Inset } from "../objective-markers";
import { canStandAgain, goalInReach, players } from "../missions/crew";
import { missionRules } from "../missions/director";
import { clockText, flownIn, levelNames, missionBriefs, missionRecords, recordMission, starsHTML, type Level } from "../missions/brief";
import { resumeOf } from "../missions/flow";
import { missionScript } from "../missions/scripts";
import { parkedLeft } from "../missions/dawn/airfield";
import { balloonsUp, crewOf, mates, wagonsLeft } from "../missions/dawn/state";
import { raidReport } from "../missions/raid-report";
import type { MissionGoal } from "../missions/types";
import { searchlightOn } from "../night";
import type { Event, Soldier } from "../sim-types";
import type { Game } from "../simulation";
import { rideNotice, rideNumbers, toTrench } from "../cavalry/hud";
import { shownName } from "../soldier-names";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const bar = (share: number) => `<div class="bar"><i style="width:${Math.round(Math.min(1, share) * 100)}%"></i></div>`;
const left = (g: Game, tick: number) => Math.max(0, Math.ceil((tick - g.tick) / 30));

/** The clock in the middle of the header: what the players race, or how long they have been at it. */
export function missionClock(g: Game) {
  const m = g.mission!;
  if (m.took !== undefined) return clockText(m.took / 30);
  return clockText(m.deadline !== undefined ? left(g, m.deadline) : Math.max(0, g.tick - (m.began || g.tick)) / 30);
}

export function missionStrip(g: Game, keys: Pick<ControlSettings, "bindings">) {
  const m = g.mission!;
  const jobs = m.goals
    // A job nobody has to do shows only near it, and until it is done.
    .filter((q) => !q.place && q.id !== "jump" && !(q.near && (q.done || dist(g.localPlayer, q) > q.near)))
    .map((q) => {
      const state = q.until !== undefined || (q.urgent && !q.done) ? "ticking" : q.done ? "done" : q.open ? "" : "shut";
      const air =
        m.air && !q.done && q.open
          ? q.id === "balloons"
            ? `${balloonsUp(m.air).length} UP`
            : q.id === "train"
              ? `${wagonsLeft(m.air)} LEFT`
              : q.id === "field"
                ? `${parkedLeft(m.air)} ON THE GROUND`
                : q.id === "dogfight"
                  ? `${m.tally.fight ?? 0} OF ${m.tally.fightNeed ?? 0}`
                  : ""
          : "";
      const note = air || (q.until !== undefined ? `${left(g, q.until)}s` : q.done ? "✓" : "");
      return `<span class="mission-job ${state}">${escape(q.label)}${note ? ` <b>${note}</b>` : ""}</span>`;
    })
    .join("");
  const orders = m.result ? (m.result === "won" ? "MISSION COMPLETE" : "MISSION FAILED") : m.orders;
  const racing =
    m.deadline !== undefined && m.clock
      ? `<b class="mission-clock${left(g, m.deadline) <= 20 ? " urgent" : ""}">${escape(m.clock)}</b>`
      : "";
  // How near the watch is to finding them, by the surest man's doubt.
  const doubt = Math.max(0, ...(m.wary ?? []).map(([, d]) => d));
  const watch =
    m.wary && !m.result
      ? m.tally.alarm !== undefined
        ? `<b class="mission-clock urgent">ALARM!</b>`
        : doubt < 1 && searchlightOn(g, g.localPlayer) > 0.05
          ? `<b class="mission-watch wary">SEARCHLIGHT · LIE DOWN</b>`
          : doubt < 1 && flareLight(g, g.localPlayer) > 0.05
            ? `<b class="mission-watch wary">FLARE · STAND STILL</b>`
            : `<b class="mission-watch${doubt >= 1 ? " sure" : doubt > 0.12 ? " wary" : ""}">${doubt >= 1 ? "SEEN" : doubt > 0.12 ? "THEY HEAR YOU" : "HIDDEN"}</b>`
      : "";
  const own = m.result ? undefined : missionScript(m.id).view?.chip?.(g, g.localPlayer),
    chip = own ? `<b class="mission-clock${own.urgent ? " urgent" : ""}">${escape(own.text)}</b>` : "";
  // Said once, quietly: from here on a lost fight is not a lost evening.
  const saved = !m.result && m.stepAt !== undefined && g.tick - m.stepAt < 6 * 30 ? `<b class="mission-watch">PROGRESS SAVED</b>` : "";
  const leaks = m.tally.leaks ? `<b class="mission-leaks">${m.tally.leaks} ${m.tally.leaks === 1 ? "LEAK" : "LEAKS"}</b>` : "";
  const plane =
    m.eye?.way === "away" && !m.result
      ? `<b class="mission-clock urgent">PLANE ON FIRE</b>`
      : m.tally.plane !== undefined && !m.result
        ? `<b class="mission-watch${m.tally.plane < 30 ? " sure" : m.tally.plane < 60 ? " wary" : ""}">PLANE ${Math.max(1, Math.round(m.tally.plane))}%</b>`
        : "";
  const n = m.tally.bombs,
    bombs =
      m.eye && g.localPlayer.aloft && !m.result
        ? `<b class="mission-watch${n ? "" : " wary"}">${n || "NO"} ${n === 1 ? "BOMB" : "BOMBS"}</b>`
        : "";
  // On the ride out there is no job yet, only the ground still to cover.
  const far = m.ride && m.stage === "ride" && !m.result ? toTrench(g, g.localPlayer) : 0,
    trench = far ? `<b class="mission-watch">${far} M TO THE TRENCH</b>` : "";
  return `<div class="mission-strip"><p>${escape(ownKeys(orders, keys))}</p>${m.reason ? `<small>${escape(m.reason)}</small>` : ""}<div>${trench}${jobs}${racing}${chip}${saved}${leaks}${watch}${plane}${bombs}</div></div>`;
}

const inset: Inset = { top: 200, right: 280, bottom: 200, left: 70 };
/** A mark on every open job, pinned to the edge of the screen when it is out of view. */
export function missionLabels(
  g: Game,
  p: Soldier,
  project: (v: { x: number; y: number; z: number }) => { x: number; y: number; z: number },
  eye: { x: number; z: number },
  forward: { x: number; z: number },
  width: number,
  height: number,
) {
  const m = g.mission!;
  if (m.result || p.chute !== undefined) return [];
  if (m.air) return [];
  if (m.stage === "ride") return [];
  // What a gunner overhead is shown is drawn every frame (src/app/eye-hud.ts).
  if (p.aloft) return [];
  // A sentry growing doubtful has it over his head, fuller as he grows surer.
  const doubts = (m.wary ?? []).map(([id, doubt]) => {
    const man = g.players[id],
      v = project({ x: man.x, y: man.y + 2.15, z: man.z });
    // The man on his way to the gong is pointed to wherever he is.
    if (doubt > 1) {
      const out = offScreen(v, width, height, inset),
        at = out ? edgePoint(bearingTo(eye, forward, man), width, height, inset) : v;
      return `<div class="air-mark enemy${out ? " away" : ""}" style="left:${at.x.toFixed(0)}px;top:${at.y.toFixed(0)}px"><b>STOP HIM · ${Math.round(dist(p, man))}m</b>${out ? "" : "<i></i>"}</div>`;
    }
    if (offScreen(v, width, height, { top: 60, right: 20, bottom: 60, left: 20 })) return "";
    return `<div class="doubt-mark${doubt >= 1 ? " sure" : ""}" style="left:${v.x.toFixed(0)}px;top:${v.y.toFixed(0)}px;--doubt:${Math.round(doubt * 100)}%"><b>${doubt >= 1 ? "!" : "?"}</b></div>`;
  });
  // Jobs down one passage line up on the screen: only the nearest shows, and the strip names the rest.
  const taken: { x: number; y: number }[] = [];
  const mark = (goal: MissionGoal, n: number) => {
    // A goal several decks off is shown by the next stair on the way there.
    const next = missionScript(m.id).mark?.(m, goal, p),
      q = next ? { ...goal, ...next } : goal;
    const v = project({ x: q.x, y: q.y + 1.7, z: q.z });
    const edge = offScreen(v, width, height, inset) ? edgePoint(bearingTo(eye, forward, q), width, height, inset) : undefined;
    const at = edge ?? v,
      up = q.y - p.y;
    if (taken.some((o) => Math.abs(o.x - at.x) < 120 && Math.abs(o.y - at.y) < 56)) return "";
    taken.push(at);
    const ticking = q.until !== undefined;
    const verb = ticking ? (q.wait ?? "GUARD") : (q.mark ?? "GO");
    // At a stair, which way it takes him.
    const level = (next?.up ?? up > 2) ? " ▲" : next?.up === false || up < -2 ? " ▼" : "";
    return `<div class="objective active mission${ticking ? " contested" : ""}${edge ? " edge" : ""}" aria-label="${escape(q.label)}" style="left:${at.x.toFixed(0)}px;top:${at.y.toFixed(0)}px${edge ? `;--bearing:${edge.angle.toFixed(3)}rad` : ""}">${edge ? '<i class="pointer"></i>' : ""}<b class="verb">${q.pull ? "THEY ARE AT IT" : verb}</b><span class="pin">${ticking ? left(g, q.until!) : n}</span><small>${escape(q.label)} · ${Math.round(dist(p, q))}m${level}</small></div>`;
  };
  // One that has to be guarded takes all their attention; the rest wait.
  const ticking = m.goals.some((q) => q.until !== undefined && !q.wait);
  const marks = m.goals
    .map((q, i) => ({ q, n: i + 1 }))
    .filter(({ q }) => (q.open && !q.done && (!ticking || q.urgent) && !(q.near && dist(p, q) > q.near)) || q.until !== undefined)
    .sort((a, b) => dist(p, a.q) - dist(p, b.q))
    .map(({ q, n }) => mark(q, n));
  return [...marks, ...doubts];
}

/** On the way in, for someone who has been before; everyone still flying has to ask for it. */
function skipRide(g: Game, p: Soldier, key: string) {
  const m = g.mission!;
  if (m.stage !== "ride" || !p.aloft || m.tally[`off${p.id}`] !== undefined || !flownIn()) return "";
  const others = players(g).filter((q) => q !== p && q.aloft && !m.tally[`skip${q.id}`]).length;
  return m.tally[`skip${p.id}`] && others ? `<small>WAITING FOR ${others}</small>` : `<small>HOLD ${key} · SKIP THE FLIGHT</small>`;
}

/** What Interact would do here, or is doing. */
export function missionPrompt(g: Game, p: Soldier, key: string, jumpKey = "SPACE"): string {
  const m = g.mission!;
  const own = missionScript(m.id).view?.prompt?.(g, p, { interact: key, jump: jumpKey });
  if (own !== undefined) return own + skipRide(g, p, key);
  if (m.result) return "";
  // In a two-seater the crew has its own marks (src/flight/hud.ts).
  if (m.air) return "";
  if (p.aloft && m.eye?.way === "away") return `<small><b>HOLD ${key} · PUT OUT THE FIRE</b></small>${bar(1 - m.eye.fire)}`;
  // The rest of what he can do stands at the foot of the screen, clear of his sights.
  if (p.aloft) return "";
  if (p.hp <= 0)
    return `<h2>YOU'RE OUT</h2><p>${m.goals.some((q) => q.open && !q.done && q.id !== "jump") ? "You come back when the next job is done" : "Your friends can still win"}</p>`;
  if (p.downed && canStandAgain(g, p)) {
    const held = m.rising[p.id] ?? 0;
    return `<h2 class="downed-title">YOU'RE DOWN · ${left(g, p.downed.bleedUntil)}s</h2><small><b>HOLD ${key} · GET UP</b> · ${m.winds === 1 ? "LAST TIME" : `${m.winds} LEFT`}</small>${held ? bar(held / missionRules.riseTicks) : ""}`;
  }
  if (p.downed) return "";
  const goal = goalInReach(g, p);
  if (!goal) return "";
  return `<small><b>HOLD ${key} · ${escape(goal.verb)}</b> · ${escape(goal.label.toUpperCase())}</small>${goal.progress ? bar(goal.progress / goal.ticks) : ""}`;
}

/** Still hidden, with guards about: a flare is one of theirs, and not a call of the player's. */
const underWatch = (g: Game) => !!g.mission?.wary && !g.mission.result && g.mission.tally.alarm === undefined;

/** What goes wrong aboard the airship. */
const wheelTrouble: Record<string, string> = {
  engine: "AN ENGINE HAS STOPPED · START IT",
  ropes: "THE RUDDER IS JAMMED · FREE THE ROPES",
  rake: "THEY'RE SHOOTING AT THE CONTROL CAR · STAY LOW",
  dive: "ONE OF OURS IS COMING DOWN · HOLD ON",
  torn: "SHE'S TORN OPEN · DROP TO THE CATWALK OR CROSS THE GIRDER",
  rush: "LAST RUSH · HOLD THE WHEEL",
};
/** A line across the screen when something changes, and whether it is good news. */
export function missionNotice(g: Game, e: Event): { text: string; good: boolean } | undefined {
  if (e.type === "flare" && e.phase === "call" && underWatch(g)) return { text: "FLARE · STAND STILL", good: false };
  if (e.type !== "mission") return undefined;
  const name = (id: number) => (id === g.localPlayerId ? "YOU" : shownName(g, g.players[id]).toUpperCase());
  if (e.phase === "goal") {
    const said = g.mission?.goals.find((q) => q.id === e.goal)?.said;
    return said ? { text: said, good: true } : undefined;
  }
  if (e.phase === "beat") return g.mission && missionScript(g.mission.id).beats?.list.find((b) => b.id === e.beat)?.says;
  if (e.phase === "air") {
    const n = e.count ?? 0,
      ace = g.mission?.air?.ace ?? "triplane",
      crew = crewOf(g.mission, g.localPlayerId);
    // What befalls the other machine is told as news of friends, or not at all.
    if (e.crew !== undefined && e.crew !== crew?.id) return friendsNews(e.news);
    const lines: Record<typeof e.news, { text: string; good: boolean }> = {
      scouts: { text: n > 1 ? `${n} ENEMY PLANES BEHIND YOU` : "ENEMY PLANE BEHIND YOU", good: false },
      ace: {
        text: {
          triplane: "RED TRIPLANE BEHIND YOU · FLY HOME",
          black: "BLACK PLANE HIGH ABOVE YOU · WATCH FOR HIS DIVE",
          brother: "TWO BLUE TRIPLANES BEHIND YOU · FLY HOME",
        }[ace],
        good: false,
      },
      aceDown: {
        text: {
          triplane: "RED TRIPLANE SHOT DOWN",
          black: "BLACK PLANE SHOT DOWN",
          brother: n ? "ONE BLUE TRIPLANE DOWN · THE OTHER IS ANGRY" : "BOTH BLUE TRIPLANES DOWN",
        }[ace],
        good: true,
      },
      leak: { text: "FUEL LEAK", good: false },
      plugged: { text: "LEAK FIXED", good: true },
      lost: { text: "YOUR PLANE IS GOING DOWN", good: false },
      seats: { text: crew?.pilot === g.localPlayerId ? "YOU FLY" : "YOU'RE ON THE REAR GUN", good: true },
      free: { text: "YOU HAVE THE CONTROLS · GO FOR THE BALLOONS", good: true },
      hunted: { text: "ENEMY BEHIND OUR PLANE · HELP HIM", good: false },
      saved: { text: "YOU SAVED A FRIEND", good: true },
      mateDown: { text: `WE LOST A PLANE · ${n} OF OURS LEFT`, good: false },
      melee: { text: `${n} ENEMY PLANES AHEAD · STAY TOGETHER`, good: false },
      fled: { text: "THEY ARE RUNNING", good: true },
      aceHurt: { text: ace === "black" ? "THE BLACK PLANE IS RUNNING · FINISH HIM" : "THE TRIPLANE IS HIT · HE WILL BE BACK", good: true },
      winch: { text: "WINCH SMASHED · THAT BALLOON STAYS UP", good: true },
      gunWagon: { text: "THE TRAIN'S GUNS ARE GONE · BOMB THE WAGONS", good: true },
      trainAway: { text: "THE TRAIN GOT AWAY · ONE MORE IS COMING", good: false },
      scramble: { text: "THEY HEARD YOU · THEIR PLANES ARE STARTING UP", good: false },
      petrol: { text: "THEIR PETROL IS BURNING", good: true },
      fire: { text: "ENGINE ON FIRE", good: false },
      fireOut: { text: "FIRE OUT · THE ENGINE IS FAILING", good: true },
      engineStops: { text: "THE ENGINE HAS STOPPED · GLIDE HOME", good: false },
      joined: { text: "YOU FLY WITH THE SQUADRON NOW", good: true },
      sitOut: { text: "NO PLANES LEFT · YOU WILL BE BACK", good: false },
      down: { text: "YOU ARE DOWN SAFELY", good: true },
      back: { text: n ? `NEW PLANE · ${n} LEFT` : "NEW PLANE · YOUR LAST ONE", good: false },
    };
    return lines[e.news];
  }
  if (e.phase === "burst")
    return e.kind === "balloon" && g.mission?.air?.balloons.some((b) => b.burnt === undefined)
      ? { text: "BALLOON BURNING", good: true }
      : undefined;
  if (e.phase === "spotted") return { text: "A GUARD SEES YOU · STOP HIM", good: false };
  if (e.phase === "stir") return { text: "ONE RUNS FOR THE GONG · STOP HIM", good: false };
  if (e.phase === "heard") return { text: "HE SHOUTED · STOP WHOEVER HEARD HIM", good: false };
  if (e.phase === "fuse") return { text: "THE FUSE WENT OUT · LIGHT BOTH TOGETHER", good: false };
  if (e.phase === "calm") return { text: "NOBODY ELSE HEARD", good: true };
  if (e.phase === "alarm")
    return {
      text:
        g.mission?.tally.burns && !g.mission.goals.some((q) => q.id === "plans" && q.done)
          ? "ALARM! THEY WILL BURN THE PLANS"
          : g.mission?.goals.some((q) => q.id === "plans" && q.done)
            ? "THEY KNOW · RUN HOME"
            : "ALARM! THEY KNOW YOU'RE HERE",
      good: false,
    };
  if (e.phase === "eye") {
    const up = !!g.localPlayer.aloft;
    if (e.news === "fire") return { text: up ? "WE ARE ON FIRE · PUT IT OUT" : "YOUR PLANE IS ON FIRE · YOU ARE ALONE", good: false };
    if (e.news === "back") return { text: up ? "FIRE OUT · GOING BACK" : "YOUR PLANE IS COMING BACK", good: true };
    if (e.news === "whistle") return { text: up ? "WHISTLE · COVER THEM" : "WHISTLE · GO", good: true };
    if (e.news === "patrol") return { text: "PATROL COMING", good: false };
    if (e.news === "tank") return { text: up ? "TANK · BOMB IT" : "TANK COMING · THE PLANE CAN BOMB IT", good: false };
    if (e.news === "tankDown") return { text: "TANK DESTROYED", good: true };
    if (e.news === "loaded") return { text: "BOTH PILOTS ARE IN THE CAR", good: true };
    if (!up) return undefined;
    return { text: { circle: "CIRCLING THERE", pass: "GOING IN LOW", high: "CLIMBING · THEY HIT YOU LESS" }[e.news], good: true };
  }
  if (e.phase === "downedScout") return { text: "ENEMY PLANE SHOT DOWN", good: true };
  if (e.phase === "stage" && e.stage === "captive") return { text: "ONE SAVED · THEY HAVE THE OTHER", good: true };
  if (e.phase === "stage" && e.stage === "host") return { text: "THE FOG LIFTS · HOLD THE CHURCH", good: false };
  if (e.phase === "stage" && e.stage === "car") return { text: "CAR COMING · GET IN", good: true };
  if (e.phase === "stage" && e.stage === "home") return { text: "GO · DRIVE TO THE RAILHEAD", good: true };
  if (e.phase === "caught") return { text: "ENGINE CAR GONE", good: true };
  if (e.phase === "ride" || e.phase === "horse" || e.phase === "stand") return rideNotice(g, e);
  if (e.phase === "lost" && g.mission?.ride) return { text: `WELL BLOWN UP · ${e.label.toUpperCase()}`, good: false };
  if (e.phase === "lost") return { text: "THEY CUT THE WHEEL FREE · TIE IT AGAIN", good: false };
  if (e.phase === "stage" && e.stage === "wheel") return { text: "GO DOWN TO THE CONTROL CAR · TAKE THE WHEEL", good: true };
  if (e.phase === "stage" && e.stage in wheelTrouble) return { text: wheelTrouble[e.stage], good: false };
  if (e.phase === "stage" && e.stage === "burning") return { text: "IT'S ON FIRE · GET OUT", good: false };
  if (e.phase === "away") return { text: `${name(e.actor)} ${e.actor === g.localPlayerId ? "HAVE" : "HAS"} JUMPED`, good: true };
  if (e.phase === "back") return { text: `${name(e.actor)} ${e.actor === g.localPlayerId ? "ARE" : "IS"} BACK`, good: true };
  return undefined;
}

type AirNews = Extract<Event, { type: "mission"; phase: "air" }>["news"];
/** What the players in one machine hear of the other. */
function friendsNews(news: AirNews): { text: string; good: boolean } | undefined {
  const lines: Partial<Record<AirNews, { text: string; good: boolean }>> = {
    joined: { text: "A SECOND PLANE JOINS YOU", good: true },
    lost: { text: "YOUR FRIENDS ARE GOING DOWN", good: false },
    back: { text: "YOUR FRIENDS HAVE A NEW PLANE", good: true },
    sitOut: { text: "YOUR FRIENDS ARE OUT OF PLANES · HOLD ON TILL THEY ARE BACK", good: false },
    fire: { text: "YOUR FRIENDS ARE ON FIRE · COVER THEM", good: false },
    fireOut: { text: "THEIR FIRE IS OUT · STAY WITH THEM", good: true },
    engineStops: { text: "THEIR ENGINE HAS STOPPED", good: false },
    down: { text: "YOUR FRIENDS ARE DOWN SAFELY", good: true },
  };
  return lines[news];
}

/** What each of the crew did, and who came home. */
function flightNumbers(g: Game): (readonly [string, string])[] {
  const m = g.mission!,
    t = m.tally,
    { crews } = m.air!,
    crew = crews.flatMap((c) => [c.pilot, c.gunner]).filter((id) => id >= 0);
  const name = (id: number) =>
    m.crewmen?.includes(id)
      ? crewOf(m, g.localPlayerId) === crewOf(m, id)
        ? "your crewmate"
        : "their crewmate"
      : id === g.localPlayerId
        ? "you"
        : escape(shownName(g, g.players[id]));
  return [
    ...crew
      .sort((a, b) => Number(b === g.localPlayerId) - Number(a === g.localPlayerId))
      .map((id) => [`Shot down by ${name(id)}`, `${t[`by${id}`] ?? 0}`] as const),
    ["Friends saved", `${t.saved ?? 0}`],
    m.air!.raid === "field"
      ? ["Burned on their airfield", `${t.burned ?? 0} of ${m.air!.parked.length}`]
      : ["Train", t.train === 2 ? "First try" : t.train ? "Second try" : "Got away"],
    ["Planes home", `${mates(m).length + crews.filter((c) => c.safe).length} of 6`],
  ];
}
/** The end of it: the time, the star, and what stands in the record. Writes a win down, so call it once. */
export function missionReturn(g: Game) {
  const m = g.mission!,
    brief = missionBriefs[m.id],
    level = g.botSettings.difficulty as Level,
    seconds = (m.took ?? 0) / 30;
  const won = m.result === "won";
  const said = won ? recordMission(m.id, level, seconds, undefined, m.tally.unseen === 1) : undefined;
  const step = resumeOf(m)?.step,
    from = missionScript(m.id).steps?.find((s) => s.id === step)?.label;
  const news = !won
    ? from
      ? `Try again. On ${levelNames[level]} you start from ${from}. The clock goes on from here.`
      : "Try again. You start from the beginning."
    : said!.star
      ? `${levelNames[level]} star earned.`
      : said!.best
        ? `New best time on ${levelNames[level]}, ${Math.max(1, Math.round(said!.before! - seconds))} seconds faster.`
        : `Your best on ${levelNames[level]} is still ${clockText(said!.before!)}.`;
  const ghost = won && m.tally.unseen === 1 ? ` ${said!.mark ? "New mark" : "Mark"} ◆: in and out of the dugout unseen.` : "";
  const told = m.ride
    ? rideNumbers(g)
    : m.air
      ? flightNumbers(g)
      : g.map.mission?.raid
        ? raidReport(g)
        : won
          ? missionScript(m.id).view?.numbers?.(g, (p) => escape(shownName(g, p)))
          : undefined;
  const numbers = told
    ? `<dl class="mission-numbers">${told.map(([name, n]) => `<div><dt>${name}</dt><dd>${n}</dd></div>`).join("")}</dl>`
    : "";
  return {
    /** What it does for the service record. */
    win: said && { level, star: said.star },
    /** What the next go starts from, where that is not the beginning. */
    from,
    title: won ? "Mission complete" : "Mission failed",
    subtitle: `${brief.name} · ${levelNames[level]} · ${clockText(seconds)}${m.before && won ? ` · go ${m.before.goes + 1}` : ""}${m.reason ? ` · ${escape(m.reason)}` : ""}`,
    html: `<section class="mission-return" aria-label="Mission record">${starsHTML(missionRecords()[m.id], won ? level : undefined)}<p>${news}${ghost} ${won ? brief.won : brief.lost}</p>${numbers}</section>`,
  };
}
