// What a player's screen shows of his squad's marks (src/spotting.ts): over
// the battle, on the minimap and on the artillery map, and the tick heard when
// a squadmate points or answers.
import type { V3 } from "../engine/vec";
import type { Game } from "../simulation";
import { spotAt, spotShowing, type SpotMark } from "../spotting";

export interface SquadMark {
  at: V3;
  /** An enemy or his tank: red, and drawn above him. Anything else is a place, in blue. */
  hostile: boolean;
  /** What it is, who pointed and who answered: "Flag B · Dana · Sam is going". */
  text: string;
}
type Field = Pick<Game, "players" | "ctf" | "sectors"> & Partial<Pick<Game, "tanks">>;

function what(g: Field, viewer: number, mark: SpotMark): string {
  if (mark.enemy !== undefined) return "Enemy";
  if (mark.tank !== undefined) return "Enemy tank";
  if (mark.hurt !== undefined) return "Wounded man";
  if (mark.flag === undefined) return "Here";
  const taken = g.ctf?.flags[mark.flag];
  if (taken) return taken.team === g.players[viewer]?.team ? "Our flag" : "Enemy flag";
  return `Flag ${g.sectors[mark.flag]?.id ?? ""}`.trim();
}

/** The marks showing at tick of the given seats: the viewer's own and his squadmates'. */
export function squadMarks(
  g: Field,
  viewer: number,
  seats: readonly number[],
  marks: readonly (SpotMark | null)[],
  tick: number,
  nameOf: (seat: number) => string,
): SquadMark[] {
  return seats.flatMap((seat) => {
    const mark = marks[seat];
    if (!spotShowing(mark, tick)) return [];
    const at = spotAt(g, mark);
    if (!at) return [];
    const words = [what(g, viewer, mark)];
    if (seat !== viewer) words.push(nameOf(seat));
    const going = mark.going ?? [];
    if (going.length > 1) words.push(`${going.length} going`);
    else if (going.length) words.push(going[0] === viewer ? "you're going" : `${nameOf(going[0])} is going`);
    return [
      {
        at: { x: at.x, y: at.y + (mark.tank !== undefined ? 1.4 : 0), z: at.z },
        hostile: mark.enemy !== undefined || mark.tank !== undefined,
        text: `◆ ${words.join(" · ")}`,
      },
    ];
  });
}

/** Hears a squad's marks: "mark" when one is new, "answer" when somebody takes one up. */
export class MarkEar {
  private heard = new Map<number, { tick: number; going: number }>();
  listen(seats: readonly number[], marks: readonly (SpotMark | null)[], tick: number): "mark" | "answer" | undefined {
    let news: "mark" | "answer" | undefined;
    for (const seat of seats) {
      const mark = marks[seat];
      if (!spotShowing(mark, tick)) continue;
      const last = this.heard.get(seat),
        going = mark.going?.length ?? 0;
      if (last?.tick !== mark.tick) news = "mark";
      else if (going > last.going) news ??= "answer";
      this.heard.set(seat, { tick: mark.tick, going });
    }
    return news;
  }
}
