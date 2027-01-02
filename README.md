<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/wordmark-light.svg">
    <img alt="Bellum Magnum" src="docs/brand/wordmark-dark.svg" width="560">
  </picture>
</h1>

<p align="center"><b>A First World War trench shooter that runs in your browser.</b><br>
Fight battles of up to 64 a side with bots at Ypres, Verdun, Gallipoli and on seven other maps, play co-op with friends, or join PvP battles for up to 32 players.<br>
Artillery, gas, tanks, and trenches you can blow apart, drawn like a war poster of the time.<br>
Free, no install, no sign-in.</p>

<p align="center">
  <a href="https://bellummagnum.com/"><img alt="Play in your browser" src="https://img.shields.io/badge/%E2%96%B6%20Play%20now-in%20your%20browser-c8a24a?style=for-the-badge"></a>
</p>
<p align="center">
  <a href="https://github.com/cmorterud/bellum-magnum/actions/workflows/production.yml"><img alt="Production deploy" src="https://github.com/cmorterud/bellum-magnum/actions/workflows/production.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/cmorterud/bellum-magnum/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/cmorterud/bellum-magnum?sort=date&label=release"></a>
  <a href="https://github.com/cmorterud/bellum-magnum/actions/workflows/coverage.yml"><img alt="Test coverage" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fbellummagnum.com%2Fbadges%2Fcoverage.json"></a>
  <a href="src"><img alt="Lines of code in the game, tests not counted" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fbellummagnum.com%2Fbadges%2Flines.json"></a>
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-blue"></a>
  <a href="https://bellummagnum.com/"><img alt="War Office tally: shells landed across every battle played" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fbellummagnum.com%2Fwar-office%2Fbadge%3Fcount%3Dshells"></a>
  <img alt="Built with TypeScript and PlayCanvas" src="https://img.shields.io/badge/built%20with-TypeScript%20%C2%B7%20PlayCanvas-3178c6">
</p>

<p align="center"><a href="https://bellummagnum.com/"><img src="docs/media/gameplay.gif" width="720" alt="A British barrage landing on the German line across no man's land at Ypres"></a></p>

## Why play it

- **Big battles, no waiting.** Up to 64 soldiers a side, all bots, so a full match starts the moment you click. No accounts and no waiting in a lobby.
- **Real First World War fronts.** Ypres in the August 1917 rain, Verdun's shell-stripped woods in June 1916, a village, the three levels of Fort Vaux and a Zeppelin above the clouds.
- **Bots that fight as squads.** They move in bounds under covering fire, clear houses room by room, throw grenades, mask up against gas and go over the top when the whistle blows.
- **Everything breaks.** Shells crater the ground, cut the wire, fell trees and bring buildings down, and the bots reroute around the damage.
- **The whole arsenal of 1916 and 1917.** Bolt-action rifles, scoped rifles, machine guns you emplace yourself, trench mortars, flamethrowers, artillery, smoke and gas shells you call in through field glasses, and tanks you can command.
- **The look of a lithograph war poster.** A few inks of its own for each map, laid over the scene's own light. An inked comic look is one setting away.
- **Co-op missions.** Five short ones for one to four players: ride in the cavalry charge at Beersheba, fly a bomber, burn an airship, raid a trench at night or bring two pilots home.
- **Plays well on a desktop browser.** Keyboard and mouse or a game controller (Xbox, PS4, PS5), first or third person, with Auto, Low, Medium or High graphics.

## Set pieces

<table>
  <tr>
    <td><img src="docs/media/collapse.gif" alt="A house on the main street of Mons losing its walls and coming down in dust"></td>
    <td><img src="docs/media/flares.gif" alt="A flare lighting up the mine craters of St Eloi at night"></td>
  </tr>
  <tr>
    <td><img src="docs/media/rain.gif" alt="A British squad knee-deep in the flooded valley at Ypres, in the rain"></td>
    <td><img src="docs/media/spring.gif" alt="A German storm squad pushing west through the morning fog on Spring Offensive"></td>
  </tr>
  <tr>
    <td><img src="docs/media/sidecar.gif" alt="A French patrol car with a pedestal machine gun running up Sawmill Valley"></td>
    <td><img src="docs/media/zero-hour.gif" alt="Zero hour on the Spring Offensive: storm troops go over behind the creeping barrage"></td>
  </tr>
</table>

