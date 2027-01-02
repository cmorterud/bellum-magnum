// What a room tells the War Office (worker/war-office.ts) of its battles: the
// counts for the tally of the whole war, about once a minute, and who won, for
// the shared front. Neither ever stops a battle.
import type { CoopRoom } from "../src/coop/room";
import { teamSide } from "../src/front-place";
import { frontForEverybody } from "../src/shared-front";
import { countsTotal, emptyCounts, reportEveryMs, tallyEvent, type TallyEvent } from "../src/war-tally";
import type { WarOfficeEnv } from "./war-office";

type Office = Pick<ReturnType<WarOfficeEnv["WAR_OFFICE"]["getByName"]>, "addFromRoom" | "winFromRoom">;

export class WarReports {
  private counts = emptyCounts();
  private sentAt = Date.now();
  constructor(
    private readonly env: Partial<WarOfficeEnv>,
    private readonly later: (work: Promise<unknown>) => void,
    private readonly front = frontForEverybody,
  ) {}

  private tell(what: (office: Office) => unknown) {
    const dropped = (error: unknown) => console.warn("War Office report dropped", error);
    try {
      const office = this.env.WAR_OFFICE?.getByName("war");
      if (office) this.later(Promise.resolve(what(office)).catch(dropped));
    } catch (error) {
      dropped(error);
    }
  }

  /** Basic training adds nothing to the war. */
  observe(room: Pick<CoopRoom, "drill">, events: readonly TallyEvent[]) {
    try {
      if (!room.drill) for (const e of events) tallyEvent(this.counts, e);
    } catch {
      /* The tally never stops a match. */
    }
    if (Date.now() - this.sentAt >= reportEveryMs) this.send();
  }

  send() {
    this.sentAt = Date.now();
    if (countsTotal(this.counts) === 0) return;
    const counts = this.counts;
    this.counts = emptyCounts();
    this.tell((office) => office.addFromRoom(counts));
  }

  /** The battle is over. It moves the front once, for the side that won it, if anybody real fought on that side. */
  ended({ drill, game }: Pick<CoopRoom, "drill" | "game">) {
    this.send();
    const { winner, map } = game;
    if (!this.front || drill || winner === "draw" || !game.humanPlayerIds.some((id) => game.players[id].team === winner)) return;
    const side = teamSide(map, winner);
    if (side) this.tell((office) => office.winFromRoom(map.id, side));
  }
}
