# Models made in Blender

Each model is a Python script that Blender runs without its window. They go to players a group at a time (Cody, 2026-12-31), once a group's speed and loading are checked: `forEverybody` in `src/model-files.ts` lists those they have. The guns and hands came first, then the trenches, props and shelled trees, then the vehicles, field guns and aeroplanes. `?blender` in the address shows every group, `?blender=ground` only that one, and `?blender=0` none, to compare. Where a model can't be had, the shape made in code is shown in its place, so that one stays too.

| Script | What | In the game |
| --- | --- | --- |
| `smle.py`, `gewehr98.py`, `webley.py`... | Every gun in the player's own hands, a script each; `gun_parts.py`, `mauser.py` and `french.py` hold what they share | the table in `src/render/blender-guns.ts` |
| `scope.py` | The marksmen's telescope, one for every rifle | `fitted` in the same table |
| `mark_iv.py`, `mark_iv_wreck.py` | The British tank, whole and burst open | `src/render/blender-tank.ts` |
| `a7v.py`, `saint_chamond.py` and their `_wreck.py` | The German and the French tank | `src/render/blender-tank.ts` |
| `motorcycle.py`, `motorcycle_wreck.py` | The solo motorcycle, whole and burnt on its side | `src/render/blender-motorcycle.ts` |
| `qf18.py`, `fk96.py`, `m1897.py` and their `_wreck.py` | The three field guns, all made by `field_gun.py` and `field_gun_wreck.py` | `src/render/blender-field-gun.ts` |
| `bristol.py`, `bristol_wreck.py` | The Bristol Fighter a gunner rides, and one down between the lines | `src/render/eye-plane.ts` |
| `bristol_flown.py` | The Bristol the players fly in the Dawn Patrol, with the cockpit a pilot sits in; `far` and `men` are drawn from a distance | `src/flight/view.ts` |
| `bristol_french.py` | The French two-seaters that carry a squad to the airship | `src/render/airship-ride.ts` |
| `scout_albatros.py`, `scout_black.py`, `scout_triplane.py`, `scout_brother.py` | The enemy's scouts in the Dawn Patrol, all made by `scout.py` | `src/flight/view.ts` |
| `re8.py`, `be2c.py`, `avro504.py`, `halberstadt.py`, `albatros.py`, `nieuport.py`, `eindecker.py` | The aeroplanes that pass over, all made by `sky_plane.py` | `src/sky-planes-view.ts` |
| `patrol_car.py`, `patrol_car_wreck.py` | The patrol car with its Lewis gun, whole and blown up | `src/render/blender-car.ts` |
| `hands.py` | The player's own hands, one skin bent to every grip | `src/blender-hand.ts` |
| `explosives.py` | Grenades, smoke canister, charge, and the round of a field gun | `src/render/held-bomb.ts`, `src/render/thrown-bombs.ts`, `src/render/emplacements.ts` |
| `soldier_parts.py` | What a soldier wears, piece by piece | `src/blender-soldier.ts` |
| `soldier_kit.py` (`kit_shapes.py`) | Soldiers' helmets, hats and kit, for every army and class | `src/soldier-kit-models.ts` puts them on, `src/blender-soldier.ts` loads them |
| `sandbags.py` | Filled bags, pressed as cloth | `src/bag-walls.ts` stacks them into walls |
| `trench.py` | Boards, stakes, iron, hurdles, concrete and duckboards, whole and broken | `src/trench-walls.ts` lays them against a trench's bank |
| `props.py` | Logs, stumps, barrels, cartwheels and broken stone | `src/scenery-props.ts` stacks them, and nails crates and carts from the trench's boards |
| `railway.py` | Railhead's goods yard: wagons, engines, rails, footbridge, cranes, sheds and walls | `src/railway-models.ts` stands each where the map has it, for `src/render/railhead-kit.ts` |
| `airship.py` | The Zeppelin's fittings: engines, propellers, radiators, fuel tanks, chests, valves, ventilators, bombs, rails, girders, lamps, the wheel and the instruments | `src/airship-models.ts` stands each where the map has it, for `src/render/airship-fittings.ts` |
| `garrison.py` | Fort Vaux's furniture and lanterns, and what its garrison has hung up and left about: coats, helmets, rifles in racks, sacks, boxes, and the galleries' timbers | `src/garrison-models.ts` for the furniture, `src/fort-life.ts` for the rest |
| `pieces.py` | No model: the shapes that `railway.py`, `airship.py` and `garrison.py` share | |
| `trees.py` | Trunks a barrage broke off, and the boughs left on them | `src/shelled-trees.ts` takes the place of those of `src/forest-geometry.ts` |
| `wall_breaks.py`, `timber_breaks.py` (with `breaks.py`) | A brick or timber bay of a house, whole or with a window or a door, broken in each of the ways made ahead | `src/preset-walls.ts`; the rules are `src/wall-presets.ts` |
| `far_ruins.py`, `far_town.py`, `far_guns.py`, `far_balloons.py`, `far_railway.py`, `far_country.py`, `far_desert.py`, `far_sea.py`, `far_stumps.py`, `skyline_*.py` (with `far_kit.py` and `far_skyline.py`) | What stands past the edge of a battlefield: shelled villages and woods, the edge of Mons, the gun batteries, kite balloons, Railhead's sheds and trains, English and Vosges farms, Beersheba's far houses, Gallipoli's Sphinx and boats, the broken trees round Fort Vaux, and the skylines: the Cloth Hall, Saint-Quentin's basilica, Mons, Fort Douaumont (a file each, painted only light and dark, since the horizon is one colour) | `src/beyond-places.ts` says where, `src/beyond-models.ts` lays them, `src/render/beyond-models.ts` loads them |

