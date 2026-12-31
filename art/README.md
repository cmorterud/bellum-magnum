# Models made in Blender (a trial)

Two models, each a Python script that Blender runs without its window. Players never see them: the game fetches them only with `?blender` in the address.

| Script | What | In the game |
| --- | --- | --- |
| `smle.py` | The British rifle in the player's own hands | `src/render/blender-gun.ts` |
| `mark_iv_wreck.py` | Our own Mark IV (`src/tank-geometry.ts`), burst open | `src/render/blender-wreck.ts` |

`pip install bpy numpy`, then `art/make.sh smle` builds one and puts it in `public/models/`. The same script gives the same file, byte for byte. A `.blend` of it lands in `art/out/`, to open and look at; change the script, not that file.

- `kit.py`: shapes in the game's own axes (metres, -Z forward).
- `finish.py`: smooth edges, texture positions, and the shade and wear painted on the corners. The surface itself stays the game's.
- `pack.py`: the file in about a third of the bytes; `src/glb-read.ts` reads it.
- `look.py`: pictures from a few sides.

Walls, trenches and ground stay in code: a shell cuts them where it lands, which no model made ahead can know.
