import { benchDrills, isBenchGoal, mortarDrill, strafeDistance, type TrainingSession } from "./training";
import { formatDelta, formatTrialTime, nextMedal } from "./training-trial";
import {
  bayonetLane,
  demolitionMarks,
  movementMarks,
  trainingWire,
  wireMarks,
  trainingAid,
  trainingFinale,
  trainingForwardZ,
  trainingStations,
  trainingTank,
  trainingMap,
} from "./training-map";
import { LoadoutPicker } from "./loadout-picker";
import { keyLabel, type ControlSettings, type ControlAction } from "./controls";
import { dist } from "./map";
import type { Vec } from "./engine/vec";
import { canDropEmptyFlame, flameRules } from "./flamethrower";
import { cloudPosition, masked } from "./gas";
import { activeTank, crewTank } from "./tanks";
import { weaponProfile } from "./weapons";
import { dominationRules, flagOccupant } from "./domination";
import type { Game } from "./simulation";
import { aimName, fireName, inputNames, pauseName } from "./input-names";

const escape = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
// The lessons are written for the mouse; a controller's triggers stand in for it.
const mouseWords = (text: string) =>
  inputNames.pad
    ? text
        .replace(/\b[Cc]lick LMB/g, (at) => `${at[0] === "C" ? "Press" : "press"} LMB`)
        .replace(/LMB/g, fireName())
        .replace(/RMB/g, aimName())
    : text;
const controlsIn = (text: string, settings: ControlSettings) =>
  escape(mouseWords(text)).replace(/\{(\w+)\}/g, (_, action: ControlAction) => `<kbd>${escape(keyLabel(settings.bindings[action]))}</kbd>`);

// What the training sergeant says: why you are here, then a word as each
// exercise opens and a push toward the next one when it is done. Text only;
// the game uses no generated voices.
export const sergeantLines: Record<string, { intro: string; done: string }> = {
  movement: {
    intro: "Every man here goes up the line within the fortnight. Learn to move like a soldier first: step, run, crawl, climb.",
    done: "You move like a soldier now. Off to the rifle range. Follow the road, and don't dawdle.",
  },
  weapons: {
    intro: "Your rifle first, then every weapon the battalion carries. Take each one off the bench behind you when I call for it.",
    done: "Good shooting. The grenade bay is next, along the road.",
  },
  grenades: {
    intro: "A bomb clears a trench bay; smoke hides your advance. Throw high and let the fuse do its work.",
    done: "Fritz will hear that. On to the bayonet lane.",
  },
  bayonet: {
    intro:
      "When the rounds run out, it comes to cold steel. Thrust the sacks on the left, then charge the one on the right at a run, through the trench.",
    done: "That's the spirit. Now let the guns do the work: fire support, down the road.",
  },
  artillery: {
    intro:
      "Every battalion carries its own little artillery: the trench mortar. Get it into the pit, range on that house and walk your bombs onto it.",
    done: "Right on target. The big guns are next: the demolition yard will show you what shells do to cover.",
  },
  destruction: {
    intro: "Walls, trees and ground all give way under shellfire. Don't trust cover that's already been hit.",
    done: "Remember that when you're behind a wall. Gas drill next.",
  },
  gas: {
    intro: "Gas kills the slow. Mask on, seal it, and know it still hurts. Wounds don't mend themselves: use the aid post.",
    done: "Still breathing? Good. The tank park is down the road.",
  },
  tank: {
    intro: "A tank is a steel box that crushes wire and shrugs off rifles, but it ditches in a trench. Drive it with care.",
    done: "Out you get. The squad exercise is waiting.",
  },
  squad: {
    intro: "Now with live opposition. Fire to make them duck, then help your section put two of them down.",
    done: "Your section held. One last exercise: the final assault.",
  },
  finale: {
    intro: "Put it all together. Screen the approach, go in with your section, clear the defenders and take flag C.",
    done: "You'll do. Report to your battalion.",
  },
};
const sergeant = (line: string) =>
  `<strong class="training-instructor">Training sergeant</strong><span class="training-sergeant">“${escape(line)}”</span>`;

export interface TrainingCue {
  at: Vec;
  label: string;
  height?: number;
  radius?: number;
}