`pip install bpy numpy`, then `art/make.sh smle` builds one and puts it in `public/models/`. The same script gives the same file, byte for byte. What it needs from the game's own code, `<name>-source.ts` hands it over. A `.blend` of it lands in `art/out/`, to open and look at; change the script, not that file.

- `kit.py`: shapes in the game's own axes (metres, -Z forward).
- `finish.py`: smooth edges, texture positions, and the shade and wear painted on the corners. The surface itself stays the game's.
- `vehicle.py`: what every vehicle shares: paint, plates, rivets, holes with torn lips, and `finish()`, which lays on shade, mud, wear and fire.
- `wreck.py`: taking a vehicle to pieces: dropping, bending and crumpling parts, and laying a track on the ground.
- `aeroplane.py`: wings of cloth over ribs, whole or torn, struts, wires, wheels and the marks painted on.
- `look_fleet.py out.png out/re8.blend ...`: aeroplanes side by side, from below and from above.
- `look_vehicle.py out/<name>.blend out.png`: a sheet of four views in about ten seconds.
- `weigh.py <name>`: which pieces the triangles go to.
- `glbfile.py`: a file written straight from numbers, for a model with its own `write()`.
- `pack.py`: the file in about a quarter of the bytes, zipped, since the site sends `.glb` as it is; `src/glb-read.ts` reads it. Places are kept to 1 part in 4,096 of the model's length: a millimetre or two on a tank. A model held close may say `BITS = 16` at the start of a line, which costs about a sixth more.
- `look.py`: pictures from a few sides.
- `look_far.py out/<name>.blend out.png`: every piece of a far file on one sheet.

## A new model

1. Write `art/<name>.py` with a `build()` that returns its parts by group. Look at the game's own shape first: same size, same origin, so nothing that touches it moves. Real drawings and photographs come before what the old shape did.
2. Draw it with the game's surfaces (`steel`, `walnut`...) and paint only shade and wear on the corners. No textures of its own, no letters, no realistic faces.
3. The comic look inks an edge about 8 cm wide or more and flattens the light. Big clear shapes read; a crowd of small ones turns to black specks. Folds a few millimetres deep don't show on a soldier at all: change his outline.
4. `art/make.sh <name>`, then name it in `src/model-files.test.ts` under its kind, which says how many triangles and kilobytes it may cost.
5. Fetch it with `askForModel` (`src/model-files.ts`) when it is first needed, only if `blenderShown()` says so for its group. Go on showing the shape made in code until it comes: a model may come late or never.
6. `node tools/model-compare.mjs out.png gun:british,rifleman` (or `whole:mark-iv`, `wreck:car`, `at:`) on a build puts it beside today's. It takes about three minutes without a graphics card.

## Vehicles

