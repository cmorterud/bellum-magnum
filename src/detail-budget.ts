// Where triangles are spent (visual pass, 2026-12-18): what casts into
// which shadow cascade, and what distant soldiers leave out.
//
// Each cascade is a full pass over everything that casts into it. A frame on
// Verdun at High drew 9 M triangles into the three cascades against 3.4 M in
// the view (sectorProfile.breakdown(), src/engine/render/draw-breakdown.ts): every soldier
// rig and every tree's fine limbs went into all three, though the far one
// (from ~38 m to the shadow distance) has texels some 15 cm wide.
//
// - Full soldier rigs are only drawn within the stand-in switch (40 m,
//   src/soldier-standins.ts); past ~38 m the far cascade takes over, so they
//   cast into the near two only. Their batches span the whole field, so
//   culling never kept them out of a cascade. Contact blobs take over at the
//   same distance (src/engine/render/contact-blobs.ts).
// - Fine tree limbs are thinner than a far-cascade texel: near two only.
// - Small soldier kit (brass, armbands, mud, wound patches, eyepieces,
//   sights) casts no shadow at all; its shadow is inside the body's.

// PlayCanvas SHADOW_CASCADE_0 | SHADOW_CASCADE_1.
export const nearCascades = 1 | 2;

// Soldier parts (merged groups keep the first part's name, "brass cartridge
// and 3 more") that cast no shadow.
const shadowless =
  /^(brass cartridge|loose cartridge|team armband|wound patch|mud|mask eyepiece|front sight|ejection port|clip bridge|scope lens)\b/;
export const soldierPartCastsShadow = (name: string) => !shadowless.test(name);

// Tree parts whose shadow stays in the near cascades.
export const nearShadowForest = new Set(["limbs", "deadLimbs", "branch", "root"]);

// Stand-ins (past 40 m, src/soldier-standins.ts) were baked with every part
// of the rifle: some 10.6 k triangles a man, half of them weapon detail a
// pixel or two across at that range. These groups stay out of the bake.
const standInOmits = /^(brass cartridge|loose cartridge|bolt body|front sight|ejection port|clip bridge|scope lens|mask eyepiece)\b/;
export const standInKeeps = (name: string) => !standInOmits.test(name);

// A full soldier's torso, head and kit (one textured mesh) switches to its
// far model past `enter` metres and back inside `leave`. The near model is
// 9.7 k triangles of sculpted face and rounded kit, the far one 2.9 k; it
// used to switch at 42 m, past the stand-in switch, so it never did, and
// every full soldier drew and cast the near one.
export const modelDetailRules = { enter: 22, leave: 18 };

// How far something looks at a vertical field of view (degrees) against the
// normal 70: a 12-degree scope makes 100 m look like 17 m.
export const viewDistanceScale = (fov: number) => Math.tan((fov * Math.PI) / 360) / Math.tan((70 * Math.PI) / 360);
