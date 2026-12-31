import { readdirSync, readFileSync } from "node:fs";
import { expect, it } from "vitest";
import { readGlb } from "./glb-read";
import { blenderShown } from "./model-files";

// What a model made in Blender (art/) may cost: triangles drawn, and kilobytes
// to download as the site sends it. A visitor fetches a model only when he meets it.
const limits = {
  /** In the player's own hands: seen from a hand's breadth, one at a time. */
  held: { triangles: 14_000, kilobytes: 80 },
  /** Tanks, cars, field guns and their wrecks: a few in a battle. */
  vehicle: { triangles: 14_000, kilobytes: 110 },
  /** Aeroplanes that only pass over: up to four at a time. */
  overhead: { triangles: 6_000, kilobytes: 26 },
  /** One that players sit in, near and far: its cockpit is seen from a hand's breadth, and only a mission fetches it. */
  flown: { triangles: 38_000, kilobytes: 135 },
  /** The enemy's scouts, near and far, in the paints of a mission. */
  scout: { triangles: 18_500, kilobytes: 72 },
  /** Scenery: many in a view. */
  prop: { triangles: 1_500, kilobytes: 12 },
  /** A box of pieces that many kinds of scenery are put together from: what one of those draws is its own test's matter. */
  pieces: { triangles: 5_000, kilobytes: 24 },
  /** All of one place's own pieces in one file, fetched only there. The place's own test holds what is drawn of them. */
  place: { triangles: 26_000, kilobytes: 125 },
  /** All a soldier's clothes, near and far. src/blender-soldier.test.ts holds what one man may draw. */
  clothes: { triangles: 3_000, kilobytes: 40 },
  /** All that is thrown, each kind within what src/blender-bombs.test.ts allows, and a field gun's round. */
  explosives: { triangles: 13_000, kilobytes: 65 },
  /** Every army's and class's helmets and kit in one file. src/soldier-kit-models.test.ts holds what one man may draw. */
  kit: { triangles: 17_000, kilobytes: 110 },
  /** The ways a wall breaks, all in one file: about a tenth of it is drawn for a broken panel. */
  walls: { triangles: 10_000, kilobytes: 100 },
  /** Whole houses and guns past the edge of the field, a box of them for a kind of country. */
  beyond: { triangles: 10_000, kilobytes: 75 },
};
const models: Record<string, keyof typeof limits> = {
  smle: "held",
  scope: "held",
  luger: "held",
  ruby: "held",
  c96: "held",
  mg0815: "held",
  chauchat: "held",
  farquhar: "held",
  mondragon: "held",
  winchester: "held",
  trench_gun: "held",
  mp18: "held",
  bayonet_british: "held",
  bayonet_german: "held",
  bayonet_french: "held",
  melee: "held",
  periscope_frame: "held",
  flame_lance: "held",
  gewehr98: "held",
  webley: "held",
  lewis: "held",
  kar98az: "held",
  mauser1903: "held",
  berthier: "held",
  berthier_carbine: "held",
  lebel: "held",
  tankgewehr: "held",
  patrol_car: "vehicle",
  patrol_car_wreck: "vehicle",
  mark_iv: "vehicle",
  mark_iv_wreck: "vehicle",
  motorcycle: "vehicle",
  motorcycle_wreck: "vehicle",
  a7v: "vehicle",
  a7v_wreck: "vehicle",
  saint_chamond: "vehicle",
  saint_chamond_wreck: "vehicle",
  re8: "overhead",
  be2c: "overhead",
  avro504: "overhead",
  halberstadt: "overhead",
  albatros: "overhead",
  nieuport: "overhead",
  eindecker: "overhead",
  bristol: "vehicle",
  bristol_flown: "flown",
  bristol_french: "flown",
  scout_albatros: "scout",
  scout_black: "scout",
  scout_triplane: "scout",
  scout_brother: "scout",
  bristol_wreck: "vehicle",
  qf18: "vehicle",
  qf18_wreck: "vehicle",
  fk96: "vehicle",
  fk96_wreck: "vehicle",
  m1897: "vehicle",
  m1897_wreck: "vehicle",
  hands: "held",
  explosives: "explosives",
  soldier_parts: "clothes",
  soldier_kit: "kit",
  sandbags: "prop",
  trench: "pieces",
  props: "pieces",
  trees: "pieces",
  railway: "place",
  airship: "place",
  garrison: "place",
  wall_breaks: "walls",
  timber_breaks: "walls",
  far_ruins: "beyond",
  far_town: "beyond",
  far_guns: "beyond",
  far_balloons: "beyond",
  far_railway: "beyond",
  far_country: "beyond",
  far_desert: "beyond",
  far_sea: "beyond",
  far_stumps: "beyond",
  skyline_cloth_hall: "beyond",
  skyline_basilica: "beyond",
  skyline_mons: "beyond",
  skyline_douaumont: "beyond",
};
// The friend's church was not packed by art/pack.py.
const others = ["church.glb"];

it("lists every model file", () => {
  const files = readdirSync("public/models").filter((f) => f.endsWith(".glb") && !others.includes(f));
  expect(files.sort()).toEqual(
    Object.keys(models)
      .map((m) => `${m}.glb`)
      .sort(),
  );
});

it.each(Object.entries(models))("keeps %s within what a %s model may cost", async (name, kind) => {
  const file = readFileSync(`public/models/${name}.glb`),
    parts = await readGlb(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
  const triangles = parts.reduce((n, p) => n + p.indices.length / 3, 0);
  expect(triangles).toBeLessThanOrEqual(limits[kind].triangles);
  expect(file.length / 1024).toBeLessThanOrEqual(limits[kind].kilobytes);
});

it("shows the groups everybody has, or those the address asks for", () => {
  const shown = (address: string) =>
    (["held", "clothes", "vehicles", "ground", "walls", "beyond"] as const).filter((group) => blenderShown(group, address));
  expect(shown("?map=verdun")).toEqual(["held", "clothes", "vehicles", "ground", "beyond"]);
  expect(shown("?blender")).toEqual(["held", "clothes", "vehicles", "ground", "walls", "beyond"]);
  expect(shown("?blender=ground")).toEqual(["ground"]);
  expect(shown("?blender=0")).toEqual([]);
});
