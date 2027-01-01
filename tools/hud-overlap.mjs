// HUD overlap check: brings up as much of the HUD at once as a player can meet
// in each mode, and fails if any two parts of it cover each other, the
// crosshair, or the edge of the screen. The HUD is staged in the real game
// once, then its markup and styles are laid out on a plain page at every
// window size and HUD text size, so one battle checks them all.
//
//   npm run build && node tools/hud-overlap.mjs [outDir]
//   HUD_STAGES=hold,mission only those; HUD_REPORT=1 lists overlaps without failing
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { launchBrowser } from "./browser-launch.mjs";
import { compactHud } from "../src/hud-layout.ts";

const outDir = process.argv[2] ?? "playtest-artifacts/hud";
const base = process.env.PAGES_BASE_PATH ?? "/";
const port = Number(process.env.HUD_PORT ?? 4185);
const sizes = [
  [1280, 720],
  [1440, 900],
  [1920, 1080],
];
const scales = [1, 1.25, 1.5];
// How long a battle may take to open: patience, not a test of speed. Two start
// at a time on a software renderer, and on a slow machine Ypres has needed more
// than the 150 s this once was.
const openingMs = 480_000;

// Every part of the HUD that says something. World markers (flag labels, names
// over heads) move with the view and are left out.
const parts = [
  ".brand",
  ".match > div:first-child",
  "#sectors",
  ".reinforcement-hint",
  ".reinforcement-tally",
  ".hint",
  "#coop-ping",
  "#coop-recording",
  "#coop-connection",
  "#coop-vote",
  "#coop-salute",
  "#minimap",
  "#kill-feed",
  ".combat-notices",
  ".death-card",
  "#health",
  "#ammo",
  ".controls",
  "#capture",
  "#artillery-banner",
  "#artillery-status",
  "#tank-hit",
  ".kill-notice",
  ".boundary-warning",
  ".ctf-announcer",
  ".reinforcement-notice",
  ".job-notice",
  ".spectate-label",
  ".killcam-label:not([hidden])",
  ".gas-warning",
  ".flame-warning",
  ".periscope-notice",
  ".identity-notice",
  ".valour-pop",
  ".first-step",
  ".gunner-clock",
  ".hold-build",
  "#training-lesson",
  "#training-action",
  "#shoot-house .house-top",
  "#shoot-house .house-brief",
  "#shoot-house .house-coach",
  ".basic-steps",
  ".basic-prompt",
  ".fl-dials",
  ".fl-guns",
  ".fl-prompt",
  ".fl-hints",
];

