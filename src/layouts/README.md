# Layout patches

One JSON file per battlefield, `<map id>.json`, written by the map editor.
The map's code still builds the ground, trenches, rivers and buildings; a
patch moves the objectives and adds cover on top (src/map-layout-patch.ts
has the full format and its rules). Import a new file in `layoutPatches`
there, or `map-layout-patch.test.ts` fails.

```json
{
  "version": 1,
  "map": "sawmill",
  "modes": {
    "ctf": {
      "flags": { "W": { "x": -138, "z": 4 } },
      "drops": { "red": { "x": 139 } },
      "cover": [{ "id": "mill-crates", "kind": "crate", "x": 12, "z": -6, "w": 1.1, "d": 0.9, "h": 0.9 }]
    }
  }
}
```

Modes are `attack`, `domination` and `ctf`, the mode the layout plays. A
patch names what it moves by id; a name the map no longer has fails the
tests. Moving a flag moves the objective, not the building around it.
