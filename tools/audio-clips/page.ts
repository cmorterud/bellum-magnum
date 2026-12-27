// Renders scripted battle soundscapes through the game's own BattleAudio in an
// OfflineAudioContext, for listening clips (tools/weapon-audio-clips.mjs).
// The same scenes run against an older checkout for before/after: anything
// the old mixer never voiced is left out there, as it was in the game.
import { playHit } from "../../src/hit-sound";
import type { VoiceCall } from "../../src/voice-bank";
import { BattleAudio } from "../../src/battle-audio";
import type { SoundCue } from "../../src/battlefield";
import type { FactionId } from "../../src/loadouts";

type Cue = Omit<SoundCue, "distance" | "seed"> & { seed?: number };
type Step = { t: number; cue?: Cue; run?: (a: BattleAudio) => void };
const ear = { x: 0, y: 1.6, z: 0 };
const at = (x: number, z: number, y = 1.5) => ({ x, y, z });
const rate = 48000;

function scene(name: string): { seconds: number; space: string; enclosed?: number; weapons: string[]; steps: Step[]; army?: FactionId } {
  const steps: Step[] = [];
  const cue = (t: number, c: Cue) => steps.push({ t, cue: c });
  const run = (t: number, f: (a: BattleAudio) => void) => steps.push({ t, run: f });
  // The ringing and muffling after a blast `range` m from a shell of reach `reach`.
  const shock = (t: number, distance: number, reach: number) => {
    const strength = Math.max(0, 1 - distance / reach);
    for (let k = 0; k <= 105; k++) run(t + 0.02 + k / 30, (a) => a.muffle(strength * Math.exp(-(k / 30) * 1.6)));
  };
  const own = (t: number, weaponId: string, kind: SoundCue["kind"] = "serviceRifle", bolt = true) => {
    cue(t, { kind, at: ear, volume: kind === "heavyGun" ? 0.55 : kind === "serviceRifle" ? 0.5 : 0.4, local: true, weaponId });
    if (kind !== "machineGun" && kind !== "heavyGun" && weaponId !== "Webley Mk VI")
      cue(t + 0.36, { kind: "brass", at: ear, volume: 0.09, local: true, soft: true });
    if (bolt) {
      cue(t + 0.45, { kind: "bolt", at: ear, volume: 0.17, local: true, weaponId, action: "boltOpen" });
      cue(t + 0.7, { kind: "bolt", at: ear, volume: 0.17, local: true, weaponId, action: "boltClose" });
    }
  };
  const burst = (t: number, weaponId: string, rounds: number, every: number, kind: SoundCue["kind"], where?: { x: number; z: number }) => {
    for (let i = 0; i < rounds; i++) {
      const local = !where;
      cue(t + i * every, {
        kind,
        at: local ? ear : at(where!.x, where!.z),
        volume: local ? (kind === "heavyGun" ? 0.55 : 0.4) : kind === "heavyGun" ? 0.38 : 0.3,
        local,
        weaponId,
        seed: i * 13 + t * 7,
      });
      if (local && i % 3 === 0) cue(t + i * every + 0.35, { kind: "brass", at: ear, volume: 0.07, local: true, seed: i });
    }
  };
  // The opening's score by itself (music:<army>), or with the fight breaking
  // out under it (music-battle:<army>): the wait, the whistle, and gone.
  const [title, army = "british"] = name.split(":");
  if (title === "music" || title === "music-battle") {
    const whistle = 12,
      seconds = 26;
    for (let t = 0.05; t < seconds; t += 0.1) run(t, (a) => a.music.update(Math.max(0, whistle - t)));
    if (title === "music-battle") {
      const near = [
        [18, -22],
        [-26, -30],
        [40, -60],
        [-70, -90],
        [9, -14],
      ];
      for (let i = 0; whistle + 2 + i * 0.47 < seconds; i++) {
        const t = whistle + 2 + i * 0.47,
          [x, z] = near[i % near.length];
        cue(t, { kind: "serviceRifle", at: at(x, z), volume: 0.3, weaponId: i % 2 ? "Gewehr 98" : "SMLE Mk III", seed: i });
        if (i % 9 === 0) burst(t, "MG 08/15", 9, 0.12, "machineGun", { x: 60, z: -90 });
        if (i % 13 === 0) cue(t, { kind: "artillery", at: at(-30 + (i % 50), -45, 0.2), volume: 0.85, blast: "field", seed: i });
        if (i % 7 === 0) own(t, "SMLE Mk III");
      }
    }
    return { seconds, space: "open", weapons: ["SMLE Mk III", "Gewehr 98", "MG 08/15"], steps, army: army as FactionId };
  }
  switch (name) {
    case "rifles": {
      const rifles = ["SMLE Mk III", "Gewehr 98", "Berthier Mle 1916", "Scoped Lebel", "Mauser 1903", "Karabiner 98AZ"];
      rifles.forEach((id, i) => {
        own(0.3 + i * 2.4, id);
        own(1.4 + i * 2.4, id, "serviceRifle", false);
      });
      return { seconds: 15.5, space: "open", weapons: rifles, steps };
    }
    case "machine-guns": {
      burst(0.3, "Lewis Mk I", 14, 0.109, "machineGun");
      burst(2.5, "MG 08/15", 13, 0.12, "machineGun");
      burst(4.7, "Chauchat", 7, 0.25, "machineGun");
      burst(7.0, "Vickers", 14, 0.133, "heavyGun");
      burst(9.4, "MG 08", 14, 0.133, "heavyGun");
      burst(11.8, "Hotchkiss M1914", 12, 0.133, "heavyGun");
      return {
        seconds: 15.5,
        space: "open",
        weapons: ["Lewis Mk I", "MG 08/15", "Chauchat", "Vickers", "MG 08", "Hotchkiss M1914"],
        steps,
      };
    }
    case "pistols-tankgewehr": {
      ["Webley Mk VI", "P08 Luger", "Mauser C96", "Ruby"].forEach((id, i) => {
        own(0.3 + i * 1.6, id, "pistol", false);
        own(0.75 + i * 1.6, id, "pistol", false);
      });
      own(7, "Tankgewehr M1918", "serviceRifle", false);
      cue(8.6, { kind: "clip", at: ear, volume: 0.17, local: true, weaponId: "Tankgewehr M1918", action: "cartridge" });
      own(9.6, "Tankgewehr M1918", "serviceRifle", false);
      return { seconds: 13, space: "open", weapons: ["Webley Mk VI", "P08 Luger", "Mauser C96", "Ruby", "Tankgewehr M1918"], steps };
    }
    case "hits": {
      // Your own rounds striking home: a body, a head, a man put down, a man killed, twice each.
      (["hit", "head", "down", "kill"] as const).forEach((grade, i) => {
        for (const k of [0, 1]) {
          const t = 0.3 + i * 3 + k * 1.3;
          own(t, "SMLE Mk III");
          steps.push({ t: t + 0.18, run: (audio) => playHit(audio, grade) });
        }
      });
      return { seconds: 12.5, space: "open", weapons: ["SMLE Mk III"], steps };
    }
    case "handling": {
      // Everything the hands do: the trench gun fired, pumped and loaded shell
      // by shell, an empty trigger, an MP 18, then a Vickers and a field gun
      // being reloaded.
      const work = (t: number, weaponId: string, action: string, volume = 0.17) =>
        cue(t, { kind: "bolt", at: ear, volume, local: true, weaponId, action });
      for (const t of [0.3, 1.5]) {
        cue(t, { kind: "rifle", at: ear, volume: 0.5, local: true, weaponId: "Trench gun" });
        work(t + 0.2, "Trench gun", "pumpBack");
        work(t + 0.55, "Trench gun", "pumpHome");
      }
      for (let i = 0; i < 3; i++) work(2.9 + i * 0.5, "Trench gun", "shell");
      work(4.7, "Trench gun", "dry", 0.15);
      burst(5.3, "MP 18", 9, 0.133, "rifle");
      for (const [t, action] of [
        [7.4, "coverOpen"],
        [7.9, "magazineOut"],
        [8.9, "belt"],
        [9.7, "coverClose"],
        [10.1, "crank"],
        [10.5, "crank"],
      ] as const)
        work(t, "Vickers", action, 0.2);
      for (const [t, action] of [
        [11.4, "breechOpen"],
        [11.8, "shellCase"],
        [13, "shellIn"],
        [13.7, "breechClose"],
      ] as const)
        work(t, "FK 96 n.A.", action, 0.2);
      return { seconds: 15, space: "open", weapons: ["Trench gun", "MP 18", "Vickers"], steps };
    }
    case "distance": {
      // The same rifle from 8 m out to 400 m, alternating sides, then a
      // machine gun 300 m off.
      [8, 40, 90, 160, 260, 400].forEach((d, i) => {
        const side = i % 2 ? -1 : 1;
        for (let k = 0; k < 2; k++)
          cue(0.3 + i * 2.2 + k * 0.7, {
            kind: "serviceRifle",
            at: at(side * d * 0.6, -d * 0.8),
            volume: 0.3,
            weaponId: "Gewehr 98",
            seed: i * 5 + k,
          });
      });
      burst(13.6, "MG 08/15", 16, 0.12, "machineGun", { x: -120, z: -275 });
      return { seconds: 17.5, space: "open", weapons: ["Gewehr 98", "MG 08/15"], steps };
    }
    case "under-fire": {
      // An enemy gun 150 m off firing on you: rounds snapping past and
      // striking the trench round you.
      const surfaces = ["earth", "sandbag", "wood", "earth", "stone", "metal", "earth", "mud", "stone", "wood", "water", "earth"] as const;
      for (let k = 0; k < 3; k++) {
        const t0 = 0.4 + k * 2.6;
        burst(t0, "MG 08/15", 9, 0.12, "machineGun", { x: 60, z: -138 });
        for (let i = 0; i < 9; i++) {
          // The bullet outruns its report: snaps and strikes come first.
          const t = t0 + i * 0.12 - 0.3;
          if (i % 2 === 0) cue(t, { kind: "crack", at: at(0.6 - i * 0.2, -0.5, 1.8), volume: 0.24 + (i % 3) * 0.04, seed: k * 9 + i });
          const surface = surfaces[(k * 9 + i) % surfaces.length];
          cue(t + 0.01, { kind: "impact", at: at(((i * 7) % 5) - 2, -1.5 - (i % 3), 0.5), volume: 0.2, surface, seed: k * 9 + i });
          if ((surface === "stone" || surface === "metal") && i % 2)
            cue(t + 0.012, { kind: "ricochet", at: at(1, -2, 0.6), volume: 0.18, seed: i });
        }
      }
      // A pistol round whirring past, and the reply from your own rifle.
      cue(8.6, { kind: "crack", at: at(0.4, 0, 1.7), volume: 0.3, subsonic: true, seed: 3 });
      own(9.3, "SMLE Mk III");
      return { seconds: 11.5, space: "open", enclosed: 0.8, weapons: ["MG 08/15", "SMLE Mk III"], steps };
    }
    case "enemy-direction": {
      // An enemy rifle, then a machine gun, from the left, the right, ahead
      // and behind, each alone; then the same four with a battle going on.
      const round = [
        [-30, -4],
        [30, -4],
        [0, -32],
        [0, 32],
      ];
      for (const pass of [0, 13]) {
        round.forEach(([x, z], i) => {
          const t = pass + 0.4 + i * 3;
          for (let k = 0; k < 2; k++)
            cue(t + k * 0.7, { kind: "serviceRifle", at: at(x, z), volume: 0.3, weaponId: "Gewehr 98", hostile: true, seed: i * 5 + k });
          for (let k = 0; k < 6; k++)
            cue(t + 1.5 + k * 0.12, {
              kind: "machineGun",
              at: at(x, z),
              volume: 0.3,
              weaponId: "MG 08/15",
              hostile: true,
              seed: i * 9 + k,
            });
        });
      }
      for (let i = 0; i < 40; i++) {
        const a = i * 2.4,
          d = 45 + ((i * 37) % 200);
        cue(13.2 + i * 0.3, {
          kind: "serviceRifle",
          at: at(Math.sin(a) * d, -Math.cos(a) * d),
          volume: 0.3,
          weaponId: i % 2 ? "SMLE Mk III" : "Gewehr 98",
          hostile: i % 2 === 0,
          seed: 200 + i,
        });
      }
      return { seconds: 27, space: "open", weapons: ["Gewehr 98", "MG 08/15", "SMLE Mk III"], steps };
    }
    case "artillery": {
      cue(0.3, { kind: "grenade", at: at(9, -10, 0.2), volume: 0.65, blast: "grenade" });
      shock(0.3, 13, 16);
      cue(2.4, { kind: "mortarLaunch", at: at(-4, 3, 0.4), volume: 0.4 });
      cue(4.6, { kind: "grenade", at: at(20, -55, 0.2), volume: 0.65, blast: "mortar" });
      cue(6.4, { kind: "fieldGun", at: at(-80, 190, 2), volume: 0.42, arrived: true });
      cue(6.9, { kind: "fieldGun", at: at(-60, 195, 2), volume: 0.42, arrived: true, seed: 2 });
      cue(9.0, { kind: "artillery", at: at(-12, -18, 0.2), volume: 0.85, blast: "field" });
      shock(9.0, 22, 30);
      cue(12.5, { kind: "tankGun", at: at(35, -50, 2), volume: 0.5 });
      cue(14.5, { kind: "artillery", at: at(70, -95, 0.2), volume: 1, blast: "heavy" });
      cue(17.5, { kind: "artillery", at: at(-200, -300, 0.2), volume: 0.85, blast: "field" });
      cue(19.5, { kind: "gasShell", at: at(15, -30, 0.2), volume: 0.32 });
      return { seconds: 23, space: "open", weapons: [], steps };
    }
    case "spaces": {
      // A comrade's rifle 10 m off, heard out in the open, from the bottom of
      // a trench, in Verdun's woods and in a Gallipoli gully.
      const spaces = [
        ["open", 0],
        ["open", 1],
        ["woods", 0],
        ["gully", 0],
      ] as const;
      spaces.forEach(([space, enclosed], i) => {
        run(0.05 + i * 3, (a) => a.surroundings?.(enclosed));
        for (let k = 0; k < 2; k++)
          cue(0.3 + i * 3 + k * 1.1, { kind: "serviceRifle", at: at(-6, -8), volume: 0.3, weaponId: "SMLE Mk III", seed: i * 3 + k });
      });
      return { seconds: 12.5, space: "open", weapons: ["SMLE Mk III"], steps };
    }
    case "flamethrower": {
      for (let i = 0; i < 22; i++) cue(0.3 + i * 0.1, { kind: "flame", at: ear, volume: 0.17, local: true, actor: 0, seed: i });
      for (let i = 0; i < 25; i++) cue(3.6 + i * 0.1, { kind: "flame", at: at(8, -6), volume: 0.17, actor: 7, seed: i });
      return { seconds: 7, space: "open", weapons: [], steps };
    }
    default: {
      // Twenty seconds of a big battle: rifles at every range, guns
      // hammering, mortars and shells, rounds snapping past.
      let s = 7;
      const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
      const ids = ["Gewehr 98", "SMLE Mk III", "Gewehr 98", "Karabiner 98AZ", "SMLE Mk III"];
      for (let i = 0; i < 260; i++) {
        const d = 15 + Math.pow(r(), 0.7) * 390,
          a = (r() - 0.5) * Math.PI * 1.6;
        cue(r() * 19.5, {
          kind: "serviceRifle",
          at: at(Math.sin(a) * d, -Math.cos(a) * d),
          volume: 0.3,
          weaponId: ids[i % ids.length],
          seed: i,
        });
      }
      burst(1, "MG 08/15", 20, 0.12, "machineGun", { x: 90, z: -160 });
      burst(4.5, "Vickers", 28, 0.133, "heavyGun", { x: -40, z: 25 });
      burst(9, "MG 08", 25, 0.133, "heavyGun", { x: -150, z: -230 });
      burst(13, "Lewis Mk I", 16, 0.109, "machineGun", { x: 14, z: -6 });
      own(3, "SMLE Mk III");
      own(4.1, "SMLE Mk III");
      own(11, "SMLE Mk III");
      own(17.5, "SMLE Mk III");
      for (let i = 0; i < 14; i++) cue(2 + r() * 17, { kind: "crack", at: at(r() * 2 - 1, -0.5, 1.8), volume: 0.22 + r() * 0.1, seed: i });
      for (let i = 0; i < 30; i++)
        cue(1 + r() * 18, {
          kind: "impact",
          at: at(r() * 20 - 10, -3 - r() * 15, 0.3),
          volume: 0.2,
          surface: (["earth", "mud", "sandbag", "wood"] as const)[i % 4],
          seed: i,
        });
      [
        [2.2, 120, -180],
        [6.5, -60, -90],
        [10.2, 30, -45],
        [15.5, 200, -320],
        [18, -25, -60],
      ].forEach(([t, x, z], i) =>
        cue(t, { kind: "artillery", at: at(x, z, 0.2), volume: 0.85, blast: i % 2 ? "field" : "heavy", seed: i }),
      );
      [
        [5, 18, -40],
        [12, -30, -70],
      ].forEach(([t, x, z]) => cue(t, { kind: "grenade", at: at(x, z, 0.2), volume: 0.65, blast: "mortar" }));
      shock(10.2, 54, 60);
      return { seconds: 22, space: "open", weapons: [...new Set(ids), "MG 08/15", "Vickers", "MG 08", "Lewis Mk I"], steps };
    }
  }
}

