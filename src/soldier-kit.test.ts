import { test, expect } from "vitest";
import type * as pc from "playcanvas";
import { modelScene } from "../tools/model-scene";
import { faceParts, factionKit, kitFactions, soldierLookFor, soldierLooks } from "./soldier-kit";
import { modelSurfaceFor } from "./model-surfaces";

test("each army carries its own period kit, with finite sizes and surfaces that are not skin", () => {
  const names = (faction: (typeof kitFactions)[number]) => new Set(factionKit(faction, "#777777", "#555555").map((part) => part.name));
  expect(names("british")).toContain("helmet rivet");
  expect(names("german")).toContain("gas mask canister");
  expect(names("german")).toContain("spade blade");
  expect(names("french")).toContain("musette bag");
  expect(names("french")).toContain("turned coat tail");
  for (const faction of kitFactions) {
    const kit = factionKit(faction, "#777777", "#555555");
    expect(kit.filter((part) => part.name === "ammunition pouch").length).toBeGreaterThanOrEqual(2);
    for (const part of kit) {
      expect([...part.at, ...part.size, ...(part.rotation ?? [])].every(Number.isFinite)).toBe(true);
      expect(Math.min(...part.size)).toBeGreaterThan(0);
      // Kit names must never fall through to the skin tile (e.g. "spade handle" once did).
      expect(modelSurfaceFor(part.name)).not.toBe("skin");
    }
  }
});

test("faces vary by soldier but stay the same for one soldier", () => {
  const looks = new Set(Array.from({ length: 100 }, (_, id) => soldierLookFor(id)));
  expect(looks.size).toBe(soldierLooks.length);
  expect(soldierLookFor(17)).toBe(soldierLookFor(17));
  const moustaches = soldierLooks.map((_, look) => faceParts(look).filter((part) => part.name.startsWith("moustache")).length);
  expect(new Set(moustaches).size).toBeGreaterThan(1);
  for (let look = 0; look < soldierLooks.length; look++) {
    expect(faceParts(look).some((part) => part.name === "nose")).toBe(true);
    expect(faceParts(look).every((part) => part.small)).toBe(true);
  }
});

test.each(["french", "german"] as const)("%s far torso leaves out buttons, brows and other sub-pixel kit", (faction) => {
  const { r, p, destroy } = modelScene(faction);
  try {
    const rig = r.soldiers[0];
    const count = (mesh: pc.Mesh) => {
      const indices: number[] = [];
      mesh.getIndices(indices);
      return indices.length / 3;
    };
    const tag = (detail: string) =>
      rig.upper.tags
        .list()
        .find((t: string) => t.startsWith(`model-${detail}:`))
        .slice(`model-${detail}:`.length);
    const near = r.kitMeshes.get(tag("near")),
      far = r.kitMeshes.get(tag("far"));
    expect(count(far)).toBeLessThan(count(near) * 0.5);
    expect(rig.look).toBe(soldierLookFor(p.id));
    expect(tag("near")).toContain(`look${rig.look}`);
    // A corpse is merged from the soldier's own face, one template per face.
    r.casualtyMesh(p);
    expect([...r.casualtyTemplates.keys()].some((key: string) => key.endsWith(`look${rig.look}`))).toBe(true);
  } finally {
    destroy();
  }
});

test("Mons, August 1914: British service caps and the covered Pickelhaube, no gas masks, steel helmets or trench kit", async () => {
  const { wearsHat } = await import("./soldier-kit");
  const { villageMap } = await import("./village-map");
  const { issuedKits } = await import("./loadout-picker");
  const { emplacedGunName, equipLoadout, kitFor } = await import("./loadouts");
  const { mortarMap } = await import("./mortar");
  expect(villageMap.era).toBe(1914);
  expect(wearsHat("british", 1914) && wearsHat("german", 1914)).toBe(true);
  expect(wearsHat("french", 1914)).toBe(false);
  const british = factionKit("british", "#777777", "#555555", 0, 1914).map((part) => part.name);
  const german = factionKit("german", "#777777", "#555555", 0, 1914).map((part) => part.name);
  expect(british).toContain("cap peak");
  expect(british.some((name) => /helmet/.test(name))).toBe(false);
  expect(german).toContain("pickelhaube spike");
  expect(german.some((name) => /gas mask|helmet/.test(name))).toBe(false);
  expect(modelSurfaceFor("cap peak")).toBe("leather");
  // Neither army had a light machine gun or trench mortar yet; the BEF's guns were Maxims.
  for (const faction of ["british", "german"] as const) {
    const kits = issuedKits(villageMap, faction);
    expect(kits).not.toContain("support");
    expect(kits).not.toContain("mortar");
    expect(kits).not.toContain("antiTank");
    const soldier = { faction } as Parameters<typeof equipLoadout>[0];
    equipLoadout(soldier, "support", kitFor(villageMap));
    expect(soldier.weapon).toBe("serviceRifle");
  }
  expect(mortarMap(villageMap)).toBe(false);
  expect(emplacedGunName("british", 1914)).toBe("Maxim .303");
  expect(emplacedGunName("german", 1914)).toBe("MG 08");
  expect(emplacedGunName("british")).toBe("Vickers");
});

