import { describe, expect, it } from "vitest";
import { battlefields } from "./battlefields";
import { battleModes } from "./battle-modes";
import { fieldGunPost } from "./bot-field-gun";
import { flagPosition } from "./ctf";
import { dist } from "./map";
import { Game } from "./simulation";
import { firingPosition } from "./combat-rules";
import { botCommand } from "./bot-brain";
import { WorldCollision } from "./collision-world";
import { prepareNavigation } from "./navigation";
import { idle } from "./command";
import { supportsTanks } from "./tanks";
import { attackLimit, attackSign } from "./zero-hour";
import { mapTraits } from "./map-traits";
import { botReach, lineReach } from "./bot-settings";

// Shared by src/bot-progress-*.test.ts, which vitest runs in parallel.
// Seeded, headless all-bot battles on every battlefield in every mode it
// offers (src/battlefields.ts), so a new map or mode is covered as soon as it
// is listed there. Each soldier must get clear of where it spawned, and the
// battle must move: flags change hands or enemy flags are taken.
export const botProgressRules = {
  // Simulated seconds per battle. Capture the flag gets longer: at 64 a
  // side on Spring Offensive the first raid reaches the enemy flag only
  // around the 50 s mark. Ypres's raids cross 90 m of cratered, flooding
  // no man's land from their reserve trenches under fire from 110 m (first
  // take at about 132 s with the rain on), so its maps get longer still.
  // Trench front CTF with field guns on (2026-12-13): the first take came at
  // 158 s on main at seed 12345, two seconds inside a 160 s window, and none
  // in 220 s at seed 1. Settling cover onto craters moved 12345's to 190 s
  // (seeds 2-5 the same or sooner), so the window is 200 s.
  seconds: 50,
  // Attack and defend behind a creeping barrage: the attack follows the guns
  // across, and Verdun's Thiaumont lies 60 m out from the German line.
  creepSeconds: 80,
  ctfSeconds: 90,
  // A map with timber slides (Sawmill Valley): its raiders fight for the ground
  // round the flag before they take it, since a take from under the guards'
  // rifles got nobody home. The first take moved from 61-102 s to 67-133 s
  // over 16 seeds, and captures from 8 to 26 (2026-12-23).
  slideCtfSeconds: 140,
  // St Eloi by night: raiders climb round seven craters and look before they
  // go in, so the first take comes at 79-114 s over four seeds (2026-12-24).
  nightCtfSeconds: 150,
  ypresCtfSeconds: 200,
  // Ypres attack and defend: the waves cross 90 m of no man's land and fight
  // into the German trench at Frezenberg, so the first flag falls later. The
  // lanes' cover (src/ypres-field.ts) slows the waves: at seed 12345 the
  // first flag is neutralized about 184 s after the whistle.
  ypresAttackSeconds: 210,
  // Ypres domination: the nearest flag a side doesn't hold is the culvert in
  // the middle of no man's land, 45 m out, and the rest stand in the other
  // side's depth beyond its trenches.
  // Its waves muster on the fire steps before going over (src/assault.ts
  // dominationWaves), so the first flag falls later than the old raids took
  // (it passed at 260 s in rain at seed 12345, where 170 s no longer did).
  ypresDominationSeconds: 260,
  // A soldier has left its spawn once it is this far from where it appeared.
  // The battle each case plays, and the one it plays as well when no flag
  // fell in the first. On the slow fields one seed in a handful sees no flag
  // fall inside the window whatever the bots are like: with respawns kept to
  // trench that a route joins to the front, Ypres domination took no flag in
  // 400 s at 12345 and nine and three at seeds 1 and 2, where main took one
  // each (2026-12-10). A mode that has really stalled takes none in either.
  seeds: [12345, 1],
  leave: 12,
  // A live enemy within this of a soldier puts it in the fight.
  inContact: 40,
  // Seconds since a soldier's last shot within which it counts as fighting.
  firedWithin: 10,
  // ...and it must do so within this long of appearing, unless it dies first.
  within: 35,
};

// The tutorial range runs scripted lessons rather than a battle.
export const botProgressCases = battlefields
  .filter((map) => !mapTraits(map).practice)
  .flatMap((field) =>
    battleModes(field)
      // Hold the Line is waves, not a battle for ground (src/hold-progress.test.ts plays those), and a
      // mission has no two sides to make progress: its sentries and crew keep their posts (src/missions/missions.test.ts).
      .filter((mode) => !mode.map.hold && mode.id !== "mission")
      .map((mode) => ({ name: `${field.id} ${mode.id}`, map: mode.map, mode: mode.id })),
  );

