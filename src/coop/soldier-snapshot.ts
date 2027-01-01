import { freshAwareness } from "../awareness";
import type { Soldier } from "../sim-types";
import { idle, type Command } from "../command";
import { cloneJson, shaped } from "../net/delta";
import { markRules } from "../soldier-classes";

// What of a soldier goes over the co-op wire, declared once per field.
//
// Every client gets the `shared` fields of every soldier: what it takes to
// draw him and fill the scoreboard. The page's own soldier also gets the
// `local` fields, the state its HUD and prediction need. Everything else stays
// at the Worker; a decoded soldier has it set to the values in `clientOnly`.
//
// A shared field may carry a `send` (what goes out, undefined to leave it off
// this snapshot, by default the value as it is) and a `missing` (what a
// client puts back when the field was left off). To sync a new soldier field,
// add it to the table of its feature below; nothing else needs to change.

type SharedField<K extends keyof Soldier> = {
  send?: (p: Soldier, tick: number) => Soldier[K] | undefined;
  missing?: () => Soldier[K];
};
type SharedFields = { [K in keyof Soldier]?: SharedField<K> };

const unsetActionTick = -1000;
const sendAsIs = {};
const orNothing = <K extends keyof Soldier>(key: K): SharedField<K> => ({
  send: (p) => (p[key] ?? undefined) as Soldier[K] | undefined,
});
const ifSet = <K extends keyof Soldier>(key: K, missing: () => Soldier[K]): SharedField<K> => ({
  send: (p) => (p[key] || undefined) as Soldier[K] | undefined,
  missing,
});
const ifOccurred = <K extends keyof Soldier>(key: K): SharedField<K> => ({
  send: (p) => (p[key] !== unsetActionTick ? p[key] : undefined),
  missing: () => unsetActionTick as Soldier[K],
});
const orNull = <K extends keyof Soldier>(key: K): SharedField<K> => ({
  send: (p) => (p[key] ?? undefined) as Soldier[K] | undefined,
  missing: () => null as Soldier[K],
});

// Who he is, where he stands, what he holds and his tally.
const identityAndBody = {
  id: sendAsIs,
  team: sendAsIs,
  teamIndex: sendAsIs,
  faction: sendAsIs,
  loadout: sendAsIs,
  // His choice for his class: the charge he throws, the scope at his eye (src/class-mastery.ts).
  mastery: orNothing("mastery"),
  // What is fitted to his gun: its rounds, and how fast he runs (src/gun-fittings.ts).
  fitting: orNothing("fitting"),
  bandageBag: orNothing("bandageBag"),
  // An enemy's coat on a spy (src/spy.ts): what he shows of his side.
  coat: orNothing("coat"),
  unarmed: sendAsIs,
  x: sendAsIs,
  y: sendAsIs,
  z: sendAsIs,
  vx: sendAsIs,
  vz: sendAsIs,
  yaw: sendAsIs,
  pitch: sendAsIs,
  hp: sendAsIs,
  crouched: sendAsIs,
} satisfies SharedFields;
const weapons = {
  weapon: sendAsIs,
  weaponId: sendAsIs,
  weaponChange: sendAsIs,
  equippedSlot: sendAsIs,
  ammo: sendAsIs,
  mountedGun: sendAsIs,
  tank: sendAsIs,
  sidecar: sendAsIs,
  slide: orNothing("slide"),
  gasMask: orNothing("gasMask"),
  periscope: sendAsIs,
  club: orNothing("club"),
  slung: orNothing("slung"),
  // The Training Grounds' pop-up figures and sacks.
  figureTarget: orNothing("figureTarget"),
  strawDummy: orNothing("strawDummy"),
  // He keeps the kit he wears when he takes up a fallen man's weapon (src/render/shared.ts wornClass).
  scavenged: orNothing("scavenged"),
} satisfies SharedFields;
const score = {
  kills: sendAsIs,
  assists: sendAsIs,
  deaths: sendAsIs,
  captures: sendAsIs,
} satisfies SharedFields;

