// What is built, for pictures and the overlap check: Hold the Line (window.sectorRenderReview.hold) and an engineer (.engineer).
import { build, workSite, type WorkKind } from "../hold-works";
import { engineerRules, engineerSite } from "../engineer-works";
import { equipLoadout, kitFor } from "../loadouts";
import { groundHeight } from "../map";
import { buttons } from "./buttons";
import type { ReviewHost } from "./review-hooks";

export const engineerReview = (host: ReviewHost) => ({
  /** The player as an engineer at a point facing `yaw`, choosing what to build, or not yet. */
  stand(x: number, z: number, yaw: number, kind?: WorkKind) {
    host.reviewManual = true;
    host.keys.clear();
    const { game: g } = host,
      p = g.localPlayer;
    equipLoadout(p, "sapper", kitFor(g.map));
    Object.assign(p, { x, z, y: groundHeight(x, z, g.map), vx: 0, vz: 0, hp: 100, supplies: 4, protectedUntil: Infinity });
    host.yaw = yaw;
    host.pitch = -0.32;
    buttons.building = kind;
    host.advanceReview(2);
  },
  /** Builds it so far ahead and aside of him. Why it can't stand there, if it can't. */
  build(kind: WorkKind, ahead = 3, aside = 0, ticks: number = engineerRules.ticks[kind as "wire"] + 2) {
    const { game: g } = host,
      p = g.localPlayer,
      [fx, fz] = [Math.sin(host.yaw), -Math.cos(host.yaw)],
      build = { kind, x: p.x + fx * ahead - fz * aside, z: p.z + fz * ahead + fx * aside, yaw: host.yaw },
      { reason } = engineerSite(g, p, build);
    buttons.pendingBuild = build;
    host.advanceReview(ticks);
    return reason;
  },
});

/** The player stood before his flag, something built ahead of him, a wave called. */
export const holdReview = (host: ReviewHost) => ({
  stand(ahead = 4, side = 0) {
    const g = host.game,
      p = g.localPlayer,
      o = g.offensive!,
      flag = g.sectors[o.phases[o.phase][0]],
      on = Math.sign(g.map.spawn[o.attacker].x - g.map.spawn[o.defender].x);
    const x = flag.x + on * ahead,
      z = flag.z + side;
    Object.assign(p, { x, z, y: groundHeight(x, z, g.map), hp: 100, vx: 0, vz: 0, path: [] });
    host.yaw = (on * Math.PI) / 2;
    host.pitch = -0.08;
  },
  build(kind: WorkKind, ahead = 3, side = 0) {
    const p = host.game.localPlayer,
      on = Math.sign(Math.sin(host.yaw));
    const order = { kind, x: p.x + on * ahead, z: p.z + side, yaw: (on * Math.PI) / 2 };
    return build(host.game, p, order) || workSite(host.game, p, order).reason;
  },
  wave(n: number) {
    Object.assign(host.game.hold!, { wave: n, phase: "build", until: host.game.tick + 1 });
  },
  // The run over: every wave beaten, or the last line lost.
  end(won = false) {
    const g = host.game,
      o = g.offensive!;
    if (won) Object.assign(g.hold!, { wave: g.hold!.waves });
    else o.phase = o.phases.length;
    g.phase = "ended";
    g.winner = won ? o.defender : o.attacker;
    host.handle({ id: -1, tick: g.tick, type: "end", winner: g.winner });
  },
});