- `src/render/vehicle-models.ts` asks for a battlefield's vehicles as the battle starts to be built, and settles each one when it is first needed: here by then, or today's shape for the whole battle. Nothing waits for them, and nothing changes shape in view. A new vehicle goes into its list.
- Parts that move (wheels, guns, one track shoe) are groups of their own, standing at their own hinge. The code runs the shoe round the outline in `src/tank-tracks.json`, which the script reads too.
- A wreck starts from the whole vehicle's `build()`, then cuts, bends and drops pieces. So it has the same size and stands in the same place.
- Paint that takes the player's blue must be a little greener than it is red (`#575a3e`): only greens are dyed.
- A wreck must read as one from across the field: nearly black, with rust and torn edges (`burnt` of 0.6 to 0.8). Its paint is kept from being dyed.
- The country's marks and torn plate stay lighter, so that a burnt tank still says whose it was.
- Drop faces nobody can see (undersides, inside of the hull) before anything else.

## A gun

- Its parts by group: `body`, `bolt` (what the hand works), `magazine` (what comes off), `clip` and `rounds` (what the hand brings to a rifle, noses up), `loader` (what goes in along the gun: a revolver's six, a pistol's clip, a shell). Two guns have more: `cover` (the MG 08/15's lid), and `link` and `block` (the Luger's toggle). The game moves them as it moved the old ones.
- Real measures times 1.08, pistols 1.15, so that they fit the game's hands. The sights' line comes first: `SIGHT` in the script and `sight` in the table are the same number.
- Say in the table what differs from `src/weapon-design.ts`: the height of the bore, the bolt's axis and knob, the trigger, where the left hand and the clip go. `fitted` hangs something more on a gun (a telescope, the periscope's frame), and `bayonet` fixes a blade at the muzzle. Then look at it at the hip, aimed and through the whole reload: `node tools/model-compare.mjs out.png gun:german,rifleman,primary,0.3,0.55`.
- One pair of hands serves every gun, closed round each one's own shape. Say in `plans` (`tools/gun-holds.ts`) where they go on a new gun, then run `npm run holds`; run it again whenever a gun's shape or the hand changes. A test checks that palms and fingers touch.
- Its picture in the class menu and on the weapons page is drawn ahead from the model: `npm run gun-pictures` after its shape changes (`src/gun-pictures.ts`). A test says when one is out of date.

## Scenery

There is a lot of it, so what it costs to draw comes first (`npm run check:drawing -- <map> --with blender` on a build).

- The model is a box of pieces, and code puts them together to fit each wall. `src/prop-parts.ts` finds a piece by its group, `src/prop-build.ts` lays it.
- Leave out the faces nobody can see: a bag in a wall has only its front.
- Name fewer triangles between the same corners in the material `far`, as `grid()` in `sandbags.py` does. A batch changes to them 22 m away (`src/engine/render/far-shapes.ts`), so close up may cost more than the shape it replaces.
- Mark what needs no shadow of its own `fine`: a plain block or the earth behind casts for it.
- Use a material the game has. Wood goes in the one of its posts and planks (`likeCube` in `src/render/materials.ts`), and draws together with them. That picture's grain runs up it: `along_grain()` in `sandbags.py` turns it for a piece laid along.
- A plain patch of a texture still needs places that run both ways. All on one point, the light has no slope to go by and the face turns black.
- One place's own pieces (`railway.py`, `airship.py`, `garrison.py`) come in one file, fetched only there: `of` in `src/render/blender-props.ts`. Such a script says `MANY_PIECES = True`, which joins a group before its edges are smoothed, and may have `shades()` for its own shade and wear and `exported()` to leave out a side that is another's twin or mirror; the game lays that side again.
- Battles wait up to 5 seconds for these models before they are laid out (`src/render/blender-props.ts`), then use the shapes made in code for good.

### Past the edge of the field

Nobody comes nearer than about 20 m, so a piece is an outline first: a broken gable, a mill's sails, a bough.

- All of it on a map is one mesh with one plain material and no pictures, so it stays one draw however much there is. Only guns and balloons, which move, are apart.
- A part's material says only what it is (`wall`, `roof`, `trim`...). `plainPaint` in `src/beyond-models.ts` colours it, and a place may paint a piece its own way, so one house makes a street.
- Two faces in the same plane flicker, or turn into a black strip in the distance: set one back by a few centimetres.
- Railhead, Beersheba and the Training Grounds lay their own (`src/railhead-backdrop.ts`, `src/beersheba-town.ts`, `src/training-camp.ts`), given the models by their kits in `src/render/`.
- What the code's box stood for says so (`standsFor` in `src/backdrop.ts`), and is left out only when the model has come.

What comes from elsewhere needs a licence that allows a public game and a public repository, and a credit in `public/models/README.md`.

Ground stays in code, as numbers: every blast lowers it, and bots, movement and trenches read it.
