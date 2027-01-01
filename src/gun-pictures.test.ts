import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { expect, test } from "vitest";
import { gunPicture, picturedGuns, pictureFile, pictureFiles } from "./gun-pictures";
import stamps from "./gun-pictures.json";
import { weaponStats } from "./weapon-stats";

test("every gun made in Blender has its picture for the class menu, drawn from the model it has now", () => {
  for (const gun of picturedGuns) {
    for (const alone of [false, true]) expect(existsSync(`public/${gunPicture(gun, alone)}`), gun).toBe(true);
    const models = Buffer.concat(pictureFiles(gun).map((name) => readFileSync(`public/models/${name}.glb`)));
    const now = createHash("sha256").update(models).digest("hex").slice(0, 12);
    expect((stamps as Record<string, string>)[pictureFile(gun)], `${gun} has changed: npm run gun-pictures`).toBe(now);
  }
});

test("every gun a class can carry has a picture", () => {
  const without = weaponStats.filter((w) => w.role !== "emplaced" && !gunPicture(w.name)).map((w) => w.name);
  expect(without).toEqual([]);
});