// Soldiers whose orders keep them at a post that may stand near their spawn:
// gun and mortar crews in action, and capture the flag guards beside the
// flag they guard. Anyone else still at the spawn is stranded.
function atPost(g: Game, p: Game["players"][number]) {
  if (p.mountedGun !== undefined || p.mode === "Laying mortar" || p.mode === "Siting gun" || p.mode === "Setting up gun") return true;
  // Called up to crew a field gun (src/bot-field-gun.ts): the guns are dug in
  // just behind each side's line, a few metres from where it spawns.
  if (fieldGunPost(g, p)) return true;
  // Gone to ground under shellfire, as a soldier should: zero hour's barrage
  // or any later fire mission (a German at Ypres who had walked ten metres
  // to a shelter bay when the check came was called stranded, 2026-12-10).
  if (p.artilleryEvade) return true;
  // A garrison at its post in a village house (src/village-tactics.ts): on the
  // Spring Offensive the village stands just behind the British forward zone.
  if (p.villagePlan && dist(p, p.villagePlan.goal) < 1.5) return true;
  // Guarding a flag his side holds, and on the move from one piece of cover there to the next: Verdun's
  // Souville glacis stands 11 m from where some of its garrison appears (2026-12-23).
  const guarded = p.villagePlan && g.sectors[p.villagePlan.objective];
  if (guarded?.owner === p.team && dist(p, guarded) < 12 && Math.hypot(p.vx, p.vz) > 1) return true;
  // Trench attack and defend (Ypres): attackers file up at their launch point
  // and wait for the next wave over the top; defenders man their firing step.
  const post = g.offensive && g.map.terrain?.firingPositions && firingPosition(g, p);
  if (post && dist(p, post) < 6) return true;
  // A defender fighting for a flag the attacker has not taken, held or knocked
  // neutral (Nimy's lock garrison stands beside the lock it defends): moving
  // between cover there is its post.
  if (g.offensive && g.offensive.attacker !== p.team && g.sectors.some((s) => s.owner !== g.offensive!.attacker && dist(p, s) < 25))
    return true;
  // Spawned at the front (Ypres's later phases put the attackers into the
  // trench they have just taken): with a live enemy this close a soldier is
  // in the fight, and holding, shooting or sheltering where it stands is not
  // being stuck. Over six seeds on main every soldier but a handful that this
  // check called stranded was one of these (2026-12-10).
  if (g.players.some((q) => q.team !== p.team && q.hp > 0 && dist(p, q) < botProgressRules.inContact)) return true;
  // Bots trade fire across open ground out to their line reach (src/bot-settings.ts,
  // 2026-12-19): a soldier with an enemy that close across open ground is in the
  // fight too (a British anti-tank rifleman 61 m from the Germans over the
  // Spring Offensive's fields; a mortarman 90 m across Ypres's no man's land).
  const reach = botReach(g.botSettings);
  if (g.players.some((q) => q.team !== p.team && q.hp > 0 && dist(p, q) < reach && dist(p, q) < lineReach(g.map, p, q, reach))) return true;
  // So is one that has fired in the last ten seconds: bots open fire out to
  // 60 m, beyond `inContact`, and a German holding a fire step of the reserve
  // trench he spawned in, shooting at the British in the line ahead, was
  // called stranded when a change moved which tick bots decide on
  // (2026-12-11).
  if (g.tick - p.lastShotAt <= botProgressRules.firedWithin * 30) return true;
  const role = g.ctf?.roles[p.id];
  const flag = role?.kind === "guard" ? g.ctf!.flags.find((f) => f.id === role.flag) : undefined;
  const at = flag && flagPosition(g, flag);
  return !!at && dist(p, at) < 15;
}

interface Life {
  at: { x: number; z: number };
  tick: number;
  left: boolean;
}

