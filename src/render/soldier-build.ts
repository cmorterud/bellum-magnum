// Building soldiers: the soldier rig, its weapon, kit merging, reuse of
// pooled rigs and the shadow cascades that follow them.
//
// Functions here take the Renderer (src/rendering.ts) as `self` and reach
// other work through its methods, so a test or tool that swaps one method on
// a renderer still sees every call go through it.
import { novelLook } from "../art-look";
import { drawnByNovel, novelPart } from "./novel-soldier";
import { basicComputer } from "../basic-computer";
import { profileOf } from "../graphics-quality";
import { nearCascades, soldierPartCastsShadow } from "../detail-budget";
import { mudLook } from "../uniform-mud";
import { maskKindFor } from "../gas-mask-look";
import {
  anzacDress,
  backKit,
  bodyFit,
  collarTint,
  factionKit,
  uniformParts,
  faceParts,
  headPivot,
  headScale,
  hatLift,
  onTop,
  putteeTint,
  isKitFaction,
  looksFor,
  soldierLookFor,
  wearsHat,
  type KitFaction,
} from "../soldier-kit";
import { modelUV, modelSurfaceFor, type ModelSurface } from "../model-surfaces";
import { bayonetMount, weaponDesign, type WeaponDesign } from "../weapon-design";
import { factions, scoped } from "../loadouts";
import { classOf } from "../soldier-classes";
import { classKitLook } from "../class-kit-look";
import { dress, earnedKitParts, personalKit, personalKitSig, rankParts } from "../personal-kit";
import type { CharacterShape } from "../character-geometry";
import { crowdingKit, kitOccluders, kitShade } from "../figure-geometry";
import { detailedRifleParts, detailedBoltParts, type RifleShape } from "../rifle-geometry";
import { armLengths, weaponMount } from "../weapons";
import { soldierStyle } from "../soldier-presentation";
import { sightHeight } from "../player-view";
import * as pc from "playcanvas";
import { rehang } from "../engine/render/batched-part";
import { underCloak } from "../cloak-geometry";
import type { Soldier } from "../sim-types";
import type { V3 } from "../engine/vec";
import type { Renderer } from "../rendering";
import {
  actorBody,
  actorKit,
  color,
  cornerSphere,
  farModel,
  shadowCascadeCovers,
  shadowCascadeDue,
  shadowCascadeEvery,
  shadowCascadeReuse,
  rifleShown,
  showRifle,
  wornClass,
  type SoldierRig,
} from "./shared";
import { bareLeg, trouserLeg } from "./soldier-legs";

export function easeLocalHandover(self: Renderer, source: string, at: V3, reset: boolean, dt: number): V3 {
  const h = self.localHandover,
    o = h.offset;
  if (reset || !h.source) o.x = o.y = o.z = 0;
  else if (source !== h.source) {
    const gx = h.last.x - at.x,
      gy = h.last.y - at.y,
      gz = h.last.z - at.z;
    if (Math.hypot(gx, gy, gz) < 1.5) {
      o.x = gx;
      o.y = gy;
      o.z = gz;
    } else o.x = o.y = o.z = 0;
  } else {
    const keep = Math.exp(-14 * Math.max(0, dt));
    o.x *= keep;
    o.y *= keep;
    o.z *= keep;
  }
  h.source = source;
  const out = { x: at.x + o.x, y: at.y + o.y, z: at.z + o.z };
  h.last = out;
  return out;
}

