# Bot scorecard

The yardstick for bot AI work. It plays seeded, headless matches and reports
how each bot difficulty fights, whether a higher difficulty beats a lower one,
and how each difficulty deals with four scripted "players". Every change to
the bots is compared with the bots before it on the same seeds.

It was built first, before the bot AI revamp changed any behaviour, so the
numbers it gives for today's bots are the baseline.

## Running it

```sh
npm run scorecard                                    # Spring Offensive, Ypres, Gallipoli; own mode; seeds 1-6
npm run scorecard -- --maps trenches --seeds 1-8
npm run scorecard -- --modes default,domination,ctf  # every mode a map offers
npm run scorecard -- --size 24 --jobs 2              # smaller rosters, fewer parallel matches
npm run scorecard -- --all-pairs                     # also recruit against veteran
npm run scorecard -- --no-standins                   # the ladder only
npm run scorecard:report playtest-artifacts/bot-scorecard   # rebuild the summary only
```

Results go to `playtest-artifacts/bot-scorecard/`: one JSON file per match,
`summary.md` and `summary.json`. A match file already there is kept, so an
interrupted run resumes; delete the folder after changing the bots or a map.

One match alone, printed as JSON:

```sh
npx esbuild tools/bot-scorecard.ts --bundle --platform=node --format=esm --outfile=/tmp/bot-scorecard.mjs
node /tmp/bot-scorecard.mjs trenches default 600 1 --blue veteran --red regular
node /tmp/bot-scorecard.mjs spring-offensive default 300 1 --standin flanker --standin-team red
```

A full match takes one to several minutes of CPU, so the default run is a few
hours on four cores. The **Bot scorecard** GitHub workflow runs it on demand,
one job per map, and puts the summary on the run page.

## What a run plays

| Matches | Sides | Shows |
| --- | --- | --- |
| Each level against itself | recruit v recruit, regular v regular, veteran v veteran | How that level fights, and which side the map favours |
| The ladder | Each level against the next one down, with the sides taken both ways | Whether the higher level wins, and whether it needs straighter shooting to do it |
| Stand-in players | One scripted player among bots that are all one level | How that level deals with a rusher, a camper, a flanker and a marksman |

Attack and defend opens with a bombardment that the attackers wait out. The
measurements and the time limit start at zero hour.

## Comparing two builds

The old (legacy) bot brain was removed on 2026-12-13, and with it the bracket that set the two against each other. To judge a change, run the ladder on its branch and on main with the same inputs and compare the attackers' wins and the level marks. Results swing a great deal between seeds, so play 12 seeds or more.

## The numbers

Per side, from `src/bot-scorecard.ts`:

- **Aimed hits per aimed shot**: marksmanship. Of the rounds a bot fires with
  an enemy in sight as its target, the share that hit that man.
- **Aimed share of shots**: the rest of a side's fire goes at remembered or
  heard positions and seldom hits anyone. The share differs a lot between
  levels, which is why marksmanship is counted apart from all fire.
- **All hits per shot**: enemy soldiers struck by bullets, over all rounds
  fired, aimed or not.
- **Kill range**: median distance between killer and victim.
- **Flank or rear kills**: share of bullet kills that struck the victim from
  more than 60 degrees off the way he faced.
- **Squad spread**: mean distance of a squad's living members from its centre.
- **Stalled**: share of three-second checks in which a soldier with a route
  and no target moved less than half a metre. It counts deliberate waits as
  well as soldiers who are stuck, so read it against the same map and mode.
- **Mixed on flag**: share of samples with two or more of each side on one flag.

Per match: winner, scores, length, first capture, and the bots' cost per tick.

## The ladder's marks

The difficulty levels should mean something without making bots deadlier:

- a higher level wins 65 to 80% of finished matches against the level below;
- its aimed hits per aimed shot are at most 1.2 times the lower level's.

The second mark is the test of "smarter, not deadlier". A level that wins by
shooting straighter fails it. Only bots keep a target, so a stand-in's own
shots count as unaimed in his side's tally.

A match that reaches the time limit has no winner and is left out of the win
share. Maps lean to one side, so each pair is played with the sides both ways
and the level-against-itself rows show the lean.

## The stand-in players

`src/stand-in-players.ts` seats one scripted soldier in the player's own seat:

| Stand-in | Habit |
| --- | --- |
| Rusher | Runs straight for the nearest flag to take and never stops for cover |
| Camper | Walks to one of his side's flags, crouches and stays there for that life |
| Flanker | Swings out to one side of the field and comes in on the flag from the flank |
| Marksman | Lies down 50 m short of the flag under attack and shoots from there |

They share nothing with the bots' own decisions. Each routes with the map's
pathfinding, sees by the sight rules a bot has (view cone, line of sight,
smoke), reacts after 0.4 s, slows to shoot, and misses more when moving or on a
target he has only just seen. For each the summary gives time alive, kills,
how he died (bullet from the front, flank or rear, grenade, shell, and so on),
how often he died pinned, and time spent on a flag his side does not hold.

**They are not people.** Their limits are a judgement of an ordinary,
practised player and are not fitted to recorded play. Compare a stand-in's row
between bot versions or between levels; do not read it as what a real player
would score.

## What it does not measure yet

Deaths in the open, time spent exposed to known enemies, and how tightly a
wave arrives need data the bots do not have yet (an exposure map and a shared
plan). Those counters arrive with the parts of the revamp that add that data.

Bot matches show flow, balance and tactics. They do not show whether a fight
feels fair or fun; that still takes a person playing.

A manual run with `size` left blank plays each map at its own size. Until 2026-12-10 a blank size fell through to the pull request's 16 a side, so every workflow run before then (the baseline and the first hive brackets) measured 16-a-side battles.

The "each level against itself" table also gives the bot work peak, and stall ticks and busy ticks for each ten minutes of battle. A busy tick is one whose bot work reaches about a whole 33 ms tick (`botWorkRules.busy`, 3,300 units); a stall tick reaches two (`botWorkRules.stall`, 6,600 units), which is what a player feels as a hitch. Judge a stall fix on these rates over many seeds: the single worst tick of a match swings by thousands of units from one battle to the next.
