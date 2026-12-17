# Architecture

Bellum Magnum is being split into reusable layers with the game on top. The
goal is that another game could reuse everything below the game layer and
bring its own maps, weapons and art. The plan and its order:
[refactor proposal](https://claude.ai/artifact/X1HPxZpgmpnwsNdDEoJxT2).

| Layer | Folder | May import |
| --- | --- | --- |
| Engine core: vectors, collision interface, fixed tick, navigation, sliced work | `src/engine/` | only `src/engine/` |
| Bot AI library: shared picture, commander, sections, storms, morale, targets, work budget | `src/ai/` | engine |
| Netcode: rooms, prediction, playout, lag compensation | `src/net/` (moving in) | engine |
| Rendering host and systems (PlayCanvas) | `src/render/` (moving in) | engine |
| Game: maps, kits, weapons, HUD, landing, co-op rules | `src/` root | everything |

Files still in the `src/` root are game code until they move into a layer.

## Rules CI enforces

`npm run check:deps` ([.dependency-cruiser.cjs](.dependency-cruiser.cjs)) runs
in the build job:

- No runtime import cycles. Type-only imports (`import type`) are fine.
- `src/engine/` imports nothing outside itself.
- `src/ai/` imports only `src/ai/` and `src/engine/` (tests excepted).
- Nothing the simulation (`src/simulation.ts`) or the Worker (`worker/`) reaches
  may load PlayCanvas: both run on the co-op server.
- Runtime code never imports test files.

Cycles that existed when the rules arrived are listed in
`.dependency-cruiser-known-violations.json`. When a refactor removes some, run
`npm run check:deps:baseline` to shrink the list. Never regenerate it to let a
new cycle in: move the shared piece into a lower module instead.

## Bot AI

The team AI in `src/ai/` never imports game code. It reads the match through
`AiWorld` in [src/ai/world.ts](src/ai/world.ts): the tick, soldiers
(`AiSoldier`), objectives, squads, spawns, buildings, difficulty dials, and
`AiHooks`, the questions it asks the game to judge (walking routes, whether a
soldier stands on an objective, smoke, fire missions). `Game` satisfies
`AiWorld` as it stands; its hooks are built in `src/ai-hooks.ts`. Another game
reuses the AI by giving its own world object that shape.

Game-side glue stays in the `src/` root: `src/bot-brain.ts` (one bot's
per-tick decision), `src/squads.ts` (squads and the legacy commander), and the
weapon drills (`bot-mortar`, `bot-field-gun`, `bot-sidecar`, ...). When glue
turns out to be game-agnostic, move it into `src/ai/` and add what it reads to
`AiWorld`.

## Battlefields

Shared code never compares a battlefield's id. It asks the map's traits
(`mapTraits(map)` in `src/map-traits.ts`): `practice` for the training depot,
`testRange` for the graybox range, `tanks`, `rain`, `front`, `coverPosts`, the
armies, the ground material, the content kits laid over it (`dressed(map,
"ypres-field")`), and so on. A new battlefield adds one row there.

Content tables may still name battlefields: briefings (`src/briefings.ts`),
ground scatter, backdrops, sky life. `npm run check:map-ids` (in CI) fails when
any other file compares a map id.

## The simulation

`src/simulation.ts` holds the `Game` class: the fixed-tick match every host
runs (browser solo, co-op Worker, tests, bot tools). Around it:

| Module | Holds |
| --- | --- |
| `src/sim-types.ts` | `Soldier`, `Event`, `Sector`, `BotSettings`, `CollisionWorld` and other shared types |
| `src/command.ts` | `Command`, the per-tick input of a player or bot, and `idle()` |
| `src/movement.ts` | stride, hops, falls and mantles |
| `src/navigation.ts` | the route graph, its sliced rebuilds and `pathfind` |
| `src/combat-rules.ts` | grenade, projectile and capture constants, firing positions |
| `src/bot-settings.ts` | bot reach and difficulty settings |
| `src/bot-brain.ts` | `botCommand`, the per-tick decision of one bot |
| `src/bot-aim.ts` | bot aim error, senses and safe destinations |
| `src/collision-world.ts` | `WorldCollision`, the box and terrain world every host collides with (browser, co-op server, tests, bot tools); `ListenedCollision` also passes map and destruction changes to the renderer |

Import types from these modules, not from `simulation.ts`: importing
`simulation.ts` for a type is what used to tie every feature into one cycle.
