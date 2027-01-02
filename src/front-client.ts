// Asks the server for the shared front (src/shared-front.ts) and tells it of a
// battle won. Like the War Office tally, nothing here throws into the page or
// waits long: with the server out of reach there is no front, and that is all.
import { frontPath, frontVersion, isFrontReply, type FrontReply, type FrontSide, type FrontWinReply } from "./shared-front";

/** Where the page gets the front from: the server, or a week made up for a look at it (src/front-demo.ts). */
export interface FrontSource {
  read(): Promise<FrontReply | undefined>;
  win(map: string, side: FrontSide): Promise<FrontWinReply | undefined>;
}

export function liveFront(endpoint: string | undefined, fetcher: typeof fetch = (...a) => fetch(...a), timeoutMs = 8_000): FrontSource {
  const ask = async (body?: object): Promise<FrontReply | undefined> => {
    if (!endpoint) return undefined;
    try {
      const answer = await fetcher(new URL(frontPath, endpoint), {
        signal: AbortSignal.timeout(timeoutMs),
        ...(body ? { method: "POST", body: JSON.stringify(body), keepalive: true } : {}),
      });
      const reply: unknown = answer.ok ? await answer.json() : undefined;
      return isFrontReply(reply) ? reply : undefined;
    } catch {
      return undefined;
    }
  };
  return {
    read: () => ask(),
    win: async (map, side) => {
      const reply = (await ask({ v: frontVersion, map, side })) as FrontWinReply | undefined;
      return reply && Number.isFinite(reply.won?.km) ? reply : undefined;
    },
  };
}

export const openFront = async (kind: "live" | "demo", endpoint: string | undefined): Promise<FrontSource> =>
  kind === "demo" ? (await import("./front-demo")).demoFront() : liveFront(endpoint);
