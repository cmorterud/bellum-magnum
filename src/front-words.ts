// What the shared front (src/shared-front.ts) says to a player: on the website
// beside the map, and on the results of a battle. Plain words, no markup.
import {
  frontParts,
  frontRules,
  frontScore,
  otherSide,
  weekday,
  weekStarts,
  type FrontLine,
  type FrontPart,
  type FrontReply,
  type FrontScore,
  type FrontSide,
  type FrontWinReply,
} from "./shared-front";

export interface Words {
  title: string;
  text: string;
}

/** A part's name, as a sentence has it, and with the word that goes before it. */
export const partNames: Record<FrontPart, { name: string; at: string; plate: string }> = {
  flanders: { name: "Flanders", at: "in Flanders", plate: "Flanders" },
  artois: { name: "Artois", at: "in Artois", plate: "Artois" },
  somme: { name: "the Somme", at: "on the Somme", plate: "Somme" },
  champagne: { name: "Champagne", at: "in Champagne", plate: "Champagne" },
  verdun: { name: "Verdun", at: "at Verdun", plate: "Verdun" },
  vosges: { name: "the Vosges", at: "in the Vosges", plate: "Vosges" },
  east: { name: "the East", at: "in the East", plate: "East" },
};
const capital = (text: string) => text[0].toUpperCase() + text.slice(1);

/** Who fights there: in the East Germany's allies, the Ottomans. */
export const sideName = (side: FrontSide, part?: FrontPart) =>
  side === "allies" ? "the Allies" : part === "east" ? "the Ottomans" : "Germany";
const plural = (side: FrontSide, part?: FrontPart) => side === "allies" || part === "east";
const verb = (side: FrontSide, part: FrontPart | undefined, many: string, one: string) => (plural(side, part) ? many : one);

/** 12.3 -> "12 km", 1.52 -> "1.5 km", 0.34 -> "350 m". */
export function kmText(km: number): string {
  if (km >= 9.95) return `${Math.round(km)} km`;
  if (km >= 0.95) return `${km.toFixed(1).replace(/\.0$/, "")} km`;
  return `${Math.max(50, Math.round(km * 20) * 50)} m`;
}
export function timeLeft(ms: number): string {
  const hours = Math.max(1, Math.round(ms / 3_600_000));
  return hours >= 36 ? `${Math.round(hours / 24)} days` : hours === 1 ? "an hour" : `${hours} hours`;
}
const dayMs = 86_400_000;
export const pushEnds = (now: number) => timeLeft(dayMs - (now % dayMs));
export const weekEnds = (reply: Pick<FrontReply, "week">, now: number) => timeLeft(weekStarts(reply.week + 1) - now);
export const dayOfWeek = (now: number) => weekday(now) + 1;

/** How a part stands, for its plate on the map. */
export function partStands(part: FrontPart, { km }: FrontLine[FrontPart]): string {
  const ahead: FrontSide = km > 0 ? "allies" : "germany";
  return Math.abs(km) < 0.05 ? "No change" : `${capital(sideName(ahead, part).replace(/^the /, ""))} +${kmText(Math.abs(km))}`;
}

const score = ({ parts, winner }: FrontScore) =>
  winner === "draw" || parts.allies === parts.germany
    ? `${parts.allies} ${parts.allies === 1 ? "part" : "parts"} each`
    : `${Math.max(parts.allies, parts.germany)} parts to ${Math.min(parts.allies, parts.germany)}`;
export const weekResult = (week: FrontScore) =>
  week.winner === "draw"
    ? `a draw, ${score(week)}`
    : `${sideName(week.winner)}, ${score(week)}${week.parts.allies === week.parts.germany ? ", with more ground" : ""}`;

/** Under the map: who is ahead this week. */
export function weekSoFar(reply: FrontReply, now: number): string {
  const { parts } = frontScore(reply.line);
  const held =
    parts.allies + parts.germany === 0
      ? "nobody has taken a part yet"
      : `the Allies hold ${parts.allies || "no"} ${parts.allies === 1 ? "part" : "parts"}, Germany ${parts.germany || "none"}`;
  return `This week ${held}. Most parts wins. It starts again in ${weekEnds(reply, now)}.`;
}