test("Gallipoli armies wear hats, not steel helmets: slouch hats with some lemon squeezers, and the kabalak", async () => {
  const { anzacDress, anzacHat, looksFor, wearsHat } = await import("./soldier-kit");
  expect(wearsHat("anzac") && wearsHat("ottoman")).toBe(true);
  expect(wearsHat("british") || wearsHat("german") || wearsHat("french")).toBe(false);
  const hats = soldierLooks.map((_, look) => anzacDress(look).hat);
  expect(hats.filter((h) => h === "slouch").length).toBeGreaterThan(hats.filter((h) => h === "lemonSqueezer").length);
  expect(hats).toContain("lemonSqueezer");
  expect(soldierLooks.some((_, look) => anzacDress(look).shorts)).toBe(true);
  expect(soldierLooks.some((_, look) => !anzacDress(look).shorts)).toBe(true);
  for (let look = 0; look < soldierLooks.length; look++) {
    const names = new Set(factionKit("anzac", "#777777", "#555555", look).map((part) => part.name));
    expect(names).toContain("hat brim");
    expect(names.has("turned-up hat brim")).toBe(anzacDress(look).hat === "slouch");
    expect(anzacHat(look, "#555555").every((part) => modelSurfaceFor(part.name) === "cloth" || part.small)).toBe(true);
  }
  const ottoman = factionKit("ottoman", "#777777", "#555555").map((part) => part.name);
  expect(ottoman).toContain("kabalak");
  expect(ottoman.some((name) => /helmet|brim/.test(name))).toBe(false);
  // Every army keeps four faces, so a soldier's face index works for all of them.
  for (const faction of kitFactions) expect(looksFor(faction).length).toBe(soldierLooks.length);
  expect(looksFor("ottoman").filter((l) => l.moustache !== "none").length).toBeGreaterThanOrEqual(3);
});

test.each([
  ["anzac", 1],
  ["anzac", 0],
  ["ottoman", 0],
] as const)("%s soldier (face %i) builds with a hat and no steel helmet", async (faction, id) => {
  const { standInKit } = await import("./rendering");
  const { r, p, destroy } = modelScene(faction, id);
  try {
    const rig = r.soldiers[0];
    expect(rig.look).toBe(soldierLookFor(id));
    const names: string[] = [];
    r.people[0].forEach((node: pc.GraphNode) => {
      names.push(node.name);
    });
    expect(names).not.toContain("helmet");
    // ANZAC stand-ins are baked per face, so a distant New Zealander keeps his hat.
    expect(standInKit(p)).toContain(faction === "anzac" ? `|${soldierLookFor(id)}` : "ottoman");
  } finally {
    destroy();
  }
});

test("each army's back kit has its own silhouette and every body part stays finite", async () => {
  const { backKit, uniformParts, bodyFit, headScale } = await import("./soldier-kit");
  const signature = (faction: (typeof kitFactions)[number]) =>
    backKit(faction, "#777777")
      .map((part) => part.name)
      .sort()
      .join();
  expect(new Set(["german", "french", "british", "ottoman"].map((f) => signature(f as (typeof kitFactions)[number]))).size).toBe(4);
  expect(backKit("german", "#777777").filter((part) => part.name === "greatcoat roll").length).toBe(3);
  expect(backKit("french", "#777777").some((part) => part.name === "mess tin gamelle")).toBe(true);
  for (const faction of kitFactions)
    for (const part of [...backKit(faction, "#777777"), ...uniformParts(faction, "#777777", 1)]) {
      expect([...part.at, ...part.size, ...(part.rotation ?? [])].every(Number.isFinite)).toBe(true);
      expect(modelSurfaceFor(part.name)).not.toBe("skin");
    }
  // Life-size limbs are slimmer than the training figures' on the same joints.
  expect(bodyFit(true).upperArm[0]).toBeLessThan(bodyFit(false).upperArm[0]);
  expect(headScale).toBeLessThan(1);
});

test("sculpted shapes face outward and the helmet shells are hollow", async () => {
  const { sculptedHead, stahlhelmShell } = await import("./figure-geometry");
  const head = sculptedHead("near");
  let outward = 0;
  for (let i = 0; i < head.positions.length; i += 3)
    if (head.positions[i] * head.normals[i] + head.positions[i + 1] * head.normals[i + 1] + head.positions[i + 2] * head.normals[i + 2] > 0)
      outward++;
  expect(outward / (head.positions.length / 3)).toBeGreaterThan(0.97);
  // The eye sockets are baked darker than the cheeks.
  expect(Math.min(...head.shade!)).toBeLessThan(0.75);
  // A shell has an inside: some normals point down into the helmet.
  const helmet = stahlhelmShell("near");
  expect(helmet.normals.some((_, i) => i % 3 === 1 && helmet.normals[i] < -0.5)).toBe(true);
});

test.each(kitFactions)("%s limbs keep the names that the first-person view, shadows and stand-ins look for", (faction) => {
  const scene = modelScene(faction);
  try {
    const rig = scene.r.soldiers[0];
    for (const { shoulder, elbow } of rig.arms) {
      expect(shoulder.findByName("upper arm")).toBeTruthy();
      expect(elbow.findByName("forearm")).toBeTruthy();
    }
    for (const { hip, knee } of rig.legs) {
      expect(hip.findByName("thigh")).toBeTruthy();
      expect(knee.findByName("shin")).toBeTruthy();
    }
  } finally {
    scene.destroy();
  }
});
