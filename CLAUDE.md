# Bellum Magnum: working rules

A First World War shooter in the browser (TypeScript, PlayCanvas) with co-op and public battles on a Cloudflare Worker. [ARCHITECTURE.md](ARCHITECTURE.md) says where code goes and why, [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) every mechanic in plain English, [docs/GAME_GUIDE.md](docs/GAME_GUIDE.md) how the game plays, [docs/CI_PIPELINE.md](docs/CI_PIPELINE.md) how changes ship. This file holds the owner's standing decisions and the traps that have broken production. When the owner decides something that outlives one change, add it here.

## Design decisions

- No battle royale: no shrinking zones or storms.
- No computer-generated voices. Calls are wordless (a grunt, a whistle).
- The nearest danger is the clearest sound (`src/sound-focus.ts`). Bolts, reloads and struck metal are clacks, never clean notes: they sounded like a xylophone.
- No birds, seen or heard. Aircraft and rats stay.
- Mustard gas is only an alternate artillery strike, with the same salvo as high explosive.
- Blue is the player's own side and red the enemy, whichever army. Colours come from `src/team-colors.ts`.
- Every mode uses the whole map, at the same size and depth. Domination and capture-the-flag flags spread across the full depth.
- Attack/defend: every flag of a phase must fall before the next phase opens. On Spring Offensive and Mons each lane advances on its own instead (`src/offensive-lanes.ts`), so those two are not "two waves shooting at each other"; Verdun keeps that fight.
- Spring Offensive is a long field with its flags well apart, since the old one felt "too boxed in", and its attackers start in their rearmost trench (`src/maps/spring-offensive/layout.ts`). Its attack has a machine-gun car a side; no other big map gets one (`src/gun-cars.ts`; Cody, 2026-12-30).
- Spring Offensive's south lane has a different job at each flag in place of standing in the ring (`src/flag-jobs.ts`; Cody, 2026-12-30): clear the road, bring up the tank, blow up the railway gun. Bots must be able to finish every job, and a player must be able to learn it by watching them.
- Ypres has a bent front (`src/ypres-bend.ts`): a German nose, a British nose, and the mine's crater between them as the first flag. It took the straight front's place because that was "two trenches facing each other". Only Lights Out keeps the straight ground. The field is long, 336 m, with 40 m more shelled ground behind each side's lines than it had (`src/ypres-layout.ts`; Cody, 2026-12-30).
- Hold the Line is switched off for players but kept in the game: `holdOffered` in `src/hold-offered.ts`. Keep its tests passing, and don't list it in menus or docs for players.
- Every battle takes 8 to 10 minutes, in every mode and on every map (Cody, 2027-01-01; they took 4 to 21): `src/battle-length.ts`, and each attack's own `clock`. A shorter clock helps the defence, so help the attack by where each side comes back, the size of the defence's line (`stand`) and how fast a flag falls (`captureTicks`), and count who wins with bots.
- Everyone comes back 5 seconds after falling: both sides, bots too, on every map and in every mode (`redeployTicks`). Balance an attack with where each side comes back, then the attacker's men and time, never with a longer wait.
- After a death the killcam shows the last two seconds from behind the killer, inside those 5 seconds (`src/killcam.ts`; Cody, 2027-01-01). A click ends it and a setting turns it off. It is made from what the page was already shown, so nothing is sent for it, and it never shows where the killer went after.
- Each big map has one great moment that a soldier brings about (`src/moments.ts`), after the falling skyscraper in Siege of Shanghai: large, seen by everybody, and it changes how the map plays. Railhead is the first small map with one (Cody, 2027-01-01): its two powder vans.
- Co-op squads get things nobody else can have, since only bots lose by them: optional jobs with something to win, something to lose, and a way home (`src/squad-job.ts`). Never in public battles or split squads.
- The shared front (`src/shared-front.ts`; Cody, 2027-01-02): every win by anybody moves one line on the website's map, which starts again each week. It never changes how a battle plays, losing costs nothing, and nobody signs in. Only behind `?front` for now (`frontForEverybody`; Cody, 2027-01-02), so that it can be tried on the live site first.
- The match intro keeps its length and shows every objective.
- One score streak (Cody, 2026-12-29): a full bar buys a turn at the gun of an aeroplane over the battle, as in Eye in the Sky, against a clock, and a prompt says so (`src/gunner-turn.ts`). No other rewards for score. Artillery is not earned.
- Each side can call artillery once a minute, with one strike in the air at a time.
- Artillery opens the way for infantry: it pins and wounds more than it kills. Calling is one circle and one click, every shell lands inside the circle shown, and the first shell is the warning. No test shots and no other shell types than shells, smoke and gas.
- Capture-the-flag carriers hold the flag in both hands: no weapon and no tank. They may ride home in the patrol car.
- In the cavalry charge the horse is a weapon: any part of him that touches an enemy kills. The sabre only reaches further.
- In somebody's first three solo battles, on Railhead and Spring Offensive at Easy, the enemy reacts slower and misses more (`src/green-enemy.ts`; Cody, 2026-12-29 and 31). On Railhead nothing stands across the straight way from a side's start to its first flag. On every map bots call no gas in the first three minutes of those battles, and he is told of his mask before gas reaches him (2026-12-31).
- Class mastery (Cody, 2026-12-30): classes have choices that swap one thing for another, earned by the class's own work, never by score, and one carried at a time (`src/class-mastery.ts`). None may be simply better: play it against the standard kit with bots before it ships. Bots, missions and training keep the standard kit. No choice or class is about smoke grenades (Cody, 2026-12-31): everybody carries one.
- Gun fittings (Cody, 2027-01-01) are weapon progression without a login: a sling, a bigger magazine or a magnifying sight, earned by kills with a type of gun (`src/gun-fittings.ts`). The rules of class mastery hold: each swaps one thing for another, one at a time, and bots, missions and training have the plain guns. A new one is played against the plain gun first (`npm run kit-balance -- --pick boltAction:sling`).
- Every kit has three slots (Cody, 2026-12-31): a main weapon, a pistol for those whose main weapon is slow, heavy or not in hand, and one piece of equipment of its own (`src/soldier-classes.ts`). Everybody has two grenades and one smoke. A player must be able to tell what his class can do, in the menu and in battle (`src/class-ability.ts`, `src/app/class-view.ts`).
- The spy (`src/spy.ts`; Cody, 2026-12-31) takes his coat from a fallen enemy and shows no blue to them, so blue never lies and a player can catch him by it. Bots are fooled from afar and grow suspicious close by, with a mark he can see. Two spies a side at most; no flags in the coat. A bot plays one now and then on a side where no player does, never on Railhead (`src/bot-spy.ts`; Cody, 2026-12-31), and must give a player a fair way to know him: the news as he puts the coat on, an enemy's footsteps, no blue, only walking, and two seconds behind a player before the knife. Anything new that lets a bot pick a man out as an enemy must leave out one with a `coat`.
- Barbed wire slows and cuts whoever crosses the enemy's, but never kills or stops him. Engineers cut gaps their whole side uses, and build sandbags and wire from a few supplies a life, with a limit a side, so a map is never walled up (`src/engineer-works.ts`; Cody, 2026-12-30). They put broken sandbag walls back where they stood (`src/repair.ts`; Cody, 2026-12-31), in place of fixed positions to fortify; bot engineers do so too, at quiet flags their side holds. A machine gun post comes next; no aid post and no mortar. Bots build nothing on Railhead.
- Assault carries a semi-automatic rifle that needs three hits to the chest (Cody, 2026-12-29); the trench gun in its place is his mastery choice, and the Medic's is a bandage bag to put down (`src/bandage-bag.ts`; Cody, 2026-12-31). Rifleman stays the class a player starts with. No bot carries that rifle, one bot in twenty has a light machine gun, and fallen bots drop a trench club but never an MP 18 or a trench gun (Cody, 2026-12-31): such guns were rare in the real war. Players keep every gun.
- A player's bolt-action rifle kills with one hit to the chest; a bot's needs two (`botDamage` in `src/weapon-stats.ts`; Cody, 2026-12-29). A player's scoped rifle also kills with one hit to the stomach, so that the sniper stands out; a bot's needs two there.
- All infantry-carried weapons share one muzzle velocity, 600 m/s (Cody, 2026-12-31: "bullets also need to be made faster"); pistols are slower.
- In the sights a rifle dips while its bolt is worked (`boltDip` in `src/view-kick.ts`; Cody, 2027-01-01): the hand covered two fifths of the screen just as a player looked for his shot. A straight bolt swings higher, so that rifle dips deeper.
- What is under the player's sights on his screen is what his shot meets, alone as online: the picture is always a little behind the battle (`src/lag-compensation.ts`).
- Fun and immersion come before strict history. Don't tune bot matches to exact parity; avoid lopsided results.
- Every soldier wears a trench cloak, cut and dyed for his army (`src/cloak-look.ts`). It takes the place of his pack.
- Each class is told apart by his dress from across a field (Cody, 2026-12-30): a cut and colour of cloak, a tunic front and one big shape of his own (`src/class-dress.ts`, `src/class-kit-look.ts`), the rifleman in his army's plain one. Sleeves, trousers, armband and cloak patch stay the army's and the side's, and the patch must stay plain to see.
- Soldiers walk, run, stop and turn from recordings of real people (`src/render/recorded-motion.ts`), which Cody chose over the drawn movement on film. Only add recordings whose licence allows a public game and a public repository, and credit them in the README.
- Lettering looks like memorial capitals, not military stencils.
- The Training Grounds' time trial is the shoot house: a short run, room to room past pop-up figures, after the first level of Call of Duty 4 but never a ship. The ten exercises have no clock.
- Every battle starts in the lithograph poster look (Cody, 2026-12-31), since it shows more of the models made in Blender (`startingLook` in `src/look-choice.ts`). It is printed from each map's own inks at half strength (full looked "deep fried"). The inked comic look (`src/engine/render/comic-look.ts`), which was the start for two days before, stays in the game, one setting away: never delete either. [docs/ART_STYLE.md](docs/ART_STYLE.md) says how, and what a new map or model needs.
- Models are made in Blender, by scripts that make the same file every time (`art/`; Cody, 2026-12-31), and go to players a group at a time once speed and loading are checked: guns and hands first, then trenches, props and shelled trees, then vehicles, field guns and aeroplanes, then what stands past the edge of the maps (`forEverybody` in `src/model-files.ts`). The shape made in code stays for when a model can't be had. The ground stays in code, since every blast digs it.
- Solo comes first on the website, since it plays best and is always full; online play stays, but people are pointed to it only while others really are playing (`company` in `src/site/online.ts`; December 2026, easy to change once online play is busy). Friends are the way in: **Invite a friend** on the results and in the lobby (`src/friend-invite.ts`; Cody, 2026-12-30).
- Our own limit on battles at once is only the most the lobby can hold (1,000). Cloudflare's allowance and spending limits hold the cost down, and players are told plainly when online play is refused.
- Online battles run on a Cloudflare Container each (Cody, 2026-12-29), with our own limits on servers and hours, since Cloudflare's spending limits leave containers out. Whatever goes wrong with one, the live Worker takes the battle ([docs/BATTLE_SERVERS.md](docs/BATTLE_SERVERS.md)).
- Phones are offered Railhead, Zeppelin, Fort Vaux, St Eloi Craters, Sawmill Valley, Gallipoli and the small Verdun (`phoneMaps` in `src/phone-visit.ts`; Cody, 2026-12-29 to 2027-01-01), below the word that the game is made for a computer. Each starts at its smallest size with easy bots, and side, class, mode, bots and size can be changed as on a computer (`src/phone/settings.ts`; Cody, 2026-12-30), but never to a battle that takes more memory than Sawmill Valley at its smallest (`phoneSizes`); Gallipoli is level with it at 16 a side only and the small Verdun at 8 only, and Verdun, Ypres, Mons and Spring Offensive are far over. A weak phone is offered only the lighter four, without Sawmill Valley and Gallipoli (`phoneMapsFor`; Cody, 2027-01-01). They also get two missions alone, Burn the Airship and Dawn Patrol (`phoneMissions`; Cody, 2026-12-30): Lights Out and Eye in the Sky take too much memory, and The Last Charge is close to it.
- The small Verdun, `souville` (`src/souville-map.ts`; Cody, 2026-12-31), is the west of Verdun cut out for phones (`src/map-cut.ts`), the same ground to the centimetre, so change the ground in Verdun and never here. Every phone that gets the heavier battles is offered it (Cody, 2027-01-01), and no computer is: no menu there lists it.
- On a phone the lower right corner, where the thumb rests, stays clear glass for aiming; the buttons stand round it on the far side, and no thumb reaches past one to aim (Cody, 2026-12-30). The screen was "too crowded" (Cody, 2026-12-31): Use, Reload and Jump show only while they do something, and new lines and figures stay off it unless he needs them in a fight. **Auto move** is there for every phone player, starts off, and is plain to see when on.
- Freezes and hitches are the worst thing for the game. No long job runs on the page or in one server tick: slice it (`src/engine/sliced-work.ts`) or move it to a worker.

