import type { Env } from "../coop";

// A room on a server of its own has none of the live Worker's bindings. What it
// tells the squad list, the War Office, the statistics and the error watch goes
// out as a request to this name, which Cloudflare hands to room-links.ts.
export const linksHost = "links.internal";
export const linkCalls = {
  SQUAD_LOBBY: ["claimRun", "renewRun", "endRun", "report", "reportBattle", "match"],
  WAR_OFFICE: ["addFromRoom", "winFromRoom"],
  ERROR_WATCH: ["note"],
  COOP_STATS: ["writeDataPoint"],
  FIELD_REPORTS: ["writeDataPoint"],
} as const;
export type LinkName = keyof typeof linkCalls;

async function call(name: LinkName, method: string, args: unknown[]) {
  const answer = await fetch(`http://${linksHost}/${name}/${method}`, { method: "POST", body: JSON.stringify(args) });
  if (!answer.ok) throw Error(`${name}.${method} answered ${answer.status}`);
  return ((await answer.json()) as { value?: unknown }).value;
}
const methods = (name: LinkName, wrap: (work: Promise<unknown>) => unknown = (work) => work) =>
  Object.fromEntries(linkCalls[name].map((method) => [method, (...args: unknown[]) => wrap(call(name, method, args))]));
const object = (name: LinkName) => ({ getByName: () => methods(name) });
// A lost statistic is fine, and the room doesn't wait for one.
const dataset = (name: LinkName) => methods(name, (work) => void work.catch(() => undefined));

/** The room's bindings, as it would find them in the live Worker. battleSoon runs as a battle is about to begin. */
export function linkedEnv(env: Partial<Env>, battleSoon: () => void): Env {
  const lobby = methods("SQUAD_LOBBY"),
    // Every battle asks for its run first (worker/coop.ts, launch).
    claimRun = (...args: unknown[]) => {
      battleSoon();
      return lobby.claimRun(...args);
    };
  return {
    ...env,
    SQUAD_LOBBY: { getByName: () => ({ ...lobby, claimRun }) },
    WAR_OFFICE: object("WAR_OFFICE"),
    ERROR_WATCH: object("ERROR_WATCH"),
    COOP_STATS: dataset("COOP_STATS"),
    FIELD_REPORTS: dataset("FIELD_REPORTS"),
    // Only whether there is one is asked here; the live Worker knows the address.
    OWNER_EMAIL: "set",
  } as unknown as Env;
}
