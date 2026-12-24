// What the sound bank holds, as groups of jobs: each job renders one take of
// one sound (src/gun-synth.ts). The worker runs a whole group at once; with no
// worker, the page runs one job per idle slice so no frame waits on it.
import {
  blast,
  brass,
  crack,
  flameIgnite,
  flameLoop,
  foley,
  foleyActions,
  impact,
  mortarLaunch,
  ricochet,
  shot,
  space,
  whizz,
  type ImpactKind,
  type Range,
  type Rendered,
  type Space,
} from "./gun-synth";
import { drum, drumTakes, hall, isPitched, note, pitchesOf, type Instrument } from "./music-synth";
import { blastVoices, shotVoices, takes, type BlastKey, type ShotKey } from "./gun-voices";

export interface BankJob {
  key: string;
  take: number;
  render: () => Rendered;
}

const impactKinds: ImpactKind[] = ["earth", "mud", "sand", "chalk", "wood", "stone", "metal", "sandbag", "water", "flesh", "leaf", "glass"];
const ranges: Range[] = ["near", "mid", "far"];
const repeat = (key: string, count: number, render: (take: number) => Rendered): BankJob[] =>
  Array.from({ length: count }, (_, take) => ({ key, take, render: () => render(take) }));

export function groupJobs(group: string): BankJob[] {
  const [kind, arg, extra] = group.split(":");
  switch (kind) {
    case "shot": {
      const voice = shotVoices[arg as ShotKey];
      if (!voice) return [];
      // The big guns are heard seldom enough that two takes do.
      return (["near", "mid"] as const).flatMap((range) =>
        repeat(`shot:${arg}:${range}`, voice.weight > 2 ? 2 : takes[range], (take) => shot(voice, range, take + 1)),
      );
    }
    case "far": {
      const voice = shotVoices[arg as ShotKey];
      return voice ? repeat(`shot:${arg}:far`, takes.far, (take) => shot(voice, "far", take + 11)) : [];
    }
    case "blast": {
      const voice = blastVoices[arg as BlastKey];
      return voice
        ? ranges.flatMap((range) => repeat(`blast:${arg}:${range}`, range === "far" ? 1 : 2, (take) => blast(voice, range, take + 1)))
        : [];
    }
    case "launch":
      return ranges.flatMap((range) =>
        repeat(`launch:${arg}:${range}`, range === "far" ? 1 : 2, (take) => mortarLaunch(arg === "1", range, take + 1)),
      );
    case "snap":
      return [
        ...repeat("crack", 6, (take) => crack(take + 1)),
        ...repeat("whizz", 4, (take) => whizz(take + 1)),
        ...repeat("ricochet", 5, (take) => ricochet(take + 1)),
      ];
    case "impact":
      return impactKinds.flatMap((k) => repeat(`impact:${k}`, 3, (take) => impact(k, take + 1)));
    case "foley": {
      const pitch = Number(arg) || 1;
      return foleyActions.flatMap((action) => repeat(`foley:${arg}:${action}`, 2, (take) => foley(action, pitch, take + 1)));
    }
    case "brass":
      return [...repeat("brass:hard", 3, (take) => brass(false, take + 1)), ...repeat("brass:soft", 2, (take) => brass(true, take + 1))];
    case "flame":
      return [...repeat("flame:loop", 1, (take) => flameLoop(take + 1)), ...repeat("flame:ignite", 2, (take) => flameIgnite(take + 1))];
    // One instrument of the score (src/music-score.ts), or the hall it plays in.
    case "music": {
      if (arg === "hall") return repeat("music:hall", 1, () => hall(Number(extra) || 48000));
      const instrument = arg as Instrument;
      return isPitched(instrument)
        ? pitchesOf(instrument).flatMap((pitch) => repeat(`music:${arg}:${pitch}`, 1, () => note(instrument, pitch)))
        : repeat(`music:${arg}`, drumTakes[instrument] ?? 0, (take) => drum(instrument, take));
    }
    case "space":
      return repeat(`space:${arg}`, 1, () => space(arg as Space, Number(extra) || 48000));
    default:
      return [];
  }
}

// Built first, before any weapon of the battle in particular.
export const coreGroups = [
  "shot:rifle",
  "shot:machineGun",
  "shot:pistol",
  "snap",
  "blast:grenade",
  "blast:field",
  "impact",
  "far:rifle",
  "far:machineGun",
  "far:pistol",
  "blast:mortar",
  "blast:heavy",
  "blast:gas",
  "brass",
  "foley:1",
  "shot:heavyGun",
  "launch:0",
  "launch:1",
  "flame",
  "shot:fieldGun",
  "far:fieldGun",
  "shot:tankGun",
  "far:tankGun",
];