export function createSoldier(self: Renderer, p: Soldier, worn = classOf(p)) {
  const root = self.joint(`soldier-${p.id}`, self.app.root);
  root.setPosition(p.x, p.y, p.z);
  root.setEulerAngles(0, (-p.yaw * 180) / Math.PI, 0);
  const body = self.joint("body", root, 0, 0.94);
  const hips = self.joint("hips", body);
  const upper = self.joint("upper body", body, 0, 0.08);
  const faction = factions[p.faction ?? (p.team === "blue" ? "trainingBlue" : "trainingRed")];
  const novel = novelLook();
  const refined = isKitFaction(p.faction),
    look = soldierLookFor(p.id);
  const shirt = faction.shirt,
    trousers = faction.trousers;
  const equipment = "#68634d",
    skin = refined ? looksFor(p.faction)[look].skin : "#bba185",
    leather = "#403b30";
  const part = (
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    parent: pc.Entity,
    shape: CharacterShape = "soft",
    coarse = false,
    surface: ModelSurface = modelSurfaceFor(name),
  ) => {
    const shaped: Record<string, CharacterShape> = {
      torso: "coat",
      "upper arm": "sleeve",
      forearm: "foresleeve",
      thigh: shape === "shortLeg" ? shape : "breech",
      shin: shape === "calf" ? shape : "trouser",
      boot: "ankleBoot",
      puttee: "puttee",
      head: "sculptHead",
      backpack: "pouch",
      "ammunition pouch": "pouch",
      helmet: p.faction === "french" ? "adrian" : p.faction === "british" ? "brodie" : "stahlhelm",
    };
    if (novel && refined) {
      [w, h, d, y] = novelPart(name, w, h, d, y);
    }
    // The head and all it wears (helmet, hat, face, gas mask) are drawn at
    // life size: the whole group shrinks about the middle of the head.
    if (headParents.has(parent) && y > 0.55) {
      x *= headScale;
      if (refined && parent === upper && onTop(y)) y += hatLift;
      y = headPivot + (y - headPivot) * headScale;
      z *= headScale;
      w *= headScale;
      h *= headScale;
      d *= headScale;
    }
    return self.organic(
      name,
      x,
      y,
      z,
      w,
      h,
      d,
      c,
      parent,
      refined ? (shaped[name] ?? shape) : shape,
      refined ? surface : undefined,
      coarse,
    );
  };
  const headParents = new Set<pc.Entity>([upper]);
  // Life-size limbs for the national armies (src/soldier-kit.ts bodyFit);
  // the training figures keep their chunkier pattern.
  const fit = bodyFit(refined);
  part("pelvis", 0, -0.015, 0, ...fit.pelvis, trousers, hips);
  part("torso", 0, 0.25, 0, ...fit.torso, shirt, upper, "tunic");
  if (!refined) part("vest", 0, 0.27, -0.166, 0.39, 0.34, 0.035, equipment, upper, "tunic");
  // The national armies carry their own back kit (soldier-kit.ts backKit). A
  // cloak (src/render/cloaks.ts) hangs where a pack would be, so its wearer has none.
  if (!refined && !self.cloaksOn) part("backpack", 0, 0.27, 0.22, 0.32, 0.36, 0.17, equipment, upper, "tunic");
  // The throat sits in the shadow of the chin.
  part("neck", 0, refined ? 0.535 : 0.53, refined ? 0.005 : 0, ...fit.neck, skin, upper, refined ? "throat" : "limb");
  part("head", 0, 0.66, -0.005, 0.255, 0.32, 0.27, skin, upper, "head");
  if (!refined) part("nose", 0, 0.665, -0.145, 0.043, 0.067, 0.075, skin, upper);
  if (!refined) part("chin", 0, 0.55, -0.075, 0.14, 0.075, 0.12, skin, upper);
  for (const side of [-1, 1]) {
    // Life-size armies: a flatter ear set close to the head; the eyes are
    // face kit (soldier-kit.ts faceParts).
    if (refined) {
      part("ear", side * 0.126, 0.668, 0.012, 0.026, 0.075, 0.052, skin, upper).setLocalEulerAngles(0, side * -14, 0);
      continue;
    }
    part("ear", side * 0.131, 0.665, 0, 0.045, 0.085, 0.06, skin, upper);
    part("eye", side * 0.052, 0.695, -0.132, 0.025, 0.012, 0.012, "#444236", upper);
  }
  const helmetTint = faction.helmet;
  const brodie = p.faction === "british" && refined;
  // Hats and the kabalak are kit parts (src/soldier-kit.ts), not a shaped helmet.
  const hat = wearsHat(p.faction, self.map.era);
  if (hat) {
    /* drawn with the faction kit below */
  } else if (brodie) part("helmet", 0, 0.79, -0.008, 0.47, 0.19, 0.5, helmetTint, upper, "helmet");
  else
    part(
      "helmet",
      0,
      refined ? (p.faction === "french" ? 0.803 : 0.83) : 0.83,
      0,
      refined ? 0.41 : 0.375,
      refined ? 0.28 : 0.2,
      refined ? 0.47 : 0.395,
      helmetTint,
      upper,
      "helmet",
    );
  if (!refined)
    part(
      "helmet brim",
      0,
      0.752,
      -0.012,
      p.faction === "german" ? 0.39 : p.faction === "french" ? 0.41 : 0.465,
      p.faction === "german" ? 0.12 : 0.035,
      0.475,
      helmetTint,
      upper,
      "disc",
    );
  if (!refined) part("helmet band", 0, 0.77, 0, 0.378, 0.028, 0.398, leather, upper, "disc");
  if (p.faction === "french") {
    if (refined) part("Adrian helmet crest", 0, 0.781, 0, 0.036, 0.37, 0.386, helmetTint, upper, "adrianCrest");
    else part("Adrian helmet crest", 0, 0.91, 0, 0.04, 0.08, 0.33, helmetTint, upper);
  }
  if (refined) {
    for (const side of [-1, 1]) {
      // (No chin straps: most men wore them up over the brim, and hanging
      // down the cheeks they read as rods at any distance.)
      // The tunic's turned-down collar points, either side of the throat.
      part("turned coat collar", side * 0.05, 0.478, -0.122, 0.07, 0.075, 0.026, shirt, upper, "pouch").setLocalEulerAngles(
        -18,
        side * -20,
        side * 30,
      );
    }
    // The collar stands round the neck, the national dye for its facing.
    part("collar", 0, 0.49, 0.005, 0.165, 0.075, 0.155, collarTint(p.faction as KitFaction, shirt), upper, "limb");
    // A single short hem overlaps the waist. Separate thigh-shaped panels
    // stayed vertical during the gait and looked like extra dangling legs.
    part(
      "coat hem",
      0,
      0.008,
      0,
      0.53,
      p.faction === "french" ? 0.194 : p.faction === "british" ? 0.165 : 0.18,
      0.36,
      shirt,
      hips,
      "coatHem",
    );
    for (let i = 0; i < 5; i++)
      part(
        "coat button",
        p.faction === "french" ? 0.045 : 0,
        0.09 + i * 0.073,
        -0.187,
        0.018,
        0.009,
        0.018,
        "#515345",
        upper,
        "disc",
      ).setLocalEulerAngles(90, 0, 0);
    part("belt buckle", 0, 0.025, -0.201, 0.085, 0.057, 0.022, "#767867", upper, "pouch");
    const own = personalKit(p);
    const back = p.weapon === "flamethrower" || self.cloaksOn ? [] : backKit(p.faction as KitFaction, shirt);
    for (const kit of [
      ...factionKit(p.faction as KitFaction, shirt, helmetTint, look, self.map.era),
      ...uniformParts(p.faction as KitFaction, shirt, look),
      ...back,
      ...classKitLook(worn, p.faction as KitFaction, hat),
      // A player's rank and earned kit (src/personal-kit.ts).
      ...(own
        ? [...rankParts(p.faction as KitFaction, own.rank), ...earnedKitParts(p.faction as KitFaction, worn, hat, own.worn, own.ribbons)]
        : []),
      ...faceParts(look, p.faction),
    ]) {
      if (self.cloaksOn && underCloak(kit)) continue;
      if (novel && !drawnByNovel(kit)) continue;
      const e = part(
        kit.name,
        ...kit.at,
        ...kit.size,
        kit.tint,
        kit.parent === "hips" ? hips : upper,
        kit.shape,
        Math.max(...kit.size) < 0.13,
      );
      if (kit.rotation) e.setLocalEulerAngles(...kit.rotation);
      if (kit.small) e.tags.add("far-omit");
    }
  }
  part("web belt", 0, 0.025, 0, 0.56, 0.075, 0.38, equipment, upper, "disc");
  for (const side of [-1, 1]) {
    if (refined) part("webbing strap", side * 0.15, 0.275, -0.105, 0.04, 0.42, 0.14, "#8b8061", upper, "strap");
    else part("webbing strap", side * 0.16, 0.28, -0.169, 0.038, 0.41, 0.027, "#8b8061", upper, "limb");
    if (!refined) part("ammunition pouch", side * 0.2, 0.07, -0.205, 0.12, 0.16, 0.1, "#817152", upper, "tunic");
  }
  if (!refined && !self.cloaksOn) {
    part("pack flap", 0, 0.405, 0.29, 0.29, 0.1, 0.04, "#8a8166", upper);
    const blanket = part("rolled blanket", 0, 0.52, 0.23, 0.13, 0.42, 0.13, "#79745d", upper, "limb");
    blanket.setLocalEulerAngles(0, 0, 90);
  }
  // ANZAC shirt sleeves are rolled above the elbow, and some men wear shorts.
  const anzac = p.faction === "anzac" && refined,
    shorts = anzac && anzacDress(look).shorts;
  const mud = mudLook(self.map),
    mudPatches: NonNullable<SoldierRig["mudPatches"]> = [];
  const legs = [-1, 1].map((side) => {
    const hip = self.joint("hip", hips, side * 0.145);
    const knee = self.joint("knee", hip, 0, -0.42);
    if (shorts) bareLeg(part, fit, hip, knee, trousers, skin);
    else trouserLeg(part, fit, hip, knee, trousers, refined ? putteeTint(p.faction as KitFaction, trousers) : undefined);
    const ankle = self.joint("ankle", knee, 0, -0.4);
    part("boot", 0, refined ? -0.025 : -0.04, refined ? -0.06 : -0.065, ...fit.boot, leather, ankle);
    if (mud) {
      // Shin: boot top to knee. Thigh: its lower half (kneeling, wading).
      for (const [parent, bottom, height, w, d, thigh] of [
        [knee, -0.4, 0.4, 0.21, 0.235, false],
        [hip, -0.42, 0.24, 0.245, 0.27, true],
      ] as const) {
        const patch = self.organic("mud", 0, bottom + height / 2, 0, w, height, d, mud.color, parent, "limb");
        patch.tags.add("far-omit", "wound-patch");
        const scale = patch.getLocalScale().clone();
        patch.setLocalScale(0, 0, 0);
        mudPatches.push({ part: patch, scale, bottom, height, thigh });
      }
    }
    return { hip, knee, ankle };
  });
  const arms = [-1, 1].map((side) => {
    const support = side < 0;
    const shoulder = self.joint("shoulder", upper, support ? -0.27 : 0.29, 0.41, support ? -0.12 : 0);
    part("shoulder cap", refined ? side * -0.02 : 0, refined ? 0.005 : 0, 0, ...fit.shoulder, shirt, shoulder);
    part("upper arm", 0, -armLengths.upper / 2, 0, fit.upperArm[0], armLengths.upper + 0.045, fit.upperArm[1], shirt, shoulder, "limb");
    part("team armband", 0, -0.12, 0, ...fit.armband, self.shownTeam(p) === "blue" ? "#428fae" : "#b45e4c", shoulder, "disc");
    const elbow = self.joint("elbow", shoulder, 0, -armLengths.upper);
    if (anzac)
      part("rolled sleeve", 0, -armLengths.upper + 0.035, 0, fit.upperArm[0] * 1.1, 0.075, fit.upperArm[1] * 1.1, shirt, shoulder, "pouch");
    part("elbow joint", 0, 0, 0, ...fit.elbow, anzac ? skin : shirt, elbow, "soft", refined);
    part(
      "forearm",
      0,
      -armLengths.forearm / 2 + (refined ? 0.02 : 0),
      0,
      fit.forearm[0] * (anzac ? 0.88 : 1),
      armLengths.forearm + (refined ? 0 : 0.04),
      fit.forearm[1] * (anzac ? 0.88 : 1),
      anzac ? skin : shirt,
      elbow,
      "limb",
      false,
      anzac ? "skin" : undefined,
    );
    if (p.unarmed) part("relaxed hand", 0, -armLengths.forearm - 0.035, 0, 0.095, 0.14, 0.065, skin, elbow, "limb");
    else if (!support && !refined) part("hand", 0, -armLengths.forearm, 0, 0.115, 0.15, 0.145, skin, elbow);
    if (!p.unarmed && !support && refined) self.gripHand("hand", elbow, "right").setLocalPosition(0, -armLengths.forearm, 0);
    if (refined && !anzac)
      part("sleeve cuff", 0, -armLengths.forearm + 0.062, 0, fit.forearm[0] * 0.95, 0.06, fit.forearm[1] * 0.95, shirt, elbow, "pouch");
    return { shoulder, elbow };
  });
  const heldGrenade = self.joint("held grenade", arms[1].elbow, 0, -armLengths.forearm - 0.055, -0.025);
  part("held grenade body", 0, 0, 0, 0.07, 0.11, 0.07, "#3e4236", heldGrenade, "limb");
  heldGrenade.setLocalScale(0, 0, 0);
  // The weapon is its own piece (buildWeapon) in the soldier-weapons batch:
  // a weapon change swaps only it (swapWeapon), not the whole soldier.
  const previousGroup = self.batchGroup;
  if (self.weaponBatches?.length && previousGroup !== -1) self.batchGroup = self.weaponBatchFor(p.id);
  const { rifle, design, supportHand, bolt, magazine, reloadMagazine } = self.buildWeapon(p, upper, arms, part, refined, skin);
  // As built, so a swap can set this weapon aside and take it up again.
  const heldFresh = freshPose([rifle, supportHand, bolt, magazine, reloadMagazine]);
  // The sidearm too, built now and set aside: the first draw of the pistol
  // then takes it up instead of regenerating the weapon batch (~17 ms).
  const sidearm = self.batchGroup !== previousGroup ? sidearmOf(p) : undefined;
  const spare = sidearm && spareWeapon(self.buildWeapon(sidearm, upper, arms, part, refined, skin));
  self.batchGroup = previousGroup;
  if (p.unarmed) for (const component of heldGrenade.findComponents("render")) component.entity.removeComponent("render");
  if (self.app.graphicsDevice) self.mergeSoldierKit(upper, p, refined ? look : undefined, worn);
  // The gas mask, each army's own (src/gas-mask-look.ts): a joint of its
  // own, scaled away while it is not worn, so masking never rebuilds the
  // soldier's batched kit.
  const gasMask = self.joint("gas mask", upper),
    maskKind = maskKindFor(p.faction, p.team);
  headParents.add(gasMask);
  if (maskKind === "sbr") {
    // Small box respirator: khaki rubberised facepiece, glass eyepieces, the
    // corrugated hose down to the box's haversack worn high on the chest.
    part("mask facepiece", 0, 0.635, -0.07, 0.25, 0.275, 0.2, "#6a6648", gasMask, "head");
    for (const side of [-1, 1])
      part("mask eyepiece", side * 0.057, 0.69, -0.168, 0.074, 0.026, 0.074, "#a9b7ae", gasMask, "disc").setLocalEulerAngles(90, 0, 0);
    part("mask hose", -0.035, 0.45, -0.215, 0.042, 0.25, 0.042, "#34352b", gasMask, "limb").setLocalEulerAngles(-8, 0, -16);
    part("respirator haversack", 0, 0.3, -0.215, 0.27, 0.16, 0.09, "#7d7656", gasMask, "pouch");
  } else if (maskKind === "gummimaske") {
    // Gummimaske / Ledermaske: dark oiled leather, small round eyepieces,
    // the filter drum screwed straight onto the snout.
    part("mask facepiece", 0, 0.635, -0.075, 0.245, 0.27, 0.2, "#3d3226", gasMask, "head");
    for (const side of [-1, 1])
      part("mask eyepiece", side * 0.054, 0.69, -0.168, 0.064, 0.03, 0.064, "#b4b298", gasMask, "disc").setLocalEulerAngles(90, 0, 0);
    part("mask filter drum", 0, 0.56, -0.225, 0.1, 0.085, 0.1, "#5f6350", gasMask, "limb").setLocalEulerAngles(68, 0, 0);
  } else {
    // French M2: a soaked gauze pad under a waterproof cover, no canister,
    // yellowish celluloid eyepieces sewn into the cloth.
    part("mask facepiece", 0, 0.63, -0.075, 0.26, 0.285, 0.2, "#6f7464", gasMask, "head");
    part("mask pad", 0, 0.575, -0.165, 0.18, 0.12, 0.08, "#646a5a", gasMask, "soft");
    for (const side of [-1, 1])
      part("mask eyepiece", side * 0.058, 0.69, -0.168, 0.078, 0.024, 0.072, "#cdbd84", gasMask, "disc").setLocalEulerAngles(90, 0, 0);
  }
  gasMask.setLocalScale(0, 0, 0);
  // Wounds darken the cloth: a patch per mark, moved onto the wound and shown
  // only once there is one. Each stays its own bone in the actor batch.
  // The tunic's own colour, soaked dark: no red.
  const darkCloth =
    "#" +
    [1, 3, 5]
      .map((i) =>
        Math.round(parseInt(shirt.slice(i, i + 2), 16) * 0.5)
          .toString(16)
          .padStart(2, "0"),
      )
      .join("");
  const woundPatches = Array.from({ length: 3 }, () => {
    const part = self.organic("wound patch", 0, 0.3, -0.2, 0.13, 0.14, 0.035, darkCloth, upper, "soft");
    part.tags.add("far-omit", "wound-patch");
    const scale = part.getLocalScale().clone();
    part.setLocalScale(0, 0, 0);
    return { part, scale };
  });
  self.people.push(root);
  self.soldiers.push({
    woundPatches,
    mudPatches,
    gasMask,
    maskShown: 0,
    body,
    design,
    hips,
    upper,
    legs,
    arms,
    rifle,
    supportHand,
    bolt,
    magazine,
    reloadMagazine,
    magazineScale: magazine.getLocalScale().clone(),
    reloadMagazineScale: reloadMagazine.getLocalScale().clone(),
    weaponKey: keepsSpare(p) ? spareKey(p) : undefined,
    heldFresh,
    ...(sidearm && spare && { spareWeapons: new Map([[spareKey(sidearm), spare]]) }),
    style: soldierStyle(p.id),
    look: refined ? look : undefined,
    heldGrenade,
    forward: 0,
    sideways: 0,
    deathAt: null,
    remnantCreated: false,
    x: p.x,
    z: p.z,
    phase: p.id * 1.7,
    motion: 0,
    sprint: 0,
    crouch: 0,
    alive: p.hp > 0,
  });
  // The human's own soldier keeps its separate parts: they are the pattern
  // the first-person rifle is cloned from.
  if (p.id !== self.localPlayerId) {
    const legJoints = legs.flatMap((leg) => [leg.hip, leg.knee, leg.ankle]),
      armJoints = arms.flatMap((arm) => [arm.shoulder, arm.elbow]);
    self.mergeRigidParts(
      root,
      new Set<pc.GraphNode>([
        body,
        hips,
        upper,
        rifle,
        supportHand,
        bolt,
        magazine,
        reloadMagazine,
        heldGrenade,
        ...legJoints,
        ...armJoints,
        ...woundPatches.map((w) => w.part),
        ...mudPatches.map((m) => m.part),
        ...(spare ? [spare.rifle, spare.supportHand, spare.bolt, spare.magazine, spare.reloadMagazine] : []),
      ]),
    );
  }
  settleSoldierShadows(root);
  if (spare) setAside(spare);
}