## Screenshots

<table>
  <tr>
    <td><img src="public/covers/mission-charge.webp" alt="Australian light horse at the gallop with sabres drawn, in the Beersheba mission"></td>
    <td><img src="public/covers/mission-airship.webp" alt="A man under his parachute as two burning airships go down behind him"></td>
  </tr>
  <tr>
    <td><img src="public/covers/mission-dawn-patrol.webp" alt="A two-seat bomber and its flight on the way to the lines on Dawn Patrol"></td>
    <td><img src="public/clips/tanks.jpg" alt="A German A7V tank crossing open ground on Spring Offensive"></td>
  </tr>
  <tr>
    <td><img src="public/covers/spring-offensive.webp" alt="A British soldier on the road through the ruined village on Spring Offensive, the cathedral ahead"></td>
    <td><img src="public/covers/verdun.webp" alt="A French soldier in the woods at Verdun, smoke rising beyond them"></td>
  </tr>
</table>

**[Play it in your browser](https://bellummagnum.com/)**. Use a desktop browser with a keyboard and mouse or a controller, and press **Play** to start; the [co-op](https://bellummagnum.com/co-op/), [missions](https://bellummagnum.com/missions/) and [PvP](https://bellummagnum.com/pvp/) pages have their own ways in. The game is made for a computer: phones and tablets get a link to send to one, and a small phone version with touch controls to try.

## Features

<details>
<summary>The full feature list: squad AI, capture the flag, gas, rain, tanks, mortars and more</summary>


- **Large bot battles.** Up to 64 soldiers a side, with riflemen, machine gunners, smoke-screened assaults, suppression, cover-seeking and imperfect aim.
- **Squad AI.** Bots fight in squads of four or five under a team commander that spreads them across the flags. Squads share sightings, move in bounds while half of them cover, man windows on every floor, stack at doors, throw grenades into rooms and leave failing floors. They hear sprinting and reloading, target whoever threatens them most and route round places where teammates died. Choose Easy, Normal or Hard.
- **Capture the flag.** Ypres, St Eloi Craters, Verdun sector, Spring Offensive and Mons can also be played as capture the flag: choose it in the briefing or add `?mode=ctf`. Each side keeps three flags at pickup points spread through its own ground, so no one spot can be camped; raid any of the enemy's, carry it back across no-man's land to your single drop point and score. Carriers hold the flag high in both hands, so they cannot fire, throw or sprint but can still mantle; a flag falls where its carrier dies, and first to ten captures wins. Bot squads raid, escort, intercept carriers and return dropped flags.
- **Eleven maps.** Ypres, St Eloi Craters by night, Verdun sector, Spring Offensive, Gallipoli, Mons, Sawmill Valley, the tiny Railhead goods yard, Fort Vaux from its roof down to its Cistern, the Zeppelin above the clouds, and a guided training camp.
- **Gallipoli.** Anzac, August 1915: ANZAC troops climb 45 m from the beach through scrub gullies to Ottoman trenches on the ridge, the Nek and Lone Pine, and on to the summit of Chunuk Bair. Cliffs too steep to climb funnel the attack into the gullies and spurs, and Monash Valley joins the two lanes. Played as attack and defend: the Ottoman army starts holding all eight flags and ANZAC takes them in five phases (Table Top and Owen's Gully, then Quinn's Post and Lone Pine, then the Nek and Baby 700, then Scrubby Knoll, and last the summit of Chunuk Bair, with the Dardanelles in sight beyond it) against a clock and a limited pool of reinforcements, while both sides' spawns move with the front. Each phase opens with the fleet shelling its flags. Later flags stay locked until the earlier phase falls. `mode=domination` plays the same field as eight-flag domination. No gas, tanks or flame kits on this front.
- **Per-map light and atmosphere.** Each map has its own sun, generated sky, fog and color grade, from Ypres's gray dawn to Mons's late afternoon. On Ypres a low sun burns through a heavy cloud deck; mist lies across no-man's land and pools in the trenches, brazier smoke drifts from the shelter bays, fresh craters smoulder, and you hear wind keening in the wire, and a machine gun far up the line. On Verdun a lower overcast sun lays long soft shadows through the woods, mist drifts between the trunks across the whole field and pools in the trenches, and the same battlefield sounds carry over the trees. Rooms darken away from their windows. Graphics quality is Auto, Low, Medium or High in the briefing; Auto picks from real frame times.
- **Lived-in trenches.** On Ypres, sandbags line the parados, British stretches mix timber, corrugated iron and sandbag revetments while German ones use timber and wicker, and dugout entrances glow with lanterns. Painted boards name each trench and point to its flag; crates, rifle racks, stretchers, braziers, periscopes, field telephone cable and standing water fill the lines. All of it stays off the firing steps and adds no cover. Verdun's narrower trenches get the same treatment, with French stretches revetted mostly in woven hurdles and boards naming trenches after the sector's places, such as TR. DE FLEURY and DOUAUMONTGRABEN.
- **Wired no-man's land.** On Ypres, each side has a barbed-wire belt in front of its parapet, with gaps at its flags and the center. Your own side knows the lanes through its wire; the enemy's slows you to a walk, cuts you and rattles as you push through. An engineer can cut a gap that his whole side sees on the map and uses. Shells and grenades cut it. The old craters hold standing water, and the debris of earlier fighting lies between the lines. The ground there is churned to bare, wet earth; grass, winter-dead and straw-colored, survives only behind the lines. Verdun's front lines are wired too, with gaps wherever a sap, route or exit leaves them; water stands in its shell scars, and the open ground and trench floors are churned to mud while leaf litter survives under the trees.
- **A wired battlefield edge.** On Ypres and Verdun sector, a belt of barbed wire marks the edge of the sector and slows you to a walk. Stay beyond it for five seconds and the guns walk a salvo onto you. On Ypres the trenches run on past the wire behind sandbag blocks, and the front continues to the horizon: parapets and wire, broken woods, a shelled village and château, observation balloons, smoke columns, and distant shellfire and flares. On Verdun the woods carry on past the wire and out over hill country, with a ruined village behind the French line and a fort on the ridge behind the German one.
- **Call the guns.** Press **Q**, put the gold circle on the enemy and click: the first shell lands in three seconds and seven more follow, all inside the circle. **1** shells, **2** smoke, **3** gas. **N** opens the map to call on ground you can't see. Your side gets one strike a minute, and lying flat saves you from most of theirs.
- **Shell shock.** A near miss whites out and blurs your sight, rings your ears and rains earth on your helmet; a big burst close by in the open knocks you off your feet, and a long shelling leaves your aim shaking. Cover takes most of it.
- **Gas shells.** Where a map has gas, **3** in the field glasses calls gas instead of high explosive. It bursts into a low yellow-green cloud that drifts slowly along the front and burns anyone unmasked, your own side included. The 1917 maps fire mustard gas; Verdun, set in June 1916, fires phosgene in a paler cloud. Press **M** to pull on your gas mask (a second, both hands): masked, gas burns only 1.5 HP a second, you see through two round eyepieces that mist as you breathe, and you cannot aim down sights, so you fire from the hip. Bots mask up, walk out of clouds and fire gas at tight knots of enemies.
- **Destructible battlefields.** Grenades and artillery crater the ground, breach trench banks, fell trees and knock holes in walls, floors and roofs. Buildings collapse when they lose enough support, and bots reroute around the damage.
- **Furnished village interiors.** Limewashed walls, shutters, lanterns, signs, finished ceilings, exposed joists and distinct rooms give the manor, school, inn, farmhouse and workshops their own character. Dining chairs and tableware add domestic detail. Damage reveals brick and splintered timber; collapsed houses leave irregular low rubble.
- **Village outdoor spaces.** Cobbled courts, gravel workyards, vegetable gardens and an orchard connect the houses. Low destructible furniture, barrel clusters, carts and supply positions break up the approaches while roads and doorways stay open.
- **Wounded, not always dead.** A lethal hit that isn't too heavy (no head shot, anti-tank round or close shell burst) leaves a soldier down and bleeding for 25 seconds instead. Down, you can crawl, and fire your pistol if your class has one, and enemies leave you alone unless you shoot. A comrade who holds **E** beside you drags you while moving and bandages you while still (four seconds, and the bleeding stops while they work); bandaged, you fight on with 30 HP and no reinforcement is spent. Hold **E** while down to give up and redeploy at once; the soldier who downed you still gets the kill. Bots drag exposed comrades back toward their line before bandaging, and come for you too. Once a life you can hold **E** to dress a light wound (under 60 HP) back to 60. One down per life: a second lethal hit kills. A casualty no single comrade can reach is fetched by a stretcher party (one per 12 soldiers a side): two bots walk out, lift them onto a stretcher and carry them back toward their spawn line at a walk, the bleeding stopped. Brought in, the soldier is back in the fight from the aid post with no death and no reinforcement spent; a bearer who falls drops the stretcher.
- **Limited reinforcements at the end.** In the final two minutes, or once either side is at 80% of the points it needs, each side's respawns come from a pool of one per soldier. When it runs dry the fallen stay down, and a side with nobody left standing loses on the spot. The HUD shows both pools under the score and warns when yours runs low; once you are out you watch your teammates fight on.
- **Seven classes.** Rifleman, Assault, Sniper, Gunner, Medic, Engineer and Spy, each with a main weapon, a pistol for some, and one piece of equipment of its own. The Spy takes the coat of a fallen enemy and walks among them, until somebody looks twice. Some hold more than one gun where the map allows it: the Gunner has a light machine gun, a heavy one and a trench mortar, the Engineer an anti-tank rifle, and the Sniper at Gallipoli a periscope rifle. When you fall, the game may suggest the class that answers what killed you, and one key takes it. Grenades, smoke, bayonets and rare flame kits besides.
- **One score streak.** Kills, captured ground, defence and rescues fill a bar that lasts the battle. When it is full, press **3** to spend 30 seconds at the gun of an aeroplane over the battle, with four bombs and a pilot who goes where you send him.
- **Close in.** Kick a man off his firing step, bowl him over with a slide, or take him silently from behind with the knife.
- **Your section.** Up to five named bots follow you. Look at a flag, a gun or a piece of ground and press **4**: they storm it, man it or hold it. They throw smoke when you are pinned, drag you out when you fall, and earn stripes for living. Whoever lives comes with you to the next battle.
- **Bayonet charges, and going over the top.** Sprint forward with a service rifle and the HUD offers **V · BAYONET CHARGE**: a 100-damage lunge you hold until it strikes. Press **Z** to blow your whistle and up to ten nearby riflemen, your squad first, fix bayonets and charge with you toward where you aim, yelling, then return to their squads. Bot squads blow their own whistles in the last stretch of an attack, and a bot caught with an empty rifle may rush a close enemy. As in the war after 1914, a charge into alert rifles and machine guns mostly dies in the open; one that arrives out of smoke, under covering fire or shellfire breaks the defenders for a moment.
- **Rain.** Ypres is fought in the August 1917 downpour by default; untick **Rain** in the briefing (or add `?rain=0`) for the dry dawn. The light goes flat and grey, rain streaks past and splashes round you, and the water in the shell holes and along the trench floors rises over the first seven minutes: scattered pools at the start, the floor awash by the end with only the duckboards above it. Off the boards the mud drags (about 7% slower), the flooded trench floor more (up to 18%) and a full shell hole most (up to 38%), for bots as well as players; footsteps squelch and splash to match, under a steady hiss of rain. Ypres at night stays dry.
- **Tanks.** On Ypres and Spring Offensive (marked **TANKS** on their map cards), tanks are on by default (untick **Tanks** in the briefing or add `?tanks=0` to play without them) and each side fields one tank at a time: a British Mark IV or a German A7V. In the attack on Ypres only the British bring one. Verdun has none, since no tanks fought there; the French Saint-Chamond is modelled for a later map. A bot crews it, making for the nearest flag it doesn't hold and shooting at what it can see; walk up to your own and press **E** to take command, and the bot climbs out. **W**/**S** drive, **A**/**D** steer, the mouse lays the guns, the left button fires the machine guns and the right button the main gun, which bears only within its arc (the Mark IV's sponsons fire to the sides, the A7V's gun forward). Tanks are slow, about 1.3 m/s against a soldier's 4.5, cross ordinary trenches and flatten wire. Bullets never wear one down: they splash its vision slits, blurring the crew's view and spoiling their aim. Grenades on or against the plates, artillery and other tanks' guns do the damage; a badly hurt tank throws a track and fights on as a pillbox, a destroyed one leaves a wreck that stops bullets and its crew bail out. Tanks also ditch in gaps too wide to bridge and now and then stall. A replacement arrives 90 seconds after a tank is lost. `?tank=1` starts you in command of your side's tank.
- **Emplaced machine guns.** Choose the Heavy gunner. Press **B** to preview, click to set up, then **E** to mount or dismount. **B** packs your unoccupied gun when you are close to it. The gun keeps its loaded ammunition, reserve and reload progress when you dismount.
- **Trench mortars.** On maps with artillery, choose the Trench mortar: a Stokes 3-inch (Britain), Granatenwerfer 16 (Germany) or lightened 58 mm crapouillot (France), carried with a pistol and two grenades. Press **B** to preview and click to set it up, then **E** to kneel at it. The mouse turns the tube within its 90° arc, **W**/**S** wind the range from 30 to 120 m, and the left button drops a bomb every two seconds; seven bombs a life, refilled on respawn. A cyan ring shows where the next bomb will land: it blooms when you turn the tube, change range or fire, and settles back to ±1.5 m when you hold still. Hold the right button to lay it on a map from above instead: the mouse moves the mark, and the map shows the ring, the tube's reach, your own men and the ground you may not fire on. Bombs take 2.2 to 5 seconds to land, burst 8 m wide (between a grenade and a shell), hurt both sides and can't be aimed within 20 m of where either side is coming back just now. After each one the HUD reads the splash, such as `SHORT 4 m`.
- **Armory.** A weapon reference at [`/armory/`](https://bellummagnum.com/armory/), linked as **Armory** above the map picker: damage by body part (head, chest, stomach, arms, legs), hits and time to kill, rate of fire, muzzle velocity and reloads for each faction's rifle, scoped rifle, pistol and machine gun. The game and reference use the same faction weapon stats in `src/weapon-stats.ts`.
- **Readable combat feedback.** Kill confirmations, a team-colored kill feed, directional hit indicators, a brief view toward the last attack, death reports and damage-based assists. The heading-up HUD minimap turns with your view and shows flag ownership, with distant flags held on its rim.
- **Period armies.** Britain, France, the ANZACs, Imperial Germany and the Ottoman Empire, with stylized procedural soldier and weapon models.
- **Solo runs locally.** Soldiers, weapons, terrain and most audio are generated in code; a few landmark buildings are contributed models.

</details>

## Maps

| Map | Size | Objective |
| --- | --- | --- |
| Training grounds | Basic training (alone or with friends), shoot house, ten exercises, free practice | An eight-minute first run with a sergeant, then a timed run through the shoot house, and ten stations covering movement, weapons, gas, artillery, destruction, tanks and squad combat |
| Ypres | 40v40, 50v50 in other modes | Frezenberg, August 1917. Britain attacks a front bent in an S across the flooded Hanebeek, by duckboard tracks, covered galleries or wading: the mine crater in the middle first, then one closed pillbox after another, then Frezenberg ridge, where one counterattack decides it. Also plays as seven-flag domination and capture the flag with three flags a side |
| St Eloi Craters | 16v16 | Seven flooded mine craters in the dark, April 1916. You see about 15 m. The map shows only what your side last saw of each crater, so it can be wrong. Four flares a side, no artillery. Also plays as capture the flag |
| Verdun sector | 40v40, 50v50 in other modes | Fleury and Thiaumont, June 1916. Germany attacks through shell-stripped woods, craters and communication trenches in four phases, to the gate of Fort Souville. Also plays as seven-flag domination and capture the flag with three flags a side |
| Spring Offensive | 40v40, 64v64 in other modes | 21 March 1918. Germany attacks out of the fog: three lanes that advance apart, from the British outposts to the railhead, against the clock. Tanks on by default, and a machine-gun car a side in the attack. Also plays as ten-flag domination, capture the flag and Changing Orders, one match whose objective changes as it goes |
| Gallipoli | 40v40, 50v50 in other modes | Anzac, August 1915. ANZAC attacks from the beach through scrub gullies to Lone Pine and the Nek, and on to the summit of Chunuk Bair. Also plays as domination |
| Mons 1914 | 40v40, 50v50 in other modes | Mons, 23 August 1914. A city map: Germany attacks over the canal bridges, then house by house to the station and the Grand-Place. Also plays as seven-flag domination and capture the flag |
| Railhead | 6v6 | A walled railway goods yard at Bapaume, March 1918, 44 m across: two sidings of wagons and a shell dump. Five flags in constant close-quarters contact; you come back at whichever corner of your end is furthest from the enemy, or capture the flag with three flags a side. No artillery |
| Sawmill Valley | 8v8 | Capture the flag only, in a Vosges valley in 1915: one flag in each blockhouse, a ruined sawmill and its bridge in the middle, a hide on each ridge, a sunken lane along the foot of each, a timber slide to ride home on, and a patrol car and a motorcycle at each shed. First to three captures. No artillery |
| Fort Vaux | 12v12 | Germany attacks from the roof down: two flags in the open, two in the lamp-lit galleries, the last in the dark Cistern. Lamps can be shot out, and the French can block galleries with sandbags. Domination has all five flags at once. Riflemen carry carbines: shorter, and quicker between shots. **N** opens the floor plan. No artillery |
| Zeppelin | 8v8 | Aboard a German airship above the clouds at dusk: French boarders hold the stern, the crew the bow. The keel, a gallery through the gas cells and the walk along the top run its length one above another, and an open catwalk hangs under it from the stern car to the control car. She steers for whoever is ahead, lists into cloud, and burns amidships for a while. **N** opens the floor plan. No artillery |

On the combat flag maps, each flag you hold uncontested earns a point every three seconds. The first team to 450 wins (900 on maps with seven or more flags); otherwise the higher score after nine minutes does. The last two minutes are a final phase, which starts early if either team reaches four fifths of that score; a shortened `?duration=` match uses its last quarter instead. From then on each respawn spends one from a team pool of one per soldier, so 50 on the 50v50 maps 12 in Fort Vaux and 6 in the Zeppelin. At zero that team's dead stay dead, and a team with no one standing and nothing left loses at once. Redeploy is unavailable once your team's pool is empty. Training is unaffected.

Ypres, St Eloi Craters, Verdun sector, Spring Offensive and Mons also offer **capture the flag** (choose it in the briefing, or `?mode=ctf`). Each side has three flag pickup points, at least one of them deep in its own ground (A–C for Blue, D–F for Red), and one drop point near its front. Take an enemy flag by touching its stand and carry it home: the carrier holds it high in both hands and cannot fire, throw or sprint, but can mantle. The flag drops where its carrier dies; touch your own dropped flag to return it, or it goes home after 20 seconds, and a teammate can pick up a dropped enemy flag. Each capture scores one and empties that pickup point for 30 seconds. First to ten captures wins, otherwise the higher score after eight minutes; a tie at full time goes to sudden death for up to two minutes. See [GAME_GUIDE.md](docs/GAME_GUIDE.md#capture-the-flag).

## Training grounds

Open `?map=training`, or **New here? Basic training** on the home page. **Basic training** takes about eight minutes in one unbroken run: Sergeant Hobbs walks the camp with you, shows each move and beckons you after him. You slide, climb and crawl, shoot pop-up figures and a thirty-second mad minute, fire a Lewis gun, throw a grenade and smoke, charge with your section, call the guns down on a house, bandage a wounded man and then yourself, drive a tank and fire its gun, and go over the top to take a flag. The keys to press stand at the bottom of the screen and light up as you press them, a mistake gets a word about that mistake, and the battle HUD appears a piece at a time. A report card at the end picks your kit and posts you to a first battle. The **shoot house** is one short run against the clock: down a rope, room to room through pop-up figures, and ring the bell. The **ten exercises** and **free practice** are the other choices at the camp. [Training grounds](docs/TRAINING_GROUNDS.md) has the details. **Train with a friend** takes two to four players through it together online.

## Controls

All keys can be remapped from **Controls** in the briefing or pause menu. The strip along the bottom of the HUD lists them for the first 45 seconds of a battle, then keeps only those of the moment; controls that only work with your current kit, a mounted gun, a tank or in gas lead it in bold gold, and in a tank or on a mounted gun it lists only those controls.

| Action | Default |
| --- | --- |
| Move | W A S D |
| Aim / fire | Mouse / left click |
| Aim down sights (not in a gas mask; shots from the hip spread) | Hold right mouse |
| Sprint | Shift |
| Crouch | C |
| Prone (crawl, get up; Space also gets up) | X |
| Hop, mantle or vault (also through ground-floor windows) | Space |
| Reload | R |
| Primary / pistol | 1 / 2 |
| Grenade / smoke | G / F |
| Melee or bayonet; sprint forward first for a bayonet charge (the HUD shows **V · BAYONET CHARGE**) | V |
| Whistle: nearby riflemen go over the top with you (shared 50-second team cooldown) | Z |
| Interact (mount / dismount, pick up a flame kit, or drop an empty one); hold to bandage or drag a downed comrade, dress a light wound, or give up while down | E |
| Preview or pack an emplacement; build as an Engineer | B |
| Field glasses: call artillery (1 shells, 2 smoke, 3 gas) | Q |
| Map; also calls artillery on ground you can't see | N |
| Spend valour / order your section | 3 / 4 |
| Gas mask on / off | M |
| Switch first / third person | T |
| Scoreboard | Hold Tab |
| Pause | Escape |

## Run locally

Requires Node.js 22.12 or newer and a WebGL 2 desktop browser.

```sh
npm ci
npm run dev
```

Open the printed localhost URL. Other scripts:

```sh
npm run check    # type-check and run the tests
npm run coverage # run the tests with a coverage report in playtest-artifacts/coverage
npm run build    # type-check and build to dist/
npm run preview  # serve the production build
```

The home page opens on the Spring Offensive, or the battlefield you fought last. Add `play=1` to go straight into the battle an address names (`?map=verdun&play=1`); without it the website opens with that battlefield picked. Use `?map=zeppelin`, `trenches`, `st-eloi`, `verdun`, `village`, `spring-offensive`, `gallipoli`, `sawmill`, `railhead` or `training` to open another map directly. `mode=ctf` plays capture the flag where a map offers it, `mode=domination` plays an attack-and-defend map as domination, `view=first` or `third` sets the camera, `bots=0` disables bots, `difficulty=recruit` (or `regular`, `veteran`) makes the bots Easy, Normal or Hard, `quality=low` (or `medium`, `high`, `auto`) sets graphics quality and `duration=30` shortens the match to thirty seconds, and `zerohour=0` starts attack and defend without its opening bombardment and creeping barrage. `factions=anzac,ottoman` (or `factions=gallipoli`) puts other armies on any map, blue first then red, to try their kit on familiar ground.

Co-op has a local test setup of its own. See [COOP_TEST.md](docs/COOP_TEST.md).

## Continuous integration and publishing

GitHub Actions runs one pipeline as two workflows: [PR checks](https://github.com/cmorterud/bellum-magnum/actions/workflows/ci.yml) on pull requests and [Production deploy](https://github.com/cmorterud/bellum-magnum/actions/workflows/production.yml) every night and by hand (see [CI_PIPELINE.md](docs/CI_PIPELINE.md)). The type-checked build runs in parallel with four game-test shards. Before a deploy, headless Chrome jobs start as soon as that build is ready, one or two maps per job, balanced by measured time. PRs skip them to save runner time unless labelled `render-maps`. Each saves an intact overview, a battle overview, first-person and third-person screenshots, plus browser errors and gameplay diagnostics. Find the `render-<group>` artifacts on each run, with a `render-<map>` folder per map; screenshots are retained for 14 days. Software rendering provides visual evidence, not a hardware FPS benchmark.

The render jobs verify the loadouts offered by each briefing. Railhead also opens the built Armory and checks its displayed weapon stats against the gameplay profiles. Training exercises the emplacement controls through deployment and packing. Map and model PRs labelled `visual-comparison` get downloadable side-by-side images from the target branch and proposed merge. The separate **Battlefield audits** workflow runs nightly or on demand and saves seeded AI, map and CPU performance reports. See [RENDER_REVIEW.md](docs/RENDER_REVIEW.md) for artifacts and local commands.

The website's pictures and clips and this README's GIFs and screenshots (the website's own loading screens) are rendered, not recorded, and keep themselves current: the **README media** workflow retakes a map's pictures within hours of a change to that map, refilms the clips ([tools/readme-set-pieces.mjs](tools/readme-set-pieces.mjs)) on nights after the game's look changed and the README's GIFs on Sundays, and publishes them once they pass the checks. Locally, `npm run build` then `npm run media` (or `npm run media -- collapse`) writes them to `docs/media`. See [RENDER_REVIEW.md](docs/RENDER_REVIEW.md#readme-media).

A deploy ships everything merged since the last one to Cloudflare (site and co-op Worker in one deploy, at bellummagnum.com), only after tests, build, a battle in every browser, two co-op rounds and every map's browser check pass. Browser errors, missing assets, WebGL initialization failures and failure to progress through gameplay fail the rendered check. The same run then plays the live site solo and in co-op and stamps a `vYYYY.MM.DD.N` release. PRs run the build, the tests and one battle in Chrome, and deploy nothing. See [RENDER_REVIEW.md](docs/RENDER_REVIEW.md) and [CI_PIPELINE.md](docs/CI_PIPELINE.md).

The game publishes at **https://bellummagnum.com/**, served by the Cloudflare Worker; the old `https://codymorterud.com/sector-control/` address forwards there from the `cmorterud.github.io` repository. No personal token or repository secret is needed. The publish job runs only for `main`, keeps the generated `pages-content` branch and deploys the complete site. For a fork, select **GitHub Actions** in **Settings → Pages** and change `PAGES_SITE_URL` in `ci.yml` to that fork's Pages URL.

The production build's base is `/` (`/pr-preview/pr-<number>/` for PR checks), including map previews, voice clips and landmark models.

## How it is built

TypeScript, [PlayCanvas](https://playcanvas.com/) for rendering, Ammo for collision queries, Vite and Vitest. There is no UI framework; menus and the HUD are plain HTML and CSS.

- `src/simulation.ts` runs the game on plain serializable state at 30 ticks a second; online rooms and solo battles (in their worker) step it by half ticks, so players, rounds and grenades move 60 times a second. It has no dependency on PlayCanvas or the DOM, so whole matches run headless in tests.
- `src/map.ts` and the per-map files define geometry, objectives and navigation.
- `src/rendering.ts` adapts simulation state to PlayCanvas and builds the procedural models.
- `src/main.ts` opens a battle; `src/app/` owns input, menus, audio and the frame loop.
- `tools/` holds simulation audits and performance diagnostics.

## Documentation

- [CLAUDE.md](CLAUDE.md): the owner's standing design decisions, code rules and what to run before pushing. AI coding sessions read it first; it is just as useful to people.
- [ARCHITECTURE.md](ARCHITECTURE.md): the layers, where code goes and the import rules CI enforces.
- [CONTRIBUTING.md](CONTRIBUTING.md): local checks, playtesting and the GPU profile.
- [GAME_DESIGN.md](docs/GAME_DESIGN.md): the whole game explained in plain English, enough to build it again.
- [GAME_GUIDE.md](docs/GAME_GUIDE.md): detailed mechanics, maps and development scenarios.
- [BOT_BRAIN.md](docs/BOT_BRAIN.md) and [BOT_SCORECARD.md](docs/BOT_SCORECARD.md): how the bots decide, and how they are measured.
- [COMBAT_FEEDBACK.md](docs/COMBAT_FEEDBACK.md): hit directions, death reports, the brief killer view, map markers and assist rules.
- [HOUSE_KIT.md](docs/HOUSE_KIT.md): reusable one-, two- and three-story destructible buildings, with floor plans.
- [CI_PIPELINE.md](docs/CI_PIPELINE.md), [RENDER_REVIEW.md](docs/RENDER_REVIEW.md) and [DEPLOY.md](docs/DEPLOY.md): checks and deployment.
- [BATTLE_SERVERS.md](docs/BATTLE_SERVERS.md): online battles on servers of their own, what limits their cost, and how to switch them off.
- [docs/archive](docs/archive/README.md): November 2026 development logs and early proposals, kept for history. They describe the game as it was.

## Status

This is a prototype. Tests cover the simulation extensively, but rendered performance has not been profiled across browsers or hardware, and balance is still being tuned.

## License

[GPL-3.0](LICENSE). The synthesized co-op call clips in `public/audio/voices/` and the contributed landmark models in `public/models/` are covered by the same license. Recorded human movement (`src/recorded-strides.ts`, `src/recorded-steps.ts`) is adapted from two data sets under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/): [walking and running](https://doi.org/10.5281/zenodo.11522050) by Dorschky, Nitschke, Seifer, van den Bogert, Koelewijn and Eskofier, and [100STYLE](https://doi.org/10.5281/zenodo.8127870) by Mason, Starke and Komura. The hand in `public/models/hands.glb` is adapted from the [WebXR Input Profiles](https://github.com/immersive-web/webxr-input-profiles) ([MIT](public/models/hands.LICENSE.txt), © 2019 Amazon).

---

Made by [Cody Morterud](https://codymorterud.com/).
