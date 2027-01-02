# Bellum Magnum: the game design document

This document explains the whole game in plain English: every mechanic, and the idea behind every algorithm. Somebody who has never seen the code should be able to build the same game from it.

**How to read it.** Chapters 1 and 2 are the whole game in a few minutes. After that each chapter stands alone. To rebuild the game, read chapter 3 next and then chapter 24, which gives an order to work in.

**What it is not.** It doesn't explain the code line by line. Each chapter ends with the files where its subject lives, and [ARCHITECTURE.md](../ARCHITECTURE.md) says how they fit together. Where this document and the code disagree, the code is right and this document needs mending.

**Keeping it true.** A change to a mechanic, or to a number given here, changes this document in the same pull request. Numbers were last checked against the code on 1 January 2027.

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

In water above his chest a man swims: slow, weapon put away, head above the surface. Bots treat a metre of it as twelve metres of dry ground, so they swim only where there is no bridge worth the walk.

### 4.7 The edge of the map

A strip of wire and dead ground runs round the play area. Stepping into it starts a countdown on screen, and ends any spawn protection. If the count runs out, three shells come down in a line on the man who is out there, and again every second and a half until he comes back or dies. A full second inside clears the warning, so he cannot dodge it by stepping in and out.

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

Each round adds heat, and time takes it away, faster if the man presses reload to let it vent. At full heat the gun stops until it is down to 45%. A mounted gun manages about 50 rounds without a pause, a light one about 40. A bot gunner stops at 86%. Bursts are therefore better than holding the trigger, for the player and the bots alike.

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

Everybody has **two hand grenades and one smoke** a life (Assault four, in a bag). A grenade leaves the hand 6 ticks after the key at 30 m/s, a little above where he looks, and bursts after three seconds. It bounces, losing most of its speed each time, and rolls on slopes. There is no cooking: the fuse starts in the hand.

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

**Where it lives:** `src/domination.ts`, `src/reinforcements.ts`, `src/offensive.ts`, `src/offensive-lanes.ts`, `src/flag-jobs.ts`, `src/lull.ts`, `src/counterattack.ts`, `src/phase-scenes.ts`, `src/ctf.ts`, `src/orders.ts`, `src/battle-close.ts`, `src/battle-length.ts`, `src/battle-modes.ts`.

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

**Fort Vaux.** The roof is open and shell-torn, lamp-lit galleries run below it, and a dark cistern lies below those. Seven ways lead down from the roof and two more to the cistern. Lamps can be **shot out** for good: in the dark a man is seen from 12 m, in the cistern from 9 m, and from 45 m for a second after he fires. At eight places the garrison can stack a **sandbag wall** with a slit to shoot through (5 s to build, 6 to pull down, or one grenade). One way to each flag always stays open. Germany attacks from the top down: two flags on the roof, two in the galleries, one in the cistern.

**St Eloi Craters.** Seven flooded craters at night, each a flag with a high lip broken in two places. Nobody is told who holds what: a player's flags show **what his own side last saw**, and fade after 20 seconds without news. A man within 18 m reports a crater, or from 65 m under a flare. An unlit man is seen from about 15 m. Each side has four flares for the whole battle and there is no artillery. One man takes a crater in 8 seconds. Patrols and listening win here.

**Zeppelin.** Four ways run the length of an airship, one above another: a catwalk slung beneath, the keel, a gallery among the gas cells, and the top of the hull. Five flags stand on different levels. Three things happen to the ship:

- she **leans into cloud** for 20 seconds, first after 2½ minutes and then every three: outside nobody sees past 12 m, and loose crates slide across the keel;
- the gallery **burns** for 40 seconds, first after four minutes and then every three, with six seconds' warning;
- she **turns** for whoever is ahead, so the sun and clouds swing round her.

Nothing can break her but the crates.

### 12.5 The great battlefields

**Ypres, August 1917.** Rain falls, and the flood in the shell holes rises for the first seven minutes. Mud slows everybody except on duckboards. Concrete **pillboxes** have a slit in front and a low door behind. The front is bent into an S: each side has a nose pushed towards the other, so either can be shot into from the side. At the hinge lies the **mine**. Britain attacks six flags one after another: the crater first, then between the halves of the German front, then back to Frezenberg, where a counterattack waits. A roofed gallery and a sap on each side lead out under cover. Two ruined villages mark the ends.

**Verdun, June 1916.** A dense, shattered wood of about 700 trees, every one of which can fall. The ground is craters over craters, and phosgene sinks into them. Germany attacks in four phases through Thiaumont, Fleury and the living wood, to the foot of Fort Souville. This is the one map that keeps two waves meeting head on.

**Spring Offensive, March 1918.** Open chalk country, a ruined village and three trench lines a side. It opens in white **fog**: about 55 m of sight, clearing to 300 over three minutes. Bots see no further than players. Three covered hollows let a squad get round behind flags. A wide southern lane is for tanks, and each side has a car with a machine gun. Germany attacks down three lanes of three flags each (chapter 11). In domination there are ten flags.

**Gallipoli, August 1915.** A climb of 45 m from a beach through scrub gullies to a summit. Cliffs leave two ways up, north and south, and the fight swings between them over six phases. ANZAC's artillery is two warships. There is no gas, no tank, no light machine gun, no flamethrower.

**Mons, August 1914.** Three crossings of a canal (a railway bridge, a swing bridge that the attackers must wind shut, a lock), and a city behind it. About forty houses can be entered: a front room, a back room, stairs, a yard with a way through to the next. Streets are barred by barricades, so a man in the street is slow and seen, and one going through the houses is neither. Six large halls can be fought through, and their flag belongs to the whole building. Germany attacks down three lanes of three, three and two flags. Both sides fight with the weapons of 1914.