// Each: the page to open, and what to bring up on it (run in the page).
const common = `
  const r = sectorRenderReview; r.manual(); r.human(); r.newcomer(false);
  for (const e of document.querySelectorAll(".coop-notice")) e.remove();
  r.advance(3);
  const g = r.game(), p = g.localPlayer;
  Object.assign(p, { hp: 72, protectedUntil: 0, valour: 9 });
  const foe = g.players.find((q) => q.team !== p.team), mate = g.players.find((q) => q.team === p.team && q !== p);
  const section = g.players.filter((q) => q.team === p.team && q !== p).slice(0, 4);
  if (!g.mission) g.sections[p.id] = { men: section.map((q, i) => ({ id: q.id, since: 0, stripes: i % 3 })), order: { kind: "form" } };
  const kill = (n) => { for (const q of g.players.filter((q) => q.team !== p.team && q.hp > 0).slice(0, n)) r.tell({ type: "death", actor: q.id, killer: p.id, report: { kind: "bullet", weapon: "Rifle", distance: 84, zone: "head", source: p.id, life: 0 } }); };
  const valour = () => r.tell({ type: "valour", phase: "earn", actor: p.id, deed: "kill", points: 2, total: 9 }, { type: "valour", phase: "earn", actor: p.id, deed: "defence", points: 1, total: 99 });
  const assist = () => { for (const q of [foe, mate]) r.tell({ type: "assist", actor: p.id, target: q.id, damage: 64 }); };
  const drop = () => { Object.assign(foe, { x: p.x + 0.6, y: p.y, z: p.z, protectedUntil: 0 }); r.kill(foe.id); r.advance(30); };
  const callout = () => r.tell({ type: "iron", phase: "up", actor: foe.id, team: foe.team, at: { x: foe.x, y: foe.y, z: foe.z } });
  const strike = () => { g.artillery.missions.push({ id: 1, team: p.team, actor: p.id, target: { x: 0, z: 0 }, firstImpactAt: g.tick + 90, shells: [] }); };
`;
const stages = {
  // The quiet after a flag falls, counted down, with a wound to see to. First, while no other banner is up.
  "attack-lull": {
    query: "map=spring-offensive&teamSize=8",
    run: `kill(2); valour(); assist(); callout(); g.offensive.lull = { at: g.tick, until: g.tick + 540 }; p.hp = 80; r.advance(180);
      kill(1); assist(); callout(); r.advance(1);
      if (!document.querySelector("#ui").textContent.includes("HEAL AND DIG IN")) throw Error("No countdown in the quiet after a flag");`,
  },
  // The guns ready to call, for someone new who has killed somebody: the banner, his next step and the strip.
  "call-guns": {
    query: "map=spring-offensive&teamSize=8",
    run: `r.newcomer(); r.advance(2); kill(1); assist(); callout(); g.artillery.missions = []; g.artillery.readyAt[p.team] = 0; r.advance(2);
      if (!document.querySelector("#artillery-banner:not([hidden]) kbd") || !document.querySelector(".controls .call-guns")) throw Error("No prompt to call the guns");`,
  },
  attack: {
    query: "map=spring-offensive&teamSize=8",
    run: `drop(); kill(3); valour(); assist(); callout();
      r.tell({ type: "offensive", phase: "taken", taken: 1, next: 0, flags: ["G"], lane: { name: "North", opens: "D" }, added: { seconds: 90, reinforcements: 40 } });
      r.advance(1);`,
  },
  // A co-op squad's job on offer, with the guns silent from the last one (src/squad-job.ts).
  "squad-job": {
    query: "map=spring-offensive&teamSize=8",
    run: `kill(2); valour(); assist(); callout();
      g.job = { team: p.team, kind: "guns", men: [], stage: "offered", until: g.tick + 600, raidUntil: 0, readyAt: 0, by: -1, out: [], home: [], sent: 0, fallen: 0, blown: [], prize: { kind: "guns", least: g.tick + 900, fell: false } };
      r.tell({ type: "offensive", phase: "taken", taken: 1, next: 0, flags: ["G"], lane: { name: "North", opens: "D" }, added: { seconds: 90, reinforcements: 40 } });
      r.advance(1);
      if (!document.querySelector("#ui").textContent.includes("BLOW UP THEIR BIG GUN")) throw Error("No squad job on offer");`,
  },
  // The same news with the guns ready as well: whether their banner is still up after "call-guns" hangs on the clock, so it is put up here.
  "squad-job-guns": {
    query: "map=spring-offensive&teamSize=8",
    run: `const guns = document.querySelector("#artillery-banner"); guns.className = "banner-ready with-key"; guns.hidden = false;
      guns.innerHTML = "<kbd>Q</kbd><strong>CALL ARTILLERY</strong><small>RAISE YOUR GLASSES, AIM, CLICK</small>";`,
  },
  // The most a co-op player hears at once; a solo page has the columns but not the co-op lines.
  "attack-coop": {
    query: "map=spring-offensive&teamSize=8",
    run: `callout(); kill(1); r.advance(1);
      const line = (id, text) => { const e = document.createElement("div"); e.id = id; e.className = "coop-notice"; e.textContent = text; return e; };
      document.querySelector(".hud-news").children[1].after(line("coop-connection", "Teammate disconnected · their soldier is held for 5 seconds"), line("coop-vote", "Remove Player 7? F1 yes · F2 no · 3 of 5 · 18 s"));
      document.querySelector(".hud-prompts").append(line("coop-salute", "Together · Hold the line!"));
      const ping = line("coop-ping", "");
      ping.className = "";
      ping.innerHTML = "<span>You 40 ms · J. Hartley 62 ms · C. Whitcombe 118 ms · A. Carpenter 95 ms</span>";
      document.querySelector("#hud").append(ping);`,
  },
  // Someone new: what to do next, with the news of the moment above it.
  "first-battle": {
    query: "map=spring-offensive&teamSize=8",
    run: `r.newcomer(); r.advance(2); p.x += 9; r.advance(2); kill(2); assist(); callout(); r.advance(1);
      if (!document.querySelector(".first-step").textContent) throw Error("No next step for a newcomer");`,
  },
  "attack-deploy": {
    query: "map=spring-offensive&teamSize=8",
    run: `callout(); r.tell({ type: "respawn", actor: p.id });
      r.tell({ type: "offensive", phase: "taken", taken: 1, next: 0, flags: ["G"], lane: { name: "North", opens: "D" }, added: { seconds: 90, reinforcements: 40 } });
      r.advance(1);`,
  },
  "attack-down": {
    query: "map=spring-offensive&teamSize=8",
    run: `kill(1); r.wounded(4.5, 0, true); callout(); valour(); assist(); r.advance(1);`,
  },
  "attack-dead": {
    query: "map=spring-offensive&teamSize=8",
    run: `kill(3); callout(); p.protectedUntil = 0; r.kill(p.id, { x: p.x + 40, y: p.y + 2, z: p.z }, "bullet", foe.id, 1000); r.advance(120);
      r.tell({ type: "offensive", phase: "taken", taken: 1, next: 0, flags: ["G"], lane: { name: "North", opens: "D" }, added: { seconds: 90, reinforcements: 40 } }); assist(); r.advance(1);`,
  },
  // The tallest death card: a newcomer's, with its line of advice.
  "first-death": {
    query: "map=spring-offensive&teamSize=8",
    run: `r.newcomer(); p.protectedUntil = 0; r.kill(p.id, { x: p.x + 60, y: p.y + 2, z: p.z }, "bullet", foe.id, 1000); r.advance(120);
      // And the killcam's line under a long name (src/app/killcam-view.ts).
      const cam = document.querySelector(".killcam-label"), line = cam.cloneNode(true);
      line.hidden = false; line.children[0].textContent = "KILLCAM · İBRAHIM OĞLU HÜSEYIN"; line.children[1].textContent = "CLICK TO SKIP"; cam.after(line);
      // Gone again once it is read, before the next stage in the same battle.
      requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(() => line.remove())));
      if (!document.querySelector(".next-time")?.textContent) throw Error("No advice for a newcomer who died");`,
  },
  // Killed by a tank: the class that answers one, taken with one key.
  "tank-death": {
    query: "map=spring-offensive&teamSize=8",
    run: `callout(); p.protectedUntil = 0; foe.tank = 0; r.kill(p.id, { x: p.x + 60, y: p.y + 2, z: p.z }, "bullet", foe.id, 1000); r.advance(120); foe.tank = undefined;
      const card = () => document.querySelector(".death-card").textContent;
      if (!card().includes("Come back as Anti-tank")) throw Error("No class suggested after a tank: " + card());`,
  },
  "tank-death-taken": {
    query: "map=spring-offensive&teamSize=8",
    run: `r.advance(60); p.protectedUntil = 0; foe.tank = 0; r.kill(p.id, { x: p.x + 60, y: p.y + 2, z: p.z }, "bullet", foe.id, 1000); r.advance(60); foe.tank = undefined;
      for (const type of ["keydown", "keyup"]) window.dispatchEvent(new KeyboardEvent(type, { code: "KeyE", bubbles: true }));
      r.advance(1);
      const card = document.querySelector(".death-card").textContent;
      if (!card.includes("BACK AS ANTI-TANK") || card.includes("Come back as")) throw Error("The suggested class was not taken: " + card);`,
  },
  // Changing Orders at the gun: the longest strip, the bomb's banner and its prompt.
  orders: {
    query: "map=spring-offensive&mode=orders&teamSize=8",
    run: `kill(3); valour(); assist(); callout();
      g.orders.opensAt = g.tick; g.orders.deadline = g.tick; g.orders.held.blue = 9; r.advance(3); g.orders.opensAt = g.tick; r.advance(2);
      const s = g.sectors[g.orders.flag]; Object.assign(p, { x: s.x, z: s.z }); r.advance(2);
      Object.assign(p, { x: s.x, z: s.z }); r.tell({ type: "orders", phase: "laid", actor: p.id, team: p.team, flag: s.id }); r.advance(1);`,
  },
  gas: {
    query: "map=trenches&mode=domination&teamSize=8",
    run: `drop(); kill(2); valour(); callout(); r.tell({ type: "respawn", actor: p.id });
      g.gas.clouds.push({ id: 1, team: foe.team, actor: foe.id, x: p.x, z: p.z, heading: 0, landAt: g.tick - 60, endsAt: g.tick + 900 });
      r.tell({ type: "reinforcements", phase: "final", trigger: "score", pool: { blue: 40, red: 40 } });
      r.advance(1);`,
  },
  // Gas drifting up to someone new: his mask takes the place of the way to a flag.
  "gas-near": {
    query: "map=trenches&mode=domination&teamSize=8",
    run: `r.newcomer(); r.advance(1); kill(2); assist(); callout(); p.gasMask = null;
      g.gas.clouds = [{ id: 2, team: foe.team, actor: foe.id, x: p.x + 6, z: p.z, heading: 0, scatter: 0, landAt: g.tick - 300, endsAt: g.tick + 900 }];
      r.advance(1);
      if (!document.querySelector(".first-step").textContent.includes("PUT ON MASK")) throw Error("A newcomer is not told of his mask");`,
  },
  ctf: {
    query: "map=sawmill&teamSize=8",
    run: `kill(3); valour(); assist(); callout(); r.tell({ type: "respawn", actor: p.id });
      r.tell({ type: "flag", action: "take", team: foe.team, flag: g.ctf.flags.find((f) => f.team === foe.team).id, actor: p.id });
      r.tell({ type: "reinforcements", phase: "final", trigger: "score", pool: { blue: 40, red: 40 } });
      Object.assign(g.ctf.flags.find((f) => f.team === foe.team), { state: "carried", carrier: p.id }); r.advance(1);`,
  },
  hold: {
    query: "map=spring-offensive&mode=hold",
    run: `kill(3); valour(); assist(); callout();
      r.tell({ type: "hold", phase: "beaten", wave: 3 });
      dispatchEvent(new KeyboardEvent("keydown", { code: "KeyB" })); r.advance(1);`,
  },
  "hold-wave": {
    query: "map=spring-offensive&mode=hold",
    run: `drop(); kill(3); valour(); assist(); callout(); r.hold.wave(7); r.advance(3);`,
  },
  mission: {
    query: "map=zeppelin&mode=mission",
    run: `g.mission.tally.ride = -1e5; r.advance(3); kill(3); assist(); callout();
      const goal = g.mission.goals.find((q) => q.open && !q.done && !q.place); if (goal) { Object.assign(p, { x: goal.x, y: goal.y, z: goal.z }); goal.progress = 20; }
      r.tell({ type: "mission", phase: "spotted" }); r.advance(1);`,
  },
  // Dawn Patrol: the pilot with a hole in the tank, then the gunner with a job to do.
  "flight-pilot": {
    query: "map=flanders-sky",
    run: `Object.assign(g.mission.air.crews[0], { pilot: p.id, gunner: 1 - p.id, leak: g.tick }); r.tell({ type: "mission", phase: "spotted" }); r.advance(1);`,
  },
  "flight-gunner": {
    query: "map=flanders-sky",
    run: `Object.assign(g.mission.air.crews[0], { pilot: 1 - p.id, gunner: p.id, leak: g.tick, mending: 40 }); r.advance(1);`,
  },
  // A second machine of players on fire beside them.
  "flight-friends": {
    query: "map=flanders-sky",
    run: `const air = g.mission.air, own = g.mission.planes[0];
      g.mission.stage = "balloons"; air.rails = false; g.humanPlayerIds.splice(0, 9, p.id, 1 - p.id, 2); r.advance(1);
      Object.assign(own, { x: 300, y: 250, z: 0 }); Object.assign(g.mission.planes.find((q) => q.id === 3), { x: 340, y: 250, z: -60 });
      for (const crew of air.crews) Object.assign(crew, { ground: false, speed: 45, throttle: 1 });
      delete air.crews[0].leak; air.crews[1].fire = { left: 8, out: 0 };
      g.mission.planes.push({ ...own, id: 40, side: "theirs", kind: "albatros", x: 420, hp: 50 }); r.advance(1);`,
  },
  // Low behind the train: the longest line of all.
  "flight-train": {
    query: "map=flanders-sky",
    run: `g.mission.stage = g.mission.air.raid = "train"; g.mission.air.train = Array(8).fill(40); g.mission.air.line = { at: Array.from({ length: 8 }, (_, i) => 200 + i * 14), speed: Array(8).fill(9) }; Object.assign(g.mission.planes[0], { x: 900, y: 200, z: 800 });
      const crew = g.mission.air.crews[0]; delete crew.leak; g.mission.air.rails = false;
      Object.assign(crew, { pilot: p.id, gunner: 1 - p.id, ground: false, speed: 45, throttle: 1 }); r.advance(1);`,
  },
  // Low over their airfield, with every plane still on the grass.
  "flight-field": {
    query: "map=flanders-sky",
    run: `const air = g.mission.air, crew = air.crews[0]; g.mission.stage = air.raid = "field"; air.train = []; air.parked = Array(8).fill(38); air.petrol = 60;
      Object.assign(g.mission.planes[0], { x: 1250, y: 170, z: 560, yaw: Math.PI / 2 }); delete crew.leak; air.rails = false;
      Object.assign(crew, { pilot: p.id, gunner: 1 - p.id, ground: false, speed: 45, throttle: 1 }); r.advance(1);`,
  },
  // The last assault of Basic training, with the whole HUD handed over.
  basic: {
    query: "map=training",
    run: `r.basicTraining("assault", 20); callout(); valour(); r.advance(1);`,
  },
  // In the tank, with its own panel beside the sergeant's prompt.
  "basic-tank": {
    query: "map=training",
    run: `r.basicTraining("cannon", 320); r.advance(1);`,
  },
  "basic-drive": {
    query: "map=training",
    run: `r.basicTraining("drive", 320); r.advance(1);`,
  },
  course: {
    query: "map=training",
    run: `r.training(4); callout(); r.advance(1);`,
  },
  // On the shoot house's tower with its rules to read, and half way through a run.
  "shoot-tower": {
    query: "map=training",
    run: `r.shootHouse(0, 2); r.advance(1);`,
  },
  "shoot-house": {
    query: "map=training",
    run: `r.shootHouse(4, 30); r.advance(1);`,
  },
  "mission-ride": {
    query: "map=zeppelin&mode=mission",
    run: `callout(); g.mission.tally.ride = g.tick - 32 * 30; r.advance(1);`,
  },
  // In the bay of the shell store with one fuse alight: the longest row of jobs.
  raid: {
    query: "map=night-raid&mode=mission",
    run: `const m = g.mission; r.advance(3); callout();
      const at = m.goals.find((q) => q.id === "fuse2"); Object.assign(p, { x: at.x, y: at.y, z: at.z });
      m.goals.find((q) => q.id === "fuse1").done = true; m.tally.fuse1 = g.tick; at.progress = 20;
      r.tell({ type: "mission", phase: "stir" }); r.advance(1);`,
  },
  "mission-down": {
    query: "map=zeppelin&mode=mission",
    run: `g.mission.tally.ride = -1e5; r.advance(3); kill(3); callout(); p.hp = 20; p.downed = { since: g.tick, bleedUntil: g.tick + 600, wound: { kind: "bullet", weapon: "Rifle", source: -1, tick: g.tick, damage: 85 }, team: null, giveUp: 0 }; r.advance(1);`,
  },
  // An engineer about to build, with his supplies and the ghost of a sandbag wall before him.
  engineer: {
    query: "map=spring-offensive&teamSize=8",
    run: `kill(2); valour(); assist(); callout(); r.engineer.stand(p.x, p.z, 0);
      if (!document.querySelector("#ammo").textContent.includes("SUPPLIES")) throw Error("No supplies shown to an engineer");
      r.engineer.stand(p.x, p.z, 0, "sandbags");`,
  },
  // A spy in the enemy's coat (src/spy.ts), at work on their telephone line, looked at by an enemy, with news of a line cut.
  spy: {
    query: "map=spring-offensive&teamSize=8",
    run: `Object.assign(p, { hp: 100, downed: undefined, loadout: "spy", coat: { own: p.faction, at: g.tick }, protectedUntil: 1e9 }); r.advance(1);
      kill(1); assist(); callout(); r.tell({ type: "spy", phase: "line", actor: p.id, team: p.team, at: { x: p.x, y: p.y, z: p.z } });
      p.spying = { kind: "line", ticks: 45 }; p.wary = [[foe.id, 0.6, g.tick]]; r.advance(0);
      for (const words of ["CUTTING THE LINE", "LINE CUT"]) if (!document.querySelector("#ui").textContent.includes(words)) throw Error("A spy is not told: " + words);`,
  },
  // The aeroplane's gun earned: its prompt in the guns' place (src/app/valour-view.ts). Last of this battle's: he stays up there.
  "plane-gun": {
    query: "map=spring-offensive&teamSize=8",
    run: `r.newcomer(false); p.valour = 500; kill(2); assist(); callout(); r.advance(2);
      const prompt = document.querySelector("#artillery-banner");
      if (!prompt.textContent.includes("PLANE") || !prompt.offsetHeight) throw Error("No prompt to take the plane's gun");`,
  },
  // And up there, with the seconds running.
  "at-the-gun": {
    query: "map=spring-offensive&teamSize=8",
    run: `p.valour = 500; for (const type of ["keydown", "keyup"]) dispatchEvent(new KeyboardEvent(type, { code: "Digit3" })); r.advance(3); kill(2); assist(); callout(); r.advance(2);
      if (!p.aloft) throw Error("Not up at the plane's gun");`,
  },
};

