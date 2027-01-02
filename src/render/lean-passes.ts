import type { Renderer } from "../rendering";
import { basicComputer } from "../basic-computer";
import { modelDetailRules } from "../detail-budget";
import { farShapeRules } from "../engine/render/far-shapes";
import { phoneVisit } from "../phone-visit";
import { installMovingCasters, type Plainer } from "../engine/render/moving-casters";
import { installPlainCylinders } from "../engine/render/plain-cylinders";
import { installSceneWalk } from "../engine/render/scene-walk";
import { installSharedFormats } from "../engine/render/shared-formats";
import { installShownParts } from "../engine/render/shown-parts";
import { installChangedSkinPalette } from "../engine/render/skin-palette";
import { installTooSmall } from "../engine/render/too-small";
import { onUnlessOff } from "../visual-switches";
import { soldiersInSight } from "./in-sight";
import { cadenceRules, farModel } from "./shared";

/**
 * Phones and basic computers go over to the plainer shapes at about half the distance: a crowded Railhead was half a
 * million triangles a picture there, more than its pixels, and a phone's graphics chip works out every one of them.
 * The limbs of men some way off are posed every other frame sooner too, since the page's own work holds a slow phone
 * back more than drawing does.
 */
function plainerSooner(self: Renderer) {
  farShapeRules.from = 11;
  modelDetailRules.enter = 11;
  modelDetailRules.leave = 9;
  self.standInDistance = 24;
  cadenceRules.near = 8;
  cadenceRules.second = 14;
  cadenceRules.third = 35;
}

/** What the engine does every frame or keeps for every mesh, done for less. */
export function installLeanPasses(self: Renderer) {
  if (phoneVisit.on || basicComputer.on) plainerSooner(self);
  const { app } = self,
    // Soldiers and their weapons.
    soldiers = [...self.actorBatches, ...self.weaponBatches, ...self.takenBatches],
    plainer: Plainer = (part) => farModel(self, part.node);
  // Meshes laid out alike share the description of it (src/engine/render/shared-formats.ts).
  installSharedFormats();
  // Logs, posts and cans have a third of the triangles and the same shape
  // (src/engine/render/plain-cylinders.ts); ?plaincylinders=0 for the engine's.
  if (onUnlessOff("plaincylinders")) installPlainCylinders(app);
  // Finding what moved leaves out the map's still pieces
  // (src/engine/render/scene-walk.ts); ?scenewalk=0 asks each of them.
  if (onUnlessOff("scenewalk")) installSceneWalk();
  // Parts under a pixel and a half across are not drawn
  // (src/engine/render/too-small.ts); ?toosmall=0 draws them.
  if (onUnlessOff("toosmall")) installTooSmall(() => app.graphicsDevice.height);
  // Soldier batch palettes copy and upload only parts that moved
  // (src/engine/render/skin-palette.ts); ?skinpalette=0 for the old copy.
  if (onUnlessOff("skinpalette")) installChangedSkinPalette();
  // Those batches leave out the triangles of hidden soldiers
  // (src/engine/render/shown-parts.ts); ?shownparts=0 draws them all,
  if (!onUnlessOff("shownparts")) return;
  // and of those out of sight (src/render/in-sight.ts); ?insight=0 keeps these.
  const lists = installShownParts(app, soldiers, onUnlessOff("insight") ? soldiersInSight(self) : undefined);
  // Their shadows are drawn together, each cascade's own soldiers only
  // and from their models for afar (src/engine/render/moving-casters.ts);
  // ?movingcasters=0 for one draw a batch, ?plaincasters=0 for the full models.
  if (onUnlessOff("movingcasters")) installMovingCasters(app, soldiers, lists, onUnlessOff("plaincasters") ? plainer : undefined);
}
