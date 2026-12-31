// The README's set pieces, filmed by tools/readme-media.mjs.
// Each piece is one seeded battle:
//   map, query     the page's ?map= and any other URL options
//   seed           the battle's seed (?record=)
//   warm           ticks run at a tiny viewport before filming (30 a second)
//   setup(review)  optional; review('hook(args)') calls sectorRenderReview,
//                  and whatever setup returns is handed to shot()
//   frames, fps    frame count and GIF rate; one frame writes a JPEG
//   ticks          battle ticks between frames (2 at 15 fps is real time)
//   shot(t, ctx)   the camera at t from 0 to 1, for sectorRenderReview.film:
//                  {x, y, z, tx, ty, tz, fov?, follow?}, heights above ground
//   events         {frameIndex: 'hook(args)'}, or a list of them, run before that frame
//   size, colors   output size and GIF palette; budget in bytes
//   clipOnly       the landing page's clip and poster only, no README GIF
//   poster         which filmed frame is the poster (default the first)
//   gop            frames between the clip's keyframes, short for clips the page scrubs
//   clipSize, crf  the landing clip's own size (filmed at it, the GIF scaled
//                  down to size) and H.264 quality (lower is sharper; default 27)
// Keep the camera still where you can: a GIF stores only the pixels that
// change between frames, so a moving camera costs two to three times the bytes.
// Circle round a point: angle in radians, 0 looking north (-z).
const orbit = (cx, cz, radius, angle) => ({ x: cx - Math.sin(angle) * radius, z: cz + Math.cos(angle) * radius });

/** A camera `back` metres short of a point and `side` to its right, for a player facing `yaw`. */
const from = (yaw, back, side) => ({
  x: -Math.sin(yaw) * back + Math.cos(yaw) * side,
  z: Math.cos(yaw) * back + Math.sin(yaw) * side,
});
/** The soldier the review's stretcher party carries (`stretcher` in src/app/review-hooks.ts). */
const carried = 6;

