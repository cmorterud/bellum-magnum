import { mapCards } from "../src/maps/cards";
import type { PlayingBeat } from "../src/playing-now";

// An email to the owner when someone joins an online battle. Everyone who
// joins within a quarter of an hour shares one, so a busy evening (or
// somebody making beats up) can't fill an inbox.
export interface JoinMailEnv {
  // The owner's address, a secret on the Worker. Unset: no emails.
  OWNER_EMAIL?: string;
  OWNER_MAIL?: SendEmail;
}
export const joinMailEveryMs = 15 * 60_000;

/** Never throws: a failed email must not lose the count. */
export async function joinMail(
  env: JoinMailEnv,
  storage: Pick<DurableObjectStorage, "get" | "put">,
  beat: Pick<PlayingBeat, "kind" | "map">,
  playing: number,
  now: number,
): Promise<void> {
  const to = env.OWNER_EMAIL?.trim();
  if (!to || !env.OWNER_MAIL) return;
  try {
    if (now - ((await storage.get<number>("mailed")) ?? 0) < joinMailEveryMs) return;
    await storage.put("mailed", now);
    const map = mapCards.find((card) => card.id === beat.map)?.name ?? beat.map;
    await env.OWNER_MAIL.send({
      from: { email: "alerts@bellummagnum.com", name: "Bellum Magnum" },
      to,
      subject: `Someone joined ${beat.kind === "public" ? "a public battle" : "a co-op battle"} on ${map}`,
      text: `${playing === 1 ? "1 person is" : `${playing} people are`} playing now. See where at https://bellummagnum.com/health/playing\n\nYou get at most one of these every 15 minutes.`,
    });
  } catch (error) {
    // The code only: the message may name the address.
    console.warn("Join email not sent", (error as { code?: unknown } | null)?.code ?? "");
  }
}
