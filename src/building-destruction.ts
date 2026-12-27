import { groundHeight, type MapDefinition, type Box } from "./map";
import { addDestructible, destructibles, type Destructible, type DestructionChange } from "./destruction";
import { settleKitBuildings } from "./kit-collapse";

// The parts of buildings that aren't kits. The list only grows, by the pieces
// a blast adds, so each call looks at the new ones alone.
const looseLists = new WeakMap<Destructible[], { seen: number; loose: Destructible[] }>();
function looseParts(parts: Destructible[], kit: ReadonlySet<string>): Destructible[] {
  let list = looseLists.get(parts);
  if (!list) looseLists.set(parts, (list = { seen: 0, loose: [] }));
  for (; list.seen < parts.length; list.seen++) {
    const part = parts[list.seen];
    if (!kit.has(part.original.architecture!.building)) list.loose.push(part);
  }
  return list.loose.slice();
}
// A bounded support graph handles two stories without simulating every brick.
export function settleBuildings(
  map: MapDefinition,
  changes: DestructionChange["objects"],
  apply: (change: DestructionChange["objects"][number]) => void,
  // Whether what comes down leaves a heap: a landmark lays its own (src/lay-pieces.ts).
  heaps = true,
) {
  const state = map.destruction!;
  // Kit buildings follow their own staged support rules (kit-collapse.ts).
  const kit = new Set((map.buildings ?? []).filter((b) => b.kit).map((b) => b.id));
  const parts = looseParts(destructibles(state).parts, kit);
  const destroy = (id: string) => {
    const change = { id, hp: 0, stage: 2 };
    changes.push(change);
    apply(change);
  };
  for (let pass = 0; pass < 10; pass++) {
    let count = 0;
    for (const o of parts) {
      if (o.stage === 2 || !o.original.supports) continue;
      if (!o.original.supports.some((id) => state.objects[id]?.stage !== 2 && !!state.objects[id])) {
        destroy(o.id);
        count++;
      }
    }
    if (!count) break;
  }
  for (const building of map.buildings ?? []) {
    if (building.kit) continue;
    const bearing = parts.filter((o) => o.original.architecture!.building === building.id && o.original.architecture!.bearing);
    if (!bearing.length) continue;
    if (bearing.filter((o) => o.stage !== 2).length / bearing.length < 0.34)
      for (const o of parts) if (o.stage !== 2 && o.original.architecture!.building === building.id) destroy(o.id);
  }
  // One rubble collider per occupied 4 m cell caps repeated-barrage debris.
  for (const change of heaps ? changes.slice() : []) {
    if (change.stage !== 2) continue;
    const o = state.objects[change.id],
      a = o?.original.architecture;
    if (!a || a.part === "detail" || a.part === "stair" || a.fragment || kit.has(a.building)) continue;
    const b = o.original,
      cx = Math.round(b.x / 4),
      cz = Math.round(b.z / 4);
    const id = "village-rubble-" + a.building + "-" + cx + "-" + cz;
    if (state.objects[id]) continue;
    const x = cx * 4 + 0.6,
      z = cz * 4 - 0.6;
    if (map.sectors.some((s) => Math.hypot(s.x - x, s.z - z) < 3.2)) continue;
    const rubble: Box = {
      id,
      x,
      z,
      w: 1.25,
      d: 1.05,
      h: 0.38 + ((cx * 7 + cz * 11) & 3) * 0.09,
      baseY: groundHeight(x, z, map),
      kind: "rubble",
      walkable: true,
    };
    addDestructible(state, { id, original: rubble, hp: 180, maxHp: 180, stage: 0, lining: false });
    map.boxes.push({ ...rubble });
    changes.push({ id, hp: 180, stage: 0 });
  }
  if (kit.size) settleKitBuildings(map, changes, apply);
}
