# The bot brain

The bots are a chain of command over a shared picture, built one layer at a time on top of the soldier cascade in `src/simulation.ts`. This page says what has landed and how to look at it. How the bots are measured is in [BOT_SCORECARD.md](BOT_SCORECARD.md).

## What runs today

| Layer | File | State |
| --- | --- | --- |
| Scheduler and work count | `src/ai/scheduler.ts` | On for every bot. One place for the id stagger of periodic jobs, the every-other-tick thinking of big battles, and a count of each tick's bot work in units that are the same on every machine. |
| Shared picture | `src/ai/picture.ts` | Built for both sides of every bot battle. |
| Commander and intent board | `src/ai/commander.ts` | Plans for each side wherever squads are commanded: fields with three squads or more a side, more than one flag, and no trench fire steps. Not in capture the flag. |
| Morale | `src/ai/morale.ts` | On for bots outside capture the flag. Each soldier's nerve (1 steady to 0) drains when comrades fall within 15 m, when he is hit and while he is suppressed, and comes back once calm, faster beside his squad. Shaken (below 0.55): no sprinting, walking pace. Pinned (shaken and suppressed): stays down and shoots back. Broken (below 0.2): runs about 22 m back toward his own side for 12 s without firing, then rallies. Event `morale` marks each change. |
| Section leaders, soldier scoring | | Partly built (fix and flank, target choice, committing to a firing post). Otherwise a soldier decides by the cascade in `src/simulation.ts`. |

## What a soldier never does

Small habits that keep a soldier from looking foolish. They wrap or interrupt the cascade in `src/bot-brain.ts`, on every map and both sides:

| Habit | File |
| --- | --- |
| Runs from a live grenade beside him, or lies flat with nowhere to go. He takes a moment, and some never notice, more of them on Easy. | `src/bot-grenade.ts` |
| Keeps the stance he has taken for about a second, unless he is hit, shelled or charging. | `src/bot-steady.ts` |
| Leaves the wounded, the sandbags and the shelter alone while an enemy he can see is within 11 m, and above Easy doesn't look away from one within 14 m. A man on his way to steal a flag runs on. | `src/bot-foe-at-hand.ts` |
| Holds his fire with a comrade or the player in the line, and steps aside for a clear one. | `src/bot-fire-lane.ts` |
| On his way to a post, fights an enemy close by instead of running past with his rifle down: within 12 m if he is out to take a flag, 7 m if he holds it. Farther than that and attacks stall. | `steeringRules` in `src/village-tactics.ts` |

`tools/bot-mistakes.ts` counts the opposite in a headless battle: men who stare at an enemy, stay by a grenade, reload in the open, press at a wall, walk to and fro or bob up and down, for each hour a soldier lives. Compare two builds on the same maps and seeds, and add `--trace <mistake>` to see each one.

## Which maps play it

Every battlefield and mode, for both sides, solo and co-op. The maps moved over one at a time from 2026-12-11, each once its hitch rate (stall ticks per ten minutes) had been checked against the old priority-cascade brain; the Training Grounds went last, and the old brain and its switch (`BotSettings.brain`, the maps' `botBrain` and `modeBrain`, the scorecard's hive-against-legacy bracket) were removed on 2026-12-13.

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

The plan is the side's intent board (`picture.sides[team].board`): the main effort and one mission a squad (`assault`, `fix`, `hold` or `reserve`). The older commander (`commandTeam` in `src/squads.ts`, still used in capture the flag and by a side with nothing to take) sends each squad to whatever is cheapest for that squad alone.

First comparison against the old brain, Gallipoli attack and defend, 50 a side with tanks, seeds 1 to 6, each seed played three ways (2026-12-10):

| | Attackers won | Defenders won | Unfinished at 10 min |
| --- | --- | --- | --- |
| Legacy attacks legacy | 1 | 3 | 2 |
| Hive attacks legacy | 3 | 3 | 0 |
| Legacy attacks hive | 0 | 5 | 1 |

Six seeds is an early sign, not a result. On Verdun domination (two seeds) the commander made no difference to who won or by how much.