// Full rigs cast into the near shadow cascades only, and their small kit
// casts none (src/detail-budget.ts). Run on the parts before they batch.
export function settleSoldierShadows(root: pc.Entity) {
  for (const render of root.findComponents("render") as pc.RenderComponent[]) {
    render.shadowCascadeMask = nearCascades;
    if (!soldierPartCastsShadow(render.entity.name)) render.castShadows = false;
  }
}

// A weapon built for a soldier and set aside, scaled away, while he holds
// another: a soldier who swaps back (rifle to pistol and back again) takes it
// up again without the weapon batch being regenerated, which cost ~50 ms.
export type SpareWeapon = ReturnType<Renderer["buildWeapon"]> & {
  magazineScale: pc.Vec3;
  reloadMagazineScale: pc.Vec3;
  // Local transforms of the moving parts as built, put back on reuse.
  fresh: { node: pc.GraphNode; position: pc.Vec3; rotation: pc.Quat; scale: pc.Vec3 }[];
};
// Weapons built during the battle that a soldier keeps set aside. Those he
// came with always stay: dropping one makes its large batch again.
const takenSpares = 1;
const isTaken = (self: Renderer, spare: SpareWeapon) =>
  (spare.rifle.findComponents("render") as pc.RenderComponent[]).some((r) => self.takenBatches?.includes(r.batchGroupId));
export const spareTag = "spare-weapon";
// True for a node under a weapon set aside (casualty and stand-in bakes skip it).
export const isSpareWeapon = (node: pc.GraphNode) => (node as pc.Entity).tags?.has(spareTag) ?? false;
const spareKey = (p: Soldier) => `${p.weapon}-${p.weaponId}${p.unarmed ? "-unarmed" : ""}`;
// The flamethrower puts its tanks and hose on the back, outside the weapon.
const keepsSpare = (p: Pick<Soldier, "weapon">) => p.weapon !== "flamethrower";

// The pistol a soldier with another weapon in hand can draw. The page's
// copies of soldiers carry no inventory, so it comes from the army's kit.
function sidearmOf(p: Soldier): Soldier | undefined {
  if (p.weapon === "pistol" || p.unarmed || !keepsSpare(p)) return undefined;
  const pistol = factions[p.faction as keyof typeof factions]?.pistol;
  return pistol ? { ...p, weapon: "pistol", weaponId: pistol } : undefined;
}
function spareWeapon(made: ReturnType<Renderer["buildWeapon"]>): SpareWeapon {
  return {
    ...made,
    magazineScale: made.magazine.getLocalScale().clone(),
    reloadMagazineScale: made.reloadMagazine.getLocalScale().clone(),
    fresh: freshPose([made.rifle, made.supportHand, made.bolt, made.magazine, made.reloadMagazine]),
  };
}
// Scaled away (not disabled: that would regenerate the batch) and tagged.
function setAside(spare: Pick<SpareWeapon, "rifle" | "reloadMagazine">) {
  for (const node of [spare.rifle, spare.reloadMagazine]) {
    node.setLocalScale(0, 0, 0);
    node.tags.add(spareTag);
  }
}

function freshPose(nodes: pc.GraphNode[]): SpareWeapon["fresh"] {
  return nodes.map((node) => ({
    node,
    position: node.getLocalPosition().clone(),
    rotation: node.getLocalRotation().clone(),
    scale: node.getLocalScale().clone(),
  }));
}

