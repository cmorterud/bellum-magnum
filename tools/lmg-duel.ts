// Weapon duel numbers: how fast each kit puts down a standing man at range,
// fired by a perfect shot who lays the sights on the middle of the chest and
// holds the trigger, through the game's own hip-fire cone, sight raise and
// recoil (no compensation for the climb). Gives time to kill by stance and
// movement, for comparing the light machine guns against bolt-action rifles.
//   npx esbuild tools/lmg-duel.ts --bundle --platform=node --format=esm --outfile=/tmp/lmg-duel.mjs && node /tmp/lmg-duel.mjs
import { hipFireOffset } from "../src/hip-fire";
import { lmgRules } from "../src/lmg-handling";
import { kickRecoil, recoverRecoil } from "../src/recoil";
import { weaponStats, damageAt, shotInterval, reloadDuration, type WeaponStats } from "../src/weapon-stats";
import type { Soldier } from "../src/sim-types";

// A standing man seen square on: head disc over a torso box (chest above stomach), legs below.
const body = {
  headR: 0.11,
  headY: 0.36,
  torsoW: 0.44,
  chestTop: 0.25,
  chestBottom: -0.05,
  stomachBottom: -0.37,
  legsBottom: -1.25,
  legW: 0.34,
};
function zoneAt(x: number, y: number) {
  if (Math.hypot(x, y - body.headY) <= body.headR) return "head" as const;
  if (Math.abs(x) <= body.torsoW / 2 && y <= body.chestTop && y > body.chestBottom) return "chest" as const;
  if (Math.abs(x) <= body.torsoW / 2 && y <= body.chestBottom && y > body.stomachBottom) return "stomach" as const;
  if (Math.abs(x) <= body.legW / 2 && y <= body.stomachBottom && y > body.legsBottom) return "legs" as const;
  return undefined;
}

let seed = 1;
const random = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

type Stance = { label: string; crouched?: boolean; prone?: boolean; speed?: number; rested?: boolean };
export const stances: Stance[] = [
  { label: "standing still" },
  { label: "crouched", crouched: true },
  { label: "prone", prone: true },
  { label: "on a parapet", rested: true },
  { label: "walking", speed: 4.5 },
];

// Mean seconds to kill (first shot at t = 0, sights already up), and the
// share of attempts that kill inside `limit` seconds.
export function duel(w: WeaponStats, stance: Stance, range: number, trials = 400, limit = 4) {
  const kind = w.role === "machineGun" ? "machineGun" : w.role === "pistol" ? "pistol" : "serviceRifle";
  let total = 0,
    kills = 0;
  for (let t = 0; t < trials; t++) {
    const p = {
      id: t,
      weapon: kind,
      weaponId: w.name,
      aimMotion: { tick: -100, from: 1, to: 1, duration: 6 },
      command: { aim: true },
      vx: stance.speed ? (kind === "machineGun" ? Math.min(stance.speed, lmgRules.aimedWalk) : stance.speed) : 0,
      vz: 0,
      crouched: !!stance.crouched,
      prone: !!stance.prone,
      recoilPitch: 0,
      recoilYaw: 0,
      recoilShots: 0,
      lastShotAt: -100,
      hp: 100,
    } as unknown as Soldier;
    let hp = 100,
      ammo = w.magazine,
      next = 0,
      reloadUntil = 0;
    for (let tick = 0; tick <= limit * 30; tick++) {
      recoverRecoil(p);
      if (tick < reloadUntil || tick < next) continue;
      if (ammo === 0) {
        ammo = w.magazine;
        reloadUntil = tick + reloadDuration(w);
        continue;
      }
      const brace = stance.prone ? ("prone" as const) : stance.rested ? ("rested" as const) : undefined;
      const hip = hipFireOffset(p, tick, random, kind === "machineGun" ? brace : undefined);
      const yaw = p.recoilYaw + hip.yaw,
        pitch = p.recoilPitch + hip.pitch;
      const zone = zoneAt(Math.tan(yaw) * range, body.chestTop - 0.15 + Math.tan(pitch) * range);
      ammo--;
      next = tick + shotInterval(w);
      kickRecoil(p, tick, kind === "machineGun" ? brace : undefined);
      if (zone) hp -= damageAt(w, zone, range);
      if (hp <= 0) {
        total += tick / 30;
        kills++;
        break;
      }
    }
  }
  return { seconds: kills ? total / kills : Infinity, within: kills / trials };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const ranges = [10, 30, 60, 100];
  const pick = ["SMLE Mk III", "Gewehr 98", "Lewis Mk I", "MG 08/15", "Chauchat"];
  console.log(`weapon        stance          ${ranges.map((r) => `${r} m`.padStart(13)).join("")}`);
  for (const name of pick) {
    const w = weaponStats.find((s) => s.name === name)!;
    for (const stance of stances) {
      const row = ranges.map((r) => {
        const d = duel(w, stance, r);
        return `${d.seconds === Infinity ? "  -  " : d.seconds.toFixed(2) + "s"} ${Math.round(d.within * 100)}%`.padStart(13);
      });
      console.log(`${name.padEnd(13)} ${stance.label.padEnd(15)} ${row.join("")}`);
    }
  }
}
