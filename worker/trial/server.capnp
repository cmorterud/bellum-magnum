# The game's own Worker, as built for Cloudflare, run by Cloudflare's own
# runtime inside a container (docs/ROOM_TRIAL.md). Storage is in memory: a
# trial room lives as long as its container.
using Workerd = import "/workerd/workerd.capnp";

const config :Workerd.Config = (
  services = [
    (name = "game", worker = .game),
    # A room calls nobody. Named here so that the runtime doesn't look for certificates, which the image has none of.
    (name = "internet", network = (allow = [])),
  ],
  sockets = [ (name = "http", address = "0.0.0.0:8080", http = (), service = "game") ]
);

const game :Workerd.Worker = (
  modules = [ (name = "coop.js", esModule = embed "build/coop.js") ],
  compatibilityDate = "2026-11-30",
  durableObjectStorage = (inMemory = void),
  durableObjectNamespaces = [
    (className = "FortVauxRoom", uniqueKey = "rooms", enableSql = true),
    (className = "SquadLobby", uniqueKey = "lobby", enableSql = true),
  ],
  bindings = [
    (name = "COOP_ROOMS", durableObjectNamespace = "FortVauxRoom"),
    (name = "SQUAD_LOBBY", durableObjectNamespace = "SquadLobby"),
    # The one origin the room answers: door.ts puts it on what it passes on.
    (name = "COOP_ORIGIN", text = "https://room-trial.invalid"),
  ],
);