// Gives a soldier who is up the weapon and kit he has now (`visible` holds the
// old weapon until a change is half done). Only a change of kit, as at a new
// life, makes his whole model and the soldiers' batch again.
export function refitSoldier(self: Renderer, p: Soldier, visible: Soldier) {
  // Dead actors keep the kit actually rendered at death while setup waits.
  if (p.hp <= 0) return;
  const previousKit = self.actorKits.get(p.id),
    worn = wornClass(p, previousKit),
    kit = actorKit(visible, worn);
  self.actorKits.set(p.id, kit);
  if (previousKit === undefined || previousKit === kit) return;
  if (previousKit.endsWith("-unarmed") === !!visible.unarmed && actorBody(previousKit) === actorBody(kit) && self.weaponBatches?.length)
    self.swapWeapon(visible);
  else {
    const old = self.people[p.id],
      { downedFrom, lowPose } = self.soldiers[p.id];
    self.batchGroup = self.actorBatchFor(p.id);
    dress(p.id);
    self.actorKits.set(p.id, actorKit(visible, worn));
    self.createSoldier(visible, worn);
    self.people[p.id] = self.people.pop()!;
    self.soldiers[p.id] = Object.assign(self.soldiers.pop()!, { downedFrom, lowPose });
    old.destroy();
    self.batchGroup = -1;
    self.app.batcher!.generate([self.actorBatchFor(p.id), self.weaponBatchFor(p.id)]);
    self.boundSoldiers(p.id);
  }
  if (p.id === self.localPlayerId) self.createFirstPersonRig(p.faction);
}

// A new weapon in the same soldier's hands: the old weapon is set aside (or
// its parts go), the new one is taken from the spares or built in place, and
// only a newly built weapon regenerates that weapon group.
export function swapWeapon(self: Renderer, p: Soldier) {
  const rig = self.soldiers[p.id];
  if (!rig) return;
  const refined = isKitFaction(p.faction),
    look = soldierLookFor(p.id);
  const skin = refined ? looksFor(p.faction as KitFaction)[look].skin : "#bba185";
  const part = (
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    parent: pc.Entity,
    shape: CharacterShape = "soft",
    coarse = false,
  ) => self.organic(name, x, y, z, w, h, d, c, parent, shape, refined ? modelSurfaceFor(name) : undefined, coarse);
  // The new weapon starts from the shoulder, as one built with it would.
  rig.carry = undefined;
  const shown = rifleShown(rig),
    rifleScale = rig.rifle.getLocalScale().clone();
  const position = rig.rifle.getLocalPosition().clone(),
    rotation = rig.rifle.getLocalRotation().clone();
  const reloadScale = rig.reloadMagazine.getLocalScale().clone(),
    magazineScale = rig.magazine.getLocalScale().clone();
  const magazineHidden = magazineScale.x === 0;
  rig.spareWeapons ??= new Map();
  const spares = rig.spareWeapons;
  // Take the new weapon from the spares first, so setting the old one aside
  // cannot push it out.
  const key = spareKey(p);
  const spare = keepsSpare(p) ? spares.get(key) : undefined;
  if (spare) spares.delete(key);
  // Set the old weapon aside when it can be taken up again, else drop it.
  const oldKey = rig.weaponKey;
  if (oldKey !== undefined && rig.heldFresh && !spares.has(oldKey)) {
    setAside(rig);
    spares.set(oldKey, {
      rifle: rig.rifle,
      design: rig.design,
      supportHand: rig.supportHand,
      bolt: rig.bolt,
      magazine: rig.magazine,
      reloadMagazine: rig.reloadMagazine,
      magazineScale: rig.magazineScale,
      reloadMagazineScale: rig.reloadMagazineScale,
      fresh: rig.heldFresh,
    });
    // The oldest goes once there are too many (Map keeps insertion order).
    const taken = [...spares].filter(([, spare]) => isTaken(self, spare));
    for (const [key, spare] of taken.slice(0, Math.max(0, taken.length - takenSpares))) {
      spares.delete(key);
      spare.rifle.destroy();
      spare.reloadMagazine.destroy();
    }
  } else {
    rig.rifle.destroy();
    rig.reloadMagazine.destroy();
  }
  let built: SpareWeapon;
  if (spare) {
    for (const node of [spare.rifle, spare.reloadMagazine]) node.tags.remove(spareTag);
    for (const pose of spare.fresh) {
      pose.node.setLocalPosition(pose.position);
      pose.node.setLocalRotation(pose.rotation);
      pose.node.setLocalScale(pose.scale);
    }
    built = spare;
  } else {
    const previousGroup = self.batchGroup;
    self.batchGroup = self.takenBatchFor(p.id);
    let made: ReturnType<Renderer["buildWeapon"]>;
    try {
      made = self.buildWeapon(p, rig.upper, rig.arms, part, refined, skin);
    } finally {
      self.batchGroup = previousGroup;
    }
    built = spareWeapon(made);
  }
  Object.assign(rig, {
    rifle: built.rifle,
    design: built.design,
    supportHand: built.supportHand,
    bolt: built.bolt,
    magazine: built.magazine,
    reloadMagazine: built.reloadMagazine,
    magazineScale: built.magazineScale,
    reloadMagazineScale: built.reloadMagazineScale,
    weaponKey: keepsSpare(p) ? key : undefined,
    heldFresh: built.fresh,
  });
  // Carry over the pose the animation last gave the old weapon.
  built.rifle.setLocalPosition(position);
  built.rifle.setLocalRotation(rotation);
  if (!shown) built.rifle.setLocalScale(rifleScale);
  if (magazineHidden) built.magazine.setLocalScale(0, 0, 0);
  if (reloadScale.x === 0) built.reloadMagazine.setLocalScale(0, 0, 0);
  if (spare) return;
  // The player's own stays in parts, as createSoldier leaves it.
  if (self.app.graphicsDevice && p.id !== self.localPlayerId)
    self.mergeRigidParts(
      built.rifle,
      new Set<pc.GraphNode>([built.rifle, built.supportHand, built.bolt, built.magazine, built.reloadMagazine]),
    );
  settleSoldierShadows(built.rifle);
  self.app.batcher!.generate([self.takenBatchFor(p.id)]);
  self.boundSoldiers(p.id);
}

// Open sights: a thin blade on its ramp at the muzzle, and a small V at the
// rear on whatever that weapon carries it on. Both meet the weapon's sight
// line, so the blade's tip stands in the V when it is aimed.
function buildSights(self: Renderer, rifle: pc.Entity, design: WeaponDesign) {
  const line = design.sight ?? sightHeight,
    ramp = line - 0.0525;
  self.riflePart("front sight base", 0, 0.025 + ramp / 2, design.front, 0.017, ramp, 0.04, "steel", rifle, "buttplate");
  self.riflePart("front sight", 0, line - 0.0175, design.front, 0.0068, 0.035, 0.014, "steel", rifle, "slot");
  // Worn bright at the tip, where it is looked at.
  self.riflePart("front sight tip", 0, line - 0.002, design.front + 0.001, 0.0072, 0.0045, 0.015, "edge", rifle, "slot");
  // A shotgun is pointed along its barrel by the bead alone.
  if (design.kind === "shotgun") {
    self.riflePart("bead", 0, line - 0.002, design.front, 0.008, 0.008, 0.008, "brass", rifle, "knob");
    return;
  }
  const [width, height] =
    design.kind === "pistol"
      ? [0.023, 0.013]
      : design.kind === "machineGun"
        ? [0.038, 0.02]
        : design.kind === "smg"
          ? [0.029, 0.017]
          : [0.038, 0.02];
  // The bottom of the V lies 5 mm (3 on a pistol) under the line.
  const under = design.kind === "pistol" ? 0.003 : 0.005,
    y = line - under - height * 0.12,
    foot = y - height / 2;
  self.riflePart("rear sight notch", 0, y, design.rear, width, height, 0.008, "steel", rifle, "notch");
  if (design.kind === "serviceRifle") {
    // A tangent sight: the leaf hinged at its front and raised on its slide.
    const seat = 0.062,
      length = 0.09,
      rise = foot + 0.004 - seat;
    self.riflePart("rear sight bed", 0, seat - 0.006, design.rear - 0.04, 0.03, 0.02, 0.12, "steel", rifle, "slot");
    self
      .riflePart(
        "rear sight leaf",
        0,
        seat + rise / 2,
        design.rear - length / 2,
        0.02,
        0.005,
        Math.hypot(length, rise),
        "steel",
        rifle,
        "slot",
      )
      .setLocalEulerAngles((-Math.atan2(rise, length) * 180) / Math.PI, 0, 0);
    self.riflePart(
      "rear sight slide",
      0,
      seat + rise * 0.3,
      design.rear - length * 0.45,
      0.028,
      rise * 0.75,
      0.014,
      "steel",
      rifle,
      "slot",
    );
  } else if (foot > 0.058)
    // Down to the receiver or frame, deep enough to look cut from it.
    self.riflePart("rear sight stem", 0, foot - 0.008, design.rear, width * 0.7, 0.02, 0.014, "steel", rifle, "slot");
}

