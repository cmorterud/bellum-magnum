// The riders. Seen close or a few steps off, each is put together from the
// regular soldiers' own parts (src/soldier-kit.ts), so his face, tunic, belt
// and hat are as finely made as theirs, with what a light horseman wore in
// place of a foot soldier's: bandolier, leggings, spurs, plume and sabre. Far
// off he is a few plain bars.
import { characterGeometry } from "../character-geometry";
import { cloakMesh } from "../cloak-geometry";
import { cloakLooks } from "../cloak-look";
import { kitOccluders, kitShade } from "../figure-geometry";
import { gripHandGeometry } from "../hand-geometry";
import { modelSurfaceFor, modelUV, type ModelSurface } from "../model-surfaces";
import {
  anzacHat,
  bodyFit,
  faceParts,
  factionKit,
  headPivot,
  headScale,
  hatLift,
  onTop,
  looksFor,
  shadeHex,
  uniformParts,
} from "../soldier-kit";
import { riderJoints as R, type RiderBone } from "./gait";
import { along, columns, kinds, man, partFrame, plain, SkinBuilder, type Bones, type Detail, type Part, type Tone } from "./skin-builder";
import { chain, pitched, place, shift, type P3, type Rigid } from "./rigid";

export interface RiderDress {
  cloth: string;
  breeches: string;
  strap: string;
  boot: string;
  hat: string;
  plume?: string;
  cloak: string;
}
/** The Australian Light Horse: slouch hat with emu feathers, khaki, brown leather. */
export const lightHorse: RiderDress = {
  cloth: "#8f8160",
  breeches: "#7d7154",
  strap: "#6f4a2c",
  boot: "#573a24",
  hat: "#76654a",
  plume: "#2e2620",
  cloak: cloakLooks.anzac.tint,
};
/** How many faces there are (src/soldier-kit.ts). */
export const riderFaces = 4;

/** Where the soldier's upper body, whose shoulders are at .41 and neck at .49, sits on the horse. */
const lift = R.shoulder[1] - 0.41;
const torso = shift(0, lift, 0.005);
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const vec = (p: P3, side: number): P3 => [p[0] * side, p[1], p[2]];

interface Worn {
  part: Part;
  frame: Rigid;
  bones: Bones | ((p: P3) => Bones);
  surface?: ModelSurface;
  hair?: string;
}

export function riderMesh(detail: Detail, look = 0, dress: RiderDress = lightHorse): SkinBuilder {
  const b = new SkinBuilder();
  if (detail === "far") plainRider(b, dress);
  else kitRider(b, detail, look, dress);
  sabre(b, detail);
  return b;
}

/** One of the gunners behind the lines: the same man on his own two feet, without the sabre. */
export function gunnerMesh(dress: RiderDress = lightHorse): SkinBuilder {
  const b = new SkinBuilder();
  kitRider(b, "mid", 1, dress, true);
  return b;
}

