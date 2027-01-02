# CI pipeline

One pipeline definition, `.github/workflows/ci.yml`, shows up as two workflows in the Actions list:

- **PR checks** runs it for pull requests (and manual runs on any branch, which deploy nothing).
- **Production deploy** (`.github/workflows/production.yml`) calls the same file with `production: true` every night, and by hand at any time. Merging deploys nothing by itself: a deploy ships everything merged since the last one. Every run there is a production deployment, and its graph shows the whole path. Its jobs are named `Pipeline / <job>`.

The required check for merging is `checks-passed` (named `pr-ready` before 2026-12-06), from PR checks.

| Job | PR checks | Production deploy |
|---|---|---|
| `prior` | yes | Finds an earlier run that passed the tests or the renders on this exact source tree, so this run skips them. |
| `build` | yes (no co-op server, no play counts) | yes (production settings) |
| `tests` (4 shards) | yes, beside the build: they test the source, not the bundle | yes, unless reused or build only |
| `coop-browser` (Fort Vaux and Ypres) | — | yes, unless reused or build only: two browsers play a local co-op round on the build, in parallel jobs after it |
| `playable` (**Playable check**) | — | yes, unless reused or build only: a battle in Firefox (Linux), and in Safari and Chrome on a Mac, whose graphics chip draws it fast; the browser unit tests in seven browsers; the HUD overlap check |
| `first-battle` (**First battle check**) | — | yes, unless reused or build only: a stranger's first battle in Chrome on a Mac, played with real keys and clicks ([below](#a-new-players-first-battle)) |
| `quick-play` (**Quick play check**) | yes: one battle in Chrome on Linux | — (`playable` includes it) |
| `hud` (**HUD overlap check**) | yes: no part of the HUD covers another, in 35 scenes at nine sizes | — (`playable` includes it) |
| `drawing` (**Drawing budget**) | yes: what a frame draws on every map, against its limit | — |
| `render` (every map, `render-maps.yml`) | only with the `render-maps` label | yes, full size, unless **Deploy now** |
| `speed` (**Simulation speed against main**) | yes: the same battles on the PR and on main, side by side on one machine | — |
| `checks-passed` (the required check) | build, tests, quick play check, HUD, drawing budget and speed, and the maps with the label | everything above |
| `publish` (**Deploy to Cloudflare**) | — | Records the build as live on `pages-content`, then `wrangler deploy` ships the site (as static assets) and the co-op Worker from the same commit to `https://bellummagnum.com/`: the new files first, the new pages two minutes later ([DEPLOY.md](DEPLOY.md)). |
| `live-check` (**Live site test (solo)**) | — | Hashes every published asset and plays Railhead on the live site, as soon as Cloudflare serves it. |
| `live-coop` (**Live site test (co-op)**) | — | Right after the deploy, the host raises a squad on the live co-op page (Raise squad, with Open squad switched off so it stays off the public list) and the guest joins by its invite link; both must see each other in the round. Skipped with a notice while `COOP_SQUADS` is off. Fails on a "different game version". |
| `release` | — | Tags and releases `vYYYY.MM.DD.N` on the deployed commit once both live tests pass, with notes from the PRs merged since the last one. |

PRs deploy nothing: there are no PR previews. Play a PR locally (`npm run dev`) or trust its CI. They are kept short so that many can merge in a day (Cody, 2026-12-27), and a deploy still passes every check, so a merge can break the next deploy: a button, label or control a map check reads, another browser, or co-op. Run the checks CLAUDE.md names for what you changed, and fix a failed deploy first. Add the `render-maps` label to draw every map: it restarts the PR's run with them (`render-maps-label.yml`), and any push while the label is on draws them too. No label starts a second run of these checks: that hid the first run's `checks-passed` from the merge rule.

Runs are named for what they are: `PR #<n> · <title>`, `Manual run · <branch>` under PR checks; `🚀 Production · <sha>` or `🚀 Deploy now · <sha>` under Production deploy. A production run publishes whenever its commit is newer than what's live, even if main has moved on since. One checked deploy runs at a time; a second waits, and a third takes the waiting one's place. **Deploy now** doesn't wait. GitHub often starts scheduled runs an hour or more late. It deploys nothing only when the live site already has this commit or a newer one, or when somebody has put an earlier release back since ([DEPLOY.md](DEPLOY.md#going-back)), and its summary says so.

## A new player's first battle

`tools/first-battle.mjs` opens the website in a fresh browser and does what a new player does, with real keys, clicks and mouse movements: picks a class, walks, fights, calls artillery through the glasses, dies, changes class on the pause page, comes back, plays to the final whistle and starts the next battle from the results. It plays Domination on the Spring Offensive, 16 a side, because that battle has artillery and ends within eight minutes. The first step that doesn't happen fails the check, and the run page says which.

