# Training grounds

Open `?map=training` from the map selector or the published game URL. This is a separate field-training camp with no match time limit and no random artillery. It uses the real weapons, projectiles, AI, collision, damage, terrain deformation and building-collapse systems. The briefing offers four ways to use it: **Basic training** (picked for you, alone or with a friend), the **shoot house** against the clock, the **ten exercises**, and **free practice**.

## Basic training

One unbroken run of about eight minutes, led by Sergeant Hobbs. He walks the camp with the recruit, shows each move before he asks for it, waits at the far end and beckons. No clock runs and the game never restarts between parts.

![Six parts of Basic training: the wall, the rifle range, the bayonet charge, the guns, a wounded man and the last assault](media/basic-training.jpg)

| Part | What the recruit does |
| --- | --- |
| Obstacle course | Look, walk, sprint and slide under a beam, climb a wall, crawl under wire |
| Rifle range | Aim, drop three pop-up figures at 15, 25 and 35 m, reload, then a thirty-second mad minute with a grade; take the Lewis gun off the bench and drop three more in short bursts |
| Grenade bay | Land one grenade among three figures, then throw smoke far enough out to hide behind |
| Bayonet lane | Charge a row of sacks with the whole section on the whistle |
| The guns | Raise the field glasses, put the circle on a house, click, and watch it come down |
| Man down | Run to a wounded man on the road and bandage him, then dress your own wound |
| The tank | Climb into the Mark IV, drive it to the firing bay, hit the sandbags with the side gun and climb out |
| Over the top | Mask on for a gas alarm, wait out the bombardment to zero hour, climb out with the section and take the flag from live enemies |

- **The prompt** stands where the controls strip was: one short line from the sergeant, the player's own keys as keycaps that light when pressed, and a bar where a step has progress.
- **Coaching** answers the actual mistake: a shot from the hip, wide left, over his head, a grenade 8 m short, a stab at the air.
- **Nobody gets stuck.** After ten seconds a plainer hint appears; after 25 seconds Enter moves on. A recruit who falls in the assault comes back in the jump-off trench.
- **The HUD arrives as it is taught**: ammunition at the range, the minimap at the guns, health with the wounded man, the flag strip in the assault.
- **The report card** gives the mad-minute grade, accuracy, grenades used, assault time and falls, picks a kit, and opens a first battle at Railhead against Recruit bots. Finishing marks this browser as trained.

