# The game's own rooms, run by Cloudflare's own runtime inside a container
# (docs/BATTLE_SERVERS.md). One container holds one room. Storage is in memory:
# a room lives as long as its container.
using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [
    (name = "game", worker = .game),
    # Cloudflare lets nothing out but links.ts's requests. Named here so that
    # the runtime doesn't look for certificates, which the image has none of.
    (name = "internet", network = (allow = ["public", "private", "local"])),
  ],
  sockets = [ (name = "http", address = "0.0.0.0:8080", http = (), service = "game") ]
);

const game :Workerd.Worker = (
  modules = [ (name = "inside.js", esModule = embed "build/inside.js") ],
  compatibilityDate = "2026-11-30",
  durableObjectStorage = (inMemory = void),
  durableObjectNamespaces = [ (className = "FortVauxRoom", uniqueKey = "rooms", enableSql = true) ],
  bindings = [
    (name = "COOP_ROOMS", durableObjectNamespace = "FortVauxRoom"),
    # Empty only for a local test's short battles (battle-server.ts).
    (name = "COOP_ORIGIN", fromEnvironment = "COOP_ORIGIN"),
    (name = "COOP_TEST_SECONDS", fromEnvironment = "COOP_TEST_SECONDS"),
    (name = "BUILD", fromEnvironment = "BUILD"),
    (name = "COOP_SQUADS", fromEnvironment = "COOP_SQUADS"),
    (name = "COOP_TICK_RATE", fromEnvironment = "COOP_TICK_RATE"),
    # Where Cloudflare started the container; it sets these itself.
    (name = "CLOUDFLARE_LOCATION", fromEnvironment = "CLOUDFLARE_LOCATION"),
    (name = "CLOUDFLARE_REGION", fromEnvironment = "CLOUDFLARE_REGION"),
    (name = "CLOUDFLARE_COUNTRY_A2", fromEnvironment = "CLOUDFLARE_COUNTRY_A2"),
  ],
);
