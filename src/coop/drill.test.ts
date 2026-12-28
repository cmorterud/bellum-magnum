import { describe, expect, it } from "vitest";
import { casualtyId, sergeantId } from "../basic-rules";
import { idle } from "../command";
import { dist } from "../map";
import { basicMarks } from "../training-map";
import type { Event } from "../sim-types";
import { DrillPilot } from "./drill-pilot";
import { loadRoomBattle } from "./room-battle";
import { ReceivedCopies, coopSetup, coopStepTicks, encodeState, readClientMessage, type Input, type Snapshot } from "./protocol";
import { CoopRoom } from "./room";

/** A squad's room on the Training Grounds, with a scripted recruit in each of these seats. lag: steps before his input arrives. */
async function squad(seats: number[], lag = 0) {
  const { map } = await loadRoomBattle("training", "map");
  const kits = [0, 1, 2, 3].map((seat) => (seats.includes(seat) ? ("marksman" as const) : null));
  const room = new CoopRoom(
    kits,
    undefined,
    coopSetup("training", false, true, "red", "veteran", "domination", true),
    map,
    0,
    coopStepTicks,
  );
  const pilots = new Map(seats.map((seat) => [seat, new DrillPilot()]));
  const copies = new ReceivedCopies(),
    everyTick = { sent: new Map<number, number>(), everyTick: true },
    events: Event[] = [],
    post: { due: number; seat: number; input: Input }[] = [];
  let sequence = 0,
    steps = 0,
    shown: Snapshot | undefined;
  const now = () => (steps * 1000) / 60;
  const step = (play: (seat: number) => boolean = () => true) => {
    const course = room.drill!.basic;
    for (const [seat, pilot] of pilots) {
      if (!play(seat) || !room.seated(seat)) continue;
      const passed = course.recruits.some((r) => r.id === seat && r.passedAt !== undefined),
        command = pilot.command(room.game, room.game.players[seat], course.beat.id, passed, seat === Math.min(...room.game.humanPlayerIds));
      const read = readClientMessage(JSON.stringify({ type: "input", round: 1, sequence: ++sequence, command }));
      if (read?.type !== "input") throw Error(`Input refused: ${JSON.stringify(command)}`);
      post.push({ due: steps + lag, seat, input: read });
    }
    while (post.length && post[0].due <= steps) {
      const { seat, input } = post.shift()!;
      room.input(seat, input, now());
    }
    room.step(now());
    steps++;
    const { snapshot, wire } = room.publish();
    events.push(...room.takeEvents());
    const read = copies.read(JSON.parse(encodeState(room.wireFor(wire, seats[0], everyTick))));
    if (!read) throw Error("A copy went missing");
    if (snapshot) shown = read;
    return shown!;
  };
  return { room, step, pilots, events, now, course: room.drill!.basic, shown: () => shown! };
}