/** What was seen of the front before, and when. */
export interface Seen {
  at: number;
  week: number;
  line: FrontLine;
}
/** What moved since somebody last looked. A newcomer hears what the front is instead. */
export function news(reply: FrontReply, before: Seen | undefined): Words {
  const last = reply.past[0];
  if (!before || before.week > reply.week)
    return {
      title: "One line, moved by everybody",
      text: "Win any battle and your side gains ground where you fought. Losing costs nothing.",
    };
  if (before.week < reply.week)
    return last?.week >= before.week
      ? {
          title: last.winner === "draw" ? "Last week was a draw" : `${capital(sideName(last.winner))} won last week`,
          text: `${capital(score(last))}. The line has started again.`,
        }
      : { title: "A new week", text: "The line has started again from the middle." };
  const changed = frontParts
    .filter((p) => reply.line[p].owner !== before.line[p].owner)
    .sort((a, b) => (reply.line[b].since ?? 0) - (reply.line[a].since ?? 0));
  const change = (p: FrontPart) => {
    const { owner } = reply.line[p];
    return owner ? `${sideName(owner, p)} took ${partNames[p].name}` : `${sideName(before.line[p].owner!, p)} lost ${partNames[p].name}`;
  };
  if (changed.length) {
    const [first, second] = changed;
    return {
      title: capital(change(first)),
      text: second ? `And ${change(second)}.` : reply.line[first].owner ? "It can still be won back." : "Nobody holds it now.",
    };
  }
  const gone = (p: FrontPart) => reply.line[p].km - before.line[p].km,
    most = frontParts.reduce((a, b) => (Math.abs(gone(b)) > Math.abs(gone(a)) ? b : a)),
    km = gone(most);
  if (Math.abs(km) < 0.05) return { title: "The line hasn't moved", text: "Be the first to push it since you last looked." };
  const side: FrontSide = km > 0 ? "allies" : "germany";
  return { title: `${capital(sideName(side, most))} gained ${kmText(Math.abs(km))}`, text: `${capital(stands(most, side, reply.line))}` };
}

/** How near a side is to taking a part, in a sentence. */
export function stands(part: FrontPart, side: FrontSide, line: FrontLine): string {
  const { km, owner } = line[part],
    ahead = side === "allies" ? km : -km,
    { name, at } = partNames[part],
    us = sideName(side, part),
    them = sideName(otherSide(side), part);
  if (owner === side) return `${us} ${verb(side, part, "hold", "holds")} ${name}.`;
  if (owner) return `${kmText(Math.max(0.05, -ahead))} more and ${them} ${verb(otherSide(side), part, "lose", "loses")} ${name}.`;
  return ahead >= 0
    ? `${kmText(Math.max(0.05, frontRules.takeKm - ahead))} more and ${us} ${verb(side, part, "take", "takes")} ${name}.`
    : `${them} ${verb(otherSide(side), part, "are", "is")} still ${kmText(-ahead)} ahead ${at}.`;
}

/** Today's big push, and how long it has to go. */
export const pushWords = (reply: FrontReply, now: number): Words => ({
  title: `${capital(partNames[reply.push].name)}: double ground`,
  text: `Wins there count twice for ${pushEnds(now)} more.`,
});

/** This player's own week. */
export interface OwnWeek {
  wins: number;
  km: number;
}
export const ownWords = ({ wins, km }: OwnWeek): Words => ({
  title: `You moved the line ${kmText(km)}`,
  text: `${wins} ${wins === 1 ? "win" : "wins"} this week, whichever side you fought for.`,
});

/** What a win on this battlefield is worth, for the side picked. */
export function worthWords(reply: FrontReply, part: FrontPart, side: FrontSide): string {
  const own = reply.worth[part][side],
    other = reply.worth[part][otherSide(side)],
    { at } = partNames[part];
  return `A win for ${sideName(side, part)} moves the line about ${kmText(own)} ${at}, and for ${sideName(otherSide(side), part)} about ${kmText(other)}.`;
}

/** After a win. Online the room tells the server, so the page only knows about how far. */
export function wonWords({ won, line, push }: Pick<FrontWinReply, "won" | "line" | "push">, online = false): Words {
  const { part, side, km } = won,
    { at, name } = partNames[part],
    them = sideName(otherSide(side), part);
  const far = km < 0.05 ? undefined : kmText(km);
  const title = far ? `You pushed ${them} back ${online ? "about " : ""}${far} ${at}` : `${capital(name)} can't be pushed any further`;
  return {
    title,
    text: `${online ? "" : `${capital(stands(part, side, line))} `}${part === push ? "It counted twice: today's big push is here." : `Today's big push is ${partNames[push].at}. Wins there count twice.`}`,
  };
}
/** After a battle that was not won. */
export const notWonWords = (push: FrontPart): Words => ({
  title: "The line stays where it was",
  text: `Only wins move it. Today's big push is ${partNames[push].at}: wins there count twice.`,
});