function kitRider(b: SkinBuilder, detail: "near" | "mid", look: number, dress: RiderDress, afoot = false) {
  const near = detail === "near",
    face = looksFor("anzac")[look % riderFaces],
    fit = bodyFit(true),
    worn: Worn[] = [];
  const chest = man("chest"),
    head = man("face"),
    // Bends at the waist: the belt stays on his seat, the ribs go with his chest.
    waist = (p: P3): Bones => man("chest", "seat", 0.3 + 0.7 * smooth(R.seat[1] + 0.02, R.seat[1] + 0.17, p[1]));
  const add = (
    name: string,
    at: P3,
    size: P3,
    tint: string,
    shape: Part["shape"],
    frame: Rigid,
    bones: Worn["bones"],
    rest: { rotation?: P3; surface?: ModelSurface; hair?: string; small?: boolean } = {},
  ) => {
    if (rest.small && !near) return;
    worn.push({ part: { name, at, size, tint, shape, rotation: rest.rotation }, frame, bones, surface: rest.surface, hair: rest.hair });
  };
  /** Everything on his neck is made in a larger head's units and shrunk about the middle of it. */
  const onHead = (p: Part & { small?: boolean }, more: { hair?: string } = {}) => {
    const k = headScale;
    add(
      p.name ?? "",
      [p.at[0] * k, headPivot + (p.at[1] + (onTop(p.at[1]) ? hatLift : 0) - headPivot) * k, p.at[2] * k],
      [p.size[0] * k, p.size[1] * k, p.size[2] * k],
      p.tint,
      p.shape,
      torso,
      head,
      { rotation: p.rotation, small: p.small, ...more },
    );
  };

  add("pelvis", [0, -0.095, 0], fit.pelvis, dress.breeches, "soft", torso, man("seat"));
  add("torso", [0, 0.25, 0], fit.torso, dress.cloth, "coat", torso, waist);
  add("coat hem", [0, -0.072, 0], [0.5, 0.18, 0.36], dress.cloth, "coatHem", torso, man("seat", "chest", 0.7));
  add("neck", [0, 0.535, 0.005], fit.neck, face.skin, "throat", torso, chest);
  add("collar", [0, 0.49, 0.005], [0.165, 0.075, 0.155], dress.cloth, "limb", torso, chest);
  onHead({ name: "head", at: [0, 0.66, -0.005], size: [0.255, 0.32, 0.27], tint: face.skin, shape: "sculptHead" }, { hair: face.hair });
  for (const side of [-1, 1]) {
    onHead({
      name: "ear",
      at: [side * 0.126, 0.668, 0.012],
      size: [0.026, 0.075, 0.052],
      tint: face.skin,
      shape: "soft",
      rotation: [0, side * -14, 0],
    });
    add("turned coat collar", [side * 0.05, 0.478, -0.122], [0.07, 0.075, 0.026], dress.cloth, "pouch", torso, chest, {
      rotation: [-18, side * -20, side * 30],
    });
  }
  for (const p of faceParts(look, "anzac")) onHead(p);
  // All of them Australians: the hat with its side pinned up.
  for (const p of anzacHat(0, dress.hat)) onHead(p);
  for (let i = 0; i < 5; i++)
    add("coat button", [0, 0.09 + i * 0.073, -0.185], [0.017, 0.017, 0.009], "#6f6844", "disc", torso, waist, {
      small: true,
      surface: "metal",
    });
  // The regular's belt, pockets and pouches, in the mounted man's brown leather.
  for (const p of [...factionKit("anzac", dress.cloth, dress.hat, 0), ...uniformParts("anzac", dress.cloth, look)]) {
    if (/hat|haversack|bottle|spade|scabbard/.test(p.name) || (/pouch/.test(p.name) && p.at[1] > 0.2)) continue;
    const leather = /pouch/.test(p.name);
    add(p.name, p.at, p.size, leather ? shadeHex(dress.strap, 1.05) : p.tint, p.shape, torso, waist, {
      rotation: p.rotation,
      small: p.small,
      surface: leather ? "leather" : undefined,
    });
  }
  add("belt", [0, 0.025, 0], [0.555, 0.07, 0.375], dress.strap, "disc", torso, waist, { surface: "leather" });
  add("belt buckle", [0, 0.025, -0.197], [0.075, 0.055, 0.022], "#8b8052", "pouch", torso, waist);

  for (const side of [-1, 1] as const) {
    const L = side < 0 ? "l" : "r",
      upper = `${L}Arm` as RiderBone,
      fore = `${L}Fore` as RiderBone,
      shoulder = shift(...vec(R.shoulder, side)),
      elbow = vec(R.elbow, side),
      hand = vec(R.hand, side),
      arm = along(elbow, vec(R.shoulder, side)),
      forearm = along(hand, elbow),
      long = R.shoulder[1] - R.elbow[1],
      short = R.elbow[1] - R.hand[1];
    add("shoulder cap", [0, 0.005, 0], fit.shoulder, dress.cloth, "soft", shoulder, man("chest", upper, 0.35));
    add("upper arm", [0, long / 2, 0], [fit.upperArm[0], long + 0.045, fit.upperArm[1]], dress.cloth, "sleeve", arm, man(upper));
    add("elbow joint", [0, 0, 0], fit.elbow, dress.cloth, "soft", shift(...elbow), man(upper, fore, 0.5));
    add("forearm", [0, short / 2 + 0.03, 0], [fit.forearm[0], short - 0.02, fit.forearm[1]], dress.cloth, "foresleeve", forearm, man(fore));
    add("sleeve cuff", [0, 0.062, 0], [0.108, 0.06, 0.118], shadeHex(dress.cloth, 0.9), "pouch", forearm, man(fore), { surface: "cloth" });
    add("wrist", [0, 0.03, 0], [0.062, 0.08, 0.052], face.skin, "limb", forearm, man(fore));

    // Breeches cut full in the thigh, leather leggings strapped over the calf, and boots home in the irons.
    const leg = man(`${L}Leg` as RiderBone),
      hip: P3 = [0.13 * side, R.hip[1] + 0.02, -0.02],
      knee: P3 = afoot ? [0.15 * side, 1.17, -0.03 - 0.09 * side] : [0.335 * side, 1.29, -0.34],
      ankle: P3 = afoot ? [0.17 * side, 0.74, 0.03 - 0.12 * side] : [0.375 * side, 0.85, -0.2],
      thigh = along(knee, hip, afoot ? undefined : [0, 0.6, -0.8]),
      shin = along(ankle, knee),
      foot = chain(shift(...ankle), pitched(afoot ? 0 : 0.12));
    const down = Math.hypot(hip[0] - knee[0], hip[1] - knee[1], hip[2] - knee[2]),
      calf = Math.hypot(knee[0] - ankle[0], knee[1] - ankle[1], knee[2] - ankle[2]);
    add("thigh", [0, down / 2, 0], [0.2, down + 0.06, 0.225], dress.breeches, "breech", thigh, (p) =>
      man(`${L}Leg` as RiderBone, "seat", 1 - 0.6 * smooth(1.42, 1.6, p[1])),
    );
    add("strapping", [side * -0.045, down * 0.36, 0.01], [0.13, down * 0.62, 0.19], shadeHex(dress.breeches, 0.86), "limb", thigh, leg);
    add("knee joint", [0, 0, 0], fit.knee, dress.breeches, "soft", thigh, leg);
    add("shin", [0, calf * 0.62, 0], [0.142, calf * 0.62, 0.155], dress.breeches, "trouser", shin, leg);
    add("legging boot", [0, calf * 0.42, 0], [0.15, calf * 0.78, 0.166], dress.boot, "limb", shin, leg);
    for (const [k, w] of [
      [0.76, 0.153],
      [0.42, 0.158],
      [0.1, 0.132],
    ])
      add("legging strap", [0, calf * k, 0], [w, 0.02, w * 1.1], shadeHex(dress.boot, 0.7), "disc", shin, leg, { small: true });
    add("legging buckle", [side * 0.076, calf * 0.76, 0], [0.012, 0.028, 0.026], "#8b8052", "pouch", shin, leg, { small: true });
    add("boot", [0, -0.025, -0.06], fit.boot, shadeHex(dress.boot, 0.85), "ankleBoot", foot, leg);
    add("spur strap", [0, 0.0, -0.035], [0.15, 0.022, 0.17], shadeHex(dress.boot, 0.6), "disc", foot, leg, {
      small: true,
      rotation: [18, 0, 0],
    });
    add("spur", [0, -0.012, 0.105], [0.018, 0.018, 0.09], "#a9aaa2", "limb", foot, leg, { small: true, surface: "steel" });
    add("spur rowel", [0, -0.012, 0.155], [0.008, 0.04, 0.04], "#b8b9b0", "disc", foot, leg, { small: true, surface: "steel" });

    // The left hand holds the reins, thumb up; the right the sabre, half with his wrist and half with the hilt.
    const right = side > 0;
    b.add(
      gripHandGeometry(right ? "right" : "left", near ? "world" : "far"),
      (p) => place(chain(shift(...hand), pitched(right ? -0.82 : -0.1)), p),
      (n) => place(pitched(right ? -0.82 : -0.1), n),
      () => plain(face.skin, 0.95),
      right ? man("rFore", "blade", 0.5) : man("lFore"),
    );
  }
  bandolier(add, waist, dress);

  // How much light reaches each point, from what is worn beside it, as the regular soldiers' is.
  const boxes = kitOccluders(worn.map((w) => ({ data: columns(partFrame(w.part, w.frame)) })));
  worn.forEach((w, i) => {
    const small = Math.max(...w.part.size) < 0.13;
    b.part(
      w.part,
      near ? (small ? 8 : 16) : 6,
      w.surface ?? modelSurfaceFor(w.part.name ?? ""),
      w.bones,
      w.frame,
      (p, n) => kitShade(boxes, i, p[0], p[1], p[2], n[0], n[1], n[2]),
      w.hair,
    );
  });
  cloak(b, detail, dress);
  if (dress.plume) plume(b, near, dress.plume);
}

