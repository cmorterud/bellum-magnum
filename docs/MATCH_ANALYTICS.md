# Bot match analytics

A data-driven check on map design. It plays many seeded all-bot matches
headless, records where soldiers stand, fight and die, and turns that into a
report with heatmaps and balance tables.

Bots are a proxy. They show where a layout funnels soldiers, where fights
stall, which flags never change hands and which side a map favours. They do
not show what feels fun, and a bot quirk can look like a map problem, so
check a finding in a real match before redesigning around it.

## Running it

```sh
npm run analytics                                   # Spring Offensive, Ypres, Gallipoli; every mode; seeds 1-4
npm run analytics -- --maps trenches --modes default --seeds 1-8
npm run analytics -- --size 32 --jobs 2             # smaller rosters, fewer parallel matches
npm run analytics:report playtest-artifacts/match-analytics   # rebuild the page only
```

Results go to `playtest-artifacts/match-analytics/`: one
`<map>.<mode>.<seed>.json` per match, `report.html` and `summary.json`.
A match file already there is kept, so an interrupted batch resumes, and
deleting the folder starts over (do that after changing a map).

A match takes 1 to 8 minutes of CPU (Gallipoli and Ypres attack are the
slowest), so a full 3 map x 6 seed batch is about an hour on four cores.
The **Match analytics** GitHub workflow runs the same batch on demand, one job
per map, and attaches the report to the run.

To compare team sizes, give each size its own `--out`: file names don't carry
the size. From 48 a side bots think every other tick (`largeBattleTeamSize`),
so run one size with `--think 2` on the bundled tool as well, or a change
across that line mixes sharper bots with fewer men.

`tools/map-routes.ts` asks another question of one battle: from which side each
flag is come at (front, side or back), how far out the attack dies, how long a
flag stands, and how soon a man who comes back meets the enemy. Nearly every
man coming from the front, and a flag that stands for minutes, is a choke point
with no way round it. How to run it is at the top of the file.

## What is recorded (tools/match-analytics.ts)

- Positions of every living soldier once a second, on a 4 m grid, per side.
- Every death: where the victim fell, where the killer stood, cause.
- Per flag: seconds held by each side, seconds contested, each capture and
  neutralization with its time.
- Attack and defend: when each phase fell. CTF: takes, captures, and how far
  each side's carriers got toward their drop.
- Crowding (`crowd`, tools/match-crowding.ts), per side: men within 30 m of
  each flag being fought over, friends within 5 m, enemies within 80 m with a
  clear line, seconds from deploying to being felled, and how many bullets
  came from off the player's screen. `poolLeft` is the attack's reserve at the end.
- Every 10 s: soldiers alive, the front line (most advanced quarter of each
  side along the attack axis), flag owners and scores.
- A plan of the map (ground height at 2 m and solid boxes) to draw under the heatmaps.

## What the report shows (tools/match-report.mjs)

Per map and mode: win rate, match length, deaths a minute, first flag change,
longest stall with no flag changing hands, median kill range, dead ground (play
area nobody stood on); heatmaps of presence (blue, red, purple where they mix)
and deaths; the front line over time; flag hold bars; attack phase times; the
five deadliest 12 m squares; lane use across the middle of the map.

## Reading it

- **Balance**: win rate far from even across 6+ seeds. Single seeds are noisy.
- **Stalls**: a long longest-stall and a flat front line mean an objective is
  out of reach; the death heatmap shows where the attack dies.
- **Dead flags**: a flag held by one side all match (no changes, not
  contested) adds nothing to the fight.
- **Funnels**: one lane with most of the traffic and a kill zone at its end.
- **Dead ground**: large empty areas inside the play area are wasted map.
- **Spawn killing**: kill zones at or beside a spawn square.
