import { isBattleRoom } from "../src/coop/squads";
import { addressKey } from "../src/coop/fair-play";
import type { SquadLobby } from "./squad-lobby";

// A player's address is never stored, only a code made from it with a secret
// key (Cody, 2026-12-30). The code here is public and there are four billion
// addresses: without a key, whoever got hold of a code could try them all.
// Each object that needs a key makes its own and keeps it in its storage, so
// nobody has to set one, and nothing outside our server ever sees it.

type Sql = Pick<SqlStorage, "exec">;

/** This object's key, made the first time it is asked for; `fresh` that once. */
export function ownSecret(sql: Sql): { value: string; fresh: boolean } {
  sql.exec(`CREATE TABLE IF NOT EXISTS secret (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL)`);
  const kept = sql.exec<{ value: string }>(`SELECT value FROM secret WHERE id = 1`).toArray()[0];
  if (kept) return { value: kept.value, fresh: false };
  const value = [...crypto.getRandomValues(new Uint8Array(32))].map((b) => b.toString(16).padStart(2, "0")).join("");
  sql.exec(`INSERT INTO secret (id, value) VALUES (1, ?)`, value);
  return { value, fresh: true };
}

const addressHeader = "X-Player-Code",
  runnerHeader = "X-Player-Runner";

// The squad lobby's key, once it has been told: only the finished answer is
// kept, since no request may wait for another's work.
let secret: string | undefined;

/**
 * A join on its way to its room, with the player's codes in place of his
 * address. A lobby out of reach never keeps anyone from playing: he then has
 * no code, and the limits that go by it don't count him.
 */
export async function withPlayerCodes(
  request: Request,
  env: { SQUAD_LOBBY?: Pick<DurableObjectNamespace<SquadLobby>, "getByName"> },
  room: string,
): Promise<Request> {
  const passed = new Request(request);
  passed.headers.delete(addressHeader);
  passed.headers.delete(runnerHeader);
  const ip = request.headers.get("CF-Connecting-IP");
  if (!ip || !env.SQUAD_LOBBY) return passed;
  try {
    secret ??= await env.SQUAD_LOBBY.getByName("lobby").codeSecret();
    if (isBattleRoom(room)) passed.headers.set(addressHeader, await addressKey(ip, room, secret));
    passed.headers.set(runnerHeader, await addressKey(ip, "coop-runner", secret));
  } catch (error) {
    console.warn("Player codes skipped", error);
  }
  return passed;
}

/** What a room keeps on a player's socket (worker/claim.ts). */
export function codesOf(request: Request): { address?: string; runner?: string } {
  const address = request.headers.get(addressHeader),
    runner = request.headers.get(runnerHeader);
  return { ...(address ? { address } : {}), ...(runner ? { runner } : {}) };
}
