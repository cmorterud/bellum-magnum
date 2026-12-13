# Layout patches

One JSON file per battlefield, `<map id>.json`, written by the map editor.
The map's code still builds the ground, trenches, rivers and buildings; a
patch moves, adds and removes objectives and cover on top
(src/map-layout-patch.ts has the full format and its rules). Every
battlefield has a file, most of them empty; a new battlefield's file is
imported in `layoutPatches` there, or `map-layout-patch.test.ts` fails.

```json
{
  "version": 1,
  "map": "sawmill",
  "modes": {
    "ctf": {
      "flags": {
        "move": { "W": { "x": -138, "z": 4 } },
        "add": [{ "id": "M", "team": "blue", "name": "Mill loft", "x": -20, "z": 6 }]
      },
      "drops": { "red": { "x": 139 } },
      "nests": { "remove": ["mill-nest-east"] },
      "cover": {
        "add": [{ "id": "mill-crates", "kind": "crate", "x": 12, "z": -6, "w": 1.1, "d": 0.9, "h": 0.9 }],
        "remove": ["ring-3-w"]
      }
    }
  }
}
```

Every list (flags, deployments, motorcycles, nests, weaponPickups, cover)
takes `move` (by id), `add` and `remove` (by id); sidecar sheds and
deployments go by their place in the list ("0", "1"). Spawns and drops are
one a side, so they only move.

Modes are `attack`, `domination` and `ctf`, the mode the layout plays. A
patch names what it edits by id; a name the map no longer has fails the
tests. Moving a flag moves the objective, not the building around it.
