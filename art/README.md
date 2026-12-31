# Models made in Blender (a trial)

Each model is a Python script that Blender runs without its window. Players don't see them yet: the game fetches them only with `?blender` in the address.

| Script | What | In the game |
| --- | --- | --- |
| `smle.py` | The British rifle in the player's own hands | `src/render/blender-gun.ts` |
| `mark_iv_wreck.py` | Our own Mark IV (`src/tank-geometry.ts`), burst open | `burstModels` in `src/tank-render.ts` |
| `hands.py` | The player's own hands, one skin bent to every grip | `src/blender-hand.ts` |
| `soldier_parts.py` | What a soldier wears, piece by piece | `src/blender-soldier.ts` |
| `sandbags.py` | Filled bags, pressed as cloth | `src/bag-walls.ts` stacks them into walls |
| `trench.py` | Boards, stakes, iron, hurdles, concrete and duckboards, whole and broken | `src/trench-walls.ts` lays them against a trench's bank |
| `props.py` | Logs, stumps, barrels and broken stone | `src/scenery-props.ts` stacks them, and nails crates from the trench's boards |
| `trees.py` | Trunks a barrage broke off, and the boughs left on them | `src/shelled-trees.ts` takes the place of those of `src/forest-geometry.ts` |

`pip install bpy numpy`, then `art/make.sh smle` builds one and puts it in `public/models/`. The same script gives the same file, byte for byte. What it needs from the game's own code, `<name>-source.ts` hands it over. A `.blend` of it lands in `art/out/`, to open and look at; change the script, not that file.

- `kit.py`: shapes in the game's own axes (metres, -Z forward).
- `finish.py`: smooth edges, texture positions, and the shade and wear painted on the corners. The surface itself stays the game's.
- `glbfile.py`: a file written straight from numbers, for a model with its own `write()`.
- `pack.py`: the file in about a quarter of the bytes, zipped, since the site sends `.glb` as it is; `src/glb-read.ts` reads it. Places are kept to 1 part in 4,096 of the model's length: a millimetre or two on a tank. A model held close may say `BITS = 16` at the start of a line, which costs about a sixth more.
- `look.py`: pictures from a few sides.

## A new model

1. Write `art/<name>.py` with a `build()` that returns its parts by group. Look at the game's own shape first: same size, same origin, so nothing that touches it moves. Real drawings and photographs come before what the old shape did.
2. Draw it with the game's surfaces (`steel`, `walnut`...) and paint only shade and wear on the corners. No textures of its own, no letters, no realistic faces.
3. The comic look inks an edge about 8 cm wide or more and flattens the light. Big clear shapes read; a crowd of small ones turns to black specks. Folds a few millimetres deep don't show on a soldier at all: change his outline.
4. `art/make.sh <name>`, then name it in `src/model-files.test.ts` under its kind, which says how many triangles and kilobytes it may cost.
5. Fetch it with `askForModel` (`src/model-files.ts`) when it is first needed, only if `blenderAsked()`. Go on showing the shape made in code until it comes: a model may come late or never.
6. `node tools/model-compare.mjs out.png gun:british,rifleman` (or `wreck:`, `at:`) on a build puts it beside today's. It takes about three minutes without a graphics card.

## Scenery

There is a lot of it, so what it costs to draw comes first (`npm run check:drawing -- <map> --with blender` on a build).

- The model is a box of pieces, and code puts them together to fit each wall. `src/prop-parts.ts` finds a piece by its group, `src/prop-build.ts` lays it.
- Leave out the faces nobody can see: a bag in a wall has only its front.
- Name fewer triangles between the same corners in the material `far`, as `grid()` in `sandbags.py` does. A batch changes to them 22 m away (`src/engine/render/far-shapes.ts`), so close up may cost more than the shape it replaces.
- Mark what needs no shadow of its own `fine`: a plain block or the earth behind casts for it.
- Use a material the game has. Wood goes in the one of its posts and planks (`likeCube` in `src/render/materials.ts`), and draws together with them. That picture's grain runs up it: `along_grain()` in `sandbags.py` turns it for a piece laid along.
- A plain patch of a texture still needs places that run both ways. All on one point, the light has no slope to go by and the face turns black.
- Battles wait up to 5 seconds for these models before they are laid out (`src/render/blender-props.ts`), then use today's shapes for good.

What comes from elsewhere needs a licence that allows a public game and a public repository, and a credit in `public/models/README.md`.

Ground stays in code, as numbers: every blast lowers it, and bots, movement and trenches read it.