export function trainingCue(session: TrainingSession, g: Game): TrainingCue | undefined {
  if (session.basic) return session.basic.marker(g);
  if (session.free) return;
  const route = session.routePoint;
  if (route && session.nextStation !== null) {
    const entry = trainingStations[session.nextStation];
    const label = route.trench ? "Trench exit" : route.at === entry ? entry.name : "Camp road";
    return { ...route, label };
  }
  if (session.passed) return;
  const p = g.players[0],
    goal = session.nextGoal,
    s = session.station;
  switch (goal) {
    case "walk":
      return { at: movementMarks.walk, label: "Walk here", radius: 1.4 };
    case "sprint":
      return { at: movementMarks.sprint, label: "Sprint here", radius: 1.3 };
    case "strafe":
      return { at: movementMarks.sprint, label: "Footwork", radius: 2.2 };
    case "wire":
      return session.underWire ||
        (p.prone && Math.abs(p.x - trainingWire.x) < trainingWire.w / 2 && Math.abs(p.z - trainingWire.z) < trainingWire.d / 2)
        ? { at: wireMarks.exit, label: "Out of the wire", radius: 1.2 }
        : { at: wireMarks.entry, label: "Wire crawl", radius: 1.2 };
    case "hop":
      return { at: movementMarks.hop, label: "Jump lane", radius: 1.2 };
    case "mantle":
      return { at: movementMarks.mantle, label: "Climb this wall", radius: 0.85 };
    case "step":
      return p.y > -0.3 && p.z > 49
        ? { at: movementMarks.trench, label: "Enter the trench", radius: 0.85 }
        : { at: movementMarks.step, label: "Firing step", radius: 0.75 };
    case "crouch":
    case "view":
    case "gasMask":
      return;
    case "deployGun":
      return { at: s, label: "Gun setup area", radius: 1.6 };
    case "reloadGun":
    case "packGun":
    case "fireGun": {
      const gun = g.emplacements.get(0);
      if (!gun) return { at: s, label: "Gun setup area", radius: 1.6 };
      if (p.mountedGun === undefined || goal === "packGun") return { at: gun.at, label: "Your gun", height: 1.7, radius: 0.9 };
      if (goal === "reloadGun") return;
      break;
    }
    case "flame": {
      const kit = g.flames.kits[0];
      if (kit.at) return { at: kit.at, label: "Flamethrower", radius: 0.8 };
      break;
    }
    case "reload":
      return;
    case "scope":
    case "machineGun":
    case "semi":
      if (!holdingBench(session, g)) return { at: benchDrills[goal].bench, label: benchDrills[goal].label, height: 1.3, radius: 1 };
      break;
    case "grenade":
      return { at: s.target, label: "Grenade target", height: 2.7, radius: 3 };
    case "smoke":
      return { at: { x: s.x, z: s.z + 12 * trainingForwardZ(s) }, label: "Smoke practice area", radius: 2.5 };
    case "mortarSet":
      return g.emplacements.get(0)?.mortar && session.free
        ? undefined
        : { at: mortarDrill.pit, label: "Mortar pit", radius: mortarDrill.pitRadius - 0.5 };
    case "mortarFire":
    case "mortarHit":
      return { at: s.target, label: "Target house", height: 4.5, radius: mortarDrill.hitRadius };
    case "breach":
      return { at: demolitionMarks.breach, label: "Demolition house", height: 8 };
    case "tree":
      return { at: demolitionMarks.tree, label: "Marked pine", height: 7.8 };
    case "crater":
      return { at: demolitionMarks.crater, label: "Crater practice area", radius: 2.5 };
    case "gasCall":
    case "gasLand":
      return { at: s.target, label: "Gas target square", radius: 3.5 };
    case "gasExposure": {
      const cloud = session.gasCloud(g);
      return cloud && { at: cloudPosition(cloud, g.tick), label: "Gas crossing", radius: 4 };
    }
    case "firstAid":
      return { at: trainingAid, label: "Aid post", radius: 1.8 };
    case "tankBoard":
    case "tankSteer":
    case "tankDrive":
    case "tankFire":
    case "tankExit": {
      const tank = activeTank(g, p.team);
      if (p.tank === undefined) return tank && { at: tank, label: tank.name, height: 3 };
      if (goal === "tankSteer") return { at: trainingTank.steeringGate, label: "Steering gate", radius: 3 };
      if (goal === "tankDrive") return { at: trainingTank.firingBay, label: "Firing bay", radius: 3 };
      if (goal === "tankFire") return { at: s.target, label: "Cannon target", height: 3.1, radius: 3 };
      return;
    }
    case "prepareAssault":
    case "advanceAssault":
      return { at: trainingFinale.approach, label: "Squad approach", radius: 2.4 };
    case "capture":
      return {
        at: g.sectors[0],
        label: g.sectors[0].owner === p.team ? "Secured flag C" : "Capture flag C",
        height: 3,
        radius: dominationRules.radius,
      };
  }
  // The bayonet lane points at a sack in the lane the drill uses.
  const lane = (q: typeof p) => !q.strawDummy || (goal === "charge") === (q.x === bayonetLane.charge.x && q.z === bayonetLane.charge.z);
  const target = g.players
    .filter((q) => q.team === "red" && q.hp > 0 && session.active.has(q.id) && lane(q))
    .reduce<typeof p | undefined>((nearest, q) => (!nearest || dist(p, q) < dist(p, nearest) ? q : nearest), undefined);
  return target && { at: target, label: target?.strawDummy ? "Straw dummy" : "Practice target", height: 2.6 };
}