The battle goes by the check's own clock (`tools/held-clock.mjs`): the page's time moves a frame at a time, each frame waits for the simulation's answer, and what is left to chance is fixed. So one build always gives one battle, however slow the machine, and the report ends with a number that is the same for every run of it. Another build may give another battle, so the check must also pass whatever happens in it: `FIRST_BATTLE_CHANCE=1` (2, 3 …) plays others, and a change to the check should pass several. `FIRST_BATTLE_BLIND=1` draws nothing, for a machine without a graphics chip.

 When something else on the machine takes the window's focus, the battle pauses as it should and he resumes it, at most three times; a pause for any other reason fails. Chrome's graphics process stops by itself on GitHub's virtual Macs in some runs. When that ends a battle, the check starts over once, in another battle, because it stops at the same moments of the same one; the report shows both tries. The `first-battle` artifact has a picture of every step.

It reads a few of the page's names: `#hero-deploy`, `.solo-door`, the mode, size and class tiles, `#solo-deploy`, `#artillery-banner` and its words, `.death-card`, the pause page's Class tab and `#primary`. Change one, or the default keys, and change the check in the same PR. A PR runs it only when it changes the check itself. To try a branch, run **Play everything** on it by hand with *newcomer* as the players, or `BROWSER_GPU=1 PLAY_BROWSER=chrome node tools/first-battle.mjs` on a build on a Mac. It doesn't judge how the game feels or how fast it draws.

## Speed against main