## Code rules

- Bots and shared code never compare a battlefield's id; ask `mapTraits(map)`. `npm run check:map-ids`.
- Layers import downwards only. `npm run check:deps`; never regenerate its baseline to let a new cycle in.
- New work goes into the system it belongs to, not into `src/main.ts`, the `Renderer` class or the `Game` class. The page is `src/app/`, one concern a file (ARCHITECTURE.md). `npm run check:file-size` stops files growing past their limit: move a part out before raising a number.
- Anything that changes what co-op clients and the room must agree on (the wire or the movement rules) bumps `coopProtocol` in `src/coop/protocol.ts`. If another PR took the number first, take the next one when you merge.
- Players step 60 times a second and bots 30. Never test `x === g.tick` for something a player does; his shot can fall on the half tick. New `Soldier`, `Command` or `Box` fields go in `src/sim/soldier-shape.ts`, `idle()` and `src/box-shape.ts`.
- Anything stored in the browser goes through `src/save-store.ts`, and [the privacy page](privacy/index.html) must stay true.
- This repository is public. What players' browsers report never goes into a workflow's log, summary or artifact (Cody, 2026-12-30); only **Error alerts** posts short error texts.
- A player's address is never stored or logged, only a code made from it with a secret key (`worker/player-codes.ts`; Cody, 2026-12-30), and the code is deleted when its limit or ban ends.
- Every blast digs the ground, so nothing may assume the ground stays where the map put it.
- Every map has a limit on what a frame may draw (`tools/draw-budget.json`), checked on every PR. Something new that goes over is made cheaper before it merges; raise a limit only with a reason, in the same PR ([docs/CI_PIPELINE.md](docs/CI_PIPELINE.md#drawing-budget)).
- The download limits (`tools/bundle-budget-plugin.ts`) are waits a visitor would notice, with room for ordinary changes (Cody, 2026-12-30). Never raise one to fit a build: fetch the new code when it is needed.

## Before you push

| Change | Run |
| --- | --- |
| Anything | `npm run build`, `npx biome ci .`, `npm run check:deps`, and the test files next to what you changed |
| The HUD, menus, minimap, training or controls | Search `tools/render-review.mjs`, `tools/briefing-review.mjs` and `tools/first-battle.mjs` for the class, id or text you changed, then `REVIEW_FAST=1 node tools/render-review.mjs <map>:ground` on a build |
| A map's size, layout or flags | The above for that map, and `node tools/run-battlefield-audits.mjs maps` |
| Rules, movement or bots | `npx vitest run src/bot-progress-1.test.ts src/coop` |
| Co-op or the Worker | `npm run check:coop`, and `npm run sim:coop -- --maps fort-vaux` |
| A map picture's or clip's camera or staging | Nothing to retake by hand: README media films it after the merge ([docs/RENDER_REVIEW.md](docs/RENDER_REVIEW.md#keeping-pictures-and-films-current)) |
| A shader, or what a material is made with | `npm run programs`, which records the shaders made ahead for a first visit (`src/program-list.json`) |
| The shape of a gun in the player's hands, or of the hand | `npm run holds`, which closes the hands round each gun again (`tools/gun-holds.ts`) |
| Models, scenery, soldiers or shadows | `npm run check:drawing -- <map>` on a build (`--groups` says what the triangles go to) |
| What a battle makes as it goes on and keeps (shapes, pictures, caches, a worker's copies) | `node tools/long-battle.mjs <map>` on a build: half an hour of battles, and what piled up. A minute shows nothing |
| `tools/` | `npm run check:tools` and `npm run test:pages` |
| The website, the way into a battle, or anything a battle does before it starts | `node tools/ahead-check.mjs` on a build: the battle built behind the website must stay silent, and Play must open one whatever happens to it |
| Speed | A before and after on the same machine: `npm run bench:room`, or `npm run profile` on a real GPU |

Run the failing tests again while you fix them, not the whole suite; CI runs it all.

## Pull requests

- A change that players will notice brings its own line for the website in the same PR: one plain sentence in `whats-new/lines/` ([how](whats-new/README.md); Cody, 2026-12-30). "A player asked for this" only where it is true, and players are never quoted. A trial behind a link gets its line when everybody gets it.
- A change to a mechanic, or to a number that [docs/GAME_DESIGN.md](docs/GAME_DESIGN.md) gives, changes that document in the same PR. It is for people to read: plain English, no code names outside its "Where it lives" lines.
- One change to a PR, from a branch off the latest `main`. Merge `main` in only when there is a conflict.
- PR checks stay short: build, tests, speed, one battle in Chrome, the HUD overlap check and the drawing budget. The other browsers, co-op rounds and map checks run only before a deploy, so run what the table above names yourself. Add the `render-maps` label when how a map looks matters.
- A test that can stop a merge or a release gives the same answer every time for the same code (Cody, 2026-12-30). It never depends on luck or on the machine's speed: a wait's limit is patience, minutes long, and a battle it plays goes by a held clock (`tools/held-clock.mjs`). A test that passes on a second try is broken: fix it.
- Merging deploys nothing. **Production deploy** ships main every night or by hand, and keeps every strict check. If it fails, fix it before other work: nothing ships until it passes.
- When a release broke the site, run **Go back to an earlier release** first and mend `main` after ([docs/DEPLOY.md](docs/DEPLOY.md#going-back)). So any release must be able to give way to the one before: saved data and storage are only added to, never renamed or removed in the release that stops using them.
- Never skip a test or loosen a limit to get a PR through without saying why in the PR.
- In a container, Chrome needs `CHROME_PATH` pointing at a wrapper that adds `--no-sandbox`. Headless software rendering tests behaviour, never frame rate.
