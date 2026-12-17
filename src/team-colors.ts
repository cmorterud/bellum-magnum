// Team colours are relative to the person playing: their own side always shows
// blue and the enemy red, whichever army they chose. The game's internal team
// ids ("blue" and "red") stay fixed; anything that paints a side's colour (CSS
// classes, map strokes, flag dyes, armbands) asks here which hue to use.
// Uniforms and other faction art stay historical and never come through here.
import type { Team } from "./sim-types";

type Viewed = { localPlayer?: { team: Team } };

export const enemyOf = (team: Team): Team => (team === "blue" ? "red" : "blue");
// The side the colours are drawn from: the local soldier's team.
export const viewerOf = (g: Viewed): Team => g.localPlayer?.team ?? "blue";
// The colour key ("blue" ours, "red" theirs) for a team, as `viewer` sees it.
export const shownTeam = (team: Team, viewer: Team): Team => (viewer === "blue" ? team : enemyOf(team));
// The same for a state that may be a team or something else ("neutral", "contested").
export const shownState = <S extends string>(state: S, viewer: Team): S =>
  state === "blue" || state === "red" ? (shownTeam(state as Team, viewer) as S) : state;
export const hue = (g: Viewed, team: Team) => shownTeam(team, viewerOf(g));
export const hueState = <S extends string>(g: Viewed, state: S) => shownState(state, viewerOf(g));
// Own side first, so a "blue · red" pair reads ours on the left.
export const ownThenEnemy = (g: Viewed): [Team, Team] => {
  const own = viewerOf(g);
  return [own, enemyOf(own)];
};
// A sector's capture bar fills red when the enemy is ahead on it (control
// runs from -1, red holding, to +1, blue holding).
export const enemyAhead = (control: number, viewer: Team) => (viewer === "blue" ? control < 0 : control > 0);
