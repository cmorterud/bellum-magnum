# Rendered review

The build/test/publish workflow renders its built archive in headless Chrome on GitHub’s Ubuntu runners. Twelve matrix jobs cover every map, split by measured time (`tools/render-groups.mjs`). An entry is a map (both scenarios and every detail viewpoint in one browser), `<map>:overview` / `<map>:ground` (one scenario: each scenario loads the page afresh anyway, so a long map's halves run in different jobs), or `<map>:views` / `<map>:views-K-of-N` (the ground view's detail viewpoints from `tools/review-views.mjs`, which `<map>:ground` then leaves out; each shot costs 20-35 s of software frames, so Verdun's eleven run in two jobs). `tools/render-timings.json` lists the entries; each job logs `<entry> took N s` and saves its times, a final job blends them 50/50 into the timings the run split by and leaves them as the `render-timings` artifact, and the next run's build splits by the newest one, so the groups follow maps that grow without anyone editing the timings. The checks that continue from a scenario's page go with it: briefing and Armory with the overview, the boundary walk, floor plan, combat and training checks with the ground. Railhead stays whole for its Armory check, and the unit test `src/render-coverage.test.ts` requires every map's two scenarios and every viewpoint exactly once. The page lays out at 1280×720 CSS pixels but renders at a 0.75 device scale (960×540 pixels): software WebGL draws every pixel on the CPU, and each screenshot redraws the frame, so this cuts about a quarter off each map while the 720p and 600p layout checks are unchanged. They run before every deploy, in `render-maps.yml`, and can start while game tests run; production publishes only after the build, all test shards and every browser check pass. PRs run them only with the `render-maps` label. `REVIEW_FAST=1` runs the same checks fast on your own machine: a 0.15 device scale at low quality, without the detail viewpoints; its pictures are too coarse to review. Fork PRs receive checks, and branch-only runs are available manually. See [CI_PIPELINE.md](CI_PIPELINE.md).

Each job's artifact holds a `render-<map>` folder per map (`render-<map>-overview` or `render-<map>-ground` for a split one) with up to four PNGs: `overview-intact.png` (HUD hidden for map inspection), `overview-battle.png`, `first-person.png` and `third-person.png`. `report.json`, the overview and ground playtest logs, and `chrome.log` record the source SHA, WebGL renderer, simulation progress, browser errors and actual battle events. A failure screenshot is retained when possible. The job summary links to its artifact. Screenshot artifacts expire after 14 days; the intermediate build expires after seven days.

Mons (`village`) also saves clean, fixed player-height inspection views: `detail-street.png`, `detail-grand-place.png`, `detail-lane.png` and `detail-nave.png`. These hide the HUD and first-person weapon to show the painted fronts, the town hall and belfry, a side street and the inside of the church before the battle advances.

Fort Vaux saves inspection views of the roof, the barracks, casemate, Sunken Yard, a rubble way up, the Cistern and both signed tunnel approaches. The browser walks through both yard exits in first person, verifies the 12v12 default and captures the floor plan. It also checks that the map and HUD have no artillery targeting and both scenarios have zero impacts.

Village's diagnostic recording window is also ten minutes: software rendering the additional inspection views can exceed the ordinary two-minute wall-clock recording window before the 900-step battle advance begins. The simulated match duration and required tick/frame checks are unchanged.

The script uses real browser WebGL and an explicit `renderReview` bridge available only alongside the autoplay/playtest URL parameters. It advances the same simulation, collision, events and presentation functions through 900 fixed steps, then waits for real browser frames at each checkpoint. The two ground views use clear survey positions near the fighting, so they show the environment rather than only the rear spawn. Normal gameplay does not install the bridge or change its simulation cadence. This avoids tying a 30-second battle snapshot to the speed of a software GPU. A fixed seed helps comparisons, but animation/battle timing still varies, so exact pixel differences are not a merge gate. Missing resources, JavaScript errors/assertions, missing WebGL or a game that does not advance fail the check. All maps must pass before main deploys.

Railhead additionally fires real controlled rounds to verify hit direction, death reports, the brief death camera and its end after a scoped death, normal respawn, death-map marker expiry and damage-based assists. The check uses the normal tactical/scoreboard key handlers, verifies the assist column and checks death-card bounds at 600px height. Additional `combat-*.png` captures and `combatChecks` in the report preserve the evidence.

Each build's browser jobs check the map links and available loadouts in the briefing, including the emplacement kit. Railhead follows the briefing's **Armory** URL and checks each faction's Armory cards against the gameplay profiles. It checks comparison-table visibility and sorting and saves `armory-comparison.png`. Training drives deployment, mounting, firing, reloading, dismounting and packing through the normal input handlers.

For debris, `window.sectorRenderReview.debris(kinds?, count?, distance?)` throws a handful of each debris kind a few metres in front of the player, lets it land, and returns how many pieces the field holds and how many the instanced view drew.

For torn tree crowns, `window.sectorRenderReview.crowns(count?, damage?)` puts a pinpoint blast in each of the nearest fully crowned trees (default 8 trees, 50 damage of 180). That takes them past `crownThinAt` without snapping the trunk, so they shed leaves and redraw with a thin crown. It returns each tree with its hit points and crown level (2 full, 1 torn, 0 none). Pass damage 0 to only list the trees.

## Before-and-after images

**Map and model visual comparison** is opt-in: add the `visual-comparison` label to a map, model or rendering PR, and it builds both the target branch and proposed merge, then compares again on each push while the label stays on. It renders every map twice, so it does not run unlabelled. Each map job uses the same browser, graphics preset, opening seed and camera setup for both revisions. Download `visual-comparison-<map>` from the run summary, extract it and open `index.html` to compare overviews and first-person views side by side. Village and Fort Vaux also include four inspection views each. New maps receive screenshots of the proposed build until a base revision contains the map. These opening scenes are for review and do not gate publishing or merges. A viewpoint that only one revision has is shown alone, labelled as new or removed; the base build is simply not asked for viewpoints it predates. Trench front's close-ups (boundary wire, trench block, dugout, signboard, no-man's land, firing step) are captured before the battle, so they are compared too.

