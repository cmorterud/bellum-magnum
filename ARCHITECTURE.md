# Architecture

Bellum Magnum is being split into reusable layers with the game on top. The
goal is that another game could reuse everything below the game layer and
bring its own maps, weapons and art. The plan and its order:
[refactor proposal](https://claude.ai/artifact/X1HPxZpgmpnwsNdDEoJxT2).

| Layer | Folder | May import |
| --- | --- | --- |
| Engine core: vectors, collider interface, route graphs, sliced work, frame clock, CPU timing | `src/engine/` | only `src/engine/`, never PlayCanvas |
| Engine rendering techniques (PlayCanvas): batching, shadows, anti-aliasing, tone, post, profilers | `src/engine/render/` | `src/engine/`, PlayCanvas |
| Engine page helpers: focus trap | `src/engine/ui/` | `src/engine/` |
| Bot AI library: shared picture, commander, sections, storms, morale, targets, work budget | `src/ai/` | engine |
| Netcode: playout clock, rewind for shooter-favoured hits, delta snapshots, input and room limits | `src/net/` | `src/net/`, engine |
| Rendering (PlayCanvas): the `Renderer` in `src/rendering.ts` and its systems | `src/render/` | game (not yet a reusable layer) |
| Website: home, co-op and PvP pages | `src/site/` | light game data; the game itself only by `import()` |
| Phone version, on `?phone=1` only: its page and touch controls, fetched by `import()` and handed what they need | `src/phone/` | types from everywhere; `src/phone-visit.ts` says whether it is on |
| Game: maps, kits, weapons, HUD, co-op rules | `src/` root | everything |

Files still in the `src/` root are game code until they move into a layer.

## Proof: a second game on the layers

`examples/skirmish/` is a small modern skirmish (container yard, carbines,
three objectives) built only from `src/engine`, `src/ai` and `src/net`. The
`examples-use-layers-only` rule fails CI if it imports game code, and its
test plays a match twice, checking that both sides fight and capture, that
delta snapshots rebuild the server's state every tick, and that the runs
match. When a layer gains something another game would need, the example
should be able to use it without reaching into the game.

## Rules CI enforces

`npm run check:deps` ([.dependency-cruiser.cjs](.dependency-cruiser.cjs)) runs
in the build job:

- No runtime import cycles. Type-only imports (`import type`) are fine.
- `src/engine/` imports nothing outside itself.
- `src/engine/` outside `src/engine/render/` never loads PlayCanvas (it runs on
  the co-op server and in tools).
- `src/ai/` imports only `src/ai/` and `src/engine/` (tests excepted).
- `src/net/` imports only `src/net/` and `src/engine/` (tests excepted).
- `examples/` imports only `src/engine/`, `src/ai/` and `src/net/`.
- Nothing the simulation (`src/simulation.ts`) or the Worker (`worker/`) reaches
  may load PlayCanvas: both run on the co-op server.
- Runtime code never imports test files.

Cycles that existed when the rules arrived are listed in
`.dependency-cruiser-known-violations.json`. When a refactor removes some, run
`npm run check:deps:baseline` to shrink the list. Never regenerate it to let a
new cycle in: move the shared piece into a lower module instead.

## Engine

What is in `src/engine/` already works for any game: nothing there names a
battlefield, a kit or an army. Engine tests use made-up data; a test that
proves the engine against the game's own maps lives in the `src/` root
(`baked-textures-sliced.test.ts`, `terrain-blocks-maps.test.ts`).

| Module | Holds |
| --- | --- |
| `vec.ts` | vectors |
| `sliced-work.ts` | long jobs as generators run in slices so the page stays responsive |
| `frame-timing.ts` | the frame clock guard |
| `frame-pacing.ts` | even frames on fast displays |
| `battle-performance.ts` | opt-in CPU phase timing |
| `tick.ts` | the fixed tick rate (30 a second) |
| `collision.ts` | `Collider`, what the engine asks of a solid world (move and ray); the game's `CollisionWorld` extends it |
| `nav/route-graph.ts` | route graphs for any `NavWorld`: node lattice, kept walk checks, nearest nodes, components, budgeted `pathfind` |
| `nav/edges.ts`, `nav/search.ts`, `nav/nearest.ts` | the walk-check store, the A* search and nearest-node candidates |
| `render/scenery-batches.ts`, `render/tint-folding.ts` | static batching per cell, colours folded into vertex colours |
| `render/shadow-proxies.ts`, `render/shadow-filter.ts`, `render/contact-blobs.ts`, `render/cloud-shadow.ts` | shadows |
| `render/terrain-blocks.ts`, `render/distant-ground.ts`, `render/distant-block.ts`, `render/batch-bounds.ts`, `render/billboards.ts`, `render/fx-quads.ts`, `render/wire-lines.ts`, `render/prop-detail.ts` | geometry and draw-call savers |
| `render/temporal-aa.ts`, `render/ssao-fade.ts`, `render/smoke-veil.ts`, `render/tone-curve.ts`, `render/eye-adaptation.ts`, `render/post-finish.ts`, `render/dynamic-resolution.ts` | image quality |
| `render/shader-chunks.ts` | The device's table of shader chunks (GLSL, WebGL 2), where every custom chunk goes in |
| `render/visual-work.ts` | presentation jobs on a frame budget |
| `render/frame-profile.ts`, `render/draw-breakdown.ts`, `render/gpu-yardstick.ts` | the `?profile` recorders |
| `ui/focus-trap.ts` | keyboard focus inside modal layers |
| `gamepad.ts`, `ui/pad-focus.ts` | reading a game controller; moving the focus through any page with one |

### Route finding

`src/engine/nav/route-graph.ts` never sees a map. A game describes each
world as a `NavWorld`: a revision that moves when walking may have changed,
the lattice spacing, `walk(a, b)`, `step(a, b)`, where node candidates lie,
how one tests out, an optional edge cost (swimming here), and for a match's
copy of an authored map the source whose pristine graph it may share.
`src/navigation.ts` builds that world for a battlefield (`navWorld(map)`) and
keeps the old functions taking a `MapDefinition`, so callers did not change.
`src/engine/nav/route-graph.test.ts` routes round a wall in a made-up world.

## Netcode

`src/net/` is the part of co-op any server-authoritative game can reuse:

| Module | Holds |
| --- | --- |
| `playout.ts` | `Playout`: which server tick a client draws, adapting its delay to jitter |
| `rewind.ts` | `RewindHistory`: where every body stood each tick and what each page drew, `rewindTicks`, `heldPosition` |
| `delta.ts` | delta snapshots: `SentFields` (per-record changed fields), `SentTree` (per-key changes with nested `Patch`es), `SentCopies`, `patchOf`/`applyPatch`, `compactNumber` |
| `input-rate.ts` | the soft and hard input buckets that stop floods |
| `room-cap.ts` | how many rooms may run at once, in all and per address |

The co-op game sits on top in `src/coop/` (the protocol and snapshot types,
the room, the client, prediction) and `worker/`: `src/coop/playout.ts` is the
net `Playout` at the room's rates, `src/lag-compensation.ts`'s `HitHistory`
records our soldiers' hit poses in a `RewindHistory`, and
`src/coop/protocol.ts` re-exports the delta pieces. Own-player prediction and
the client still read `Game` directly.

## Bot AI

The team AI in `src/ai/` never imports game code. It reads the match through
`AiWorld` in [src/ai/world.ts](src/ai/world.ts): the tick, soldiers
(`AiSoldier`), objectives, squads, spawns, buildings, difficulty dials, and
`AiHooks`, the questions it asks the game to judge (walking routes, whether a
soldier stands on an objective, smoke, fire missions). `Game` satisfies
`AiWorld` as it stands; its hooks are built in `src/ai-hooks.ts`. Another game
reuses the AI by giving its own world object that shape.

Besides the team brain, `src/ai/` holds the per-soldier pieces any shooter's
bots can use: `senses.ts` (a bot's hold on one enemy: confidence, last seen,
eased velocity, repeatable samples), `aim.ts` (`aimWander`, the smooth seeded
aim drift a game scales by its spread), `engage.ts` (a walk that never carries
a bot past or away from the man it fights) and `unstick.ts` (`unstickStep`,
the watch that steps a wedged bot off the first way the ground allows; the
game says whether it presses to move and is worth watching). Their game sides
are `src/awareness.ts`, `src/bot-aim.ts` and `src/bot-unstick.ts`.

Game-side glue stays in the `src/` root: `src/bot-brain.ts` (one bot's
per-tick decision), `src/squads.ts` (squads and the legacy commander), and the
weapon drills (`bot-mortar`, `bot-field-gun`, `bot-sidecar`, ...), and the contact drill
(`bot-contact`), which reads squads and kit rules. When glue
turns out to be game-agnostic, move it into `src/ai/` and add what it reads to
`AiWorld`.

Spring Offensive is built from the numbers in `src/maps/spring-offensive/layout.ts`.
In its attack each side has a machine-gun car (`src/gun-cars.ts`; bots drive it by
`src/bot-gun-car.ts`). Eye in the Sky flies over the same field, so a change to the
layout moves its places too (`src/missions/eye/ground.ts`).

How far back Ypres runs is `ypresRear` in `src/ypres-layout.ts`; `deeperBy` moves the
farms and villages with it and `src/ypres-rear.ts` fills the ground between. Lights Out
keeps the shorter, straight ground (`straightYpres`).

The flags of Spring Offensive's south lane fall to a job in place of standing in
the ring: clear the road, bring up the tank, blow up the railway gun
(`src/flag-jobs.ts`, its state in `src/flag-job-state.ts`; bots do them and stop
them by `src/bot-flag-jobs.ts`, and `src/flag-jobs-view.ts` words them).
`tools/offensive-audit.ts` says how each went, and `... rings` plays without them.
Jobs for the other two lanes are on trial and off for players
(`?map=spring-offensive&alljobs=1`, laid out in `src/maps/spring-offensive/flag-jobs.ts`):
what is carried is `src/flag-loads.ts`, drawn by `src/flag-load-view.ts`, and
`... everylane` plays them in the audit. To give them to everybody: drop the switch
(`allJobs`, `src/trial-keys.ts`), and raise `coopProtocol`, for `Snapshot.flagJobs` carries more.

### The spy

`src/spy.ts` holds what a spy may do and what gives him away. In the enemy's coat
(`Soldier.coat`) his `team` stays his own and only his `faction` changes, so every
rule goes on working by side, and `targetable` (`src/downed.ts`) keeps bots off him.
Code that picks out an enemy without `targetable` must leave out a man with a `coat`.
What a page shows as his badge is `badgeOf` in `src/render/shared.ts`; his marks,
prompts and news are `src/app/spy-view.ts`.

### The soldier record

`Soldier` is one flat record (snapshots, the renderer and the bots all read it
directly), declared as the sum of feature parts in `src/sim-types.ts`:
`SoldierIdentity`, `SoldierBody`, `SoldierWeapons`, `SoldierMounts`,
`SoldierMelee`, `SoldierFlame`, `SoldierUnderFire`, `SoldierLife`,
`SoldierScore` and `SoldierBrain`. A new field goes into the part it belongs
to; code that needs only one part can take that type (`Pick` is not needed).

## Rendering

`src/rendering.ts` holds the `Renderer` class: its state (fields) and its
methods as one-line entries into the systems in `src/render/`, which hold the
work as plain functions taking the renderer as `self`. Systems call each other
through the renderer's methods (`self.cube(...)`), never directly, so swapping
a method on one renderer (tests do) still catches every call:

| Module | Holds |
| --- | --- |
| `battlefield.ts` | terrain, trenches, backdrop, forests, wire, water, staged build and reset |
| `destruction.ts` | terrain patches after shelling, destructible buildings, falling trees, craters |
| `fort.ts`, `fort-top.ts` | Fort Vaux below ground, and its roof with the hills round it |
| `zeppelin.ts` | the Zeppelin's skin, interior and raid, fetched only for her |
| `fleet-view.ts` | the ships off Gallipoli, fetched only with it; shapes in `src/fleet-mesh.ts` |
| `airship-voyage.ts` | the Zeppelin's course, listing, cloud and gallery fire, drawn |
| `sky-light.ts` | match light, clouds, fog, flares, atmosphere, quality settings |
| `materials.ts` | materials, textures, shared meshes |
| `soldier-build.ts` | soldier rigs and their weapons |
| `change-clothes.ts` | a soldier who changes class or coat in the battle: made over some frames in a small batch of his own, the old model kept |
| `soldier-pose.ts` | per-frame soldier posing, feet, grips |
| `stance-pose.ts`, `head.ts` | how he stands, kneels and braces (`src/stance.ts`) and where he looks (`src/head-turn.ts`; the head turns in the shader, as it is part of the torso mesh) |
| `first-person.ts` | the first-person rig and death camera |
| `killcam.ts` | the killcam: the soldiers as they were, and its camera (the record and its clock are `src/killcam.ts`) |
| `casualties.ts` | ragdolls, settled bodies, stretcher bearers |
| `cloaks.ts` | every soldier's trench cloak, instanced by army; cuts and colours in `src/cloak-look.ts`, each class's own in `src/class-dress.ts` |
| `emplacements.ts` | mortars, field guns, emplacements, dropped weapons |
| `effects.ts` | smoke, artillery, rounds, impacts, muzzle flash; the streaks and the smoke behind them are in `src/round-wakes.ts` |
| `view-arms.ts` | the player's own hands and sleeves; their pictures are drawn by `src/view-cloth.ts` and `src/view-skin.ts` in a worker, at half size below High |
| `thrown-bombs.ts` | grenades in flight and in the hand; shapes in `src/bomb-geometry.ts` |
| `frame.ts` | `draw()`, the per-frame loop, and shader warm-up |
| `shared.ts` | helpers, scratch values and types the systems share |

New rendering work goes into the system it belongs to (or a new one), not into
the class.

The renderer draws a `RenderScene` ([src/render/scene.ts](src/render/scene.ts)),
never the `Game` class: the match state it reads (soldiers, rounds, shells,
vehicles, smoke, gas, objectives, the map) plus `RenderHooks`, the few game
rules a picture depends on (the gun a man mans, the seat he rides, whether a
lunge is on, where a mortar lands, a battery's shots). `Game` satisfies it as
it stands; its hooks come from `src/render-hooks.ts` (`game.drawRules`).
`src/render/scene.test.ts` fails if the renderer or its views import
`simulation.ts`. The systems still use game types for soldiers and maps, so
rendering is not yet a reusable layer; the PlayCanvas techniques that are
live in `src/engine/render/`.

## The website and the game

`src/boot.ts` starts every visit and `src/visit.ts` decides what it is for.
The **website** (`src/site/`) is the home page, `/co-op/`, `/missions/`, `/pvp/` and `/whats-new/`: real
HTML pages for search engines and shared links, one small script that moves
between them without a page load. It never builds a battlefield and never
imports PlayCanvas, the physics engine or `src/main.ts` statically, so nothing
clicked there can freeze or reload the page. Every choice (battlefield, mode,
side, size, kit, bots) is plain state in `src/site/choices.ts`.

Only Deploy, Raise squad, Join and Quick match start the **game**:
`src/site/launch.ts` raises the loading cover (`src/loading-cover.ts`), takes
the mouse with the click, puts the website away, changes the address to the
battle's (`?map=…&play=1`, or `?coop=…&join=1`) and imports `src/main.ts`,
which builds the battlefield, warms its shaders and starts the battle before
the cover lifts. A refreshed battle link does the same from `src/boot.ts` and
asks for one click. `?map=verdun` alone opens the website with it picked.

On a computer with room to spare, the battle Play would open is **built while the
visitor reads** (`src/site/battle-ahead.ts`): a hidden frame with the battle's own
page, which works in short slices, stores, sends and plays nothing, and waits for
Play (`src/ahead.ts`). Play then shows the frame. The frame is only ever a head
start: another pick, a setting changed or any error in it takes it away, and Play
opens the battle as above. A page opened from inside the shown frame moves to the
whole tab (`src/boot.ts`). Automated browsers get it with `?ahead=1`, nobody with
`?ahead=0`; `tools/ahead-check.mjs` presses Play in every state of it before a release.

The **shared front** (`src/shared-front.ts` the rules, `src/site/front-view.ts` the
map, `worker/front-book.ts` the line itself) reads battles and never changes one:
nothing in the simulation may import it. It is fetched only where it is shown.

**Last Trench** (`src/horde/`) is a battle against a crowd, not an army. Its dead are
rows in plain arrays (`crowd.ts`), run by the side that simulates, and reach a page as
one packed string in the snapshot (`wire.ts`); only `src/render/horde-view.ts` and
`src/horde/sound.ts` read it there. `src/ai/line.ts` shares men out along any line.

What `src/site/` imports from the game must stay light: `src/site/catalogue.ts`
keeps its own small table of battlefields and kits, and its test checks it
against the game's.

## The game's page

`src/main.ts` opens a battle: it shows the briefing, builds the renderer and
starts the frame loop. The page itself lives in `src/app/`, each file one
concern, listed here from the bottom up. A file imports only files above it:

| Module | Holds |
| --- | --- |
| `page-shell.ts` | the HUD's markup and the views drawn into it |
| `params.ts` | what the address asks for: co-op rooms, reviews, recordings |
| `page-map.ts` | the battlefield and mode this page plays |
| `graphics-choice.ts` | the graphics quality picked, stored or measured |
| `battle-state.ts` | the battle on screen (`game`, `renderer`, `paused`, `yaw`, ...) |
| `sounds.ts`, `controls.ts` | sound; keys, settings and control hints |
| `soldier.ts`, `kit-choice.ts` | the player's name, side and record; kit, difficulty and battlefield |
| `reports.ts` | play counts, the War Office tally, field reports |
| `training-page.ts` | the Training Grounds' own panels, for a page alone and for a squad (`src/coop/drill.ts` runs the course in its room) |
| `glasses.ts`, `scope.ts`, `valour-hold.ts` | what the player holds or places |
| `front-slot.ts`, `front-report.ts` | what a battle did to the shared front (`src/shared-front.ts`), on its results |
| `intro.ts`, `solo-worker.ts`, `coop-page.ts` | the match intro; a solo battle in a worker; a co-op room's page |
| `battle-flow.ts`, `loading.ts` | start, pause, resume; the way in while the battlefield is built |
| `battle-again.ts` | "Play again" and Restart: the battlefield built afresh behind the loading cover |
| `battle-events.ts` | what each simulation event looks and sounds like |
| `hud.ts` | the in-match HUD redrawn each frame; passing messages stand in the columns of `src/hud-layout.ts`, checked by `npm run test:hud` |
| `hud-host.ts`, `coop-host.ts`, `briefing-host.ts` | what `hud.ts`, `coop-session.ts` and `briefing.ts` read and change |
| `input.ts`, `frame.ts` | keyboard and mouse; the frame loop |
| `review-hooks.ts`, `combat-review.ts` | the bridge CI's render review, README filming and co-op checks drive |

A module's variables are read by importing them. Only the module that declares
one can assign it, so others call its setter (`setPaused(true)`); a search for
the setter finds every writer. The few functions a lower module needs from a
higher one go through `page.ts`, which the higher one fills as it loads.
`hud.ts`, `coop-session.ts`, `briefing.ts` and `review-hooks.ts` take a host
object instead, which lets their tests run without a page.

`npm run check:file-size` keeps files from growing back: a new file holds at
most 1,000 lines, and the longer ones have their own number, which only comes
down.

## Co-op wire

What of a soldier goes to co-op clients is declared once, by feature, in
`src/coop/soldier-snapshot.ts`: shared fields (every client, with how each is
sent and what a client fills in when it is left off), local fields (the page's
own soldier) and the client-only defaults. To sync a new soldier field, add it
to its feature's table there; the encoder, decoder and snapshot types follow.
Changing what goes on the wire still needs a protocol version bump
(`src/coop/protocol.ts`).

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
| `src/sim/gunfire.ts` | shots, rounds in flight, hits and damage |
| `src/sim/explosives.ts` | grenades and explosions |
| `src/sim/destruction.ts` | walls and timbers failing, the map's destruction state |
| `src/timber-slides.ts` | the log tracks a soldier rides down on a sledge, by the tick (Sawmill Valley) |
| `src/rolling-stock.ts` | wagons that move during a match, by the tick (Railhead) |
| `src/airship-voyage.ts` | the Zeppelin listing into cloud, its gallery burning and its course, by the tick and the score |
| `src/sim/spawning.ts` | respawn, redeploy, kit choice, the wounded leaving the field |
| `src/command.ts` | `Command`, the per-tick input of a player or bot, and `idle()` |
| `src/movement.ts` | stride, hops, falls and mantles |
| `src/navigation.ts` | the battlefield as a route-graph world (`navWorld`) and `pathfind` on a map |
| `src/combat-rules.ts` | grenade, projectile and capture constants, firing positions |
| `src/bot-settings.ts` | bot reach and difficulty settings |
| `src/bot-brain.ts` | `botCommand`, the per-tick decision of one bot |
| `src/bot-aim.ts` | bot aim error, senses and safe destinations |
| `src/collision-world.ts` | `WorldCollision`, the box and terrain world every host collides with (browser, co-op server, tests, bot tools); `ListenedCollision` also passes map and destruction changes to the renderer |

Import types from these modules, not from `simulation.ts`: importing
`simulation.ts` for a type is what used to tie every feature into one cycle.

## Saved data

Everything kept in the player's browser goes through `src/save-store.ts`:
`saveKeys` lists every localStorage key (settings, progress, bookkeeping) and
`saveStore` reads and writes them without ever throwing (blocked or full
storage just drops the write). The layout has a version: `migrateSave` runs
in `src/boot.ts` before anything reads, so a change to how something is
stored is a migration step plus a `saveVersion` bump, and older browsers come
up to date on their next visit. `save-store.test.ts` fails if code touches
localStorage directly or stores a key by string literal.

## Field reports and the download budget

Players' errors and per-battle hitches reach Analytics Engine through the
Worker (`src/field-reports.ts`, `worker/field-reports.ts`), with crashed pages
(`src/open-pages.ts`) and the server's errors (`worker/server-faults.ts`); see
docs/ANALYTICS.md. Who is in a battle now, for the owner's private page, goes
through `src/playing-now.ts` and `worker/playing-now.ts` (docs/PLAYING_NOW.md).
What happens in each visit, from the Play press to the last minute, goes
through `src/visits.ts` and `worker/visits.ts` to the owner's health page
(`worker/health.ts`, docs/HEALTH.md).
Every build checks the game's gzipped download against
budgets (`tools/bundle-budget-plugin.ts`; see docs/CI_PIPELINE.md).