/** Whether the trainee holds the weapon the current bench drill lays out. */
export function holdingBench(session: TrainingSession, g: Game) {
  const goal = session.nextGoal,
    p = g.players[0];
  if (!isBenchGoal(goal)) return true;
  const id = session.benchWeapon(goal).id;
  return p.inventory?.primary.id === id;
}

export function trainingHUD(session: TrainingSession, g: Game) {
  const done = session.progress[session.lesson],
    cue = trainingCue(session, g),
    p = g.players[0];
  const bearing = cue ? Math.atan2(cue.at.x - p.x, -(cue.at.z - p.z)) - p.yaw : 0;
  return `<small>${session.free ? "FREE PRACTICE" : `STATION ${session.lesson + 1} OF ${trainingStations.length}`}</small>
    <h2>${escape(session.station.name)}</h2>
    ${session.free ? "" : `<div class="training-progress" aria-label="Exercise progress">${session.goals.map((id) => `<i class="${done.has(id) ? "passed" : ""}"></i>`).join("")}</div>`}
    ${cue ? `<small class="training-direction"><span class="training-bearing" style="transform:rotate(${bearing}rad)">↑</span> ${escape(cue.label)} · ${Math.round(dist(p, cue.at))} m</small>` : ""}
    ${trialClock(session)}
    <small>${pauseName()} · TRAINING MENU</small>`;
}

export function trialClock(session: TrainingSession) {
  const trial = session.trial;
  if (!trial) return "";
  if (!trial.started) return `<small class="training-trial waiting">⏱ 0:00.0 · Clock starts when you move</small>`;
  const target = nextMedal(trial.ticks);
  // Ahead or behind your best run at the last station passed.
  const last = trial.splits.length - 1,
    best = session.bestSplits?.[last];
  const delta =
    last >= 0 && best !== undefined
      ? ` <span class="${trial.splits[last] <= best ? "ahead" : "behind"}">${formatDelta(trial.splits[last] - best)}</span>`
      : "";
  return `<small class="training-trial ${target?.id ?? "none"}">⏱ <b>${formatTrialTime(trial.ticks)}</b>${delta}${target ? ` · ${target.label} pace, under ${formatTrialTime(target.ticks)}` : " · Past bronze, finish it"}</small>`;
}

/** The split line under "Station complete" during a timed run. */
export function splitLine(session: TrainingSession, index = session.lesson) {
  const split = session.trial?.splits[index] ?? (session.trialResult && session.trialResult.splits[index]);
  if (split === undefined) return "";
  const best = session.bestSplits?.[index];
  return `<span class="training-split">Split ${formatTrialTime(split)}${best !== undefined ? ` <b class="${split <= best ? "ahead" : "behind"}">${formatDelta(split - best)} vs best</b>` : ""}</span>`;
}