## Map picker previews

The map picker's card images in `public/previews/` are frames from the game, not illustrations. [They keep themselves current](#keeping-pictures-and-films-current). To retake them yourself, for a new map or a new camera:

```sh
npx vite build --base /sector-control/
node tools/map-previews.mjs dist public
```

Each map opens at `quality=high` with the fixed opening seed, runs a short battle and is captured in third person with the HUD hidden. One frame, drawn at 2560×1440, is scaled down to the card (a 640×360 JPEG in `public/previews/`) and to the loading screen's picture (a 1920×1080 WebP in `public/covers/`), so the two always show the same moment. Name maps after the output folder to render only those, for example `node tools/map-previews.mjs dist public verdun village`. The per-map camera and timing live in `previewShots` in `tools/map-preview-shots.mjs`. The co-op missions' website pictures are `mission-<id>` entries there (960×540), each with a `stage` that sets the scene. `npm run previews` renders them all. It runs under SwiftShader, which is slow (two to four minutes a map); `CHROME_PATH` can point at a Chrome with a GPU.

## Map guide pictures and heatmaps

The map guide (`map-guide/`, `src/map-guide-page.ts`) draws every battlefield's flags, phases, spawns and capture the flag points from the map definitions, over a top-down picture from the game. `tools/map-overheads.mjs` renders the pictures with `?overview` (the orthographic camera straight down) in a window shaped to each map, one per distinct ground among its modes, into `public/map-guide/overheads/`. `tools/map-guide-heat.mjs` plays one seeded all-bot match per mode and keeps where soldiers fell, in `public/map-guide/heat/`. Each picture and heatmap records a stamp of the layout it shows (`src/map-guide-data.ts`); when a map changes, the guide stops using it and draws a plan from the map data until the next render. Night maps borrow the picture of their daylight twin with the same ground.

```sh
npx vite build
node tools/map-overheads.mjs dist public/map-guide/overheads railhead   # one map, or none for all
node tools/map-guide-heat.mjs railhead --seeds 1                         # about 10 minutes for the Spring Offensive attack
```

The **README media** workflow retakes a map's picture with its card, and replays the matches when the layout they were played on is gone. A new map needs a picture before `src/map-guide-data.test.ts` passes.

## README media

The README's hero GIF and set pieces in `docs/media/` are filmed from seeded battles by `tools/readme-media.mjs`. Each set piece in `tools/readme-set-pieces.mjs` names a map, a seed, how long to run before filming, optional setup through `sectorRenderReview` hooks (a fire mission, a collapse, a flare, the flood), and a camera for `sectorRenderReview.film()`, which replaces the player's view with a free camera and runs the battle a fixed number of ticks between frames. Frames come straight from the canvas, so the HUD never shows, and the result does not depend on how fast the GPU is. ffmpeg turns the frames into a GIF with one palette per piece.