/** How far in front of his middle the tunic stands at `x`, `y` on his chest, and the turn that lays a thing flat on it. */
function chestFront(cloth: { positions: number[] }, size: P3, x: number, y: number) {
  const at = (px: number) => {
    let sum = 0,
      all = 1e-9;
    for (let i = 0; i < cloth.positions.length; i += 3) {
      const z = cloth.positions[i + 2] * size[2];
      if (z >= 0) continue;
      const k = Math.exp(
        -(((cloth.positions[i] * size[0] - px) / 0.035) ** 2) - ((cloth.positions[i + 1] * size[1] + 0.25 - y) / 0.04) ** 2,
      );
      sum += z * k;
      all += k;
    }
    return sum / all;
  };
  const z = at(x),
    slope = (at(x + 0.03) - at(x - 0.03)) / 0.06;
  return { z, yaw: (-Math.atan(slope) * 180) / Math.PI };
}

/** The leather bandolier of 1903 from his left shoulder to his right hip, its pouches buttoned down. */
function bandolier(
  add: (
    name: string,
    at: P3,
    size: P3,
    tint: string,
    shape: Part["shape"],
    frame: Rigid,
    bones: Worn["bones"],
    rest?: { rotation?: P3; surface?: ModelSurface; small?: boolean },
  ) => void,
  bones: Worn["bones"],
  dress: RiderDress,
) {
  const cloth = characterGeometry("coat", 16),
    front = (x: number, y: number, out: number) => {
      const on = chestFront(cloth, bodyFit(true).torso, x, y);
      return { z: on.z - out, yaw: on.yaw };
    };
  const steps = 9,
    way = (t: number) => ({ x: -0.15 + 0.36 * t, y: 0.45 - 0.35 * t });
  const slant = (Math.atan2(0.36, 0.35) * 180) / Math.PI;
  for (let i = 0; i < steps; i++) {
    const { x, y } = way((i + 0.5) / steps),
      on = front(x, y, 0.012);
    add("bandolier strap", [x, y, on.z], [0.062, 0.076, 0.018], dress.strap, "pouch", torso, bones, { rotation: [0, on.yaw, slant] });
  }
  for (let i = 0; i < 5; i++) {
    const { x, y } = way((i + 0.7) / 5.4),
      on = front(x, y, 0.034),
      lid = front(x, y, 0.05),
      rotation: P3 = [0, on.yaw, slant];
    add("bandolier pouch", [x, y, on.z], [0.074, 0.062, 0.042], shadeHex(dress.strap, 1.12), "pouch", torso, bones, { rotation });
    add("bandolier flap", [x + 0.006, y + 0.012, lid.z], [0.078, 0.034, 0.022], shadeHex(dress.strap, 0.9), "pouch", torso, bones, {
      rotation,
    });
    add("bandolier button", [x + 0.002, y - 0.004, front(x, y, 0.063).z], [0.012, 0.012, 0.008], "#9a8c55", "disc", torso, bones, {
      small: true,
      surface: "metal",
      rotation: [90, on.yaw, 0],
    });
  }
  // Over the shoulder and behind, under the cloak.
  add("bandolier strap", [-0.165, 0.485, 0.0], [0.062, 0.022, 0.25], dress.strap, "pouch", torso, bones, { rotation: [0, 0, 22] });
}

