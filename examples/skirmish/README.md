# Skirmish: a modern example on the reusable layers

A container yard, two teams of eight carbine riflemen, three objectives. It
uses only `src/engine` (route graphs, collider, tick), `src/ai` (shared
picture, commander, flanking sections, morale, senses, aim drift,
unsticking) and `src/net` (rewind for shooter-favoured hits, delta
snapshots). CI's `examples-use-layers-only` rule fails the build if it ever
imports game code, and `skirmish.test.ts` plays 150 seconds twice: both
sides fight and take objectives, the client copy rebuilt from delta
snapshots matches the server every tick, and the two runs come out the same.

- `world.ts`: the map (boxes on flat ground) as a `Collider` and a `NavWorld`
- `skirmish.ts`: the match, an `AiWorld` the AI library plays in

It is headless. A real game on these layers would add PlayCanvas rendering
(the techniques in `src/engine/render` carry over), input and a server
(`src/net` plus its own protocol).
