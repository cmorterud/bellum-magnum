<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/wordmark-light.svg">
    <img alt="Bellum Magnum" src="docs/brand/wordmark-dark.svg" width="560">
  </picture>
</h1>

<p align="center"><b>A First World War trench shooter that runs in your browser.</b><br>
Fight 50 v 50 battles with bots across Ypres, Verdun and seven other maps, with artillery, gas, tanks and trenches you can blow apart.<br>
Free, no install, no sign-in.</p>

<p align="center">
  <a href="https://bellummagnum.com/"><img alt="Play in your browser" src="https://img.shields.io/badge/%E2%96%B6%20Play%20now-in%20your%20browser-c8a24a?style=for-the-badge"></a>
</p>
<p align="center">
  <a href="https://github.com/cmorterud/bellum-magnum/actions/workflows/production.yml"><img alt="Production deploy" src="https://github.com/cmorterud/bellum-magnum/actions/workflows/production.yml/badge.svg?branch=main"></a>
  <a href="https://github.com/cmorterud/bellum-magnum/releases/latest"><img alt="Latest release" src="https://img.shields.io/github/v/release/cmorterud/bellum-magnum?sort=date&label=release"></a>
  <a href="https://github.com/cmorterud/bellum-magnum/actions/workflows/coverage.yml"><img alt="Test coverage" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fbellummagnum.com%2Fbadges%2Fcoverage.json"></a>
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-blue"></a>
  <a href="https://bellummagnum.com/"><img alt="War Office tally: shells landed across every battle played" src="https://img.shields.io/endpoint?url=https%3A%2F%2Fbellummagnum.com%2Fwar-office%2Fbadge%3Fcount%3Dshells"></a>
  <img alt="Built with TypeScript and PlayCanvas" src="https://img.shields.io/badge/built%20with-TypeScript%20%C2%B7%20PlayCanvas-3178c6">
</p>

<p align="center"><a href="https://bellummagnum.com/"><img src="docs/media/gameplay.gif" width="720" alt="A British barrage landing on the German line across no man's land at Ypres"></a></p>

## Why play it

- **Big battles, no waiting.** Up to 64 soldiers a side, all bots, so a full match starts the moment you click. No accounts, no servers, no lobby.
- **Real First World War fronts.** Ypres in the August 1917 rain, Verdun's shell-stripped woods in June 1916, a village, the galleries of Fort Vaux and a Zeppelin above the clouds.
- **Bots that fight as squads.** They move in bounds under covering fire, clear houses room by room, throw grenades, mask up against gas and go over the top when the whistle blows.
- **Everything breaks.** Shells crater the ground, cut the wire, fell trees and bring buildings down, and the bots reroute around the damage.
- **The whole arsenal of 1916 and 1917.** Bolt-action rifles, scoped rifles, machine guns you emplace yourself, trench mortars, flamethrowers, artillery and gas shells you range in through field glasses, and tanks you can command.
- **Plays well on a desktop browser.** Keyboard and mouse, first or third person, with Auto, Low, Medium or High graphics.

## Set pieces

<table>
  <tr>
    <td><img src="docs/media/collapse.gif" alt="A schoolhouse wing losing its walls and coming down in dust on Village front"></td>
    <td><img src="docs/media/flares.gif" alt="Flares going up over the wire and no man's land on the Ypres night raid"></td>
  </tr>
  <tr>
    <td><img src="docs/media/rain.gif" alt="Soldiers moving along a flooded trench in the rain at Ypres"></td>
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
    <td><img src="docs/media/screenshot-verdun.jpg" alt="A French soldier in the shell-stripped woods at Verdun"></td>
    <td><img src="docs/media/screenshot-tank.jpg" alt="Commanding a British Mark IV tank at Ypres"></td>
  </tr>
  <tr>
    <td><img src="docs/media/screenshot-village.jpg" alt="Shellfire in the streets of Village front"></td>
    <td><img src="docs/media/screenshot-spring.jpg" alt="A British squad forming up in the morning fog on Spring Offensive"></td>
  </tr>
</table>