const oldKinds = new Set([
  "rifle",
  "serviceRifle",
  "machineGun",
  "pistol",
  "heavyGun",
  "brass",
  "bolt",
  "clip",
  "crack",
  "artillery",
  "grenade",
  "flame",
]);
// What the old mixer heard of a cue, if anything.
function before(c: Cue, distance: number): Cue | undefined {
  const kind = c.kind === "fieldGun" || c.kind === "tankGun" ? "artillery" : c.kind === "gasShell" ? "grenade" : c.kind;
  if (!oldKinds.has(kind)) return undefined;
  const reach = kind === "artillery" ? (c.kind === "fieldGun" ? 340 : 140) : kind === "grenade" ? 90 : 125;
  if (!c.local && distance >= reach) return undefined;
  return { ...c, kind, volume: c.kind === "gasShell" ? 0.32 : c.volume };
}

// One soldier's battle (tools/battle-ear.ts) through the mixer: every sound
// (all), only those marked as danger to him, or only the rest. The two stems
// are taken before the limiter, with every sound still asked for, so what is
// dropped, cut short or pushed down is just what it is in the full mix.
type Heard = SoundCue & { t: number; danger: string };
type Ear = { t: number; x: number; y: number; z: number; yaw: number; pitch: number; muffle: number; enclosed: number; hp: number };
type Battle = { seconds: number; space: string; weapons: string[]; cues: Heard[]; voices?: (VoiceCall & { t: number })[]; ears: Ear[] };
async function hearBattle(battle: Battle, stem: "all" | "raw" | "danger" | "rest") {
  const context = new OfflineAudioContext(2, Math.round((battle.seconds + 1) * rate), rate);
  Object.assign(context, { createMediaStreamDestination: () => Object.assign(context.createGain(), { stream: null }) });
  if (stem !== "all") context.createDynamicsCompressor = () => Object.assign(context.createGain(), noLimiter()) as never;
  const Real = window.AudioContext;
  (window as unknown as { AudioContext: unknown }).AudioContext = function () {
    return context;
  };
  const audio = new BattleAudio();
  window.AudioContext = Real;
  (audio as unknown as { running: boolean }).running = true;
  await audio.prepare(battle.space as never, battle.weapons, [1]);
  await audio.men?.load();
  // Plain panning only: Chrome fetches its model of the head and ears (HRTF)
  // with the first panner that asks for it, and an offline render paused at
  // that moment can lock up for good. A live game never waits for it.
  const createPanner = context.createPanner.bind(context);
  context.createPanner = () => {
    const pan = createPanner();
    Object.defineProperty(pan, "panningModel", { value: "equalpower", writable: true });
    return pan;
  };
  // A silenced sound is still made and still takes its place; it just reaches nothing.
  let silent = false;
  const nowhere = context.createGain();
  for (const make of ["createBufferSource", "createOscillator"] as const) {
    const real = context[make].bind(context) as () => AudioScheduledSourceNode;
    (context as unknown as Record<string, unknown>)[make] = () => {
      const source = real();
      if (silent) {
        source.connect(nowhere);
        source.connect = ((to: AudioNode) => to) as never;
      }
      return source;
    };
  }
  const quantum = 128 / rate,
    times = new Map<number, (() => void)[]>();
  const when = (t: number, f: () => void) => {
    const at = Math.max(quantum, Math.round(t / quantum) * quantum);
    const list = times.get(at);
    if (list) list.push(f);
    else times.set(at, [f]);
  };
  for (const e of battle.ears)
    when(e.t, () => {
      audio.listener(e, e.yaw, e.pitch);
      audio.muffle(e.muffle);
      if (e.enclosed >= 0) audio.surroundings(e.enclosed);
    });
  for (const c of battle.cues)
    when(c.t, () => {
      silent = stem === "danger" ? !c.danger : stem === "rest" && !!c.danger;
      audio.play(c);
      silent = false;
    });
  for (const v of battle.voices ?? [])
    when(v.t, () => {
      silent = stem === "danger";
      audio.men?.say(v);
      silent = false;
    });
  for (const [t, group] of times)
    context.suspend(t).then(() => {
      // Whatever goes wrong in one sound, the render goes on, or it would wait for ever.
      try {
        for (const f of group) f();
      } catch (error) {
        setTimeout(() => {
          throw error;
        });
      }
      void context.resume();
    });
  return { buffer: await context.startRendering(), stats: audio.stats };
}
const noLimiter = () => {
  const dead = () => ({ value: 0 });
  return { threshold: dead(), knee: dead(), ratio: dead(), attack: dead(), release: dead() };
};
// The ear's own weighting, near enough: little below 200 Hz, most from 1.5 kHz up.
async function weighted(buffer: AudioBuffer) {
  const c = new OfflineAudioContext(2, buffer.length, rate),
    source = c.createBufferSource(),
    high = c.createBiquadFilter(),
    shelf = c.createBiquadFilter();
  source.buffer = buffer;
  high.type = "highpass";
  high.frequency.value = 200;
  shelf.type = "highshelf";
  shelf.frequency.value = 1500;
  shelf.gain.value = 4;
  source.connect(high).connect(shelf).connect(c.destination);
  source.start();
  return c.startRendering();
}
function power(buffer: AudioBuffer, from: number, to: number) {
  let sum = 0;
  const a = Math.max(0, Math.round(from * rate)),
    b = Math.min(buffer.length, Math.round(to * rate));
  for (let ch = 0; ch < 2; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = a; i < b; i++) sum += data[i] * data[i];
  }
  return sum / Math.max(1, (b - a) * 2);
}
const dB = (p: number) => 10 * Math.log10(p + 1e-12);
// How long after it reaches him each kind of danger is judged over (s).
const spans: Record<string, number> = { crack: 0.08, steps: 0.14, nearShot: 0.16, shotAtMe: 0.16, shell: 1 };
async function measureMix(battle: Battle) {
  const [all, raw, danger, rest] = await Promise.all((["all", "raw", "danger", "rest"] as const).map((s) => hearBattle(battle, s)));
  const [d, r] = await Promise.all([weighted(danger.buffer), weighted(rest.buffer)]);
  const own = battle.cues
    .filter((c) => c.local && ["rifle", "serviceRifle", "machineGun", "pistol", "heavyGun"].includes(c.kind))
    .map((c) => c.t);
  const rows: { kind: string; over: number; level: number }[] = [];
  for (const c of battle.cues) {
    if (!c.danger) continue;
    const arrives = c.kind === "incoming" ? Math.max(0, (c.path?.at(-1)?.t ?? 1) - 1) : 0;
    const instant = c.arrived || c.kind === "crack" || c.danger === "steps" || c.kind === "incoming";
    const at = c.t + (c.delay ?? 0) + arrives + (instant ? 0 : c.distance / 343),
      span = spans[c.danger];
    // His own shot drowns anything; that is as it should be.
    if (at + span > battle.seconds || own.some((t) => t > at - 0.25 && t < at + span)) continue;
    const level = dB(power(d, at, at + span));
    rows.push({ kind: c.danger, over: level - dB(power(r, at, at + span)), level });
  }
  const squash: number[] = [];
  for (let t = 0; t < battle.seconds; t += 0.1) {
    const before = dB(power(raw.buffer, t, t + 0.1));
    if (before > -50) squash.push(dB(power(all.buffer, t, t + 0.1)) - before);
  }
  return { rows, squash, stats: all.stats, loud: dB(power(all.buffer, 0, battle.seconds)) };
}
Object.assign(window, {
  measureMix,
  renderBattle: async (battle: Battle) => {
    const { buffer, stats } = await hearBattle(battle, "all");
    return { rate, pcm: samplesOf(buffer), stats };
  },
});