const preview = spawn(
  process.execPath,
  ["node_modules/vite/bin/vite.js", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort", "--base", base],
  { stdio: "ignore" },
);
const url = `http://127.0.0.1:${port}${base}`;
async function waitForPreview() {
  for (let i = 0; i < 120; i++) {
    if (
      await fetch(url).then(
        (r) => r.ok,
        () => false,
      )
    )
      return;
    await delay(250);
  }
  throw Error("The production preview never answered");
}

// Runs in the plain page: every pair of parts that cover each other.
function overlaps(parts) {
  const boxes = [];
  for (const name of parts)
    for (const root of document.querySelectorAll(name)) {
      let box;
      for (const e of [root, ...root.querySelectorAll("*")]) {
        if (!e.checkVisibility({ visibilityProperty: true, opacityProperty: true })) continue;
        const b = e.getBoundingClientRect();
        if (b.width < 2 || b.height < 2) continue;
        // A bare container (no paint, no text of its own) takes no room itself.
        const style = getComputedStyle(e);
        const paints =
          style.backgroundColor !== "rgba(0, 0, 0, 0)" ||
          style.borderTopWidth !== "0px" ||
          e.matches("canvas, svg") ||
          [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
        if (!paints || e.closest("#minimap") !== (root.id === "minimap" ? root : null)) continue;
        if (root.id === "minimap" && e !== root) continue;
        box = box
          ? { l: Math.min(box.l, b.left), t: Math.min(box.t, b.top), r: Math.max(box.r, b.right), b: Math.max(box.b, b.bottom) }
          : { l: b.left, t: b.top, r: b.right, b: b.bottom };
      }
      if (box) boxes.push({ name, root, ...box });
    }
  const found = [];
  const covers = (a, b) => Math.min(a.r, b.r) - Math.max(a.l, b.l) > 2 && Math.min(a.b, b.b) - Math.max(a.t, b.t) > 2;
  boxes.forEach((a, i) => {
    for (const b of boxes.slice(i + 1))
      if (!a.root.contains(b.root) && !b.root.contains(a.root) && covers(a, b)) found.push(`${a.name} covers ${b.name}`);
    if (a.l < -1 || a.t < -1 || a.r > innerWidth + 1 || a.b > innerHeight + 1) found.push(`${a.name} runs off the screen`);
    const cx = innerWidth / 2,
      cy = innerHeight / 2;
    if (covers(a, { l: cx - 24, r: cx + 24, t: cy - 24, b: cy + 24 })) found.push(`${a.name} covers the crosshair`);
  });
  return { found, shown: boxes.map((b) => b.name) };
}

const wanted = process.env.HUD_STAGES?.split(",");
const names = Object.keys(stages).filter((n) => !wanted || wanted.includes(n));
await mkdir(outDir, { recursive: true });
let failed = 0;
const browser = await (async () => {
  await waitForPreview();
  return launchBrowser(process.env.HUD_BROWSER ?? "chromium", {
    args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--mute-audio"],
  });
})().catch((e) => {
  preview.kill();
  throw e;
});
// Stages on the same battlefield share one battle, in the order written above.
async function check(query, names) {
  const page = await browser.newPage({ viewport: { width: 640, height: 360 } });
  const plain = await browser.newPage();
  let at = query;
  try {
    await page.goto(`${url}?${query}&view=first&renderReview&autoplay&playtest&video=0&quality=low&zerohour=0&intro=0`);
    await page.waitForSelector("#primary:not([disabled])", { state: "attached", timeout: openingMs });
    await page.evaluate(() => document.querySelector("#primary").click());
    await page.waitForFunction(() => window.sectorRenderReview?.state().frames > 0, null, { timeout: openingMs });
    for (const name of names) {
      at = name;
      const { html, css } = await page.evaluate(async (code) => {
        new Function(code)();
        // What is drawn with the battle rather than with the HUD catches up on the next frame.
        await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
        return {
          html: document.querySelector("#ui").outerHTML,
          css: [...document.styleSheets].flatMap((s) => [...s.cssRules].map((r) => r.cssText)).join("\n"),
        };
      }, common + stages[name].run);
      await plain.setContent(
        `<!doctype html><style>${css}\n*, ::before, ::after { animation: none !important; transition: none !important; } body { background: #5d6a5c; }</style>${html}`,
      );
      for (const [width, height] of sizes)
        for (const scale of scales) {
          await plain.setViewportSize({ width, height });
          await plain.evaluate(
            ({ scale, compact }) => {
              const ui = document.querySelector("#ui");
              ui.style.setProperty("--hud-scale", scale);
              ui.classList.toggle("hud-compact", compact);
            },
            { scale, compact: compactHud(width, height, scale) },
          );
          const { found, shown } = await plain.evaluate(overlaps, parts);
          // News runs out one item at a time and the next in line takes its place,
          // so whichever is gone first, what is left must still fit.
          const news = await plain.locator(".hud-news > *").count();
          for (let i = 0; i < news; i++) {
            const gone = await plain.evaluate((i) => {
              const e = document.querySelectorAll(".hud-news > *")[i];
              if (!e.checkVisibility()) return "";
              e.dataset.was = e.innerHTML;
              e.dataset.hid = String(e.hidden);
              e.innerHTML = "";
              e.hidden = true;
              return e.id || e.className;
            }, i);
            if (!gone) continue;
            for (const f of (await plain.evaluate(overlaps, parts)).found)
              if (!found.some((q) => q.startsWith(f))) found.push(`${f} once ${gone} is gone`);
            await plain.evaluate((i) => {
              const e = document.querySelectorAll(".hud-news > *")[i];
              e.innerHTML = e.dataset.was;
              e.hidden = e.dataset.hid === "true";
            }, i);
          }
          const label = `${name} ${width}x${height} text ${scale * 100}%`;
          console.log(found.length ? `FAIL ${label}: ${found.join("; ")}` : `ok   ${label} (${shown.length} parts)`);
          if (found.length || process.env.HUD_SHOTS) await plain.screenshot({ path: join(outDir, `${name}-${width}-${scale}.png`) });
          failed += found.length;
          if (width === 1280 && scale === 1) console.log(`     ${name} shows ${shown.join(", ")}`);
        }
    }
  } catch (e) {
    failed++;
    console.log(`FAIL ${at}: ${e.message}`);
  } finally {
    await page.close();
    await plain.close();
  }
}
try {
  // Two battles at a time: each is a software renderer.
  const queue = [...Map.groupBy(names, (n) => stages[n].query)];
  await Promise.all(
    [0, 1].map(async () => {
      for (let next = queue.shift(); next; next = queue.shift()) await check(...next);
    }),
  );
} finally {
  await browser.close();
  preview.kill();
}
if (failed && process.env.HUD_REPORT !== "1") {
  console.error(`::error::${failed} HUD overlaps`);
  process.exit(1);
}
