import { expect, it } from "vitest";
import { WorldCollision } from "../collision-world";
import { idle } from "../command";
import { JobNotices, jobMark } from "../job-view";
import { groundHeight, type MapDefinition } from "../map";
import { Game } from "../simulation";
import { jobGun, jobHomes, jobRules } from "../squad-job";
import type { Event } from "../sim-types";
import { applyCoopSnapshot } from "./client";
import { loadCoopBattle } from "./maps";
import { coopSetup, coopTickRate, type Input } from "./protocol";
import { CoopRoom } from "./room";

const spring = async () => (await loadCoopBattle("spring-offensive", "map")).map;
const roomFor = (map: MapDefinition, versus = false) =>
  new CoopRoom(["rifleman", "rifleman"], undefined, coopSetup("spring-offensive", true, false, "red", "regular", "map", versus), map);

it("offers a squad its job, takes a yes from any of them, and tells every page", async () => {
  const map = await spring(),
    room = roomFor(map),
    g = room.game,
    seen: Event[] = [];
  let sequence = 0;
  const step = (ticks: number, signal: Partial<Input> = {}) => {
    for (let i = 0; i < ticks; i++) {
      if (signal.rally) room.input(1, { type: "input", sequence: ++sequence, command: idle(), ...signal }, (g.tick * 1000) / coopTickRate);
      room.step((g.tick * 1000) / coopTickRate);
      seen.push(...room.takeEvents());
    }
  };
  expect(g.job).toMatchObject({ team: "red", stage: "none" });
  g.tick = g.offensive!.zeroHour!.at + 300;
  g.offensive!.zeroHour!.whistled = true;
  g.offensive!.zeroHour!.barrages = [];
  for (const p of g.players) if (!g.humanPlayerIds.includes(p.id)) Object.assign(p, { hp: 0, respawnAt: g.tick + 1e6 });
  const page = new Game(new WorldCollision(map), true, 1800, 12345, undefined, { map, humanPlayerIds: [0, 1], humanTeam: "red" });
  const read = () => applyCoopSnapshot(page, JSON.parse(JSON.stringify(room.snapshot())), room.localSnapshot(0));
  const front = g.offensive!.lanes![0].flags[0];
  Object.assign(g.sectors[front], { owner: "red", control: -1 });
  step(2);
  read();
  expect(page.job?.stage).toBe("offered");
  const notices = new JobNotices();
  expect(notices.show(page, "J", 0)?.html).toContain("J · BLOW UP THEIR BIG GUN");
  step(1, { rally: true });
  step(2);
  read();
  expect(page.job?.stage).toBe("go");
  expect(jobMark(page)).toMatchObject({ at: { x: jobGun(page).x }, home: false });

  const put = (id: number, x: number, z: number) => Object.assign(g.players[id], { x, z, y: groundHeight(x, z, g.map), protectedUntil: 0 });
  put(0, jobGun(g).x + 20, jobGun(g).z);
  Object.assign(g.job!, { stage: "lit", until: g.tick + 3, by: 0 });
  step(6);
  read();
  expect(page.job).toMatchObject({ stage: "home", out: [0], sent: 1 });
  expect(jobMark(page)).toMatchObject({ home: true });
  const home = jobHomes(g)[0];
  put(0, home.x, home.z);
  step(2);
  read();
  expect(page.job).toMatchObject({ stage: "none", silent: { fell: false } });
  expect(g.artillery.readyAt.blue).toBeGreaterThan(g.tick);
  expect(seen.flatMap((e) => (e.type === "job" ? [e.phase] : []))).toEqual(["offered", "taken", "blown", "home", "won", "done"]);
  expect(jobRules.silentTicks).toBeGreaterThan(0);
}, 60_000);

it("offers none to a squad that fights itself", async () => {
  expect(roomFor(await spring(), true).game.job).toBeUndefined();
}, 60_000);