export const setPieces = [
  {
    // The README's hero: a British barrage walks onto the German line at Ypres,
    // seen over no man's land from the British side.
    name: "gameplay",
    file: "gameplay.gif",
    map: "trenches",
    query: { rain: "0" },
    size: [640, 360],
    clipSize: [960, 540],
    crf: 23,
    fps: 15,
    frames: 75,
    ticks: 2,
    warm: 240,
    setup: async (review) => {
      await review("battery(-40,-40,25,1,-37,110,{x:25,z:-37})");
      return {};
    },
    shot: () => ({ x: -12, y: 4, z: -54, tx: 24, ty: 0, tz: -38, fov: 50 }),
  },
  {
    // A house on the main street of Mons loses its bearing walls and comes down in dust.
    name: "collapse",
    file: "collapse.gif",
    map: "village",
    size: [480, 270],
    clipSize: [960, 540],
    crf: 23,
    fps: 15,
    frames: 60,
    ticks: 2,
    warm: 90,
    setup: (review) => review('collapse("start","quay-2-n-1")'),
    shot: (t, { at }) => ({ ...orbit(at.x, at.z, 16, 2.3), y: 3.2, tx: at.x, ty: 3.5, tz: at.z, fov: 55 }),
  },
  {
    // St Eloi at night: flares go up over the craters.
    name: "flares",
    file: "flares.gif",
    map: "st-eloi",
    size: [480, 270],
    clipSize: [960, 540],
    crf: 23,
    fps: 15,
    frames: 66,
    ticks: 2,
    warm: 300,
    setup: async (review) => {
      await review("flare(-6,-30)");
      await review("advance(24)");
      return {};
    },
    events: { 30: "flare(8,-6)" },
    shot: () => ({ x: -27, y: 7.5, z: -30, tx: 4, ty: 1, tz: -12, fov: 58 }),
  },
  {
    // Rain at Ypres: a squad knee-deep in the flooded valley, the ruined abbey behind them.
    name: "rain",
    file: "rain.gif",
    map: "trenches",
    size: [480, 270],
    clipSize: [960, 540],
    crf: 23,
    fps: 15,
    frames: 60,
    ticks: 2,
    warm: 300,
    setup: async (review) => {
      await review("flood(360)");
      await review("stand(-3,-25,-2.297,0)");
      const squad = await review("lineup('blue',5,6)");
      // The player himself waits out of the picture.
      await review("stand(-3,-60,0,0)");
      return { id: squad[2].id };
    },
    // From in front of them; a cut post stands just off to the right.
    shot: (t, { id }) => ({ ...from(-2.297, 3.2, -3.4), y: 1.5, tx: 0, ty: 1.1, tz: 0, fov: 50, follow: { soldier: id, fixed: true } }),
  },
  {
    // Zero hour on the Spring Offensive: the last seconds of the bombardment,
    // whistles along the German line, and the storm troops going over behind
    // the creeping barrage (src/zero-hour.ts). Seen from behind the jump-off line.
    name: "zerohour",
    file: "zero-hour.gif",
    map: "spring-offensive",
    query: { tanks: "0" },
    size: [480, 270],
    clipSize: [960, 540],
    crf: 25,
    fps: 15,
    frames: 120,
    ticks: 2,
    warm: 690,
    shot: () => ({ x: 8, y: 4.4, z: 5, tx: -22, ty: 0, tz: -3, fov: 58, follow: { soldier: 74, fixed: true } }),
  },
  {
    // Spring Offensive, March 1918: a German storm squad pushes west through
    // the lifting morning fog.
    name: "spring",
    file: "spring.gif",
    map: "spring-offensive",
    size: [480, 270],
    clipSize: [960, 540],
    crf: 23,
    fps: 15,
    frames: 60,
    ticks: 2,
    // As the whistle goes and the line sets off, so there are men in the shot wherever each one stands.
    warm: 780,
    shot: () => ({ x: 8, y: 3.4, z: 5, tx: -14, ty: 0.6, tz: 0, fov: 55, follow: { soldier: 74, fixed: true } }),
  },
  {
    // Beersheba at sunset: over the three lines at the gallop, then low beside
    // the first trench as two of them jump it. The lines keep to a clock
    // (src/cavalry/course.ts): the players' is at x 516.6 at frame 0 and goes
    // 11.6 m a second; the event skips the rest of the plain.
    name: "charge",
    file: "charge.gif",
    clipOnly: true,
    map: "beersheba",
    size: [480, 270],
    clipSize: [960, 540],
    crf: 25,
    fps: 30,
    frames: 179,
    ticks: 1,
    poster: 40,
    warm: 2760,
    events: { 87: ["advance(600)", "advance(436)"] },
    shot: (t) => {
      const frame = Math.round(t * 178),
        line = 516.6 - (frame * 11.6) / 30;
      return frame < 87
        ? { x: line - 25, y: 6, z: 20, tx: line + 6, ty: 1, tz: -6, fov: 42 }
        : { x: 55.5, y: 0.7, z: -10, tx: 62, ty: 2.1, tz: 0, fov: 48 };
    },
  },
  {
    // Verdun, June 1916: a French section in masks as phosgene shells burst
    // behind them. stand() moves the player out of the shot and holds everyone
    // where gas() put them, facing the camera.
    name: "gas",
    file: "gas.gif",
    clipOnly: true,
    map: "verdun",
    size: [480, 270],
    clipSize: [960, 540],
    crf: 23,
    fps: 15,
    frames: 66,
    ticks: 2,
    warm: 300,
    setup: async (review) => {
      await review("gas(320,-60,6,-40,6,true,false,{x:-48,z:5,shells:true},{faces:4})");
      await review("stand(-72,20,-Math.PI/2,0)");
      return {};
    },
    shot: () => ({ x: -61.4, y: 1.5, z: 6.4, tx: -50, ty: 1.2, tz: 5.6, fov: 52 }),
  },
  {
    // Verdun: stretcher bearers carry a wounded man back over open ground.
    name: "wounded",
    file: "wounded.gif",
    clipOnly: true,
    map: "verdun",
    query: { zerohour: "0" },
    size: [480, 270],
    clipSize: [960, 540],
    crf: 23,
    fps: 15,
    frames: 66,
    ticks: 2,
    warm: 300,
    setup: async (review) => {
      await review("stand(-34,8,-2.2)");
      await review("stretcher(6)");
      return {};
    },
    // Walks beside the party, on the wounded man.
    shot: () => ({ ...from(-2.2, 4, 1.5), y: 1.3, tx: 0, ty: 0.9, tz: 0, fov: 42, follow: { soldier: carried } }),
  },
  {
    // Spring Offensive: the German A7V grinds west up the tank lane.
    name: "tanks",
    file: "tanks.gif",
    clipOnly: true,
    map: "spring-offensive",
    size: [480, 270],
    clipSize: [960, 540],
    crf: 25,
    fps: 15,
    frames: 75,
    ticks: 2,
    warm: 1050,
    shot: () => ({ x: -10, y: 3.4, z: -8.5, tx: 0, ty: 1.3, tz: 0, fov: 50, follow: { tank: "red" } }),
  },
  {
    // Sawmill Valley: a French patrol car runs out of its shed and up
    // the valley, a gunner at its pedestal gun (src/sidecar.ts). ride(null, ...)
    // seats two bots and leaves the player off; the camera rides alongside.
    name: "sidecar",
    file: "sidecar.gif",
    map: "sawmill",
    size: [480, 270],
    clipSize: [960, 540],
    crf: 28,
    colors: 96,
    fps: 15,
    frames: 48,
    ticks: 2,
    warm: 90,
    setup: async (review) => {
      const bike = await review('ride(null,["driver","gunner"])');
      await review(`drive(${bike.seats.driver},()=>({drive:{throttle:1,turn:0.04}}))`);
      await review("advance(20)");
      return {};
    },
    shot: (t) => ({ x: 3.5 + t * 1.5, y: 1.6, z: -5, tx: 0.8, ty: 0.8, tz: 0, fov: 44, follow: { sidecar: "blue" } }),
  },
  // The landing page's armies (src/armies.ts): one rifleman of each army,
  // filmed all the way round on open ground at Ypres as a looping turntable.
  // stand() puts the player in the open, lineup() stands the soldier in front
  // and holds everyone still, and a second stand() takes the player away.
  ...[
    ["british", "blue", "british,german"],
    ["french", "blue", "french,german"],
    ["german", "red", "british,german"],
    ["anzac", "blue", "anzac,ottoman"],
    ["ottoman", "red", "anzac,ottoman"],
  ].map(([army, team, factions]) => ({
    name: `army-${army}`,
    file: `army-${army}.gif`,
    clipOnly: true,
    map: "trenches",
    query: { rain: "0", factions },
    size: [360, 450],
    fps: 12,
    frames: 48,
    ticks: 0,
    warm: 150,
    crf: 26,
    gop: 4,
    poster: 16,
    setup: async (review) => {
      // Dry ground behind the British line: the valley is flooded.
      await review("stand(-55,20,1.2,0)");
      const [soldier] = await review(`lineup('${team}',1,6,['rifleman'])`);
      await review("stand(-3,-60,0,0)");
      return { id: soldier.id };
    },
    // Round the soldier once in 48 frames, a little above eye level.
    shot: (t, { id }) => {
      const a = (t * Math.PI * 2 * 47) / 48 + 0.78;
      return { x: -Math.sin(a) * 3.1, y: 1.5, z: Math.cos(a) * 3.1, tx: 0, ty: 1.0, tz: 0, fov: 36, follow: { soldier: id } };
    },
  })),
  // Stills for the link preview (tools/brand-images.mjs), filmed with
  // `node tools/readme-media.mjs --social` into docs/media/social. Kept in the
  // repository so the preview can be re-composited with a new name in seconds.
  {
    // The hero: zero hour on the Spring Offensive, the bombardment on the
    // British line and the storm troops climbing out behind it.
    name: "social-zerohour",
    social: true,
    file: "zero-hour.jpg",
    budget: 400_000,
    map: "spring-offensive",
    query: { tanks: "0" },
    size: [1280, 640],
    warm: 780,
    shot: () => ({ x: 8, y: 4.4, z: 5, tx: -22, ty: 0, tz: -3, fov: 58, follow: { soldier: 74, fixed: true } }),
  },
  {
    // Verdun: Fleury's rubble field, wall stumps and heaps along the old street,
    // the French line among the snapped trees.
    name: "social-verdun",
    social: true,
    file: "verdun.jpg",
    map: "verdun",
    size: [640, 400],
    warm: 600,
    shot: () => ({ x: -28, y: 6, z: 14, tx: -48, ty: 0.4, tz: 28, fov: 55 }),
  },
  {
    // Ypres in the rain: a section in cloaks packed into a flooded trench, wire beyond.
    name: "social-ypres",
    social: true,
    file: "ypres.jpg",
    map: "trenches",
    size: [640, 400],
    // Just after a shell in the distance: its flash looks like the sun through the smoke.
    warm: 306,
    setup: async (review) => {
      await review("flood(360)");
      return {};
    },
    shot: () => ({ x: -5, y: 3.4, z: 1.5, tx: 0.8, ty: 1, tz: 0, fov: 50, follow: { soldier: 3, fixed: true } }),
  },
  {
    // Gallipoli at midday: over the beach to the pier, small craft and the fleet.
    name: "social-gallipoli",
    social: true,
    file: "gallipoli.jpg",
    map: "gallipoli",
    size: [640, 400],
    warm: 600,
    shot: () => ({ x: -70, y: 6, z: 30, tx: -120, ty: 0, tz: -4, fov: 55 }),
  },
  {
    // Stretcher bearers carrying a wounded man back over the open ground at Verdun.
    name: "social-stretcher",
    social: true,
    file: "stretcher.jpg",
    map: "verdun",
    query: { zerohour: "0" },
    size: [640, 400],
    warm: 300,
    setup: async (review) => {
      await review("stand(-34,8,-2.2)");
      await review("stretcher(5)");
      return {};
    },
    shot: () => ({ ...from(-2.2, 3.2, 1.2), y: 1.2, tx: 0, ty: 0.9, tz: 0, fov: 50, follow: { soldier: carried } }),
  },
];