// The carried weapon: its parts, bolt, magazines and the support hand that
// grips it. Nothing else of the soldier depends on which weapon he holds.
export function buildWeapon(
  self: Renderer,
  p: Soldier,
  upper: pc.Entity,
  arms: { shoulder: pc.Entity; elbow: pc.Entity }[],
  part: (
    name: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    parent: pc.Entity,
    shape?: CharacterShape,
    coarse?: boolean,
  ) => pc.Entity,
  refined: boolean,
  skin: string,
) {
  const rifle = self.joint("weapon", upper, weaponMount.x, weaponMount.y, weaponMount.z);
  const design = weaponDesign(p);
  const service = p.weapon === "serviceRifle",
    gunner = p.weapon === "machineGun";
  if (design) {
    for (const spec of design.parts) {
      const piece = self.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, rifle, spec.shape);
      if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
    }
  } else if (p.weapon === "flamethrower") {
    // The Wex lance: a steel tube with the fuel valve at the back, a wooden
    // grip under it and another forward, the igniter box under the nozzle
    // and the armoured hose running back from the valve to the tanks.
    const lance = (
      name: string,
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      tint: string,
      shape: RifleShape,
      rotation?: [number, number, number],
    ) => {
      const e = self.riflePart(name, x, y, z, w, h, d, tint, rifle, shape);
      if (rotation) e.setLocalEulerAngles(...rotation);
      return e;
    };
    lance("flame lance", 0, 0.025, -0.24, 0.034, 0.62, 0.034, "steel", "barrel", [90, 0, 0]);
    lance("flame lance sleeve", 0, 0.025, -0.04, 0.046, 0.2, 0.046, "steel", "shroud", [90, 0, 0]);
    lance("flame nozzle", 0, 0.025, -0.565, 0.052, 0.07, 0.052, "edge", "barrel", [90, 0, 0]);
    lance("flame nozzle collar", 0, 0.025, -0.52, 0.06, 0.02, 0.06, "steel", "shroud", [90, 0, 0]);
    lance("flame igniter box", 0, -0.022, -0.5, 0.036, 0.04, 0.075, "dark", "slot");
    lance("flame igniter wire", 0.014, -0.008, -0.32, 0.006, 0.34, 0.006, "brass", "pin", [90, 0, 0]);
    lance("flame valve body", 0, 0.03, 0.09, 0.055, 0.065, 0.1, "steel", "slot");
    lance("flame valve wheel", 0.04, 0.05, 0.09, 0.06, 0.01, 0.06, "edge", "sling", [0, 90, 0]);
    lance("flame valve stem", 0.025, 0.05, 0.09, 0.012, 0.03, 0.012, "steel", "pin", [0, 0, 90]);
    lance("flame grip", 0, -0.08, 0.05, 0.042, 0.18, 0.062, "walnut", "handguard", [-8, 0, 0]);
    lance("flame trigger lever", 0, -0.03, -0.005, 0.01, 0.07, 0.016, "steel", "slot", [-30, 0, 0]);
    lance("flame fore grip", 0, -0.035, -0.22, 0.04, 0.1, 0.05, "walnut", "handguard");
    lance("flame hose", 0, -0.055, 0.24, 0.034, 0.3, 0.034, "dark", "shroud", [60, 0, 0]);
    for (let i = 0; i < 5; i++)
      lance("flame hose ring", 0, -0.012 - i * 0.022, 0.15 + i * 0.04, 0.04, 0.008, 0.04, "steel", "shroud", [60, 0, 0]);
    for (const side of [-1, 1]) part("fuel cylinder", side * 0.12, 0.25, 0.29, 0.18, 0.52, 0.18, "#535d42", upper, "limb");
    part("fuel hose", 0.21, 0.05, 0.14, 0.035, 0.3, 0.035, "#3b3930", upper, "limb");
  } else if (p.weapon === "pistol") {
    part("pistol grip", 0, -0.08, 0.07, 0.075, 0.19, 0.09, "#544333", rifle);
    part("pistol receiver", 0, 0.025, -0.06, 0.075, 0.07, 0.26, "#434b49", rifle);
    part("pistol barrel", 0, 0.025, -0.25, 0.04, 0.28, 0.04, "#555f5b", rifle, "limb").setLocalEulerAngles(90, 0, 0);
    if (p.faction === "british")
      part("revolver cylinder", 0, 0.02, 0.005, 0.09, 0.09, 0.13, "#515b55", rifle, "limb").setLocalEulerAngles(90, 0, 0);
    part("pistol front sight", 0, 0.1, -0.35, 0.012, 0.035, 0.02, "#9da59a", rifle);
  } else if (service) {
    for (const spec of detailedRifleParts) {
      const piece = self.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, rifle, spec.shape);
      if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
    }
    self.cube("ejection port", 0.01, 0.063, 0.04, 0.04, 0.005, 0.12, "#151b1c", false, rifle);
    const trigger = self.cube("curved trigger", 0, -0.085, 0.165, 0.008, 0.043, 0.012, "#626961", false, rifle);
    trigger.setLocalEulerAngles(-18, 0, 0);
  } else if (gunner) {
    const stock = part("wooden stock", 0, -0.045, 0.04, 0.105, 0.94, 0.14, "#715037", rifle, "stock");
    stock.setLocalEulerAngles(90, 0, 0);
    const receiver = part("receiver", 0, 0.025, 0.04, 0.075, 0.34, 0.075, "#353c3a", rifle, "disc");
    receiver.setLocalEulerAngles(90, 0, 0);
    const barrel = part(
      "barrel",
      0,
      0.025,
      gunner ? -0.55 : -0.53,
      gunner ? 0.09 : 0.04,
      gunner ? 0.44 : 0.34,
      gunner ? 0.09 : 0.04,
      "#303735",
      rifle,
      "disc",
    );
    barrel.setLocalEulerAngles(90, 0, 0);
    for (const z of [-0.35, -0.13]) {
      const band = part("barrel band", 0, -0.018, z, 0.105, 0.035, 0.13, "#414741", rifle, "disc");
      band.setLocalEulerAngles(90, 0, 0);
    }
    const trigger = part("trigger guard", 0, -0.105, 0.18, 0.055, 0.09, 0.14, "#393d34", rifle, "disc");
    trigger.setLocalEulerAngles(90, 0, 0);
    if (gunner) for (const side of [-1, 1]) self.cube("folded bipod", side * 0.07, -0.05, -0.4, 0.025, 0.035, 0.4, "#424b48", false, rifle);
  } else {
    self.cube("rifle", 0, 0, 0, 0.14, 0.16, 0.76, "#232d2e", false, rifle);
    self.cube("barrel", 0, 0.025, -0.45, 0.07, 0.08, 0.25, "#232d2e", false, rifle);
  }
  if (design) buildSights(self, rifle, design);
  else {
    // A real open notch and front post share a horizontal sight line.
    self.cube(
      "front sight",
      0,
      sightHeight - 0.02,
      service ? -0.65 : gunner ? -0.72 : p.weapon === "pistol" ? -0.35 : -0.54,
      0.008,
      0.04,
      0.018,
      "#202724",
      false,
      rifle,
    );
    // A pistol's notch is cut in a slim frame: narrower ears and bridge.
    const notch = p.weapon === "pistol" ? 0.55 : 1,
      rear = service ? -0.13 : 0.08;
    for (const side of [-1, 1]) {
      const ear = self.cube(
        "rear sight ear",
        side * 0.018 * notch,
        sightHeight - 0.0125,
        rear,
        0.008,
        0.025,
        0.025,
        "#202724",
        false,
        rifle,
      );
      if (service && ear.render) ear.removeComponent("render");
    }
    const bridge = self.cube("rear sight bridge", 0, sightHeight - 0.0315, rear, 0.044 * notch, 0.014, 0.025, "#202724", false, rifle);
    if (service && bridge.render) bridge.removeComponent("render");
  }
  if (service) {
    // Mounted at this rifle's own muzzle, wherever that is.
    const mount = bayonetMount(design?.muzzle ?? -0.7);
    self.riflePart("bayonet blade", ...mount.blade.at, ...mount.blade.size, "edge", rifle, "blade").setLocalEulerAngles(90, 0, 0);
    self.riflePart("bayonet guard", ...mount.guard.at, ...mount.guard.size, "steel", rifle, "slot");
  }
  if (!design && service && p.faction === "british") part("SMLE box magazine", 0, -0.11, 0.03, 0.09, 0.12, 0.16, "#414945", rifle);
  if (!design && service && p.faction === "french") part("Berthier extended magazine", 0, -0.12, 0.04, 0.075, 0.15, 0.13, "#424a46", rifle);
  if (scoped(p)) {
    for (const z of [-0.14, 0.09]) {
      self.riflePart("scope mounting foot", -0.035, 0.103, z, 0.035, 0.075, 0.04, "steel", rifle, "buttplate");
      self.riflePart("scope mounting ring", -0.035, 0.16, z, 0.085, 0.035, 0.085, "steel", rifle, "band").setLocalEulerAngles(90, 0, 0);
    }
    part("four power scope tube", -0.035, 0.18, -0.03, 0.065, 0.4, 0.065, "#343e3d", rifle, "limb").setLocalEulerAngles(90, 0, 0);
    part("scope lens", -0.035, 0.18, 0.18, 0.06, 0.02, 0.06, "#45646a", rifle, "disc").setLocalEulerAngles(90, 0, 0);
  }
  const bolt = self.joint("bolt", rifle, ...(design?.actionOrigin ?? ([0.05, 0.045, 0.13] as [number, number, number])));
  if (design) {
    for (const spec of design.actionParts) {
      const piece = self.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, bolt, spec.shape);
      if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
    }
  } else if (service) {
    for (const spec of detailedBoltParts) {
      const piece = self.riflePart(spec.name, ...spec.at, ...spec.size, spec.tint, bolt, spec.shape);
      if (spec.rotation) piece.setLocalEulerAngles(...spec.rotation);
    }
    self.cube("safety lever", -0.05, 0.048, 0.06, 0.045, 0.012, 0.012, "#70776d", false, bolt);
    self.cube("bayonet lug", 0, -0.012, -0.65, 0.028, 0.08, 0.04, "#353c3a", false, rifle);
  }
  if (design?.cover) {
    // Its own joint, so it swings while the bolt runs.
    const [w, h, l] = design.cover.size;
    const hinge = self.joint("feed cover", rifle, ...design.cover.hinge);
    self.riflePart("hinged feed cover", 0, 0, l / 2, w, h, l, "steel", hinge, "slot");
    self.riflePart("feed cover latch", 0, 0.008, l - 0.012, w * 0.5, 0.018, 0.02, "edge", hinge, "slot");
  }
  if (design?.family === "webley")
    for (const name of ["front sight", "front sight base"]) {
      const sight = rifle.findByName(name) as pc.Entity;
      const position = sight.getLocalPosition().clone();
      sight.reparent(bolt);
      sight.setLocalPosition(position.x - design.actionOrigin[0], position.y - design.actionOrigin[1], position.z - design.actionOrigin[2]);
    }
  const magazine = design
    ? self.riflePart("weapon magazine", ...design.magazine.at, ...design.magazine.size, design.magazine.tint, rifle, design.magazine.shape)
    : gunner
      ? part("weapon magazine", 0, 0.13, 0, 0.32, 0.065, 0.32, "#454d3d", rifle, "disc")
      : self.cube(
          "weapon magazine",
          0,
          service ? -0.085 : -0.16,
          0.14,
          service ? 0.065 : 0.1,
          service ? 0.025 : 0.23,
          0.16,
          "#343d37",
          false,
          rifle,
        );
  if (design?.magazine.rotation) magazine.setLocalEulerAngles(...design.magazine.rotation);
  if (!design && gunner && p.faction !== "british" && p.faction !== undefined) {
    magazine.setLocalScale(p.faction === "french" ? 0.16 : 0.45, 1.7, 0.7);
    magazine.setLocalPosition(0, -0.14, 0.05);
    if (p.faction === "german")
      part("MG water jacket", 0, 0.02, -0.47, 0.13, 0.48, 0.13, "#3d4a44", rifle, "limb").setLocalEulerAngles(90, 0, 0);
  }
  const reloadMagazine =
    design?.reload === "shells"
      ? self.riflePart("carried shell", 0, -armLengths.forearm - 0.03, 0, 0.024, 0.07, 0.024, "brass", arms[1].elbow, "pin")
      : design && !["clip", "tube", "revolver", "strip"].includes(design.reload)
        ? self.riflePart(
            "carried magazine",
            0,
            -armLengths.forearm - 0.025,
            0,
            ...design.magazine.size,
            design.magazine.tint,
            arms[1].elbow,
            design.magazine.shape,
          )
        : service || design?.reload === "revolver" || design?.reload === "strip"
          ? self.joint("stripper clip", arms[1].elbow, 0, -armLengths.forearm - 0.025, 0)
          : part(
              "carried magazine",
              0,
              -armLengths.forearm - 0.025,
              0,
              gunner ? 0.32 : 0.1,
              gunner ? 0.065 : 0.23,
              gunner ? 0.32 : 0.16,
              "#4e5442",
              arms[1].elbow,
              gunner ? "disc" : "soft",
            );
  if (service && design?.reload !== "tube") {
    self.cube("clip bridge", 0, 0, 0, 0.085, 0.015, 0.025, "#6f7568", false, reloadMagazine);
    for (let i = 0; i < 5; i++)
      self.riflePart("brass cartridge", (i - 2) * 0.016, 0.035, 0, 0.013, 0.07, 0.013, "brass", reloadMagazine, "pin");
  }
  // Loose rounds lie along the weapon (-z), as they go in.
  if (design?.reload === "tube")
    self.riflePart("loose cartridge", 0, 0, 0, 0.015, 0.08, 0.015, "brass", reloadMagazine, "pin").setLocalEulerAngles(-90, 0, 0);
  if (design?.reload === "revolver") {
    // Six rounds in the ring of a Prideaux loader.
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      self
        .riflePart("loose cartridge", Math.cos(a) * 0.02, Math.sin(a) * 0.02, 0, 0.0135, 0.045, 0.0135, "brass", reloadMagazine, "pin")
        .setLocalEulerAngles(-90, 0, 0);
    }
    self.riflePart("loader ring", 0, 0, 0.012, 0.03, 0.02, 0.03, "dark", reloadMagazine, "shroud").setLocalEulerAngles(90, 0, 0);
  }
  if (design?.reload === "strip") {
    // The ten-round clip stood on end: rounds one above another, noses forward.
    self.riflePart("clip bridge", 0, 0.012, 0.034, 0.016, 0.11, 0.006, "edge", reloadMagazine, "slot");
    const rounds = self.joint("clip rounds", reloadMagazine);
    for (let i = 0; i < 10; i++)
      self
        .riflePart("brass cartridge", i % 2 ? 0.003 : -0.003, -0.036 + i * 0.0102, 0, 0.0105, 0.062, 0.0105, "brass", rounds, "pin")
        .setLocalEulerAngles(-90, 0, 0);
  }
  if (design?.family === "webley") {
    magazine.reparent(bolt);
    magazine.setLocalPosition(...(design.magazine.at.map((v, i) => v - design.actionOrigin[i]) as [number, number, number]));
    for (let i = 0; i < 6; i++)
      self.riflePart(
        "cylinder flute",
        Math.sin((i * Math.PI) / 3) * 0.46,
        0,
        Math.cos((i * Math.PI) / 3) * 0.46,
        0.12,
        0.8,
        0.12,
        "dark",
        magazine,
        "pin",
      );
    // The chambers' mouths, seen when it is broken open.
    for (let i = 0; i < 6; i++)
      self.riflePart(
        "cylinder chamber",
        Math.sin(((i + 0.5) * Math.PI) / 3) * 0.3,
        0.475,
        Math.cos(((i + 0.5) * Math.PI) / 3) * 0.3,
        0.2,
        0.06,
        0.2,
        "dark",
        magazine,
        "shroud",
      );
  }
  if (design?.family === "lewis")
    for (let i = 0; i < 20; i++) {
      const rib = self.cube(
        "pan radial rib",
        Math.cos((i * Math.PI) / 10) * 0.1,
        0.175,
        -0.055 + Math.sin((i * Math.PI) / 10) * 0.1,
        0.12,
        0.005,
        0.006,
        "#686f65",
        false,
        magazine,
      );
      rib.setLocalPosition(Math.cos((i * Math.PI) / 10) * 0.28, 0.52, Math.sin((i * Math.PI) / 10) * 0.28);
      rib.setLocalEulerAngles(0, -i * 18, 0);
      rib.setLocalScale(0.3, 0.06, 0.02);
    }
  // The belt's first rounds stand out of the drum's lip and lie toward the feed
  // block (the drum is turned on its side: its x is up, its y to the left).
  if (design?.family === "mg08")
    for (let i = 0; i < 4; i++)
      self
        .riflePart("belt cartridge", 0.47 + Math.min(i, 1) * 0.05, -0.12 + i * 0.27, 0, 0.075, 0.4, 0.18, "brass", magazine, "pin")
        .setLocalEulerAngles(90, 0, 0);
  const carryHand = arms[1].elbow.findByName("hand") as pc.Entity;
  if (carryHand?.tags.has("hand-side:right")) {
    reloadMagazine.reparent(carryHand);
    reloadMagazine.setLocalPosition(0, 0.012, -0.01);
  }
  const supportHand = self.joint(
    "left hand grip",
    rifle,
    // Round the flame lance's fore grip.
    ...(design?.grip ??
      (p.weapon === "flamethrower" ? ([0, -0.05, -0.22] as const) : ([-0.035, service ? -0.06 : -0.1, service ? -0.16 : -0.1] as const))),
  );
  if (refined) self.gripHand("left hand", supportHand, "left");
  else part("left hand", 0, 0, 0, 0.115, 0.15, 0.15, skin, supportHand);
  if (p.unarmed)
    // Keep the shared rig joints, but remove equipment meshes before batching.
    for (const equipment of [rifle, reloadMagazine])
      for (const component of equipment.findComponents("render")) component.entity.removeComponent("render");
  return { rifle, design, supportHand, bolt, magazine, reloadMagazine };
}