describe("Basic training for a squad", () => {
  it("is one course for everybody, whatever the page asked for", () => {
    expect(coopSetup("training", false, true, "red", "veteran", "domination", true)).toEqual({
      map: "training",
      tanks: true,
      rain: false,
      side: "blue",
      difficulty: "recruit",
      mode: "map",
    });
  });
  it.each([0, 6])(
    "takes two recruits from the first look to the captured flag (%i steps late)",
    async (lag) => {
      const { room, step, course, events, shown } = await squad([0, 1], lag),
        times: Record<string, number> = {};
      let steps = 0;
      while (room.game.phase === "playing" && steps++ < 60 * 60 * 9) {
        const id = course.beat.id;
        step();
        times[id] = (times[id] ?? 0) + 1;
        if (times[id] > 60 * 75) throw Error(`Stuck on ${id}: ${JSON.stringify(course.recruits)}`);
      }
      expect(room.game.phase).toBe("ended");
      expect(room.game.winner).toBe("blue");
      const reports = shown().drill!.recruits.map((r) => r.report!);
      expect(reports).toHaveLength(2);
      for (const report of reports) {
        expect(report.skipped).toBe(0);
        expect(report.hits).toBeGreaterThan(1);
        expect(report.bombs).toBeGreaterThan(0);
        expect(report.chargeTicks).toBeGreaterThan(0);
        expect(report.assaultTicks).toBeGreaterThan(0);
      }
      expect(events.filter((e) => e.type === "drill" && e.cue === "act")).toHaveLength(7);
      if (process.env.DRILL_TIMES) console.info(lag, steps / 60, times, reports);
    },
    180_000,
  );
  it("waits for the slower one, shows him so, and lets each past a step by himself", async () => {
    const { room, step, course, shown } = await squad([0, 1]);
    for (let i = 0; i < 60 * 40; i++) step((seat) => seat === 0 || course.beat.id === "look");
    // The first is under the beam; the second never left the sergeant.
    expect(course.beat.id).toBe("walk");
    const [first, second] = shown().drill!.recruits;
    expect(first.view).toMatchObject({ passed: true, waitingFor: [1] });
    expect(first.marker).toBeUndefined();
    expect(second.view).toMatchObject({ passed: false, skippable: true });
    expect(second.view.waitingFor).toBeUndefined();
    expect(second.marker?.label).toBe("Sgt. Hobbs");
    // Enter, from the one who is stuck.
    const enter = { type: "input" as const, sequence: 1e6, command: { ...idle(), callWave: true } };
    room.input(1, enter, 40_000);
    for (let i = 0; i < 90 && course.beat.id === "walk"; i++) step((seat) => seat === 0);
    expect(course.beat.id).toBe("slide");
    expect(course.recruits.map((r) => r.report.skipped)).toEqual([0, 1]);
  }, 60_000);
  it("goes on without a friend who leaves, and takes in one who joins late beside the others", async () => {
    const { room, step, course, pilots, shown } = await squad([0, 1]);
    const until = (id: string, play?: (seat: number) => boolean) => {
      for (let i = 0; i < 60 * 60 && course.beat.id !== id; i++) step(play);
      expect(course.beat.id).toBe(id);
    };
    until("slide");
    room.leave(1);
    until("climb");
    expect(course.recruits.map((r) => r.id)).toEqual([0]);
    expect(room.game.players[1].hp).toBe(0);
    expect(shown().drill!.recruits).toHaveLength(1);
    until("aim");
    room.join(2, "marksman");
    pilots.set(2, new DrillPilot());
    step();
    step();
    const late = room.game.players[2];
    expect(late.loadout).toBe("rifleman");
    expect(dist(late, basicMarks.range)).toBeLessThan(4);
    expect(late.hp).toBeGreaterThan(90);
    expect(course.beat.id).toBe("aim");
    // The empty seats' soldiers stay off the field, and the sergeant is nobody's seat.
    expect(room.game.players[3].hp).toBe(0);
    expect(room.seats).not.toContain(sergeantId);
    expect(room.seats).not.toContain(casualtyId);
    until("reload");
    expect(course.recruits.map((r) => r.report.hits > 0)).toEqual([true, true]);
  }, 60_000);
  it("finds the slower one a Lewis when his friend took both off the bench", async () => {
    const { room, step, course } = await squad([0, 1]);
    for (let i = 0; i < 60 * 180 && course.beat.id !== "lewis"; i++) step();
    // The second stands by while the first presses twice.
    for (let i = 0; i < 60 * 12 && course.recruits[0].passedAt === undefined; i++) step((seat) => seat === 0);
    expect(room.game.players[0].loadout).toBe("support");
    room.game.weaponDrops.list = [];
    for (let i = 0; i < 60 * 15 && course.beat.id === "lewis"; i++) step((seat) => seat === 1);
    expect(course.beat.id).toBe("burst");
    expect(course.recruits[1].report.skipped).toBe(0);
    expect(room.game.weaponDrops.list.length).toBeLessThan(2);
  }, 60_000);
});
