# Models made in Blender (a trial)

Each model is a Python script that Blender runs without its window. Players don't see them yet: the game fetches them only with `?blender` in the address.

| Script | What | In the game |
| --- | --- | --- |
| `smle.py` | The British rifle in the player's own hands | `src/render/blender-gun.ts` |
| `mark_iv_wreck.py` | Our own Mark IV (`src/tank-geometry.ts`), burst open | `burstModels` in `src/tank-render.ts` |
| `wall_breaks.py` | A brick bay of a house broken in each of the ways made ahead | `src/preset-walls.ts`; the rules are `src/wall-presets.ts` |

`pip install bpy numpy`, then `art/make.sh smle` builds one and puts it in `public/models/`. The same script gives the same file, byte for byte. A `.blend` of it lands in `art/out/`, to open and look at; change the script, not that file.

- `kit.py`: shapes in the game's own axes (metres, -Z forward).
- `finish.py`: smooth edges, texture positions, and the shade and wear painted on the corners. The surface itself stays the game's.
- `pack.py`: the file in about a third of the bytes; `src/glb-read.ts` reads it.
- `look.py`: pictures from a few sides.
- `<name>-source.ts`, where there is one: prints what a script needs to know from the game's code, as `out/<name>.json`.

## A new model

1. Write `art/<name>.py` with a `build()` that returns its parts by group. Look at the game's own shape first: same size, same origin, so nothing that touches it moves. Real drawings and photographs come before what the old shape did.
2. Draw it with the game's surfaces (`steel`, `walnut`...) and paint only shade and wear on the corners. No textures of its own, no letters, no realistic faces.
3. The comic look inks an edge about 8 cm wide or more and flattens the light. Big clear shapes read; a crowd of small ones turns to black specks.
4. `art/make.sh <name>`, then name it in `src/model-files.test.ts` under its kind, which says how many triangles and kilobytes it may cost.
5. Fetch it with `askForModel` (`src/model-files.ts`) when it is first needed, only if `blenderAsked()`. Go on showing the shape made in code until it comes: a model may come late or never.
6. `node tools/model-compare.mjs out.png gun:british,rifleman` (or `wreck:`, `at:`) on a build puts it beside today's. It takes about three minutes without a graphics card.

What comes from elsewhere needs a licence that allows a public game and a public repository, and a credit in `public/models/README.md`.

Ground stays in code, as numbers: every blast lowers it, and bots, movement and trenches read it.