function samplesOf(buffer: AudioBuffer) {
  const [left, right] = [buffer.getChannelData(0), buffer.getChannelData(1)];
  // Interleaved 16-bit samples as base64: a two-minute score is too many numbers to hand over one by one.
  const pcm = new Int16Array(left.length * 2);
  for (let i = 0; i < left.length; i++) {
    pcm[i * 2] = Math.round(Math.max(-1, Math.min(1, left[i])) * 32767);
    pcm[i * 2 + 1] = Math.round(Math.max(-1, Math.min(1, right[i])) * 32767);
  }
  const bytes = new Uint8Array(pcm.buffer);
  let text = "";
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(text);
}

async function render(name: string, old: boolean) {
  const s = scene(name);
  const context = new OfflineAudioContext(2, Math.round(s.seconds * rate), rate);
  // Older mixers capture to a stream, which an offline render cannot have.
  Object.assign(context, { createMediaStreamDestination: () => Object.assign(context.createGain(), { stream: null }) });
  const Real = window.AudioContext;
  (window as unknown as { AudioContext: unknown }).AudioContext = function () {
    return context;
  };
  const audio = new BattleAudio();
  window.AudioContext = Real;
  (audio as unknown as { running: boolean }).running = true;
  const fresh = audio as BattleAudio & { prepare?: BattleAudio["prepare"]; surroundings?: BattleAudio["surroundings"] };
  if (!old && fresh.prepare) {
    if (s.army) audio.music.volume(0.7);
    await fresh.prepare(s.space as never, s.weapons, [1], s.army);
    fresh.surroundings?.(s.enclosed ?? 0);
  }
  audio.listener(ear, 0, 0);
  const quantum = 128 / rate;
  const times = new Map<number, Step[]>();
  for (const step of s.steps) {
    const t = Math.max(quantum, Math.round(step.t / quantum) * quantum);
    times.set(t, [...(times.get(t) ?? []), step]);
  }
  let seed = 1;
  for (const [t, group] of times)
    context.suspend(t).then(() => {
      for (const step of group) {
        if (step.run) {
          if (!old || !step.run.toString().includes("surroundings")) step.run(audio);
          continue;
        }
        const c = step.cue!,
          distance = Math.hypot(c.at.x - ear.x, c.at.y - ear.y, c.at.z - ear.z);
        const played = old ? before(c, distance) : c;
        if (played) audio.play({ ...played, distance, seed: c.seed ?? seed++ } as SoundCue);
      }
      void context.resume();
    });
  const buffer = await context.startRendering();
  return {
    rate,
    pcm: samplesOf(buffer),
    stats: audio.stats,
    music: s.army ? audio.music.stats : undefined,
    bank: audio.bankStats,
  };
}
(window as unknown as { renderScene: typeof render }).renderScene = render;