**The last fort.** The western end of Verdun, cut out to fit a phone's memory: same ground, same trees. It is generated from Verdun and is never edited by itself.

### 12.6 The great moment

Each big map, and Railhead, has one thing that a soldier can bring down for good.

```text
waits -> (a man holds Use at the charge for 4 or 5 s) -> lit: everybody is told
lit   -> (an enemy holds Use there for 3 s)           -> waits again, 30 s at least
lit   -> (the fuse runs out, 14 to 20 s)               -> it goes
```

| Map | What goes | Who may light it | What changes |
| --- | --- | --- | --- |
| Ypres | The mine under no man's land | The attackers | A crater 25 m wide with a lip to fire over |
| Verdun | The powder magazine | Either side | A crater, and the wood felled for 36 m round |
| Spring Offensive | The church tower falls across the street | Either side | The long view down the street is shut; cover across it |
| Gallipoli | The cliff below the Nek slides | The attackers | A slope where there was a cliff: a third way up |
| Mons | The railway bridge drops into the canal | The defenders | The fast crossing is gone; men can climb through the wreck |
| Railhead | Two vans of powder | Either side, each at its own van | The tallest cover is gone and the middle lies open |

It can be lit from about a minute into the battle (at Ypres before the whistle). Whoever stands under it dies, whichever side he is on. The screen warns him while the fuse burns, and bots get clear. A tower or a magazine also gives way to two direct hits by called shells. Strays never do it. It happens at most once, and in some battles never.

Bots will do it if nobody else does. With a player on their side they wait about two minutes, so that it can be his.

It must be: brought about by a soldier, seen by everybody, and change how the map plays. It never takes control away from a player.

### 12.7 Which to offer to whom

New players are led to Railhead first (small, quick, easy to read) and then to Spring Offensive. Phones get a list of their own (chapter 22). Public battles go round the large and small maps in a fixed order.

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
               keep to it for 20 s, whatever happens
3. PIN     one squad to each other enemy flag, so that its garrison stays
4. RESERVE with four squads or more, keep one back
```

In attack and defend, a side with many flags to take at once sends the rest of its squads at the others. Defenders garrison evenly and stay.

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

**The covered way.** On maps with hollows, some squads go round unseen, wait for each other at the end and come out behind.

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

*Spring Offensive, in fog.* Two airmen are down. One player has the observer's gun and eight bombs in an aeroplane circling above; the others go on foot. (Alone, a player changes between the two at will.) Cut the pilot out of his wreck, free the observer before his guards get him to their trench, and bring both to the ruined church. Then the fog lifts on a whole attack: up to 120 men and a tank. Hold for 90 seconds, then drive both home in a car under the aeroplane's gun.

### 17.5 The Last Charge

*Beersheba, 1917.* A hundred horsemen against trenches at sunset. Up to the first trench the charge runs on rails: trot, canter, gallop, jump. Past it the horse is free. **The horse is the weapon**: any part of him that touches an enemy at speed kills. The sabre only reaches further. He takes most of the bullets meant for his rider. Then silence the guns at the edge of the town, cut the fuses on three wells before two are blown, and make a last stand. Riders can pull a fallen friend up behind them. The other riders stay and fight.

### 17.6 Dawn Patrol

*Flanders from the air.* A pilot and an observer share each of two aeroplanes. Cross the lines in formation, burn three balloons, bomb a moving train or an airfield, fight a whole squadron and then its leader (a triplane that turns inside everybody, a diver from above, or two brothers), put out a fire on the wing, and land without an engine.

Flying is made easy: the pilot **looks** where he wants to go and the machine banks and pulls after his look. It stalls below about 70 km/h. Clouds hide anyone. The further an enemy falls behind, the faster he comes on, so nobody is bored. Two or three enemies attack at a time; the rest circle.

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
- One line on screen says the next thing to do: move, shoot, run to the flag. It goes once he has taken two flags. If he took none, it is there again in his next battle, up to his third.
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

### 22.5 Phones

The website says that the game is made for a computer, and offers a phone version below that.

- **Maps:** Railhead, Zeppelin, Fort Vaux, St Eloi Craters, Sawmill Valley, Gallipoli and the small Verdun, each at its smallest size. Weak phones get the first four. Two missions: Burn the Airship and Dawn Patrol. The limit is **memory**: nothing heavier than Sawmill Valley at its smallest.
- **Left thumb** walks, from wherever it lands. **Right thumb** looks, anywhere on the right.
- The lower right corner is **empty glass**. Buttons stand round it in an arc, so that no thumb passes over one to aim. The fire button can be dragged to aim.
- Use, Reload and Jump appear only when they would do something. He climbs by himself what he pushes against.
- **Auto move** is a switch that walks the soldier to where he is needed. It starts off.
- Held upright, the view is widened.

### 22.6 What is kept about players

Counts of visits, battles and speed, without names. Reports of errors and speed go to the makers only. Nothing a browser reports is shown in public. The privacy page says all of it in plain words and must stay true.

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
| Verdun sector | Red | 8:00 + 25 s | 9:15 | 5.5 + 3 | 9 s | 25 s, then a creep of 8 m every 3 s |
| Spring Offensive | Red | 7:00 + 60 s | 9:00 | 5.5 + 3 | 8 s | 25 s, then a creep of 8 m every 3 s |
| Gallipoli | Blue | 7:30 + 15 s | 8:45 | 3.5 + 1.25 | 9 s | 20 s |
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
