# The bot brain

The bots are being rebuilt as a chain of command over a shared picture, one layer at a time, behind `BotSettings.brain` (`"legacy"` by default, `"hive"` for the new layers). This page says what has landed and how to look at it. How the bots are measured is in [BOT_SCORECARD.md](BOT_SCORECARD.md).

## What runs today

| Layer | File | State |
| --- | --- | --- |
| Scheduler and work count | `src/bot-scheduler.ts` | On for every bot. One place for the id stagger of periodic jobs, the every-other-tick thinking of big battles, and a count of each tick's bot work in units that are the same on every machine. |
| Shared picture | `src/hive-picture.ts` | Built for `brain: "hive"` only. |
| Commander and intent board | `src/hive-command.ts` | Plans for a `"hive"` side wherever squads are commanded: fields with three squads or more a side, more than one flag, and no trench fire steps. Not in capture the flag. |
| Morale | `src/hive-morale.ts` | On for `"hive"` bots outside capture the flag. Each soldier's nerve (1 steady to 0) drains when comrades fall within 15 m, when he is hit and while he is suppressed, and comes back once calm, faster beside his squad. Shaken (below 0.55): no sprinting, walking pace. Pinned (shaken and suppressed): stays down and shoots back. Broken (below 0.2): runs about 22 m back toward his own side for 12 s without firing, then rallies. Event `morale` marks each change. |
| Section leaders, soldier scoring | | Partly built (fix and flank, target choice). A `"hive"` soldier still decides by the legacy cascade in `src/simulation.ts`; only its squad's flag, reserve and massed assault come from the new commander. |

## Which maps play it

