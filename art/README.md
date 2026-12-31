# Models made in Blender (a trial)

Each model is a Python script that Blender runs without its window. Players don't see them yet: the game fetches them only with `?blender` in the address.

| Script | What | In the game |
| --- | --- | --- |
| `smle.py`, `gewehr98.py`, `webley.py`... | Every gun in the player's own hands, a script each; `gun_parts.py`, `mauser.py` and `french.py` hold what they share | the table in `src/render/blender-guns.ts` |
| `scope.py` | The marksmen's telescope, one for every rifle | `fitted` in the same table |
| `mark_iv.py`, `mark_iv_wreck.py` | The British tank, whole and burst open | `src/render/blender-tank.ts` |
| `patrol_car.py`, `patrol_car_wreck.py` | The patrol car with its Lewis gun, whole and blown up | `src/render/blender-car.ts` |

`pip install bpy numpy`, then `art/make.sh smle` builds one and puts it in `public/models/`. The same script gives the same file, byte for byte. A `.blend` of it lands in `art/out/`, to open and look at; change the script, not that file.

- `kit.py`: shapes in the game's own axes (metres, -Z forward).
- `finish.py`: smooth edges, texture positions, and the shade and wear painted on the corners. The surface itself stays the game's.
- `vehicle.py`: what every vehicle shares: paint, plates, rivets, holes with torn lips, and `finish()`, which lays on shade, mud, wear and fire.
- `look_vehicle.py out/<name>.blend out.png`: a sheet of four views in about ten seconds.
- `weigh.py <name>`: which pieces the triangles go to.
- `pack.py`: the file in about a quarter of the bytes, zipped, since the site sends `.glb` as it is; `src/glb-read.ts` reads it. Places are kept to 1 part in 4,096 of the model's length: a millimetre or two on a tank. A model held close may say `BITS = 16` at the start of a line, which costs about a sixth more.
- `look.py`: pictures from a few sides.

## A new model

1. Write `art/<name>.py` with a `build()` that returns its parts by group. Look at the game's own shape first: same size, same origin, so nothing that touches it moves. Real drawings and photographs come before what the old shape did.
2. Draw it with the game's surfaces (`steel`, `walnut`...) and paint only shade and wear on the corners. No textures of its own, no letters, no realistic faces.
3. The comic look inks an edge about 8 cm wide or more and flattens the light. Big clear shapes read; a crowd of small ones turns to black specks.
4. `art/make.sh <name>`, then name it in `src/model-files.test.ts` under its kind, which says how many triangles and kilobytes it may cost.
5. Fetch it with `askForModel` (`src/model-files.ts`) when it is first needed, only if `blenderAsked()`. Go on showing the shape made in code until it comes: a model may come late or never.
6. `node tools/model-compare.mjs out.png gun:british,rifleman` (or `whole:mark-iv`, `wreck:car`, `at:`) on a build puts it beside today's. It takes about three minutes without a graphics card.

## Vehicles

- Parts that move (wheels, guns, one track shoe) are groups of their own, standing at their own hinge. The code runs the shoe round the outline in `src/tank-tracks.json`, which the script reads too.
- A wreck starts from the whole vehicle's `build()`, then cuts, bends and drops pieces. So it has the same size and stands in the same place.
- Paint that takes the player's blue must be a little greener than it is red (`#575a3e`): only greens are dyed.
- Drop faces nobody can see (undersides, inside of the hull) before anything else.

## A gun

- Its parts by group: `body`, `bolt` (what the hand works), `magazine` (what comes off), `clip` and `rounds` (what the hand brings to a rifle, noses up), `loader` (what goes in along the gun: a revolver's six, a pistol's clip, a shell). Two guns have more: `cover` (the MG 08/15's lid), and `link` and `block` (the Luger's toggle). The game moves them as it moved the old ones.
- Real measures times 1.08, pistols 1.15, so that they fit the game's hands. The sights' line comes first: `SIGHT` in the script and `sight` in the table are the same number.
- Say in the table what differs from `src/weapon-design.ts`: the height of the bore, the bolt's axis and knob, the trigger, where the left hand and the clip go. `fitted` hangs something more on a gun (a telescope, the periscope's frame), and `bayonet` fixes a blade at the muzzle. Then look at it at the hip, aimed and through the whole reload: `node tools/model-compare.mjs out.png gun:german,rifleman,primary,0.3,0.55`.

What comes from elsewhere needs a licence that allows a public game and a public repository, and a credit in `public/models/README.md`.

Ground stays in code, as numbers: every blast lowers it, and bots, movement and trenches read it.