export function trainingPrompt(session: TrainingSession, g: Game, settings: ControlSettings) {
  if (session.free) return "";
  const p = g.players[0],
    goal = session.nextGoal;
  if (!goal) {
    const next = session.nextStation;
    const action =
      next === null
        ? `Press ${inputNames.pad?.pause ?? "Escape"} to replay an exercise or choose a map.`
        : session.routePoint?.trench
          ? `Take the marked ramp out of the trench, then follow the road to ${trainingStations[next].name}.`
          : `Follow the marked route to ${trainingStations[next].name}. The exercise starts when you arrive.`;
    const title = session.completed === trainingStations.length ? "Training course complete" : "Station complete";
    return `<strong class="training-passed">✓ ${title}</strong>${splitLine(session)}${sergeant(sergeantLines[session.id].done)}<span>${controlsIn(action, settings)}</span>`;
  }
  const cue = trainingCue(session, g),
    distance = cue ? dist(p, cue.at) : Infinity;
  let instruction: string;
  switch (goal) {
    case "walk":
      return `${sergeant("Welcome to the depot, recruit. Ten exercises stand between you and the front, and each one is something that will keep you alive out there. Do them in order and do them quick: the clock is running.")}
      <span>${controlsIn("Hold {forward} to walk into the highlighted circle.", settings)}</span>`;
    case "sprint":
      instruction = `${settings.toggleSprint ? "Tap" : "Hold"} {sprint} while moving into the next circle.`;
      break;
    case "crouch":
      instruction =
        session.standingAfterCrouch && p.crouched
          ? "Press {crouch} again to stand."
          : p.crouched
            ? "Stand with {crouch}, then press it to crouch again."
            : "Press {crouch} to crouch.";
      break;
    case "strafe": {
      const moved = session.strafeProgress;
      const left = [
        ["left", "{left} left"],
        ["right", "{right} right"],
        ["back", "{backward} back"],
      ] as const;
      const todo = left.filter(([id]) => moved[id] < strafeDistance).map(([, text]) => text);
      instruction = `Keep facing forward and step ${todo.join(", ")}. Every direction matters under fire.`;
      break;
    }
    case "wire":
      instruction = session.underWire
        ? "Stay low and keep moving to the far end of the wire."
        : distance > 1.5
          ? "Go to the barbed wire lane."
          : p.prone
            ? "Crawl forward under the wire."
            : "The wire is too low to crouch under. Press {prone} to go prone, then crawl under it.";
      break;
    case "hop":
      instruction = distance > 1.8 ? "Move to the highlighted jump lane." : "Press {mantle} to jump inside the lane.";
      break;
    case "mantle":
      instruction = distance > 1.25 ? "Move to the circle at the brick wall." : "Face the brick wall and press {mantle} to climb over.";
      break;
    case "view":
      instruction = "Press {view} to switch camera views.";
      break;
    case "step":
      instruction =
        p.y > -0.3 && p.z > 49
          ? "Walk into the marked trench."
          : distance > 0.95 || p.y < -0.7
            ? "Face the raised shelf and press {mantle} as you move toward it."
            : "Hold RMB and click LMB to fire over the trench lip.";
      break;
    case "rifle":
      instruction =
        p.weapon === "pistol"
          ? "Press {primary} to draw your service rifle."
          : "Hold RMB to aim at the highlighted target. Click LMB to hit it.";
      break;
    case "reload":
      instruction =
        p.weapon === "pistol"
          ? "Press {primary} to draw your service rifle."
          : p.reloadAt
            ? "Wait for your rifle to finish reloading."
            : p.ammo === weaponProfile(p).magazine
              ? "Fire a round, then press {reload}."
              : "Press {reload} to reload your service rifle.";
      break;
    case "scope":
    case "machineGun":
    case "semi":
      if (!holdingBench(session, g)) {
        const name = benchDrills[goal].label.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase());
        instruction =
          distance > 1.5
            ? `Collect the ${name} from the bench behind the firing line.`
            : `Press {interact} to take the ${name}. Your rifle stays on the bench.`;
        break;
      } else if (p.weapon === "pistol") {
        instruction = "Press {primary} to draw it.";
        break;
      }
      instruction =
        goal === "scope"
          ? "Hold RMB to look through the scope and click LMB to hit a target."
          : goal === "machineGun"
            ? "Hold LMB for a burst and hit a target."
            : "The AR-01 fires as fast as you click. Hit a target.";
      break;
    case "pistol":
      instruction =
        p.weapon === "pistol" ? "Click LMB to hit a target with the pistol." : "Press {sidearm} to draw your pistol, then hit a target.";
      break;
    case "flame": {
      const kit = g.flames.kits[0];
      instruction = canDropEmptyFlame(g, p)
        ? "Press {interact} to drop the empty one and try again."
        : kit.at
          ? distance > 1.7
            ? "Move to the highlighted flamethrower."
            : "Press {interact} to pick up the flamethrower."
          : p.weapon !== "flamethrower"
            ? "Press {primary} to ready the flamethrower."
            : distance > flameRules.range - 1
              ? "Move closer to the highlighted target."
              : "Aim at the target and hold LMB.";
      break;
    }
    case "deployGun":
      instruction =
        distance > 4
          ? "Return to the highlighted gun setup area."
          : "Face the range targets. Press {emplace}, then click LMB to set up the gun.";
      break;
    case "fireGun":
    case "reloadGun":
    case "packGun": {
      const gun = g.emplacements.get(0);
      if (!gun) instruction = "Face the range. Press {emplace}, then click LMB to set up the gun.";
      else if (goal === "packGun")
        instruction = p.mountedGun !== undefined ? "Press {interact} to dismount." : "Stand beside the gun and press {emplace} to pack it.";
      else if (gun.readyAt > g.tick) instruction = "Wait for the gun to finish setting up.";
      else if (p.mountedGun === undefined) instruction = "Approach the gun and press {interact} to mount it.";
      else if (goal === "reloadGun") instruction = "Fire a short burst if the gun is full, then press {reload}.";
      else instruction = "Hold LMB to hit a target with the mounted gun.";
      break;
    }
    case "grenade":
      instruction =
        p.throwAction || g.grenades.some((q) => q.actor === 0 && !q.kind)
          ? "Watch where the grenade lands."
          : "Aim slightly above the highlighted group and press {grenade} to throw.";
      break;
    case "smoke":
      instruction =
        p.throwAction || g.grenades.some((q) => q.actor === 0 && q.kind === "smoke")
          ? "Wait for the smoke to bloom."
          : "Press {smoke} to throw smoke into the lane.";
      break;
    case "thrust":
      instruction =
        distance > 3
          ? "Walk up the thrust lane to a straw dummy."
          : "When the crosshair turns gold, press {melee}: the lunge carries the blade home.";
      break;
    case "charge":
      instruction =
        distance < 6
          ? "Use {backward} to back up and leave room for a run-up."
          : "Sprint down the charge lane, through the trench, and press {melee} as you run. The blade strikes by itself when you reach the sack. In battle, {whistle} calls nearby riflemen to charge with you.";
      break;
    case "mortarSet": {
      const tube = g.emplacements.get(0);
      instruction = tube?.mortar
        ? "That's outside the pit. Stand beside the tube and press {emplace} to pack it, then set it up in the marked pit."
        : dist(p, mortarDrill.pit) > mortarDrill.pitRadius
          ? "The house is too close to range on from here. Carry the trench mortar to the marked pit."
          : "Face the target house. Press {emplace}, then click LMB to set up the tube.";
      break;
    }
    case "mortarFire":
    case "mortarHit": {
      const tube = g.emplacements.get(0);
      if (!tube?.mortar) instruction = "Press {emplace}, then click LMB to set the tube up again in the pit.";
      else if (tube.readyAt > g.tick) instruction = "Wait for the tube to finish setting up.";
      else if (p.mountedGun === undefined) instruction = "Step up to the tube and press {interact} to man it.";
      else if (g.mortars.bombs.some((b) => b.owner === 0)) instruction = "Bomb in the air. Watch where it falls.";
      else
        instruction =
          goal === "mortarFire"
            ? "Turn the tube toward the house, press {forward}/{backward} until the ring sits on it, then click LMB for a test shot."
            : "Read the splash report, correct the range or the line, and drop another bomb onto the house.";
      break;
    }
    case "breach":
      instruction =
        "Press {tactical} to open the map and shell the highlighted house. In battle a gold ARTILLERY READY banner tells you when the guns can be called.";
      break;
    case "tree":
      instruction = "Press {tactical} and shell the marked pine.";
      break;
    case "crater":
      instruction = "Use {grenade} or the map ({tactical}) to blast open ground.";
      break;
    case "gasCall":
      instruction = "Press {tactical} to open the map and call Gas Shells on the marked square.";
      break;
    case "gasMask":
      instruction = masked(p, g.tick)
        ? "Press {mask} to remove the mask, then put it back on."
        : p.gasMask?.worn
          ? "Wait for the mask to seal."
          : "Press {mask} to put on your gas mask.";
      break;
    case "gasLand":
      instruction = "Stay here and watch the marked square for the gas cloud.";
      break;
    case "gasExposure":
      instruction = masked(p, g.tick)
        ? "Walk into the marked cloud. The mask reduces gas damage."
        : "Put on your mask with {mask} and wait for it to seal before entering.";
      break;
    case "firstAid":
      instruction =
        distance > 1.8
          ? "Leave the cloud and go to the marked aid post."
          : "Press {interact} to use the health pack. Health does not regenerate on its own.";
      break;
    case "tankBoard":
    case "tankSteer":
    case "tankDrive":
    case "tankFire":
    case "tankExit": {
      const tank = crewTank(g, p);
      if (!tank)
        instruction = activeTank(g, p.team)
          ? "Go to the marked tank and press {interact} to drive it."
          : `Open the Training menu with ${inputNames.pad?.pause ?? "Escape"} and reset the exercise to replace the tank.`;
      else if (goal === "tankSteer") instruction = "Use {forward}/{backward} to drive and {left}/{right} to steer through the marked gate.";
      else if (goal === "tankDrive") instruction = "Follow the marked track to the firing bay. Stay on level ground to avoid ditching.";
      else if (goal === "tankFire") instruction = "Aim to the side at the marked target and hold RMB to fire the Mark IV’s main gun.";
      else instruction = "Stop and press {interact} to climb out.";
      break;
    }
    case "prepareAssault":
      instruction = "Screen the marked approach with {smoke}, or use {tactical} to call artillery on flag C.";
      break;
    case "advanceAssault":
      instruction = "Move to the marked approach to advance with your squad.";
      break;
    case "reaction":
      instruction = "Fire close to an enemy to make them take cover.";
      break;
    case "defeat":
      instruction = `Help your squad defeat two opponents (${Math.min(2, p.kills)}/2).`;
      break;
    case "clear":
      instruction = "Clear the remaining defenders near flag C.";
      break;
    case "capture": {
      const flag = g.sectors[0];
      const progress = Math.floor(Math.max(0, p.team === "blue" ? flag.control : -flag.control) * 10) * 10;
      if (flag.owner === p.team) instruction = "Enter the secured zone at flag C.";
      else if (flag.contested) instruction = "Flag C is contested. Clear the zone.";
      else if (flagOccupant(g, p, flag)) instruction = `Hold flag C while it’s being secured · ${progress}%`;
      else instruction = `Enter flag C’s marked capture zone · ${progress}% secured`;
      break;
    }
  }
  const step = session.goals.indexOf(goal) + 1;
  // The sergeant opens each exercise until its first step is done.
  const opening =
    (step === 1 && session.id !== "movement") || (step === 2 && session.id === "movement") ? sergeant(sergeantLines[session.id].intro) : "";
  return `${opening}<small>STEP ${step} / ${session.goals.length}</small><span>${controlsIn(instruction, settings)}</span>`;
}

