import { lazyMap, mapWork, onceWork } from "./lazy-map";
import type { MapDefinition, OffensivePlan } from "./map";
import { ypresPlaces } from "./job-places";
import { pillboxNest } from "./pillbox";
import { layYpres, ypresMine } from "./trench-map";
import { ypresBend } from "./ypres-bend";
import type { Work } from "./engine/sliced-work";
import { bendPoint, hinge } from "./ypres-bend-point";
import { ypresRear } from "./ypres-layout";
import { rearWays } from "./ypres-rear";

// Ypres as every battle there is fought. Its front bends in an S round the mine
// (src/ypres-bend.ts), which took the straight one's place on 2026-12-29 (Cody:
// "Go ahead and replace old Ypres with new Ypres"). Built on first use (src/lazy-map.ts).
const bent = onceWork(() => layYpres(ypresBend, ypresRear));

function* evenField(): Work<MapDefinition> {
  const ground = (yield* bent()).trenchMap;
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
export const trenchMap: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, evenField);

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
    { flags: ["E"], spawn: { blue: { x: 72, z: -34, half: 26 }, red: { x: 126, z: 31, half: 30 } } },
    { flags: ["F"], spawn: { blue: { x: 72, z: 34, half: 26 }, red: { x: 126, z: -31, half: 30 } } },
    // The last stand: Frezenberg's garrison counterattacks the moment the
    // British reach the ruined church. They come back well out toward the north
    // end: a few metres nearer (z -39), they held it to the last man in 4 battles of 5; as many
    // farther (z -46), and nobody was there in time to hold it at all (2026-12-30).
    // So it falls in the first minute or stands for five: everybody goes straight in at first,
    // and round by the stream bed only once it holds. With squads going round from the start the
    // attack won 4 battles of 8; so it won 10 of 16, and 11 of 16 with no way round (2027-01-02).
    { flags: ["G"], spawn: { blue: { x: 118, z: -1 }, red: { x: 161, z: -44, half: 24 } }, counterattack: { seconds: 40 }, roundAfter: 50 },
  ],
  waves: true,
  goRound: 3,
  stand: true,
  // Fewer men and less time than the 640 and 31 minutes it had: a stuck attack went
  // on for half an hour (Cody, 2026-12-30: "got really bogged down near the end, I
  // would consider maybe lowering the amount of reinforcements"). Every attack
  // now ends inside about ten minutes (src/battle-length.ts).
  pool: { perSoldier: 4, perPhase: 0.6 },
  clock: { start: 450, perPhase: 15 },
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
// Ypres as it opens by default: attack and defend (?mode=domination for the
// seven flags, ?mode=ctf for the raids). Frezenberg, August 1917: Britain goes
// over behind a creeping barrage and fights its way east in depth, one
// strongpoint after another: the crater (K), D Vampir and C Potsdam in the
// German front trench, each marked by its pillbox; E Beck House and F Borry
// Farm on the support line; then Frezenberg itself (G) on its rise. Britain's
// own flags A and B are not in play: the attack is fought only for ground it
// can take. The guns are allowed in closer to the German support trench than
// elsewhere (zeroHour.spawnClearance), or the bombardment would have nowhere to fall.
function* attackField(): Work<MapDefinition> {
  const { trenchMap: ground, frontFlags, flagAt } = yield* bent();
  yield* mapWork(trenchMap);
  return {
    ...ground,
    coveredWays: rearWays,
    // The attack sets its own owners and raids (src/offensive.ts).
    homesHeld: false,
    // Under the German post at the culvert, which is the first thing the
    // British have to take. Only they can fire it, and they do as the whistles
    // go (it opens before zero hour), a player's side a little later so that he can.
    ...ypresMine(ground, hinge, "attacker", { opens: -20, prompt: { alone: 2, player: 20 } }),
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
      even: () => trenchMap,
    },
  };
}
export const ypresMap: MapDefinition = lazyMap({ id: "trenches", name: "Ypres" }, attackField);