**[Play it in your browser](https://bellummagnum.com/)**. Use a desktop browser with a keyboard and mouse, and click **Deploy now** to start; the [co-op](https://bellummagnum.com/co-op/), [missions](https://bellummagnum.com/missions/) and [PvP](https://bellummagnum.com/pvp/) pages have their own ways in. Phones and tablets without a mouse see a short notice instead, with a link to share to a computer and a **Try anyway** option; add `?desktop` to the URL to skip it.

## Features

<details>
<summary>The full feature list: squad AI, capture the flag, gas, rain, tanks, mortars and more</summary>


- **Large bot battles.** Up to 64 soldiers a side, with riflemen, machine gunners, smoke-screened assaults, suppression, cover-seeking and imperfect aim.
- **Squad AI.** Bots fight in squads of four or five under a team commander that spreads them across the flags. Squads share sightings, move in bounds while half of them cover, man windows on every floor, stack at doors, throw grenades into rooms and leave failing floors. They hear sprinting and reloading, target whoever threatens them most and route round places where teammates died. Choose Recruit, Regular or Veteran in the briefing.
- **Hold the Line.** You, up to three friends and a few bots, ten men in all, hold a line against ten waves that grow from 9 men to 50 (more against a squad). Between waves there are 40 seconds to build: sandbags, wire, a machine gun, a mortar or an aid post. Gas, storm troops, a night attack under flares, a bombardment, a tank and iron troopers come with the later waves. A lost line means falling back to the next; losing the last ends the run, and your best wave is kept. Ypres, Verdun sector, Spring Offensive, Gallipoli and Village front, `?mode=hold`, solo or co-op.
- **Capture the flag.** Ypres, Ypres at night, Verdun sector and Spring Offensive can also be played as capture the flag: choose it in the briefing or add `?mode=ctf`. Each side keeps three flags at pickup points spread along its own line, so no one spot can be camped; raid any of the enemy's, carry it back across no-man's land to your single drop point and score. Carriers hold the flag high in both hands, so they cannot fire, throw or sprint but can still mantle; a flag falls where its carrier dies, and first to five captures wins. Bot squads raid, escort, intercept carriers and return dropped flags.
- **Eleven maps.** Ypres, Ypres at night, Verdun sector, Spring Offensive, Gallipoli, Village front, Sawmill Valley, the tiny Railhead goods yard, indoor Fort Vaux, the Zeppelin above the clouds, and a guided training camp.
- **Gallipoli (graybox preview).** Anzac, August 1915: ANZAC troops climb 45 m from the beach through scrub gullies to Ottoman trenches on the ridge, the Nek and Lone Pine, and on to the summit of Chunuk Bair. Cliffs too steep to climb funnel the attack into the gullies and spurs, and Monash Valley joins the two lanes. Played as attack and defend: the Ottoman army starts holding all eight flags and ANZAC takes them in four phases (Table Top and Owen's Gully, then Quinn's Post and Lone Pine, then the Nek and Baby 700, then Chunuk Bair and Scrubby Knoll) against a clock and a limited pool of reinforcements, while both sides' spawns move with the front. Each phase opens with the fleet shelling its flags. Later flags stay locked until the earlier phase falls. `mode=domination` plays the same field as eight-flag domination. No gas, tanks or flame kits on this front.
- **Per-map light and atmosphere.** Each map has its own sun, generated sky, fog and color grade, from Ypres's gray dawn to Village front's late afternoon. On Ypres a low sun burns through a heavy cloud deck; mist lies across no-man's land and pools in the trenches, brazier smoke drifts from the shelter bays, fresh craters smoulder, and you hear wind keening in the wire, and a machine gun far up the line. On Verdun a lower overcast sun lays long soft shadows through the woods, mist drifts between the trunks across the whole field and pools in the trenches, and the same battlefield sounds carry over the trees. Rooms darken away from their windows. Graphics quality is Auto, Low, Medium or High in the briefing; Auto picks from real frame times.
- **Lived-in trenches.** On Ypres, sandbags line the parados, British stretches mix timber, corrugated iron and sandbag revetments while German ones use timber and wicker, and dugout entrances glow with lanterns. Painted boards name each trench and point to its flag; crates, rifle racks, stretchers, braziers, periscopes, field telephone cable and standing water fill the lines. All of it stays off the firing steps and adds no cover. Verdun's narrower trenches get the same treatment, with French stretches revetted mostly in woven hurdles and boards naming trenches after the sector's places, such as TR. DE FLEURY and DOUAUMONTGRABEN.
- **Wired no-man's land.** On Ypres, each side has a barbed-wire belt in front of its parapet, with gaps at its flags and the center. Your own side knows the lanes through its wire; the enemy's slows you to a walk and rattles as you push through. Shells and grenades cut it. The old craters hold standing water, and the debris of earlier fighting lies between the lines. The ground there is churned to bare, wet earth; grass, winter-dead and straw-colored, survives only behind the lines. Verdun's front lines are wired too, with gaps wherever a sap, route or exit leaves them; water stands in its shell scars, and the open ground and trench floors are churned to mud while leaf litter survives under the trees.
- **A wired battlefield edge.** On Ypres and Verdun sector, a belt of barbed wire marks the edge of the sector and slows you to a walk. Stay beyond it for five seconds and the guns walk a salvo onto you. On Ypres the trenches run on past the wire behind sandbag blocks, and the front continues to the horizon: parapets and wire, broken woods, a shelled village and château, observation balloons, smoke columns, and distant shellfire and flares. On Verdun the woods carry on past the wire and out over hill country, with a ruined village behind the French line and a fort on the ridge behind the German one.
- **Field glasses and ranging fire.** Press **Q** to raise your field glasses and mark any ground you can see up to 300 m off. Left-click sends one ranging round; watch where it bursts (the glasses read "10 m over, 4 m left"), mark the target again to correct, then right-click to fire for effect with the whole battery. Each ranging round takes most of the error out, but the men under it see it land. **Q** again opens the tactical map for a blind call on a sector.
- **Shrapnel and smoke shells.** Press **F** in the field glasses or on the map to fire shrapnel, which bursts in the air and cuts down men in the open but digs no crater, or smoke shells, which lay a 45-second screen.
- **Shell shock.** A near miss whites out and blurs your sight, rings your ears and rains earth on your helmet; a big burst close by in the open knocks you off your feet, and a long shelling leaves your aim shaking. Cover takes most of it.
- **Gas shells.** Wherever artillery is offered, press **F** on the tactical map to switch the fire mission to gas shells. Instead of a high-explosive barrage, eight gas shells whistle in six seconds later and burst into a low yellow-green cloud that spreads to about 18 m and lingers 25 seconds, drifting slowly along the front. It burns anyone unmasked, your own side included, and uses the same artillery cooldown. The 1917 maps fire mustard gas; Verdun, set in June 1916, fires phosgene in a paler cloud. Press **M** to pull on your gas mask (a second, both hands): masked, gas burns only 1.5 HP a second, you see through two round eyepieces that mist as you breathe, and you cannot aim down sights, so you fire from the hip. Bots mask up, walk out of clouds and fire gas at tight knots of enemies.
- **Destructible battlefields.** Grenades and artillery crater the ground, breach trench banks, fell trees and knock holes in walls, floors and roofs. Buildings collapse when they lose enough support, and bots reroute around the damage.
- **Furnished village interiors.** Limewashed walls, shutters, lanterns, signs, finished ceilings, exposed joists and distinct rooms give the manor, school, inn, farmhouse and workshops their own character. Dining chairs and tableware add domestic detail. Damage reveals brick and splintered timber; collapsed houses leave irregular low rubble.
- **Village outdoor spaces.** Cobbled courts, gravel workyards, vegetable gardens and an orchard connect the houses. Low destructible furniture, barrel clusters, carts and supply positions break up the approaches while roads and doorways stay open.
- **Wounded, not always dead.** A lethal hit that isn't too heavy (no head shot, anti-tank round or close shell burst) leaves a soldier down and bleeding for 25 seconds instead. Down, you can crawl and fire your pistol, and enemies leave you alone unless you shoot. A comrade who holds **E** beside you drags you while moving and bandages you while still (four seconds, and the bleeding stops while they work); bandaged, you fight on with 30 HP and no reinforcement is spent. Hold **E** while down to give up and redeploy at once; the soldier who downed you still gets the kill. Bots drag exposed comrades back toward their line before bandaging, and come for you too. Once a life you can hold **E** to dress a light wound (under 60 HP) back to 60. One down per life: a second lethal hit kills. A casualty no single comrade can reach is fetched by a stretcher party (one per 12 soldiers a side): two bots walk out, lift them onto a stretcher and carry them back toward their spawn line at a walk, the bleeding stopped. Brought in, the soldier is back in the fight from the aid post with no death and no reinforcement spent; a bearer who falls drops the stretcher.
- **Limited reinforcements at the end.** In the final two minutes, or once either side reaches 240 points, each side's respawns come from a pool of one per soldier. When it runs dry the fallen stay down, and a side with nobody left standing loses on the spot. The HUD shows both pools under the score and warns when yours runs low; once you are out you watch your teammates fight on.
- **Three roles.** Rifleman, Marksman and Support, each with a faction-specific primary and a pistol, plus grenades, smoke, bayonets, callable artillery and rare flame kits.
- **Valour.** Kills, captured ground, defence and rescues fill a bar that lasts the battle. Press **3** to spend it on a trench shotgun, save for a fighter that rakes the line you mark, or hold out for the iron trooper's steel plate and hip-fired machine gun. The enemy sends iron troopers too.
- **Close in.** Kick a man off his firing step, bowl him over with a slide, or take him silently from behind with the knife.
- **Your section.** Up to five named bots follow you. Look at a flag, a gun or a piece of ground and press **4**: they storm it, man it or hold it. They throw smoke when you are pinned, drag you out when you fall, and earn stripes for living. Whoever lives comes with you to the next battle.
- **Bayonet charges, and going over the top.** Sprint forward with a service rifle and the HUD offers **V · BAYONET CHARGE**: a 100-damage lunge you hold until it strikes. Press **Z** to blow your whistle and up to ten nearby riflemen, your squad first, fix bayonets and charge with you toward where you aim, yelling, then return to their squads. Bot squads blow their own whistles in the last stretch of an attack, and a bot caught with an empty rifle may rush a close enemy. As in the war after 1914, a charge into alert rifles and machine guns mostly dies in the open; one that arrives out of smoke, under covering fire or shellfire breaks the defenders for a moment.
- **Rain.** Ypres is fought in the August 1917 downpour by default; untick **Rain** in the briefing (or add `?rain=0`) for the dry dawn. The light goes flat and grey, rain streaks past and splashes round you, and the water in the shell holes and along the trench floors rises over the first seven minutes: scattered pools at the start, the floor awash by the end with only the duckboards above it. Off the boards the mud drags (about 7% slower), the flooded trench floor more (up to 18%) and a full shell hole most (up to 38%), for bots as well as players; footsteps squelch and splash to match, under a steady hiss of rain. Ypres at night stays dry.
- **Tanks.** On Ypres and Spring Offensive (marked **TANKS** on their map cards), tanks are on by default (untick **Tanks** in the briefing or add `?tanks=0` to play without them) and each side fields one tank at a time: a British Mark IV or a German A7V. In the attack on Ypres only the British bring one. Verdun has none, since no tanks fought there; the French Saint-Chamond is modelled for a later map. A bot crews it, making for the nearest flag it doesn't hold and shooting at what it can see; walk up to your own and press **E** to take command, and the bot climbs out. **W**/**S** drive, **A**/**D** steer, the mouse lays the guns, the left button fires the machine guns and the right button the main gun, which bears only within its arc (the Mark IV's sponsons fire to the sides, the A7V's gun forward). Tanks are slow, about 1.3 m/s against a soldier's 4.5, cross ordinary trenches and flatten wire. Bullets never wear one down: they splash its vision slits, blurring the crew's view and spoiling their aim. Grenades on or against the plates, artillery and other tanks' guns do the damage; a badly hurt tank throws a track and fights on as a pillbox, a destroyed one leaves a wreck that stops bullets and its crew bail out. Tanks also ditch in gaps too wide to bridge and now and then stall. A replacement arrives 90 seconds after a tank is lost. `?tank=1` starts you in command of your side's tank.
- **Emplaced machine guns.** Choose Support · Emplacement kit on any map. Press **B** to preview, click to set up, then **E** to mount or dismount. **B** packs your unoccupied gun when you are close to it. The gun keeps its loaded ammunition, reserve and reload progress when you dismount.
- **Trench mortars.** On maps with artillery, choose Support · Trench mortar: a Stokes 3-inch (Britain), Granatenwerfer 16 (Germany) or lightened 58 mm crapouillot (France), carried with a pistol and one grenade. Press **B** to preview and click to set it up, then **E** to kneel at it. The mouse turns the tube within its 90° arc, **W**/**S** wind the range from 40 to 80 m, and the left button drops a bomb every two seconds; seven bombs a life, refilled on respawn. A cyan ring shows where the next bomb will land: it blooms when you turn the tube, change range or fire, and settles back to ±1.5 m when you hold still. Bombs take 2.5 to 4 seconds to land, burst 8 m wide (between a grenade and a shell), hurt both sides and never land on a deployment line. After each one the HUD reads the splash, such as `SHORT 4 m`.
- **Armory.** A weapon reference at [`/armory/`](https://bellummagnum.com/armory/), linked as **Armory** above the map picker: damage by body part (head, chest, stomach, arms, legs), hits and time to kill, rate of fire, muzzle velocity and reloads for each faction's rifle, scoped rifle, pistol and machine gun. The game and reference use the same faction weapon stats in `src/weapon-stats.ts`.
- **Readable combat feedback.** Kill confirmations, a team-colored kill feed, directional hit indicators, a brief view toward the last attack, death reports and damage-based assists. The heading-up HUD minimap turns with your view and shows flag ownership, with distant flags held on its rim.
- **Period factions.** Britain, France and Imperial Germany, with stylized procedural soldier and weapon models.
- **Solo runs locally.** Soldiers, weapons, terrain and most audio are generated in code; a few landmark buildings are contributed models.

</details>

## Maps

| Map | Size | Objective |
| --- | --- | --- |
| Training grounds | Basic training, timed course, free practice | A seven-minute first run with a sergeant, then ten stations covering movement, weapons, gas, artillery, destruction, tanks and squad combat |
| Ypres | 50v50 | Frezenberg, August 1917. Britain attacks across no man's land: the German front trench, the pillboxes behind it, then Frezenberg ridge. Also plays as seven-flag domination and capture the flag with three flags a side |
| Ypres at night | 50v50 | Ypres after dark. You see about 15 m. Call flares from the tactical map (**F** switches it) to light the field; lamps mark the trenches and white tape the lanes through the wire. Also plays as capture the flag |
| Verdun sector | 50v50 | Fleury and Thiaumont, June 1916. Germany attacks through shell-stripped woods, craters and communication trenches in three phases. Also plays as seven-flag domination and capture the flag with three flags a side |
| Spring Offensive | 64v64 | 21 March 1918. Germany attacks out of the fog: take the British forward zone, then the battle zone, against the clock. Tanks on by default. Also plays as nine-flag domination and capture the flag |
| Village front | 50v50 | Nimy, Mons, 23 August 1914. Germany attacks over the canal bridges, through the town and on to the Mons rear. Also plays as nine-flag domination and capture the flag |
| Railhead | 6v6 | A walled railway goods yard at Bapaume, March 1918, 44 m across: two sidings of wagons and a shell dump. Five flags in constant close-quarters contact; you come back at whichever corner of your end is furthest from the enemy, or capture the flag with three flags a side. No artillery |
| Sawmill Valley | 8v8 | Capture the flag only, in a Vosges valley in 1915: one flag in each blockhouse, a ruined sawmill and its bridge in the middle, a hide on each ridge, a sunken lane along the foot of each, a patrol car with a pedestal machine gun at each shed. First to three captures. No artillery |
| Fort Vaux | 6v6 | France and Imperial Germany fight through vaulted galleries and the open-air Sunken Yard for five flags. Riflemen carry carbines: shorter, and quicker between shots. **Q** opens the floor plan. No artillery |
| Zeppelin | 6v6 | Aboard a German airship adrift above the clouds at dusk: French boarders hold the stern, the crew the bow. Three lanes run its length one above another, the keel, a gallery through the gas cells and the walk along the top, and meet at both engine stations and the bomb bay. Carbines, as in Fort Vaux. **Q** opens the floor plan. No artillery |

On the combat flag maps, each flag you hold uncontested earns a point every three seconds. The first team to 300 wins (600 on maps with seven or more flags); otherwise the higher score after eight minutes does. The last two minutes are a final phase, which starts early if either team reaches four fifths of that score; a shortened `?duration=` match uses its last quarter instead. From then on each respawn spends one from a team pool of one per soldier, so 50 on the 50v50 maps and 6 in Fort Vaux and the Zeppelin. At zero that team's dead stay dead, and a team with no one standing and nothing left loses at once. Redeploy is unavailable once your team's pool is empty. Training is unaffected.

Ypres, Ypres at night and Verdun sector also offer **capture the flag** (choose it in the briefing, or `?mode=ctf`). Each side has three flag pickup points in its own lines (A–C for Blue, D–F for Red) and one drop point in its support trench. Take an enemy flag by touching its stand and carry it home: the carrier holds it high in both hands and cannot fire, throw or sprint, but can mantle. The flag drops where its carrier dies; touch your own dropped flag to return it, or it goes home after 20 seconds, and a teammate can pick up a dropped enemy flag. Each capture scores one and empties that pickup point for 30 seconds. First to five captures wins, otherwise the higher score after eight minutes; a tie at full time goes to sudden death for up to two minutes. See [GAME_GUIDE.md](docs/GAME_GUIDE.md#capture-the-flag).

## Training grounds

Open `?map=training`, or **New here? Basic training** on the home page. **Basic training** takes about seven minutes in one unbroken run: Sergeant Hobbs walks the camp with you, shows each move and beckons you after him. You slide, climb and crawl, shoot pop-up figures and a thirty-second mad minute, throw a grenade, charge with your section, call the guns down on a house, bandage a wounded man, and go over the top to take a flag. The keys to press stand at the bottom of the screen and light up as you press them, a mistake gets a word about that mistake, and the battle HUD appears a piece at a time. A report card at the end picks your kit and posts you to a first battle. The **timed course** of ten stations and **free practice** are the other two choices at the camp. [Training grounds](docs/TRAINING_GROUNDS.md) has the details.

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
| Preview or pack an emplacement | B |
| Tactical map and artillery (F on the map switches to gas shells, or flares at night) | Q |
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

The home page opens on the Spring Offensive, or the battlefield you fought last. Add `play=1` to go straight into the battle an address names (`?map=verdun&play=1`); without it the website opens with that battlefield picked. Use `?map=zeppelin`, `trenches`, `night-raid`, `verdun`, `village`, `spring-offensive`, `gallipoli`, `sawmill`, `railhead` or `training` to open another map directly. `mode=ctf` plays capture the flag on Ypres, Ypres at night, Verdun sector or Railhead (domination is the default), `mode=domination` plays Gallipoli or Spring Offensive as domination instead of attack and defend, `view=first` or `third` sets the camera, `bots=0` disables bots, `difficulty=recruit` (or `regular`, `veteran`) sets bot difficulty, `quality=low` (or `medium`, `high`, `auto`) sets graphics quality and `duration=30` shortens the match to thirty seconds, and `zerohour=0` starts attack and defend without its opening bombardment and creeping barrage. `factions=anzac,ottoman` (or `factions=gallipoli`) puts other armies on any map, blue first then red, to try their kit on familiar ground.

The private Fort Vaux co-op prototype has a separate local test setup. See [COOP_TEST.md](docs/COOP_TEST.md).

## Continuous integration and publishing

GitHub Actions runs one pipeline as two workflows: [PR checks](https://github.com/cmorterud/bellum-magnum/actions/workflows/ci.yml) on pull requests and [Production deploy](https://github.com/cmorterud/bellum-magnum/actions/workflows/production.yml) on pushes to `main` (see [CI_PIPELINE.md](docs/CI_PIPELINE.md)). The type-checked build runs in parallel with three game-test shards. On main, headless Chrome jobs start as soon as that build is ready, one or two maps per job, balanced by measured time. PRs skip them to save runner time unless labelled `render-maps`. Each saves an intact overview, a battle overview, first-person and third-person screenshots, plus browser errors and gameplay diagnostics. Find the `render-<group>` artifacts on each run, with a `render-<map>` folder per map; screenshots are retained for 14 days. Software rendering provides visual evidence, not a hardware FPS benchmark.

The render jobs verify the loadouts offered by each briefing. Railhead also opens the built Armory and checks its displayed weapon stats against the gameplay profiles. Training exercises the emplacement controls through deployment and packing. Map and model PRs labelled `visual-comparison` get downloadable side-by-side images from the target branch and proposed merge. The separate **Battlefield audits** workflow runs nightly or on demand and saves seeded AI, map and CPU performance reports. See [RENDER_REVIEW.md](docs/RENDER_REVIEW.md) for artifacts and local commands.

The README's GIFs are rendered, not recorded: the **README media** workflow (run it from the Actions tab, and it runs on each published release) films every set piece in [tools/readme-set-pieces.mjs](tools/readme-set-pieces.mjs) and re-renders the map picker's card pictures from a fresh build, then opens a pull request with the ones that changed. Locally, `npm run build -- --base /sector-control/` then `npm run media` (or `npm run media -- collapse`) writes them to `docs/media`. See [RENDER_REVIEW.md](docs/RENDER_REVIEW.md#readme-media).

A main push deploys to Cloudflare (site and co-op Worker in one deploy, at bellummagnum.com) only after tests, build and every map's browser check pass. Browser errors, missing assets, WebGL initialization failures and failure to progress through gameplay fail the rendered check. The same run then plays the live site solo and in co-op and stamps a `vYYYY.MM.DD.N` release. PRs run the build, the tests and a fast version of every map's browser check, and deploy nothing. See [RENDER_REVIEW.md](docs/RENDER_REVIEW.md) and [CI_PIPELINE.md](docs/CI_PIPELINE.md).

The game publishes at **https://bellummagnum.com/**, served by the Cloudflare Worker; the old `https://codymorterud.com/sector-control/` address forwards there from the `cmorterud.github.io` repository. No personal token or repository secret is needed. The publish job runs only for `main`, keeps the generated `pages-content` branch and deploys the complete site. For a fork, select **GitHub Actions** in **Settings → Pages** and change `PAGES_SITE_URL` in `ci.yml` to that fork's Pages URL.

The workflow builds with `/sector-control/` as Vite's production base (`/sector-control/pr-preview/pr-<number>/` for PR checks), including map previews, voice clips and landmark models. Render checks serve the same base used by the eventual deployment. Ordinary local builds retain `/` for root hosting.

## How it is built

TypeScript, [PlayCanvas](https://playcanvas.com/) for rendering, Ammo for collision queries, Vite and Vitest. There is no UI framework; menus and the HUD are plain HTML and CSS.

- `src/simulation.ts` runs the game on plain serializable state at 30 ticks a second; online rooms and solo battles (in their worker) step it by half ticks, so players, rounds and grenades move 60 times a second. It has no dependency on PlayCanvas or the DOM, so whole matches run headless in tests.
- `src/map.ts` and the per-map files define geometry, objectives and navigation.
- `src/rendering.ts` adapts simulation state to PlayCanvas and builds the procedural models.
- `src/main.ts` owns input, menus, audio and the frame loop.
- `tools/` holds simulation audits and performance diagnostics.

## Documentation

The `docs/` folder holds the project's working notes. They were written during development, largely as logs for AI coding sessions, and are kept for reference rather than polished for readers.

- [GAME_GUIDE.md](docs/GAME_GUIDE.md): detailed mechanics, maps and development scenarios.
- [SPEC.md](docs/SPEC.md): gameplay rules and constants.
- [IMPLEMENTATION.md](docs/IMPLEMENTATION.md): implementation notes by feature.
- [HANDOFF.md](docs/HANDOFF.md): chronological development log and current state.
- [PLAYTEST_REVIEW.md](docs/PLAYTEST_REVIEW.md) and [PLAYTEST_FEEDBACK.md](docs/PLAYTEST_FEEDBACK.md): playtest evidence and feedback.
- [VILLAGE_DETAIL_PASS.md](docs/VILLAGE_DETAIL_PASS.md): architectural detail pass and validation notes.
- [VILLAGE_OUTDOOR_PASS.md](docs/VILLAGE_OUTDOOR_PASS.md): outdoor routes, courtyards, planting and destructible cover.
- [VILLAGE_IMMERSION_FOLLOWUP.md](docs/VILLAGE_IMMERSION_FOLLOWUP.md): facade materials, rooflines, close inspection views and additional roadside cover.
- [TRENCH_REFRESH.md](docs/TRENCH_REFRESH.md): the Trench front (now Ypres) immersion pass, its out-of-bounds rule, numbers and lessons.
- [COMBAT_FEEDBACK.md](docs/COMBAT_FEEDBACK.md): hit directions, death reports, the brief killer view, map markers and assist rules.
- [HOUSE_KIT.md](docs/HOUSE_KIT.md): approved design for reusable one-, two- and three-story destructible buildings, with floor plans.
- [AI_PROPOSAL.md](docs/AI_PROPOSAL.md): squad-based, building-aware bot AI: the proposal, what was built and the before-and-after audit.
- [VISUALS_PROPOSAL.md](docs/VISUALS_PROPOSAL.md): visual improvements in six phases; phase 1 (light, sky, color and quality levels) is built, with its frame-rate results.

## Status

This is a prototype. Tests cover the simulation extensively, but rendered performance has not been profiled across browsers or hardware, and balance is still being tuned.

## License

[GPL-3.0](LICENSE). The synthesized co-op call clips in `public/audio/voices/` and the contributed landmark models in `public/models/` are covered by the same license.

---

Made by [Cody Morterud](https://codymorterud.com/).
