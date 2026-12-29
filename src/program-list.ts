// The programs (shaders) the battlefields draw with, as recorded by
// `npm run programs` into src/program-list.json. The game writes them itself
// from the engine's parts; the list only lets the graphics driver make them
// sooner (src/programs-ahead.ts). One that is out of date costs nothing but
// the time it would have saved.

/** Lines of the texts one after another: a first line and how many follow on from it, again and again. */
type Runs = number[];

export interface ProgramList {
  /** Every line any of them has, once. */
  lines: string[];
  /** Vertex text, fragment text, and where each attribute goes. */
  programs: [vertex: Runs, fragment: Runs, attributes: Record<string, number>][];
  /** Which of them each battlefield draws with, in the order it asks: at the higher graphics levels, and as "low:…" at Low. */
  maps: Record<string, number[]>;
}

export interface ProgramText {
  vertex: string;
  fragment: string;
  attributes: Record<string, number>;
}

const low = "low:";
/** The list's name for a battlefield at a graphics level. */
export const listed = (map: string, quality: string) => (quality === "low" ? low + map : map);

/** A battlefield's programs, or for one the list doesn't know, the first one's at that level: most are everybody's. */
export function programsOf({ lines, programs, maps }: ProgramList, map: string): ProgramText[] {
  const text = (runs: Runs) => {
    const out: string[] = [];
    for (let i = 0; i < runs.length; i += 2) out.push(...lines.slice(runs[i], runs[i] + runs[i + 1]));
    return out.join("\n");
  };
  const alike = Object.keys(maps).find((name) => name.startsWith(low) === map.startsWith(low)) ?? "";
  return (maps[map] ?? maps[alike] ?? []).map((i) => {
    const [vertex, fragment, attributes] = programs[i];
    return { vertex: text(vertex), fragment: text(fragment), attributes };
  });
}

/** The list of what each battlefield was seen to draw with. */
export function listPrograms(seen: Record<string, ProgramText[]>): ProgramList {
  const lines = new Map<string, number>(),
    known = new Map<string, number>(),
    list: ProgramList = { lines: [], programs: [], maps: {} };
  const runs = (text: string) => {
    const out: Runs = [];
    for (const line of text.split("\n")) {
      if (!lines.has(line)) lines.set(line, lines.size);
      const at = lines.get(line)!;
      if (out.length && out.at(-2)! + out.at(-1)! === at) out[out.length - 1]++;
      else out.push(at, 1);
    }
    return out;
  };
  for (const [map, programs] of Object.entries(seen))
    list.maps[map] = [
      ...new Set(
        programs.map(({ vertex, fragment, attributes }) => {
          const name = JSON.stringify([vertex, fragment, attributes]);
          if (!known.has(name)) known.set(name, list.programs.push([runs(vertex), runs(fragment), attributes]) - 1);
          return known.get(name)!;
        }),
      ),
    ];
  list.lines = [...lines.keys()];
  return list;
}