/** The regular's trench cloak, cut short to clear the saddle, hung on the rider's two cloak bones. */
function cloak(b: SkinBuilder, detail: "near" | "mid", dress: RiderDress) {
  const look = cloakLooks.anzac,
    mesh = cloakMesh("anzac", detail === "near" ? "near" : "far"),
    cloth = plain(dress.cloak),
    metal = plain(look.metal),
    top = 0.3,
    short = 0.72;
  const bones = (p: P3): Bones => {
    const y = p[1];
    if (y > R.cape[1]) return man("chest", "cape", 0.5 + 0.5 * smooth(R.cape[1], R.cape[1] + 0.12, y));
    if (y > R.hem[1])
      return man(
        "cape",
        y > (R.cape[1] + R.hem[1]) / 2 ? "chest" : "hem",
        y > (R.cape[1] + R.hem[1]) / 2
          ? 1 - 0.5 * smooth((R.cape[1] + R.hem[1]) / 2, R.cape[1], y)
          : 0.5 + 0.5 * smooth(R.hem[1], (R.cape[1] + R.hem[1]) / 2, y),
      );
    return man("hem", "cape", 1 - 0.5 * smooth(R.hem[1] - 0.1, R.hem[1], y));
  };
  const count = mesh.positions.length / 3,
    uvs: number[] = [];
  for (let i = 0; i < count; i++) {
    const kind = mesh.colors[i * 4 + 3],
      // Across him and down him; one tile covers the whole cloak.
      u = Math.min(1, Math.max(0, 0.5 + mesh.positions[i * 3] / 1.1)),
      v = Math.min(1, Math.max(0, (mesh.positions[i * 3 + 1] + 0.55) / 1.2));
    uvs.push(...modelUV(u, v, kind < 0.25 ? "metal" : "cloth"));
  }
  b.add(
    { positions: mesh.positions, normals: mesh.normals, indices: mesh.indices, uvs },
    ([x, y, z]) => place(torso, [x * 0.9, y > top ? y - 0.1 * Math.max(0, Math.abs(x) - 0.2) : top + (y - top) * short, z + 0.012]),
    (n) => n,
    (i) => {
      const shade = mesh.colors[i * 4],
        inward = mesh.colors[i * 4 + 2],
        kind = mesh.colors[i * 4 + 3];
      if (kind > 0.75) {
        const k = shade * (0.82 + 0.18 * inward);
        return [cloth[0] * k, cloth[1] * k, cloth[2] * k, kinds.plain];
      }
      return kind > 0.25 ? ([shade, shade, shade, kinds.side] as Tone) : metal;
    },
    bones,
    // Free below the shoulders, most at the hem.
    (i) => 0.9 * smooth(0.25, -0.4, mesh.positions[i * 3 + 1]),
  );
}

