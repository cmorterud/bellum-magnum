import type { Box } from "./map";
export type FarmPart = {
  name: string;
  shape: "box" | "cylinder";
  at: [number, number, number];
  size: [number, number, number];
  tint: string;
  rotation?: [number, number, number];
  wood?: boolean;
  stone?: boolean;
};
// Shared simple primitives in the destructible-cover batch; no per-prop updates.
export function farmPropParts(b: Box, h: number): FarmPart[] {
  const { w, d } = b,
    parts: FarmPart[] = [];
  const box = (name: string, at: FarmPart["at"], size: FarmPart["size"], tint = "#74604a", wood = true) =>
    parts.push({ name, shape: "box", at, size, tint, wood });
  if (b.farmProp === "crate") {
    box("supply crate", [0, h / 2, 0], [w, h, d]);
    for (const x of [-w * 0.36, w * 0.36]) box("crate binding", [x, h / 2, 0], [0.055, h + 0.015, d + 0.018], "#414b43", false);
    for (const side of [-1, 1])
      for (let i = 1; i <= 3; i++) box("crate plank seam", [0, (h * i) / 4, side * (d / 2 + 0.004)], [w, 0.012, 0.01], "#3d342b", false);
    box("crate lid", [0, h + 0.008, 0], [w + 0.02, 0.035, d + 0.02]);
  } else if (b.farmProp === "barrels") {
    const diameter = Math.min(w * 0.4, d * 0.54, h * 0.72);
    for (const [x, z] of [
      [-w * 0.23, -d * 0.18],
      [w * 0.23, -d * 0.18],
      [0, d * 0.2],
    ]) {
      parts.push({
        name: "coopered oak barrel",
        shape: "cylinder",
        at: [x, h * 0.47, z],
        size: [diameter, h * 0.94, diameter],
        tint: "#8b7250",
        wood: true,
      });
      for (const y of [0.16, 0.75])
        parts.push({
          name: "barrel iron hoop",
          shape: "cylinder",
          at: [x, h * y, z],
          size: [diameter + 0.025, 0.045, diameter + 0.025],
          tint: "#434b43",
        });
      parts.push({
        name: "barrel lid",
        shape: "cylinder",
        at: [x, h * 0.95, z],
        size: [diameter * 0.91, 0.025, diameter * 0.91],
        tint: "#b29870",
        wood: true,
      });
    }
  } else if (b.farmProp === "timber" && d > w * 2) {
    // A long stack of pit props, their length down it, held by stakes.
    const rows = Math.max(2, Math.round(h / 0.46)),
      cols = Math.max(2, Math.round(w / 0.5)),
      thick = h / rows;
    for (let row = 0; row < rows; row++)
      for (let col = 0; col < cols; col++) {
        const x = ((col + 0.5) / cols - 0.5) * w,
          y = (row + 0.5) * thick,
          slip = (((row * 5 + col * 3) % 4) - 1.5) * 0.09;
        parts.push({
          name: "pit prop",
          shape: "cylinder",
          at: [x, y, slip],
          size: [w / cols, d - 0.3, thick * 1.04],
          tint: (row + col) % 2 ? "#6b563f" : "#7b674c",
          wood: true,
          rotation: [90, 0, 0],
        });
        for (const side of [-1, 1])
          parts.push({
            name: "pale prop end",
            shape: "cylinder",
            at: [x, y, slip + side * (d / 2 - 0.145)],
            size: [(w / cols) * 0.92, 0.015, thick * 0.95],
            tint: "#b39a6b",
            rotation: [90, 0, 0],
          });
      }
    for (const z of [-0.32, 0.32])
      for (const side of [-1, 1]) box("stack stake", [side * (w / 2 + 0.05), h * 0.52, z * d], [0.1, h * 1.04, 0.12], "#57462f");
  } else if (b.farmProp === "timber") {
    for (let row = 0; row < 3; row++)
      for (let col = 0; col < 3 - row; col++) {
        const z = (col - (2 - row) / 2) * d * 0.31,
          y = h * (0.17 + row * 0.29),
          diameter = h * 0.31;
        parts.push({
          name: "cut timber log",
          shape: "cylinder",
          at: [0, y, z],
          size: [diameter, w, diameter],
          tint: row % 2 ? "#68533c" : "#766248",
          wood: true,
          rotation: [0, 0, 90],
        });
        for (const side of [-1, 1])
          parts.push({
            name: "pale log end",
            shape: "cylinder",
            at: [side * (w / 2 + 0.005), y, z],
            size: [diameter * 0.94, 0.015, diameter * 0.94],
            tint: "#b39a6b",
            rotation: [0, 0, 90],
          });
      }
  } else if (b.farmProp === "worktable") {
    for (const x of [-w * 0.36, w * 0.36])
      for (const z of [-d * 0.34, d * 0.34]) box("trestle leg", [x, h * 0.45, z], [0.11, h * 0.9, 0.11]);
    for (let i = 0; i < 4; i++) box("workyard table plank", [0, h * 0.91, (i - 1.5) * d * 0.24], [w, h * 0.12, d * 0.22]);
    for (const z of [-d * 0.34, d * 0.34]) box("trestle stretcher", [0, h * 0.25, z], [w * 0.78, 0.1, 0.1]);
    box("wooden tool tray", [-w * 0.22, h * 0.99, 0], [w * 0.3, h * 0.02, d * 0.5]);
  } else if (b.farmProp === "trough") {
    const stone = (name: string, at: FarmPart["at"], size: FarmPart["size"]) =>
      parts.push({ name, shape: "box", at, size, tint: "#999b88", stone: true });
    stone("stone water trough base", [0, h * 0.18, 0], [w, h * 0.36, d]);
    for (const z of [-d * 0.43, d * 0.43]) stone("trough side", [0, h * 0.65, z], [w, h * 0.7, d * 0.14]);
    for (const x of [-w * 0.46, w * 0.46]) stone("trough end", [x, h * 0.65, 0], [w * 0.08, h * 0.7, d * 0.75]);
    box("trough water", [0, h * 0.68, 0], [w * 0.82, 0.015, d * 0.68], "#52685a", false);
  } else if (b.farmProp === "bench") {
    for (const x of [-w * 0.35, w * 0.35])
      for (const z of [-d * 0.32, d * 0.32]) box("bench iron foot", [x, h * 0.25, z], [0.075, h * 0.5, 0.075], "#38463e", false);
    for (let i = 0; i < 4; i++) box("weathered bench seat", [0, h * 0.51, -d * 0.32 + i * d * 0.21], [w, 0.065, d * 0.17]);
    for (const x of [-w * 0.39, w * 0.39]) box("bench back upright", [x, h * 0.73, d * 0.34], [0.06, h * 0.54, 0.065], "#38463e", false);
    for (const y of [0.75, 0.95]) box("bench back slat", [0, h * y, d * 0.34], [w, 0.09, 0.065]);
  } else if (b.farmProp === "planter") {
    box("planter base", [0, 0.045, 0], [w, 0.09, d]);
    for (const z of [-d * 0.44, d * 0.44])
      for (let i = 0; i < 3; i++) box("planter side board", [0, h * (0.12 + i * 0.16), z], [w, h * 0.14, d * 0.12]);
    for (const x of [-w * 0.45, w * 0.45]) box("planter end", [x, h * 0.29, 0], [w * 0.1, h * 0.55, d]);
    box("planter soil", [0, h * 0.5, 0], [w * 0.84, 0.04, d * 0.74], "#514633", false);
    for (let i = 0; i < 5; i++)
      box(
        "hardy garden foliage",
        [(i - 2) * w * 0.16, h * 0.75, ((i % 2) - 0.5) * d * 0.3],
        [w * 0.19, h * 0.5, d * 0.35],
        i % 2 ? "#727b4d" : "#879064",
        false,
      );
  } else if (b.farmProp === "fountain") {
    const stone = (name: string, at: FarmPart["at"], size: FarmPart["size"]) =>
      parts.push({ name, shape: "box", at, size, tint: "#b0aa95", stone: true });
    stone("fountain plinth", [0, 0.08, 0], [w, 0.16, d]);
    stone("fountain basin", [0, 0.19, 0], [w * 0.94, 0.16, d * 0.94]);
    for (const z of [-d * 0.44, d * 0.44]) stone("basin stone rim", [0, h * 0.4, z], [w * 0.94, h * 0.35, d * 0.09]);
    for (const x of [-w * 0.44, w * 0.44]) stone("basin stone rim", [x, h * 0.4, 0], [w * 0.09, h * 0.35, d * 0.8]);
    box("still fountain water", [0, h * 0.33, 0], [w * 0.8, 0.015, d * 0.8], "#4e6863", false);
    parts.push({
      name: "fountain pedestal",
      shape: "cylinder",
      at: [0, h * 0.57, 0],
      size: [w * 0.17, h * 0.83, d * 0.17],
      tint: "#a4a28e",
      stone: true,
    });
    parts.push({
      name: "fountain crown",
      shape: "cylinder",
      at: [0, h * 0.96, 0],
      size: [w * 0.28, h * 0.08, d * 0.28],
      tint: "#b0aa95",
      stone: true,
    });
  } else if (b.farmProp === "fence") {
    // Follow either axis without adding per-slat colliders.
    const alongX = w >= d,
      length = Math.max(w, d),
      thickness = Math.min(w, d),
      count = Math.max(2, Math.ceil(length / 0.34));
    const at = (u: number, y: number): FarmPart["at"] => (alongX ? [u, y, 0] : [0, y, u]);
    const size = (a: number, b: number, c: number): FarmPart["size"] => (alongX ? [a, b, c] : [c, b, a]);
    for (const y of [0.25, 0.7]) box("garden fence rail", at(0, h * y), size(length, 0.075, Math.min(0.09, thickness)));
    for (let i = 0; i < count; i++)
      box("garden fence paling", at((i / (count - 1) - 0.5) * (length - 0.08), h * 0.5), size(0.1, h, thickness * 0.75));
  } else if (b.farmProp === "relayMast") {
    parts.push({ name: "splintered signal mast", shape: "cylinder", at: [0, h / 2, 0], size: [w, h, d], tint: "#62513b", wood: true });
    for (const side of [-1, 1]) box("broken insulator", [side * w * 0.33, h * 0.83, 0], [w * 0.25, 0.13, d * 0.85], "#8d9690", false);
    // Thin severed cables are cosmetic and disappear with their wooden mast.
    // They hang from the insulator to the ground, each length from the end of the last.
    const run = [0, 0.3, 0.7, 1.2, 1.8, 2.5],
      fall = [0.83, 0.5, 0.28, 0.13, 0.04, 0.01];
    for (let i = 1; i < run.length; i++) {
      const across = run[i] - run[i - 1],
        down = (fall[i] - fall[i - 1]) * h;
      parts.push({
        name: "severed telephone wire",
        shape: "box",
        at: [w * 0.33 + (run[i] + run[i - 1]) / 2, ((fall[i] + fall[i - 1]) * h) / 2, 0.02],
        size: [Math.hypot(across, down) + 0.02, 0.015, 0.015],
        tint: "#343b36",
        rotation: [0, 0, (Math.atan2(down, across) * 180) / Math.PI],
      });
    }
  } else if (b.farmProp === "radio") {
    box("field telephone case", [0, h * 0.45, 0], [w, h * 0.9, d], "#4b5140");
    box("telephone control panel", [0, h * 0.53, -d * 0.51], [w * 0.8, h * 0.5, 0.025], "#292f2a", false);
    for (const x of [-w * 0.23, w * 0.23])
      parts.push({
        name: "telephone dial",
        shape: "cylinder",
        at: [x, h * 0.58, -d * 0.55],
        size: [0.13, 0.04, 0.13],
        tint: "#9e9a7c",
        rotation: [90, 0, 0],
      });
    box("telephone handset", [0, h * 0.96, 0], [w * 0.75, 0.1, d * 0.4], "#292f2a", false);
  } else if (b.farmProp === "cart") {
    box("abandoned farm cart", [0, h * 0.51, 0], [w * 0.9, h * 0.78, d * 0.78]);
    for (const side of [-1, 1]) {
      box("cart side plank", [0, h * 0.89, side * d * 0.38], [w * 0.96, h * 0.18, 0.09]);
      box("cart axle", [side * w * 0.31, h * 0.31, 0], [0.11, 0.12, d * 0.96], "#444a43", false);
      for (const end of [-1, 1]) {
        parts.push({
          name: "cart wheel",
          shape: "cylinder",
          at: [side * w * 0.31, h * 0.32, end * d * 0.43],
          size: [h * 0.62, 0.11, h * 0.62],
          tint: "#423d33",
          rotation: [90, 0, 0],
        });
        box("cart wheel hub", [side * w * 0.31, h * 0.32, end * d * 0.47], [0.12, 0.12, 0.08], "#777465", false);
      }
    }
    box("broken cart shaft", [w * 0.36, h * 0.2, 0], [w * 0.45, 0.09, 0.1]);
  }
  return parts;
}