A map says which brain its soldiers start on with `botBrain` in its definition (`src/map.ts`); `botSettingsFor` reads it, so solo and co-op follow it alike, for both sides. The flag covers the mode the map is declared in: the domination and capture the flag layouts made from an attack map do not inherit it. Domination is flagged on the map's even layout where it has one (`verdunMap`, `trenchMap`, `villageMap`), otherwise with `modeBrain.domination` on the attack map. Capture the flag is always named with `modeBrain.ctf` on the battlefield's own map. Set today (2026-12-12; Cody's rule: a map and mode switch once its hitch rate under the new brain has been checked, and balance between the sides is tuned afterwards): the attacks on Verdun, Nimy, Gallipoli, the Spring Offensive and Ypres; domination on Verdun, Gallipoli, the Spring Offensive, Ypres and Nimy; capture the flag on Verdun, Nimy, the Spring Offensive, Ypres and the night raid (its stall ticks fell from 8 per ten minutes to 0 or 1 once all the searches of one decision shared a search floor); the night raid's attack; Lighthouse point; Fort Vaux and the Zeppelin (2026-12-13: no stall ticks in 12 seeds, hive beat legacy from Fort Vaux's red seat and both Zeppelin seats; both maps play every seed alike). Still on `"legacy"`: the Training Grounds. Flag a map only with its hitch rate under the new brain in hand (stall ticks per ten minutes, from the scorecard's brains bracket). `src/bot-brain-default.test.ts` lists the flagged maps so the change is always deliberate. A match can still choose for itself (`sideBrain`, or `brain` in the bot settings handed to `Game`), which is how the scorecard sets one brain against the other.

## The shared picture

Each side keeps one picture that all its soldiers report into:

- **Beliefs.** Where each enemy was last seen, heard or shot from, when, and by whom. Only what a soldier of the side could know: its own sighting, a sound in earshot, the direction a wound came from. A sighting counts in full for 3 s, fades, and is dropped at 20 s. A kill ends the belief.
- **Tactical map.** A 4 m grid of the play area with the side's own strength and the enemy's believed strength in each cell. An enemy not seen for a while is spread wider, since it may have moved.
- **Front.** The field is cut into 12 m lanes across the line between the two spawns. Each lane has the side's strength, the enemy's believed strength, and how far forward the side holds.

Nothing in it names a map. Fort Vaux and the Zeppelin have several floors and the picture is flat; their bracket showed the flat picture is good enough there, so they play the hive brain too.

Each side's map is redrawn once a second, the two sides half a second apart, and the cost is counted with the rest of the bots' work.

## The commander

Every two seconds each hive side plans as a whole, from what it believes:

1. **Hold what is threatened.** A flag of its own that is contested, slipping, or has enemies believed within 30 m gets the nearest squads, 1.2 soldiers for each enemy believed there.
2. **One main effort.** The flag that is cheapest to take: few believed defenders, a short approach, nobody's rather than the enemy's. It gets at least 8 soldiers, at least half of those free to attack, and 1.5 for each defender believed on it. It stays the main effort for 20 s whatever happens, and after that changes only for a flag that is clearly better, or when it falls.
3. **Pin the rest.** One squad to each other enemy flag, so its garrison stays put, while the main effort keeps its mass.
4. **A reserve.** With four squads or more, one waits at the side's own flag nearest the main effort.

The plan is the side's intent board (`picture.sides[team].board`): the main effort and one mission a squad (`assault`, `fix`, `hold` or `reserve`). The legacy commander it replaces sends each squad to whatever is cheapest for that squad alone.

Either side of a battle can run either brain (`sideBrain` in the Game options), which is how the two are compared:

```
npx esbuild tools/bot-scorecard.ts --bundle --platform=node --format=esm --outfile=/tmp/bot-scorecard.mjs
node /tmp/bot-scorecard.mjs <map> <mode> <seconds> <seed> --blue-brain hive --red-brain legacy
```

First comparison, Gallipoli attack and defend, 50 a side with tanks, seeds 1 to 6, each seed played three ways (2026-12-10):

| | Attackers won | Defenders won | Unfinished at 10 min |
| --- | --- | --- | --- |
| Legacy attacks legacy | 1 | 3 | 2 |
| Hive attacks legacy | 3 | 3 | 0 |
| Legacy attacks hive | 0 | 5 | 1 |

Six seeds is an early sign, not a result. On Verdun domination (two seeds) the commander made no difference to who won or by how much.

A side with nothing open to take (the defender of an attack while it holds every open flag) is not planned by the commander: its squads garrison the flags evenly, each staying on its own flag, by the squads' own rule in `src/squads.ts`. Moving squads between threatened flags plan by plan left them out of position, and that side lost far more often than legacy defenders.

An attacker that must take every open flag of a phase does not put everything on the main effort when the other flags lie more than `commandRules.broadFront` (40 m) from it: the squads the main effort does not need go at those, each to the nearest. On Spring Offensive, where a line's three flags stand some 50 m apart, taking them one at a time cost the attack its clock.

## What a level changes in the hive

A level (`recruit`, `regular`, `veteran`) sets how well a side's links work, on top of the reaction, aim, grenade, squad memory, overwatch and hearing it already set for the legacy brain. Aim moves least; the links are where a better side is smarter and not only deadlier.

| | Recruit | Regular | Veteran |
| --- | --- | --- | --- |
| A new report reaches the side's picture after (`linkDelayTicks`) | 3 s | 0.5 s | at once |
| The picture keeps an enemy nobody has seen since for (`pictureMemoryTicks`) | 10 s | 20 s | 30 s |
| Every drain on a soldier's nerve is multiplied by (`nerve`) | 1.15 | 1 | 0.75 |
| He spots an enemy out to this share of the map's reach (`sight`) | 0.8 | 1 | 1 |
| Half-angle of his forward view, in radians (`view`; legacy 1.1) | 0.9 | 1.1 | 1.3 |
| A shot draws his eye from outside that view within (`shotNotice`) | 30 m | 40 m | 50 m |
| How much a post's cover counts when he picks one (`coverSense`) | 0.6 | 1 | 1.3 |

Until a report arrives the commander and the tactical map do not count that enemy; the soldier who saw him fights him as before. An enemy the side already tracks is moved by each fresh sighting at once, so the delay is paid once per contact, not on every look. `npm run scorecard -- --ladder-brain hive` plays the level ladder with both sides on the hive brain (workflow input `ladder_brain: hive`).

## Looking at it

```
npm run picture -- <map> [seconds] [seed] [teamSize]
```

plays a seeded all-bot battle with the hive brain and prints each side's map (letters for its own ground, digits for the enemy's believed ground), how many living enemies it knows of and how far its beliefs are from the truth, the lanes, the commander's plan, and the bot work count.

In the browser, `?botdebug=1` (solo games only) adds a panel at the left: a north-up map framed on the fight, with every soldier in his side's colour, a line to the man he is shooting at, the post the focused bot is making for, a ring on pinned (orange) and broken (violet) men, and on each flag the hive missions on it (A assault, F fix, H hold, R reserve) and any storm's stage. Under it, the card of the bot nearest the point 20 m ahead of you: mode, target, post, squad mission and his last 12 decisions (`src/bot-debug.ts`). The same log headless:

```
npx esbuild tools/bot-decisions.ts --bundle --platform=node --format=esm --outfile=/tmp/bot-decisions.mjs
node /tmp/bot-decisions.mjs <map> <mode> <seconds> [seed] [--bots 3,40] [--every 30] [--level regular]
```
