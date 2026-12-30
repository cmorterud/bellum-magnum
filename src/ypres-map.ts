import { lazyMap, mapWork, onceWork } from "./lazy-map";
import type { MapDefinition, OffensivePlan } from "./map";
import { longYpresPlaces, ypresPlaces } from "./job-places";
import { pillboxNest } from "./pillbox";
import { layYpres, ypresMine } from "./trench-map";
import { ypresBend } from "./ypres-bend";
import type { Work } from "./engine/sliced-work";
import { bendPoint, hinge } from "./ypres-bend-point";
import { longYpresRear } from "./ypres-layout";

// Ypres as every battle there is fought. Its front bends in an S round the mine
// (src/ypres-bend.ts), which took the straight one's place on 2026-12-29 (Cody:
// "Go ahead and replace old Ypres with new Ypres"). Built on first use (src/lazy-map.ts).
const bent = onceWork(() => layYpres(ypresBend));
// The same front with 40 m more behind each side's lines, on trial (src/wide-flags.ts).
const long = onceWork(() => layYpres(ypresBend, longYpresRear));

function* evenField(laid: typeof bent): Work<MapDefinition> {
  const ground = (yield* laid()).trenchMap;
  const village = (id: string, as: string, team: "blue" | "red") => {
    const l = ground.landmarks!.find((m) => m.id === id)!;
    return { id: as, team, name: l.name, x: l.x, z: l.z };
  };
  const outpost = (id: string, team: "blue" | "red", name: string, x: number, z: number) => ({ id, team, name, ...bendPoint({ x, z }) });
  return {
    ...ground,
    // Whoever holds the crater comes up behind his own lip of it.
    deployments: [
      { sector: "D", team: "blue", x: -17, z: 0, width: 16 },
      { sector: "D", team: "red", x: 17, z: 0, width: 16 },
    ],
    ctfLayout: {
      pickups: [
        village("H", "A", "blue"),
        outpost("B", "blue", "North outpost", -32, -28),
        outpost("C", "blue", "South outpost", -32, 33),
        village("G", "D", "red"),
        outpost("E", "red", "North outpost", 32, -33),
        outpost("F", "red", "South outpost", 32, 28),
      ],
      drops: {
        blue: { name: "Front trench", x: -44, z: 11 },
        red: { name: "Front trench", x: 44, z: -11 },
      },
    },
  };
}
/** Domination and capture the flag, the seven flags across the field. */
export const trenchMap: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, () => evenField(bent));
const longTrenchMap: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, () => evenField(long));