/** Emu feathers, a spray of them from the pinned-up side of the hat, streaming back. */
function plume(b: SkinBuilder, near: boolean, tint: string) {
  const on = man("face"),
    base: P3 = [-0.165, lift + 0.755, -0.03],
    many = near ? 16 : 4;
  b.surface = "walnut";
  for (let k = 0; k < many; k++) {
    const f = k / (many - 1),
      wild = ((k * 7919) % 97) / 97,
      up = 0.15 - 0.1 * f + 0.02 * wild,
      back = 0.06 + 0.2 * f,
      out = -0.025 - 0.035 * wild,
      w = near ? 0.011 : 0.03,
      tone = plain(tint, 0.75 + 0.6 * wild);
    b.strip(
      [0, 0.35, 0.7, 1].map((t) => {
        const y = base[1] + up * Math.sin(t * 1.9) + 0.02 * wild * t,
          z = base[2] + 0.05 * (wild - 0.5) + back * t ** 1.3,
          x = base[0] + out * Math.sin(t * 2.4),
          half = w * (t < 0.1 ? 0.5 : 1.25 - 0.75 * t);
        return {
          a: [x, y - half, z] as P3,
          b: [x - 0.004, y + half, z + half] as P3,
          n: [-0.8, 0.55, 0.1] as P3,
          bones: on,
          blow: 0.45 * t,
        };
      }),
      tone,
    );
  }
}

