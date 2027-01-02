// The map picker's card pictures, rendered by tools/map-previews.mjs.
// view: camera for the shot. ticks: simulation steps before the capture.
// survey: stand at the game's fixed review viewpoint instead of the spawn;
// a string names one of that map's detail viewpoints.
export const previewShots = {
  // The garrison in the sunken yard, under the stairs to the roof.
  "fort-vaux": { view: "third", ticks: 30, survey: "yard" },
  zeppelin: { view: "third", ticks: 420, survey: "top" },
  training: { view: "third", ticks: 60, survey: true },
  // At the wood's edge, looking into the sun: following the soldier put the camera in among the trees.
  verdun: { view: "third", ticks: 60, survey: true },
  // The gate of Fort Souville, as the garrison comes out of it.
  souville: {
    view: "third",
    ticks: 40,
    stage: () => window.sectorRenderReview.aerial({ x: -62, y: 7.2, z: 8 }, { x: -88, y: 6.6, z: -3 }),
  },
  // Late enough that the morning fog has mostly lifted off the field. The
  // survey viewpoint stands behind a British trench looking into the ruined
  // village; following the autoplay soldier left the camera against a wall.
  "spring-offensive": {
    view: "third",
    ticks: 3300,
    survey: true,
    // On up the road, between the houses to the cathedral: from the survey's own spot the sun glares off a puddle.
    stage: () => {
      const review = window.sectorRenderReview,
        me = review.local();
      review.advance(30);
      Object.assign(me, { x: me.x + 16, z: me.z + 3 });
      review.advance(30);
    },
  },
  // Over the flooded shell holes to the bursts beyond, not the trench wall the soldier starts behind.
  trenches: { view: "third", ticks: 300, survey: true },
  // From the lip of the great crater over the water to its flag, under a flare.
  "st-eloi": {
    view: "third",
    ticks: 300,
    survey: true,
    stage: () => {
      const review = window.sectorRenderReview;
      review.flare(4, -4);
      review.advance(30);
    },
  },
  // The dead at the edge of the trench, from behind the men who hold it: a big rush brought on at once.
  "last-trench": {
    view: "first",
    ticks: 60,
    stage: () => {
      const review = window.sectorRenderReview,
        { horde } = review.game();
      Object.assign(horde, { rush: 6, until: review.game().tick + 1 });
      for (let n = 0; n < 6; n++) review.advance(165, 33);
      // They are drawn between the last two moments told of them: a few close together.
      for (let n = 0; n < 20; n++) review.advance(1);
      review.aerial({ x: -45, y: 3.6, z: 8 }, { x: -33, y: 2.6, z: 13 });
    },
  },
  "night-raid": { view: "third", ticks: 540, survey: "trench-dugout" },
  gallipoli: { view: "third", ticks: 600, survey: "summit" },
  railhead: { view: "third", ticks: 420, survey: true },
  // From the west knoll down the valley to the sawmill and the far blockhouse.
  sawmill: { view: "third", ticks: 300, survey: true },
  village: { view: "third", ticks: 540, survey: "street" },
  // The mission of an empty sky: this field has no other mode, so the picture is of that, from the cockpit.
  "flanders-sky": { view: "first", ticks: 480 },
  // Another field with a mission only: the first line at the trench, with the town and the sunset behind it.
  beersheba: {
    view: "third",
    ticks: 3900,
    stage: () => window.sectorRenderReview.aerial({ x: 74, y: 3, z: 9 }, { x: 56, y: 2.9, z: -1 }),
    crop: [60, 0, 870],
  },
  // The co-op missions' pictures on the website (src/site/missions-page.ts),
  // named mission-<id>. stage: run in the page to set the scene and hold the
  // camera, once the mission has begun. crop: left, top and width taken from
  // the 1280x720 frame.
  "mission-airship": {
    map: "zeppelin",
    mission: true,
    view: "third",
    ticks: 60,
    // The two airships have met, and a man under his parachute as both burning halves of his go down behind him.
    stage: () => {
      const review = window.sectorRenderReview,
        me = review.local(),
        mission = review.mission();
      // On her deck, the ride in long over.
      mission.tally.ride = -1e5;
      review.advance(3);
      for (const goal of mission.goals) Object.assign(goal, { done: true, until: undefined });
      Object.assign(mission.tally, { racks1: 1, racks2: 1, leap: 1, lurch: 1, ram: 0.9999 });
      me.hp = 1000;
      review.advance(24);
      const way = mission.tally.way;
      // The fire most of the way along her, and he on the last of the walk.
      Object.assign(mission.tally, { fire: way * 46, walk: 20 });
      Object.assign(me, { x: way * 58.6, y: 12.75, z: 0.5, hp: 100, downed: null, yaw: (way * Math.PI) / 2, pitch: 0 });
      for (let left = 330; left > 0; left -= 3) {
        if (me.chute === undefined) me.x += way * 0.4;
        else Object.assign(me, { yaw: Math.atan2(4 * way - me.x * 0.75, me.z), pitch: 0.2 - 0.0022 * (330 - left) });
        review.advance(3);
      }
    },
    crop: [250, 60, 900],
  },
  "mission-lights-out": {
    map: "night-raid",
    mission: true,
    view: "third",
    ticks: 30,
    // From under the German wire, a sentry above it against a flare's light.
    stage: () => {
      const review = window.sectorRenderReview;
      review.flare(62, -34);
      review.stand(20, 4, Math.PI / 2, -0.05);
      review.advance(20);
      review.aerial({ x: 33.6, y: 2.75, z: -4.9 }, { x: 44, y: 3.3, z: -7.4 });
    },
    crop: [270, 100, 960],
  },
  "mission-eye-in-the-sky": {
    map: "spring-offensive",
    mission: true,
    view: "third",
    ticks: 420,
    // Over the observer's shoulder, with the lines below.
    stage: () => {
      const review = window.sectorRenderReview,
        plane = review.mission().planes.find((p) => p.side === "ours"),
        x = Math.sin(plane.yaw),
        z = -Math.cos(plane.yaw);
      review.aerial(
        { x: plane.x - x * 7 - z * 4, y: plane.y + 3.4, z: plane.z - z * 7 + x * 4 },
        { x: plane.x + x * 5, y: plane.y - 1.5, z: plane.z + z * 5 },
      );
    },
  },
  "mission-charge": {
    map: "beersheba",
    mission: true,
    view: "third",
    ticks: 3645,
    // Before the first line at the gallop, sabres drawn, with the rest of the charge in its dust.
    stage: () => window.sectorRenderReview.aerial({ x: 153, y: 2.6, z: 7.4 }, { x: 166, y: 2.6, z: -8.6 }),
    crop: [270, 170, 640],
  },
  "mission-dawn-patrol": {
    map: "flanders-sky",
    mission: true,
    view: "first",
    ticks: 900,
    // Ahead of her wing tip on the way to the lines, both of the crew in their seats.
    stage: () => {
      const review = window.sectorRenderReview,
        plane = review.mission().planes[0],
        x = Math.sin(plane.yaw),
        z = -Math.cos(plane.yaw);
      review.aerial(
        { x: plane.x + x * 9 - z * 8, y: plane.y + 2.2, z: plane.z + z * 9 + x * 8 },
        { x: plane.x - x * 1.5, y: plane.y + 0.2, z: plane.z - z * 1.5 },
      );
    },
    crop: [290, 150, 800],
  },
};