// The attack in depth, one strongpoint after another.
const attack: Omit<OffensivePlan, "even"> = {
  attacker: "blue",
  // 40 rather than 50 (Cody, 2026-12-23): in bot matches a man near an open
  // flag had about a quarter fewer enemies with a line on him (docs/MATCH_ANALYTICS.md).
  teamSize: 40,
  lull: true,
  // One strongpoint at a time (2026-12-24): with two flags to hold at once, and
  // everyone back in 5 s, Britain opened the first line in 2 of 8 trials. How far
  // the Germans come back from an open flag, and how far out toward the other end,
  // is what the attack is balanced on: a few metres turned 0 wins into 20 of 24 on
  // the straight front (2026-12-25).
  // The crater first. With it the British come up in its bowl, between the
  // two halves of the German front, and go for each from the side: along
  // the German sap and gallery to Vampir, then the back of the nose at
  // Potsdam.
  phases: [
    { flags: ["K"], spawn: { blue: { x: -50, z: -1 }, red: { x: 66, z: 0, half: 45 } } },
    { flags: ["D"], spawn: { blue: { x: 0, z: 0, half: 14 }, red: { x: 114, z: -20, half: 45 } } },
    { flags: ["C"], spawn: { blue: { x: 45, z: 2, half: 13 }, red: { x: 114, z: 31, half: 30 } } },
    { flags: ["E"], spawn: { blue: { x: 57, z: -34, half: 26 }, red: { x: 118, z: 31, half: 30 } } },
    { flags: ["F"], spawn: { blue: { x: 57, z: 34, half: 26 }, red: { x: 118, z: -31, half: 30 } } },
    // The last stand: Frezenberg's garrison counterattacks the moment the
    // British reach the ruined church.
    { flags: ["G"], spawn: { blue: { x: 84, z: -1 }, red: { x: 122, z: -39, half: 25 } }, counterattack: { seconds: 40 } },
  ],
  waves: true,
  stand: true,
  pool: { perSoldier: 6, perPhase: 2 },
  clock: { start: 510, perPhase: 270 },
  // Germany had no tanks in Flanders in 1917, and here its one tank parked
  // beside Potsdam and killed more than half the men sent at that flag
  // (all-bot matches, 2026-12-22). Britain's still lead the attack.
  defenderTanks: false,
  // Third Ypres opened with the heaviest British bombardment of the war and
  // a creeping barrage the infantry leaned into. Played as the defender it
  // was overwhelming at full weight (Cody, 2026-12-13): 60% of the shells,
  // each lethal to 4 m rather than 5.25 m, and a 35 s box. Bot audits 2-2.
  zeroHour: { bombardSeconds: 25, creep: { liftMetres: 8, liftSeconds: 3 }, spawnClearance: 14, box: 35, rate: 0.6, shellDamage: 180 },
};
// On the longer field each side comes back as far from the flag being fought for as it does
// today: with the farms and the village further on, further on itself. At Frezenberg the
// Germans come back 11 m further out toward the north end: as near as today's they held it
// to the last man in 4 battles of 5 (2026-12-30).
const longPhases: OffensivePlan["phases"] = [
  ...attack.phases.slice(0, 3),
  { flags: ["E"], spawn: { blue: { x: 72, z: -34, half: 26 }, red: { x: 142, z: 31, half: 30 } } },
  { flags: ["F"], spawn: { blue: { x: 72, z: 34, half: 26 }, red: { x: 142, z: -31, half: 30 } } },
  { flags: ["G"], spawn: { blue: { x: 118, z: -1 }, red: { x: 162, z: -50, half: 20 } }, counterattack: { seconds: 40 } },
];

// Ypres as it opens by default: attack and defend (?mode=domination for the
// seven flags, ?mode=ctf for the raids). Frezenberg, August 1917: Britain goes
// over behind a creeping barrage and fights its way east in depth, one
// strongpoint after another: the crater (K), D Vampir and C Potsdam in the
// German front trench, each marked by its pillbox; E Beck House and F Borry
// Farm on the support line; then Frezenberg itself (G) on its rise. Britain's
// own flags A and B are not in play: the attack is fought only for ground it
// can take. The guns are allowed in closer to the German support trench than
// elsewhere (zeroHour.spawnClearance), or the bombardment would have nowhere to fall.
function* attackField(laid: typeof bent, evenMap: MapDefinition, plan: Partial<OffensivePlan> = {}): Work<MapDefinition> {
  const { trenchMap: ground, frontFlags, flagAt } = yield* laid();
  yield* mapWork(evenMap);
  return {
    ...ground,
    // The attack sets its own owners and raids (src/offensive.ts).
    homesHeld: false,
    // Under the German post at the culvert, which is the first thing the
    // British have to take. Only they can fire it, and they do as the whistles
    // go (it opens before zero hour), a player's side a little later so that he can.
    ...ypresMine(ground, hinge, "attacker", { opens: -20, prompt: { alone: 2, player: 40 } }),
    // A machine gun behind the embrasure of every pillbox still in German hands.
    nests: ground.pillboxes!.map((b) => pillboxNest(b, b.id, b.facing, "red")),
    sectors: [
      flagAt("K", "K", "red"),
      ...frontFlags.filter((s) => s.home === "red"),
      flagAt("E", "E", "red"),
      flagAt("F", "F", "red"),
      flagAt("G", "G", "red"),
    ],
    offensive: {
      ...attack,
      jobPlaces: ypresPlaces,
      even: () => evenMap,
      ...plan,
    },
  };
}
export const ypresMap: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, () => attackField(bent, trenchMap));
/** 336 m from end to end instead of 256: the farms and the village stand further behind the lines (src/ypres-layout.ts). */
export const longYpresMap: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, () =>
  attackField(long, longTrenchMap, { phases: longPhases, jobPlaces: longYpresPlaces }),
);