function battle(map: (typeof botProgressCases)[number]["map"], seconds: number, seed = botProgressRules.seeds[0]) {
  const g = new Game(
    new WorldCollision(map),
    true,
    480 * 30,
    seed,
    { difficulty: "regular" },
    {
      map,
      humanPlayerIds: [],
      tanks: supportsTanks(map),
      rain: true,
    },
  );
  prepareNavigation(g.map);
  const lives = new Map<number, Life>();
  const stranded: string[] = [];
  let captures = 0,
    takes = 0;
  const limit = botProgressRules.within * 30;
  // Attack and defend opens with zero hour (src/zero-hour.ts): the attackers
  // wait for the whistle, so the battle is timed from it.
  const start = g.offensive?.zeroHour?.at ?? 0;
  const barrages = new Set<number>();
  while (g.phase === "playing" && g.tick < start + seconds * 30) {
    g.step(g.players[0].hp > 0 ? botCommand(g, g.players[0]) : idle());
    for (const e of g.events) {
      // Neutralizing counts: in attack and defend the first flags must be
      // knocked out of the defender's hands before anyone can take them.
      if (e.type === "capture" || e.type === "neutralized") captures++;
      if (e.type === "flag" && e.action === "take") takes++;
    }
    for (const b of g.offensive?.zeroHour?.barrages ?? []) barrages.add(b.id);
    if (g.tick < start) continue;
    for (const p of g.players) {
      if (p.hp <= 0) {
        lives.delete(p.id);
        continue;
      }
      let life = lives.get(p.id);
      if (!life) lives.set(p.id, (life = { at: { x: p.x, z: p.z }, tick: g.tick, left: false }));
      if (life.left) continue;
      // Time spent wounded, or bandaging (src/downed.ts), stops the clock.
      // So does time under zero hour's opening bombardment, sheltering as a
      // defender should: in a forward trench it can last most of the window.
      // Time manning a machine gun is time at a post too: a gunner who comes
      // off the gun a moment before the check is setting out, not stranded.
      // An attacker held behind a creeping barrage still walking onto the
      // next line (src/zero-hour.ts attackLimit) is waiting on the guns.
      const line = g.offensive?.attacker === p.team ? attackLimit(g) : null;
      const held = line !== null && p.x * attackSign(p.team) >= line - 4;
      if (
        held ||
        p.downed ||
        p.tending ||
        p.dressing ||
        p.mountedGun !== undefined ||
        (p.artilleryEvade && barrages.has(p.artilleryEvade.mission))
      ) {
        life.tick++;
        continue;
      }
      if (dist(p, life.at) >= botProgressRules.leave) life.left = true;
      else if (g.tick - life.tick === limit && !atPost(g, p))
        stranded.push(
          `${p.team} ${p.id} (${p.weapon}, ${p.mode}) spawned at ${life.at.x.toFixed(1)},${life.at.z.toFixed(1)}, now ${p.x.toFixed(1)},${p.z.toFixed(1)}`,
        );
    }
  }
  return { g, stranded, captures, takes };
}

// Defines the tests for every `count`th case from `shard`: the battles take
// about 90 s in all, so three files share them.
export function botProgressShard(shard: number, count: number) {
  describe("bots leave the spawn and make progress", () => {
    if (shard === 0)
      it("covers every offered battlefield and mode", () => {
        expect(botProgressCases.length).toBeGreaterThanOrEqual(battlefields.filter((map) => !mapTraits(map).practice).length);
      });
    botProgressCases.forEach((c, i) => {
      if (i % count !== shard) return;
      it(c.name, { timeout: 300_000 }, () => {
        const ctf = c.mode === "ctf" || c.map.scoring === "ctf";
        const seconds = !ctf
          ? c.map.offensive && c.map.layoutWiden
            ? botProgressRules.ypresAttackSeconds
            : c.map.homesHeld
              ? botProgressRules.ypresDominationSeconds
              : c.map.offensive?.zeroHour?.creep
                ? botProgressRules.creepSeconds
                : botProgressRules.seconds
          : c.map.layoutWiden
            ? botProgressRules.ypresCtfSeconds
            : c.map.slides
              ? botProgressRules.slideCtfSeconds
              : c.map.night
                ? botProgressRules.nightCtfSeconds
                : botProgressRules.ctfSeconds;
        let { stranded, captures, takes } = battle(c.map, seconds);
        if (stranded.length) console.log(stranded.join("\n"));
        expect(
          stranded,
          `${c.name}: soldiers still within ${botProgressRules.leave} m of their spawn after ${botProgressRules.within} s`,
        ).toEqual([]);
        // No flag in the window: the second seed says whether the mode has
        // stalled or the first battle was the odd one out.
        if (!(ctf ? takes : captures)) ({ captures, takes } = battle(c.map, seconds, botProgressRules.seeds[1]));
        if (ctf) expect(takes, `${c.name}: no enemy flag taken in ${seconds} s`).toBeGreaterThan(0);
        else expect(captures, `${c.name}: no flag captured or neutralized in ${seconds} s`).toBeGreaterThan(0);
      });
    });
  });
}