/** Beyond forty metres: a coat, a hat, two legs and a cloak. */
function plainRider(b: SkinBuilder, dress: RiderDress) {
  const cloth = plain(dress.cloth, 0.85),
    chest = man("chest"),
    up = Math.PI / 2;
  b.surface = "cloth";
  b.body(
    [
      { at: [0, 1.56, 0.02], w: 0.18, up: 0.12, tilt: up, bones: man("seat", "chest", 0.7) },
      { at: [0, 1.88, 0.01], w: 0.21, up: 0.14, tilt: up, bones: chest },
      { at: [0, 2.07, 0.01], w: 0.24, up: 0.12, tilt: up, bones: chest },
      { at: [0, 2.17, 0.01], w: 0.1, up: 0.07, tilt: up, bones: chest },
    ],
    5,
    cloth,
  );
  b.surface = "skin";
  b.body(
    [
      { at: [0, lift + 0.52, 0], w: 0.055, up: 0.06, tilt: up, bones: man("face") },
      { at: [0, lift + 0.7, -0.01], w: 0.09, up: 0.1, tilt: up, bones: man("face") },
    ],
    5,
    plain(looksFor("anzac")[0].skin),
  );
  const hat = plain(dress.hat);
  b.surface = "cloth";
  b.body(
    [
      { at: [0, lift + 0.73, 0], w: 0.115, up: 0.125, tilt: up, bones: man("face") },
      { at: [0, lift + 0.86, 0], w: 0.085, up: 0.095, tilt: up, bones: man("face") },
    ],
    5,
    hat,
  );
  b.disc([0, lift + 0.745, 0], 0.2, 0.235, 0.01, 6, hat, man("face"), 0.13);
  for (const s of [-1, 1] as const) {
    const leg = man(s < 0 ? "lLeg" : "rLeg"),
      upper: RiderBone = s < 0 ? "lArm" : "rArm",
      fore: RiderBone = s < 0 ? "lFore" : "rFore";
    b.surface = "cloth";
    b.limb(
      [
        { at: [0.12 * s, 1.57, -0.02], r: 0.105, bones: man("seat", s < 0 ? "lLeg" : "rLeg", 0.5) },
        { at: [0.335 * s, 1.28, -0.34], r: 0.078, bones: leg },
      ],
      4,
      plain(dress.breeches, 0.85),
    );
    b.surface = "leather";
    b.limb(
      [
        { at: [0.335 * s, 1.29, -0.34], r: 0.075, bones: leg },
        { at: [0.375 * s, 0.82, -0.19], r: 0.06, bones: leg },
        { at: [0.38 * s, 0.77, -0.36], r: 0.04, bones: leg },
      ],
      4,
      plain(dress.boot),
    );
    b.surface = "cloth";
    b.limb(
      [
        { at: vec(R.shoulder, s), r: 0.078, bones: man("chest", upper, 0.5) },
        { at: vec(R.elbow, s), r: 0.06, bones: man(upper, fore, 0.5) },
        { at: vec(R.hand, s), r: 0.042, bones: man(fore) },
      ],
      4,
      cloth,
    );
  }
  const cape = plain(dress.cloak, 0.85),
    rows: [number, number, number, Bones][] = [
      [2.17, 0.12, 0.11, chest],
      [R.cape[1], 0.27, 0.19, man("cape", "chest", 0.6)],
      [R.hem[1], 0.31, 0.22, man("cape", "hem", 0.5)],
      [1.56, 0.36, 0.24, man("hem")],
    ];
  for (const s of [-1, 1])
    b.strip(
      rows.map(([y, w, z, bones], i) => ({
        a: [s < 0 ? -w : 0, y, z - (s < 0 ? 0.05 : 0)] as P3,
        b: [s < 0 ? 0 : w, y, z - (s < 0 ? 0 : 0.05)] as P3,
        n: [s * 0.35, 0.15, 0.9] as P3,
        bones,
        blow: i * 0.3,
      })),
      cape,
    );
  b.surface = "solid";
  b.strip(
    [2.07, 1.85].map((y, i) => ({
      a: [-0.11, y, 0.19 + i * 0.03] as P3,
      b: [0.11, y, 0.19 + i * 0.03] as P3,
      n: [0, 0.2, 1] as P3,
      bones: man("cape", "chest", i ? 0.9 : 0.6),
    })),
    [1, 1, 1, kinds.side],
  );
}

