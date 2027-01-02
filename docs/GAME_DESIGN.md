# Bellum Magnum: the game design document

This document explains the whole game in plain English: every mechanic, and the idea behind every algorithm. Somebody who has never seen the code should be able to build the same game from it.

**How to read it.** Chapters 1 and 2 are the whole game in a few minutes. After that each chapter stands alone. Its first half says what the rules are. Its second half, the sections called **step by step**, follows each mechanic from the first key press or the first tick to the last thing that happens, with real numbers. The list [below](#everything-that-is-followed-step-by-step) names them all. To rebuild the game, read chapter 3 next and then chapter 24, which gives an order to work in.

**What it is not.** It doesn't explain the code line by line. Each chapter ends with the files where its subject lives, and [ARCHITECTURE.md](../ARCHITECTURE.md) says how they fit together. Where this document and the code disagree, the code is right and this document needs mending.

**Keeping it true.** A change to a mechanic, or to a number given here, changes this document in the same pull request. Numbers were last checked against the code on 2 January 2027.

**Conventions**

- Distances are metres, times are seconds unless it says ticks. There are 30 ticks in a second.
- `x` runs from blue's end to red's, `z` across the field, `y` up.
- On screen, **blue** is always the player's own side and **red** the enemy. Underneath, each map has one army that is always called blue and starts at negative `x`; if a player joins the other, only the colours he sees are swapped. Tables of places and attackers use the map's own names. Chapter 12 says which army is which.
- "He" is any soldier or player.
- "Use" is the key that does whatever can be done where he stands.
- Boxes in this typeface are outlines of algorithms, not real code.

## Contents

**The game**

- [1\. The game in two pages](#1-the-game-in-two-pages)
- [2\. The shape of a battle](#2-the-shape-of-a-battle)

**The world and the soldier**

- [3\. The simulated world and its clock](#3-the-simulated-world-and-its-clock)
- [4\. Moving](#4-moving)
- [5\. Gunfire](#5-gunfire)
- [6\. Close combat](#6-close-combat)
- [7\. Grenades and explosions](#7-grenades-and-explosions)
- [8\. Artillery, gas and everything that falls from the sky](#8-artillery-gas-and-everything-that-falls-from-the-sky)
- [9\. Wounds, death and coming back](#9-wounds-death-and-coming-back)
- [10\. Classes and what they carry](#10-classes-and-what-they-carry)

**The battle**

- [11\. The modes](#11-the-modes)
- [12\. The battlefields](#12-the-battlefields)
- [13\. A world that breaks](#13-a-world-that-breaks)
- [14\. Vehicles and mounted guns](#14-vehicles-and-mounted-guns)
- [15\. Bots](#15-bots)
- [16\. What only a player gets](#16-what-only-a-player-gets)
- [17\. Missions](#17-missions)
- [18\. The Training Grounds](#18-the-training-grounds)

**Around the battle**

- [19\. What the player sees and hears](#19-what-the-player-sees-and-hears)
- [20\. Playing together](#20-playing-together)
- [21\. Progress from battle to battle](#21-progress-from-battle-to-battle)
- [22\. The way in: website, loading, phones and weak computers](#22-the-way-in-website-loading-phones-and-weak-computers)
- [23\. How it is put together, and its budgets](#23-how-it-is-put-together-and-its-budgets)
- [24\. If you were to build it again](#24-if-you-were-to-build-it-again)

**Tables**

- [Appendix A. Every weapon](#appendix-a-every-weapon)
- [Appendix B. Flags, clocks and places](#appendix-b-flags-clocks-and-places)
- [Appendix C. Controls](#appendix-c-controls)
- [Appendix D. Words used here](#appendix-d-words-used-here)

### Everything that is followed step by step

| Chapter | |
| --- | --- |
| 3. The simulated world and its clock | [how a battle starts](#39-step-by-step-how-a-battle-starts), [one second of the clock](#310-step-by-step-one-second-of-the-clock) |
| 4. Moving | [from a key to a footstep](#48-step-by-step-from-a-key-to-a-footstep), [the jump key](#49-step-by-step-the-jump-key), [slide and dive](#410-step-by-step-slide-and-dive), [over the edge of the map](#411-step-by-step-over-the-edge-of-the-map) |
| 5. Gunfire | [from the trigger to the wound](#59-step-by-step-from-the-trigger-to-the-wound), [a reload and a change of weapon](#510-step-by-step-a-reload-and-a-change-of-weapon), [a machine gun pins a squad](#511-step-by-step-a-machine-gun-pins-a-squad) |
| 6. Close combat | [one thrust](#66-step-by-step-one-thrust), [one charge](#67-step-by-step-one-charge), [the whistle](#68-step-by-step-the-whistle) |
| 7. Grenades and explosions | [one grenade](#76-step-by-step-one-grenade), [what a shell does to a man it misses](#77-step-by-step-what-a-shell-does-to-a-man-it-misses), [how smoke hides a man](#78-step-by-step-how-smoke-hides-a-man) |
| 8. Artillery, gas and everything that falls from the sky | [from the click to the crater: an artillery strike](#82-from-the-click-to-the-crater), [gas](#89-step-by-step-gas), [the opening bombardment and the creep](#810-step-by-step-the-opening-bombardment-and-the-creep), [one mortar bomb](#811-step-by-step-one-mortar-bomb), [a flare, and being seen in the dark](#812-step-by-step-a-flare-and-being-seen-in-the-dark) |
| 9. Wounds, death and coming back | [from the wound to the fight again](#96-step-by-step-from-the-wound-to-the-fight-again), [getting health back](#97-step-by-step-getting-health-back) |
| 10. Classes and what they carry | [sandbags and wire](#108-step-by-step-sandbags-and-wire), [resupply](#109-step-by-step-resupply), [a spy's life](#1010-step-by-step-a-spys-life), [the flamethrower](#1011-step-by-step-the-flamethrower), [a weapon changes hands](#1012-step-by-step-a-weapon-changes-hands), [a sniper's shot](#1013-step-by-step-a-snipers-shot), [the periscope rifle](#1014-step-by-step-the-periscope-rifle) |
| 11. The modes | [one flag, one tick](#1112-step-by-step-one-flag-one-tick), [the order things are settled in](#1113-step-by-step-the-order-things-are-settled-in), [the final phase](#1114-step-by-step-the-final-phase), [a phase falls](#1115-step-by-step-a-phase-falls), [one lane](#1116-step-by-step-one-lane), [the three jobs](#1117-step-by-step-the-three-jobs), [one flag carried home](#1118-step-by-step-one-flag-carried-home), [a round of Changing Orders](#1119-step-by-step-a-round-of-changing-orders), [the last twelve seconds](#1120-step-by-step-the-last-twelve-seconds) |
| 12. The battlefields | [a great moment](#128-step-by-step-a-great-moment), [Railhead's wagons](#129-step-by-step-railheads-wagons), [a timber slide](#1210-step-by-step-a-timber-slide), [dark and cloud and fog](#1211-step-by-step-dark-and-cloud-and-fog), [a sandbag wall in the fort](#1212-step-by-step-a-sandbag-wall-in-the-fort), [the airship's three events](#1213-step-by-step-the-airships-three-events), [news of a crater at night](#1214-step-by-step-news-of-a-crater-at-night), [water and mud at Ypres](#1215-step-by-step-water-and-mud-at-ypres), [the swing bridge at Mons](#1216-step-by-step-the-swing-bridge-at-mons) |
| 13. A world that breaks | [a shell breaks a street](#136-step-by-step-a-shell-breaks-a-street), [a house comes down](#137-step-by-step-a-house-comes-down), [a crater](#138-step-by-step-a-crater), [a fire](#139-step-by-step-a-fire) |
| 14. Vehicles and mounted guns | [driving a tank for one tick](#146-step-by-step-driving-a-tank-for-one-tick), [a tank fires](#147-step-by-step-a-tank-fires), [killing a tank](#148-step-by-step-killing-a-tank), [a bot takes a tank to a flag](#149-step-by-step-a-bot-takes-a-tank-to-a-flag), [a car for one tick](#1410-step-by-step-a-car-for-one-tick), [a field gun's round](#1411-step-by-step-a-field-guns-round), [setting up a machine gun](#1412-step-by-step-setting-up-a-machine-gun) |
| 15. Bots | [from "somebody is there" to a shot](#1516-step-by-step-from-somebody-is-there-to-a-shot), [half a squad moves, half fires](#1517-step-by-step-half-a-squad-moves-half-fires), [choosing where to stand](#1518-step-by-step-choosing-where-to-stand), [a route](#1519-step-by-step-a-route), [what the side knows](#1520-step-by-step-what-the-side-knows), [one plan of the commander](#1521-step-by-step-one-plan-of-the-commander), [a wave](#1522-step-by-step-a-wave), [a man's nerve through a bad minute](#1523-step-by-step-a-mans-nerve-through-a-bad-minute), [one tick's thinking](#1524-step-by-step-one-ticks-thinking) |
| 16. What only a player gets | [one order to the section](#167-step-by-step-one-order-to-the-section), [score, and what it buys](#168-step-by-step-score-and-what-it-buys), [a man in steel plate](#169-step-by-step-a-man-in-steel-plate), [a squad job](#1610-step-by-step-a-squad-job), [pointing at something](#1611-step-by-step-pointing-at-something) |
| 17. Missions | [the director](#177-step-by-step-the-director), [how a guard notices somebody (Lights Out)](#178-step-by-step-how-a-guard-notices-somebody-lights-out), [the airship, from the wing to the fall](#179-step-by-step-the-airship-from-the-wing-to-the-fall), [the church in the fog (Eye in the Sky)](#1710-step-by-step-the-church-in-the-fog-eye-in-the-sky), [a horse, and the charge (The Last Charge)](#1711-step-by-step-a-horse-and-the-charge-the-last-charge), [flying, and a fight in the air (Dawn Patrol)](#1712-step-by-step-flying-and-a-fight-in-the-air-dawn-patrol) |
| [18. The Training Grounds](#18-the-training-grounds) | one lesson of basic training, a run through the shoot house |
| 19. What the player sees and hears | [one picture](#1910-step-by-step-one-picture), [what the player feels of one hit](#1911-step-by-step-what-the-player-feels-of-one-hit), [which sound is heard](#1912-step-by-step-which-sound-is-heard), [the killcam](#1913-step-by-step-the-killcam) |
| 20. Playing together | [from "Play online" to a soldier](#209-step-by-step-from-play-online-to-a-soldier), [one key press](#2010-step-by-step-one-key-press), [one shot, judged fairly](#2011-step-by-step-one-shot-judged-fairly), [what is sent to whom](#2012-step-by-step-what-is-sent-to-whom), [when the news is late](#2013-step-by-step-when-the-news-is-late), [catching a cheat, and a vote](#2014-step-by-step-catching-a-cheat-and-a-vote) |
| 21. Progress from battle to battle | [from a kill to a new fitting](#214-step-by-step-from-a-kill-to-a-new-fitting), [the end of a battle](#215-step-by-step-the-end-of-a-battle) |
| 22. The way in: website, loading, phones and weak computers | [Auto move on a phone](#227-step-by-step-auto-move-on-a-phone) |

## 1. The game in two pages

Bellum Magnum is a First World War shooter that runs in a browser tab. A player opens a web page, presses **Play**, and is standing in a trench with a rifle a few seconds later. There is no installer and no account.

Two sides, always called **blue** and **red**, fight over a battlefield. Blue is always the side the player is on, whichever army that is, and red is always the enemy. Most soldiers are computer controlled ("bots"); any of them can be a real person instead, alone against bots, with friends, or in a public battle.

**What a player does.** He picks a class (Rifleman, Assault, Sniper, Gunner, Medic, Engineer or Spy), fights in first person, dies often, and is back in the fight five seconds later. He wins by taking ground: standing at flags, carrying flags home, or pushing an attack through a line of trenches. Kills matter because they make room to do that.

**What makes it this game and not another shooter.** These are the ideas the rest of the document serves. When a rule below seems odd, it is usually because of one of them.

1. **A battle, not a duel.** Up to 64 soldiers a side fight at once. Bots attack in waves, hold lines, man guns, run for cover and carry the wounded, so one player feels like one man in something much larger.
2. **The ground changes.** Shells dig real craters, trenches fall in, walls and trees come down. Cover that was there at the start may be gone at the end, and a crater is cover that was not.
3. **Infantry first.** Artillery opens the way, tanks and machine guns hold men down, but a flag falls only to men standing at it.
4. **One great moment to a big map.** A mine goes up, a church tower falls, a bridge drops into its canal. A soldier brings it about, everybody sees it, and the map plays differently afterwards.
5. **Short deaths, short waits.** Everybody comes back after 5 seconds, always. A battle is balanced by *where* each side comes back, never by longer waits.
6. **It must run on an ordinary laptop.** Every feature is paid for out of fixed budgets for download, drawing and work per tick. A freeze is the worst fault the game can have.

**What the game never does.** These are settled decisions.

- No battle royale: no shrinking zones, no storms.
- No computer-made voices. Soldiers grunt, whistle and cry out without words.
- No birds, seen or heard. Aircraft and rats stay.
- No realistic faces, and no stencil lettering. Lettering looks like the capitals on a war memorial.
- No rewards bought with score except one: a turn at an aeroplane's gun (chapter 16).
- No menu of artillery shells beyond high explosive, smoke and gas.
- Fun and immersion come before strict history, but history is the first place to look for an idea.

### The ways to play

| Way to play | What it is | Chapter |
| --- | --- | --- |
| Domination | Both sides fight for all the flags at once; holding flags scores | 11 |
| Attack and defend | One side attacks a line of flags in phases, or in lanes that advance apart | 11 |
| Capture the flag | Each side steals the other's flags and carries them home | 11 |
| Changing Orders | One match, several objectives one after another: hold, raid a gun, defend | 11 |
| Last Trench (on trial, behind a link) | A player and twenty bots hold Ypres by night against a horde of the dead; the score is the time held | 11 |
| Missions | Five scripted battles for one to four players | 17 |
| Training Grounds | Basic training, ten exercises and a timed run through a shoot house | 18 |

Each can be played alone, with friends by invitation, or (the battles) against strangers in public.

### The maps

Railhead, Sawmill Valley, Fort Vaux, St Eloi Craters, Zeppelin, Ypres, Verdun, Spring Offensive, Gallipoli and Mons, a small cut of Verdun for phones, the ground of Beersheba for the cavalry mission, and the Training Grounds. Chapter 12 describes each.

## 2. The shape of a battle

From pressing **Play** to the next battle, a player goes through these steps.

```text
website -> choose battle (or take the one offered) -> match intro -> stand to
   -> [ fight -> die -> killcam -> choose spawn and class -> come back ] repeated
   -> final phase -> battle ends on the field (12 s) -> results -> next battle
```

1. **The website** shows a picture of a battlefield and a large Play button. While the visitor reads, the battle behind that button is already being built out of sight, so that Play opens it at once (chapter 22).
2. **The match intro** flies the camera over the battlefield, past every objective, to the player's own eyes. It keeps its full length on purpose: it is how a player learns where the flags are. Guns of both sides shell each other's lines beneath it, far from anybody.
3. **Stand to.** Nobody can shoot or leave until a short count ends. In attack and defend the count is the attacker's opening bombardment, and it ends with whistles along the whole line.
4. **The fight.** One side's men die and come back, flags change hands, and the map's great moment comes when somebody brings it about.
5. **Death.** The screen shows who killed him and a two-second replay from behind the killer, while he may change class and choose where to come back. After 5 seconds he is back.
6. **The final phase.** With two minutes left, or when a side nears the score limit, reinforcements become limited (chapter 11). The last minutes matter more than the first.
7. **The end** is played on the field: for twelve seconds the losers give up and the winners cheer around the player, then the results come up with **Next battle** and **Invite a friend**.

Every battle takes **8 to 10 minutes**, in every mode and on every map.

## 3. The simulated world and its clock

This chapter is the foundation. Everything later is a rule that runs inside this machine.

### 3.1 One simulation, no picture

The battle is a plain program object, `Game`. It holds a list of soldiers, flags, rounds in the air, shells, tanks, craters and so on, and it has one main operation: *advance by one tick*. It knows nothing about a screen, a browser or a network.

That separation is the most important decision in the codebase. The same object is run by:

- a background worker in the browser, when somebody plays alone;
- a server, when several people play together;
- the tests and the balance tools, which play hundreds of battles with nobody watching.

The picture, the sound and the menus only ever *read* it. What a player does reaches it as a **command**.

### 3.2 Deterministic

The same starting number (the *seed*) and the same commands always give the same battle, to the last bullet. All luck in the rules comes from one small generator:

```text
seed   = (seed * 1664525 + 1013904223) mod 2^32
random = seed / 2^32
```

Anything that must not disturb a battle (where a stray shell falls, how a dropped rifle tumbles) draws from a stream of its own, or is computed from a soldier's number and the tick. The code never reads the clock on the wall.

### 3.3 The clock

- The battle has **30 ticks a second**. Every duration in this document is a number of ticks underneath: "5 seconds" is 150 ticks.
- Players on foot, their rounds and their grenades move in **half ticks**, 60 a second, because aiming and walking at 30 felt coarse. Everything else moves on whole ticks.
- The page draws as often as the screen allows, and blends between the last two steps.

On a half tick, a player can look, aim, walk, fire and reload. Actions that change the world for others (throwing, using something, a bayonet) are remembered as *pressed* and carried out on the next whole tick. One consequence for anybody who writes rules: a player's shot can fall between two whole ticks, so a rule must never ask "did he fire on exactly this tick?".

The half tick is also where the bots' thinking is done ahead of time. If all the decisions were made in the whole tick, that tick would be slow and the next would be idle.

### 3.4 Space

- Distances are metres. `x` runs from blue's end (negative) to red's end (positive), `z` across the field, `y` is up.
- A soldier's **yaw** is 0 when he looks along −z and grows clockwise. His forward direction is `(sin yaw, -cos yaw)`. Blue starts facing +x, red facing −x.
- His **pitch** is held within about 63° up or down (1.1 radians).

### 3.5 What the world is made of

| Thing | How it is kept |
| --- | --- |
| The ground | A height for every point: the map's hills, minus its trenches, minus craters, plus thrown-up earth |
| Solid things | Upright boxes (walls, sandbags, crates, tree trunks, floors). A house is a few hundred of them |
| Wire, water, mud, smoke, gas | Areas that change how a man moves, sees or lives |
| Soldiers | A position, a velocity and a few spheres for hits (chapter 5) |

Boxes that never move are sorted into a grid of squares, so that "what is near this point" and "does this line hit anything" look at a few boxes and not at thousands. One function answers the question everything depends on: **a ray from A to B, how far does it get?** Bullets, sight, blast, the camera and falling shells all use it.

### 3.6 The soldier and the command

A **soldier** is a flat record: where he is, how fast he moves, which way he looks, his health, stance, weapon, rounds, class, what he is doing with his hands and until when. Most actions are stored as "until tick N", which makes them cheap to check and easy to send.

A **command** is what somebody wants this tick: walk direction, look direction, and a set of yes/no wishes (fire, aim, sprint, crouch, jump, throw, reload, use, strike…). Players and bots produce exactly the same command. The simulation cannot tell them apart when it carries one out, so a bot can never do what a player could not.

### 3.7 Events

Anything worth telling (a shot, a hit, a death, a flag taken, a wall falling) is announced as an **event** in the tick it happens. Sounds, effects, the news lines, bots' ears, the record of a career and the replay after death are all listeners. Rules never call the sound or the screen directly.

### 3.8 One whole tick, in order

The order matters: a bomb that goes off before or after men move changes who lives. In outline:

```text
advance one tick:
  1. listeners read last tick's events (bots' ears, morale, score streak)
  2. the ground and things settle: craters, falling walls, fires, bridges, trains, airship
  3. guns, mortars, tanks and motorcycles move
  4. plans are made: the side's map of the enemy, squads, charges, a player's section
  5. for every soldier (order flips each tick, so neither side always goes first):
       if dead and due: bring him back
       get his command: from his player, his script, or his bot's brain
       take away what he can't do now (mask on: no aiming; swimming: no weapon...)
       carry it out: use -> switch weapon -> reload -> look -> throw -> move -> start a blow
  6. wounded, stretchers, aid posts, ammunition boxes
  7. bayonets and kicks land; weapons fire; rounds and grenades fly and burst
  8. boundary, gas, artillery, flares, the map's great moment
  9. flags are captured, scores are added
 10. has anybody won?
```

In battles of 48 a side or more, each bot decides on every second tick and repeats his last command in between. Nobody can see it, and it halves the largest cost in the game.

### 3.9 Step by step: how a battle starts

**A. Somebody plays alone.** The same battle is made twice, from the same choices and the same seed: once on the page, to be drawn, and once in a background worker, to be fought.

1. **Gather the choices.** Map, mode, side, number of men, how good the bots are, tanks or not, rain or not, his class and its options. A newcomer's first battles add "greener enemy" and "no gas yet" (chapter 22). The mode gives the length. The seed of an ordinary battle is always the same number (12345); a mission draws a new one, so that its guards differ each time.
2. **Lay out the field.** The map's own data is copied, because a battle will dig holes in it. Its boxes are sorted into the grid of squares. Flags that a side holds at the start are given to it.
3. **Set the clocks.** If the attack opens with a bombardment, the battle clock and both sides' first artillery call count from the whistle. If not, everybody stands to for as long as the match intro takes, and every clock is moved back by that much.
4. **Make the men.** For each number from 0 up to the size of both sides:

   ```text
   side   = the player's side is filled first, then the other
   place  = his number within his side
   class  = the player's choice, or for a bot, what the side's list gives that place
            (most are riflemen; a few gunners, medics, snipers, engineers)
   then   = the same "come back" routine that runs after a death (chapter 9)
   ```

   Using that one routine for the start as well as for every return means a man can never begin a life in a state the rest of the game does not expect.
5. **Make the plans.** The two commanders, each side's empty picture of the enemy, the count of reinforcements, the map's great moment, its jobs at flags, its telephones and aid posts. The opening shelling is worked out as a list of places and times.
6. **Do it again in the worker.** The page sends it the choices and the seed, and nothing else. The worker lays out the same field, prepares the network of routes for the bots, and sends back its first state. From then on the page's own copy only follows: it takes what the worker says and draws it.
7. **Draw it once, unseen,** from where the player will stand, so that the graphics card has met everything before he sees it.
8. **Play is pressed.** If he changed nothing, the battle that is waiting is used at once. If he did, it is made anew behind a loading picture. The title shows for 3.2 seconds, the camera flies past the flags for 7 to 14 seconds (2.8 seconds for each of up to five stops), and drops into his eyes in 3 seconds. After three battles on a map he gets a short version without the flight. Until it ends he can look about but not act.

If the worker can't start, or stops, the battle is made again and run on the page itself: slower, but playable. Training always runs on the page.

**B. Once it runs.** The worker steps the battle 30 times a second by its own clock. Sixty times a second the page sends it one input: where he walks, where he looks, which keys he pressed. The worker never runs more than four ticks past the last input it has, so a page that stands still does not leave its player standing in a moving battle. After each step it sends back only what changed, and the list of events. The page draws everybody about one step late, blending between the last two states it has.

**C. Several people play.** The server makes the same battle by steps 1 to 5. Every page makes its own copy for drawing, by steps 2 to 4. Then:

- A player who joins is given a soldier of his side who was a bot until that moment. He gets his own class at once, unless the man is in the middle of something.
- Somebody who joins late is sent every change of the ground so far, and makes the same holes before he sees the field.
- When a player leaves, his soldier becomes a bot again where he stands.
- The server keeps where everybody stood over the last moments, to judge shots by (chapter 20).

### 3.10 Step by step: one second of the clock

Take one second in which a player walks forward and fires once. The whole second is thirty rounds of this:

```text
whole tick N                                   the long list of 3.8, for everybody
  (1/60 s later)
half tick N + 1/2
  1. craters and trains that are still moving settle
  2. each player on foot:
       turn to where he looks
       sights up or down; recoil dies away; slide or dive goes on; stance
       walk half a tick's worth
       reload, if it is time
       fire, if the trigger is down and the gun is ready
  3. every round and grenade in the air flies half a tick
  4. the bots whose turn it is think, for tick N + 1
  5. a slice of the work on routes, if the ground has changed
  (1/60 s later)
whole tick N + 1
```

- A key for something that touches others (use, throw, bayonet, whistle) pressed at N + 1/2 is **kept** and acted on at N + 1. He loses at most a sixtieth of a second and no press is ever lost.
- A player whose hands are busy, who rides in something, or who is buried waits for the whole tick.
- If the machine falls behind, the page catches up by two ticks at most in one picture and lets the rest go. A short stutter is better than a fast-forward.

**From a key to a picture,** alone: the key goes into the next input (up to 17 ms), the worker uses it on its next half tick (up to 17 ms), and the result comes back and is drawn one blend later (about 17 to 33 ms).

**Where it lives:** `src/simulation.ts` (the tick), `src/sim/` (its parts), `src/sim/soldier-shape.ts` (the soldier), `src/command.ts`, `src/engine/collision*`, `src/map.ts` (heights and boxes).

## 4. Moving

### 4.1 Speeds

| How | Metres a second |
| --- | --- |
| Walk | 4.5 |
| Sprint | 7.0 |
| Crouch | 2.25 |
| Crawl (prone) | 0.9 |
| Crawl while badly wounded | 0.7 |
| Dragging a wounded man | 1.5 |
| With a light machine gun: walk, sprint, in the sights | 4.1, 6.3, 2.8 |
| Through barbed wire (no sprinting, no jumping) | 1.8 |
| Swimming | 1.5 |
| Carrying something heavy | × 0.68 |
| Just knocked about by a blow | 1.2 |

A soldier does not reach his speed at once. Each tick he closes **24% of the gap** between the speed he has and the speed he wants:

```text
velocity += (wanted - velocity) * (1 - 0.76 ^ ticks)
```

That one line gives him weight: he leans into a run over about a third of a second and slides a little as he stops. Mud and standing water scale the speed down by an amount each map sets.

He cannot sprint while aiming.

### 4.2 Stance

Standing, crouched and prone change four things together: speed, how high the eyes are, where he can be hit, and how steady he shoots.

| Stance | Eye drop from standing (1.65 m) | Aiming |
| --- | --- | --- |
| Standing | – | normal |
| Crouched | 0.55 m | hip spread × 0.8, recoil × 0.85 |
| Prone | 1.3 m | hip spread × 0.65, recoil × 0.6 |

Lying down or getting up from prone takes half a second, in which he creeps and cannot fire. He can't stand up where there is something above him.

### 4.3 Ground, steps and falls

A man walks over anything up to ordinary step height, and his feet follow the ground or the top of whatever he stands on. His body is a circle about half a metre in radius. Each step is tried one axis at a time and refused where it would put him inside something solid, so he slides along a wall he walks into at an angle.

If the surface under him drops away by more than 0.23 m, he falls, under gravity of 16 m/s² (stronger than real, because a quick fall feels better). Falling does not hurt him, however far, unless he falls off the airship.

### 4.4 Jump, climb, vault and drop

One key does all four. What happens depends on what is in front:

```text
on the jump key:
  look along the way he moves (or faces) for a landing place
  if there is a wall or bank between knee height and about head height, with room on top:
      climb it: 16 ticks, plus 3 for each metre of height
  if it is low and thin, with ground beyond:
      vault it: 17 ticks
  if the ground ahead is lower (into a trench):
      drop: 15 ticks
  otherwise:
      a hop, 0.68 m high
```

Before a climb starts, the whole path is checked for room at three body heights, so nobody ends up inside a wall. The path itself is a smooth curve through a few points. During it he may look around but not shoot, and he comes off it moving, at 3.2 to 5.5 m/s, so that running over a wall does not stop a run.

A second hop has to wait about a quarter of a second, which takes the point out of hopping along.

### 4.5 Slide and dive

- **Slide.** Crouch while sprinting at 5.5 m/s or more. He starts at 8.4 m/s and slows to 2.6 m/s over 24 ticks, more sharply towards the end, steering only a little. He may shoot. Sliding into an enemy knocks him down for 10 damage.
- **Dive.** Go prone while sprinting. He leaves the ground at 7.6 m/s forward and 3.5 m/s up, lands on his chest, skids for a third of a second, and is prone.

Both are followed by a short rest (24 ticks) before the next.

### 4.6 Water

In water above his chest a man swims: slow, weapon put away, head above the surface. Bots treat a metre of it as twelve metres of dry ground, so they swim only where there is no bridge worth the walk. They take no post in the water, keep back from a broken quay, and once in make for the nearest landing steps they can reach. Bridges and barges cut the canal at Mons into lengths, and every length has steps on both banks.

### 4.7 The edge of the map

A strip of wire and dead ground runs round the play area. Stepping into it starts a countdown on screen, and ends any spawn protection. If the count runs out, three shells come down in a line on the man who is out there, and again every second and a half until he comes back or dies. A full second inside clears the warning, so he cannot dodge it by stepping in and out.

### 4.8 Step by step: from a key to a footstep

Every man on foot, every tick (players every half tick):

1. **What does he want?** The keys give a direction relative to where he looks, turned into a direction on the map. Two keys at once are scaled back, so that running diagonally is no faster.
2. **How fast may he go?** Start from the table in 4.1 and take the lowest that applies: lying, crouched, wading, in wire, carrying, hurt, aiming with a heavy gun. Sprinting needs him upright, going forward and not aiming.
3. **Close the gap.** His velocity moves 24% of the way to the wanted one.
4. **Try the step.** It is cut into pieces of at most 15 cm, so that a fast man can't jump through a thin wall and a slow one can't creep up a steep bank. For each piece, first along x and then along z:

   ```text
   refuse if the new spot is off the map
   refuse if the ground there is more than 0.23 m above his feet
   refuse if a box overlaps a circle of 0.45 m round him, unless its top is below his
          feet or its bottom is above his head (1.8 m, crouched 1.25, prone 0.55)
   otherwise take it
   ```

   Because the two directions are tried one after the other, a man who walks into a wall at an angle keeps the part of the step that runs along it.
5. **Where are his feet?** The highest of the ground and every solid top under him that is no more than 0.23 m above his feet. If that is more than 0.23 m below them, he starts to fall: each tick his downward speed grows by 16/30 m/s until he meets something.
6. **What he hears and leaves.** The distance walked drives the swing of his legs, and each half stride makes a footstep that others can hear.

**With numbers.** He stands still and presses forward. After one tick he moves at 1.1 m/s, after four at 3.0, after ten at 4.2, and he never quite reaches 4.5. When he lets go he slides about half a metre before he stands.

### 4.9 Step by step: the jump key

1. **Is somebody there?** An enemy on his feet within 1.65 m and 34° of ahead: it is a kick (chapter 6), and nothing below happens.
2. **May he climb?** Not while crouched, in wire, throwing, staggered or within 6 ticks of the last climb.
3. **Which way?** The way his keys push, or, with none, the way he faces.
4. **Is there a thing to get over?** Send a line that way and list every box it enters within 1.5 m. Boxes stacked on each other count as one. Its top must be between 0.26 m and 1.6 m above his feet. Then walk on along the line, up to 3.6 m, to the first place where a whole man fits standing and where the floor is no more than 1.6 m above his feet or 1 m below. That is where he lands. This gives both climbing onto a wide thing and vaulting over a thin one: the difference is only where the first free place is.
5. **Or a bank?** Feel along the ground in steps of 15 cm, out to 1.35 m. A jump in height of 0.3 m or more between two steps is a face. If its top is no more than 2.5 m up and there is a flat place as wide as a man behind it, he climbs it. That is how men leave a trench.
6. **Check the whole way.** The path is a smooth curve through a few points: here, up the face, over the edge, down to the landing. For every tick of it, test three circles, at his shins, belt and head (the head tucks down in the middle of a vault). Anything in the way, and there is no climb.
7. **Go.** For 15 to 23 ticks the curve says where he is, and his keys do nothing but turn his head, up to 74° either way. The speed he ran at towards the wall carries into the start of it. At the end he is set down moving at 3.2 to 5.5 m/s, or a third of that if he let go of the keys.
8. **Nothing to climb?** Then a hop. He leaves the ground at 4.66 m/s, which under this gravity takes him up 0.68 m and back in a little under 0.6 s. He needs headroom, and can hop again 8 ticks after landing. In the air he can steer as he can on the ground, and step onto anything his feet clear.

### 4.10 Step by step: slide and dive

**Slide.** Crouch is pressed while he sprints at 5.5 m/s or more, is on the ground and has rested 24 ticks since the last. His direction is fixed. Each tick:

```text
t      = ticks since the start / 24
speed  = 8.4 down to 2.6, by t squared (slow to fade, then quickly)
turn   = at most 1.4° towards where his keys point
move   = the ordinary step of 4.8, crouched
an enemy within 1.05 m ahead: 10 damage, and thrown back as by a kick
stop   = key let go, jump pressed, 24 ticks over, or he covered less than 35% of the step
```

It covers about 5 m, and he comes out of it crouched with his gun ready the whole way.

**Dive.** The same test with the prone key. He goes prone at once, flies forward at 7.6 m/s and up at 3.5 under the usual gravity, lands after about half a second, skids for 9 ticks, and lies there. Where the roof is too low for that, he slides in place of it.

### 4.11 Step by step: over the edge of the map

| Tick | What happens |
| --- | --- |
| 0 | He crosses the line. Any protection from having just come back ends, and the count starts on his screen |
| each tick | Inside again? After 30 ticks in a row inside, the warning is gone. Out again before that, and the old count goes on |
| the count ends | Three shells are ordered for the ground he is on: 8 m to one side of him, then 4 m to the other 6 ticks later, then on him after another 6. They fall along the edge, never into the trenches |
| every 45 ticks after | The same again, until he is dead or back |

**Where it lives:** `src/movement.ts`, `src/crouch.ts`, `src/dash.ts` (slide, dive), `src/swimming.ts`, `src/boundary.ts`.

## 5. Gunfire

### 5.1 The life of a shot

```text
trigger pulled, and the gun is ready:
  aim point   = the first thing the line of his sights meets, up to 450 m
  if he is not fully in the sights: move the aim point to a random place in a cone
  muzzle      = where the barrel is drawn
  round       = flies in a straight line from muzzle to aim point at 600 m/s
each half tick:
  move the round; find the first thing in its path: man, tank, box or ground
  man    -> damage by where it struck
  ground -> dust, a near miss for anybody close, done
```

Four choices in there are deliberate.

- **Rounds take time to arrive.** At 600 m/s a shot at 60 m takes a tenth of a second. You lead a running man a little, and you can see tracers cross a field. All rifles and machine guns that men carry share that speed, so what a player learns with one works with the next. Pistols and mounted guns fly at about four fifths of their real speed.
- **Rounds do not drop.** At these ranges the drop would only be a puzzle.
- **The sights tell the truth.** The round goes from the muzzle *to what the sights rest on*. If the muzzle would be behind a sandbag that the eyes see over, the round is lifted over it.
- **Friends stop rounds but are not hurt by them.**

A round dies at 450 m or 120 m up. A wooden wall up to 0.2 m thick lets a round through once, at half damage. Everything else stops it.

### 5.2 Where a man can be hit

A man is a column of three spheres (head, chest, hips and legs), moved and shrunk to match his stance, or four along his body when he lies down. Which sphere stopped the round does not decide the damage: **the height of the hit does**.

| Height above his feet (standing) | Part |
| --- | --- |
| 1.55 m and up | head |
| 1.16 to 1.55 m | chest |
| 0.91 to 1.16 m | stomach |
| same heights but more than 0.26 m to the side | arm |
| below 0.91 m | legs |

Crouching moves the bands down, and lying down turns them along his body.

Everybody has **100 health**.

### 5.3 What guns do

Damage by the part struck:

| Gun | Head | Chest | Stomach | Arm | Leg | Fades with distance |
| --- | --- | --- | --- | --- | --- | --- |
| Bolt-action rifle, in a player's hands | 150 | 120 | 65 to 70 | 35 | 40 | no |
| Bolt-action rifle, in a bot's hands | 150 | **85** | 65 to 70 | 35 | 40 | no |
| Scoped rifle | 150 | 120 | 110 (bot: 80) | 45 | 50 | no |
| Self-loading rifle | 100 | 40 | 36 | 22 | 25 | to 70% between 40 and 80 m |
| Light and mounted machine guns | 70 | 38 | 34 | 20 | 22 | no |
| Trench gun, each of 9 pellets | 26 | 18 | 16 | 9 | 10 | to 20% between 9 and 28 m |
| Submachine gun (MP 18) | 46 | 26 | 23 | 15 | 16 | to 40% between 14 and 40 m |
| Pistols | 60–80 | 32–45 | 28–40 | 18–25 | 18–25 | to 60% between 25 and 50 m |
| Anti-tank rifle (Tankgewehr) | 250 | 200 | 180 | 110 | 110 | no |

Carbines hit like rifles close up and fade to 70% between 25 and 60 m.

The row to notice is the second. **A player's rifle kills with one hit to the chest; a bot's needs two.** One clean shot is what makes a bolt-action rifle worth using. Forty bots with the same rifle would make crossing a field hopeless.

A full table of guns, magazines and reload times is in appendix A.

### 5.4 Aiming, and firing from the hip

Bringing a gun to the eye takes a fifth of a second for a rifle, 12 ticks for a light machine gun, and half a second for a telescope. In between, the gun is *partly* steady: the spread shrinks as the sights come up.

From the hip, each shot goes to an even-random place in a cone:

```text
half angle = the gun's own (rifle 2.3°, shotgun 0.7°, telescope 4.3°, light machine gun 2.9°)
           * (0.7 standing still .. 2.0 at a run)
           * (crouched 0.8, prone 0.65)
           * (1 - how far the sights are up)
```

In the sights, a rifle is exact. Only a light machine gun keeps a small cone there: wide on the move, small crouched, nearly nothing when it rests on a bank or the man is prone.

**Telescopes wander.** A scoped sight drifts with the man's breathing: about 60 cm at 100 m standing, two thirds of that crouched, a third on a rest and less still prone. Holding the breath stills it for four and a half seconds, after which the arms shake. This is worked out on the player's own screen as if it moved his mouse, so the rules and the server never need to know of it.

### 5.5 Recoil and the bolt

Each shot from a rifle in the sights kicks the aim up by about 1° and a little sideways, more or less by stance and gun, and half of it is gone again after a seventh of a second. The kick moves where the gun points, not only the picture.

While a bolt-action rifle's bolt is worked, the sights dip so the player can see past his own hand. That part is picture only.

### 5.6 Machine guns get hot

Each round adds heat, and time takes it away all the while. At full heat the gun stops until it has cooled to 45%, which takes nearly four seconds. A mounted gun manages about 90 rounds (nine seconds) without a pause. A light one manages about 80, more than most of their magazines hold. A bot gunner stops at 86%. Bursts are therefore better than holding the trigger, for the player and the bots alike.

### 5.7 Being shot at

A round that passes within 1.8 m, or hits something beside a man, **suppresses** him. The amount rises with how near it was, and drains at a quarter a second.

- On a player it narrows and shakes the view. It never moves his aim.
- On a bot it is most of what makes firing worthwhile without hitting. Above 65% he ducks for a second and a half, loses his aim, and prefers cover to shooting.

This is how machine guns work in the game: they do not kill everybody in front of them, they stop them.

### 5.8 Damage and death

Every wound goes through one function, in this order:

1. Within 3 seconds of coming back he cannot be hurt, until he fires.
2. Steel plate (chapter 16) takes what it can.
3. The rest comes off his health. Who hurt him in the last seconds is remembered for assists.
4. At nothing he dies, or goes down wounded (chapter 9).

### 5.9 Step by step: from the trigger to the wound

**1. The trigger.** The mouse button goes into his next command. A rifle fires once for each press; an automatic weapon fires as long as it is held, as often as its rate allows. Nothing happens unless all of these hold:

- he is alive and on his feet, not climbing, not staggered, not in the middle of a throw or a blow, not lying down or getting up;
- he is not reloading, and there is a round in the gun (an empty gun starts a reload instead);
- the time since his last shot is long enough (the bolt), and the barrel is not overheated.

**2. Which way does the gun point?** His look direction, plus whatever recoil is left from the last shot. If the sights are not fully up, a random place in the cone of 5.4 is added: an angle all the way round, and a distance of `sqrt(random) × the cone`, so that shots spread evenly over the circle and do not crowd in the middle.

**3. What do his sights rest on?** A line from his eye in that direction, up to 450 m. The first thing it meets, whether wall, ground, tank or man, is the **aim point**. For a player, men are where *his screen* showed them, because what he saw is a little old (chapter 20).

A bot's sights meet at 60 m instead of at whatever is there. Further out, his rounds therefore pass a hand's width to one side of the line of his eyes. It is a small, deliberate handicap.

**4. Where does the round start?** At the muzzle as it is drawn. If a sandbag within 1.5 m would stop the barrel but not the eye, it starts on the line of the eye instead. If something solid, or a man, is between his body and the muzzle, the round strikes that at once and never flies.

**5. The round exists.** It gets a speed (600 m/s), a direction (muzzle to aim point), the shooter, his side, and how far back his screen was. In the same moment: one round less in the magazine; no more protection from having just come back; heat in the barrel; recoil kicks the aim up about 0.7° (times 1.8 for a full rifle, 0.8 in the sights, 0.6 prone) and a little to one side; everybody is told "fired", from which come flash, sound and the tracer.

A trench gun makes nine rounds, each in a cone of its own.

**6. Each half tick it flies 10 m.** One ray from where it was to where it will be, against boxes, ground, tanks, cars, the shields of field guns, mirrors of periscopes, and the spheres of every man near the path. The nearest wins.

**7. Every man it passes** within 1.8 m, in the first 60 m of its flight and with nothing solid between, is frightened: once for each round.

```text
suppression += 0.16 + 0.12 * (1 - how near / 1.8 m)        and it drains at 0.24 a second
```

So a single round that cracks past an ear gives about a quarter, and three in quick succession pin a man.

**8. What it met decides what happens.**

| It met | Then |
| --- | --- |
| nothing | it flies on, until 450 m |
| a friend, or a man just come back | it stops; no harm done |
| an enemy | step 9 |
| a wooden board up to 0.2 m thick, the first time | it goes on from the far side at half damage |
| a tree or hedge | leaves fly; enough of them and it breaks |
| a tank | bare plates stop it; it frightens the crew (chapter 14) |
| a wall or the ground | dust, and the crack of a strike |

**9. Where on him?** The height of the strike above his feet gives head, chest, stomach or legs (5.2). How far to the side of his middle the round *would have passed* gives the arm. It is not where it went in: a round into the ribs of a man seen from the side also touches his arm first, and a player who aimed well would call that a cheat.

**10. How much?** The gun's number for that part, less with distance for guns that fade, halved if it came through a board. A bot's rifle uses its own lower number for the chest.

**11. The wound.** Plate takes its share, the rest comes off his health. He is staggered for a moment, blood marks his coat where he was hit, and the shooter sees a mark on his sights. At nothing left: down or dead (chapter 9).

**With numbers.** A player in the sights fires at a man walking across, 60 m away.

| Tick | What happens |
| --- | --- |
| 900 | The trigger. The sights rest on his chest. The round leaves the muzzle |
| 900.5 to 903 | Six half ticks of 10 m |
| 903 | It meets him 1.3 m above his feet: chest, 120 damage. He has 100, so he falls. In that time he walked 0.45 m, and because the game judged the shot by what the shooter saw, that did not matter |
| 903 | A friend of his 1 m beside the path: suppression 0.16 + 0.12 × 0.44 = 0.21 |
| about 933 | The bolt is worked, and the rifle can fire again |

### 5.10 Step by step: a reload and a change of weapon

**Reload.** The key, or the trigger on an empty gun. It is refused when the magazine is full, there is nothing in the pouches, or his hands are busy. One number is set: *ready at tick N*. His hands, the clip and the bolt are drawn from how far along that time is. At tick N the rounds move from pouch to magazine all at once. So a man interrupted halfway (by a blow, a climb, a change of weapon) has gained nothing and must begin again. Only the trench gun loads shell by shell, and its trigger breaks off the loading.

Sights come down for a reload and up again after it by themselves, if the button is still held.

**Change.** The old gun goes down for 4 ticks and the new one comes up for 5. For those 9 ticks he can't fire or aim. A reload asked for meanwhile begins when the change is over.

**Aim.** Raising the sights is a smooth curve over 6 ticks (12 for a light machine gun, 15 for a telescope). A shot fired partway gets the part of the cone that is left: at tick 3 of 6, half.

### 5.11 Step by step: a machine gun pins a squad

1. A gunner on a bank fires a burst of ten in a second and a third. Each round adds 2.55% heat (on its tripod, a heavy gun's 2.1%), and the barrel loses 10% in that second.
2. Two men run across in front of him, each passed by four of the ten within a metre. Their suppression goes 0.22, 0.43, 0.64, 0.84: the fourth takes them over the line of 0.65.
3. What they do about it depends on where they are. In a fire position, a bot drops back 2.5 m from it, stays down a second and a half, and uses the time to load. In the open, he looks for shelter within 3 m by trying eight places round him, and takes the best one that the gun can't see. With none, he throws himself flat for two and a half seconds.
4. If the gunner keeps firing when they come up, it starts again. But a light gun has to change its magazine, and a mounted gun held on the trigger for nine seconds is at full heat and silent until it is down to 45%, nearly four seconds later. That is when they run.

**Where it lives:** `src/weapon-stats.ts` (every gun), `src/sim/gunfire.ts` (the shot), `src/combat-rules.ts` (hit heights), `src/hip-fire.ts`, `src/recoil.ts`, `src/scope-steady.ts`, `src/weapon-heat.ts`, `src/suppression.ts`.

## 6. Close combat

### 6.1 Blows

Every blow has a wind-up, one moment at which it lands, and a recovery in which he is open. What a press of the key does depends on the situation.

| Blow | When | Reach | Damage | Lands after | Whole blow |
| --- | --- | --- | --- | --- | --- |
| Bayonet thrust | rifle in hand | 1.8 m | 100 (arm or leg 65) | 7 ticks | 24 ticks |
| Rifle butt or pistol | no bayonet | 1.25 m | 45 | 8 | 27 |
| Trench club | club taken up | 1.95 m | 100, up to 3 men in a wide swing | 5 | 18 |
| Takedown | within 1.9 m, behind his back | – | kills | 8 | – |
| Bayonet charge | pressed while sprinting | 1.9 m | 100 | on contact | see below |

The blow lands if the nearest enemy is within reach, inside a narrow angle ahead (about 27° each side), at the same height and with nothing solid between. To make blows feel fair, a man striking at somebody within 3 m and roughly ahead is pulled towards him, stopping just over a metre short.

Whoever is struck and lives is staggered: slowed, and unable to fire, for 9 ticks (18 for a blunt blow). Missing costs a further quarter second. Bots can step out of the way of a thrust they see coming: 15, 35 or 55% of the time by difficulty.

Bots use the bayonet only with an enemy within 2.5 m and no round in the rifle. A player who walks up to a bot with a loaded rifle will be shot, not stabbed.

### 6.2 The bayonet charge

Pressing the key at a sprint lowers the bayonet. He runs at 7.6 m/s (bots 6.8) for up to four seconds, steering slowly, with a last surge when an enemy is within 2.6 m, and kills the first man he meets. He cannot fire while he charges and is easy to hit. The HUD offers it only when there is somebody to charge: on his feet, within 25 m, roughly ahead.

### 6.3 The kick

With an enemy at arm's length in front of him, a player's jump key kicks instead of jumping. A kick reaches 1.65 m and does only 15 damage, but it throws the man back about 2 m and leaves him helpless for most of a second. On a fire step, at the lip of a trench or at the head of a stair it is the best blow in the game. Sliding into a man does the same to him.

### 6.4 The whistle: many men at once

A player can call men to him and lead them over.

```text
first press:
   ask the side for up to 12 men within 45 m
      (those bound for the same flag first, then the reserve, then the nearest;
       never machine gunners, and never a squad that is holding a flag under attack)
   fewer than 3? tell him so, and spend nothing
   they form a line to his left and right, 2.2 m apart, crouched
when 80% are up (not before 3 s), or after 12 s, or on a second press:
   blow the whistle; everybody within 16 m charges where he was looking
```

Where he was looking means: a flag the side does not hold within 70 m, else the enemy's front trench, else the ground in front. The men who get there stay and fight for that flag for 35 seconds.

A side has one whistle every 50 seconds, and bots leave a ready one alone for 15 seconds so that the player usually gets it. A bot squad leader blows it himself for the last 8 to 35 m onto a flag.

### 6.5 Why a charge works

A charge across open ground at men who are ready for it fails, as it did in 1915. What it can do is **break men who are already shaken**. Each defender within 12 m of a charge adds up his nerve:

```text
nerve lost = 0.15 * chargers near him
           + 0.8  * how suppressed he is
           + 0.35 if a shell just burst near him
           + 0.35 if it comes out of smoke
           + 0.25 if he is reloading or empty
           + 0.3  if a man beside him was just bayoneted
           - 0.3  if he has a machine gun
           - 0.08 * friends beside him (at most three)
if nerve lost >= 0.75: he crouches, stops firing and gives ground for about 1.5 s
```

So smoke, shelling and machine-gun fire come first, and the charge after. That is the whole infantry attack in one formula.

A bot caught with an empty rifle and an enemy 3 to 9 m off may also rush him alone, rather than finish loading.

### 6.6 Step by step: one thrust

Ticks count from the key.

| Tick | What happens |
| --- | --- |
| before | Is he free? On his feet, not loading, throwing, climbing, staggered or in a blow, and rested from the last one |
| 0 | Choose the blow: sprinting with a rifle, a charge; behind an enemy, the knife; else club, bayonet or butt by what he holds. Choose the man: of all enemies within 3 m and 40° of ahead, on the same level and with nothing between, the lowest of `2 × angle off + distance` |
| 1 to 6 | The wind-up. He turns towards that man by up to 13° a tick and steps in at up to 6.5 m/s, so as to arrive 1.15 m from him at tick 7. With nobody there he lunges forward into air. Everybody can see it coming, and that is when a bot may step aside |
| 7 | The strike. Of everybody, friend or foe, within 1.8 m and 27° of ahead, the **nearest** is met. A friend in the way takes the blow harmlessly |
| 7 | Was the middle of him in clear reach? 100 damage. Only an arm or a leg past the edge of cover? 65. If he lives, his own blow is broken off and he is staggered 9 ticks |
| 7 | Nobody there: a miss, and 8 ticks more before the next |
| 8 to 24 | The rifle comes back. He can move slowly and do nothing else |
| 32 | He may strike again |

All blows that land in one tick are settled together, so two men who stab each other at the same moment both fall.

**The knife** is the same with other numbers: within 1.9 m, 40° of ahead, and behind him (within 60° of his back). The man is held from tick 0, so he can't turn out of it.

### 6.7 Step by step: one charge

1. Key at a sprint. He is **committed**: no firing, no aiming, and his turning stiffens from 5° a tick to 3° over the first second.
2. Each tick: still pressing forward, still sprinting, less than four seconds gone? If not, he stumbles for half a second with his guard down.
3. He runs at 7.6 m/s. An enemy within 2.6 m and 34° of his path draws him in: he turns to him by up to 9° a tick and surges to 8.2 m/s.
4. From tick 12 on, each tick asks what the bayonet met. Because he moves a quarter of a metre a tick, both where he was and where he is are asked.
5. The first man met takes 100. The charge is over, and he needs a second to pull himself together before he can do anything.
6. He ran against a wall: the charge ends there, and he stumbles.

### 6.8 Step by step: the whistle

A player stands in a trench at Ypres, 50 m from a flag the enemy holds, and presses the whistle.

| Time | What happens |
| --- | --- |
| 0 s | Is the side's whistle ready? Where is he looking: a flag within 70 m and 23° that his side does not hold. That is the target |
| 0 s | Who can come? His own section first. Then the side is asked for riflemen within 45 m who are not already in a charge, a tank or at a gun: those bound for that flag, then the spare, then the nearest. Up to 12 in all. Say 9 answer |
| 0 s | Places are laid out to his left and right, 2.2 m apart, six to a rank, each one a man can walk to from him. In a trench that means along the trench. Each place gets the man nearest to it |
| 0 to 6 s | They come, and crouch when they arrive. His screen counts "6 of 9". If he walks more than 3.5 m, the line is laid out again round him |
| 6 s | 80% are up, so the whistle blows. (It would not have before 3 s, and at 12 s it blows anyway. A second press blows it at once) |
| 6 s | Men more than 16 m away are left behind. Each of the others gets his own end point, side by side round the flag, so that they don't all run to one spot. They start 4 to 10 ticks apart, like people |
| 6 s | Every enemy within 60 m hears it, and turns to look |
| 6 to 14 s | They run, straight over open ground and by the route among houses. They climb what is in the way. In the last 30 m, bayonets go down |
| in the last 12 m | Ten times a second, each defender adds up his nerve (6.5). At 0.75 he breaks for a second and a half, and can't break again for six |
| 14 s | They are in. Each who reached his point stops charging and fights for that flag for 35 s |
| 56 s | The whistle is ready again |

**The nerve of one defender, with numbers.** He has been under a machine gun (suppression 0.5) and three men are coming at him, with one friend beside him:

```text
0.15 * 3 + 0.8 * 0.5 - 0.08 * 1 = 0.77     he breaks
```

Without the machine gun it is 0.37, and he stands and shoots them.

**Where it lives:** `src/melee.ts`, `src/kick.ts`, `src/charge.ts` (whistle, shock), `src/muster.ts` (forming up), `src/ai/call.ts` (who comes).

## 7. Grenades and explosions

### 7.1 One explosion, many users

Grenades, shells, mines, charges, tank guns and mortar bombs all call the same function with a different **profile**.

| Profile | Men: radius, damage | Structures: radius, damage | Crater: radius, depth |
| --- | --- | --- | --- |
| Hand grenade | 7 m, 140 | 4 m, 100 | 1.75, 0.55 m |
| Engineer's charge | 6 m, 150 | 5.5 m, 260 | 2.2, 0.8 |
| Engineer's big charge | 7 m, 140 | 8 m, 420 | 3.2, 1.1 |
| Mortar bomb | 8 m, 190 | 3 m, 160 | 1.2, 0.6 |
| Called artillery shell | 9 m, 150 | 5.25 m, 260 | 1.9, 1.0 |
| Warship's shell | 11 m, 188 | 6.6 m, 260 | 2.3, 1.0 |
| Opening and creeping barrage | 9 m, 240 | 5.25 m, 260 | 1.9, 1.0 |
| Stray shell (background) | 18 m, 240 | 10.5 m, 260 | 1.9, 1.0 |

```text
explode(at, whose, profile):
  for each man within the radius:
     how much of him does the blast see?   (rays to each of his hit spheres)
     none -> nothing
     damage falls in a straight line from full at the centre to zero at the radius
     a man lying flat under a shell takes under half of it, beyond the first metres
     hurt enemies and the thrower himself, not his friends
         (strays, boundary shells, barrages and mortar bombs hurt everybody)
  everybody within nearly twice the radius reacts: flinch, suppression, shell shock
  dig a crater, heave up its rim, let trench walls slump  (chapter 13)
  damage every box within the structure radius, cut wire
```

Cover works because blast is a set of rays. A man behind a sandbag wall 2 m from a grenade is unhurt.

### 7.2 Throwing

Everybody has **two hand grenades and one smoke** a life (Assault four, in a bag). A grenade leaves the hand 6 ticks after the key at 30 m/s, a little above where he looks, and bursts after three seconds. It bounces, losing most of its speed each time, and rolls on slopes. There is no cooking: the fuse starts as it leaves the hand.

Gravity on it is 22.5 m/s², more than twice the real thing. With a throw this fast it gives a flat, quick arc that is easy to learn, and an arc is drawn while the key is held.

The **rifle grenade**, the Rifleman's three a life, is fired at 45 m/s and bursts on contact once it has flown a sixth of a second.

**Smoke** lands, waits two and a half seconds, and grows over a second and a half into a cloud of 6.5 m radius that lasts 20 seconds. Sight is blocked once a line has passed through about 1.5 m of it, for players and bots alike. Rounds pass through it.

### 7.3 How bots may use grenades

Forty bots with two grenades each would make the field unwalkable. Each side's bots share an allowance that fills at 0.12 hand grenades and 0.05 rifle grenades per man per minute. A bot throws only at an enemy he knows of but cannot shoot, at a sensible distance, not near a friend, and he misses by a metre plus an eighth of the range.

### 7.4 Shell shock and being buried

A blast also has a **strength** from 0 to 1 that depends on distance, the size of the shell and whether there was cover.

- A strong one (0.55) knocks a man who is standing in the open off his feet for half a second.
- Each adds to how **shaken** he is. Shaken players hear ringing and see a shaking, darker world; shaken bots shoot up to twice as wide. It holds for 8 seconds after the last blast and then drains over 6.
- A very strong one (0.62) beside a man down in a trench brings the wall in on him. He is **buried** for five seconds, and cannot move or fire. Each press of Use digs him out one second sooner, and a friend beside him pulls him out at once.

### 7.5 The engineer's charge

The Engineer throws bundled charges in place of ordinary grenades. They do about the same to men and far more to walls, wire and tanks.

### 7.6 Step by step: one grenade

**1. The key.** While it is held, his page draws the arc the grenade would fly, worked out by the same steps as below. Nothing is in the battle yet.

**2. He draws his arm back** (tick 0). Refused if he has none left, or his hands are busy. For 21 ticks he can't fire, and everybody can see what he is doing.

**3. It leaves his hand** (tick 6), unless he has been knocked about since. It starts at shoulder height, a third of a metre in front of him; if that spot is inside a wall, the nearest free spot round him is used. It flies at 30 m/s along where he looks, plus 6° up. The fuse starts now.

**4. It flies** in steps of 1/120 of a second, because a small fast thing in steps of 1/30 would pass through thin boards:

```text
downward speed += 22.5 * dt
for each of the three directions in turn:
    sweep seven points (its middle and six on its skin) along the step
    clear? move. Blocked? stop just short, and turn that speed round at 38% of it
    if it was the floor: 30% of the sideways speed is lost, too
```

Taking the directions one by one gives a believable bounce off walls, steps and banks, and always the same one.

**5. It bursts** 90 ticks after it left the hand, wherever it is then. Nobody can pick it up. A bot near it runs.

**6. The explosion** (the same function for everything that bursts):

```text
for every man nearer than 1.8 * the radius:
    shelter = is there earth or wall between the burst and his body?
    frighten him by how near it was (only 30% of that in shelter), and shake him (7.7)
for every enemy, and the thrower, within the radius:
    seen   = of his three spheres (four if lying), how many can a ray from the burst reach?
    damage = full * (1 - distance / radius) * seen / all
    lying flat: full within 2.5 m, easing to 45% from 4.5 m on
then mounted guns, tanks, cars
then the ground: a hole, a rim, slumping walls
then every box within the structure radius that a ray from the burst reaches
```

Men come first and walls second, all in one moment. So a wall protects the men behind it from the very shell that knocks it down.

**With numbers.** A grenade (140, radius 7 m) lands 3 m from a man standing in the open and 3 m from one crouched behind a wall that covers all but his head.

- First man: `140 × (1 − 3/7) × 3/3` = 80. He lives with 20.
- Second man: one of three spheres is seen, 27. He also counts as in the open, because part of him was, and flinches in full.
- The thrower's friend who stood with the first man: 0, and his ears ring.

**A rifle grenade** leaves the muzzle at 45 m/s, 7° above the line of the sights, and bursts at the first thing it touches once 5 ticks are over. **Smoke** flies like a grenade, and when its fuse is over waits until it lies near the ground before it opens.

### 7.7 Step by step: what a shell does to a man it misses

A called shell (radius 9 m) bursts 6 m from a player standing in a field.

1. **Strength:** it is felt out to 2.2 times the radius, 19.8 m: `(1 − 6/19.8)^1.4` = 0.60. Earth between would leave 35% of that.
2. 0.60 is over 0.55 and he stands in the open: he is **down** for half a second and can't fire.
3. **Shaken** goes up by half of it, to 0.30. A second shell like it makes 0.60. It stays for 8 seconds after the last burst, then drains over 6.
4. On his screen: a white flash, a ringing that shuts other sounds out, a darker and shaking picture, earth falling past. All of it follows from the two numbers *strength* and *shaken*; the simulation knows nothing of it.
5. A bot with 0.30 shoots about a third wider.
6. Had he been in a trench with the burst 5 m away (0.67, over 0.62), the wall would have come in on him: five seconds without moving, a second less for each press of Use, and free at once if a friend does it.

### 7.8 Step by step: how smoke hides a man

Nobody asks "is he in smoke?". The question is always about a **line**, from one man's eyes to another's body:

```text
thickness = 0
for each cloud:  density goes 0 to 1 in 1.5 s, and back in its last 3 s
                 its shape is a flattened ball: 6.5 m wide at full density, 3.2 m high
    thickness += metres of the line inside that ball * density
hidden when thickness >= 1.5
```

Dust from shells counts in the same sum. So a thin edge does not hide, two thin edges do, and it works alike in both directions. The clouds on screen are drawn in the same balls, so a player can trust his eyes.

**Where it lives:** `src/sim/explosives.ts`, `src/destruction.ts` (profiles), `src/smoke.ts`, `src/rifle-grenade.ts`, `src/bot-frag-rules.ts`, `src/shell-shock.ts`, `src/sapper.ts`.

## 8. Artillery, gas and everything that falls from the sky

### 8.1 Calling a strike

Each side may call **one strike a minute**, whoever in it does the calling, and never has two in the air. The first is ready ten seconds into the battle. A call costs the player nothing else: it is not earned.

There are two ways to aim, and both show the truth.

- **Field glasses.** Raise them, put the circle on the ground, click. He must be able to see the place, and it must be 15 to 300 m away. The circle is 14 m in radius.
- **The map.** Open it and click a square within 150 m, seen or not. The circle is 20 m in radius.

Each side also has two **observation posts**: high, open spots behind its line, found from the shape of the land. Standing at one, a caller reaches 420 m and his circle shrinks to 11 m. His glasses glint, and the enemy can see it.

```text
call:
  3 s    nothing: the guns are far away
  first shell lands in the inner half of the circle. This IS the warning.
  2 s    two seconds to run or lie down
  4 s    the other seven land, unevenly spaced, each at a random point of the circle
```

Every shell lands inside the circle the caller saw. There is no warning ring on the ground and no test shot.

A called shell does 150 damage at its centre, falling to nothing at 9 m. Lying flat, beyond the nearest few metres, takes off more than half. So a strike kills men standing in the open, wounds and pins those in cover, digs up the ground and cuts wire. It **opens the way** for an attack. It does not clear a trench.

Only one high-explosive shell bursts in a tick; if two strike together, the second waits a thirtieth of a second. Each burst digs the ground, which is expensive, and nobody can see the difference.

**Bots and the guns.** Bots call strikes too, on knots of enemies they know about within 70 m. But where a side has a player the strike is his first: bots take it only once it has lain ready and unused for 45 seconds, and never while he has his glasses or map up.

**The telephone.** Each side calls its guns from a telephone on a pole behind one of its flags. An enemy spy can cut its line, and that side's next strike comes 30 seconds late.

### 8.2 From the click to the crater

This is the whole chain for one strike, from a player's mouse to a hole in the ground.

**1. Find the spot he is looking at** (his own page, every frame while the glasses are up). Draw a line from his eyes along his view, as far as he may call. Walk along it in steps of 0.75 m until it goes under the ground, then halve back to the exact point. If it meets a wall first, the spot is there. Against the sky there is no spot, and the glasses say "Aim at the ground". The circle is drawn round that spot, on his screen only.

**2. Click.** The page checks the call, so that it can refuse at once and say why. If it is allowed, all it does is put a place into his next command: `artillery: { x, z }`. It does not decide where any shell falls. The command goes to whoever runs the battle: the background worker when he is alone, or the server when he is online.

**3. Check it again, and for real** (the simulation). It refuses unless all of these hold:

- he is alive, and not in the middle of a climb or a jump;
- the spot is 15 to 300 m away (420 from an observation post), and the whole circle lies on the map;
- from his eyes to the spot there is no wall, hill or smoke;
- ships' guns can reach it, where ships are the guns;
- his side's minute is over, and it has nothing in the air.

**4. Plan the whole strike in that one tick.** The side's next call is set to 60 seconds from now. Then all eight shells get a place and a time at once:

```text
for shell 0 to 7:
    angle    = random * full circle
    distance = sqrt(random) * circle radius      (sqrt spreads them evenly over the area)
    shell 0: half that distance                  (the warning lands near the middle)
    place    = spot + distance in that direction, kept on the map

shell 0 lands 3 s after the call
shell 1 lands 2 s after shell 0
shells 2 to 7 follow about every 2/3 s, each but the last up to 0.2 s early or late
```

Nothing after this is random. No screen ever shows the eight places.

**5. Wait.** No shell exists yet. The caller hears his telephone answer, and his own side's players are told the square and the seconds left. The enemy is told nothing.

**6. Put each shell in the sky, just over half a second (16 ticks) before it is due.** The gun itself is not simulated. The shell starts 35 m above whatever surface is at its place, and 12 m back towards the side that fired. Its speed is worked out so that it gets there exactly on time:

```text
T               = 16/30 s
speed forwards  = 12 / T                         (22.5 m/s)
speed downwards = 35 / T - gravity * T / 2       (63 m/s, with a gravity of 10)
```

Now it is a real thing in the world. It can be heard coming, and bots within 22 m react to it. They never react to the plan.

**7. Move it each tick, and ask what it hit.** A ray from where it was to where it is now finds the first solid thing in the way: a roof, a tree, a wall or the ground. That is where it bursts. So a house over the spot takes the shell, and the man in its cellar may live.

**8. Burst.** The simulation calls the one explosion function of chapter 7 with the point, the caller, his side, and the profile "called shell" (9 m, 150 damage):

- **Men:** `150 * (1 - distance / 9) * share of him the blast can see`, and less if he lies flat. Friends are not hurt, but the caller himself is.
- **Things:** up to 260 damage within 5.25 m, less with distance, and only to what the blast can see.
- **Ground:** a crater about 1.9 m in radius and 1 m deep is cut into the heights (chapter 13), and the sides settle over the next ticks.

**9. Tell everybody.** An event goes out: *shell so-and-so burst at this point, and hurt these men this much*. Pages turn it into flash, smoke, flying earth, a shaking view, and a bang that arrives later the further off it was. The changed ground is sent too, so that everybody has the same crater. Bots' routes are mended round it.

**One strike with numbers.** At tick 3000, blue's player marks the ground at (35, 12).

| Tick | What happens |
| --- | --- |
| 3000 | The call is allowed. Shell 0 draws an angle of 90° and a distance of 4.9 m, so its place is (35, 16.9). The other seven get theirs too |
| 3074 | Shell 0 appears at x = 23, 35 m above the ground, falling towards x = 35 |
| 3090 | It bursts at (35, 16.9). A man standing in the open 4 m from it loses `150 * (1 - 4/9)` = 84 health. Behind a bank that hides half of him, he loses 42. Lying flat, 49 |
| 3150 | Shell 1 bursts |
| 3170 to 3250 | Shells 2 to 6, unevenly |
| 3270 | Shell 7, the last |
| 4800 | Blue may call again |

**From the map** the chain is the same, except that the spot is the middle of a square of about 16 m, nobody has to see it, and the circle is wider. **A bot** joins at step 3 with a place of its own choosing. **Gas and smoke** differ only at step 8: the shell leaves a cloud in place of an explosion.

### 8.3 The other two shells

- **Gas** fires the same eight shells on the same timing and circle. Each leaves a patch of gas 7 m in radius and 2.2 m deep that grows over 3 seconds, lasts 25, and drifts slowly along the front, never towards either side's home.
- **Smoke** fires the same pattern and leaves eight large smoke clouds for 45 seconds.

Gas and smoke use up the same minute. Gas can't be called where it would reach a place somebody comes back to.

### 8.4 Gas and masks

In the thick of gas an unmasked man loses 12 health a second, and dies in about eight seconds. With a mask on, it is 1.5 a second. Damage is done twice a second.

Putting the mask on takes a second with both hands; taking it off half a second. In it he can fire only from the hip and sees through two round lenses. So the mask is a choice: fight badly in the gas, or leave it.

Bots notice a cloud within 8 m, take a third of a second to react, mask up, and take it off once they have been 18 m clear for five seconds. Masked bots see a narrower cone and shoot three and a half times wider. They also plan their routes round gas, counting a metre of it as five.

At Verdun the gas is phosgene, which is heavier than air. There each patch slides over eight seconds to the lowest ground near where it burst and lies about 1.8 m deep, filling trenches and craters. A man standing above it is safe.

In somebody's first three battles, bots call no gas in the first three minutes, and he is told about his mask before any reaches him.

### 8.5 Stray shells and the opening

- **Strays.** On maps with artillery a single shell falls somewhere every 15 to 35 seconds, never near a place where men come back. It hurts anybody. It keeps the battlefield alive and the ground changing.
- **The opening shelling.** While the match intro plays, both sides' guns work over the ground in front of each other's lines. Every shell is placed at least 28 m from any soldier. It is scenery that happens to dig.
- **Warships.** At Gallipoli one side's guns are ships offshore. Their shells are a quarter heavier but fall at a shallow angle, so ground behind a steep ridge can't be hit. Finding that dead ground is part of playing the other side.

### 8.6 Zero hour

Attack and defend on the large maps opens with a planned bombardment.

```text
seconds 0 to 25: shells fall on the defenders' first line, one every 0.4 s
                 attackers wait in their trench; defenders go to ground
second 25:       whistles along the whole line; everybody goes over together
then, where the map has one, a creeping barrage:
                 a band of shells 12 m deep starts in front of the attackers
                 and steps 8 m forward every 3 s, onto the first flags
                 attacking bots follow about 15 m behind it and never pass it
then, at Ypres, a box: for 35 s shells fall either side of the flag and behind it,
                 shutting the defenders' reserves out
```

Barrage shells kill anybody, their own side included. A player who runs ahead of the creep dies in it. When a line of flags falls, the guns lift and do the same for the next. Every one of these shells is worked out from the barrage and its number alone, so the picture can show the guns firing in time, and every player's machine agrees.

### 8.7 Mortar

A Gunner may take a trench mortar instead of a machine gun. He sets it up, then aims on a map: turn with the mouse, range with the keys, 30 to 120 m. Seven bombs, one every two seconds, take 2 to 5 seconds to fall. They land in a ring of 1.5 m that widens when he moves the aim or fires and settles again. After each bomb he reads how far off it was. Mortar bombs hurt both sides.

### 8.8 Flares and the dark

Two fields are dark (chapter 12). On them an unlit man can be seen only within a short distance, by bots and players alike. Fires, lamps, shell bursts, a man's own muzzle flash and **flares** light him up. A flare is called like a strike but on its own 20-second clock. It bursts 42 m up, sinks under a parachute for 25 seconds and lights a circle 45 m in radius, for both sides.

### 8.9 Step by step: gas

| Time | What happens |
| --- | --- |
| 0 s | The call, by the steps of 8.2, with one more refusal: not where it would reach a place somebody comes back to. All eight places are fixed |
| 3 s | The first shell bursts with a dull pop. Its **patch** begins |
| 3 to 9 s | The other seven, at the same uneven times as high explosive |
| each patch | grows to full strength in 3 s, drifts 0.3 m a second along the front, and thins out over its last 5 s. It lasts 25 s |
| twice a second | every man on the field is asked: what is the **strongest** patch here? |
| 34 s | The last patch is gone |

```text
strength = density * min(1, 1.3 * (1 - distance / patch radius) + 0.25)
damage   = 12 a second * strength           without a mask
         = 1.5 a second                     with one
```

Patches do not add up: eight on one spot are no worse than one. The caller is credited with enemies who die in it. If it drifts onto his own side, nobody is.

**The mask.** The key starts it, at tick 0. For 30 ticks both hands are at his face: no firing, throwing, aiming or climbing, and a reload waits. At tick 30 it seals. Taking it off takes 15. Changing his mind halfway costs only the half. Until it seals he breathes what is there, so a man who waits until he coughs loses about 12 health.

**A bot** looks every sixth tick. Is there gas within 8 m? He needs 6 to 15 ticks to understand, each man his own number, so that a line does not mask as one. Then he walks out of it: of twelve points round the patch, the nearest one that is clean, with every metre *towards the enemy* counted four times, so that he steps back or aside rather than over the top.

### 8.10 Step by step: the opening bombardment and the creep

Everything in a barrage is an answer to "what does shell number *k* do?":

```text
time of shell k   = start + k * interval
band at that time = where the barrage stands then
place of shell k  = a point in the band, from a fixed scramble of (barrage, k)
no shell          if that is off the field, or within 22 m of where a side comes back
```

No luck is drawn from the battle, so the picture can ask about shells that are still to come and fire the far guns in time, and every machine in an online battle gets the same answer without a word being sent.

An attack on a map with a creep, with the whistle at 25 seconds:

| Time | What the guns do | What the attackers do | What the defenders do |
| --- | --- | --- | --- |
| 1 s | A shell every 0.4 s over the first line, from 4 m in front of its flags to 25 m behind | Stand in their trench. A bot who strays more than 3 m ahead turns back | Each shell that comes down near a bot sends him to the nearest dugout, or behind something that stands between |
| 25 s | Lift off the first line. The creep starts 22 m in front of the attackers: a band 12 m deep, a shell every 0.6 s | Whistles from up to eight men along the line. Everybody climbs out | Come back up. This race is the heart of the attack |
| 28 s and every 3 s | The band jumps 8 m forward | Bots walk up to 15 m behind it and stop there. One who got ahead runs back | |
| on the flags | It stands 6 s on its last line, then falls silent | Go in | |
| then, at Ypres | The box: shells on either side of each flag, at least 20 m from it, and behind | Fight for the flags in the lane between | Nobody can come up from behind without crossing it |
| the line falls | Stop at once. After 3 s, start again 17 m in front of the foremost attacker | | |

**The opening shelling** for the match intro works in the same way, one shell about every half second, turn about on the ground in front of each side. Before each is fired it is checked against where everybody stands; if anybody is within 28 m, that shell is skipped. It ends two and a half seconds before the fight begins.

**A stray** is the one shell that does use luck, from a stream of its own: every 15 to 35 seconds, a random place at least 34 m from both homes and 20 m from where men come back. It then falls by steps 6 to 9 of section 8.2.

### 8.11 Step by step: one mortar bomb

1. He sets the tube down (chapter 14) and his screen becomes a map of what lies in front.
2. The mouse turns the tube. Keys wind the range between 30 and 120 m. The ring on the map is where the next bomb will land. It is 1.5 m at rest and opens as he moves it: 0.1 m for each degree, 0.06 m for each metre of range, 1.6 m for each bomb, to 6.5 m at most. It closes by 2.2 m a second.
3. He fires. Refused within 20 m of where men of either side come back. Otherwise a random point in the ring is the target, on whatever surface is on top there, and the time of flight follows from the range: 2.2 s at 30 m, 5 s at 120. From those two come the three speeds that bring it there exactly:

   ```text
   sideways = distance / time         upwards = height difference / time + 9.8 * time / 2
   ```

4. It really flies that arc, so a roof or a branch in the way stops it.
5. From 1.2 seconds before it lands, those below hear it whistle.
6. It bursts (190 damage, 8 m, friends as well), and he reads the result: "SHORT 6 m · LEFT 3 m", or "ON TARGET" within 2 m.
7. Two seconds after the last, the next. After seven bombs the tube is empty.

### 8.12 Step by step: a flare, and being seen in the dark

1. The call is a place on the map. Each side has its own clock of 20 seconds for it.
2. It climbs for a moment, bursts 42 m up, and hangs under its parachute: for 25 seconds it sinks and drifts along the front, flickering a little and dying at the end.
3. **How light is it at a man?** The strongest of: each flare (`brightness × (1 − (distance / 45)²)`), an open fire within 7 m, an electric lamp, a searchlight, and a shell burst in the last 0.4 seconds, from 0 to 1. Shaded lanterns light the way but give nobody away.
4. That number sets how far off he can be seen: 15 m in the dark, rising to 90 m in full light. A man who has fired in the last second can be seen from 60 m whatever the light. Bots use exactly this. Players see the same thing on their screens, because the picture is lit by the same lights.
5. So the man under the flare is seen, the man who fires is seen, and the man who lies still in the dark 30 m away is not.

**Where it lives:** `src/artillery.ts`, `src/field-glasses.ts`, `src/observation-posts.ts`, `src/telephones.ts`, `src/gas.ts`, `src/shell-kinds.ts`, `src/zero-hour.ts`, `src/opening-shelling.ts`, `src/naval-gunfire.ts`, `src/mortar.ts`, `src/flares.ts`, `src/night.ts`.

## 9. Wounds, death and coming back

### 9.1 Health does not come back by itself

Everybody has 100 health, and it stays where a wound left it. A man can get it back in four ways:

| Way | How much | How long |
| --- | --- | --- |
| Dress his own wound, once a life, below 70 health | up to 90 | 2.5 s, hands full |
| A Medic dresses it | up to 100 | 1.5 s |
| Stand at an **aid post** (28 m behind a flag), after 3 s without being hit | 1 health every 0.2 s | as long as he stays |
| Stand by a Medic's **bandage bag** | 1 health every 0.3 s | until its 200 run out |

A Medic may dress himself as often as he likes.

### 9.2 Down but not dead

A hit that would kill may leave a man **down** instead: lying wounded, able to crawl slowly and, with a pistol, to shoot. This happens once a life, and only if the blow did no more than 130 damage and was not a head shot, a blade, gas or fire. In practice a rifle round to the chest leaves a man down and one to the head does not.

- He bleeds for 25 seconds and then dies. More damage kills him at once.
- A friend who reaches him bandages him in 4 seconds (a Medic in 1.5), and he gets up with 30 health (70 from a Medic).
- A friend may drag him to cover first.
- A player may give up at once by holding a key for a second. Waiting is never forced.

Bots do this for each other and for players. One bot within 35 m goes to each man down (a Medic within 60). When nobody is near enough, two bots come with a **stretcher**: they lift him, which stops the bleeding, and carry him home. He is back in the fight at once, without a death.

### 9.3 Death to return

```text
0 s     he falls; the camera leaves his eyes
        the killcam: the last 2 s from behind the killer (a click ends it)
        meanwhile he may change class and choose where to come back
5 s     he is back, unhurt and safe for 3 s or until he fires
```

**Five seconds, for everybody, everywhere**: both sides, bots too, every map, every mode. When an attack is too easy or too hard, the answer is to move where each side comes back, then to change the attackers' number of men and time. It is never a longer wait.

The killcam is made from what the player's own machine was already shown. It gives away nothing about where the killer went next, and costs the server nothing.

### 9.4 Where he comes back

The place depends on the mode.

- **Domination:** at his side's end of the map, or behind a flag near his own end that his side still holds. A player chooses; a bot takes whichever is nearer its objective.
- **Attack and defend:** both sides' places move up or back as each line falls.
- **Small maps:** there are several fixed corners, and he gets the one whose nearest enemy is furthest away.
- **In public battles** a player may also come back beside a squadmate, unless that man is under fire or has an enemy within 20 m.

Then the exact spot is found:

```text
his place in the line = his number in the side, 2.4 m from the next man, rows 2 m apart
if it is in a wall, in a flag's ring, or in front of a tank: look nearby
if an enemy within 110 m can see it:
    try 3, 7, 12 and 18 m along, and 5 and 9 m behind
    take the first nobody can see, else the one seen from furthest away
```

On trench maps he comes up in the trench where there is one near enough.

### 9.5 Limited men

At the end of a battle, and for attackers throughout an attack, coming back costs the side one **reinforcement**. At none, the dead stay dead. Chapter 11 has the numbers.

### 9.6 Step by step: from the wound to the fight again

**1. The hit that is enough.** A rifle round takes a player's last health at tick 2000. Three questions decide between *down* and *dead*:

```text
has he been down once already in this life?                      -> dead
was it the head, or a blade, gas, fire or a fall?                -> dead
was the one hit worth more than 130?                             -> dead
otherwise                                                        -> down
```

**2a. Down.** His health is set to 20, which only means "alive": any further hit kills. He lies, may crawl at 0.7 m/s, and has only his pistol. Enemies leave him alone, unless he fires; then for two seconds he is a target like any other. His bleeding ends at tick 2750 (25 seconds), and that tick moves back by one for every tick in which somebody is tending or carrying him.

- **Who comes?** Twice a second each wounded man without a helper gets one: the nearest free bot within 35 m who is not in a fight. A Medic counts as if he were at a third of his distance, and comes from 60 m. He runs by the route. If an enemy has a clear line on the spot, he first drags the man 6 m to the rear. If he comes no nearer for 3 seconds, he gives up, and another is asked.
- **What does helping mean?** Holding Use within 1.7 m. Standing still, each tick counts towards the bandage (120 ticks, a Medic 45). Moving, he drags him along about a metre behind, and the count waits. Let go, and the count starts from nothing.
- **A stretcher** is sent when no single man can come. The two nearest free bots within 70 m walk to his head and his feet, lift him in a second and a half, and carry him at 2.2 m/s straight back towards where his side comes back. Within 4 m of it he is in the fight again at once, in a new life but without a death and without costing the side a man. If a bearer falls, the stretcher falls, and the bleeding goes on.
- **Up again:** 30 health (70 from a Medic), and the gun he had.

**2b. Dead.** In the same tick: his weapon falls; his killer gets the kill, and everybody who hurt him in the last seconds an assist; the news says who and with what; and his return is set for tick 2150.

**3. What he sees while he waits.**

| Ticks after | On his screen |
| --- | --- |
| 0 to 50 | His own eyes as he falls, going dark |
| 50 to 150 | **The killcam.** His page has kept the last three seconds of everything it was shown about every soldier. It plays two of them again with the camera over the killer's shoulder, at a third of the speed in the moment of the shot, and with a little left over to see him fall. If he was killed by a shell, by himself, or by somebody his page never saw, there is none |
| any time | A click ends it. He may pick a class and a place |
| 150 | Back |

**4. Coming back.** When his tick has come:

```text
if his side's men are limited and none are left: he stays dead and watches
take one from the pool, if it is limited
give him the class he chose, with full pouches
find the place                                (below)
health 100, nothing in his hands, no wounds, no fear, on his feet, facing the enemy
nobody can hurt him for 90 ticks, or until he fires or throws
```

**5. The place.** The first of these that gives an answer wins:

1. a squadmate he chose, if that man is alive, on foot, not hit lately and has no enemy within 20 m;
2. a forward place behind a flag: the one a player chose, or for a bot the nearest to where he is going;
3. on the smallest maps, whichever of the side's corners has its *nearest* enemy furthest away;
4. his own place in his side's line.

For the line, he first tries his own place. How many enemies within 110 m could draw a clear line to his chest there? If any, he tries the places 3, 7, 12 and 18 men along to both sides, then 5 and 9 m behind, and takes the one the fewest can see, stopping at the first that nobody can. At most 260 such lines are drawn in a tick, for everybody who comes back in it. And a place that has no way out, because a shell cut the trench, is passed over.

**6. First seconds.** Bots don't turn on a man who has just come back, or he would be shot the instant his protection ended.

### 9.7 Step by step: getting health back

| Way | The count behind it |
| --- | --- |
| Dress himself | Use held for 75 ticks with no one to help in reach. Below 70 health only, once a life: health becomes 90 |
| A Medic to another | Use held for 45 ticks within 1.7 m: health becomes 100 |
| An aid post | Within 4 m, on his own side's, and 90 ticks since the last hit: 1 health every 6 ticks |
| A bandage bag | The same with 1 health every 9 ticks, and one less in the bag each time |

Each count starts again from nothing if he lets go, moves off or is hit out of it. None of them runs by itself while he hides.

**Where an aid post stands** is worked out once from the map. Start 28 m behind the flag towards home (or 70% of the way, if home is nearer than that). Look at every spot within 10 m, and choose the one that is level, dry, out of the wire and lowest below the ground around it. Only the posts of flags that can change hands just now are open, so they move on with the front.

**Where it lives:** `src/downed.ts`, `src/medic.ts`, `src/aid-posts.ts`, `src/bandage-bag.ts`, `src/stretcher.ts`, `src/killcam.ts`, `src/sim/spawning.ts`, `src/safe-spawn.ts`, `src/spawn-front.ts`, `src/deployment.ts`, `src/respawn-spots.ts`, `src/player-squads.ts`.

## 10. Classes and what they carry

### 10.1 Three slots

Every class has the same three slots, so a player can learn them quickly:

1. a **main weapon**;
2. a **pistol**, for those whose main weapon is slow, heavy or not in hand;
3. one piece of **equipment** that nobody else has.

On top of that, everybody has two grenades and one smoke.

| Class | Main weapon | Pistol | Equipment | The reason to pick it |
| --- | --- | --- | --- | --- |
| Rifleman | Bolt-action rifle | – | 3 rifle grenades | Good at everything. New players start here |
| Assault | Self-loading rifle | – | Bag of grenades (4 in all) | Shoots fast up close |
| Sniper | Scoped rifle, or the ANZAC periscope rifle | yes | The scope | Kills from far away. Each man he hits is marked for his whole side for 6 s |
| Gunner | Light machine gun, or a mounted gun or mortar he sets up | yes | Ammunition box | Holds a flag. Friends within 8 m are resupplied |
| Medic | Bolt-action rifle | yes | Bandages | Dresses wounds and raises the fallen fast |
| Engineer | Bolt-action rifle and charges | – | Tools: wire cutters, sandbags, wire | Builds, cuts, blows up |
| Engineer, anti-tank | Anti-tank rifle | yes | Charges | Where tanks fight |
| Spy | Pistol and trench knife | – | The enemy's coat | Walks among the enemy |

Each class also has a cloak of its own cut and colour and one large shape (a pack, a bag, a coil of wire), so it can be told apart across a field.

The **periscope rifle** is ANZAC's own, for Gallipoli. Aimed, it lifts the sights and barrel above his head, so that he shoots over the parapet from the trench floor with only the frame showing.

The armies issue different guns for each slot (appendix A). Some maps leave kits out: no light machine guns in 1914 or at Gallipoli, no mortars in 1914, no anti-tank rifle where there are no tanks.

**What bots carry.** Most are riflemen. In a side of 40, about two each are snipers, mounted-gun crews, mortar men, medics or engineers, and two carry light machine guns. No bot has a self-loading rifle, and dead bots drop only ordinary weapons or a trench club. Automatic weapons were rare in the real war, and when bots had many, players felt they were being mown down by them.

### 10.2 The ammunition box

The box works by standing near the Gunner. A friend in reach gets a magazine every 3 seconds, a grenade every 30, and an Engineer gets something to build with every 15.

### 10.3 The Engineer's work

He has **four supplies** a life. All of it is done standing still, with Use or through a small build menu.

| Work | Supplies | Time | Limit |
| --- | --- | --- | --- |
| Sandbag wall | 1 | 2 s | 10 standing for his side |
| Barbed wire | 2 | 3 s | 8 standing for his side |
| Put a broken sandbag wall back where it stood | 1 | 3 s | – |
| Cut a length of enemy wire | 0 | 2 s | – |

Past the limit his side's oldest comes down as the new one goes up, a bot's before a player's. Nothing can be built within 22 m of a place somebody comes back to, within 4 m of a flag, or so that it shuts a passage completely: bots do not climb walls, and the map must never be walled up.

**Wire** slows anybody to 1.8 m/s and cuts those who cross the *enemy's*: 3 health every fifth of a second he moves in it, but never below 25. It never kills and never stops him. A gap an engineer cuts is marked on his side's map, and its bots make for it.

Bot engineers build and mend too, at quiet flags their side holds, except on Railhead where new players start.

### 10.4 The Spy

1. He finds a **fallen enemy** and holds Use for 3 seconds with no enemy within 14 m looking on. He now wears that army's coat and carries its rifle.
2. Enemy bots leave him alone. Enemy players see no blue patch on him and no mark over him. That is how a player can catch a spy: *an enemy in our cloth with nothing on him that says friend.*
3. Near him, a bot grows **suspicious**. Its doubt rises with closeness, and faster if he runs, crouches, aims or works. It fades when nobody looks. He sees a mark over anybody who is beginning to wonder. At full doubt the bot calls him out and everybody near turns on him.
4. In the coat he may cut the enemy's telephone line (3 s), set a bomb under a gun (2.5 s, one a life, 7 s fuse), or use the knife from behind. If nobody sees the knife, he keeps the coat.
5. Firing, being hit, touching a flag or climbing into anything takes the coat off for good.

A side has at most two player spies. Now and then, in battles of 12 a side or more, a bot plays one on a side where no player does. He must play fair: the news tells of him as he puts the coat on, his boots sound like an enemy's, he only walks, and he stays two seconds behind a player before he strikes.

### 10.5 Mastery: one choice for a class

Doing a class's own work, never scoring, unlocks a choice that **swaps one thing for another**. None may be simply better, and each was played against the standard kit by bots before it shipped. Bots, missions and training keep the standard kit.

| Class | Earned by | He gains | He gives up |
| --- | --- | --- | --- |
| Assault: trench gun | 5 kills within 15 m | The pump-action shotgun | His rifle, and two grenades |
| Sniper: light scope | 5 kills with a scope | Sights up in half the time, no glint | Half the zoom; no stomach-shot kill |
| Gunner: supply man | 10 friends resupplied | Box reaches 16 m | A third of his own rounds |
| Medic: bandage bag | 5 friends dressed | A bag to put down that heals all who stand by it | Dressing himself as often as he likes |
| Engineer: big charge | 5 walls blown down | One much larger charge | The other charge |

### 10.6 Gun fittings

Kills with a *type* of gun earn fittings for that type. One can be fitted at a time.

| Fitting | Kills | He gains | He gives up |
| --- | --- | --- | --- |
| Sling | 10 | Runs 7% faster | The sights come up a fifth of a second slower |
| Bigger magazine | 25 | Twice the rounds (half as many again for self-loaders and light machine guns) | Reloads take that much longer |
| Magnifying sight | 50 | One and a half times the zoom | The sights come up a fifth of a second slower |

The four types are bolt-action rifles, self-loading rifles, scoped rifles (no magnifying sight) and light machine guns (no magnifying sight).

### 10.7 Weapons lying about

- **Dropped weapons.** Every man's weapon falls when he dies, tumbles as a solid thing and lies there for up to three minutes. Anybody may swap his for it.
- **Close-quarters weapons.** Near every flag, in the most shut-in ground, lie a trench gun, a trench club or a submachine gun. A taken one is back a minute later.
- **The flamethrower.** On most maps one kit waits in each side's front trench. It has 8 seconds of fuel and reaches 12 m, sets wood alight, and makes its bearer a target. A flame does 30 health a second while it touches, and a burn goes on for a second after. An empty one is dropped, and a new one is there two minutes later.

### 10.8 Step by step: sandbags and wire

1. The Engineer opens the build menu. A see-through wall stands on the ground in front of him, turned to the nearest side of the map's grid, green where it may stand and red, with the reason, where it may not.
2. **May it stand here?** Each time he moves it, in this order: has he the supplies; is it in reach; is it 22 m clear of where either side comes back and 4 m clear of the flag; is the ground level and dry; is anything or anybody in the way; and for a wall, is there room for a man to pass at one end or the other.
3. He confirms, and his hands are busy: 60 ticks for a wall, 90 for wire. A step, a shot or a blow breaks it off. Nothing is used up until it is finished.
4. At the last tick the questions of step 2 are asked again, because the field may have changed. Then the supplies go, and a new box stands in the world: bullets, blast, bots' routes and sight all know of it from that tick, because they ask the same list of boxes as for everything else.
5. Are there now eleven walls of his side? The oldest made by a bot comes down. If there are none of those, the oldest.
6. A wall has hit points like any other thing and breaks by the rules of chapter 13. Standing by what is left of it with Use held for 90 ticks, an Engineer puts it back for one supply, unless the ground under it has sunk by more than a metre.

**In the wire.** Every sixth tick, each man who is moving inside the *enemy's* wire loses 3 health, down to 25 and no lower. His speed is at most 1.8 m/s. Three metres of it therefore cost him 24 health and nearly two seconds in the open, and that is the whole point of it. Cutting a length takes 60 ticks; the gap is then drawn on his side's map, its bots count that way as free, and the first five friends who use it bring the Engineer credit.

### 10.9 Step by step: resupply

Every 90 ticks, each man asks for the nearest living Gunner of his side within 8 m (16 with the supply-man choice). Found, he gets one magazine of rounds for what he has in his hands, up to what he set out with; one grenade, if 30 seconds have gone by since the last; and an Engineer one supply every 15. Two Gunners give no more than one.

### 10.10 Step by step: a spy's life

**1. He needs a coat.** An enemy has fallen; his body lies with his rifle. The spy stands within 1.9 m and holds Use for 90 ticks. Each of those ticks asks: does any enemy within 14 m have him in plain view (within 60° of ahead, nothing between)? If so, the count goes back to nothing.

**2. He has it.** His army changes to theirs for everybody who looks at him. His *side* does not. Bots that were aiming at him have lost him. He has the dead man's rifle.

**3. Doubt.** Ten times a second, for each enemy bot within 10 m who has him in plain view:

```text
growth a second = 0.16 at 10 m, rising to 0.85 face to face
                * 1.8 if he runs, 1.4 crouched, 1.5 aiming, 2.2 at work
                * 0.6 if the bot is in a fight of his own
                * the bot's level (0.6 easy, 0.9 normal, 1.2 hard)
at 0.4   the bot turns to look at him, and the spy sees the mark over that man
at 1.0   he calls out: the coat is off, and everybody within 16 m turns on him
out of sight for a second: doubt fades by 0.15 a second
```

At a walk, 5 m away, a normal bot therefore needs nearly three seconds to become sure. At 9 m he needs six, which is longer than it takes to walk past.

**4. His work.** Telephone line: 90 ticks with Use. Bomb under a gun: 75 ticks, then seven seconds until it goes off. The knife: the takedown of chapter 6, and then one more question: does anybody *else* within 16 m see it? If not, the coat stays on.

**5. It ends** with a shot, a wound, a flag, a gun or a seat, or doubt at 1. Everybody near hears, and he is a man with a pistol among his enemies. He needs another body.

**Against a player** nothing is computed. He sees a soldier in his own army's coat with no blue patch. That is the clue, and it never lies.

**When a bot is the spy.** From a minute and a half into the battle, a side without a spy may send one fallen rifleman back as one, and the next no sooner than two minutes after he dies. He fights like anybody until an enemy falls within 28 m in a quiet moment. In the coat he takes the first of these that is near enough: the telephone (110 m, at most every four minutes), a gun (70 m), a man's back (60 m). He only walks. Coming up behind a player, he waits two seconds within 7 m before he strikes, and then leaves that player alone for two and a half minutes.

### 10.11 Step by step: the flamethrower

1. Use within 1.8 m of the kit. It takes the place of his main weapon, which comes back when he lets it go. 240 ticks of fuel.
2. The trigger held: each tick uses one. A jet goes out along his sights to 12 m, or to the first wall or plate.
3. Every enemy inside it (30 cm wide at the nozzle and growing to 1.3 m) whom a line from him can reach loses 1 health that tick and burns for 30 ticks more at 0.2. So two seconds in the jet are 60, and the fire afterwards 6.
4. Every bot within 16 m of him, or 4 m of where the jet ends, is *threatened* for a second and a half, and runs to whichever of eight points round him is furthest off or behind something.
5. Three times a second the jet does 8 damage to what it touches. Wood burns (chapter 13).
6. Empty, or dead: the kit falls. One with fuel lies there for a minute. Two minutes after it fell, a full one is back in the trench.

### 10.12 Step by step: a weapon changes hands

1. A man falls, and his weapon leaves his hands at the speed he had, with a little push away from the shot. It tumbles as a stiff bar: each tick both its ends are tested against the ground and boxes, it bounces, slides and comes to rest. Which way it tumbles comes from his number and the tick, so it lies in the same place on every screen.
2. What falls is not always what he held: a bot with an automatic gun of the rarer kinds leaves something plainer, and one bot in ten also drops a trench club.
3. It keeps the rounds it had. Somebody who holds Use near it swaps his own for it, and his own lies there in its place.
4. After three minutes it is gone. At most 40 lie on the field at once, and a new one past that takes away the oldest.

### 10.13 Step by step: a sniper's shot

1. **Up** with the sight: half a second. For the first 0.8 seconds the crosshair is still settling and swings 1.7 times as wide as it will.
2. **The wander.** The crosshair drifts by itself in a slow figure. How wide:

   ```text
   0.34° standing (60 cm at 100 m)
   x 0.62 crouched, 0.3 with the barrel on a parapet or sill, 0.22 lying
   x 1.9 while he walks      + up to 60% the worse he is wounded
   ```

   It is a real movement of his aim, as if the mouse had moved, so the round always goes where the crosshair is. He can lean against it with the mouse.
3. **Hold the breath.** In a third of a second the wander falls to an eighth, and stays there for 4½ seconds. Past that his arms shake, 1.7 times the normal wander, until he lets go. His lungs fill again in about three seconds, and he needs two fifths of a breath to hold it again.
4. **The shot** is like any other (5.9). The wander jumps to nearly double and is gone 0.7 seconds later.
5. **If the man lives** he is marked for the sniper's whole side for 6 seconds.
6. **The price.** His glass glints for enemies he looks toward, so they can find him.

### 10.14 Step by step: the periscope rifle

1. While he aims, the frame rises over 12 ticks: sights and muzzle end up 0.9 m above his eye, and stop earlier under a roof.
2. From the floor of a 2.4 m trench he now sees and shoots over the parapet. The round starts up there, not at his shoulder. Everything else about the shot is the same, but for a loose aim (0.4°), since he lays it from a picture in a mirror.
3. All the enemy can see of him is that mirror, 13 cm round. A round through it breaks it, and the rifle is an ordinary one until his next life.
4. Bots don't carry it.

**Where it lives:** `src/soldier-classes.ts`, `src/loadouts.ts`, `src/issued-kits.ts`, `src/class-mastery.ts`, `src/mastery-deeds.ts`, `src/gun-fittings.ts`, `src/ammo-box.ts`, `src/engineer-works.ts`, `src/repair.ts`, `src/spy.ts`, `src/bot-spy.ts`, `src/weapon-drops.ts`, `src/close-quarters.ts`, `src/flamethrower.ts`.

## 11. The modes

### 11.1 Flags

Most modes are fought over **flags**. A flag is a point with a ring of 6 m round it. A man counts at it if he is inside the ring, on about the same level, on his feet, and nothing solid stands between him and the pole. So a man on the bank above does not take the flag in the trench below. Men in tanks, wounded men, men in mid-climb and spies in a coat do not count. In a town, the flag of a great building is taken from any room of it.

A flag has a control value from −1 (red) to +1 (blue).

```text
each tick, for each flag in play:
  men of both sides in the ring  -> contested: nothing moves
  men of one side                -> control moves towards that side
       by 1 / captureTicks, times (1 + 0.25 for each further man, at most 2)
  at 0 an enemy flag becomes nobody's; at the far end it is theirs
```

One man takes a neutral flag in 15 seconds and an enemy flag in 30. Five or more do it in half the time. In attack and defend the number of men makes no difference, and each map sets its own time (7 to 15 seconds).

### 11.2 Domination

Every flag is open all the time. Every 3 seconds, each flag a side holds without contest gives it **1 point**. First to **450** wins (900 on fields with seven flags or more), or whoever is ahead after **9 minutes**.

### 11.3 The final phase and reinforcements

In domination and capture the flag, coming back is free until the **final phase**. It starts with two minutes left, or when a side reaches 80% of the score limit. From then on each side has a pool of one return per soldier. At none, the dead stay dead, and a side with nobody standing and nothing left loses at once. Everybody is told when it starts and when a pool runs low, and bots stop charging when theirs is low.

It gives the last minutes an edge, and stops a beaten side from holding out behind an endless supply of men.

### 11.4 Attack and defend

One side attacks, the other starts with every flag.

- Flags are grouped into **phases**, from the front line to the rear. Only the open phase's flags can change hands.
- **Every** flag of a phase must fall, and then they all lock for the attackers and the next phase opens.
- The attackers have a clock and a pool of men. Each phase taken adds to both. Defenders return without limit.
- As a phase falls, both sides' spawn places move. The attackers always come back at least 40 m short of the nearest open flag, so that they arrive as a wave and not as a trickle on top of it.
- The attackers win by taking the last phase. The defenders win if the clock runs out, or if the attackers' pool is empty and their last man falls.

Times and pools for each map are in appendix B.

**The lull.** When a flag falls, the big maps go quiet for 18 seconds. Bots stop shooting unless shot at, dress wounds, fetch in the wounded, and form up again on both sides of the next flag. The clock waits. In the last seven seconds the guns open, and the attack goes over together. Players may do as they like. Without the lull a battle is one unbroken noise, and no moment stands out.

**The counterattack.** At Ypres' last flag, the first attackers to get near it are met by a whistle: the defenders nearest charge with the bayonet.

**Short scenes.** On Spring Offensive, when a whole line has fallen, four seconds of film show the men who took it, by name, and then the ground ahead. Everybody is frozen and safe, and every clock waits. A solo player can skip it.

### 11.5 Lanes

With phases, a whole line of flags must fall before anybody can move on. On a wide map that becomes two crowds shooting at each other. **Spring Offensive** and **Mons** use lanes instead.

```text
each lane is a file of flags from front to rear
only a lane's front flag can be taken
when it falls:
   the next in that lane opens at once, whatever the other lanes are doing
   the one just lost can be won back for 60 s, then it locks
   if it is won back, the lane steps back
the attack wins when every lane is through
```

Each lane has its own spawn places. A lane that breaks through early can turn on its neighbours from the side. That is the point of it. A player can choose his lane when he comes back.

### 11.6 Jobs at flags

Standing in a ring is not the only way to take ground. On Spring Offensive's south lane, each flag asks for something different.

| Flag | The job | In detail |
| --- | --- | --- |
| Sunken lane | **Clear the road** | Hold Use at each barricade: 15 s for one man, up to three can help, an engineer counts as two, and an engineer's charge does it at once |
| Windmill crossroads | **Bring up the tank** | It rolls only with a man of its side on foot within 14 m. Those beside it mend it. It is there when it reaches the crossroads |
| Railhead | **Blow up the railway gun** | Hold Use for 4 s to set a bomb. The defenders have 25 s to pull it out the same way |

The flag falls when the job is done. If three minutes go by, standing in the ring works too, so an attack can never be stuck. Bots do all of these and try to stop them. A nearby player is left to do a job himself for the first half minute. Each job must be one a player can learn by watching the bots.

Other jobs have been built for the other lanes (cutting a telephone cable, clearing houses, carrying maps, blowing up a kiln, breaking a pillbox) and are on trial.

### 11.7 Capture the flag

Each side has several flags on stands and **one** place to bring captured ones.

- Touch an enemy flag to take it. Carry it to your own drop point to score.
- **The carrier needs both hands.** He can't shoot, sprint or ride in a tank. He may ride in the motorcycle's sidecar. His friends must protect him.
- If he falls, the flag drops. A friend of the carrier who touches it carries on. An owner who touches it sends it home at once. Left alone, it goes home after 20 seconds.
- A captured flag's stand is empty for 30 seconds, and then it has a flag again.
- **First to 10**, or whoever leads after 8 minutes. If level, the next capture wins, within two minutes more. Some maps set a lower number.

Having three stands a side stops defenders from all sitting on one.

Bots are given parts twice a second: the carrier, up to five men in places round him, a few to run down an enemy carrier, somebody to touch a dropped flag, about three squads in five to raid, and the rest to guard.

### 11.8 Changing Orders

One match on Spring Offensive, 24 a side, in which the objective changes. Five orders come one after another with a 15-second pause between them, and the first side to win three wins.

| Order | How it is won | At most |
| --- | --- | --- |
| Hold | Hold one flag for 65 seconds in all before the enemy does | 160 s |
| Raid | Blow up the enemy's great gun (4 s to set the charge, 20 s for the enemy to pull it out) | 130 s |
| Defend | One side holds a flag until time runs out | 110 s |

A win is pressed home: the side that won an order attacks in the next raid, and each side raids once.

### 11.9 The end of a battle

When a side wins, the battle plays out for 12 seconds. Scoring stops. Nobody can be hurt. The last rifles fall silent one by one over about three seconds. Bots of the beaten side throw down their weapons and raise their hands; winners cheer, or guard a prisoner near them. Players can walk about among them. Then the results appear.

### 11.10 How long

Domination runs 9 minutes, capture the flag 8, and every attack is set to finish in 8 to 10. An attack is balanced with bots playing many battles against each other. What is changed, in this order: where each side comes back, how many men stand in the defenders' line, how fast a flag falls, the attackers' pool, and their clock. The aim is that neither side wins nearly always. It is not an exact half.

### 11.11 Hold the Line (built, switched off)

A mode against ever larger waves of attackers exists in the code and its tests, but players are not offered it.

### 11.12 Step by step: one flag, one tick

At the end of every whole tick, when everybody has moved and every round has flown, each flag that is in play is looked at.

1. **Who is there?** Every living soldier is tested against the flag: within 6 m of the pole, feet within 1.1 m of the flag's own floor, and a clear straight line at knee-to-waist height (0.9 m) from him to the pole. He is left out if he is down, in a tank, climbing, hopping, falling, in an enemy coat, or a prisoner. For a flag that belongs to a whole building, being inside the building is enough.
2. **Both sides there?** The flag is *contested*. Its control stays exactly where it is, and it pays nobody any points.
3. **One side there?** Control moves towards that side by `speed / captureTicks`.
4. **Passing the middle.** When control crosses 0 the old owner loses the flag and nobody owns it. Its points stop at once.
5. **Reaching the end.** At full control the side owns it. Every one of its men in the ring gets a capture, the news goes out, and bots and spawn places use the new owner from the next tick.

A worked example. Blue owns a flag (control +1). Three Germans walk in and the last defender falls.

```text
speed             = 1 + 0.25 x 2 = 1.5
per tick          = 1.5 / 450    = 1/300
from +1 to 0      = 300 ticks    = 10 s   -> nobody's; Blue's points stop
from 0 to -1      = 300 ticks    = 10 s   -> red
```

If a British soldier jumps in at the 8th second and lives for 5 seconds, the Germans lose those 5 seconds but not what they had. If all three Germans leave, control also stays where it is: a flag does not drift back by itself.

### 11.13 Step by step: the order things are settled in

Two things can happen in the same tick (the last flag falls as the clock runs out), so the order is part of the rules.

```text
1  flags move
2  each side's news of the flags is brought up to date (the crater map)
3  every 90th tick: a point for each uncontested flag; then stop at the limit
4  a counterattack is due?
5  the mode's own rules: phases, lanes, orders, jobs, mission, reinforcements
6  a short scene starts or ends
7  clock and score limit
8  is there a winner? -> 11.20
```

So a flag that falls in the last tick counts, and a phase taken in the last tick adds its time before the clock is looked at.

### 11.14 Step by step: the final phase

1. Each tick the game asks: are there 120 seconds or fewer left (or a quarter of a short battle), or has a side 80% of the points it needs?
2. The first time the answer is yes, each side gets a **pool** of one return per soldier (four on Railhead). A horn and a line of text tell everybody.
3. Each time somebody comes back, his side's pool loses one. Waiting out the five seconds costs nothing. Only the return does.
4. At a quarter of the pool, and never fewer than three, the side is told its men are nearly spent. Its bots stop starting charges.
5. At zero, whoever falls stays down. He watches a friend instead of coming back.
6. When a side has no pool and nobody alive, it has lost, whatever the score says. If both reach that in the same tick, the score decides.

### 11.15 Step by step: a phase falls

On a battlefield with phases, with two flags open and the attackers in the second one's ring:

1. The second flag reaches full control. Both open flags now belong to the attackers.
2. Both **lock**. No defender can take them back.
3. The phase number goes up, and the next flags open.
4. The clock gets its bonus: `deadline = the later of (deadline, now) + seconds for this phase`.
5. The attackers' pool gets its bonus: so many men for each soldier in the side.
6. Shelling on the old line lifts and moves to the new one.
7. Both sides' spawn places move (chapter 9 says how the exact spot is chosen). The attackers' are pushed back until they are at least 40 m short of the nearest open flag.
8. The **lull** starts, unless the last one ended less than 30 seconds ago.
9. If that was the last phase, the attackers win instead of all this.

**The lull, second by second.**

| Time | What happens |
| --- | --- |
| 0 s | The deadline moves 18 s later, so nobody pays for the quiet. Stray shells and new charges stop |
| 0 to 18 s | A bot fires only if an enemy is within 10 m, he was hit in the last 4 s, or he is badly suppressed. He goes no nearer than 36 m to an enemy flag (a tank 60 m) |
| | Anybody below 90 health dresses his wounds again. Bots look for wounded half as far again as they usually do |
| 11 s | The guns open on the next line, if the map has a bombardment |
| 18 s | The whistle. Charges are allowed again, and both sides go back to their ordinary orders together |

**The counterattack at Ypres.** The first time an attacker comes within 4 m of the last flag's ring, a clock of 1.5 seconds starts. Then the game finds the defending rifleman, within 40 m of the flag, who has most friends round him. If he has more than two, he blows his whistle with that flag as the goal, and the charge runs as in section 6.8. It happens once.

### 11.16 Step by step: one lane

Take the north lane, whose files are A, D and G from front to rear. Only A is open.

1. **A falls.** D opens in the same tick, whatever the other lanes are doing. The attackers are paid A's time and men.
2. **A stays open for 60 seconds.** Both flags can now be fought for.
3. **Nobody retakes it:** at 60 seconds A locks, unless there are men of both sides in it, in which case it waits for the fight to end. Only now do the spawn places of this lane move forward.
4. **Or the defenders retake A** within the minute. The lane steps back: D closes and is put back wholly in the defenders' hands, however far it had gone. When A falls for the second time it pays nothing.
5. **D falls while A is still open:** A locks at once.
6. **The last flag falls:** it locks at once and the lane is finished. Its men are spread over the other lanes as they come back.
7. All lanes finished: the attackers win.

**Which lane is mine?** The one the player picked on the map. Failing that, the lane his squad is ordered to. Failing that, his number decides in turn, so the lanes fill evenly.

**Where do I come back?** In my lane, behind its front line. If an enemy stands within 18 m of that place, one step further back.

When only one lane is left, the defenders still spread out over the field's width, so that one narrow lane does not become a wall of men.

### 11.17 Step by step: the three jobs

**Clear the road.** The barricade is three pieces, and each goes as a third of the work is done.

```text
each tick, for the first barricade still shut:
  hands = men of the attack holding Use within 1.8 m of it, an engineer counting 2
  work  = work + min(hands, 3)
  at 150, 300 and 450 a piece of it falls
  an engineer's charge that bursts within 2.5 m: work = 450 at once
when all barricades are open: the flag is the attackers'
```

One man: 15 seconds. An engineer with one friend: 5 seconds. Work is kept when a man stops, and shells do nothing to it.

**Bring up the tank.**

1. The attackers' tank will not go on unless a friend on foot is within 14 m.
2. Each man walking beside it, four at most, mends 0.12 points of hull a tick: 3.6 a second. One that has lost its track rolls again at half strength.
3. If its driver has been hit, somebody climbs in after 3 seconds.
4. When it is within 13 m of the crossroads with a friend near, the flag falls. Those walking with it get the capture.
5. If there is no tank (tanks are off, or it has just been lost), the ring works like any other flag until there is.

**Blow up the gun.**

1. An attacker holds **Use** by the gun for 120 ticks. Letting go for less than 12 ticks is forgiven. Two men cannot work on it at once.
2. The fuse burns for 25 seconds, and both sides are told.
3. A defender holds Use for 120 ticks: the bomb is out, and it starts again from step 1.
4. Or the fuse runs out: a blast of 220 points within 9 m, the gun is wrecked, and the flag falls.

**For all three:** the clock of a job starts when its flag opens. After three minutes the ring works as well. If men in the ring take the flag first, the rest of the job clears itself. Bots leave the job alone for the first 30 seconds while a player of their side is close. After that the nearest few are sent: 2 to a barricade, 4 to walk with the tank, 6 to set the bomb with 8 to keep the enemy off, and 3 defenders to stop it. They are picked again twice a second, and a man already on his way counts as 6 m nearer, so that the work does not pass back and forth.

### 11.18 Step by step: one flag carried home

1. **Taken.** A man who touches an enemy flag on its stand (within 2.2 m) and has none already becomes its carrier. If two touch it in one tick, the nearer has it.
2. **Each tick, before he moves, his orders are cut down:** no fire, aim, reload, blow, throw, sprint, lying down, change of weapon or setting up a gun. Walking, hopping and climbing stay, because a trench can't be crossed without them.
3. **His side's bots react** at the next half second. The five nearest within 40 m take places round him: one 5 m ahead, two beside, one behind, one ahead and to the side. In open ground one of them throws smoke 9 m in front of him.
4. **The enemy's bots react too:** the four nearest (two on a small side) run him down.
5. **He falls,** or is only wounded: the flag lies where he was. A friend of his who touches it picks it up and goes on. One of its owners who touches it sends it home at once. If both touch it in the same tick, the owners have it. After 20 seconds it goes home by itself.
6. **He gets there:** within 3.5 m of his own side's drop point, one point. The stand he took it from stays empty for 30 seconds.
7. **Level at full time:** overtime, up to two minutes. The next capture ends the battle in that tick.

**How bots raid.** About three squads in five raid. They all go for the **same** enemy flag, and every 40 seconds they all change to the next, since a few men at each of three flags achieve nothing at any. Each party throws smoke 14 m ahead as it leaves its own front trench. In a raid a bot keeps walking while he shoots, and doesn't turn back for an enemy he has already passed. One who has not moved 0.6 m in a second steps sideways for a second and a half, left and right in turn.

### 11.19 Step by step: a round of Changing Orders

1. **Pause, 15 s.** Everybody is told the next order and its flag, and walks there. Nothing counts yet.
2. **Hold.** Each tick in which a side owns the flag uncontested adds one to that side's count. 1,950 (65 seconds) wins. At 160 seconds whoever has more wins. If they are level, up to a minute more is played, and then the side whose men stand nearer has it.
3. **Raid.** The side that won the last order attacks. Four seconds of **Use** at the enemy's great gun sets the charge. Twenty seconds later it goes up and the raid is won, unless a defender holds Use for four seconds first. If the 130 seconds end while a charge is burning, it is allowed to burn down.
4. **Defend.** The flag by that gun, for 110 seconds. The side that lost the raid attacks it. Taken once, it is won.
5. **The other raid.** Now the side that has not raided yet attacks.
6. After each order the flag is settled on the winner and the count goes up. At three, the battle is over.

### 11.20 Step by step: the last twelve seconds

1. A winner is decided. Scores freeze. Blows half struck and grenades half thrown are cancelled. Called strikes and charges are cleared away.
2. From this tick nobody loses health.
3. Each bot has his own number, and by it he stops firing at some point in the first 80 ticks. So the noise dies away instead of being switched off.
4. Between 14 and 50 ticks after his last round, a beaten bot throws down his rifle and raises his hands. A winner cheers. A winner within 9 m of a beaten man covers him instead.
5. Up to 12 thrown-down rifles within 40 m of a player are real objects on the ground.
6. A player who was lying wounded is helped up to 40 health, so that nobody ends a battle on his back.
7. At 12 seconds the results appear, and the battle stops being played.

**Where it lives:** `src/domination.ts`, `src/reinforcements.ts`, `src/offensive.ts`, `src/offensive-lanes.ts`, `src/flag-jobs.ts`, `src/lull.ts`, `src/counterattack.ts`, `src/phase-scenes.ts`, `src/ctf.ts`, `src/orders.ts`, `src/battle-close.ts`, `src/battle-length.ts`, `src/battle-modes.ts`.

### 11.21 Last Trench (on trial, behind a link)

One side only: a player, or a squad, with bots up to 21 men in all. Against them comes a horde of the dead, out of the dark and across no man's land. Nobody wins. The run ends when every player is dead, and the score is how long they held out.

**The lines.** There are four, one behind another: the front trench, the support line, the farm road and the village of Wieltje. The bots share each line out among themselves: every 9 m of it gets men for the danger in front of it, and no two aim at the same target if they can help it. They open fire at up to 105 m.

**Rushes and quiet.** The first 25 s are quiet, for building. Then comes a rush of 45 s, and each rush after it is 4 s longer. Up to 60 of the dead are on their feet at once in the first rush, 56 more in each after it, and never more than 360. They get up in packs, so that they arrive like a wave. Between rushes come 20 s of quiet, when only stragglers come. In the quiet everybody's wounds are dressed, pouches are filled, the wounded get up and the fallen come back. Everybody, not only the engineer, can put up sandbags and wire.

**The dead.** They get up 94 to 110 m in front of the line, always on the far side, never behind it or round its ends. They run at 4.5 to 6.3 m/s, where a man sprints at 7. They climb what is lower than 1.55 m, and what is higher they press against until the next can climb over them. Wire slows them to a third, and comes down under enough bodies. One round can go through three of them. A hit in the legs makes one crawl. A blow takes 8 of a player's 100 health, and four times that from a man who has gone out more than 2.5 m in front of the line.

**When a line falls.** It is lost when at least 12 of them are in the trench, and more than 1.2 for each man still holding it, for 5 s; or at once when fewer than 4 men are left. A whistle blows, everybody runs for the next line, and a player who lies wounded is carried back. No new ones get up for 11 s. The last line can't be given up.

**The aeroplane.** Each of the dead is worth 8 points, a fraction of a soldier, so a turn at the aeroplane's gun costs about 62 of them.

**The board.** A player can put his time on a board everybody sees: the twenty longest, each player's best only, with how many were in his squad. He must have been there from about the first rush (within a minute of it). The server refuses a time that can't go with the rush it ended in. The name is the soldier's made-up one.

**Where it lives.** `src/horde/`: the board in `board.ts` and `worker/leaderboard.ts`, the numbers in `plan.ts`, the run of it in `mode.ts`, the crowd in `crowd.ts`, the bots in `men.ts`, and the sharing out of any line in `src/ai/line.ts`.

## 12. The battlefields

### 12.1 What makes a good one

The rules below were learned by getting them wrong.

- **Every mode uses the whole map.** Flags are spread over its full depth, so there is always somewhere else to be.
- **Three ways to anywhere:** one fast and open, one slow and covered, one between. A side can always be got round.
- **Both sides have equal ground.** Small maps are built as one half and turned half a circle about the centre (not mirrored), so that each side meets the same cover in the same order.
- **Cover about every 5 to 8 m** on the ways men are meant to walk.
- **Nothing decorative where it confuses.** If it looks solid it is solid.
- **A strip of wire and dead ground, 16 m wide, runs round it**, and a painted landscape of hills, ruins and balloons beyond that, so a player never sees the end of the world.
- **Real places, not surveys.** Names, date, light and weather are history. The layout is for play.

### 12.2 How one is described

A map is data: size, heights, trenches, boxes, flags, spawn places, wire, water, trees, and a plan for its attack. Everything that *turns a rule on* is in a short list of **traits**: rain, tanks, fog, phosgene, house-to-house fighting, the armies. Shared code asks "does this map have rain?" and never "is this Ypres?". A new battlefield therefore needs no change to the rules.

The ground is laid out only when somebody plays there, because a large one takes seconds to build.

### 12.3 At a glance

| Map | Armies (blue, red) | Size, m | A side | Modes | Special to it |
| --- | --- | --- | --- | --- | --- |
| Railhead | Britain, Germany | 44 × 44 | 6 (to 10) | Domination, flags | Moving trains; where new players start |
| Sawmill Valley | France, Germany | 360 × 176 | 8 (to 16) | Capture the flag | Car, motorcycle, timber slides |
| Fort Vaux | France, Germany | 122 × 64 | 12 (6 to 16) | Attack, domination | Three levels; lamps and barricades |
| St Eloi Craters | Britain, Germany | 160 × 112 | 16 (8 to 16) | Domination, flags | Night; the map can be wrong |
| Zeppelin | France, Germany | 170 long | 8 (or 5) | Domination, mission | In the sky; leans, burns and turns |
| Ypres | Britain, Germany | 336 × 160 | 40 (12 to 50) | Attack, domination, flags | Mud, rain, flood, pillboxes, tanks, the mine |
| Verdun | France, Germany | 304 × 128 | 40 (12 to 50) | Attack, domination, flags | Shelled wood; gas that sinks |
| Spring Offensive | Britain, Germany | 352 × 176 | 40 (16 to 64) | Attack, domination, orders, flags, mission | Fog, lanes, jobs, tanks, gun cars |
| Gallipoli | ANZAC, Ottomans | 208 × 144 | 40 (16 to 64) | Attack, domination | A steep climb; ships' guns; scrub |
| Mons 1914 | Britain, Germany | 256 × 160 | 40 (12 to 50) | Attack, domination, flags | A city fought house to house; canal |
| Verdun: the last fort | France, Germany | 176 × 112 | 8 (or 12) | Attack, domination, flags | The west of Verdun, for phones only |

"A side" is the attack's size where there is one; domination is usually 50 (64 on Spring Offensive).

### 12.4 The small maps

**Railhead.** A walled goods yard. Two sidings cross it, each with a small engine, an open wagon, a tall van and a flat wagon. The gaps between wagons are the doors. Every 75 seconds each engine whistles, and five seconds later pushes its wagons six metres, so doors open and shut. A wagon carries whoever stands on it and kills whoever stands in front. The middle flag rides a small trolley that rolls 8 m every 40 seconds, and its ring goes with it. A footbridge crosses over everything. Five flags: one near each side's end, three in the middle band. Lives are short here, so the final phase gives four returns a man instead of one.

**Sawmill Valley.** Two concrete blockhouses, 282 m apart, each with one flag. The first to three captures wins. Ways across: the **road**, fast and open, by car; a **sunken lane** at the foot of each ridge, slow and hidden; and for the way home a **timber slide** from the ridge above each blockhouse, 160 m in about 15 seconds in full view. Each side has a car with a machine gun and a motorcycle. A hide on each ridge holds the map's only scoped rifles, and a machine gun waits on the mill bridge for whoever gets there.

**Fort Vaux.** The roof is open and shell-torn, lamp-lit galleries run below it, and a dark cistern lies below those. Seven ways lead down from the roof and two more to the cistern. Lamps can be **shot out** for good: in the dark a man is seen from 12 m, in the cistern from 9 m, and from 45 m for a second after he fires. At eight places the garrison can stack a **sandbag wall** with a slit to shoot through (5 s to build, 6 to pull down, or one grenade). One way to each flag always stays open. Germany attacks from the top down: two flags on the roof, two in the galleries, one in the cistern. The way round the observation dome is **under the roof**: down one blown store, along the service passage, and up the other store behind the French.

**St Eloi Craters.** Seven flooded craters at night, each a flag with a high lip broken in two places. Nobody is told who holds what: a player's flags show **what his own side last saw**, and fade after 20 seconds without news. A man within 18 m reports a crater, or from 65 m under a flare. An unlit man is seen from about 15 m. Each side has four flares for the whole battle and there is no artillery. One man takes a crater in 8 seconds. Patrols and listening win here.

**Zeppelin.** Four ways run the length of an airship, one above another: a catwalk slung beneath, the keel, a gallery among the gas cells, and the top of the hull. Five flags stand on different levels. Three things happen to the ship:

- she **leans into cloud** for 20 seconds, first after 2½ minutes and then every three: outside nobody sees past 12 m, and loose crates slide across the keel;
- the gallery **burns** for 40 seconds, first after four minutes and then every three, with six seconds' warning;
- she **turns** for whoever is ahead, so the sun and clouds swing round her.

Nothing can break her but the crates. Her own **bombs** can be let go, and then she leaps up and stairs open from the bomb bay to the catwalk (12.6).

### 12.5 The great battlefields

**Ypres, August 1917.** Rain falls, and the flood in the shell holes rises for the first seven minutes. Mud slows everybody except on duckboards. Concrete **pillboxes** have a slit in front and a low door behind. The front is bent into an S: each side has a nose pushed towards the other, so either can be shot into from the side. At the hinge lies the **mine**. Britain attacks six flags one after another: the crater first, then between the halves of the German front, then back to Frezenberg, where a counterattack waits. A roofed gallery and a sap on each side lead out under cover. Behind each side's lines three **cuttings**, 1.7 m deep, run round the strongpoints: one along each edge of the field past the farms, and a stream bed to the side of Frezenberg. Two ruined villages mark the ends.

**Verdun, June 1916.** A dense, shattered wood of about 700 trees, every one of which can fall. The ground is craters over craters, and phosgene sinks into them. Germany attacks in four phases through Thiaumont, Fleury and the living wood, to the foot of Fort Souville. This is the one map that keeps two waves meeting head on. Two **ravines**, about two and a half metres deep, run the length of the field, one past the magazine and one round Fleury, and come out beside the last flags, so that the later phases can be got round.

**Spring Offensive, March 1918.** Open chalk country, a ruined village and three trench lines a side. It opens in white **fog**: about 55 m of sight, clearing to 300 over three minutes. Bots see no further than players. Three covered hollows let a squad get round behind flags. A wide southern lane is for tanks, and each side has a car with a machine gun. Germany attacks down three lanes of three flags each (chapter 11). In domination there are ten flags.

**Gallipoli, August 1915.** A climb of 45 m from a beach through scrub gullies to a summit. Cliffs leave two ways up, north and south, and the fight swings between them over six phases. Two hidden ways get round the flags near the top: a ledge under the Nek that goes on as a gully behind Chunuk Bair, and a gully in the south behind Scrubby Knoll. ANZAC's artillery is two warships. There is no gas, no tank, no light machine gun, no flamethrower.

**Mons, August 1914.** Three crossings of a canal (a railway bridge, a swing bridge that the attackers must wind shut, a lock), and a city behind it. About forty houses can be entered: a front room, a back room, stairs, a yard with a way through to the next. Streets are barred by barricades, so a man in the street is slow and seen, and one going through the houses is neither. Six large halls can be fought through, and their flag belongs to the whole building. Germany attacks down three lanes of three, three and two flags. Both sides fight with the weapons of 1914.

**The last fort.** The western end of Verdun, cut out to fit a phone's memory: same ground, same trees. It is generated from Verdun and is never edited by itself.

### 12.6 The great moment

Each big map, and Railhead, Fort Vaux and the Zeppelin, has one thing that a soldier can bring down for good.

```text
waits -> (a man holds Use at the charge for 3 to 5 s) -> lit: everybody is told
lit   -> (an enemy holds Use there for 3 s)           -> waits again, 30 s at least
lit   -> (the fuse runs out, 12 to 20 s)               -> it goes
```

| Map | What goes | Who may light it | What changes |
| --- | --- | --- | --- |
| Ypres | The mine under no man's land | The attackers | A crater 25 m wide with a lip to fire over |
| Verdun | The powder magazine | Either side | A crater, and the wood felled for 36 m round |
| Spring Offensive | The church tower falls across the street | Either side | The long view down the street is shut; cover across it |
| Gallipoli | The cliff below the Nek slides | The attackers | A slope where there was a cliff: a third way up |
| Mons | The railway bridge drops into the canal | The defenders | The fast crossing is gone; men can climb through the wreck |
| Railhead | Two vans of powder | Either side, each at its own van | The tallest cover is gone and the middle lies open |
| Fort Vaux | The gun turret on the roof; in domination the observation dome too | The attackers; either side in domination, each at its own | The roof falls in: a slope of rubble from the roof straight down into the galleries |
| Zeppelin | Her own bombs, dropped through two hatches | Either side, each by its own lever | She leaps up, and two stairs lead from the bomb bay down to the catwalk |

On the Zeppelin the "fuse" is a lever: pulled to drop the bombs, pushed back to stop them. They kill on the hatches and on the catwalk below. She stands still in the rules of the game. What shows the leap is the sky: her nose comes up, and the clouds and the other airships drop 95 m away below her, for good.

It can be lit from about a minute into the battle (at Ypres before the whistle). Whoever stands under it dies, whichever side he is on. The screen warns him while the fuse burns, and bots get clear. A tower or a magazine also gives way to two direct hits by called shells. Strays never do it. It happens at most once, and in some battles never.

Bots will do it if nobody else does. With a player on their side they wait about two minutes, so that it can be his.

It must be: brought about by a soldier, seen by everybody, and change how the map plays. It never takes control away from a player.

### 12.7 Which to offer to whom

New players are led to Railhead first (small, quick, easy to read) and then to Spring Offensive. Phones get a list of their own (chapter 22). Public battles go round the large and small maps in a fixed order.

### 12.8 Step by step: a great moment

Spring Offensive's church tower, with a British player who wants it down.

1. **Made ready.** When the battle is made, every piece of the tower is given so many points that no ordinary shell can wear it down. The moment's state is *ready*, and the earliest tick it may be lit is written down.
2. **At the charge.** He stands within 2.3 m and holds **Use**. His work is counted in ticks. Letting go loses it.
3. **Lit.** The tick at which it will fall is fixed now: `now + fuse`. Everybody is told. A line of text and a mark show where, and whoever stands in the danger ground gets a warning on his screen.
4. **Seven seconds before,** bots inside the danger ground leave it, and others won't walk in.
5. **Put out?** An enemy who holds Use for 3 seconds at the charge stops it. It is ready again, but not for 30 seconds.
6. **The bang.** The tower's fall is a drawn movement computed from that one tick, so each screen shows the same fall. The simulation doesn't move the stones.
7. **The landing,** so many seconds later. Everyone within the danger ground (a strip along the line of the fall) dies. Anyone within 26 m of its edge is thrown down and shaken, less with distance. The lighter gets the credit for enemies. His own side's dead are nobody's.
8. **The new ground.** The tower's boxes go and the fallen tower's boxes appear. Whoever would be inside one is put at the nearest free place within 8 m. Bots plan their routes again.

**By shells instead.** Hits on the tower by shells that soldiers called add to a *strain*. At two direct hits it groans for 2.5 seconds and then falls, and nobody can stop it.

**Bots.** The nearest two within 45 m go to light it, and three go to put it out. They wait 30 seconds after it may be lit, or two minutes if a player is on their side, and then until at least three enemies are within 38 m with three of their own about. With no enemy there, they do it after 2½ minutes (4½ with a player). If a player stands by the charge they leave it to him.

**The mine at Ypres** differs in what goes. The crater is far too big to dig in one tick, so it opens in patches of 8 m, one every second tick, from the middle outwards, hidden behind the column of earth. Everyone above it dies. Beyond its lip a man in the open still loses up to 80 points over 14 m, and three tenths of that behind earth. Men are shaken as far as 60 m away. The blast goes out through what trees there are at 0.8 m a tick.

### 12.9 Step by step: Railhead's wagons

Where a train is depends on **the tick and nothing else**. Nothing about it is ever sent or saved.

```text
where(train, tick):
  moves   = how many times it has set off by now (every 75 s)
  from,to = the stops before and after this move
  t       = share of this move's time gone, at most 1
  offset  = from + (to - from) x t x t x (3 - 2t)     eased at both ends
```

Each tick, before anybody acts:

1. Five seconds before it is due, the engine whistles. Bots keep 0.75 m clear of its side.
2. The wagons' boxes are moved to the new offset.
3. Whoever **stands on** a wagon is moved as far as it moved, and then takes his own step. So he can walk about on it. A climb on to it moves too. If a footbridge blocks him, the wagon goes on under him.
4. Whoever **is met by** a wagon going faster than 1 m/s is killed. By a slower one, or by the trolley, he is pushed.
5. Rifles and flags lying on a wagon ride along.
6. When it stops, the bots' routes are worked out again, because doors have opened and shut.

### 12.10 Step by step: a timber slide

1. A player walks on to the head of the track (within 1.4 m) in the direction it goes. If the last sledge left less than 24 ticks ago he waits.
2. He sits. From now on his feet don't move him. His place follows from how long ago he set off: pushed off at 2 m/s, gaining 4 m/s every second up to 12.5, then slowing by 5 m/s every second to leave at 4.5.
3. He can look about and shoot. A flag carrier keeps his flag.
4. He can jump off after a third of a second. He leaves with the sledge's speed, which carries him on.
5. At the foot he stands up with that last speed and is walking again.

### 12.11 Step by step: dark and cloud and fog

Four maps limit how far a man can be seen. Each gives one number, **how far off this man shows now**, and everything asks for it: bots' eyes, machine gunners, and the marks a player can put on an enemy.

| Where | How the number is found |
| --- | --- |
| Fort Vaux | No limit in daylight or within 7.2 m of a burning lamp. Otherwise 12 m, in the cistern 9. For a second after he fires, 45 |
| Zeppelin | No limit inside. Outside in cloud 12 m, and a third further for a second after he fires |
| Spring Offensive | The distance at which the fog has taken 80% of a figure. At the whistle about 45 m. It grows by an eased curve over 180 s, and then there is no limit. A third further for a second after he fires |
| St Eloi, and Ypres by night | The light where he stands (chapter 8) |

The picture is drawn from the same numbers, and a test keeps the two together. Neither a bot nor a player sees further than the other.

**A lamp goes out** if a round passes within 0.22 m of it, or a blast reaches it with nothing in between. It stays out.

### 12.12 Step by step: a sandbag wall in the fort

1. A man of the garrison stands at one of the eight places and holds **Use**. The game refuses if it is already up, if enough ways to that flag are shut, if it came down less than 20 seconds ago, or if somebody stands in the way. It says which.
2. After 5 seconds two boxes appear: one from the floor to 1.2 m, one from 1.62 to 2.05 m. What is left between them is the slit.
3. Everybody's rounds meet those boxes as they meet any others. Nothing else makes the slit work.
4. Each box has 90 points. One grenade beside it takes both. Or an enemy holds Use for 6 seconds.
5. Bots' routes are worked out again each time.

### 12.13 Step by step: the airship's three events

All but the turn follow from the tick alone.

- **Leaning.** She takes 4 seconds to lean, stays for the rest of the 20, and takes 4 to come back. Each time it is the other way. The floor of the battle does not tilt. The picture does, the crates slide (they are wagons, as in 12.9), and the cloud closes in.
- **Burning.** Six seconds of smoke, then 40 of fire. Whoever is in it loses 34 points a second. Bots treat the stretch as 12 m longer than it is, so they go round when there is a way.
- **Turning.** She turns up to 50° off her course as one side's lead grows to 30% of the score limit. Sun and clouds move round her. Nothing else changes.

### 12.14 Step by step: news of a crater at night

1. Twice a second, for each crater and each side: is one of that side's standing men within 18 m? Or is the crater lit, with one of them within 65 m who has a clear view of it?
2. If so, that side's own copy of the crater is brought up to date: owner, control, how many men, and when it was seen. Within 18 m this is done every tick.
3. If not, the copy stays as it was, however wrong it has become.
4. The player's map and his side's bots read the **copy**. So a side will march to help a crater that fell a minute ago, and both are wrong together.
5. A copy older than 20 seconds is drawn faded, with its age.
6. When the battle ends, everybody sees how things really stood.

### 12.15 Step by step: water and mud at Ypres

1. How high the flood stands follows from the clock: a fifth at the start, full after 7 minutes, by an eased curve.
2. Each shell hole fills with it, up to 0.45 m above its floor. Trench floors get a few centimetres, never above the duckboards.
3. Between the two banks of the flooded valley, water lies at one level. Ground below it is wet and ground above is dry. So a shell that digs there lets the water in.
4. At each step a man's pace is multiplied by what is under him: 1 on boards, 0.93 in mud, down to 0.82 in a flooded trench, down to 0.62 in water 0.4 m deep or more.
5. Bots' routes count slower ground as longer, so they use the boards too.

### 12.16 Step by step: the swing bridge at Mons

1. In an attack it starts open. Nobody can cross.
2. Each tick in which an attacker stands within 2.2 m of the winch and no defender does, one tick of winding is added. With nobody there, one is taken off. With both there it waits.
3. At 150 (5 seconds) the span swings shut. It also shuts if the flag beside it falls.
4. It never opens again, so routes change only once.
5. One attacking bot in three who is within 50 m goes to the winch, swimming if he must.

**Where it lives:** `src/maps/<id>/` (card, traits, light), `src/<name>-map.ts` (ground), `src/moments.ts`, `src/moment-plan.ts`, `src/mine.ts`, `src/rolling-stock.ts`, `src/timber-slides.ts`, `src/fort-lamps.ts`, `src/barricades.ts`, `src/airship-voyage.ts`, `src/flag-reports.ts`, `src/weather.ts`, `src/morning-fog.ts`, `src/swing-bridge.ts`, [ADDING_A_MAP.md](ADDING_A_MAP.md).

## 13. A world that breaks

### 13.1 The ground

The height of the ground at a point is:

```text
height = hills + (bank height, or the trench floor where one is dug) - craters + thrown-up earth
```

Craters are kept on a grid of points a **quarter of a metre** apart. Only points that changed are stored, in square patches, so an untouched field costs nothing and a dug one can be sent over a network.

```text
dig a crater at a point:
  shape it: an uneven oval with a broken rim, from the place and the number of the shell
  for each grid point inside that the blast can see:
      lower it: deepest in the middle, smoothly to nothing at the rim
  cut back any trench wall the blast reached from the side
  relax: while any point stands too steeply above its neighbour, lower it
         (so nobody is ever trapped in a hole), but leave whole trench walls standing
  thin walls of earth between two holes collapse
  if a shell cut a large bite from a trench wall, a mound of earth fills part of that trench
  never lower than 0.9 m under the field
```

Consequences that matter in play: shells make cover in open ground; a trench shelled long enough becomes a shallow ditch that can be walked across; and no rule anywhere may assume the ground is where the map put it. Flags, guns and dropped weapons settle as it changes.

Where there is a flood, digging lets the water in by itself: water stands wherever the ground is below its level.

Digging is heavy work, so no more than one shell bursts in a tick, and the settling is spread over the following ones.

### 13.2 Things

Every solid thing has hit points and three stages: whole, half broken (at half its points; lower, or with holes) and gone.

| Thing | Points |
| --- | --- |
| Brush | 18 |
| Timber, crates, stumps | 40–60 |
| Log | 90 |
| Rubble | 110 |
| Sandbag wall | 160 |
| Tree | 180 |
| Stone or brick wall | 180 |
| Mounted gun's works | 210 |
| Concrete | 340 |

Damage falls off in a straight line from the blast and is blocked by what stands between, so a wall saves the one behind it. Bullets wear down only furniture and light boards. Trees lose their crown, then fall as logs, which are cover again.

### 13.3 Houses

A house is built from a **room plan** on a grid of 2.5 m. Walls, doors, windows, floors, stairs, roof and furniture follow from the plan. Design rules are tested for every house: no straight run of more than 5 m without cover, two ways out of every room, doors never in line.

Each piece knows what holds it up.

```text
after any piece is lost:
  a piece stands if something under it stands, down to the ground
     (a floor or roof may rest on one neighbour)
  a wing that has lost two thirds of its bearing walls comes down whole
  a floor with no stair left to it comes down, so nobody is stranded
  whatever no longer stands shakes and leans for 0.6 to 1.5 s, then falls
  falling pieces do 50 damage to those beneath, and leave rubble that grows with each floor
```

The shaking is the warning. Bots run from it too.

Where a blast breaks a wall it leaves a **round, ragged hole** and not a missing rectangle: the brick outside the blast's circle stays standing, and a man can shoot or climb through.

Shells breach a stone wall only by a direct hit: blast nearby can wear it to a quarter of its points and no further. So a house is lost from the roof down and keeps its corners and chimney, as in photographs.

### 13.4 Fire

Wood that a flame touches, and sometimes wood that a shell breaks, **burns** for a little over a minute and then smoulders. It eats what stands beside it and may spread. At most eight fires burn at once. They hurt nobody: they change cover.

### 13.5 Wire

Wire lies in lengths of a few metres. A shell or grenade that bursts almost on it cuts it, and so does a tank driving through or an engineer. Ordinary shelling is poor at it, as it was.

### 13.6 Step by step: a shell breaks a street

A called shell hits the front of a house at first-floor height, with the street's sandbags 3 m away. It has 260 points of force against things, over a reach of 5.25 m.

1. **List what is near.** A coarse grid gives every solid piece within reach.
2. **For each piece, measure** from the burst to the nearest point of its surface, and ask whether that point can be seen from the burst. If something is in the way, nothing happens to it. All of this is asked of the world *as it was*, so the order of the list changes nothing.
3. **Take off points:**

```text
damage = 260 x (1 - distance / 5.25)
for a piece of a building: x 1 within a metre, falling to x 0.2 at 3 m and beyond
stone or concrete further than 1 m away: never below a quarter of its full points
```

| Piece | Distance | Damage | What is left |
| --- | --- | --- | --- |
| The wall that was hit (180) | 0 m | 260 | Gone |
| The next length of wall (180) | 2 m | 260 × 0.62 × 0.6 = 97 | 83 of 180: half broken |
| Sandbags in the street (160) | 3 m | 260 × 0.43 = 112 | 48 of 160: half broken, lower |

4. **The hole.** The broken wall's box goes. The circle of the blast is about 1.15 m (0.7 m for a grenade), with an edge that wobbles by a fixed rule. Brick outside the circle stays as up to eight small boxes of 0.42 m cells. If less than a quarter of the wall would stay, it all goes. What can be walked or shot through is exactly what the boxes leave.
5. **What did it hold up?** See 13.7.
6. **Fire.** Each wooden piece that was smashed has one chance in five of catching.
7. **The ground.** The same burst digs (13.8).
8. **Wire** within reach of the burst is cut.
9. **Tell everybody.** All of this is written as one *change*: which pieces have how many points, which ground moved, what hole. The bots' maps, the picture, and other players' pages all apply the same change, in the same order.

### 13.7 Step by step: a house comes down

1. The change says which pieces were lost. Only houses that own one of them are looked at.
2. **What still stands?** Start from the ground. A piece stands if it needs no support, or if one of the pieces it rests on stands. Floors and roofs may also hang on to one neighbour that is itself carried from below. Go round again until nothing new is found to stand.
3. Every other piece is **doomed**.
4. **The wing.** If fewer than a third of a wing's bearing walls are left, the wing is doomed, except the corners and the chimney.
5. **The stairs.** If every stair to a floor is broken, that floor and all above it are doomed.
6. Dooming pieces can take support from others, so steps 2 to 5 are done again, up to six times, until nothing changes.
7. **Nothing falls yet.** Each doomed piece gets a tick of its own at which it goes: 18 ticks, plus up to 17 by its own number, plus 3 for each floor up. So a house gives way from below, over about a second, with the pieces shaking meanwhile. Bots under it run.
8. Each tick, up to 48 pieces that are due go, lowest first. Losing them may start more.
9. Whoever is under a falling piece loses 50.
10. **Rubble.** For each cell of 4 m, a heap grows with the number of floors that came down there: 0.5, 1.05, then 1.5 m. It is cover, and can be walked on. None is put on a flag or in a doorway.

### 13.8 Step by step: a crater

1. **The shape** is an uneven oval, from the place and the number of the shell. So each machine digs the same one without being told.
2. **The bowl.** For each grid point in reach that the burst can see:

```text
q     = how far out it is, 0 in the middle, 1 at the rim
depth = 0.98 m x (1 - height of the burst above it / 3.5) x (1 - q x q)^1.7
```

The depth is added to what is already dug. So the second shell in the same place goes deeper, but never below 0.9 m under the field.

3. **A trench wall** the burst faces from inside the trench is cut back by up to 1.2 m. The first thing the blast meets must be earth: a roof or a screen protects the wall behind it.
4. **Under a building or a bunker** nothing is dug.
5. **Let it settle** (in the next tick, to spread the work):
   - Any point that stands more than 0.11 m above its neighbour a quarter of a metre away is lowered until it does not. That is a slope of 45%, which can be walked. Trench walls that were not hit are left alone.
   - A strip of earth under 2.5 m wide, left standing between two holes, slumps.
   - If a good bite was taken from a trench wall, a mound up to 0.8 m high and 1.6 m round slides on to the trench floor. It can always be climbed.
6. **What stood there comes down with it.** A man whose ground has gone falls to the new ground. Guns, flags, rifles and the wounded settle. A box with nothing under it drops or goes.
7. Patches of 8 m that changed are drawn again, a few a frame, and the bots' maps of those patches are worked out again.

### 13.9 Step by step: a fire

1. A flame, or one smashed piece of timber in five, starts it. It burns for 70 seconds and smoulders for 80.
2. Every 2.5 seconds it takes 3 points from all wood within 0.8 m. A revetment board of 40 is gone in about half a minute.
3. A neighbour it has half burned has three chances in ten of catching, each time it is bitten.
4. With eight alight, a ninth puts out the oldest.

**Where it lives:** `src/destruction.ts`, `src/crater-shape.ts`, `src/kit-collapse.ts`, `src/house-kit.ts`, [HOUSE_KIT.md](HOUSE_KIT.md), `src/timber-fire.ts`, `src/vegetation.ts`, `src/standing-water.ts`.

## 14. Vehicles and mounted guns

Vehicles are simulated by hand-written rules, like soldiers, and not by a physics library. They are rare, slow or fragile, so that the battle stays one of men on foot.

### 14.1 Tanks

Only on Ypres and Spring Offensive, and the player can switch them off. Each side has one at a time: a British **Mark IV** or a German **A7V**. On the attack at Ypres only the British bring one. All have the same footprint (8 × 3.4 m) and handling, so neither side is favoured. They differ in where the guns are.

| | |
| --- | --- |
| Speed | 1.3 m/s forward, 0.55 back; turns 11° a second |
| Hull | 600 points |
| Climbs or crushes | Anything under 1.25 m; flattens wire; pushes trees over |
| Crosses | Ordinary trenches, about 4.5 m |
| Ditches | In gaps over 5.5 m: stuck for 20 s |
| Stalls | Now and then, for 8 s, more often when hurt |
| Main gun | 40 shells, 3.5 s to load, 330 m/s, 90 m; 150 damage within 5 m |
| Machine guns | Belts of 250, in several real mounts, each with its own arc |
| Comes again | 90 s after it is knocked out; the last two wrecks a side stay as cover |

**How it stands on the ground.** Sample the ground at 17 places under each track. The front of the hull rests on the highest point under its front half and the rear on the highest under its rear half, with the halves overlapping in the middle. That alone makes it bridge a trench, tip over a bank and lean on a slope.

**Crew.** One seat drives and fires everything. A bot sits in it until a player climbs in with **Use**. The player sees from behind and above. Holding fire fires whichever machine gun can bear nearest to his crosshair; the other button fires the main gun, if it can bear and no bank is in the way. Crew don't count for a flag and can't carry one.

**Bullets never wear a tank down.** They *splash* it: the commander's view blurs, his aim spreads and a bot driver slows. So infantry without anti-tank weapons can still do something useful. Real damage comes from blasts on or near the plates (about six grenades, or two or three close shells), anti-tank rifles, and field guns. Below 35% it loses a track and becomes a fort. At zero the crew bail out, burned.

**If it gets stuck** wanting to move and unable, the crew slowly work it to the nearest place it can stand.

**A bot driver** plans a route on a coarse map of where a tank can go, stops 9 m short of the flag, turns its hull to bring a gun to bear, and plans another way if it gets no nearer for ten seconds.

### 14.2 The car and the motorcycle

| | Patrol car | Motorcycle |
| --- | --- | --- |
| Seats | Driver, passenger, machine gunner | Driver, passenger |
| On the road | 20 m/s | 24 m/s |
| Across country | 15 m/s | 18 m/s |
| Hull | 240 | 110 |

The driver cannot shoot. The passenger uses his own rifle. The gun turns all the way round. A player **drives towards where he looks**; the car turns to follow. Tyres have a limited grip sideways, lower off the road, so a fast turn slides. It slips on steep slopes, crawls in water, leaves the ground over a crest, and hard knocks hurt those aboard. Running a man down kills him. Riders sit in the open and are shot like anyone.

A wreck is replaced at its shed after 30 seconds, and so is a machine left alone far from home. A flag carrier may ride but not drive.

Sawmill Valley has both. On Spring Offensive's attack each side has one car, and its bots drive it to the flag being fought over, circle, shoot, and give it up to a player who wants it.

### 14.3 Field guns

On tank maps each side has a few field guns dug in. **Anyone** may man one, whoever dug it in. The layer kneels behind a shield that stops bullets from the front.

- Armour-piercing takes 200 from a tank: two stop it, three destroy it. High explosive does 170 within 6.5 m.
- Loading takes 5 seconds (4.2 for the French gun), or three fifths of that with a second man at the loader's place.
- A player swings it as fast as he turns. Bots turn it slowly.
- It has 420 points. Knocked out, it is put right after 75 seconds.

### 14.4 Carried and fixed machine guns

The machine gunner sets his gun up on level, clear ground in 1.5 seconds. It turns 45° either side, has 130 points, and hides him behind it up to the shoulders. He can't move while behind it. If he leaves it, it is taken down. The gun and what it holds are described in chapter 10.

Some machine guns belong to the map: in Ypres's pillboxes and on Sawmill's bridge. Anybody can use them. Wrecked, they come back after 45 seconds.

### 14.5 Siege guns, ships and aeroplanes

The great guns behind the lines, the warships off Gallipoli and the aeroplanes overhead are mostly scenery with a clock: they fire and fly on fixed timetables read from the match's tick, so every screen agrees without a message. Two exceptions matter to play: the guns that are goals of Changing Orders and of Spring Offensive's last flag, and the observation aeroplane of a player's score streak (chapter 16).

### 14.6 Step by step: driving a tank for one tick

1. **Orders.** The driver (player or bot) gives a throttle from −1 to 1 and a turn from −1 to 1. His view turns freely and doesn't turn the hull.
2. **Speed** goes towards `throttle × 1.3` (or 0.55 backwards) by at most 0.35 m/s each second. From standing it needs nearly four seconds to reach full speed.
3. **Turn:** up to 11° a second, seven tenths of that on the spot.
4. **Try the new place.** Sample the ground under both tracks there and work out height, tilt and the widest gap under the hull (14.1). It is refused if it leans more than 0.6 radians and more than now, or if something solid taller than 1.25 m, the edge of the map, or another tank is in the way.
5. **Refused while turning?** Try going straight on without the turn. Still refused: stop.
6. **A tree in the way** loses 6 points each tick the tank leans on it, and falls after about a second. Low walls, sandbags and brush are simply run over.
7. **Men in the way** are pushed out to the side. One who can't be pushed is crushed if the tank is moving and he is an enemy. A friend with a wall behind him stops it.
8. **Wire** under it is flattened, and stays flat for everybody.
9. **A gap of 5.5 m or more** under both tracks: *ditched* for 20 seconds while the crew work it out. A bot driver stops before such a gap.
10. **Trouble.** Once a second while it moves: a chance of 1 in 600 that the engine stalls for 8 seconds, rising to about 1 in 150 for a badly hurt one.
11. **Stuck.** If it was asked to move for a second and a half, did not, and can't move in any direction, it is *wedged*. The game looks up to 9 m round for the nearest place the hull fits and eases it there at 1.3 m/s.

### 14.7 Step by step: a tank fires

**Machine guns.**

1. Find the point the crosshair rests on.
2. Of the tank's gun mounts, take the one whose arc covers that point best. If none covers it, nothing fires and the sight says so.
3. Every 4 ticks a round leaves that gun towards that point, off by up to about 0.35° (more when the crew is being splashed by bullets). It is a real round like any other.
4. After 250 it reloads for 4 seconds.

**The main gun.**

1. It sits low in the hull, so the crosshair may see a target the gun doesn't. A line is drawn from the gun to the target. If ground or a wall stops it more than 3 m short, the gun refuses and the sight turns red.
2. The shell flies straight at 330 m/s, up to 90 m. A target 66 m away is hit 6 ticks later.
3. Where it meets anything it bursts.
4. Loading takes 105 ticks. Holding the button fires as soon as it is loaded.

### 14.8 Step by step: killing a tank

A Mark IV has 600 points.

| What hits it | What it does |
| --- | --- |
| A rifle round | Nothing to the hull. *Splash* rises by 0.05, or 0.15 at the vision slits. It fades by 0.3 a second. At full splash its aim is four times as wild and a bot drives at half speed |
| An anti-tank round | Goes through: hull points, more at the slits, sometimes the man inside |
| A grenade against the plates | `100 × (1 - distance / 4)²`: 100 touching, 56 at 1 m, 25 at 2 m |
| A shell | `299 × (1 - distance / 5.25)²`: 299 touching, 114 at 2 m |
| A field gun's armour-piercing round | 200, and two times in five 60 to the man inside |

- **Under 35% (210 points)** a track is gone. It can't move. Its guns still work.
- **At zero** it is a wreck. The man inside is put out beside it with 35 points of burns. The 90 seconds to the next one begin. The killer gets a kill. The wreck stays as cover until two newer ones of that side have joined it.

So two armour-piercing rounds stop it (600 to 200) and a third finishes it (from 200 to 0).

### 14.9 Step by step: a bot takes a tank to a flag

1. **Where to?** About every five seconds: a flag whose job is the tank comes first. Otherwise the nearest enemy or contested flag.
2. **Which way?** The tank has a grid of its own, 3 m between points, 8 ways from each. A step is open if the hull fits at four places along it, facing that way. Each answer is kept for 40 seconds. The search (A*) opens at most 1,800 points, and makes at most 1,200 fresh checks a tick, so a long one runs over several ticks.
3. **Drive** towards the next point. If it is more than 34° off, turn on the spot first.
4. **Every third of a second, look:** the nearest enemy within 60 m who is not hidden by ground or smoke. Failing that, the nearest enemy tank.
5. **Fire** machine guns in bursts of 14 ticks out of 24. The main gun is for tanks, for two or more men standing together, and for machine guns, between 12 and 80 m.
6. **Stop** about 11 m from the flag and fight from there. Men on foot must take it.
7. **No nearer after ten seconds?** The step it is on is closed for 45 seconds and another way is planned. The second time, the crew work it free.

### 14.10 Step by step: a car for one tick

1. **The player's keys** mean "go that way as I look". The wanted heading is the camera's, turned by the keys. The wheel is turned in proportion to how far off the car points. Going backwards the wheel is reversed.
2. **Pull.** It gains up to 11 m/s a second from standing and less and less near its top speed (20 on a road, 15 off it, 3 in water). Brakes take off 10. A slope pulls it down with up to 8 m/s a second. A slope steeper than about 33° stops it and lets it roll back.
3. **Turning.** The wheel's angle and the speed give the turn. At speed the wheel can turn less far.
4. **Sliding.** The turn throws the car sideways by `speed × turn`. The tyres pull that back by their grip: 10 m/s a second on a road, 8 off it, 3 in water, and more the faster it slides. What they can't hold is the drift. Drifting costs speed. On a slope leaning more than 24° the tyres start to lose, and past 36° they hold nothing.
5. **Leaving the ground.** If the ground drops away faster than the car falls, it flies: no steering, no brakes, until it meets the ground again.
6. **Meeting something solid:** it bounces back at a fifth of its speed. Above 6 m/s the car loses 14 points for each m/s over. Above 8 the riders lose 9 for each m/s over.
7. **Meeting an enemy** at 5 m/s or more: `10 × speed` damage. At 15 m/s that is 150. Friends are shouldered aside.

At 15 m/s on grass, with a full turn of 1.9 radians a second, the turn asks for 28 m/s a second sideways and the grass gives 8. So the tail goes out, and the car keeps sliding until its speed has dropped to what the grip can hold. That is why a driver lifts off before a bend.

**Losing it.** A round takes two fifths of its usual damage from the car. At zero it is a wreck, and its riders lose 40. A new one stands at the shed after 30 seconds. One left alone for 45 seconds more than 20 m from its shed is fetched back.

### 14.11 Step by step: a field gun's round

1. A man within 2.1 m of the seat presses **Use**. If enemies dug the gun in, it is his now. He kneels behind the shield.
2. He looks, and the gun follows: for a player up to 120° a second sideways and 60° up and down. A bot's gun manages 17° and 7°.
3. He chooses the next round, armour-piercing or explosive. If the other is in the breech, it has to come out and be loaded again.
4. **Fire.** The shell leaves the muzzle at 400 to 450 m/s, off by at most 0.1°.
5. Armour-piercing into a tank: see the table above. Into a man: 220 points. Anything else, or explosive: a burst, 170 points within 6.5 m. It digs nothing.
6. **Reload,** 150 ticks (126 for the French gun). If a friend stands at the loader's place when the reload starts, 90 (76).
7. Rounds from in front meet the shield, which is a real plate from 0.36 to 1.52 m high. From the side and behind nothing protects him.
8. Blasts take its 420 points. At zero it is out for 75 seconds. An enemy tank that drives over it does the same.

### 14.12 Step by step: setting up a machine gun

1. The gunner presses the key, and the game tries the spot 1.25 m in front of him: level to 16 cm all round, room for the gun and for himself behind it, nothing in front of the muzzle, no other gun within 1.8 m, nobody in the way. If not, it says what is wrong.
2. For 45 ticks he can't do anything else.
3. He is fixed behind it. His view turns it up to 45° to each side, 13° down and 19° up.
4. It fires as in chapter 5, with its own belt and its own heat.
5. Pressing **Use** lets go of it. Walking away from it takes it down, and the belt goes with him.
6. Hit by blasts for 130 points it is gone, and he has to get another from a crate or come back.

**Where it lives:** `src/tanks.ts`, `src/tank-routes.ts`, `src/anti-tank.ts`, `src/sidecar.ts`, `src/car-rules.ts`, `src/gun-cars.ts`, `src/bot-sidecar.ts`, `src/bot-gun-car.ts`, `src/field-guns.ts`, `src/field-gun-stats.ts`, `src/emplacements.ts`, `src/map-armoury.ts`.

## 15. Bots

Most soldiers in most battles are bots, so this chapter is half the game. A bot is never given anything a player doesn't have: same weapons, same speed, same walls, same fog. It is held back by what it is allowed to *know* and by how fast it reacts. On top of that its rounds are weaker (chapter 5).

### 15.1 Layers

```text
side        the shared picture -> the commander (every 2 s): which flags, how many squads
squad       5 men: how to go about it (straight in, round a flank, in a wave, hold a line)
soldier     every 30 ticks: where to stand and how to walk there
            every 5 to 10 ticks: whom to fight
            every tick: turn, aim, fire, step
body        nerve, suppression, wounds
```

Whatever comes from above is only a place to go. Close danger always wins.

### 15.2 What a soldier does each tick

He takes the **first** of these that applies:

1. Down: lie still and use the pistol.
2. A live grenade beside me: run, or lie flat.
3. I'm swimming, or under something about to blow up: get out.
4. I have a place in a line or a wave and shells are falling: lie low there.
5. Shells coming: run for the nearest good cover.
6. Gas: mask on and walk out of it.
7. A building is falling: get out.
8. I'm in a bayonet charge: run on.
9. Just hit, or pinned: get to cover, or duck.
10. A friend near is down, or I'm hurt and it is quiet: help, or dress the wound.
11. A special job: crew a gun, drive, build, cut wire, light a fuse, spy.
12. Otherwise: walk towards my post, and fight what I see.

### 15.3 What he can see and hear

An enemy is noticed if he is within reach **and** nothing solid, no smoke and not too many leaves stand between **and** one of these holds:

- he is within 7 m;
- he is inside the forward view (63° either side; 40° in a gas mask);
- he fired in the last two thirds of a second within 40 m;
- a friendly sniper marked him.

Bots pick fights out to **59 m**, or up to **100 m** where the ground between is open. This is read from the ground on every line, never from the map's name. At night and in fog the limit is the same as for a player's eye. Footsteps, reloads and shots are heard within 15 m and only turn the head.

He looks around every 5 to 9 ticks, not all men on the same tick.

### 15.4 Whom to fight

The eight nearest enemies in reach are given a price in metres, and the cheapest one that can be seen is taken:

```text
price = distance
      - 15 if he is aiming at me        - 8 if he has a machine gun
      - 10 if he is on a flag of ours   - 6 if he is shooting one of ours
      - 5  if he is wounded             - 10 if I was fighting him a moment ago
      + 4  for each comrade already on him, after the first
```

He changes man only for one at least 12 cheaper. That spreads fire and stops dithering.

### 15.5 Aiming: why bots miss

Nothing rolls a die to decide a miss. Bots aim wrong the way people do.

- **Reaction.** From first sight to first shot takes 0.9 to 1.5 seconds. Losing and finding the same man within 2.5 seconds doesn't start it again.
- **Old news.** He aims at where he last *looked* and guesses the speed from that. He leads a runner by only 35 to 70% of what is needed.
- **Wander.** The aim drifts smoothly round the true point, a new offset each second. About 0.05 radians for an average bot, more when he is moving, suppressed, shell-shocked, unsure, or the man is past 60 m.
- **Turning.** He turns at most 0.075 radians a tick.
- **Discipline.** Two or three quick shots, then a pause of about a second.
- **Attention.** Every two to four seconds he looks away for about a second, unless an enemy is close.

He aims at the chest if he can see it, otherwise at whatever shows. He doesn't fire with a friend in the line: he steps aside. Standing still, he keeps more than an arm's length from the next man, so that one grenade doesn't get them all.

### 15.6 Where to stand

Round each flag the game keeps a list of **posts**: points on a 2 m grid within 10 m, rings of support positions at 13, 16 and 19 m, windows, upper floors. Each is checked for room, level ground, and whether it gives cover towards the enemy while leaving the head free to fire.

A soldier picks the best by distance, cover, whether a friend has taken it, and his part: one attacker in a few stands *in* the ring; the rest fight from round it. A defender stands about 7 m from the flag, every third one further out. Once he has picked he **commits**: he keeps the post for 8 seconds after arriving. Without that, men chose again every few seconds and never arrived anywhere.

When a squad is in contact at more than 12 m, **half of it holds and fires while the other half moves**, and they swap every 2.5 seconds.

### 15.7 Finding the way

The field is covered by a lattice of points four or five metres apart, with extra ones on ramps, stairs, trench bends and crater rims. Two neighbours are joined if a man could really walk between them, checked with the same rules that move him. Routes are found by A*, in time or in cost: water, wire, streets under fire and places where friends just died cost extra, so men go round them.

```text
when the ground changes:
    throw away only the checks that touch the changed place
    rebuild the graph a little each tick while everyone uses the last finished one
each route search opens at most 3,000 points, then returns the best way so far
```

A bot that presses to move and gets nowhere for 1.5 seconds steps off in the first free direction and plans again.

### 15.8 The shared picture

A side knows only what its soldiers saw, heard, or were shot from. Each sighting is a **belief**: who, where, when. It counts in full for 3 seconds, fades, spreads out on the map (he may have moved) and is dropped after 20. From all of them the side draws a grid of 4 m squares: our strength, their believed strength. It is redrawn once a second.

Nothing in the chain of command ever reads where an enemy really is.

### 15.9 The commander

Every two seconds, for each side:

```text
1. HOLD    for each of our flags that is contested or threatened (enemies believed within 30 m):
               send the nearest squads, 1.2 men for each enemy
2. ATTACK  choose one main effort: few believed defenders, a short walk
               send at least 8 men, or 1.5 for each defender, and at least half of those free
               keep to it for 60 s at least
3. PIN     one squad to each other enemy flag, so that its garrison stays
4. RESERVE with four squads or more, keep one back
```

In attack and defend, a side with many flags to take at once sends the rest of its squads at the others. Defenders need to keep only one of the open flags, so they put most of their men at the strongest and an outpost at each other. Where lanes advance apart, they hold them all.

The side's one strike of artillery a minute is kept for the flag the squads are about to go in on.

### 15.10 Set-piece tactics

**Fix and flank.** A squad sent at a defended flag splits: two in five walk round to its weaker side and go in from there, while the rest keep the defenders looking forward.

**Waves.** On the big attacks, men don't trickle forward one by one:

```text
gather  men walk to a line 38 to 58 m short of the flag that its defenders cannot see
go      when 2/5 of the living are there, or after 22 s with six or more:
        the whistle blows, the guns fire just ahead, and the whole line runs;
        on the way they fight only what is within 9 m
big     every third wave saves more men (3/5, or 26 s) and throws smoke first
```

**The stand.** Defenders answer with a line of their own, 5 to 15 m in front of the flag, machine guns at the ends, one man in five held back. At the whistle they get up to their cover and **hold their fire until somebody is within 27 m**. Then the whole line fires at once.

**The storm.** When one flag of a phase is left, squads form up in three groups, in front and to both sides, wait for smoke and shells, and go together.

**The covered way.** On maps with a hidden way round, some of an attack's squads go round unseen, wait for each other at the end and come out behind: one squad in three on Ypres, Verdun and Gallipoli, one in two on Spring Offensive, one in four on Mons, and every squad in Fort Vaux that starts far enough back, since there are only three. At Frezenberg on Ypres, where a counterattack is coming, everybody rushes straight in first, and squads go round only if the flag still stands after 50 seconds.

**In a town**, most men go through houses and yards, and a pair clears a house behind a grenade. After a flag falls, one defender in three **ambushes** the way to the next.

**After a flag falls** there are 18 seconds of quiet (chapter 11), which both sides use to form up.

### 15.11 Nerve

Each bot has a nerve between 1 and 0. A comrade falling within 15 m takes 0.12 (more in his own squad), a wound 0.2 for 40 points, and being shot at a little every second. Calm brings it back at 0.03 a second, faster beside his squad. A kill helps.

- Below 0.55: **shaken**. He walks, doesn't sprint.
- Shaken and under fire: **pinned**. He stays down and shoots back.
- Below 0.2: **broken**. He runs back about 22 m, doesn't fire, and rallies after 12 seconds.

So attacks can fail without everybody dying. Nerve is off in capture the flag.

### 15.12 Levels

| | Easy | Normal | Hard |
| --- | --- | --- | --- |
| Reaction time | × 1.6 | 1 | × 0.75 |
| Aim error | × 1.35 | 1 | × 0.8 |
| Sight | × 0.8 | 1 | 1 |
| News reaches the side after | 3 s | 0.5 s | at once |
| The side remembers an enemy | 10 s | 20 s | 30 s |
| Time between grenades in a squad | 20 s | 8 s | 5 s |
| Loss of nerve | × 1.15 | 1 | × 0.75 |
| Fights half and half, holding and moving | no | yes | yes |

Aim changes least. Harder bots are mostly better *informed* and better together.

In a newcomer's first three solo battles on Railhead and Spring Offensive at Easy, the enemy side is **greener** still: half as slow again to react, and aim 1.6 times as wide. On every map bots also use no gas in the first three minutes of those battles.

### 15.13 Being fair to players

- Bots' rounds do less, and they never target a man who has just come back.
- Grenades are rationed for the whole side: about one hand grenade a minute for every eight men.
- Jobs worth doing (lighting a fuse, driving the car, calling the guns, a flag's job) are left to a player near them for a while first.
- Bots get out of seats a player wants.
- They keep clear of a player's line of fire, and friendly artillery isn't called on him.

### 15.14 Keeping it cheap

Each tick has a **budget** of work, counted in points opened and ground samples rather than in milliseconds. Counting this way gives the same battle on every machine. When it is spent, the remaining bots repeat their last order for a tick or a few (never more than about half a second). From 48 a side, each bot thinks every other tick. Searches, sight rays, map redraws and grenade sums all draw on the same budget and are spread out by soldier number.

The team brain knows nothing about this game: it talks to a small description of "a world with soldiers, objectives and walkable ground", so another game could use it.

### 15.15 Proving it

Bots are tuned by counting, not by feel. Seeded battles are played by the dozen without a screen, and the tools count who won, how long it took, how many men ran together, and **mistakes**: staring at an enemy, standing by a grenade, pressing at a wall, walking to and fro. A rule is kept only if the count improves on the same seeds.

### 15.16 Step by step: from "somebody is there" to a shot

A British bot walks up a lane. A German runs across it, 30 m ahead, from left to right at 5.5 m/s.

1. **Tick 0: a look.** His look is due (every 5 to 9 ticks, by his number). He makes a list of enemies within reach by distance alone. That costs nearly nothing.
2. **Could he notice him?** The German is inside his forward view of 63° each way. Otherwise he would have to be within 7 m, or have just fired within 40 m, or be marked by a sniper.
3. **Is he allowed to?** Not if the man came back to life a moment ago, or wears our coat, or if the bot has been told to hold his fire.
4. **Price the nearest eight** (15.4), and try them from the cheapest. Only now is a line of sight drawn, which costs most: is there a wall, smoke, or too many leaves in between? The first one seen is his man. Of men more than 59 m off he tries only one in each look.
5. **Tell the side.** His sighting goes into the side's shared picture.
6. **Ticks 1 to 27 and a bit: he reacts.** He waits 27 ticks and up to 18 more, drawn once for this sighting. Meanwhile:
   - he brings his rifle up and turns, at most 4.3° a tick;
   - his **confidence** climbs by 1/30 each tick he sees the man, and has to reach 0.75.
7. **Where does he aim?** At each look he writes down where the man was, and works out how fast he goes from the last two looks. So his knowledge is up to a third of a second old. The round needs 0.05 s to get there. The right lead would be 0.28 m. He leads by 35 to 70% of it.
8. **The drift.** To that point is added a slow wander: one random offset each second, blended smoothly into the next, inside a circle whose size is

```text
0.05 (0.04 on trench maps) x level x distance x state
  level:    Easy 1.35, Normal 1, Hard 0.8
  distance: 1 up to 60 m; + 1 for every 50 m beyond it
  state:    (1 + 1.5 x suppression + 0.8 x (1 - confidence) + 0.08 x his own speed)
            x (1 + 0.75 x the sway of his sights + shell shock)
```

At 30 m, calm and standing, the circle is 1.5 to 1.8 m across each way from the man. A man is half a metre wide.

9. **Tick 35: may he fire?** Reaction over, confidence high enough, pointing within 7° of where he means to, and no comrade in the line. If there is one, he steps aside instead.
10. **The shot** gets one more small random error, and leaves the barrel like anybody's.
11. He fires two or three, then lowers his aim for about a second. After two to four seconds on one man his attention slips for about a second, unless an enemy is near.
12. **The German reaches the corner.** He is out of sight, and the target is dropped. For two seconds the bot watches where he last saw him. If he shows again within 2.5 seconds, no reaction time is needed.

So a runner who crosses 8 m of open ground is through in a second and a half, just as the first shot comes. That is the game's answer to "can I run across?": yes, once.

### 15.17 Step by step: half a squad moves, half fires

Five men meet enemies 35 m ahead.

1. The squad is *in contact* when one of its men has seen an enemy in the last few seconds.
2. Its living men are numbered 0 to 4. A bit flips every 75 ticks. On 0, the men with even numbers move and the others hold. Then the reverse.
3. A holder stops and crouches. Past 18 m in open ground he lies down. He fires.
4. A mover walks on along his route, still aiming, as long as his suppression is under 0.5. Over that he holds too.
5. The two or three told to take the flag don't take turns. They go in while the rest fire.
6. Under 12 m nobody takes turns: everybody fights as he can.

On Easy they don't do this at all. They go on one by one.

### 15.18 Step by step: choosing where to stand

1. The squad's flag is known. The bot has no post, or stood at the last one for 8 seconds, or has made no way for 3, or is being shot at where his post gives no cover.
2. **The list of posts** of that flag for his side is fetched. It is made once every 6 seconds for everybody: a grid of 2.1 m out to 10 m, 3 rings further out, windows and upper floors within 25 m. Each is tested for room and level ground, and given its cover from the enemy's side, 0 to 1.
3. **Each post gets a price.** Lower is better:

```text
  0.12 x metres to walk
- 11 x cover
+ 0.8 x metres away from the distance he wants to keep
       (7 m; a defender and a man covering an attack want to be further out)
+ 8 x metres closer than 2.4 m to where a friend stands or is going
+ 1.5 x metres further than 8 m from his squad
- up to 4 on the side the enemy comes from, for a defender
- 8 to 20 for a window that looks at the enemy, + 20 for one that looks away
+ 35 if he is to take the flag and the post is outside the ring
+ a crumb of his own, so that two men don't think exactly alike
```

4. **Under fire,** the best few are looked at again, with cover from where the shots really come from.
5. **Is there a way?** A route is searched for the best one. If there is none, the next, ten at most.
6. He goes, and stays for 8 seconds after he arrives. For a flag that isn't ours, three men at a time choose posts in the ring itself. The rest shoot for them.

A new post may need ten route searches. When a flag falls and forty men want one in the same tick, they are served in turn until that tick's 3,000 points are spent. The others keep walking and ask again in the next.

### 15.19 Step by step: a route

1. **The lattice** was made before the battle: points every few metres, and a line between two if the walking rules really take a man along it.
2. Find the nearest point he can walk to, from him and from his goal. Answers are remembered.
3. **Search (A\*).** Keep a heap of open points, sorted by *cost so far + straight distance to the goal*. Take the cheapest, look at its neighbours, write down a cheaper way to each. Stop at the goal.
4. **Cost** is metres, plus extra for a step through danger (each metre counts as up to 3.6 more where men of his side have just died, and that fades within half a minute or so), water, gas, wire, or the airship's fire. So a longer, safer way wins if it isn't much longer.
5. At most 3,000 points are opened. If that is not enough, he gets the way to the opened point nearest the goal, and searches again from nearer.
6. **Walking it.** He makes for the first point. When he is within a metre of it and can walk straight to the second, he drops the first. That rounds off the corners.

**When the ground changes:** the box round the crater or wall is marked. Only lines through that box are tested again, a few each tick. Everyone goes on using the old lattice until the new one is complete, and then all change in one tick. A man whose next step no longer exists plans again.

**When he is stuck.** He has pressed to walk for a second and a half and moved less than 15 cm. Try his heading turned by 45° left and right, then 90°, 135° and 180°. Take the first in which the walking rules let him step, for half a second, and plan again. If he comes back to the same spot, begin with the next one.

### 15.20 Step by step: what the side knows

1. One of our squads sees a German at the mill at 10:00:00. A belief is written: this man, this place, this time. On Normal it reaches the side half a second later.
2. For 3 seconds it counts as one man.
3. Then it fades evenly to nothing at 20 seconds. Meanwhile it spreads on the map by 1.2 m a second, up to 16 m, since he may have walked.
4. If somebody else sees him, it is written anew. If he is only heard, it counts as half a man. If he wounded somebody, seven tenths, in the direction of the shot.
5. Each second the map is drawn: for each cell of 4 m, our strength and theirs, each man's falling away over 20 m.

At 10:00:10 the commander counts the German at the mill as about six tenths of a man, somewhere within 12 m. If he left at once, the side still sends men to the mill. That is meant.

### 15.21 Step by step: one plan of the commander

Blue has 40 men in 8 squads. Flags: A and B blue, C and D red. Every 60 ticks:

1. **Count.** Around each flag, within 30 m: how many enemies are believed there? A: 0, B: 3, C: 6, D: 2.
2. **Hold.** B is threatened. It needs 3 × 1.2 = 4 men. The nearest squad goes. A squad already bound for a flag counts as 20 m nearer, so that plans don't swap squads about.
3. **Main effort.** Price of each red flag: `1.5 × believed enemies + walk / 12 + 2 if somebody owns it`.

```text
C: 1.5 x 6 +  70 / 12 + 2 = 16.8
D: 1.5 x 2 + 120 / 12 + 2 = 15.0   -> D
```

4. Once chosen, it stays for 60 seconds at least. After that it changes only for a flag more than 6 cheaper. An attacker who is winning ground at it stays longer.
5. **Reserve.** With four squads or more, one stays at our flag nearest to D.
6. **Mass.** D gets the most of: 8 men, 1.5 × 2 = 3, half of the 30 left. So 15: three squads.
7. **Pin.** One squad goes to C, so that its six men stay there. What is left joins D.
8. A squad sent against a flag stays on it for a minute, whatever the next plans say. It needs that long to walk there.

**A defence with phases** thinks the other way round. The attackers need *every* open flag, so it is enough to keep **one**. The side picks the flag furthest from the attackers, counts each house near it as 15 m more, puts at least three squads there, and only an outpost at each of the others. Where lanes advance apart this doesn't help, so there it holds all of them.

### 15.22 Step by step: a wave

1. **The line.** Measure back from the flag: 38 m, 43, 48, 53, 58. The first distance at which the flag's defenders can't see the spot is where the line forms. Places are laid 2.4 m apart, 13 to a rank, three ranks.
2. **Places.** Each rifleman of the attacking squads who is further out than the line takes the free place nearest him. Men already in the fight stay in it.
3. **Waiting.** On his place he crouches and watches the front.
4. **The whistle** blows when two fifths of the side's living men are in place, or the first has waited 22 seconds and six are there, or 44 seconds and three.
5. **Shells first.** If the guns are ready, or will be within 6 seconds, the line waits for them. A strike is called 7 m in front of the flag. The whistle is timed so that men running at 5.5 m/s are 9 m from the flag as the last shell lands: from 48 m, seven seconds before it. They never wait longer than 16 seconds for it.
6. **Over.** They run, and fight only what is within 9 m, until they are 15 m from the flag or 22 seconds have passed.
7. **On the flag.** For 45 seconds from the whistle every man of it makes for the ring itself.
8. Every third wave is a **big push**: it waits for three fifths of the men or 26 seconds, and one man in six throws smoke 4 seconds before.

**The stand against it.** When the defence believes the flag is to be attacked:

1. A line is laid 5 to 15 m in front, 2.6 m between places, 17 at most. At each place the distance with the best cover and a clear view ahead wins.
2. One man in five stays back as a reserve.
3. Whoever hears the enemy's whistle within 85 m stands to for 11 seconds: he takes his place and **holds his fire**.
4. The first enemy within 27 m of any man of it, or the first man under real fire, looses the whole line at once.
5. If the enemy gets into the ring, the reserve and three men of the line go in and clear it.

### 15.23 Step by step: a man's nerve through a bad minute

Normal level. Nerve is 1 at the start.

| Time | What happens | Nerve |
| --- | --- | --- |
| 0 s | | 1.00 |
| 2 s | A man of his squad falls 6 m away: − 0.12 − 0.08 | 0.80 |
| 4 s | He is hit for 40: − 40 × 0.005 | 0.60 |
| 4 to 9 s | A machine gun keeps him at suppression 0.9: − (0.9 − 0.3) × 0.09 each second | 0.33 |
| 9 s | **Shaken** (below 0.55) and suppressed over 0.4: **pinned**. He stays down and fires back | |
| 10 s | Another man falls 10 m away: − 0.12 | 0.21 |
| 11 s | One more: − 0.12 | 0.09 |
| 11 s | **Broken** (below 0.2). He runs back 22 m and doesn't fire | |
| 23 s | He rallies | 0.45 |
| after 3 s of calm | + 0.03 a second, or 0.048 with three of his squad within 10 m | |
| about 35 s | He is steady again and goes back | 0.56 |

Killing an enemy gives 0.06 back at any time.

### 15.24 Step by step: one tick's thinking

1. The tick starts with a full purse: 3,000 points. A point is about ten microseconds of work, but it is **counted**, as points opened in a search and ground samples taken. It is never measured with a clock, so a slow machine and a fast one play the same battle.
2. Bots are served in order. Each first runs his own list (15.2), and what it costs is taken from the purse.
3. When the purse is empty the rest repeat their last order: go on walking, aiming, firing. Presses of a key are not repeated.
4. A bot who has waited 6 ticks may still decide past the limit, up to 5,000 points for the tick. Past that, three at most.
5. In battles of 48 a side or more, each bot decides every other tick anyway.
6. At 60 steps a second the bots' decisions for the next tick start in the half tick before it, up to 700 points, so that the load is even.

A player doesn't notice a bot being 100 ms late. He notices a hitch of 100 ms at once. So bots always give way.

**Where it lives:** `src/bot-brain.ts` (the soldier), `src/ai/` (side, squad, nerve, targets, waves), `src/engine/nav/` and `src/navigation.ts` (routes), `src/village-tactics.ts` (posts), `src/bot-*.ts` (one habit or job each), `src/bot-settings.ts` (levels), [BOT_BRAIN.md](BOT_BRAIN.md), [BOT_SCORECARD.md](BOT_SCORECARD.md).

## 16. What only a player gets

These things exist because only bots lose by them. They make one person matter in a battle of eighty.

### 16.1 The section

On most maps five bots belong to the player (never more than three fifths of his side's bots, shared if there are several players). They are ordinary soldiers. Only *where they go* is his.

One key gives the order, read from what he looks at:

| He looks at | They |
| --- | --- |
| A flag (to 160 m) | Storm it |
| A gun | Man it |
| Ground (to 70 m) | Hold it |
| The same thing again, or nothing | Come back to him |

They follow in file at walking pace, run if he gets more than 14 m ahead, ride with him, and throw smoke for him. If he is idle for 20 seconds or comes back far away they fight for the flags like anybody, until he is near. A man who dies is replaced by a stranger after 12 seconds. One who lives earns a stripe every 90 seconds, up to three, keeps his name, and may be there again in the next battle.

### 16.2 The whistle

A player's whistle calls up to twelve riflemen within 45 m, those the commander can best spare. They form a line on him. At a second press, or when four fifths are there, or after 12 seconds, it blows and they all go over where he is looking. They then fight on for that flag for 35 seconds. With fewer than three men near, nothing happens and nothing is spent.

### 16.3 The score streak

There is exactly one. Score in the battle fills a bar of **500**:

| Deed | Points |
| --- | --- |
| Kill | 50 (+ 25 near a flag his side holds) |
| Assist | 20 |
| A flag brought home | 150 |
| A comrade brought back | 100 |
| Breaking an iron trooper's plate | 150 |
| A squad job done | 200 |
| A gun or telephone sabotaged as a spy | 100 |
| A friend through a gap he cut | 20 |

A full bar buys **30 seconds at the gun of a two-seater** circling over the battle, with four bombs. His body leaves the ground. The pilot flies round the middle of the twelve nearest enemies at 28 m, and takes orders: go round *there*, make a low pass along my line, pull up. What he looks at is marked for his side. Nothing he does up there fills the bar. Afterwards he is back where he stood, safe for 3 seconds. One aeroplane a side at a time. Not in the fort, on the airship or in missions.

The bar survives death and starts empty in every battle.

### 16.4 The iron trooper

Where all players are on one side, the enemy sometimes sends **one man in steel plate** with a machine gun at the hip: the first after 2½ minutes, the next 200 seconds after the last one fell. He walks at 3.1 m/s straight at the players, and both sides always see where he is. The plate has 240 points:

| | Cost to the plate for each point of damage |
| --- | --- |
| Bullet | 0.4 |
| Blast | 1.6 |
| Anti-tank round | 2.5 |
| Blade from the front | 0.6 |
| Blade from behind, flame, gas | Goes straight through to the man |

So there is always a cleverer answer than shooting.

### 16.5 Squad jobs

Co-op only, and only when the whole squad is on one side. When a flag falls on a big attack, the squad may be offered **one job behind the lines** for 8 seconds after the quiet. The battle goes on without them, so it is a gamble.

| Job | What they do | What the side wins |
| --- | --- | --- |
| His great gun | Hold **Use** for 4 s to set a bomb, keep him off for 16 s | The enemy has no artillery |
| His officer | Take him at his post and walk him home | His bots fight worse |
| A lost patrol | Find three men and bring them home | All enemies show on the map |

They have four minutes to do it and two to get home to a flag their side holds. Getting home is part of it. The prize lasts until the next flag falls, and at least 90 seconds. If they fail, the enemy charges. Offers come at least 2½ minutes apart.

### 16.6 Pointing

One key marks what a player looks at, for his side to see: an enemy, a place, a thing. Calls are wordless.

### 16.7 Step by step: one order to the section

1. **Falling in.** When the player first does something, the five free bots nearest him become his section. A bot who is driving, crewing a gun or carrying a flag isn't free. Every ten ticks the count is put right.
2. **He presses the key.** The game asks, in this order: is a flag within 5° of the middle of his view, no more than 160 m away? A gun he could man? Otherwise, where does his look meet the ground within 70 m?
3. That becomes the section's **order**: storm, man or hold. If it is the same as the order they have, or he looked at nothing, the order becomes *form on me*.
4. **Each man gets a place** from the order: in the flag's ring, round the gun, spread over the ground pointed at, or in file behind the player along the way he has really walked. So they follow him through a trench and don't climb out of it.
5. In his own thinking (15.2) this place takes the place of the commander's. Everything above it still comes first: grenades, shells, gas. He aims, fires and hides with an ordinary bot's skill.
6. **Following.** He starts walking when the player is 4 m ahead and stops at 1.5 m. Past 14 m he runs, whatever he is shooting at.
7. **Done.** When the flag is theirs, or the gun is free of enemies, the order ends and they form on him again.
8. **He falls.** They are on their own, and fight for the flags. If he comes back more than 90 m away from them, they stay there until he is nearer.
9. **One of them falls.** His place is empty for 12 seconds. Then the nearest free bot takes it, without a stripe.

### 16.8 Step by step: score, and what it buys

1. Something happens: a death, a capture, a rescue. At the start of the next tick the list of what happened is read, and whoever earned something gets it: `bar = min(500, bar + points)`.
2. A kill by a player at B, which his side holds: 50, and 25 more because one of the two stood within 14 m of the flag.
3. At 500 the key lights up. He can wait. More score adds nothing.
4. **He presses it.** It is refused, with the reason, if he is down, in a vehicle, climbing, carrying a flag, or if his side's aeroplane is out.
5. The bar goes to zero. His place, weapon and ammunition are written down, and his body is taken off the field.
6. **Where does she fly?** Round the middle of the twelve enemies nearest to where he stood: a circle of 46 m, 28 m up, at 17 m/s. That is once round in 17 seconds.
7. **For 30 seconds** he has the observer's gun and four bombs, one a second at most. The gun turns by itself to stay on the place he looks at, for nine tenths of her turning. The last tenth is his.
8. **Orders to the pilot:** *go round there* moves the middle of the circle. *Low pass* flies at 12 m along his line of sight at 25 m/s. *Pull up* goes to 52 m, where less reaches her. She leans into a turn and needs time to get round.
9. Enemies close to where he looks (within 7°) are marked for his side for 12 seconds.
10. **Time is up.** He is back where he stood with what he had. If an enemy is within 8 m of that place, or something has been built there, he comes back with his side as if he had fallen. Nobody can hurt him for 3 seconds.

### 16.9 Step by step: a man in steel plate

1. Every player is on one side, and 2½ minutes have gone.
2. Once a second the other side looks for a man to put in plate: a bot who has just come back, more than 16 m from every player. After 15 seconds without one, any bot will do.
3. He gets 240 points of plate over his own 100, and a machine gun with 300 rounds.
4. He can't run, crouch, lie down or use sights. Nothing suppresses him. Both sides see where he is all the time.
5. **Where does he go?** To a player within 45 m. Otherwise to the nearest flag his side wants. He stops 9 m from a player he can see and fires from there.
6. **Each hit** is charged to the plate first:

| Hit | Damage | Plate loses |
| --- | --- | --- |
| A rifle round | 100 | 40 |
| A grenade close by | 120 | 192 |
| An anti-tank round | 100 | 250: through, and the rest goes to the man |
| A bayonet in the back | 100 | nothing: it kills him |

7. When the plate is gone he is a man with a machine gun.
8. The next one comes 200 seconds after he has fallen.

### 16.10 Step by step: a squad job

1. A flag falls, and the lull begins (11.15). The game looks for a job that can be done: at least 2½ minutes since the last one, at least three minutes left on the attack's clock, and no enemy spawn within 26 m of the place. It takes one at random, but not the last one again.
2. **The offer** stands through the lull and 8 seconds more. One *yes* is enough for the squad.
3. **Go.** Four minutes. Anybody who has been within 30 m of the gun is now a *raider*.
4. One man holds Use for 4 seconds to set the bomb. An enemy needs 8 seconds to take it off. If he does, they have at least 25 seconds to set another.
5. **16 seconds later** the gun goes up. For 20 seconds the enemy's bots don't notice raiders more than 10 m away, unless they are shot at. That is the chance to slip off.
6. **Home.** Within two minutes one raider has to stand at a flag his side holds, at least 60 m from the gun. Each one who does gets 200 points.
7. **Won:** no enemy artillery until the next flag falls, and for 90 seconds at least. Then a new gun is put up when no player is within 70 m of it.
8. **Failed** (too late, or all raiders down): for 45 seconds the enemy may charge, twice at most, from up to 60 m.

### 16.11 Step by step: pointing at something

1. The key is pressed. At most once in a second and a half.
2. **What is under the sights?** In this order: an enemy within 3.4° of the crosshair whom the player can really see (150 m, less in fog); an enemy tank; a wounded friend; a flag; otherwise the place his look ends, up to 200 m.
3. The mark stays on a man or tank for 6 seconds and goes where he goes. On a place it stays for 8.
4. If a friend's mark is under his sights, the press *answers* it: the friend sees "on my way".
5. An enemy in our coat is not marked as an enemy, so a mark does not give a spy away.

**Where it lives:** `src/section.ts`, `src/muster.ts`, `src/charge.ts`, `src/valour.ts`, `src/gunner-turn.ts`, `src/gunship.ts`, `src/iron-rules.ts`, `src/iron-trooper.ts`, `src/squad-job.ts`, `src/job-state.ts`.

## 17. Missions

Five missions for one to four players against bots. Each uses a battlefield but is a little game of its own, about five to fifteen minutes long.

### 17.1 What they share

- Only the players fight on their side, and nobody is replaced. A downed player waits for a friend. The last one standing may drag himself up three, two or one times, by level.
- A player who bled out is back once the next job is done.
- Enemies do 30, 40 or 42% of their usual damage, by level.
- **No two goes are the same.** Where guards stand, which jobs come up and what goes wrong are dealt from the match's seed.
- **More players, more enemies.**
- **Checkpoints.** After a failure the next go starts from the last big step.
- Winning a level earns its star.

One **director** runs them all. A mission is a script of steps; the director handles reinforcements, pressure and rest:

```text
pressure rises with wounds, men down and kills close by
when it is full: nobody new comes for 9 to 32 s (by level)
before each dramatic event: 6 s of quiet; after it: a rest
```

Every mission is tested by **scripted players** that must win most of the time on Easy and lose often on Hard.

A player's class counts in a mission as it does in a battle, but for the time he spends in an aeroplane, where everybody has the aeroplane's own gun. So no class is offered for Dawn Patrol, nor for Eye in the Sky alone, where he goes between the aeroplane and a rifleman on foot. With friends it is offered, for those on foot.

### 17.2 Burn the Airship

*Zeppelin.* The party lies on the wings of two-seaters, rides up out of the cloud and drops onto an airship. Jobs, in any order: blow off an engine car; empty the bomb racks; two of four smaller ones (radio, gas valve, the officer's key, a fuel drum). Then one of their own aeroplanes crashes into her and tears a hole that must be crossed. Last, the wheel: tie it over and hold the control car through four rushes while she turns, for 84 seconds (60 with a player steering), into the next airship. Then run: a wall of fire starts 11 to 18 m behind and follows at 3 to 4.7 m/s, all the way to the stern and off the end, with a parachute.

### 17.3 Lights Out

*Ypres at night.* A raid to steal plans from a dugout. This is the stealth mission.

- Guards have a measure of **doubt**. Light, movement and stance decide how far a man is seen: crouched six tenths of the distance, crawling four tenths, lying still almost nothing. Runners are heard at 15 m, walkers at 6.5.
- Half sure, a guard comes to look. Quite sure, he shouts two or three seconds later, unless he is stopped.
- Flares go up now and then: **stand still**.
- A shout wakes the near ones, and one runs for the gong. If he gets there everyone is awake.
- Players carry a club and cutters, throw tins to draw guards, hide bodies, can cut the telephone, stop the generator and blow up the shell store.
- After the theft is found out, run home.

### 17.4 Eye in the Sky

*Spring Offensive, in fog.* Two airmen are down. One player has the observer's gun and eight bombs in an aeroplane circling above; the others go on foot. (Alone, a player changes between the two at will.) Cut the first out of his wreck and carry him to the ruined church, then free the second before his guards get him to their trench, and bring him there too. Then the fog lifts on a whole attack: up to 120 men and a tank. Hold for 90 seconds, then drive both home in a car under the aeroplane's gun.

### 17.5 The Last Charge

*Beersheba, 1917.* A hundred horsemen against trenches at sunset. Up to the first trench the charge runs on rails: trot, canter, gallop, jump. Past it the horse is free. **The horse is the weapon**: any part of him that touches an enemy at speed kills. The sabre only reaches further. He takes most of the bullets meant for his rider. Then silence the guns at the edge of the town, cut the fuses on three wells before two are blown, and make a last stand. Riders can pull a fallen friend up behind them. The other riders stay and fight.

### 17.6 Dawn Patrol

*Flanders from the air.* A pilot and an observer share each of two aeroplanes. Cross the lines in formation, burn three balloons, bomb a moving train or an airfield, fight a whole squadron and then its leader (a triplane that turns inside everybody, a diver from above, or two brothers), put out a fire on the wing, and land without an engine.

Flying is made easy: the pilot **looks** where he wants to go and the machine banks and pulls after his look. It stalls below about 70 km/h. Clouds hide anyone. The further an enemy falls behind, the faster he comes on, so nobody is bored. Two or three enemies attack at a time; the rest circle.

### 17.7 Step by step: the director

This runs under every mission, once a tick, whatever the story is.

1. **Deal the cards.** When the mission starts it draws one number, and everything that differs between two goes comes from it: where the guards stand, which jobs are offered, what goes wrong and when. Each question has its own name ("patrol", "trouble 1"), and the answer is worked out from the number and the name. So the order in which questions are asked never matters, every player's machine gets the same answers, and a go that restarts from a checkpoint meets the same guards again.
2. **Measure the heat.** One figure from 0 to 1 says how hard the party is pressed:

   ```text
   each wound                  + health lost / 160, divided among the party
   a man goes down             + 0.45
   an enemy killed close by    + 0.05
   no enemy within 22 m        - a little each tick (full to empty in 26 s)
   ```
3. **Let it peak.** At 1 the fight is allowed to stay at its height for 5 seconds.
4. **Rest.** Then nobody new is sent for 16, 12 or 9 seconds (Easy, Normal, Hard). The rest ends only when the heat has fallen below 0.4, but never lasts more than twice that long. Enemies already there go on fighting.
5. **Send men.** Outside a rest, the mission's own script asks for reinforcements: "up to three hunters, one every 12 seconds". The director brings a man on at a door, trench mouth or hatch well away from every player, where none of them can see him appear. He takes the place of an enemy who has not been seen yet, or of the one who has been dead longest, so the number of soldiers never grows.
6. **Play a beat.** Dramatic events (a plane crashes, a fire breaks out) are dealt in advance, 20 to 35 seconds apart. Six seconds before one, the field goes quiet, so that it lands in silence. A rest follows it. A new part of the mission is left alone for its first 8 seconds, so that nobody has to read and fight at once.
7. **Work at the jobs.** Almost every job is the same: stand within reach, hold **Use**, and a ring fills. Letting go keeps what was done. Two players can't fill it faster, but one can guard the other.
8. **Get up again.** A player who is down can be bandaged by another. If nobody else is standing, he can hold **Use** for 3 seconds and rise with 45 health. The party has three, two or one of these by level.
9. **Lose.** The mission fails when nobody stands and nobody can rise, when its time runs out, or when its own condition is broken (the airship burns with them aboard, the captive is lost). The next go starts from the last checkpoint.
10. **Empty places.** With fewer than four players the other places are simply empty. Somebody who joins late appears beside a friend who is on his feet.

### 17.8 Step by step: how a guard notices somebody (Lights Out)

Every guard has a doubt between 0 and 1 for the whole party. Each tick:

1. **Can he see that far tonight?** Darkness gives a distance: a few metres in the open dark, much more near a lamp, under a flare or in the searchlight.
2. **Shrink it for stance and movement.** Standing counts in full, crouched 0.62, crawling 0.38, lying still 0.12 to 0.18.
3. **Is the man inside it,** within 60° of where the guard faces, with nothing solid between? If so, doubt grows:

   ```text
   pace  = from 0.45 a second at the edge of that distance to 2.8 a second close up
           (7 a second within 2.6 m)
   doubt = doubt + pace * (0.4, 0.6 or 0.65 by level) / 30
   ```

   At Normal a man at the edge of sight has nearly four seconds to get out of it; one right in front of the guard has a little over half a second.
4. **Does he hear something?** A runner within 15 m, a walker within 6.5. Crouched men are silent. Hearing alone never takes doubt past 0.6: he comes to look, but he doesn't shout.
5. **Act on it.**

   | Doubt | What he does |
   | --- | --- |
   | 0.3 | Stops and turns toward it |
   | 0.5 | Walks there (up to 24 m), and stops 3 to 5 m short |
   | 1 | Is sure. He raises his rifle, and **shouts** 2.3 to 3.3 seconds later |

   With nothing more to see or hear, doubt waits 3 seconds and then fades by 0.16 a second.
6. **Other ways to be sure.** A shot within 26 m, or a body within 11 m, makes him sure at once. A shot within 75 m gives 0.9. A thrown tin within 15 m gives 0.65 for 4 seconds: enough to send him to the tin, never enough for a shout.
7. **The shout.** If he is killed before those seconds are up there is no shout. If he gets it out, everybody within 17 m wakes, and one man runs for the gong, up to 60 m. Four seconds of ringing wake the whole trench. If nobody reaches the gong, the noise wakes them all after 25 seconds anyway.
8. **After that** there is no more hiding: 3 or 4 hunters are after the party at once (one more for each extra player), and a new one comes every 9 to 13 seconds.

**A flare** warns for 2 seconds as it climbs, burns for 9, and is followed by 10 to 16 dark seconds. Under it a *moving* man is seen from 40 to 60 m away; a man who stands still is seen no further than in the dark. That one rule makes the whole party freeze together.

**An example.** Two players crawl up to the wire. A flare goes up; they lie still and the sentry's distance for them stays at under two metres. It goes out. One runs for the trench, 12 m from a guard: heard, 0.6, and the guard walks over. The other throws a tin behind him. He turns to it. A club from behind ends it with no shot, and the body is dragged out of the lamp's light before the patrol comes round.

**The job itself:** cut the line (3 s), find the plans (4 s), perhaps put out the lights (1.5 s at the generator). The theft is found out 40 seconds after it is done, 60 if the telephone was cut, 3 if somebody has shouted. Then run for it: the mission is won when everybody who still stands is within 5 m of their own trench.

### 17.9 Step by step: the airship, from the wing to the fall

1. **The ride.** The party lies on the wings of two-seaters that come up through the cloud one after another. At 17 seconds one of the other machines is shot down beside them. From 31 seconds they may let go; at 34 they are off whether they meant to or not. The drop is less than a second. That is the first checkpoint, and the mission's clock starts here.
2. **Quiet.** Nobody hunts them until they have done a job or killed somebody, or for 40 seconds.
3. **The jobs,** in any order. Which engine car, and which two of the four small jobs, were dealt at the start.

   | Job | How |
   | --- | --- |
   | Engine car | Plant a charge in 3.5 s; 9 s to get back inside. Whoever is still out in the car falls with it |
   | Bomb racks | Two levers, 2 s each. With the second, tons lighter, she leaps |
   | Radio | 2.5 s. Hunters then come 1.7 times less often |
   | Gas valve | 3 s |
   | Petrol | 2.5 s to start it running; it catches 6 s later |
   | Officer's key | He changes his place every 14 s; find him, and take it |
4. **Hunters.** One or two at a time for one player, and a little more for each friend, every 10 to 15 seconds, always from a door at least 16 m away.
5. **The crash.** One of their own aeroplanes is hit. It is seen for 5 seconds as it comes, strikes her side, hurts whoever is near (45), and leaves a hole across the gallery that has to be jumped or climbed round.
6. **Take the wheel.** Second checkpoint. Tying it takes 2.5 seconds. Then:

   ```text
   turned = turned + 1/84 a second          (1.4 times as fast with a player at the wheel)
   if an enemy is alone with the wheel for 3 s: he cuts it loose,
        and she swings slowly back until it is tied again
   rushes at 3%, 20%, 50% and 80% of the turn; the last two from both ends at once
   something breaks at 33% and at 64%: one of the party has to leave and mend it
   ```
7. **They meet.** The two airships touch bow to bow, and fire comes aboard at the front.
8. **Run.** The party has to get from the bow to the stern through the whole ship. The fire is a moving wall:

   ```text
   start   18, 14 or 11 m behind the last man
   speed   3, 4 or 4.7 m/s, and up to 2.4 times that while it is over 17 m behind
   waits   6 s, once, when somebody falls
   inside  40 health a second
   ```

   So it is always close enough to hear, and nobody is beaten by it alone. Walls and floors break behind them as it passes.
9. **Jump.** Off the stern. **Jump** or **Use** opens the parachute from 0.6 seconds after stepping off; by 3.2 it opens by itself. His fall slows from up to 17 m/s to about 3, and he looks about as he hangs there and watches her break up above him.

### 17.10 Step by step: the church in the fog (Eye in the Sky)

1. **Two halves of a party.** One player sits in the aeroplane with a machine gun and eight bombs. She circles a point that slowly follows the men on foot (12% of the way each second), a little toward the enemy. He can send the pilot over in a low pass, up high, or to another place, and it stays there until the men are 85 m from it.
2. **His eyes are theirs.** Whoever is near his line of sight is marked for those below, who can see only a few metres in the fog. This is what makes the two halves need each other.
3. **The first airman.** 16 seconds to cut him out of the wreck. At 30% of it a patrol of two to four men comes. He can't walk: somebody takes him on his back, and has only a pistol while he carries him. Let fall, he can be picked up again in a second and a half.
4. **The second airman.** As soon as the first lies in the church, the news comes that the other has been caught. Guards (three to five) walk him to their own trench: 100, 75 or 60 seconds. They see the party at 40 m and turn to fight for 6 seconds at a time, which stops them. Once no guard is within 6 m, his rope takes 2.5 seconds to cut. He then follows by himself. A bomb of ours within 5.5 m of him kills him.
5. **Back to the church** with him.
6. **The fog lifts,** over 14 seconds, and there they are: squads of five, a new one every 4 seconds, walking, 70 to 120 men in all. They come on past and toward the church. Within 36 m some turn on the party, but never more than four, six or eight at once; the others halt at 25 m and fire, seldom and wide. That is why a hundred men look like the end of the world and can be held by three. A tank comes after 9 seconds (on Hard a second one 20 seconds later).
7. **Hold for 90 seconds.** The church is lost if an enemy stands in it for 10 seconds with none of the party within 18 m.
8. **Ground fire.** Machine guns within 125 m wear the aeroplane down: nearly twice as fast in a low pass, a third as fast up high. When she has had enough she catches fire and turns for home; the gunner beats it out (9 seconds held, 24 if he does nothing) and she comes back. After too many times she is lost.
9. **Home.** A car takes them all. It drives itself, at 14 m/s, through three to six road blocks, which the man above must open with the bombs he has left and the men in the car with their rifles.

**Alone,** a player changes between the gun and the ground whenever he likes. Whichever he leaves goes on by itself: on foot a scripted man walks to the next job, lies low when he is badly hit, and fights whoever comes within 14 m.

### 17.11 Step by step: a horse, and the charge (The Last Charge)

**The horse, each tick:**

```text
paces:   halt 0    walk 1.8    trot 4.1    canter 7.1    gallop 11.6   (m/s)
forward: one press = one pace up; held = another every half second
speed:   + 2.6 a second up to his pace, - 4.2 a second down to it
turn:    toward where the rider looks: 2.7 rad/s standing, 0.72 at the gallop
spur:    2.3 m/s more for 5 s, then 14 s to get his wind back
```

1. **Something in the way.** He tries to go round it by himself: a little to one side, then the other, then further (23°, 46°, 69°). Only if none works does he stop. A player should never be stuck on a tent peg.
2. **Jumping.** Over 4.3 m/s upward he clears a wall of 1.12 m and any trench on the field. Taken too late or too slow, he scrambles across at half speed instead of refusing.
3. **The horse is the weapon.** If any part of him touches an enemy while he moves faster than 1.2 m/s, that man is dead. Nothing has to be aimed.
4. **The sabre** is a cut of half a second, whose edge is live for about a fifth of a second in the middle. Above 8.5 m/s it can also be held out straight ahead.
5. **Being hit.** A round meant for the rider goes into his horse, who has 100 health of his own; the rider feels about a fifth of it, and nothing once he is below 30. So nobody is shot out of the saddle: the horse always goes first. When he falls, the rider is thrown and lies for a second and a half; he fights on foot, and a loose horse comes to him from up to 42 m away. Or a friend pulls him up behind.

**The charge, step by step:**

1. They line up at sunset, three lines of 32 riders, with the players among them, for 20 seconds.
2. **On rails.** To the first trench everyone's pace is set by the story: walk, trot, canter, gallop. A player steers up to 7 m to either side, and can spur, jump and cut. The fire takes a quarter to two fifths of the *other* riders (24, 32 or 40% by level), and more of them the nearer they come. Only about one enemy in ten aims at a player. The field artillery's shells are mostly for the eye: they kill within 3 m and keep heads down.
3. **The trench** is jumped, and the horse is free. One rider in four jumps down there and clears it on foot.
4. The riders who are left ride on over the trenches, cutting at whoever is under them, and now and then one is brought down.
5. Each **battery** is silenced by killing its crew.
6. The **wells.** An engineer lights fuses at three wells, one 32 seconds after another; they burn 120, 85 or 60 seconds. Pull one out in 3 seconds. Two lost wells lose the battle.
7. **Last stand,** 55 to 70 seconds, with attacks at 4, 21 and 38 seconds. An enemy who stands within 4.5 m of a well with no friend beside it lights it again in 4 to 6 seconds.

### 17.12 Step by step: flying, and a fight in the air (Dawn Patrol)

**One thirtieth of a second of flight.** The same rules fly the player's machine and the enemy's.

```text
speed  + engine * throttle - drag * speed² - gravity * 0.8 * (how far the nose is up)
held   = how well the wings carry her: 1 well above stalling speed, 0 well below
bank   toward 2.6 times the angle between the nose and where he looks (at most about 70°),
       at no more than 2.7 rad/s
turn   by how far she is banked; the last few degrees by the rudder
nose   toward where he looks up or down, at no more than 0.95 rad/s
if held < 1: the nose drops by itself and she sinks, up to 7 m/s, until she has speed again
move   along the nose
```

1. **The pilot only looks.** To turn right he looks right: she banks, pulls round, and levels out by herself as her nose arrives.
2. **She looks after him.** With the engine open she pulls up by herself before the ground ahead, turns back at the edge of the map, and won't climb through the cloud's ceiling. With the engine shut he is taken to mean it: that is how he lands. Touching down works if she sinks slower than 7.5 m/s and is not banked more than about 34°.
3. **Two guns.** The pilot's fires forward through the propeller: 10 rounds a second, 600 in all, 7 damage. The observer's faces back: 9 damage. When she turns, his gun comes round by itself to stay on what he was looking at, or he could never hit anything.
4. **Aiming at something that moves.** A round flies 420 m/s *plus* the way of the machine it came from. Online, it is judged by where the enemy stood on the shooter's own screen, as on the ground (20.11).

**How an enemy attacks:**

1. Over 190 m away, he flies for a point behind and above his victim's tail.
2. Nearer, he points his nose where a round and the victim would meet.
3. Within 210 m, with his nose less than 6° off that point, he fires, in bursts of a second with pauses between.
4. Within 34 m he breaks off, climbs away to one side, and stays away for 6 to 9 seconds.
5. **Nobody is outrun.** From 130 m behind he starts to gain speed his machine doesn't really have; at 330 m he comes on 14 to 22 m/s faster than his victim. Close behind, he throttles back instead of flying past.
6. **Clouds.** If his victim is in one he has lost him, and casts about for 3 seconds more after he comes out.
7. Only two or three are ever after the players. The rest chase the others of the squadron, and that is to be seen: such a friend lasts 22, 17 or 14 seconds with an enemy on his tail. Shooting that enemy below 60% of his health makes him let go, and the friend is saved.

**From below.** High up, shells burst round her. The longer she flies straight, the closer: from about 29 m wide to 9 m after ten straight seconds. A turn or a cloud spoils their aim again.

A quarter turn takes her about two seconds.

**The day, in order:** take off in formation; cross the lines; three balloons (190 points each, and the winch hauls each down from 250 m toward 95 m once they know, unless the lorry is smashed); a moving train of eight wagons at 14 m/s, where one wagon's shells set off the next, or an airfield of eight machines that start to roll 12 seconds after they hear the engine; a dogfight with twelve; their leader; a fire on the wing (the observer climbs out in 1.6 seconds and beats at it for 8, while the pilot holds her straight, since a hard turn leaves him only able to hold on); and a landing with a dead engine, gliding nearly 4 m forward for each one down.

**Where it lives:** `src/missions/` (one script each, `director.ts`, `pacing.ts`, `crew.ts`, `variety.ts`), `src/cavalry/`, `src/flight/`, `src/gunship.ts`, `src/night.ts`.

## 18. The Training Grounds

A British depot with four things to do. All of it uses the real game: real weapons, real bots, real damage.

**Basic training** is one run of about eight minutes, alone or with friends. A sergeant walks ahead, shows each move, and waits. Parts: obstacle course, rifle range, grenades, bayonet, calling the guns, a wounded man, a tank, and a last assault on live enemies. Rules that make it work:

- One short line on screen at a time, with the player's own keys drawn in it.
- He is corrected on the actual mistake: "wide left", "8 m short", "from the hip".
- Parts of the screen appear only when their lesson comes.
- After 10 seconds a plainer hint comes, and after 25 he may skip. Nobody gets stuck.
- At the end it opens a first battle.

**The shoot house** is the time trial. From a tower, down a rope, through eight positions of pop-up painted figures, to a bell. The clock runs from the rope to the bell, plus 2 seconds for each enemy left standing and 5 for each stretcher bearer hit. Gold is 45 seconds, silver 60, bronze 90. There is a shared table of times.

**Ten exercises** cover everything else, one at a time and without a clock.

**Free practice** lets a player bring any kit and shoot at anything.

**Step by step: one lesson of basic training.** The training is a list of lessons, and each has the same six parts.

1. **Set the stage.** The sergeant walks to the spot and the figures, wire or wounded man for this lesson are put in place. Weapons and keys he hasn't been taught yet stay locked, and so do the parts of the screen that go with them.
2. **Show it.** The sergeant does it himself: slides under the beam, climbs the wall, charges the sack.
3. **Say it** in one line, with the player's own keys drawn in it.
4. **Watch.** The lesson never looks at which key was pressed. It asks the *simulation* whether the thing has happened: did he pass under the beam while sliding, did his round strike the figure, is the man bandaged. So any way of doing it properly counts.
5. **Correct.** Each lesson knows its usual mistakes and looks for them: the shot went left, he stood up in the wire, the grenade fell 8 m short. He hears about that mistake, not the instruction again.
6. **Help.** After 10 seconds without success a plainer line. After 25 he may press a key to skip, which puts everything as if he had done it: the wall is behind him, the house has fallen.

The order is: look, walk, slide, climb, crawl; aim, shoot, reload, half a minute of rapid fire (12 hits make a marksman, 8 a first class shot, 4 a second class one), a machine gun; grenade, smoke; bayonet; glasses, calling the guns; bandage a man, bandage himself; board a tank, drive it, fire its gun, climb out; mask on, mask off, over the top, and take the flag. With friends, up to four, a lesson ends when all of them have done it, and somebody who joins begins at the current one.

**Step by step: a run through the shoot house.**

1. **Ready.** He stands on the tower with a trench broom and three bombs. A shotgun and a rifle lie on a bench, if he would rather.
2. **The rope.** Taking hold of it starts the clock.
3. **Positions 1 to 7.** Each is a room or a lane with its painted figures. They are hinged, and spring up as he comes to the door. They are really enemy soldiers of the simulation with a board for a body: they stand still, don't shoot, and fall to one round. Only twelve are needed, since a figure three positions back is never seen again and its soldier is used for a new one.
4. **Judge each one.** An enemy figure that is hit falls. A stretcher bearer that is hit costs 5 seconds. A bomb drops every figure within 3.6 m, bearers too.
5. **Splits.** At each door he sees his time so far against his best.
6. **The dash.** Position 8 is an open run to a bell. Ringing it stops the clock.
7. **Add it up:** `time = clock + 2 s for each enemy still standing + 5 s for each bearer hit`. Under 45 is gold, under 60 silver, under 90 bronze.

The sergeant walks along a gantry above, level with him, so that there is always somebody to show the way.

**Where it lives:** `src/basic-training.ts`, `src/basic-beats.ts`, `src/shoot-house.ts`, `src/training.ts`, [TRAINING_GROUNDS.md](TRAINING_GROUNDS.md).

## 19. What the player sees and hears

Nothing in this chapter can change who wins. Everything here reads the simulation and its events, and never writes to it.

### 19.1 One frame

```text
take input; turn the view at once (before anything else answers)
run the simulation steps that are due, or apply those a worker sent back
work out where everybody is *between* the last two steps
pose the soldiers near the camera; move the rest as simple stand-ins
spend a small, fixed time on rebuilding ground, effects and sounds
draw: shadows, world, soldiers, smoke, hands and gun, then the finishing pass
update the words on screen that changed
```

The simulation steps 30 times a second and the screen draws 60 or more, so everything that moves is drawn blended between two steps.

### 19.2 The look

Every battlefield is a **1910s war poster**: flat inks, crayon grain, dark outlines, laid over the real picture at half strength. Seven inks a map. Two of them, a blue-black and a warm paper, are the same everywhere, which makes the maps a set. The others belong to the place and the year: straw in 1914, grey slime in 1917, the first green of 1918.

- **Blue, red and fire are the only strong colours.** They are never printed over, and no map's inks may come near them.
- Cloth is a shade darker than the ground, so that men stand clear of it.
- A shell's burst lights the land round it for half a second.
- The five things that make a picture look "deep fried" are contrast, strong colour, speckle, black lines and sharpening. Every new plate is checked for each.

A second look, the **comic** (ink outlines, two flat steps of light), is one setting away.

*How it is made:* after the scene is drawn, each pixel's brightness picks an ink, and its own colour is mixed back in. Outlines come from sudden steps in depth. Smoke is told to this pass, so that no outline shows through it.

### 19.3 The ground and the land

The ground is drawn from the same height function the simulation walks on (chapter 13), in 8 m patches, so a crater looks exactly as deep as it is. When shells change a patch it is rebuilt over several frames, nearest first. Only what is a model (houses, trees, guns, props) is made in Blender, by scripts that give the same file every time. Each has a plain shape made in code that stands in until it arrives, or for good if it never does.

Beyond the wire lies a painted country: hills, ruins, smoke columns, balloons and distant guns, whose sound arrives late.

### 19.4 Soldiers

Each man must be read at a glance, in this order: **whose side, what class, what he is doing.**

- **Side:** a blue or red patch on the back, an armband, and a mark over friends.
- **Army:** the colour of cloth, and the helmet.
- **Class:** the cut of his cloak and one big shape: the medic's satchel, the engineer's shovel, the sniper's ragged hood.
- **Rank** and earned kit are worn by the player's own soldier only.

Men walk, run, stop and turn from **recordings of real people**. Legs are then bent so that each boot lands on the real ground. Crouching, wading and crawling are made in code. Past 40 m a man is drawn as three rigid pieces (body, left leg, right leg), which is far cheaper and can hardly be told apart at that distance.

The dead fall as **loose bodies** under real physics, in the page only: thirteen joined parts. At most 24 lie about, for about twenty seconds. They settle, and are thrown again by later shells. They never block anyone. There is no gore past dark patches.

### 19.5 The player's own hands

- A shot kicks the gun back and up in a few hundredths of a second, then it swings back a little past its rest. Every shot differs slightly.
- The bolt is worked by the hand, and the gun **dips** out of the way while it is, so that he can look for his shot.
- Reloads take exactly as long as the simulation says. The magazine or clip is a real object in the hand.
- In the sights, the front sight is where the round goes. Nothing is added to the screen that the gun doesn't do.
- A mask puts two round glasses before the eyes, misting with each breath.

### 19.6 Feedback

**A hit is one beat.** Everything one shot did is gathered into a single moment: the mark at the crosshair, its sound, the man's flinch. There are four grades: hit, head, down, kill. Otherwise a shotgun would answer nine times.

**Being hit.** Red arcs round the crosshair point to where it came from and turn with the view. Up to eight, for 1.5 seconds.

**Dying.** The eye goes down with the body, colour drains, the heart slows. Then the **killcam** plays the last two seconds from behind the killer's left shoulder, slowed as the blow lands. Each page records the last three seconds of everyone it was shown, so nothing is sent for it and it can reveal nothing new. It ends with the blow: it never shows where the killer went. All of it fits inside the five seconds.

Until he is back he **watches a comrade** who is still fighting, and can change to another with a click.

**The card** says who, with what, from how far, how much health he had left and what you had done to him. A new player gets one line of advice instead.

### 19.7 The screen

The rule: **show what matters now, and nothing else.** Everything is up for the first 45 seconds. After that each part appears only when it has something to say: health while hurt, flags that can be taken, ammunition when low or when **Reload** is pressed.

| Where | What |
| --- | --- |
| Top middle | Score, flags, time; below it, at most two lines of news |
| Middle | Crosshair; just below, what your last shot did; below that, what you can do here |
| Top right | Who killed whom, four lines |
| Bottom left | A map that turns with you: 75 m round, your arrow always up |
| Bottom right | Weapon and ammunition |
| In the world | Flags you can act on, orders, friends' names, jobs |

Passing messages stand in **columns** that stack, so two can never overlap. A test brings up 35 situations at nine window sizes and fails if anything covers anything.

A large map (one key) stays north-up and holds still, since guns are laid on it.

Words are short, plain and for somebody in a hurry. Flags can be marked by shape as well as colour. There are settings for text size, reduced motion and sounds shown on screen.

### 19.8 Sound

Nearly every sound is **computed**, not recorded: gunshots from layers (snap, bark, punch, tail, mechanism), blasts with earth falling back, footsteps by surface. They are made in a worker while the map loads, from seeds, so nothing is downloaded.

**The nearest danger is the clearest sound.** Each sound is judged for what it warns of. An enemy's shot within 30 m, his steps within 8, a shell about to land near, a round going past: each is played louder, and *everything else drops to about half* for a fraction of a second.

- Distance takes away high notes; walls muffle; echo depends on the place.
- The six nearest enemy shots are placed with a model of the human ear, so that front and behind differ on headphones.
- Every shell has its own voice on the way in: a howitzer's whistle, a naval gun's rip, a mortar's wobble.
- Metal and bolts are **clacks**, never clean notes.
- Nobody speaks. A grunt, a whistle, a shout without words.

**Music** plays only as a battle starts. Strings swell through the wait, the band comes in at the whistle, with pipes, fifes, cornets or a zurna by army, and eight seconds later it is gone.

### 19.9 Controls

Keyboard and mouse, or a controller, or touch (chapter 22). Every action can be moved to another key, and everything on screen names the key the player really has. One **Use** key does whatever is possible where he stands, and a line says what that is. Controllers slow down near a visible enemy and never turn the aim by themselves.

### 19.10 Step by step: one picture

1. **The view turns first.** The mouse has moved since the last picture, and the view is turned by it before anything else is asked. Whatever the battle is doing, his own head never waits.
2. **The battle is stepped.** The time since the last picture is added to a small account. For every sixtieth of a second in it, one input is made from the keys and sent to the battle (in its worker, in the page, or at the server). After a long picture at most two ticks are caught up, and the rest is forgotten: a small jump, not a fast-forward.
3. **Which moment is drawn?** Never the newest state, always a point *between* the last two:

   ```text
   share     = how far the clock is from the state before last to the last one (0 to 1)
   position  = before + (last - before) * share
   ```

   His own position is blended the same way, but his view is the one of step 1. The exact moment that was drawn is remembered, because his next shot will be judged by it (20.11).
4. **The camera.** Normally his eyes, moved by the kick of his gun, by near bursts and by his own step. Instead of that, in this order: the intro, a filmed scene, the killcam, the view of a dead man, a comrade he watches.
5. **The soldiers.** Those near the camera are posed limb by limb; those past 40 m are three rigid pieces; those behind a hill or out of the picture are not posed at all.
6. **Odd jobs,** with a strict allowance of time. Craters to be rebuilt, effects to be made, sounds to be started: each takes its turn until the time is used up, and goes on with the next picture.
7. **Draw,** in layers: shadows, the world, soldiers, smoke, then his hands and gun on top so that they never poke into a wall, then the printing of 19.2.
8. **Marks and words.** Pins over flags and friends are placed by the same camera, so they don't swim. Of the text only what has changed is touched.

If pictures take too long again and again, the page first draws them a little smaller, then with simpler effects. It never makes the battle slower or easier.

### 19.11 Step by step: what the player feels of one hit

His round strikes an enemy's chest 80 m away.

1. **The simulation** says so in several separate events: the round struck something, a man was hurt, perhaps a man fell or died. A shotgun would say it nine times.
2. **They are gathered** until the next picture. All that belongs to one enemy becomes one blow, with everything it took added up, and its grade is the gravest thing that happened: *hit*, *head*, *down* or *kill*. Gas, fire and bleeding don't count: no trigger was pulled for those.
3. **How heavy it feels:** 0.55 plus a hundredth for each point of health, never under 0.6 or over 1.3.
4. **On that same picture** everything begins at once:
   - the mark at the crosshair, in the shape of its grade and the size of its weight;
   - the sound, dry and close whatever the distance: a slap of cloth, a thud under it, a knock for a head, and for a man who goes down a second, lower thud a moment later;
   - the man flinches, turned by the side on which he was struck;
   - a controller knocks.
5. **Online** it begins when the news arrives, not when the picture it belongs to is drawn a little later. Everything else waits for its turn (20.13); this can't.

**The gun itself.** The kick reaches its top in 1 to 4 hundredths of a second, then swings back a little past its rest and settles, slowly for a rifle, quickly for a pistol. Looking down the sights it is as high but dies away faster, so that the man can be seen again as the round reaches him.

### 19.12 Step by step: which sound is heard

Something makes a noise somewhere.

1. **Is there room for it?** At most 28 sounds play at once, 40 if this one matters. Distant fire has a small allowance of its own, and a new far shot cuts short the roll of the oldest, so a battle on the flank never crowds out what is near. His own shots always sound.
2. **When?** Sound travels 343 m a second. A shot 100 m away is heard almost a third of a second after its flash. His own gun, and a round that passes his head, are heard at once. No two shots are quite the same: each is played a shade higher or lower.
3. **Through what?** The further, the duller. A wall between muffles it. The echo is that of the place where the listener stands: a trench, a wood, a street, a tunnel of the fort.
4. **What does it warn of?**

   | Sound | Full danger | No danger |
   | --- | --- | --- |
   | An enemy's shot | Within 30 m, or aimed at him | From 70 m |
   | An enemy's footsteps | Within 8 m | From 18 m |
   | A shell on its way | Lands within 14 m | Lands 34 m off |
   | A round going past his head | Always | |

5. **Lift the danger.** It is played louder: a shot by a quarter, a shell by half, footsteps 2.6 times.
6. **Push the rest back.** Everything that isn't a warning runs through one tap of its own. While a danger sounds, that tap is turned down, within a hundredth of a second, to 40 or 50%, held for a fifth of a second or so, and let up over the next third. A shell pushes the rest down over its last second in the air.
7. **Friends are quieter** than enemies: their shots at 72%, their steps at 60%. His own boots are at 75%, so that they don't hide a man coming up behind.

**An example.** A machine gun of his own side hammers beside him. An enemy comes running along the trench behind, 7 m away. His steps are lifted to 2.6 times, and for each of them the machine gun drops to 40%. He hears boots, and turns round.

### 19.13 Step by step: the killcam

1. **Keep the past.** After every tick the page writes down where each soldier stood, where he looked and what he was doing, for the last 98 ticks: a bit more than three seconds. Online it is what this page was *shown*, and nothing else.
2. **He dies.** The view goes down with him as his body falls: forward, back or turned round, by how he was killed. He lies there, looks toward where it came from, and the colour goes.
3. **May it be shown?** Not if nobody killed him, or a comrade did, or a shell did (whoever called the guns is never given away), or the killer sat in a tank, or threw his grenade from more than 60 m. Not in missions or training, and not if he has turned it off.
4. **Start,** 50 ticks after the death, for at most 100 ticks. So it ends where the five seconds end, and never makes them longer.
5. **Play it again.** The two men, and whoever stood near them, are put where they were at each past moment. The ground, the smoke and broken walls are as they are now.
6. **The clock slows.** At normal speed until 5 ticks before the blow, then about a third as fast until 3 ticks after it, then normal again while he falls.
7. **The camera** is behind the killer's left shoulder and a little above his head, 2.3 m back. First it looks where he looks. In the last second and a half it turns to the man he is about to hit and closes in, until that man is about an eighth of the height of the picture. A mark says *YOU*.
8. **After the blow it stays** with the man who falls. The killer may go where he likes; the camera doesn't follow, so nothing is learned from it.
9. **A click ends it.** Then he watches a comrade until he is back.

**Where it lives:** `src/rendering.ts` and `src/render/`, `src/engine/render/`, [ART_STYLE.md](ART_STYLE.md), `src/print-inks.ts`, `src/class-dress.ts`, `src/cloak-look.ts`, `src/render/recorded-motion.ts`, `src/soldier-standins.ts`, `src/ragdoll.ts`, `src/view-kick.ts`, `src/hit-beat.ts`, `src/killcam.ts`, `src/hud-layout.ts`, `src/hud-preset.ts`, `src/app/hud.ts`, `src/sound-focus.ts`, `src/gun-synth.ts`, `src/battle-audio.ts`, `src/battle-music.ts`, [COMBAT_FEEDBACK.md](COMBAT_FEEDBACK.md).

## 20. Playing together

### 20.1 The idea

A **room** on a server runs the same simulation that a solo battle runs in the browser. Players send what they *press*; the room decides what happens and sends back what each of them needs to see. A page never tells the room that it hit somebody.

| | Squad | Public battle |
| --- | --- | --- |
| Who | Up to 4 friends | Up to 32 people |
| How | An invite link, or the list of open squads | **Play online** finds one |
| Sides | Together against bots, or split | Both sides, alternately |
| Next map | The leader picks | Everybody votes: three choices, 15 seconds |

Bots fill every place that has no player. One player leaving gives his soldier to a bot; one joining takes a bot's.

### 20.2 The loop

```text
page, 60 times a second:
    send the keys and the view, numbered, and which moment my screen was showing
    move my own soldier at once, with the same code the room uses

room, 60 steps a second (players every step, bots and the world every second one):
    take the next input of each player
    step the simulation
    send each player what changed

page, when news arrives:
    my soldier: take the room's position, then replay the inputs it hadn't seen yet
                if the two differ a little, ease over; if a lot, jump
    everyone else: draw them slightly in the past, between two pieces of news
```

### 20.3 Four kinds of trick

**Prediction.** Waiting for the room would make walking feel like mud. So the page walks its own soldier itself. That works only because the movement code is the same on both sides. Shots are shown at once too, when the room is sure to agree: trigger newly pulled, round in the gun, nothing in the way. Hits are always the room's.

**Playing out.** News arrives unevenly. Everyone else is drawn one piece of news behind, plus the recent unevenness of the line (at most a quarter of a second). A man whose news is late is carried on along his last movement for up to a quarter of a second.

**Rewinding.** By the time a shot reaches the room, its target has moved on. The room remembers where everyone stood for the last half second. A shot is judged against the world **as the shooter's own screen showed it**. So *what is under the sights is what is hit*. The price is that now and then somebody is hit just after reaching cover. The same rule holds alone, since a solo battle's picture is also a little behind.

**Sending less.** Only changes are sent, as short text, with numbers rounded to a millimetre. Men within 40 m, or in the sights, go every tick; further off every third; past 100 m every sixth. The page carries them on between. Trains, airships and distant guns are never sent: everybody reads their place from the tick.

### 20.4 Late and lost inputs

- A tick with no input: the soldier keeps his stance and aim and stands still, and the step is made up when the input comes, if that is within about a quarter of a second.
- A pile of inputs after a stall is folded together, so that the delay doesn't stay.
- A player who loses his line keeps his place for **a minute**. So does one who closed the tab by mistake.

### 20.5 Finding a battle

**Play online** asks one matchmaker. It prefers, in order: a battle with room for the whole party; one on the player's own continent; one under way before one between rounds; the **fullest**. So strangers gather in few battles instead of many empty ones. If there is none it opens one, and bots make it a full battle at once. People are pointed to online play only when others really are playing, because solo is always full.

Battles go round eight maps: Spring Offensive, Ypres, Verdun, Gallipoli, Mons, St Eloi Craters, Sawmill Valley, Railhead.

### 20.6 Being a good squad

Players mark what they see; only those of their squad see it. Marks can be answered ("I'm going"). A player can choose to come back beside a friend. Squads keep together from battle to battle. There is no voice and no text chat.

### 20.7 Fair play

- The room is the judge of everything that matters.
- A player gets one step of walking per tick and can save up two seconds of them, so a page can't run fast.
- A page can't claim an older view than its own round trip explains.
- Inputs past 180 a second for long close the line.
- Players can vote somebody out: three in five of the others, at least two. Whoever is voted out stays out for half an hour. Five team kills call a vote by themselves.
- Too good an aim over many shots is noted for a person to look at. Nobody is banned by a formula.
- Somebody who does nothing for a minute is warned, and after a minute and a half his place goes to another.
- Addresses are never stored: only a code made from one with a secret key, and that is deleted when its ban ends.

### 20.8 Where rooms run

Each battle gets a small server of its own (a Cloudflare Container). Several are started for each battle and the one nearest to the first player is kept. It warms up by playing against itself. **Whatever goes wrong with one, the ordinary Worker takes the battle** and nobody notices. There are limits on servers at once and on hours in a month; past them, players are told plainly that online play is full and that solo still works.

Every page and room carries a **protocol number**. It goes up whenever the two must agree on something new: what is sent, how men walk, the shape of a map. A page with another number is asked to reload.

### 20.9 Step by step: from "Play online" to a soldier

1. **Ask.** The page asks the matchmaker for a battle. It knows the player's continent from the connection, and nothing else about him.
2. **Choose.** From the list of battles that have reported lately, leave out those with no room and those that voted him out. Sort what is left:

   ```text
   1. on his own continent, before one across an ocean, before an empty one
   2. under way, before one between rounds
   3. the fullest
   4. the one heard from last
   ```

   Friends who go in together need nearly twice as many free places as they are, since only then is there sure to be room for all of them on one side.
3. **Keep him a place** for a minute, while his page loads. Without that, a rush of players was all sent to the last place of the same battle.
4. **None?** A new battle gets a name, and the map of the day from the first four of the round. A server starts for it. If that fails or takes more than twelve seconds or so, the ordinary Worker takes it.
5. **Join.** The page opens a line and says who it is, with a secret of its own by which it can come back to the same place later.
6. **A seat.** One on the side with fewer players. The bot who had it is now his: the same man, at the same spot, unless he is dead or busy.
7. **Catch up.** He gets the whole battle once: everybody, every flag, and every change to the ground since the start. His page makes its own copy of the map and digs the same holes.
8. **Play.** From the next news on he gets only what changes.

**If he drops out,** his place is kept for a minute. After 5 seconds a bot fights for him. If he comes back he goes on as himself.

**Between two battles** everybody votes for 15 seconds among three maps. The pages then build the map that won while the break runs, and whoever is ready when it ends, 36 seconds at most, starts.

### 20.10 Step by step: one key press

He presses **forward**. The server is 50 ms away.

1. **0 ms.** The page makes an input: walk forward, look this way. It gives it a number, say 4,012, adds which moment of the battle was on his screen, and sends it.
2. **0 ms.** It does not wait. It walks its own copy of him one step, with the same rules the server uses, and remembers input 4,012.
3. **50 ms.** The input arrives and joins his queue. The server takes *one* input per player for each step, and walks him by it.
4. **Meanwhile** the page has sent 4,013, 4,014 and so on, and walked each.
5. **100 ms.** News comes: "after your input 4,012 you stood *here*." The page puts him there and walks inputs 4,013 to 4,018 again from that spot, in no time at all.
6. **Nearly always** he ends exactly where he already was, and nothing is seen.
7. **If not** (he ran into somebody the page saw a little late), the difference is not shown at once. It is drawn in, two thirds of it within a tenth of a second. Only if he is more than 1.5 m out, as after a return to the field, does he jump.

Jumping, climbing and falling are walked in the same way. What depends on others is not guessed: a bayonet's lunge, riding, and being carried.

**What the server does with a queue that isn't perfect:**

```text
nothing has come    he goes on looking, aiming and firing as he was, but takes no step;
                    the step is written down as owed
two or more wait,   two inputs are folded into one step: both walks are made,
and a step is owed  and both key presses count
still too many      fold again, until the queue is short
nothing for 0.5 s   he lets go of every key
```

A folded step must be *paid for* with one that was missed. One is earned for each step without an input, and at most two seconds' worth are kept. So a bad line loses nothing, and a page that sends twice as many inputs walks no faster.

### 20.11 Step by step: one shot, judged fairly

He fires at a man who runs from left to right at 5 m/s. The server is 50 ms away and his screen shows others 45 ms behind the news.

1. **What he sees** is about 95 ms old by the time he sees it, and his shot takes 50 ms more to arrive. On the server the man is by then 70 cm further on. Judged by the present, a perfect shot would miss.
2. **The page shows the shot** at once, if it is sure: a fresh pull of the trigger, a round in the gun, not reloading, not climbing. Flash, sound and kick. It is never sure of a hit, and shows none.
3. **The server keeps the past:** where every soldier stood after each half tick, for the last half second and a bit.
4. **How far back?** The input said which moment was on his screen. The server believes it only as far as his measured round trip plus a quarter of a second, and never more than half a second.
5. **The round flies** from his muzzle as it is now, but it is held against the soldiers as they stood at that moment, all along its way: after a tenth of a second of flight, against where they stood a tenth of a second later *than what he saw*.
6. **Even the guesses count.** A man far off is sent less often, and the page carried him on along his last movement in between. The server knows which news each page had, makes the same guess, and judges by that. What was under the sights is what is hit.
7. **Walls and tanks** are where they are now. Nobody is shot through a door that has closed since.
8. **The news** of the hit goes to everybody. When the server's shot arrives at his own page it is matched with the one already shown, and is not shown twice.

The same is done alone, where the picture is only 45 to 65 ms old.

### 20.12 Step by step: what is sent to whom

After every tick, for each player:

1. **Himself:** everything about his own soldier that only he may know.
2. **Each other soldier,** by how much he matters to this player:

   | Who | How often |
   | --- | --- |
   | Within 40 m, or in a narrow cone down his sights, or riding | Every tick |
   | Up to 100 m | Every third |
   | Further | Every sixth |
   | Anybody who just moved over 3 m at once | Now |

3. **Only what changed** since the copy this player holds. For each soldier the server remembers when each part of his record last changed, so this is a look at a list, not a comparison. If he holds nothing recent the soldier goes whole.
4. **The rest:** flags, tanks, shells, events, each as a change too. Numbers are cut to a millimetre.
5. **Half ticks:** a small packet with only the players, rounds and grenades that moved.
6. **A clogged line.** If a player has not taken what was sent before, he is skipped until he has. Then he gets one whole copy and the events he missed. Old news is never queued up: he sees a short freeze, not a battle that runs seconds behind for the rest of the evening.

### 20.13 Step by step: when the news is late

1. **Measure.** For each piece of news the page notes how late it was against the quickest of the last two seconds. The lateness that nine in ten stay under is the unevenness of his line.
2. **Stay behind by that much:** the time between two pieces of news, plus the unevenness, plus 5 ms, at most a quarter of a second. On a steady line that is about 40 ms. So there is nearly always a next piece to move toward.
3. **Change it gently.** When the line gets better or worse, the clock of the picture runs up to 10% slower or 25% faster until it is right. Nobody sees that. Only if it is out by more than 12 ticks does it jump.
4. **One is missing.** The picture runs on for two ticks more: everybody goes on as he was going. When the news comes he is picked up from there.
5. **Still nothing:** the picture stands still, and says so. After 5 seconds the line counts as lost, and the page calls again by itself.

### 20.14 Step by step: catching a cheat, and a vote

1. **Most cheats don't exist here,** since a page only says which keys are down. Speed, rate of fire, damage and hits are the server's own sums.
2. **Sending too much.** Past 90 inputs a second, after a saving of 360, the extra ones are dropped. Past 180, after a saving of 3,600, the line is closed. That second saving is a whole minute of honest inputs, so a network that stood still and then delivers everything at once costs nobody his place.
3. **Lying about the past** is cut off by step 4 of 20.11, and counted.
4. **Aiming too well.** After 60 shots, if 70% hit and half of those are heads, a note is made for a person to read.
5. **A vote.** Anybody can report a player; five team kills report him by themselves. It is open for 30 seconds. Three in five of the others must say yes, and at least two. Passed, he leaves, his soldier becomes a bot, and his address (only as a code) can't come in for half an hour. Failed, he can't be voted on again for three minutes, and the one who called it must wait two.

**Where it lives:** `src/net/` (playout, rewind, changes), `src/coop/` (room, client, prediction, protocol), `src/lag-compensation.ts`, `worker/`, [BATTLE_SERVERS.md](BATTLE_SERVERS.md), [COOP_TEST.md](COOP_TEST.md).

## 21. Progress from battle to battle

Nobody signs in. A record lives in the player's own browser, with a safety copy in a cookie from our server, because some browsers clear storage after a week. The server keeps nothing.

Progress is of two kinds, and they never mix.

### 21.1 For show: rank

**Merit** is counted at the end of a battle:

| For | Merit |
| --- | --- |
| A flag taken | 300 |
| A downed comrade brought back | 150 |
| A kill | 100 |
| An assist | 75 |
| A wound dressed | 50 |
| Finishing the battle | 200 |
| Winning | 600 |
| Best on the winning side | 400 |
| A mission won | 300, 1,000 or 2,500 by level; double the first time |

| Rank | Merit | Earns |
| --- | --- | --- |
| Private | 0 | |
| Lance Corporal | 2,000 | Unit colours |
| Corporal | 6,000 | Sandbag helmet cover |
| Sergeant | 15,000 | Trench whistle |
| Colour Sergeant | 30,000 | Painted helmet |
| Company Sergeant Major | 50,000 | Field glasses |
| Second Lieutenant | 80,000 | Officer's belt |
| Lieutenant | 120,000 | Map case |
| Captain | 170,000 | Gallantry ribbon |
| Major | 240,000 | His ribbons on the tunic |

Each army has its own titles. Everything earned is worn on the player's own model and **changes no rule**. Ribbons mark deeds (ten kills in a battle, three flags, a battle without dying, every front). Wound stripes show on the sleeve he sees.

A battle left early counts for what was done in it, without the finishing and winning merit.

### 21.2 For play: choices

Class mastery and gun fittings (chapter 10) *do* change how a soldier plays, so they follow stricter rules:

- each is earned by **doing that class's work** or using that type of gun, never by score;
- each **swaps one thing for another**, and is tested with bots against the standard kit until neither wins clearly;
- one at a time for each class and each type of gun;
- bots, missions and training have the standard kit.

So an old player has more choices than a new one, and no advantage.

### 21.3 Records

Best times for the shoot house and the missions, stars for each mission level, and a page with the player's own numbers. At the end of each battle honours are read out: best three soldiers, best squad, and a few odd ones.

Each life is given a name, a number and a real unit that fought there. It is for feeling only.

The website also shows one **tally of the whole war**: shells landed, shots fired and so on, added up over everybody's battles, with no names.

### 21.4 Step by step: from a kill to a new fitting

He is a rifleman with 9 kills by bolt-action rifle, and shoots an enemy.

1. **The event.** The battle says: this man died, by a bullet, from that man, with that gun.
2. **Is it his, and of this kind?** The *type* of the gun counts, not its name: a British and a German bolt-action rifle count together, or he would begin anew when he changes sides. A gun picked up from the ground counts for its type.
3. **Write it down at once.** Kills: 10. A battle left early keeps it.
4. **Does it earn something?** The steps are 10 (sling), 25 (bigger magazine) and 50 (magnifying sight, for ordinary rifles only). At 10 he has the sling, and one line says so.
5. **He picks it** in the menu. One at a time for each type of gun.
6. **It comes with his next life,** never into the hands of a man who is already fighting. Online the page tells the server what he picked; the server knows the list and ignores anything that isn't on it.
7. **What it does:**

   | Fitting | Gives | Takes |
   | --- | --- | --- |
   | Sling | Runs 7% faster | A fifth of a second more to raise the sights |
   | Bigger magazine | Twice the rounds (one and a half times for self-loaders and light machine guns) | As many times longer to reload |
   | Magnifying sight | Half as near again | A fifth of a second more to raise |

**Class choices** work the same way, but each counts a deed of its own class:

| Choice | Deed | How many |
| --- | --- | --- |
| Assault: trench gun | A kill within 15 m | 5 |
| Sniper: light scope | A kill with a scoped rifle | 5 |
| Gunner: supply man | A comrade takes ammunition from his box | 10 |
| Medic: bandage bag | A comrade's wound dressed | 5 |
| Engineer: big charge | A wall or building broken with a grenade | 5 |

### 21.5 Step by step: the end of a battle

1. **Add up.** His points from the scoreboard (kills, assists, flags), plus 150 for each man brought back and 50 for each wound dressed. Then 200 for staying to the end, 600 for winning, and 400 if he was the best of the winning side. For a mission the level's own sum, twice if it is his first time at that level.
2. **An example.** 8 kills (800), 2 assists (150), a flag (300), one man brought back (150), finished (200), won (600): 2,200 merit. A new soldier is a Lance Corporal after one good battle.
3. **Rank** is the highest step his total reaches. It never goes down.
4. **Ribbons.** Each has one plain test: ten kills in a battle, three flags in a battle, three kills without dying, twenty-five battles. One for each front he has fought at, with a bar for a win there.
5. **Sleeves.** A gold stripe for each battle in which he was hit and lived, up to five. A chevron for each year of the war he has fought in. Crossed rifles for gold in the shoot house.
6. **Keep it** in the browser, in one piece. A record that can't be read is never an error: he begins as a new man. What a newer version of the game has added is only ever *added*, so an older version can still read it.

**Where it lives:** `src/career.ts`, `src/kit-unlocks.ts`, `src/class-mastery.ts`, `src/gun-fittings.ts`, `src/save-store.ts`, `src/round-honours.ts`, [SERVICE_RECORD.md](SERVICE_RECORD.md), [SOLDIER_RECORD.md](SOLDIER_RECORD.md).

## 22. The way in: website, loading, phones and weak computers

### 22.1 The website

One screen: a picture of a battlefield, a large **Play**, and under it the choices of map, mode, side, class, size and bots. Every choice has a good answer already. The website is a small separate program and never loads the game itself until asked, so it is there in about a second and never freezes. Each map, mode and mission has an address that can be linked to.

Solo comes first. Online play is offered plainly only when people are there.

### 22.2 Play should be instant

```text
visitor arrives
   -> the website shows
   -> out of sight, in a hidden frame: the battle behind Play is fetched and built,
      in small slices so that reading stays smooth, and silent
   -> the graphics driver is asked to prepare the shaders
Play pressed
   -> the hidden battle is ready: show it
   -> not ready: show a picture and a true progress bar, and go on at full speed
```

Anything that goes wrong in the hidden frame simply removes it, and Play works as it would have.

Loading itself is split between workers: heights, textures, routes and sounds are made on other threads while the page builds the map in slices.

### 22.3 Somebody's first battles

- He starts on the **attacking side** against Easy bots, as a Rifleman, on Railhead or Spring Offensive.
- One line on screen says the next thing to do: move, shoot, run to the flag. On a phone it says more (22.5). It goes once he has taken two flags. If he took none, it is there again in his next battle, up to his third.
- The rest of the screen (score bar, special actions) waits until his first flag, or five minutes.
- The enemy is slower and wilder (chapter 15), and there is no gas for three minutes. He is told of his mask before gas reaches him.
- The results offer a next battle with one click: the same again, two like it, and one that is different.

### 22.4 Weak computers

Graphics have three levels, and **Auto** starts high and steps down while play is slow.

| | Low | Medium | High |
| --- | --- | --- | --- |
| Shadows reach | 55 m | 90 m | 120 m |
| Finishing pass, soft corners | no | yes | yes |
| Shadow layers | 1 | 2 | 3 |

Within a battle it never changes anything that needs new shaders, since making those freezes the picture. It lowers the number of pixels first.

A computer known to be slow, by its graphics chip or from its last battle, starts lighter still: plainer ground, shadows to 40 m every other frame, far ground in a third of the triangles, smaller battles, and a word of warning on the heavy maps. He may pick anything all the same.

On such a computer and on every phone, the writing on the screen is brought up to date 10 times a second rather than 20, and soldiers more than 14 m off move their limbs every other frame rather than from 30 m. Marks over flags keep up with the view as before.

### 22.5 Phones

The website says that the game is made for a computer, and offers a phone version below that.

- **Maps:** Railhead, Zeppelin, Fort Vaux, St Eloi Craters, Sawmill Valley, Gallipoli and the small Verdun, each at its smallest size. iPhones get all but Gallipoli, since they close a page that holds too much. Weak phones get the first four. Two missions: Burn the Airship and Dawn Patrol. The limit is **memory**: nothing heavier than Sawmill Valley at its smallest.
- **Left thumb** walks, from wherever it lands. **Right thumb** looks, anywhere on the right.
- The lower right corner is **empty glass**. Buttons stand round it in an arc, so that no thumb passes over one to aim. The fire button can be dragged to aim.
- Use, Reload and Jump appear only when they would do something. He climbs by himself what he pushes against.
- **Auto move** is a switch that walks the soldier to where he is needed. It starts off.
- **In somebody's first battles** the one line on screen (22.3) also teaches the thumbs. It says that the right thumb looks around, until he has turned about 25 degrees. At an enemy within 50 m it takes him through the shot one thing at a time, until he has hit somebody: tap AIM, aim at the enemy with the right thumb, and, once the sights are on the enemy, tap FIRE. When he pushes against a wall for a second and a half it tells him to turn, and the next time, or after eight seconds of it, to try Auto move.
- Held upright, the view is widened.

### 22.6 What is kept about players

Counts of visits, battles and speed, without names. Reports of errors and speed go to the makers only. Nothing a browser reports is shown in public. The privacy page says all of it in plain words and must stay true.

### 22.7 Step by step: Auto move on a phone

His thumb is off the left side of the screen, and the switch is on.

1. **Where to?** Twice a second: the nearest flag he can take or has to defend, by the way he would walk, where a flag both sides stand on counts as 15 m nearer. Another flag must be 12 m nearer before he changes his mind. In capture the flag: the enemy's flag, or home if he carries it, or along with the friend who does.
2. **By which way?** The same routes the bots use, looked up again every two seconds.
3. **How fast?** He runs. With an enemy within 45 m and in front of him that he could see himself, he walks, and for a second after that too. While he aims, he stands.
4. **Arrived:** within 1.8 m of the middle of a flag he stands still.
5. **Danger.** He runs out from under a shell on its way and off the rails before a wagon.
6. **Stuck?** Less than 30 cm in two thirds of a second: he climbs what is in the way if that brings him nearer, or else goes to one side for a moment, and the next time to the other.
7. **Where he looks and when he fires** stay the player's. The moment his thumb comes down on the left, he walks himself again.

**Where it lives:** `src/boot.ts`, `src/visit.ts`, `src/site/`, `src/site/battle-ahead.ts`, `src/ahead.ts`, `src/programs-ahead.ts`, `src/app/loading.ts`, `src/newcomer.ts`, `src/first-battle.ts`, `src/graphics-quality.ts`, `src/basic-computer.ts`, `src/phone-visit.ts`, `src/phone/`, `src/next-battle.ts`.

## 23. How it is put together, and its budgets

### 23.1 Layers

```text
website                     (small; loads the game on demand)
game page                   input, screen, sound          reads events, sends commands
renderer                    draws the state, never changes it
game rules                  simulation, modes, weapons, maps, missions
team AI    netcode          know nothing of this game
engine                      vectors, routes, sliced work, clocks, drawing techniques
```

Imports go downwards only, and a check enforces it. Three of these layers (engine, team AI, netcode) are used by a second tiny game in `examples/`, which proves that they are really separate.

**The simulation never touches a screen.** That is what lets the same code run in a browser's worker, on a server, in tests and in tools that play hundreds of battles overnight.

### 23.2 Never stop the world

A freeze is the worst fault of all. So:

- no job longer than a few milliseconds runs on the page or in one tick of a server. Long ones are written as generators and run in **slices**, or go to a worker;
- work that arrives in bursts (craters, routes, falling houses) waits in queues with a limit per tick;
- shaders are made before they are needed;
- memory is reused in the loops that run every frame, so that the browser doesn't stop to clean up.

### 23.3 Budgets

Each is checked by a machine on every change, and a feature that goes over is made cheaper first.

| Budget | Limit |
| --- | --- |
| Website download | 195 KB (1 s on a slow phone line) |
| A whole battle's download | about 3 MB (2.5 s on an ordinary phone line) |
| Triangles in the worst view | By map: 0.7 million (St Eloi) to 5.6 million (Ypres) |
| Draw calls in that view | 190 to 650 by map |
| Bots' thinking | 3,000 units a tick |
| Simulation speed | Measured against the version before, on the same machine |

### 23.4 Testing a game like this

- **Rules** are tested with seeded battles that always come out the same.
- **Fun and balance** are watched by counting over many bot battles: wins for each side, length, kills, captures, mistakes.
- **The real page** is played in real browsers by scripts that press keys, against a clock that waits for the machine, so a slow machine can't change the result.
- **Missions** are played by scripted parties.
- **Pictures** of every map are taken and looked at.
- A release goes out at night after all of it, and can be taken back in one step. So saved data is only ever added to.

**Where it lives:** [ARCHITECTURE.md](../ARCHITECTURE.md), [CI_PIPELINE.md](CI_PIPELINE.md), [DEPLOY.md](DEPLOY.md), `src/engine/sliced-work.ts`, `tools/draw-budget.json`, `tools/bundle-budget-plugin.ts`.

## 24. If you were to build it again

An order that always leaves something playable, and proves the hard parts first.

1. **A flat field, one soldier, a fixed clock.** Commands in, events out, no screen in the simulation. Seeded random numbers from the first day (chapter 3).
2. **Walking, stances, climbing** over boxes and steps (4).
3. **A rifle with a flying round**, hit zones, damage, death, five seconds, return (5, 9).
4. **Ground with trenches** as a height function; walls as boxes; a firing step to see over the top (3, 13).
5. **Bots that find a way, see, aim wrongly and take cover** (15.1 to 15.7). Play against twelve of them. If this isn't fun, nothing later will help.
6. **Flags and domination** (11). Now it is a game.
7. **Grenades, then craters**, and routes that follow the changing ground (7, 13). Do this early: everything after must live with it.
8. **The side's brain:** the picture, the commander, nerve, waves, the stand (15.8 to 15.11). This turns a crowd into a battle.
9. **Artillery and attack and defend** (8, 11), with the opening bombardment and the lull.
10. **Forty a side.** Set the budgets now and never let go (23).
11. **Classes**, machine guns, medics, engineers (10).
12. **Look and sound:** poster, soldiers read at a glance, the nearest danger clearest (19).
13. **Online**, with the same simulation in a room (20). It is cheap if step 1 was done properly and nearly impossible if it was not.
14. **Houses, tanks, the great moments** (13, 14, 12).
15. **The section, missions, training, progress** (16, 17, 18, 21).
16. **The way in** (22). Last to build, first to be seen.

### Mistakes already made once

- Bots that choose their post afresh every few seconds never arrive anywhere. Make them commit.
- A stream of single men is not an attack. Gather them.
- Balance an attack by *where men come back*, never by making anyone wait.
- Longer clocks don't help a stalled attack: a blocked path does more harm than any number. Look at how far the defenders walk back first.
- Effects that answer each event separately sound like a drum roll. Gather a hit into one beat.
- A strong picture is not a clear one. Halve it.
- A new player killed in the first ten seconds leaves. Give him a flag to run to and somebody slow to shoot.
- A test that sometimes fails teaches everybody to ignore it.

## Appendix A. Every weapon

Times and rates are what the game uses, not what the real weapons did. "Magazine + spare" is what a soldier has on coming back. Damage is against 100 health.

| Weapon | Kind | Armies | Shots a minute | Magazine + spare | Reload, s | Head / chest / stomach / arms / legs | Full damage to, m |
| --- | --- | --- | --- | --- | --- | --- | --- |
| SMLE Mk III | Bolt-action rifle | Britain, ANZAC | 55 | 10 + 60 | 2.2 | 150 / 120 / 65 / 35 / 40 (bots: chest 85) | Any range |
| Gewehr 98 | Bolt-action rifle | Germany | 55 | 5 + 60 | 1.6 | 150 / 120 / 70 / 35 / 40 (bots: chest 85) | Any range |
| Berthier Mle 1916 | Bolt-action rifle | France | 55 | 5 + 60 | 1.6 | 150 / 120 / 65 / 35 / 40 (bots: chest 85) | Any range |
| Mauser 1903 | Bolt-action rifle | Ottomans | 55 | 5 + 60 | 1.6 | 150 / 120 / 65 / 35 / 40 (bots: chest 85) | Any range |
| Karabiner 98AZ | Bolt-action carbine | Germany | 70 | 5 + 60 | 1.6 | 150 / 120 / 70 / 35 / 40 (bots: chest 85) | 25, then to 70% at 60 |
| Berthier Mle 1892 M16 | Bolt-action carbine | France | 70 | 5 + 60 | 1.6 | 150 / 120 / 65 / 35 / 40 (bots: chest 85) | 25, then to 70% at 60 |
| Scoped SMLE | Scoped rifle | Britain, ANZAC | 40 | 10 + 40 | 2.4 | 150 / 120 / 110 / 45 / 50 (bots: stomach 80) | Any range |
| Scoped Gewehr 98 | Scoped rifle | Germany | 40 | 5 + 40 | 1.8 | 150 / 120 / 110 / 45 / 50 (bots: stomach 80) | Any range |
| Scoped Lebel | Scoped rifle | France | 40 | 8 + 40 | 3 | 150 / 120 / 110 / 45 / 50 (bots: stomach 80) | Any range |
| Scoped Mauser 1903 | Scoped rifle | Ottomans | 40 | 5 + 40 | 1.8 | 150 / 120 / 110 / 45 / 50 (bots: stomach 80) | Any range |
| Periscope rifle | Periscope rifle | ANZAC | 30 | 10 + 40 | 3.2 | 150 / 120 / 65 / 35 / 40 (bots: chest 85) | Any range |
| Farquhar-Hill | Semi-automatic rifle | Britain, ANZAC | 138 | 19 + 76 | 2.8 | 100 / 40 / 36 / 22 / 25 | 40, then to 70% at 80 |
| Mondragón FSK 15 | Semi-automatic rifle | Germany, Ottomans | 150 | 10 + 80 | 1.9 | 100 / 40 / 36 / 22 / 25 | 40, then to 70% at 80 |
| Winchester 1907 | Semi-automatic rifle | France | 164 | 10 + 80 | 1.8 | 100 / 40 / 36 / 22 / 25 | 30, then to 70% at 65 |
| Lewis Mk I | Light machine gun | Britain | 450 | 47 + 282 | 3.5 | 70 / 38 / 34 / 20 / 22 | Any range |
| MG 08/15 | Light machine gun | Germany | 450 | 100 + 400 | 5 | 70 / 38 / 34 / 20 / 22 | Any range |
| Chauchat | Light machine gun | France | 240 | 20 + 240 | 2.5 | 70 / 38 / 34 / 20 / 22 | Any range |
| Vickers | Emplaced machine gun | Britain | 600 | 250 + 500 | 6 | 70 / 38 / 34 / 20 / 22 | Any range |
| MG 08 | Emplaced machine gun | Germany | 600 | 250 + 500 | 6 | 70 / 38 / 34 / 20 / 22 | Any range |
| Hotchkiss M1914 | Emplaced machine gun | France | 600 | 30 + 300 | 3.5 | 70 / 38 / 34 / 20 / 22 | Any range |
| Maxim .303 | Emplaced machine gun | ANZAC | 600 | 250 + 500 | 6 | 70 / 38 / 34 / 20 / 22 | Any range |
| Maxim M1909 | Emplaced machine gun | Ottomans | 600 | 250 + 500 | 6 | 70 / 38 / 34 / 20 / 22 | Any range |
| Webley Mk VI | Pistol | Britain, ANZAC | 120 | 6 + 24 | 2.5 | 80 / 45 / 40 / 25 / 25 | 25, then to 60% at 50 |
| P08 Luger | Pistol | Germany | 150 | 8 + 32 | 1.5 | 70 / 38 / 34 / 20 / 22 | 25, then to 60% at 50 |
| Ruby | Pistol | France | 150 | 9 + 36 | 1.5 | 60 / 32 / 28 / 18 / 18 | 25, then to 60% at 50 |
| Mauser C96 | Pistol | Ottomans | 150 | 10 + 30 | 1.8 | 65 / 34 / 30 / 18 / 20 | 25, then to 60% at 50 |
| Trench gun | Pump-action shotgun | All | 62 | 6 + 24 | 0.5 a shell | 9 × 26 / 18 / 16 / 9 / 10 | 9, then to 20% at 28 |
| MP 18 | Submachine gun | All | 450 | 32 + 128 | 2.2 | 46 / 26 / 23 / 15 / 16 | 14, then to 40% at 40 |
| SMLE Mk III · AP | Anti-tank | Britain | 55 | 10 + 50 | 2.2 | 150 / 120 / 65 / 35 / 40 (bots: chest 85) | Any range |
| Tankgewehr M1918 | Anti-tank | Germany | 10 | 1 + 20 | 3.2 | 250 / 200 / 180 / 110 / 110 | Any range |
| Berthier Mle 1916 · AP | Anti-tank | France | 55 | 5 + 50 | 1.6 | 150 / 120 / 65 / 35 / 40 (bots: chest 85) | Any range |

All rifles, light machine guns and anti-tank rifles fire at 600 m/s. The ANZAC army uses British rifles. Bots never carry a semi-automatic rifle.

**Against a tank** (600 points):

| Weapon | Off the hull | Through a vision slit | Wounds a crewman |
| --- | --- | --- | --- |
| Armour-piercing rounds in a British or French rifle | 16 | × 1.6 | 8% of hits, 25 damage |
| Tankgewehr | 55 | × 1.5 | 35% of hits, 40 damage |

Blows are in chapter 6, explosions in chapter 7, vehicles and field guns in chapter 14.

**Where it lives:** `src/weapon-stats.ts`.

## Appendix B. Flags, clocks and places

Places are `(x, z)` in metres from the middle of the map. Blue's end is at negative x. The third number, where there is one, is the floor's height.

### B.1 The modes

| Mode | Length | Won by | Returns |
| --- | --- | --- | --- |
| Domination | 9 min | 450 points (900 with seven flags or more) | Free until the final phase, then 1 a man (Railhead 4) |
| Capture the flag | 8 min, and up to 2 more if level | 10 captures (Sawmill Valley and St Eloi Craters 3) | The same |
| Attack and defend | See below | The last flag | The attackers' pool |
| Changing Orders | Up to five orders | 3 orders | Free |

### B.2 Attacks

| Map | Attacker | Clock + for each phase taken | Longest | Returns a man + for each phase taken | One man takes a flag in | Opening shells |
| --- | --- | --- | --- | --- | --- | --- |
| Fort Vaux | Red | 8:00 + 60 s | 10:00 | 9 + 6 | 15 s | none |
| Ypres | Blue | 7:30 + 15 s | 8:45 | 4 + 0.6 | 15 s | 25 s, then a creep of 8 m every 3 s |
| Mons 1914 | Red | 7:30 + 45 s | 9:00 | 7 + 2 | 7 s | 25 s, then a creep of 8 m every 2.3 s |
| Verdun sector | Red | 8:00 + 25 s | 9:15 | 5.5 + 3 | 10 s | 25 s, then a creep of 8 m every 3 s |
| Spring Offensive | Red | 7:00 + 60 s | 9:00 | 5.5 + 3 | 8 s | 25 s, then a creep of 8 m every 3 s |
| Gallipoli | Blue | 7:00 + 10 s | 7:50 | 3.5 + 1.25 | 10 s | 20 s |
| Verdun: the last fort | Red | 7:30 + 15 s | 8:15 | 6 + 2.5 | 10 s | 15 s, then a creep of 8 m every 3 s |

"Longest" is the attack's own clock, which stands still during the quiet after a flag falls. The attackers' returns are multiplied by the size of their side. Taking a flag from an enemy takes twice the time given, since it first has to become nobody's.

Where each side comes back, as a distance along the field, phase by phase (or line by line on maps with lanes):

| Map | Attackers | Defenders |
| --- | --- | --- |
| Fort Vaux | x 42, x 0, x 49.5 | x 0, x -49.5, home |
| Ypres | x -50, x 0, x 45, x 72, x 72, x 118 | x 66, x 114, x 114, x 126, x 126, x 161 |
| Mons 1914 | x 123, x 68, x -22 | x -4, x -80, x -120 |
| Verdun sector | x 50, x -14, x -70, x -102 | x -120, x -140, x -145, x -145 |
| Spring Offensive | x 124, x 54, x -64 | x -36, x -82, x -160 |
| Gallipoli | home, x -16, x -6, x 6, x 32, x 32 | x 48, x 90, x 96, x 96, x 96, x 96 |
| Verdun: the last fort | x 78, x 10, x -16, x -40 | x -74, x -81, x -81, x -81 |

"Home" is the side's own end of the map.

### B.3 The great moments

| Map | Can be lit from | Time to light | Time to cut | Fuse | Deadly within |
| --- | --- | --- | --- | --- | --- |
| Ypres | 20 s before the whistle | 4 s | 3 s | 20 s | 14.3 m |
| Mons 1914 | 45 s | 4 s | 3 s | 14 s | 4.5 m |
| Verdun sector | 60 s | 4 s | 3 s | 20 s | 14.3 m |
| Spring Offensive | 60 s | 5 s | 3 s | 14 s | 3.6 m |
| Gallipoli | 60 s | 5 s | 3 s | 14 s | 6.5 m |
| Railhead | 60 s | 4 s | 3 s | 15 s | 4.5 m |
| Fort Vaux | 60 s | 4 s | 3 s | 14 s | 5 m |
| Zeppelin | 75 s | 3 s | 3 s | 12 s | 1.7 m from the line of each hatch |
| Verdun: the last fort | 60 s | 4 s | 3 s | 20 s | 14.3 m |

### B.4 Flags

**Fort Vaux** (122 × 64 m)

- *Attack, by phase:* 1. Observation dome (-20, 1, 11 up) and Gun turret (20, 1, 11 up); 2. Barracks (-29, 0, 5 up) and East casemate (30, 0, 5 up); 3. Cistern (0, 0).
- *Domination:* Blue's Barracks (-29, 0, 5 up); nobody's Observation dome (-20, 1, 11 up), Gun turret (20, 1, 11 up), Cistern (0, 0); Red's East casemate (30, 0, 5 up).

**Zeppelin** (170 × 40 m)

- *Domination:* Blue's Stern car (-52, 0, -5 up); nobody's Aft gun platform (-18, 0, 13 up), Bomb bay (0, 0), Forward gun platform (19, 0, 13 up); Red's Control car (52, 0, -5 up).

**Ypres** (336 × 160 m)

- *Attack, by phase:* 1. Hanebeek Culvert (0, 0); 2. Vampir (47, 41); 3. Potsdam (20, -39); 4. Beck House (104, -45); 5. Borry Farm (108, 46); 6. Frezenberg (150, 0).
- *Domination:* Blue's Wieltje (-150, 0), Cross Roads Farm (-104, 46), Mill Cottages (-108, -46); nobody's Hanebeek Culvert (0, 0); Red's Borry Farm (108, 46), Beck House (104, -45), Frezenberg (150, 0).
- *Capture the flag:* Blue's Wieltje (-150, 0), North outpost (-35, -28), South outpost (-11, 33); Red's Frezenberg (150, 0), North outpost (11, -33), South outpost (35, 28).

**St Eloi Craters** (160 × 112 m)

- *Domination:* Blue's Crater 1 (-40, -21), Crater 2 (-38, 26); nobody's Crater 3 (-8, -34), Crater 4 (0, 0), Crater 5 (8, 34); Red's Crater 6 (38, -26), Crater 7 (40, 21).
- *Capture the flag:* Blue's North dugout (-53, -42), Middle dugout (-51, 4), South dugout (-53, 45); Red's North dugout (53, -45), Middle dugout (51, -3), South dugout (53, 42).

**Mons 1914** (256 × 160 m)

- *Attack, by lane:* North: Railway bridge (79, -52), Brewery (30, -67), Station (-60, -55). Centre: Swing bridge (78, 0), Church (30, 18), Town hall (-90, 0). South: The lock (80, 52), Market hall (-12, 56).
- *Domination:* Blue's Town hall (-90, 0), Station (-60, -55), Market hall (-12, 56); Red's Church (30, 18), Brewery (30, -67), Railway bridge (79, -52), Swing bridge (78, 0).
- *Capture the flag:* Blue's Grand-Place (-68, 4), Station (-60, -55), Market hall (-12, 56); Red's Railway bridge (79, -52), Church (30, 18), The lock (80, 52).

**Verdun sector** (304 × 128 m)

- *Attack, by phase:* 1. Thiaumont (0, 0) and Quatre Cheminées (-14, -40); 2. Fleury (-45, 25) and The Poudrière (-47, -6); 3. Chapitre Wood (-95, -38) and Chapelle Sainte-Fine (-114, 18); 4. Souville glacis (-130, -26).
- *Domination:* Blue's Souville glacis (-130, -26), Fleury (-45, 25), Chapitre Wood (-42, -31); nobody's Thiaumont (0, 0); Red's Dame Ravine (44, -17), Hardaumont Work (49, 29), Caillette Wood (130, 26).
- *Capture the flag:* Blue's Souville glacis (-130, -26), Chapitre Wood (-42, -31), Fleury (-45, 25); Red's Dame Ravine (44, -17), Hardaumont Work (49, 29), Caillette Wood (130, 26).

**Spring Offensive** (352 × 176 m)

- *Attack, by lane:* North: Chalk quarry (76, -66), Brickworks (-6, -67), Battle-zone keep (-112, -68). Centre: Hill Redoubt (70, 0), Ruined village (0, 0), Brigade HQ (-114, -6). South: Sunken lane (78, 66), Windmill crossroads (4, 66), Railhead (-112, 66).
- *Domination:* Blue's Battle-zone keep (-112, -68), Railhead (-112, 66); nobody's Brickworks (-6, -67), Ruined village (0, 0), Windmill crossroads (4, 66), Chalk quarry (76, -66), Hill Redoubt (70, 0), Sunken lane (78, 66); Red's Shell dump (145, -60), Field kitchen (145, 66).
- *Changing Orders:* Blue's Railway gun (-148, 71), Brigade HQ (-114, -6); nobody's Ruined village (0, 0), Windmill crossroads (4, 66); Red's Shell dump (145, -60), Heavy howitzer (147, 24).
- *Capture the flag:* Blue's Brigade HQ (-114, -6), North post (-52, -66), South post (-52, 64); Red's Chalk quarry (76, -66), Sunken lane (78, 66), Jump-off trench (135, 2).

**Gallipoli** (208 × 144 m)

- *Attack, by phase:* 1. Table Top (-46, -41) and Owen's Gully (-40, 41); 2. Quinn's Post (8, 4) and Lone Pine (13, 42); 3. The Nek (17, -42); 4. Baby 700 (35, -42); 5. Scrubby Knoll (62, 40); 6. Chunuk Bair (62, -42).
- *Domination:* Blue's Table Top (-46, -41), Owen's Gully (-40, 41); nobody's Quinn's Post (8, 4), Lone Pine (13, 42), The Nek (17, -42), Baby 700 (35, -42); Red's Chunuk Bair (62, -42), Scrubby Knoll (62, 40).

**Sawmill Valley** (360 × 176 m)

- *Capture the flag:* Blue's West blockhouse (-141, 0); Red's East blockhouse (141, 0).

**Railhead** (44 × 44 m)

- *Domination:* Blue's Coal stage (-15, 12); nobody's South gate (0, 17), Shell trolley (0, 0), North gate (0, -17); Red's Goods platform (15, -12).
- *Capture the flag:* Blue's Timber stack (-18, -19), Ration store (-11, 3), Coal stage (-19, 19); Red's Timber stack (19, 19), Ration store (11, -3), Goods platform (20, -18).

**Verdun: the last fort** (176 × 112 m)

- *Attack, by phase:* 1. Fleury (19, 25) and The Poudrière (17, -6); 2. Chapitre Wood (-31, -38); 3. Chapelle Sainte-Fine (-50, 18); 4. Souville glacis (-66, -26).
- *Domination:* Blue's Souville glacis (-66, -26), Chapelle Sainte-Fine (-50, 18); nobody's Ravin des Vignes (-4, -12); Red's Fleury (19, 25), Quatre Cheminées (50, -40).
- *Capture the flag:* Blue's Souville glacis (-66, -26), Chapitre Wood (-31, -38), Chapelle Sainte-Fine (-50, 18); Red's Quatre Cheminées (50, -40), Thiaumont (64, 3), Fleury (28, 25).

**Where it lives:** `src/maps/<id>/`, `src/<name>-map.ts`, `src/domination.ts`, `src/ctf.ts`, `src/moments.ts`.

## Appendix C. Controls

Every key and button can be changed.

| Action | Keyboard and mouse | Xbox controller (PlayStation) |
| --- | --- | --- |
| Walk, look | W A S D, mouse | Left stick, right stick |
| Sprint; hold breath in a scope | Shift | Left stick click |
| Fire, aim | Left button, right button | RT, LT (R2, L2) |
| Jump, climb, kick | Space | A (✕) |
| Crouch; slide at a sprint | C | B (○) |
| Lie down; dive at a sprint | X | Hold B (○) |
| Reload | R | X (□) |
| Use | E | Hold X (□) |
| Bayonet | V | Right stick click |
| Grenade, smoke | G, F | LB (L1), hold LB |
| Main weapon, pistol | 1, 2 | Y (△) |
| Score streak | 3 | D-pad right |
| Order the section | 4 | Hold RB (R1) |
| Set up a gun, or the class's own kit | B | Hold Y (△) |
| Whistle | Z | D-pad down |
| Gas mask | M | D-pad left |
| Field glasses (artillery) | Q | D-pad up |
| Large map | N | View (Create) |
| Point something out | Y | RB (R1) |
| Salute, gather | H, J | Hold D-pad left, right |
| Scores | Tab | Hold View (Create) |
| First or third person | T | Hold D-pad up |
| Pause | Esc | Menu (Options) |

**Settings:** look speed, inverted look, hold or toggle for aiming and sprinting, how much of the screen shows, text size, sounds shown on screen, flags marked by shape, less motion, camera shake, killcam, strength of the poster look, graphics level, and volumes for battle, surroundings and music.

**Where it lives:** `src/controls.ts`, `src/pad-controls.ts`, `src/phone/`.

## Appendix D. Words used here

| Word | Meaning |
| --- | --- |
| **Aid post** | A place behind a flag where wounds heal slowly |
| **Bot** | A soldier the computer plays |
| **Commander** | The part of a side's brain that shares out squads between flags. Not a person |
| **Command** | What one soldier wants to do in one tick |
| **Creep** | A band of shells that moves forward ahead of an attack |
| **Event** | A note that something happened, for the screen, the sound and the bots to react to |
| **Lane** | A file of flags that is attacked on its own |
| **Lull** | The 18 quiet seconds after a flag falls |
| **Nerve** | How close a bot is to running away |
| **Phase** | A line of flags that must all fall before the next opens |
| **Pool** | How many more times a side's men may come back |
| **Post** | A place near a flag worth standing at |
| **Room** | One battle on a server |
| **Section** | The five bots that follow a player |
| **Seed** | The number that all of a battle's luck comes from |
| **Suppression** | What near misses do to a man |
| **Tick** | One thirtieth of a second, the simulation's step |
| **Trait** | A yes-or-no fact about a map that turns a rule on |