// A warm-up soldier put back as it would be built: at the player's spawn,
// unmasked, with none of the warm-up's animation state.
export function reuseSoldier(self: Renderer, p: Soldier, root: pc.Entity, rig: SoldierRig) {
  root.setPosition(p.x, p.y, p.z);
  root.setEulerAngles(0, (-p.yaw * 180) / Math.PI, 0);
  root.setLocalScale(1, 1, 1);
  rig.gasMask?.setLocalScale(0, 0, 0);
  rig.heldGrenade?.setLocalScale(0, 0, 0);
  rig.magazine.setLocalScale(rig.magazineScale);
  showRifle(rig, true);
  for (const patch of rig.woundPatches ?? []) {
    rehang(patch.part, rig.upper);
    patch.part.setLocalScale(0, 0, 0);
  }
  for (const patch of rig.mudPatches ?? []) patch.part.setLocalScale(0, 0, 0);
  self.people.push(root);
  self.soldiers.push({
    woundPatches: rig.woundPatches,
    mudPatches: rig.mudPatches,
    bounds: rig.bounds,
    gasMask: rig.gasMask,
    maskShown: 0,
    body: rig.body,
    design: rig.design,
    hips: rig.hips,
    upper: rig.upper,
    legs: rig.legs,
    arms: rig.arms,
    rifle: rig.rifle,
    supportHand: rig.supportHand,
    bolt: rig.bolt,
    magazine: rig.magazine,
    reloadMagazine: rig.reloadMagazine,
    magazineScale: rig.magazineScale,
    reloadMagazineScale: rig.reloadMagazineScale,
    weaponKey: rig.weaponKey,
    heldFresh: rig.heldFresh,
    ...(rig.spareWeapons && { spareWeapons: rig.spareWeapons }),
    style: soldierStyle(p.id),
    look: rig.look,
    heldGrenade: rig.heldGrenade,
    forward: 0,
    sideways: 0,
    deathAt: null,
    remnantCreated: false,
    x: p.x,
    z: p.z,
    phase: p.id * 1.7,
    motion: 0,
    sprint: 0,
    crouch: 0,
    alive: p.hp > 0,
  });
}