export function bindTrainingMenu(
  root: HTMLElement,
  session: TrainingSession,
  actions: {
    changed(): void;
    refill(): void;
    restart(): void;
    /** Asks a friend along to Basic training; missing where there is no co-op server. */
    friend?: (() => void) | undefined;
  },
) {
  const station = root.querySelector<HTMLSelectElement>("#training-station")!;
  const faction = root.querySelector<HTMLSelectElement>("#training-faction")!;
  const free = root.querySelector<HTMLInputElement>("#training-free")!;
  const modes = Array.from(root.querySelectorAll<HTMLInputElement>('input[name="camp-mode"]'));
  const show = () => {
    for (const mode of modes) mode.checked = mode.value === campMode(session);
    free.checked = session.free;
    station.value = String(session.lesson);
  };
  for (const mode of modes)
    mode.onchange = () => {
      if (mode.value === "basic") session.startBasic();
      else if (mode.value === "course") session.restartCourse();
      else session.practice = true;
      show();
      actions.changed();
    };
  station.onchange = () => {
    session.select(Number(station.value));
    show();
    actions.changed();
  };
  // The same loadout screen as the battle briefing, for the kits the camp lends,
  // in the chosen army's equipment.
  const mountKits = () => {
    const picker = new LoadoutPicker({
      map: trainingMap,
      chosen: session.loadout,
      caption: "Used in free practice and the final exercise",
      tanksOn: false,
      faction: session.faction,
      id: "training-loadout",
      heading: "Weapons",
      kits: ["rifleman", "marksman", "support", "emplacement"],
      kit: session.faction === "trainingBlue" ? "trainer" : "service",
    });
    root.querySelector("#training-kit-slot")?.replaceChildren(picker.element);
    picker.onchange = () => {
      session.loadout = picker.value;
      actions.changed();
    };
  };
  mountKits();
  faction.onchange = () => {
    session.faction = faction.value as TrainingSession["faction"];
    mountKits();
    actions.changed();
  };
  free.onchange = () => {
    session.practice = free.checked;
    show();
    actions.changed();
  };
  const friend = root.querySelector<HTMLElement>("#training-friend");
  if (friend && actions.friend) {
    friend.closest<HTMLElement>(".camp-friend")!.hidden = false;
    friend.onclick = actions.friend;
  }
  root.querySelector("#training-refill")?.addEventListener("click", actions.refill);
  root.querySelector("#training-replay")?.addEventListener("click", () => {
    session.select(session.lesson, true);
    actions.restart();
  });
}