// Actions drawn while they last: sent only while they matter, rebuilt as
// "not happening" when left off so a skipped packet cannot leave an old aim,
// throw or reload pose active.
const actions = {
  melee: orNull("melee"),
  mantle: orNull("mantle"),
  hop: orNull("hop"),
  fall: orNull("fall"),
  dash: orNothing("dash"),
  kick: orNothing("kick"),
  shove: orNothing("shove"),
  // Keep a margin for interpolation behind the authoritative tick.
  combatReaction: {
    send: (p, tick) => (p.combatReaction && tick - p.combatReaction.tick < 20 ? p.combatReaction : undefined),
    missing: () => null,
  },
  throwAction: orNull("throwAction"),
  throwUntil: ifSet("throwUntil", () => 0),
  reloadAt: ifSet("reloadAt", () => 0),
  recoilPitch: ifSet("recoilPitch", () => 0),
  recoilYaw: ifSet("recoilYaw", () => 0),
  recoilShots: ifSet("recoilShots", () => 0),
  lastShotAt: ifOccurred("lastShotAt"),
  landedAt: ifOccurred("landedAt"),
  staggerAt: ifOccurred("staggerAt"),
  duckUntil: ifSet("duckUntil", () => 0),
  barrel: {
    send: (p) => (p.barrel.heat || p.barrel.overheated ? p.barrel : undefined),
    missing: () => ({ heat: 0, overheated: false }),
  },
} satisfies SharedFields;
const wounds = {
  lastHit: { send: (p, tick) => (p.lastHit && tick - p.lastHit.tick < 24 ? p.lastHit : undefined), missing: () => null },
  woundMarks: { send: (p) => (p.woundMarks?.length ? p.woundMarks : undefined), missing: () => [] },
  downed: orNull("downed"),
  tending: orNull("tending"),
  // A sniper's mark (src/soldier-classes.ts), only while it shows.
  plate: ifSet("plate", () => undefined),
  name: ifSet("name", () => undefined),
  away: ifSet("away", () => undefined),
  chute: orNothing("chute"),
  aloft: orNothing("aloft"),
  horse: orNothing("horse"),
  thrown: orNothing("thrown"),
  behind: orNothing("behind"),
  burdened: orNothing("burdened"),
  marked: { send: (p, tick) => (p.marked && tick - p.marked.tick < markRules.ticks ? p.marked : undefined), missing: () => null },
} satisfies SharedFields;
const stance = {
  // Flat on the belly, and when that began, while the change is still easing in.
  prone: ifSet("prone", () => false),
  proneAt: { send: (p, tick) => (tick - p.proneAt < 30 ? p.proneAt : undefined), missing: () => unsetActionTick },
  // A dead man whose weapon fell (src/weapon-drops.ts) is drawn without it.
  weaponDropped: { send: (p) => p.weaponDropped || undefined },
} satisfies SharedFields;

// The fields before the pose command, then the ones after it, in wire order.
const steady = { ...identityAndBody, ...weapons, ...score };
const passing = { ...actions, ...wounds, ...stance };

/** Everything it takes to draw a soldier, whoever he is. The killcam keeps these of the last seconds (src/killcam.ts). */
export const drawnFields = [...Object.keys(steady), ...Object.keys(passing)] as (keyof Soldier)[];

type PoseCommand = Partial<Pick<Command, "aim" | "fire" | "sprint" | "firstPerson" | "observing">>;
type Steady = keyof typeof steady;
type Passing = keyof typeof passing;
export type SoldierSnapshot = Pick<Soldier, Steady> & Partial<Pick<Soldier, Passing>> & { command?: PoseCommand };

// The page's own soldier, as it is.
const local = [
  "command",
  "inventory",
  // What the room has of his picks, so the page sends them until they agree.
  "masteries",
  "reserve",
  "grenades",
  "rifleGrenades",
  // Holding Interact at wire or beside a hurt man, for the progress bar (src/downed-hud.ts).
  "wireCut",
  // What an engineer has to build with, and what he is building (src/engineer-works.ts).
  "supplies",
  "working",
  "mending",
  "bagging",
  // A spy's work, his bomb and who has doubts about him (src/spy.ts).
  "spying",
  "bombed",
  "wary",
  "dressing",
  "dressingOf",
  "smokes",
  "nextShot",
  "aimBloom",
  // Shell shock, for the page's ringing ears and wandering aim.
  "shock",
  "concussedAt",
  "concussion",
  // Half-buried (src/shell-shock.ts): the page shows the earth and the dig prompt.
  "buriedUntil",
  "buriedAt",
  "aimMotion",
  "aimSince",
  "suppression",
  "staggerUntil",
  "respawnAt",
  "protectedUntil",
  "boundaryWarning",
  "lastDeath",
  "deployAt",
  "emplacementLost",
  "packedEmplacement",
  "flameKit",
  // When the next jump may start, so the page starts it at the press as the server will.
  "nextMantle",
  "nextHop",
  "nextDash",
  // What he has earned and not yet spent (src/valour.ts).
  "valour",
] as const satisfies readonly (keyof Soldier)[];
export type LocalSoldierSnapshot = Pick<Soldier, (typeof local)[number]>;