// Parts that never move against their joint are drawn as one mesh per
// material. A rifle is some 25 pieces and a soldier 59; each separate piece is
// a bone the batch must carry, a transform to refresh every frame and a box
// to bound. Identical sets of parts share one mesh. `keep` lists the entities
// the animation moves on their own.
// `view`: the first-person weapon, which is in no batch; merging its rigid
// pieces per material keeps the detailed view weapon to a few draw calls.
export function mergeRigidParts(self: Renderer, root: pc.Entity, keep: Set<pc.GraphNode>, view = false) {
  if (!self.app.graphicsDevice) return;
  const joints: pc.Entity[] = [];
  root.forEach((node) => {
    joints.push(node as pc.Entity);
  });
  for (const joint of joints) {
    const groups = new Map<pc.Material, pc.Entity[]>();
    for (const child of joint.children as pc.Entity[]) {
      const render = child.render;
      if (
        !render ||
        !child.enabled ||
        child.children.length ||
        keep.has(child) ||
        child.name === "Luger toggle front link" ||
        child.name === "head" ||
        (!view && !self.isActorBatch(render.batchGroupId)) ||
        render.meshInstances.length !== 1 ||
        !render.meshInstances[0].mesh
      )
        continue;
      const material = render.meshInstances[0].material;
      if (!material) continue;
      groups.set(material, [...(groups.get(material) ?? []), child]);
    }
    for (const [material, parts] of groups) {
      if (parts.length < 2) continue;
      const signature = parts
        .map((part) => {
          const at = part.getLocalPosition(),
            turn = part.getLocalRotation(),
            size = part.getLocalScale();
          return [
            part.render!.meshInstances[0].mesh!.id,
            ...[at.x, at.y, at.z, turn.x, turn.y, turn.z, turn.w, size.x, size.y, size.z].map((v) => Math.round(v * 1e4)),
          ].join(",");
        })
        .join("|");
      // Each part's far model (organic kit, rifle parts), for the stand-in
      // bake (src/detail-budget.ts); parts without one bring their own mesh.
      const farOf = (part: pc.Entity) => farModel(self, part) ?? part.render!.meshInstances[0].mesh!;
      const hasFar = !view && parts.some((part) => farOf(part) !== part.render!.meshInstances[0].mesh);
      const combine = (source: (part: pc.Entity) => pc.Mesh) => {
        const positions: number[] = [],
          normals: number[] = [],
          indices: number[] = [],
          uvs: number[] = [];
        const v = new pc.Vec3();
        for (const part of parts) {
          const mesh = source(part),
            matrix = part.getLocalTransform(),
            normalMatrix = matrix.clone().invert().transpose();
          const points: number[] = [],
            ns: number[] = [],
            is: number[] = [],
            sourceUV: number[] = [];
          mesh.getPositions(points);
          mesh.getNormals(ns);
          mesh.getIndices(is);
          mesh.getUvs(0, sourceUV);
          const base = positions.length / 3;
          for (let i = 0; i < points.length; i += 3) {
            matrix.transformPoint(v.set(points[i], points[i + 1], points[i + 2]), v);
            positions.push(v.x, v.y, v.z);
            normalMatrix.transformVector(v.set(ns[i], ns[i + 1], ns[i + 2]), v).normalize();
            normals.push(v.x, v.y, v.z);
            uvs.push(sourceUV[(i / 3) * 2] ?? 0, sourceUV[(i / 3) * 2 + 1] ?? 0);
          }
          for (const index of is) indices.push(index + base);
        }
        return { positions, normals, indices, uvs };
      };
      const mesh = self.modelMesh(`rigid:${signature}`, () => combine((part) => part.render!.meshInstances[0].mesh!));
      if (hasFar) self.modelMesh(`rigid-far:${signature}`, () => combine(farOf));
      const first = parts[0].render!,
        merged = new pc.Entity(`${parts[0].name} and ${parts.length - 1} more`);
      joint.addChild(merged);
      merged.addComponent("render", {
        meshInstances: [new pc.MeshInstance(mesh, material, merged)],
        batchGroupId: first.batchGroupId,
        castShadows: first.castShadows,
        receiveShadows: first.receiveShadows,
      });
      // The view weapon's merged pieces still answer to their names.
      if (view) merged.tags.add(...parts.map((part) => `part:${part.name}`));
      if (hasFar) merged.tags.add(`model-far:rigid-far:${signature}`);
      for (const part of parts) part.destroy();
    }
  }
}

// Far cascades are fitted on a sphere `shadowCascadeReuse.margin` larger
// than their slice (the engine asks the camera for the slice's corners only
// to fit cascades), so they can be reused for a while as the view turns.
// `first`: the nearest one is reused too.
function widenFarCascades(camera: pc.Camera, first: boolean) {
  const tagged = camera as pc.Camera & { cascadeWidened?: boolean; reusesFirst?: boolean };
  tagged.reusesFirst = first;
  if (tagged.cascadeWidened) return;
  tagged.cascadeWidened = true;
  const corners = camera.getFrustumCorners.bind(camera);
  const centre = new pc.Vec3();
  camera.getFrustumCorners = (near = camera.nearClip, far = camera.farClip) => {
    const points = corners(near, far);
    if (near <= camera.nearClip && !tagged.reusesFirst) return points;
    centre.set(0, 0, 0);
    for (let i = 0; i < 8; i++) centre.add(points[i]);
    centre.mulScalar(1 / 8);
    const k = shadowCascadeReuse.margin;
    for (let i = 0; i < 8; i++) {
      const p = points[i];
      p.set(centre.x + (p.x - centre.x) * k, centre.y + (p.y - centre.y) * k, centre.z + (p.z - centre.z) * k);
    }
    return points;
  };
}

const sliceCorners = Array.from({ length: 8 }, () => new pc.Vec3());
export function scheduleShadowCascades(self: Renderer) {
  const light = self.sun?.light;
  const camera = self.camera?.camera?.camera;
  // One cascade alone is drawn every frame, but on a basic computer.
  const alone = light?.numCascades === 1 ? profileOf(self.quality, self.eased, basicComputer.on).shadowEvery : undefined;
  if (!light?.castShadows || (light.numCascades < 2 && !alone) || !self.camera || !camera) {
    if (light?.shadowUpdateOverrides) light.shadowUpdateOverrides = null;
    self.cascadeViews.length = 0;
    return;
  }
  widenFarCascades(camera, !!alone);
  const overrides = (light.shadowUpdateOverrides ??= []);
  const engineLight = (light as unknown as { _light?: { _shadowCascadeDistances?: number[] } })._light;
  const distances = engineLight?._shadowCascadeDistances;
  const world = self.camera.getWorldTransform();
  // Paused frames and hitches say nothing about the rate.
  if (self.frameDt > 0 && self.frameDt < 0.1) self.smoothFrameDt += (self.frameDt - self.smoothFrameDt) * 0.05;
  const every = shadowCascadeEvery(self.smoothFrameDt);
  for (let cascade = 0; cascade < light.numCascades; cascade++) {
    let due = alone
      ? !distances || self.drawCount % alone === 0
      : cascade === 0 || !distances || shadowCascadeDue(cascade, self.drawCount, every);
    let sphere: ReturnType<typeof cornerSphere> | undefined;
    if ((cascade > 0 || alone) && distances) {
      // The slice as the engine will fit it this frame, unwidened.
      const near = cascade ? distances[cascade - 1] : camera.nearClip,
        far = distances[cascade];
      const points = (pc.Camera.prototype.getFrustumCorners as (n: number, f: number) => pc.Vec3[]).call(camera, near, far);
      for (let i = 0; i < 8; i++) world.transformPoint(points[i], sliceCorners[i]);
      sphere = cornerSphere(sliceCorners);
      if (!shadowCascadeCovers(self.cascadeViews[cascade], sphere, light.shadowResolution)) due = true;
    }
    overrides[cascade] = due ? pc.SHADOWUPDATE_THISFRAME : pc.SHADOWUPDATE_NONE;
    if (due) self.cascadeViews[cascade] = sphere && { ...sphere, radius: sphere.radius * shadowCascadeReuse.margin };
  }
}