type CampMode = "basic" | "course" | "free";
const campMode = (session: TrainingSession): CampMode => (session.basic ? "basic" : session.free ? "free" : "course");
const campModes: [CampMode, string, string][] = [
  ["basic", "Basic training", "About eight minutes. A sergeant shows you every move, then takes you over the top."],
  ["course", "Timed course", "Ten stations against the clock, for a medal and a place on the board."],
  ["free", "Free practice", "The whole camp, every weapon, no orders."],
];
export function trainingMenu(session: TrainingSession, started: boolean) {
  return `<fieldset class="camp-choices" aria-label="What to do at the camp">${campModes
    .map(
      ([id, name, about]) =>
        `<label><input type="radio" name="camp-mode" value="${id}" ${id === campMode(session) ? "checked" : ""}><b>${name}</b><span>${about}</span></label>`,
    )
    .join(
      "",
    )}</fieldset><p class="camp-friend" hidden><button type="button" class="secondary" id="training-friend">Train with a friend</button><span>Basic training for two to four players. You get a link to send.</span></p><details class="training-settings" ${started && !session.basic ? "open" : ""}><summary>One exercise at a time, and every weapon</summary><fieldset class="training-menu"><legend>Training setup</legend>
    <label><input id="training-free" type="checkbox" ${session.free ? "checked" : ""}> Free practice</label>
    <label>Exercise <select id="training-station">${trainingStations.map((s, i) => `<option value="${i}" ${i === session.lesson ? "selected" : ""}>${i + 1}. ${escape(s.name)}</option>`).join("")}</select></label>
    <label>Faction equipment <select id="training-faction">${[
      ["british", "Britain"],
      ["french", "France"],
      ["german", "Imperial Germany"],
      ["trainingBlue", "Training uniform"],
    ]
      .map(([id, name]) => `<option value="${id}" ${session.faction === id ? "selected" : ""}>${name}</option>`)
      .join("")}</select></label>
    <div id="training-kit-slot"></div>
    <small>Pick an exercise to go straight to it. You get the weapons it needs.</small>
    ${started ? '<div class="training-actions"><button class="secondary" id="training-refill">Resupply & recharge artillery</button><button class="secondary" id="training-replay">Reset this exercise</button></div>' : ""}
  </fieldset></details>`;
}