A side with nothing open to take (the defender of an attack while it holds every open flag) is not planned by the commander: its squads garrison the flags evenly, each staying on its own flag, by the squads' own rule in `src/squads.ts`. Moving squads between threatened flags plan by plan left them out of position, and that side lost far more often than the old brain's defenders.

An attacker that must take every open flag of a phase does not put everything on the main effort when the other flags lie more than `commandRules.broadFront` (40 m) from it: the squads the main effort does not need go at those, each to the nearest. On Spring Offensive, where a line's three flags stand some 50 m apart, taking them one at a time cost the attack its clock.

Where each lane of an attack advances on its own (`src/offensive-lanes.ts`), the defending commander does not mass its men on one flag to keep: losing any one flag opens only the next in that lane, so it holds every open flag and goes for one it may still win back.

On a map with covered ways (`MapDefinition.coveredWays`), one squad in four of an offensive's attackers, or as many as its plan says (`OffensivePlan.goRound`: one in two on Spring Offensive, one in three on Ypres, Verdun and Gallipoli, all three in Fort Vaux), goes round whole: into the way where it is nearest, along it past the flag, and out at the defenders' side or rear. The first to reach the end of it waits up to 12 seconds for three in five of the squad, and they come out together. On the way they fight only what is within 14 m, and coming out they run for the flag the same way for up to 15 seconds, so they meet its defenders from behind and not the reserves coming up. Who falls on the way sets out along it again. A way whose points have heights goes up and down stairs, and a man on another floor than the next point has not reached it. A phase with `roundAfter` is rushed first: nobody goes round until it has stood that many seconds. A way more than 1.8 times the straight walk (and 30 m) is left alone (`coveredRules` in `src/ai/section.ts`).

Where an offensive has `waves` set (`OffensivePlan.waves`: Verdun, Gallipoli, Ypres and Mons), its attackers go over together instead of coming on one by one as they return (`src/ai/wave.ts`). At the end of each plan the commander gathers every man farther from the main effort's flag than a line 38 to 58 m short of it, on the nearest ground the flag can't see. They wait there, low, in three ranks. When two in five of the side's living men are on the line, or the first has waited 22 seconds and at least six are there, the whistles blow (event `wave`) and the line runs for the flag, fighting only what is within 9 m until it is 15 m from it. Machine guns, squads in a covered way, men in a player's section men with no route to the flag and men already near it are left out, and no wave forms while a storm gathers. On Verdun at 40 a side, 15 or more men running together went from about once in three minutes to more than once a minute, and Germany won 12 of 36 bot matches: 3 at recruit, 5 at regular and 4 at veteran, against 12, 3 and 5 before (seeds 1 to 12, 2026-12-24).

From the line a man goes for the flag itself for 45 seconds (`cameToTake`), not to a post round it. Waves and storms form up where neither the flag nor the ground 10 m in front of it, where its defenders lie, can see them (`seenByDefence`).

A full line goes in under its own shells (`src/ai/guns.ts`). When the side's guns are ready within 6 seconds, one man of the line calls them onto the defenders in front of the flag: by sight if anyone has it, and a second later off the map, with the wider circle a player's map call has. The line sets off early enough to be on the defenders as the last shell lands (`followTicks`); called shells don't hurt the caller's side, and men under them stay down for 4 seconds after. A player's own strike on the flag serves the same way. A wave whose guns aren't ready goes at once. A storm does the same in its `prepare` stage. Before 2026-12-25 only a man with sight of the flag could call, and a line that had formed up out of sight had nobody who could.

Every third wave is a big push (`waveRules.big`). The side saves its men a little longer, until three in five of its living men are on the line or 26 seconds have gone by with at least 12 there, and some of them throw smoke, which gets 4 seconds to spread. With men already on the flag it goes like any other wave. The first version pulled men back out of the fight and kept the guns for the push, and Germany's attack on Verdun stopped while it gathered.