/** The 1908 pattern's straight thrusting blade behind its bowl. */
function sabre(b: SkinBuilder, detail: Detail) {
  const steel = plain("#d2d5d3"),
    on = man("blade"),
    [x, y, z] = R.hand,
    near = detail === "near";
  b.surface = "steel";
  if (detail === "far") {
    b.limb(
      [
        { at: [x, y - 0.03, z], r: 0.02, bones: on },
        { at: [x, y - 0.95, z], r: 0.008, bones: on },
      ],
      3,
      steel,
    );
    return;
  }
  b.surface = "leather";
  b.limb(
    [
      { at: [x, y + 0.1, z + 0.004], r: 0.012, bones: on },
      { at: [x, y + 0.085, z + 0.004], r: 0.021, bones: on },
      { at: [x, y + 0.03, z], r: 0.015, bones: on },
      { at: [x, y - 0.03, z], r: 0.018, bones: on },
      { at: [x, y - 0.075, z], r: 0.015, bones: on },
    ],
    near ? 10 : 5,
    plain("#46342a"),
    near ? 2 : 1,
  );
  // The bowl: a cup round the fist, and its guard back to the pommel.
  b.surface = "steel";
  b.limb(
    [
      { at: [x, y - 0.045, z], r: 0.074, bones: on },
      { at: [x, y - 0.07, z], r: 0.068, bones: on },
      { at: [x, y - 0.092, z], r: 0.046, bones: on },
      { at: [x, y - 0.102, z], r: 0.016, bones: on },
    ],
    near ? 16 : 6,
    plain("#a3a49c"),
    near ? 2 : 1,
  );
  b.limb(
    [
      { at: [x, y - 0.05, z - 0.072], r: 0.012, bones: on },
      { at: [x, y + 0.02, z - 0.07], r: 0.009, bones: on },
      { at: [x, y + 0.085, z - 0.035], r: 0.008, bones: on },
      { at: [x, y + 0.095, z], r: 0.009, bones: on },
    ],
    near ? 6 : 3,
    plain("#a3a49c"),
    near ? 3 : 1,
  );
  b.limb(
    [
      { at: [x, y - 0.09, z], r: 0.0165, bones: on, flat: 0.36 },
      { at: [x, y - 0.45, z], r: 0.0145, bones: on, flat: 0.34 },
      { at: [x, y - 0.86, z], r: 0.011, bones: on, flat: 0.34 },
      { at: [x, y - 0.975, z], r: 0.0015, bones: on },
    ],
    near ? 8 : 4,
    steel,
  );
  // The fuller down each flat.
  if (near)
    for (const s of [-1, 1])
      b.strip(
        [-0.1, -0.72].map((d) => ({
          a: [x + s * 0.0063, y + d, z - 0.004] as P3,
          b: [x + s * 0.0063, y + d, z + 0.004] as P3,
          n: [s, 0, 0.3] as P3,
          bones: on,
        })),
        plain("#7d8180"),
      );
}
