// A soldier who changes his clothes in the middle of a battle: one who comes back as another class, or
// a spy who puts an enemy's coat on or takes it off (src/spy.ts).
//
// Every soldier of a battle is drawn in one batch, and it is made again whenever a part joins or leaves
// it. Dressing one man anew did both, and held the frame up for 100 to 200 ms: five or six times in three
// minutes once bots began to spy (T4 profile of Mons, 2026-12-31). So a man dressed anew goes into a small
// group of his own, a step a frame, and what he had on is set aside at no size, never taken out
// of the batch. He puts it on again at no cost, as a spy does with his own tunic.
import type * as pc from "playcanvas";
import type { Work } from "../engine/sliced-work";
import { dress } from "../personal-kit";
import type { Soldier } from "../sim-types";
import type { Renderer } from "../rendering";
import { actorBody, actorKit, type SoldierRig, wornClass } from "./shared";
import { keepsSpare, reuseSoldier, soldierWork, spareKey } from "./soldier-build";

type Clothes = { root: pc.Entity; rig: SoldierRig /** Made during the battle, in a small group. */; later: boolean };
type Making = { clothes: string; work: Work };

class Wardrobe {
  /** What each man has set aside, the oldest first. */
  aside = new Map<number, Map<string, Clothes>>();
  /** What each man has on, for those who have changed. */
  on = new Map<number, { clothes: string; later: boolean }>();
  /** What is being made. */
  making = new Map<number, Making>();
  /** The frame a step was last taken in: one a frame, whoever it is for. */
  steppedAt = -1;
}
const wardrobes = new WeakMap<Renderer, Wardrobe>();
// Clothes made during the battle that a man keeps besides those he has on. The ones he came with always
// stay: taking them out makes the large batch again.
const keepsLater = 2;

/** All of it goes, as a new battle starts. */
export function emptyWardrobe(self: Renderer) {
  const wardrobe = wardrobes.get(self);
  if (!wardrobe) return;
  for (const { work } of wardrobe.making.values()) work.return();
  for (const own of wardrobe.aside.values()) for (const { root } of own.values()) root.destroy();
  wardrobes.delete(self);
}

// What tells one set of clothes from another: his kit, whether his armband is left off (badgeOf, shared.ts),
// and the tanks a flamethrower puts on his back.
const clothesOf = (kit: string, coat: boolean) =>
  `${actorBody(kit)}${coat ? "|coat" : ""}${kit.endsWith("-unarmed") ? "|unarmed" : ""}${kit.includes("-flamethrower-") ? "|tanks" : ""}`;
const weaponOf = (kit: string) => kit.split("-").slice(2).join("-");

/** Gives a soldier who is up the weapon and kit he has now (`visible` holds the old weapon until a change is
 * half done). True while he can't be shown yet: he is back as another class, and still being dressed. */
export function refitSoldier(self: Renderer, p: Soldier, visible: Soldier): boolean {
  // Dead actors keep the kit actually rendered at death while setup waits.
  if (p.hp <= 0) return false;
  const previousKit = self.actorKits.get(p.id),
    worn = wornClass(p, previousKit),
    kit = actorKit(visible, worn);
  if (previousKit === undefined || previousKit === kit) {
    self.actorKits.set(p.id, kit);
    return false;
  }
  if (previousKit.endsWith("-unarmed") === !!visible.unarmed && actorBody(previousKit) === actorBody(kit) && self.weaponBatches?.length) {
    self.actorKits.set(p.id, kit);
    self.swapWeapon(visible);
  } else if (!changeClothes(self, p, visible, worn, previousKit)) {
    // Just back from the dead, with nothing right on him yet.
    if (self.soldiers[p.id].deathAt !== null) return true;
    // On his feet he wears the old ones until then, but holds what he holds.
    const [faction, had] = previousKit.split("-", 2),
      meanwhile = actorKit({ ...visible, faction: faction as Soldier["faction"] }, had as typeof worn);
    if (weaponOf(meanwhile) !== weaponOf(previousKit)) {
      self.actorKits.set(p.id, meanwhile);
      self.swapWeapon(visible);
    }
    return false;
  }
  if (p.id === self.localPlayerId) self.createFirstPersonRig(p.faction);
  return false;
}

