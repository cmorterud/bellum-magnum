// Reads a BVH recording into world positions of its joints, frame by frame.
export type Joint = { name: string; parent: number; offset: [number, number, number]; channels: string[] };
export type Recording = {
  joints: Joint[];
  frameTime: number;
  frames: number;
  /** x, y, z of a joint in a frame, in the file's own units, y up. */
  at(frame: number, joint: string): [number, number, number];
};

type Matrix = number[]; // 3 x 3, row by row
const times = (a: Matrix, b: Matrix) => {
  const out = new Array(9).fill(0);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) for (let k = 0; k < 3; k++) out[r * 3 + c] += a[r * 3 + k] * b[k * 3 + c];
  return out;
};
const turn = (axis: string, degrees: number): Matrix => {
  const a = (degrees * Math.PI) / 180,
    c = Math.cos(a),
    s = Math.sin(a);
  if (axis === "X") return [1, 0, 0, 0, c, -s, 0, s, c];
  if (axis === "Y") return [c, 0, s, 0, 1, 0, -s, 0, c];
  return [c, -s, 0, s, c, 0, 0, 0, 1];
};

export function readBvh(text: string): Recording {
  const [head, body] = text.split(/^\s*MOTION\s*$/m);
  if (!body) throw Error("Not a BVH file: no MOTION part");
  const joints: Joint[] = [],
    open: number[] = [];
  let named: string | undefined;
  for (const raw of head.split("\n")) {
    const words = raw.trim().split(/\s+/);
    if (words[0] === "ROOT" || words[0] === "JOINT") named = words[1];
    else if (words[0] === "End") named = `${joints[open[open.length - 1]].name}End`;
    else if (words[0] === "{") {
      joints.push({ name: named!, parent: open[open.length - 1] ?? -1, offset: [0, 0, 0], channels: [] });
      open.push(joints.length - 1);
    } else if (words[0] === "}") open.pop();
    else if (words[0] === "OFFSET") joints[open[open.length - 1]].offset = words.slice(1, 4).map(Number) as [number, number, number];
    else if (words[0] === "CHANNELS") joints[open[open.length - 1]].channels = words.slice(2);
  }
  const lines = body.trim().split("\n"),
    frames = Number(lines[0].split(":")[1]),
    frameTime = Number(lines[1].split(":")[1]),
    places = new Float32Array(frames * joints.length * 3);
  for (let f = 0; f < frames; f++) {
    const values = lines[f + 2].trim().split(/\s+/).map(Number),
      turns: Matrix[] = [];
    let v = 0;
    for (let j = 0; j < joints.length; j++) {
      const joint = joints[j],
        own = [...joint.offset];
      let rotation: Matrix = [1, 0, 0, 0, 1, 0, 0, 0, 1];
      for (const name of joint.channels) {
        const value = values[v++];
        if (name.endsWith("position")) own["XYZ".indexOf(name[0])] = value;
        else rotation = times(rotation, turn(name[0], value));
      }
      const up = joint.parent < 0 ? undefined : turns[joint.parent];
      turns.push(up ? times(up, rotation) : rotation);
      for (let r = 0; r < 3; r++)
        places[(f * joints.length + j) * 3 + r] = up
          ? places[(f * joints.length + joint.parent) * 3 + r] + up[r * 3] * own[0] + up[r * 3 + 1] * own[1] + up[r * 3 + 2] * own[2]
          : own[r];
    }
  }
  const byName = new Map(joints.map((joint, i) => [joint.name, i]));
  return {
    joints,
    frameTime,
    frames,
    at(frame, name) {
      const j = byName.get(name);
      if (j === undefined) throw Error(`No joint called ${name}`);
      const i = (frame * joints.length + j) * 3;
      return [places[i], places[i + 1], places[i + 2]];
    },
  };
}