Where an offensive has `lull` set (`OffensivePlan.lull`), a fallen flag is followed by 18 seconds of quiet (`src/lull.ts`), and the waves use it. Each open flag gets a line of its own beside the others (`Waves.beside`), it forms however few are ready at first, and nobody leaves it before the quiet ends. The guns are called in its last 7 seconds, and the whistle sends whoever is there; a line still short of men waits up to 8 seconds more. `lullCommand` has the last word on every bot's command meanwhile: no shot that nobody provoked, and no nearer than 36 m to a flag the enemy holds. There is no creeping barrage onto the next line then, because it held the attack back while it crept: a short bombardment of the next flags ends with the quiet instead.

Where an offensive has `stand` set (`OffensivePlan.stand`: Verdun, Gallipoli and Ypres), its defenders meet waves with a line of their own (`src/ai/stand.ts`, `src/bot-stand.ts`). Each flag the side holds gets one line, 5 to 15 m in front of it on the enemy's side, every place the best cover there that sees the ground ahead. The flag's own men fill it from the middle, machine guns take the ends, and one in five is held back by the flag. Squads are not moved between flags for it. A whistle within 85 m has the line stand to: every man gets up to his cover and holds his fire until an enemy is within 27 m of one of them, or he is shot at, and then the whole line fires. With the enemy on the flag, the men held back and the three nearest go in; once it is lost the line is over.

On Ypres a line was too strong until the ground behind it changed: Britain won 1 of 24 bot matches at best, with a line of any length, with shells for more of the waves, or with an elastic defence. The one ramp out of the trench toward Borry Farm came up against its pillbox, so the way there was four times the straight distance, and the Germans came back close behind each flag. With the trench wall broken down there and the Germans back farther off to one side, Britain won 12 of 24 (2026-12-25). A line is only as strong as the way back to it is short: look there first.

A man with a place to keep, in a flag's line or in a wave or storm still forming, doesn't run from shells once he is within 14 m of it: he goes on to it, lies low there, and shoots only at an enemy within 14 m, until 4 seconds after the last burst near him. A man still on his way takes shelter as before, so shells behind a line hold up the men who come to fill it. A man who has gone over runs on through them. This is what lets the guns open the way: a line that lies low isn't shooting.

Attackers' wins in bot matches at 40 a side, equal levels, everyone back after 5 seconds, with waves that go in under their shells (2026-12-25): Verdun 14 of 24, Gallipoli 13 of 21, Mons 11 of 24, Ypres 12 of 24. Ypres was still two straight lines then.

A player's whistle calls on the same brain: `answerCall` (`src/ai/call.ts`) picks the men the side can spare, and `sendCalled` keeps them on the flag they were taken to. `src/muster.ts` forms them up.

Where an offensive has `ambush` set, one defender in three of a lane whose flag has just fallen leaves the squad's orders for a while and waits by the way to the next flag (`src/ambush.ts`).

## What a level changes in the hive

A level (`recruit`, `regular`, `veteran`) sets how well a side's links work, on top of the reaction, aim, grenade, squad memory, overwatch and hearing it already set. Aim moves least; the links are where a better side is smarter and not only deadlier.

| | Recruit | Regular | Veteran |
| --- | --- | --- | --- |
| A new report reaches the side's picture after (`linkDelayTicks`) | 3 s | 0.5 s | at once |
| The picture keeps an enemy nobody has seen since for (`pictureMemoryTicks`) | 10 s | 20 s | 30 s |
| Every drain on a soldier's nerve is multiplied by (`nerve`) | 1.15 | 1 | 0.75 |
| He spots an enemy out to this share of the map's reach (`sight`) | 0.8 | 1 | 1 |
| Half-angle of his forward view, in radians (`view`) | 0.9 | 1.1 | 1.3 |
| A shot draws his eye from outside that view within (`shotNotice`) | 30 m | 40 m | 50 m |
| How much a post's cover counts when he picks one (`coverSense`) | 0.6 | 1 | 1.3 |

Until a report arrives the commander and the tactical map do not count that enemy; the soldier who saw him fights him as before. An enemy the side already tracks is moved by each fresh sighting at once, so the delay is paid once per contact, not on every look.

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