// What a client sets for the state that never leaves the Worker. A decoded
// soldier can be drawn by the existing renderer; the client never advances
// its AI or combat simulation.
const clientOnly = (): Partial<Soldier> => ({
  reserve: 0,
  grenades: 0,
  smokes: 0,
  nextShot: 0,
  aimBloom: 0,
  suppression: 0,
  staggerUntil: 0,
  respawnAt: 0,
  protectedUntil: 0,
  nextMelee: 0,
  meleeHeld: false,
  meleeThreat: null,
  nextHop: 0,
  nextMantle: 0,
  botSmokeReadyAt: 0,
  nextDuck: 0,
  nextNearMiss: 0,
  suppressionShelter: null,
  assaultId: null,
  forwardPost: null,
  nextGrenade: 0,
  triggerHeld: false,
  triggerPressed: false,
  awareness: freshAwareness(),
  objective: 0,
  path: [],
  nextThink: 0,
  target: -1,
  spottedAt: 0,
  focusUntil: 0,
  distractedUntil: 0,
  distractedFrom: -1,
  mode: "",
  artilleryEvade: null,
});

type FieldList = [keyof Soldier, SharedField<keyof Soldier>][];
const steadyList = Object.entries(steady) as FieldList,
  passingList = Object.entries(passing) as FieldList;
const write = (out: Record<string, unknown>, fields: FieldList, p: Soldier, tick: number) => {
  for (const [key, field] of fields) out[key] = field.send ? field.send(p, tick) : p[key];
};

const blankSnapshot = shaped([...Object.keys(steady), "command", ...Object.keys(passing)]),
  blankLocal = shaped(local);
export function soldierSnapshot(p: Soldier, tick: number): SoldierSnapshot {
  const out: Record<string, unknown> = { ...blankSnapshot };
  write(out, steadyList, p, tick);
  const { aim, fire, sprint, firstPerson, observing } = p.command;
  out.command =
    aim || fire || sprint || firstPerson || observing
      ? {
          aim: aim || undefined,
          fire: fire || undefined,
          sprint: sprint || undefined,
          firstPerson: firstPerson || undefined,
          observing: observing || undefined,
        }
      : undefined;
  write(out, passingList, p, tick);
  return out as SoldierSnapshot;
}

export function localSoldierSnapshot(p: Soldier): LocalSoldierSnapshot {
  const out: Record<string, unknown> = { ...blankLocal };
  for (const key of local) out[key] = p[key];
  return out as LocalSoldierSnapshot;
}

// Every field a decoded soldier has, at what it is when nothing says
// otherwise. Each soldier starts as a copy, so all of them have one shape:
// quick to make 64 of at 60 a second, and quick for the renderer to read.
const blank = shaped(["command", ...Object.keys(steady), ...local, ...Object.keys(clientOnly()), ...Object.keys(passing)]);
// The defaults that are objects, which every soldier needs his own of.
const ownDefaults: [string, () => unknown][] = [];
Object.assign(blank, clientOnly());
for (const [key, field] of passingList) if (field.missing) blank[key] = field.missing();
for (const key in blank) {
  const value = blank[key];
  if (value && typeof value === "object") ownDefaults.push([key, () => cloneJson(value)]);
}

const written = new WeakSet<object>();
/**
 * A soldier as the page keeps him. `over`, if this made it, is a record of him
 * from an earlier tick, written over in place of a new one. A record is some 9
 * KB, and new ones for 80 men 30 times a second were a third of all the page
 * threw away. In Firefox they spread what is kept over memory it never gave
 * back, 500 MB in the first minutes of Verdun (January 2027).
 */
export function decodeSoldier(pose: SoldierSnapshot, local?: LocalSoldierSnapshot, over?: Soldier): Soldier {
  const again = !!over && written.has(over),
    soldier: Record<string, unknown> = again ? (over as unknown as Record<string, unknown>) : { ...blank };
  if (again) for (const key in soldier) soldier[key] = blank[key];
  else written.add(soldier);
  // Only what was sent is looked at: going through every field a soldier can
  // have took nearly twice as long, 128 times a tick in a full battle.
  for (const sent of [pose, local] as (Record<string, unknown> | undefined)[])
    for (const key in sent) {
      const value = sent[key];
      // Null is not happening, as when the field is left off.
      soldier[key] = (value ?? null) === null && key in passing ? blank[key] : value;
    }
  for (const [key, make] of ownDefaults) if (soldier[key] === blank[key]) soldier[key] = make();
  soldier.command = local?.command ?? { ...idle(), ...pose.command };
  return soldier as unknown as Soldier;
}