`tools/speed-compare.mjs` plays three battles (`npm run bench:room`'s) on the PR and on the main it goes into, both at once on the same runner, and compares the simulation's processor time and what each player downloads. It fails past +30% on one battle, +20% over all of them or +15% download, after measuring twice. The run page shows the numbers and which work grew. When a slowdown is worth it, put `slower on purpose: <reason>` on a line of its own in the PR's description and re-run the job. It covers the simulation, not drawing: that has a budget (below), and for frame times add the `gpu-profile` label. The `mac-gpu` label measures what each part of one held picture costs an Apple graphics chip, on a free GitHub Mac (`npm run gpu:frame-cost`; options on a `mac-gpu:` line in the description). Locally: `git worktree add ../base origin/main`, link its `node_modules`, `node tools/speed-compare.mjs ../base`.

## Drawing budget

Cody's Mac, the machine the game is tuned on, is held back by how many triangles a frame draws, and every new thing adds a few. So every battlefield has a limit in `tools/draw-budget.json`, and `tools/draw-budget.mjs` counts against it on every PR. The player stands at each flag with everyone on the battlefield round him and looks four ways, at High, with every shadow drawn afresh. The most triangles and the most draw calls in one of those views count. Nobody fights, so a change to the bots leaves the count alone, and nothing is really drawn, so the machine's speed changes nothing: two runs agree within 1%.

- **Over the limit?** The run page lists what the triangles go to. The usual ways to save: a plainer model from a distance, no shadow for small things (`src/detail-budget.ts`), fewer sides on round shapes (`src/engine/render/plain-cylinders.ts`). Then build and run `npm run check:drawing -- <map>` (`--groups` lists them any time).
- **Worth it all the same?** Raise the limit with `npm run check:drawing -- <map> --write` in the same PR and say why there. It sets 3% above what is drawn now.
- **Saved a lot?** Run the same `--write`, or later additions eat the saving. The run page names maps that are 15% under.
- **A new map** needs a limit: the same command.
- **Two PRs that each fit can go over together.** Then the next PR fails without being at fault: fix main first.

It doesn't see shell bursts, wrecks, the fallen, tanks on the move or what a pixel costs. For those, `npm run profile` on a real graphics chip.

## Scheduled checks

The nightly and weekly workflows gate nothing, so **Nightly failure issue** keeps one open issue listing the ones that fail now, and closes it when they all pass (`tools/nightly-issue.mjs`). A new scheduled workflow must be added to its list; `tools/nightly-issue.test.mjs` checks. **Windows playable check (nightly)** plays a battle in Windows' Chrome, Edge and Firefox, which take 4-8 minutes a match without a GPU; deploys run only their browser unit tests.

**Phone check** (`phone-check.yml`) plays the phone version (`?phone=1`, offered to phones below the warning to play on a computer) by touch in a Mac's Safari at a phone's size, and loads it in Safari on Apple's iPhone simulator, on PRs with the `phone` label or by hand: `tools/phone-check.mjs`, which also runs in Chromium with an iPhone's screen on any machine. The simulator's own graphics driver dies when a battle is played there (`SimMetalHost`, 2026-12-29), so it goes no further than the loaded battle. Safari on those Macs shows no canvas, any page's, so the Mac's run proves the controls and not the picture. A third job loads it in Android's own Chrome on Google's emulator, whose graphics driver dies or hangs in the same way. When either driver dies early, the check says so and keeps what had passed; any other end of the page fails it. A fourth job puts real fingers on the iPhone simulator (`tools/iphone-glass/`, an Xcode interface test) and fails when a touch lands beside what is drawn there; it touches a grid laid over the phone's first page, not a battle. None of it says how fast a phone is. By hand, with `memory` filled in (`["gallipoli 5 --safari"]`), it does one thing only: says every half minute of a battle how much memory the page holds in Safari and in what (`tools/iphone-memory.mjs`). iOS closes a page that holds too much, and the player is back at the website; which size is too much depends on the phone.

**Play everything (nightly)** (`play-through.yml`) plays every battlefield, mode and mission to its end on GitHub's Macs: alone (`tools/play-through.mjs`: script errors, frozen clocks, load time, memory kept from one battle to the next) and four online against a local Worker (`tools/play-together.mjs`: dropped connections, screens that disagree, rounds that never end). The battles come from the cards (`tools/play-list.mjs`), so a new one is played without being listed. Run it by hand on any branch with the battles to play, such as `zeppelin:mission,trenches`. Its run page has the numbers, its artifacts a picture a minute.

## Deploy now

To publish main at any time, open **Actions → Production deploy → Run workflow** on `main`. As it is, it runs every check. To skip some, tick **Deploy now** and the confirmation; without the confirmation such a run fails at once. Running a workflow needs write access to the repository.

| Ticked | Checks before it ships | Live after about |
| --- | --- | --- |
| Neither | Everything | 15 to 18 min |
| Deploy now | Game tests, the playable check, the first battle and the co-op rounds; none again if an earlier run passed them on the same source | 9 min, or 3 if reused |
| Deploy now + build only | The game compiles | 3 min |

Build only is for a live playtest: the first ones to play that build are the players. The two live site tests still run right after it and fail the run if the site is broken. The next scheduled deploy runs every check on it, so a mistake shows there too. To undo a bad one, revert its PR and deploy the same way.

## Reusing passed checks of the same source

When `checks-passed` passes in any run (PR, production or manual), it uploads `tested-tree-<tree SHA>` if the test shards ran and passed, `playable-tree-<tree SHA>` if the playable check, the first battle check and the co-op browser rounds did, and `rendered-tree-<tree SHA>` if every map render did. A PR's quick play check leaves no record, so a deploy never skips the full one because of it. A later run whose commit has the same git tree (the squash merge of a PR last tested on the current main, a re-run, a label change, a Deploy now of an already-tested main) skips those jobs, and with the tests the build job's checks of the source, and links the run it reused in its summary. A PR's build differs from production's only in its base path, co-op address and play counts, which the live tests cover. The build, the deploy and both live site tests always run. Records last 14 days. The lookup is `tools/prior-checks.mjs`, unit-tested in `tools/prior-checks.test.mjs`.

## Setup and safety

Secrets, variables and the one-time Cloudflare and GitHub setup are in [DEPLOY.md](DEPLOY.md), with recovery steps.

- The site is at `PAGES_SITE_URL` in `ci.yml` (`https://bellummagnum.com/`), served by the Worker in `worker/wrangler.jsonc`; the build base is `/`. `worker/_headers` lets browsers keep the hashed files in `assets/` for a year. It also holds the security policy, which blocks any script, connection or image it doesn't list; previews and browser checks on this machine send the same one (`tools/site-headers.mjs`). GitHub Pages (source: **GitHub Actions**) only serves the old address's forwarding page.
- Protect `main` with a ruleset that requires a PR and the `checks-passed` check.
- Deployment jobs run only for `main` in this repository and never for `pull_request`. Don't add `pull_request_target` triggers.
- Deploys take turns, but the live tests after them don't. A live test that fails because a newer run deployed meanwhile ends green with the notice "A newer deploy took over", and its run stamps no release. A run overtaken by a merge that changed `.github/workflows` stamps none either, because GitHub refuses that tag. The newer run's release covers both.
- Re-running only a failed `publish`, `live-check`, `live-coop` or `release` job retries it with the same build.
- Don't edit `pages-content` by hand. Each publication rewrites it.

## Game download limits

Every `vite build` (local and CI) prints the gzipped size of what a visit
downloads and fails past the limits in `tools/bundle-budget-plugin.ts`. Each
is a wait that a visitor would notice, not the size of the last build:

| Download | Limit | What it means |
| --- | ---: | --- |
| The website | 195 KB | one second on a slow phone connection (1.6 Mbit/s) |
| A battle, with the website and the workers it starts | 3052 KB | two and a half seconds on an ordinary phone connection (10 Mbit/s) |
| All that is fetched only when it is needed | 1221 KB | one second on the same |

Ordinary changes never come near them. Training, the co-op missions and the review hooks are in the
last group (`src/loads-later.test.ts` keeps them there). The build job's run
page shows the sizes and the biggest chunks. PlayCanvas and the physics engine are chunks
of their own, named by content, so after a deploy returning players fetch
only the game's own code again (assets are cached a year, `worker/_headers`).
A build that fails has made visitors wait: fetch the new code when it is
needed, or find what came in by mistake. Don't raise a limit to fit a build;
only a different idea of how long a visitor will wait changes it.
`BUNDLE_BUDGET=off` skips the check for a one-off build.