```sh
npm run build -- --base /sector-control/
npm run media                         # every set piece into docs/media
npm run media -- collapse flares      # only these
npm run media -- --keyframes=5 rain   # five frames as PNGs in playtest-artifacts/readme-media, to frame a shot
npm run media -- --gpu                # use this machine's GPU instead of SwiftShader
```

Under SwiftShader a 640×360 frame takes about three seconds, so a piece takes three to five minutes. Keep cameras still where you can: a GIF stores only the pixels that change, so a moving camera costs two to three times the bytes. The script warns when a GIF passes its budget (3.5 MB by default).

## Keeping pictures and films current

**README media** (`.github/workflows/readme-media.yml`) films whatever no longer shows the game as it is and publishes it by itself:

| When | What |
| --- | --- |
| Every four hours | The card, loading screen and map guide picture of each map that changed |
| Every night, about 2:40 in Detroit | The website's clips and every picture as well, if the game's look changed |
| Sunday nights | The README's GIFs too: a set is 35 MB, and git keeps every one |
| By hand, from the Actions tab | Whatever is out of date, the ones you name, or everything |

`tools/media-stamps.json` keeps two hashes for each picture and clip: `own`, its battlefield's layout, light and traits with its camera and staging, and `look`, the drawing code, models and engine every battlefield shares. `node tools/media-stamps.mjs stale --look` lists what is out of date. Code that changes only sound, bots, the HUD or the network counts as no change. `npm run previews` and `npm run media` stamp what they write; commit the stamps with the files.

`docs/media/site/` holds four 1280x800 stills (the `site-…` pieces) that Cody's own website (codymorterud.com) copies from `main` each time it deploys, so they are retaken and stamped like the clips. Keep their file names: the website looks for them.

The README's screenshots are the website's own loading screens and a clip's poster, so they change with them. Show no other kind of picture there: nothing would retake it, and `tools/media-stamps.test.mjs` fails.

Before anything is published, `tools/media-check.mjs` turns away a file that is blank, cut short, still or too big, and leaves the old one where nobody could tell the difference. The rest go into a pull request. The workflow starts every check on it, reports `checks-passed` itself once they are green (GitHub ignores checks started by name), and merges; the next deploy publishes it. The run waits for a deploy in progress before it films. If a film or a check fails, the site keeps the old files, the run shows red, and the nightly failure issue lists it. Creating the pull request needs **Settings › Actions › General › Allow GitHub Actions to create and approve pull requests**.

The clips film on the GPU runner in about 25 minutes, or on free machines when it is taken. The link preview (`npm run brand`) is still made by hand, because GitHub's copy has to be uploaded by hand.

## Nightly and on-demand audits

**Battlefield audits** runs on `main` nightly at 08:23 UTC. Use **Run workflow** in Actions for an on-demand run. The `audit-ai`, `audit-maps` and `audit-performance` artifacts contain JSON reports and any failure logs. They cover squad behavior and reactions, objective routes and structural collapse, and CPU timings for simulated battles, terrain updates and scenery rebuilds. The audit groups are independent of the PR gate, and their reported timings are diagnostic without a timing threshold. Run a group locally after `npm ci` with `node tools/run-battlefield-audits.mjs ai`, `maps` or `performance` as the last argument.

## Local and deployed browser checks

SwiftShader is selected explicitly on the display-less hosted runner. Its FPS is diagnostic only and must not be reported as representative of a player’s GPU. This is also not a complete manual controls, aiming or movement acceptance test. Review screenshots for layout, materials, lighting, models and obvious visual regressions; use the existing simulation/native-physics tests for mechanics.

For a local review after a production build: `node tools/render-review.mjs village dist`. `CHROME_PATH` selects an installed Chrome binary; the default is the Ubuntu runner’s `/usr/bin/google-chrome`. Chrome uses a fresh temporary profile, localhost-only server and debugging connection. The script leaves Chrome’s browser sandbox enabled.

`PAGES_BASE_PATH` selects a PR's nested asset base when serving locally. `REVIEW_BASE_URL` points the same browser check at a deployed HTTPS site. The `live-check` job verifies every published asset's SHA-256, then runs Railhead's combat feedback check on the live site. Its `deployed-browser` artifact contains the screenshots and diagnostic logs. The co-op Worker deploy and the release wait for it.