// The website's pictures of the game (codymorterud.com), 1280x800 stills in
// docs/media/site. That site copies them from here, so they are retaken
// with the rest and keep up with the game's look. Each takes the staging and
// camera of a piece above, at its first frame.
const pieceNamed = (name) => setPieces.find((piece) => piece.name === name);
const siteStill = (from, name, file, changes = {}) => {
  const { frames, fps, ticks, clipSize, crf, clipOnly, poster, gop, colors, budget, events, ...piece } = pieceNamed(from);
  return { ...piece, name, file: `site/${file}`, size: [1280, 800], budget: 350_000, ...changes };
};
setPieces.push(
  siteStill("zerohour", "site-zerohour", "zero-hour.jpg"),
  siteStill("tanks", "site-spring-offensive", "spring-offensive.jpg"),
  // The bearers a few seconds into their walk, from a little higher and further back than the clip.
  siteStill("wounded", "site-verdun", "verdun.jpg", {
    events: { 0: "advance(90)" },
    shot: () => ({ ...from(-2.2, 5.5, -3), y: 2.4, tx: 0, ty: 1, tz: 0, fov: 50, follow: { soldier: carried } }),
  }),
  siteStill("social-gallipoli", "site-gallipoli", "gallipoli.jpg", { social: false }),
);