/** True once he has them on. */
function changeClothes(self: Renderer, p: Soldier, visible: Soldier, worn: ReturnType<typeof wornClass>, previousKit: string) {
  // A player puts on what he has earned since, which is part of his kit from here on.
  dress(p.id);
  const wardrobe = wardrobes.get(self) ?? new Wardrobe(),
    kit = actorKit(visible, worn),
    clothes = clothesOf(kit, !!p.coat),
    own = wardrobe.aside.get(p.id) ?? new Map<string, Clothes>(),
    kept = own.get(clothes),
    group = self.takenBatchFor(p.id);
  wardrobes.set(self, wardrobe);
  if (!kept && !made(self, wardrobe, p, visible, worn, clothes, group)) return false;
  if (kept) {
    // Changed his mind before the others were ready.
    wardrobe.making.get(p.id)?.work.return();
    wardrobe.making.delete(p.id);
    own.delete(clothes);
    for (const render of alone(kept.root)) render.enabled = true;
    reuseSoldier(self, p, kept.root, kept.rig);
    // What was made for him since he was, and how his trunk is drawn.
    const { club, knife, ironPlate, castsTorso, farDetail } = kept.rig;
    Object.assign(self.soldiers.at(-1)!, { club, knife, ironPlate, castsTorso, farDetail });
  }
  const root = self.people.pop()!,
    rig = self.soldiers.pop()!,
    old = self.people[p.id],
    had = wardrobe.on.get(p.id) ?? { clothes: clothesOf(previousKit, false), later: false },
    { downedFrom, lowPose } = self.soldiers[p.id];
  // Set aside at no size, and what no batch draws not drawn at all.
  old.setLocalScale(0, 0, 0);
  for (const render of alone(old)) render.enabled = false;
  own.set(had.clothes, { root: old, rig: self.soldiers[p.id], later: had.later });
  wardrobe.aside.set(p.id, own);
  const later = [...own].filter(([, c]) => c.later);
  for (const [key, { root }] of later.slice(0, Math.max(0, later.length - keepsLater))) {
    own.delete(key);
    root.destroy();
  }
  self.people[p.id] = root;
  self.soldiers[p.id] = Object.assign(rig, { downedFrom, lowPose });
  wardrobe.on.set(p.id, { clothes, later: kept?.later ?? true });
  self.actorKits.set(p.id, kit);
  if (!kept) {
    self.app.batcher!.generate([group]);
    self.boundSoldiers(p.id);
  }
  // He may have taken up another weapon since.
  if (keepsSpare(visible) && rig.weaponKey !== spareKey(visible)) self.swapWeapon(visible);
  return true;
}
// Each such part is a draw of its own: his trunk, and a club or steel plate.
const alone = (root: pc.Entity) => (root.findComponents("render") as pc.RenderComponent[]).filter((r) => r.batchGroupId === -1);

// The next step of his new clothes. True once he stands in them, last in the lists. The player's own are made at
// once, for the hands he sees are made from them.
function made(
  self: Renderer,
  wardrobe: Wardrobe,
  p: Soldier,
  visible: Soldier,
  worn: ReturnType<typeof wornClass>,
  clothes: string,
  group: number,
) {
  const atOnce = p.id === self.localPlayerId || group === -1;
  let making = wardrobe.making.get(p.id);
  if (making?.clothes !== clothes) {
    making?.work.return();
    making = { clothes, work: soldierWork(self, visible, worn, !atOnce) };
    wardrobe.making.set(p.id, making);
  }
  if (!atOnce && wardrobe.steppedAt === self.drawCount) return false;
  wardrobe.steppedAt = self.drawCount;
  const before = self.batchGroup;
  self.batchGroup = group;
  try {
    let done: boolean | undefined;
    do done = making.work.next().done;
    while (atOnce && !done);
    if (done) wardrobe.making.delete(p.id);
    return !!done;
  } finally {
    self.batchGroup = before;
  }
}