`src/basic-beats.ts` is the script (each step's line, keys, demonstration and test for done), with the range in `src/basic-range.ts` and the tank in `src/basic-tank.ts`, `src/basic-training.ts` runs it, moves the sergeant, the section and the figures, and never touches the page, `src/basic-training-view.ts` draws the prompt and hands over the HUD, and `src/basic-report.ts` writes the report card. To add a step, add a beat. `sectorRenderReview.basicTraining("charge", 120)` opens any step in a render review, that many ticks in; `"report"` opens the report card. `src/basic-training.test.ts` plays the whole course with real commands and skips through it end to end.

### With a friend

**Train with a friend** on the Training Grounds' menu opens a squad's lobby at the camp, with a link to send. Two to four recruits then go through the same course together. The squad stays off the public list.

- **Everybody does every step.** Each has his own keys, hints, figures and marks; whoever is through first reads "Wait for" and his friend's name. The next step opens when all are through. Enter moves on only the one who pressed it.
- **Some jobs are shared**: calling the guns, bandaging the wounded man, the tank (one drives, the others go along on foot) and the last assault.
- **Friends come and go.** One who joins late is stood beside the others at the step they are on; the course goes on without one who leaves.
- **At the end** both see how each recruit did, and the leader takes the squad to any battle from the lobby.

The room runs the course (`RoomDrill`, `src/coop/drill.ts`), with the same `BasicTraining` and its `Recruit`s (`src/basic-recruit.ts`). Each page gets its part in `Snapshot.drill` and reads it through `SquadCourse` (`src/coop/drill-view.ts`). `src/coop/drill.test.ts` takes two scripted recruits (`src/coop/drill-pilot.ts`) through all of it in a room, on a quick and a slow connection.

## The shoot house

A mock-up of a German strongpoint that the depot's pioneers knocked together from planks and painted canvas: one short run, room to room, to be done again and again for a better time. A good run takes under a minute.

![The shoot house: the tower and its rope, the sap, the farmyard, the farmhouse, the loft and the dash to the bell](media/shoot-house.jpg)

You start on a tower with a trench broom and three bombs. Walking off the edge takes the rope and starts the clock. Then come eight positions, each of which raises its figures as you reach it, with a shout:

| Position | What happens |
| --- | --- |
| 1 The sap | Along a trench with a traverse, figures over both lips |
| 2 Farmyard | Up the ramp between painted walls |
| 3 Gun pit | A machine-gun crew behind sacks: bomb it |
| 4 Farmhouse | Two rooms and a stretcher bearer |
| 5 The loft | Up the stairs, shooting down |
| 6 Sunken lane | A drop, then a slide under the boards |
| 7 Dugout | The dark last room |
| 8 The dash | A sprint to the bell |

- **The time** runs from the rope to the bell, plus 2 seconds for each grey figure left standing and 5 for each stretcher bearer hit. Gold is 45 seconds, silver 60, bronze 90.
- **The card at the end** shows what the time is made of, the splits against your best run, the medal, a difficulty that suits you, your best five on this device and the shared leaderboard. Enter runs it again, and during a run Enter starts again from the tower.
- **A gold run** earns the crossed rifles badge.

`src/shoot-house-map.ts` is the plan (walls, figures, positions), `src/shoot-house.ts` the rules and the director, with no page or drawing in it, `src/shoot-house-look.ts` and `src/figure-art.ts` how it looks, `src/shoot-house-view.ts` the clock and `src/shoot-house-page.ts` the sounds and the card. `src/shoot-house.test.ts` runs it with a scripted player from rope to bell. After a change to the plan, raise `trainingCourseRevision` in `src/training-leaderboard.ts` so that old times leave the board. `sectorRenderReview.shootHouse(4, 30)` opens any position in a render review, that many ticks in.

## The camp

The buildings, stores and planting are models only: nothing there is solid but the map's own boxes. `src/camp-life.ts` lays out the buildings and the men, `src/camp-grounds.ts` the stores, stones and trees, `src/camp-buildings.ts`, `src/camp-stores.ts` and `src/camp-signs.ts` draw them with `src/joinery.ts` (boards, beams, cloth and lettering), and `src/render/training-kit.ts` puts it all in the battlefield. The whole kit is fetched only when somebody opens the camp. `src/training-camp.test.ts` keeps it clear of the lessons and the roads.

## The ten stations

**Ten exercises** runs all ten in order, with no clock; the Training menu opens any one of them.

| Station | Required actions |
| --- | --- |
| Movement & cover | Walk and sprint into marked checkpoints, crouch and stand, hop in the jump lane, mantle the brick wall, switch camera views and fire from a real trench firing step |
| Weapon range | Rifle hit, reload, scoped hit, machine-gun hit, pistol hit, close-range flame damage, AR-01 hit, and emplacement setup, firing, reload and packing |
| Grenades & smoke | Place a grenade explosion near the target group and let smoke bloom |
| Bayonet lane | Land a normal thrust and a sprinting charge (press melee when the HUD shows **V · BAYONET CHARGE**); the lesson also points to the whistle that takes a squad over the top |
| Fire support | Find the stated grid coordinate on the tactical map, call artillery there, and observe the impact |
| Demolition yard | Breach the two-story house, fell the marked pine and cut a crater; continue destroying supports to experiment with full collapse |
| Gas drill | Select Gas Shells on the tactical map, fire on the highlighted sector, seal your gas mask, enter the cloud and use a health pack at the aid post |
| Tank handling | Board the Mark IV, steer through the marked gate to the firing bay, hit the target with the side-mounted cannon, and climb out |
| Squad exercise | Observe real suppression/cover reactions and defeat two enemies alongside friendly bots |
| Final exercise | Screen the approach with smoke or shell flag C, advance with your squad, clear defenders, and secure the flag |

The British recruit depot has a training sergeant at the muster yard. The signed camp road separates the weapon range from the grenade bay, follows the rear of the ranges, and links the fire-support lanes to the gas, tank, squad, and final exercises. The rifle range and grenade bay face into their own earth banks.

The course starts at Movement & cover. A gold circle marks the current ground checkpoint, and a label points out the target, equipment or obstacle. The top-left panel shows the station, its progress and the direction and distance to the marker. The lower-center prompt names the current action and uses the player's bindings. The fire-support lesson gives a grid reference for the player to locate. The other tactical-map drills highlight their target sectors. The weapon range issues each kit when its drill comes up.

When a station is complete, the marker moves to the camp road. Follow the bends or reach the next entrance directly to start the exercise. The movement station marks the trench ramp on the way out. Escape opens direct station selection, service rifle/marksman/support kits, faction equipment, Free practice, resupply and replay. Free practice lets players bring a chosen kit and use any numbered board to move between stations. Replay clears the selected station's progress and restores the authored terrain and structures. Course progress lasts for the current page session. Restarting a partially finished Gas drill begins with a fresh strike.

The final exercise gives capture credit once the defenders are clear, your team owns flag C, and you have entered its zone during the exercise. If allies took the flag first, enter the secured zone to finish. Guided mode then opens a debrief with options to choose a battlefield, replay the final exercise, or enter Free Practice.

Flame kits sit beside the supply tables and use the ordinary interact/pickup mechanic. Resupply restores primary and pistol ammunition, grenades, smoke, health and the player's artillery charge. Training does not alter weapon damage, handling, projectile speed or explosive power. Guided fire support and demolition recharge once the barrage ends. Guided grenade and smoke practice restocks exhausted throws once they land.

Range opponents stay passive; one target moves using ordinary movement. The last two exercises run normal bot decision-making with friendly and enemy soldiers. Defeated targets return for repeat practice; final defenders stay defeated so the player can secure the objective. Player deaths use the ordinary death/respawn lifecycle with a shorter training delay and return to the selected checkpoint and equipment. Inactive actors remain disabled.

`TrainingSession` owns scenario setup and completion recognition outside the normal match rules. A scenario command callback supplies passive/moving targets or delegates to the real `botCommand`; ordinary matches have no override. Completion consumes real simulation events and state, including projectile impacts, reloads, stance changes, smoke, melee hits, artillery and structural changes. Idle time does not pass a lesson.

The CI render matrix includes the camp. Overview views show its layout, and the ground views start the weapon exercise with real targets. Regression tests exercise all ten stations with actual simulation commands, explosions and AI, including negative cases for missed shots, firing flame into empty space and being absent from the captured flag. The hosted browser also sends normal keyboard/mouse events to check movement, crouch, view switching, aim/fire/reload, the tactical map, gas exposure and first aid, the transition to the tank yard, grid targeting, faction equipment and station selection. Software-rendered screenshots are visual evidence, not a hardware performance benchmark.

## First-player playtest

Use three people who have never played Sector Control. Start each on the same revision of the game's home page with a desktop keyboard and mouse. Give one instruction: **“Finish training, enter a live battle, and take an objective.”** Let the player choose their route and battlefield. Record which mode they enter: some modes have an elimination objective.

For each session, record the build SHA, first station where the player stalls, what they tried, and whether they recovered unaided. Record whether they reached the debrief, entered a live battle, could explain its first objective in their own words, and contributed to it. If they stop early, record the last action and elapsed time. Ask what they expected to happen before offering help; mark subsequent progress as assisted.

| Session | First stall and elapsed time | Recovery or hint | Debrief reached | Live map and mode | Player's description of objective | Outcome |
| --- | --- | --- | --- | --- | --- | --- |
| 1 | | | | | | |
| 2 | | | | | | |
| 3 | | | | | | |

Fix the earliest obstacle shared by two players, then repeat that section with a fresh player. Keep identifying details out of shared notes.
