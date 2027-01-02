# Adding a battlefield

A battlefield is its ground plus one folder, `src/maps/<id>/`:

| File | Says | Read by |
| --- | --- | --- |
| `traits.ts` | its armies and what it turns on: tanks, rain, mud, a front | everything, the simulation too |
| `card.ts` | name, setting, sizes and modes, its pin on the map of the fronts, the part of the shared front its wins move (`front`), its ribbon | the website, the briefing, the co-op server |
| `scene.ts` | light, fog, wind, what lies about on the ground, the briefing's story | the game's page |

[Railhead](../src/maps/railhead/card.ts) is the smallest full example.

1. Lay the ground out in `src/<id>-map.ts` and wrap it in `lazyMap` (`src/lazy-map.ts`), so that nothing is built until someone plays it.
2. Write the three files, and add them to `src/maps/traits.ts`, `cards.ts` and `scenes.ts`.
3. The compiler now asks for the ground in `src/battlefields.ts` and in the co-op server's loader, `src/coop/maps.ts`.
4. Run `npx vitest run src/maps`. It names every file still missing.
5. Shared code never compares the new id. What the battlefield turns on is a trait (`src/map-traits.ts`). A place drawn as one painted mesh, like a goods yard, is a kit in `src/render/yard-kits.ts`. A field with nothing but a mission on it says so with `missionOnly`, and needs no layout file or render. One for phones alone says so with `phone` on its card: no page for computers, co-op or public battle lists it, and it needs no name in index.html and no place ([the last fort](../src/souville-map.ts), a piece cut out of Verdun by `src/map-cut.ts`).
6. Label the pull request `render-maps` to get its pictures, and see the map guide (`map-guide/` on the site) for how good ground is designed.

The website, the briefing, co-op, public battles, the service record, the bot
progress tests and the render checks all read these files, so none of them needs a
line of its own.