// Soldiers are drawn as dynamic batches. Every frame the engine merges the
// world bounds of each batched part into the batch's box, which means
// transforming some 3,000 boxes to learn that soldiers are spread over the
// field. Each soldier's parts share one box instead, moved with the soldier.
// `only`: just that soldier, whose parts were rebuilt (a weapon swap or a
// new kit). Walking every soldier's whole tree for one changed soldier was
// most of a weapon swap's cost on a 64-a-side field.
export function boundSoldiers(self: Renderer, only?: number) {
  self.people.forEach((root, i) => {
    const rig = self.soldiers[i];
    if (!rig || (only !== undefined && i !== only)) return;
    rig.bounds ??= new pc.BoundingBox(root.getPosition().clone().add(pc.Vec3.UP), new pc.Vec3(1.7, 1.5, 1.7));
    for (const render of root.findComponents("render") as pc.RenderComponent[]) {
      if (!self.isActorBatch(render.batchGroupId)) continue;
      for (const instance of render.meshInstances) {
        // The engine keeps this flag private; with it off, `aabb` is used as given.
        (instance as unknown as { _updateAabb: boolean })._updateAabb = false;
        instance.aabb = rig.bounds;
      }
    }
  });
}

export function mergeSoldierKit(self: Renderer, upper: pc.Entity, p: Soldier, look?: number, worn = classOf(p)) {
  self.kitMeshes ??= new Map();
  const key = `${p.team}-${p.faction}-${worn}-${p.weapon}-${p.weaponId}${look === undefined ? "" : `-look${look}`}${personalKitSig(p) ? `-${personalKitSig(p)}` : ""}`;
  const textured = isKitFaction(p.faction);
  const parts = upper.children.filter((e) => (e as pc.Entity).render) as pc.Entity[];
  const looks = looksFor(p.faction),
    hair = look === undefined ? undefined : new pc.Color().fromString(looks[look % looks.length].hair),
    cloth = new pc.Color();
  for (const detail of (textured ? ["near", "far"] : ["near"]) as ("near" | "far")[]) {
    const meshKey = `${key}-${detail}`;
    if (self.kitMeshes.has(meshKey)) continue;
    const positions: number[] = [],
      normals: number[] = [],
      indices: number[] = [],
      colors: number[] = [],
      uvs: number[] = [];
    const basis = upper.getWorldTransform().clone().invert();
    const kept = parts.filter((e) => !(detail === "far" && e.tags.has("far-omit")));
    const occluders = textured ? kitOccluders(kept.map((e) => new pc.Mat4().mul2(basis, e.getWorldTransform()))) : undefined;
    for (const [index, e] of kept.entries()) {
      const matrix = new pc.Mat4().mul2(basis, e.getWorldTransform()),
        normalMatrix = matrix.clone().invert().transpose();
      const tag = e.tags.list().find((t) => t.startsWith(`model-${detail}:`));
      for (const instance of e.render!.meshInstances) {
        const mesh = tag ? self.kitMeshes.get(tag.slice(`model-${detail}:`.length)) : instance.mesh;
        if (!mesh) continue;
        const points: number[] = [],
          ns: number[] = [],
          is: number[] = [],
          sourceUV: number[] = [],
          baked: number[] = [];
        mesh.getPositions(points);
        mesh.getNormals(ns);
        mesh.getIndices(is);
        mesh.getUvs(0, sourceUV);
        mesh.getColors(baked);
        // Alpha weights the rain's sheen (wetKit): steel helmets shine most.
        const base = positions.length / 3,
          tint = (instance.material as pc.StandardMaterial).diffuse,
          wet = /helmet|crest|cape|groundsheet/i.test(e.name) ? 1 : /head|face|hand|ear|nose|neck/i.test(e.name) ? 0.3 : 0.62;
        const crowding = occluders && crowdingKit(occluders, index, mesh.aabb);
        const light = (c: pc.Color) => [c.r ** 2.2, c.g ** 2.2, c.b ** 2.2],
          plain = light(tint),
          [solidU, solidV] = modelUV(0.5, 0.5, "solid"),
          v = new pc.Vec3(),
          n = new pc.Vec3();
        for (let i = 0; i < points.length; i += 3) {
          matrix.transformPoint(v.set(points[i], points[i + 1], points[i + 2]), v);
          positions.push(v.x, v.y, v.z);
          normalMatrix.transformVector(n.set(ns[i], ns[i + 1], ns[i + 2]), n).normalize();
          normals.push(n.x, n.y, n.z);
          // Baked light: the shape's own creases times where other kit
          // crowds it (under pouches, the collar, the helmet's brim).
          const shade = (baked[(i / 3) * 4] ?? 1) * (crowding ? kitShade(crowding, -1, v.x, v.y, v.z, n.x, n.y, n.z) : 1);
          const [r, g, b] = hair && baked[(i / 3) * 4 + 3] < 0.999 ? light(cloth.lerp(tint, hair, 1 - baked[(i / 3) * 4 + 3])) : plain;
          colors.push(r * shade, g * shade, b * shade, wet);
          uvs.push(sourceUV[(i / 3) * 2] ?? solidU, sourceUV[(i / 3) * 2 + 1] ?? solidV);
        }
        indices.push(...is.map((i) => i + base));
      }
    }
    self.modelMesh(meshKey, () => ({ positions, normals, indices, uvs, colors }));
  }
  // Merged parts stay as named markers, but disabled ones skip the
  // per-frame transform sync; the head is still read when a soldier falls.
  for (const part of parts) {
    part.removeComponent("render");
    if (part.name !== "head" && !part.children.length) part.enabled = false;
  }
  let material = textured ? self.modelMaterial("#ffffff", true) : self.materials.get("soldier-kit");
  if (!material) {
    material = new pc.StandardMaterial();
    material.diffuse = new pc.Color(1, 1, 1);
    material.diffuseVertexColor = true;
    material.gloss = 0.1;
    material.update();
    self.materials.set("soldier-kit", material);
  }
  if (self.raining) material = self.wetKit(material, textured);
  upper.addComponent("render", {
    meshInstances: [new pc.MeshInstance(self.kitMeshes.get(`${key}-near`)!, material, upper)],
    batchGroupId: textured ? -1 : self.actorBatchFor(p.id),
    castShadows: true,
    receiveShadows: true,
  });
  upper.tags.add(`model-near:${key}-near`, `model-far:${key}-${textured ? "far" : "near"}`);
}

// A soldier's textured torso, head and kit are one mesh outside the actor
// batches (applyModelDetail swaps it with distance), so each cast on its own:
// 146 of Spring Offensive's 739 shadow draws (T4 profile, 2026-12-22). They
// cast as instances instead, once posed for the frame.
//
// A kit comes with four sculpted faces, so few men share a mesh. Past the
// distance where the detail drops a face is a pixel or two of shadow, and all
// four cast the first one's shape; nearer, each man casts his own.
function torsoShape(self: Renderer, rig: SoldierRig, mesh: pc.Mesh) {
  if (!rig.farDetail) return mesh;
  let shape = self.torsoShapes.get(mesh);
  if (!shape) {
    const key = rig.upper.tags.list().find((t) => t.startsWith("model-far:")) ?? "";
    // ANZAC hats and shorts follow the face, and do show.
    const kit = key.includes("-anzac-") ? key : key.replace(/-look\d+/, "");
    shape = self.farTorsos.get(kit) ?? mesh;
    self.farTorsos.set(kit, shape);
    self.torsoShapes.set(mesh, shape);
  }
  return shape;
}

export function castTorsos(self: Renderer) {
  const shadows = self.torsoShadows!;
  for (const rig of self.soldiers) {
    const render = rig?.upper.render;
    if (!render || render.batchGroupId !== -1) continue;
    if (render.castShadows) {
      render.castShadows = false;
      rig.castsTorso = true;
    }
    if (rig.castsTorso && render.enabled && rig.upper.enabled)
      for (const torso of render.meshInstances) shadows.add(torso, torsoShape(self, rig, torso.mesh!), rig.head?.turn);
  }
  shadows.flush();
}

// Soaked kit for rain (polish E4): wool a shade darker, and a sheen that
// the vertex alpha (mergeSoldierKit) puts mostly on helmets and capes.
export function wetKit(self: Renderer, dry: pc.StandardMaterial, textured: boolean) {
  const key = textured ? "soldier-kit-textured-wet" : "soldier-kit-wet";
  let m = self.materials.get(key);
  if (!m) {
    m = dry.clone() as pc.StandardMaterial;
    m.diffuse = new pc.Color(dry.diffuse.r * 0.82, dry.diffuse.g * 0.82, dry.diffuse.b * 0.84);
    m.glossVertexColor = true;
    m.glossVertexColorChannel = "a";
    m.gloss = textured ? 0.92 : 0.45;
    m.specular = color(textured ? "#5a5f58" : "#4d524c");
    m.update();
    self.materials.set(key, m);
  }
  return m;
}
