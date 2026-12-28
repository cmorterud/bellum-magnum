# Combat feedback

Incoming health damage now carries its cause, applied damage, impact position and attack origin. Fired projectiles retain their original weapon and muzzle position even if their owner moves, changes weapons, dies or respawns before impact. Grenade/artillery damage uses the explosion location; it does not expose the remote artillery caller's position. Melee identifies the bayonet, charge or butt strike. Delayed burns retain the ignition location and flame cause. Zero damage and postmortem damage produce no new hit/death credit.

## Hit direction and death view

Up to eight small red arcs appear around the reticle for 1.5 seconds. Nearby directions merge during bursts; the arcs rotate with the player's view while retaining the original attack bearing. Unknown or directly vertical origins retain the existing damage flash without inventing a horizontal direction. They clear at death/respawn and are hidden behind pause/scoreboard overlays.

A death report shows the attacker, weapon/cause, distance, and actual recent damage/hits from that attacker, plus the respawn countdown. Explosions label their distance as blast distance. Below that a recap (src/death-recap.ts) says how much health the killer had left, what you had done to them, who else hit you, and the tally between the two of you this battle. The card sits on the left so the middle of the view stays clear. For a bullet or flame a pin marks the spot the round came from (src/app/killer-pin.ts); it is fixed at the shot and never follows the killer. Voluntary redeploy has its own heading and awards no enemy kill or assist. Names and weapon labels are escaped for HTML.

The player's own death plays from the eye (src/death-sequence.ts), presentation only, inside the 5 s redeploy (3 s from 2026-12-13 to 2026-12-24): the eye goes down with the body in the same time as its death style's fall (forward onto a cheek, onto the back after a shell, turned by a burst), lands with a knock and a thud, then drifts round to the frozen attack location while the colour drains, the view blurs, a veil closes in, the world muffles and a heartbeat slows and stops. It then rises out of the body to look down on where it lies. The player's own body is hidden while the eye is in its head. The death card fades in once the fall has played. Voluntary redeploys skip it; `?deathcam=0` restores the old view below for comparisons, and the review hook `combat("dying")` stops one tick after the killing round.

Once the death has played, anyone with longer to wait (defenders, and a side out of reinforcements) watches a comrade (src/spectate.ts): the one chosen to deploy on, then the squad, then other players, then the nearest soldiers. Left click moves to the next and right click goes back; a click after the fall also leaves the body early. Sounds are heard from the comrade's place. Online the page names who it watches in its input, so the room sends the soldiers round that comrade at full rate; it only honours your own side, and only while you are dead.

Without it (`?deathcam=0`), for the first 2.5 seconds after death (half of the 5 s wait), the camera eases toward the frozen attack location. It uses the existing collision-constrained third-person camera and a modest zoom when the initial line of sight is clear. It never reads the killer's changing position. It then returns to a wide field of view until respawn, including after a scoped death. Player aim, commands, respawn timing and preferred camera mode are preserved. The tactical map shows only the player's last death position, for six seconds after respawn; new deaths replace it and new matches clear it.

## Kill confirmation and feed

A credited kill shows the victim's name below the reticle for three seconds. Kills that land together share a confirmation with the additional count. The kill feed shows the four most recent deaths for up to six seconds. The defeated soldier's team colors each row, with both names colored by team. Voluntary redeploys stay out of the feed.

The HUD minimap is heading-up (`src/minimap.ts`): it is a square with you in the middle and your arrow always pointing up, and the battlefield turns under it every frame as you look around, so ahead on the minimap is ahead on screen. A small N on the rim shows north; flag letters and symbols turn back so they stay upright. It shows the ground within 75 m (36 m inside Fort Vaux and the airship); flags in play and drop points farther away wait on the rim in their true direction. It is all one upright canvas: nothing on the page turns over the 3D view, which costs frames. It reuses the tactical map artwork, including the Fort Vaux floor plan, and shows flag ownership. The full tactical map stays north-up, like the briefing and the landing circle, so a strike is placed on a map that holds still; a cone on your marker shows which way you are facing. Terrain redraws at most once per second after destruction. Opening the full tactical map or scoreboard hides the minimap and kill feed.

## Assists

An enemy's finishing kill awards one assist to each other teammate who dealt at least 20 actual health damage within the preceding ten seconds (300 simulation ticks, inclusive). Individual hits age out independently, so a fresh small hit cannot refresh old damage. Contributions from dead teammates still count. Killer, victim, friendly contributors, suicides/redeploys and environmental deaths receive no assist credit. Overkill is limited to the health actually removed. Victim history clears on respawn and training resupply; match statistics persist through respawn.

A short notification confirms the player's assist and contributed damage.

## Scoreboard

At the end of a round the honours of the battle (src/round-honours.ts) come first: the top three soldiers, the best squad, up to six honours such as deadliest soldier, sharpshooter and stretcher bearer, and your own place. Solo battles count them on the page; online the room counts them once for everyone and sends them with the result.

Each team is ranked by personal points, with 300 per capture, 100 per kill and 75 per assist. The live match score still follows the mode's scoring rules. K/D is kills divided by deaths, with the current kill count shown before the first death. Bot names are drawn from their faction's name pool and stay with the same soldier through respawns. The scoreboard and combat messages use those same names.

## Verification

Simulation regressions exercise credit thresholds, the exact timing boundary, multiple contributors, stale/friendly/self/environmental damage, contributor death, respawn, overkill, in-flight weapon changes, blasts, real melee and flame/burn deaths. Presentation regressions cover frozen bearings, bounded/fading indicators, the death-view lifetime, blocked-view zoom, marker expiry/reset and scoreboard variants.

The Railhead browser check uses ordinary projectiles and collision to verify the hit indicator, death report, kill confirmation, both team colors in the feed, minimap tracking, respawn, death-marker expiry and assist credit. It saves hit, death, map, notification and scoreboard screenshots. Fort Vaux's render check verifies the minimap uses its floor plan. The production publisher repeats the Railhead check on the deployed site alongside Village and Training Grounds.
