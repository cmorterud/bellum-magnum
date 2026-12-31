import { mapShowsEnemy } from "./job-state";
import { playerSquad } from "./player-squads";
import type { Game } from "./simulation";

// Friendly soldiers drawn on the corner minimap and the artillery map: your
// own side's living soldiers in the own-side blue (src/team-colors.ts), and the
// other people in a co-op squad as larger white diamonds, so a teammate stands
// out from the bots around them. White and a shape of its own rather than a
// hue: green read almost the same as the enemy's red to red-green colour-blind
// players. Enemies show only while a co-op squad
// has brought back a lost patrol (src/job-men.ts), as small red squares. Both maps paint these onto one small
// 2D canvas each at the HUD's 20 Hz rather than one element per soldier, so
// 64 allies cost one cheap repaint, not 64 layout boxes.
export const allyColour = "#64bdd6";
export const enemyColour = "#e2705c";
export const teammateColour = "#ffffff";

export type AllyMark = { x: number; z: number; y?: number; human: boolean; id: number; section?: boolean; hostile?: true };

// Living soldiers on the local player's side, the local player left out;
// squadmates (co-op seats in the player's squad, src/player-squads.ts) come
// last so they draw on top; other players in a public battle mark as allies.
export function allyMarks(
  g: Pick<Game, "players" | "localPlayerId" | "humanPlayerIds" | "localPlayer"> & Partial<Pick<Game, "sections" | "job">>,
): AllyMark[] {
  const team = g.localPlayer?.team,
    bots: AllyMark[] = [],
    people: AllyMark[] = [];
  if (!team) return bots;
  const own = new Set(g.sections?.[g.localPlayerId]?.men.map((m) => m.id));
  if (mapShowsEnemy(g))
    for (const p of g.players)
      if (p.team !== team && p.hp > 0 && !p.away && !p.coat) bots.push({ x: p.x, z: p.z, y: p.y, human: false, id: p.id, hostile: true });
  for (const p of g.players) {
    if (p.id === g.localPlayerId || p.team !== team || p.hp <= 0) continue;
    const mark = {
      x: p.x,
      z: p.z,
      y: p.y,
      human: g.humanPlayerIds.includes(p.id) && playerSquad(p.id) === playerSquad(g.localPlayerId),
      id: p.id,
      ...(own.has(p.id) ? { section: true } : {}),
    };
    (mark.human ? people : bots).push(mark);
  }
  return bots.concat(people);
}

// Size a canvas's backing store to its shown size (device pixels); returns
// the context with one unit = one CSS pixel, or null when it isn't shown.
export function fitCanvas(canvas: HTMLCanvasElement, width: number, height: number) {
  if (!(width > 0 && height > 0)) return null;
  const ctx = canvas.getContext?.("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const scale = Math.min(2, globalThis.devicePixelRatio || 1);
  const w = Math.round(width * scale),
    h = Math.round(height * scale);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.clearRect(0, 0, width, height);
  return ctx;
}

// One mark: bots a small blue dot, people a larger white diamond with a dark rim.
export function drawAllyDot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  human: boolean,
  size = 1,
  section = false,
  hostile = false,
) {
  ctx.beginPath();
  if (hostile) ctx.rect(x - 2.2 * size, y - 2.2 * size, 4.4 * size, 4.4 * size);
  else if (human) {
    const r = 4.4 * size;
    ctx.moveTo(x, y - r);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x, y + r);
    ctx.lineTo(x - r, y);
    ctx.closePath();
  } else ctx.arc(x, y, (section ? 2.9 : 2.1) * size, 0, Math.PI * 2);
  ctx.fillStyle = hostile ? enemyColour : human ? teammateColour : allyColour;
  ctx.fill();
  ctx.lineWidth = human || section ? 1.4 : 0.9;
  // Your own section's dots are larger, rimmed in white.
  ctx.strokeStyle = section ? teammateColour : "#0d1a1c";
  ctx.stroke();
}

// An iron trooper: a square, larger than any man's mark, in his side's colour.
export function drawIronMark(ctx: CanvasRenderingContext2D, x: number, y: number, own: boolean, size = 1) {
  const r = 3.8 * size;
  ctx.fillStyle = own ? allyColour : enemyColour;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = "#f4f1e6";
  ctx.strokeRect(x - r, y - r, r * 2, r * 2);
}

/** What a squadmate pointed at (src/coop/squad-marks.ts): a ring for a place, a downward wedge for an enemy. */
export function drawSquadMark(ctx: CanvasRenderingContext2D, x: number, y: number, hostile: boolean, size = 1) {
  const r = 5 * size;
  ctx.beginPath();
  if (hostile) {
    ctx.moveTo(x - r, y - r * 1.5);
    ctx.lineTo(x + r, y - r * 1.5);
    ctx.lineTo(x, y);
    ctx.closePath();
    ctx.fillStyle = enemyColour;
    ctx.fill();
  } else ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.lineWidth = hostile ? 1.4 : 4;
  ctx.strokeStyle = hostile ? "#f4f1e6" : "#0d1a1c";
  ctx.stroke();
  if (hostile) return;
  ctx.lineWidth = 2;
  ctx.strokeStyle = "#f4f1e6";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(x, y, 1.8 * size, 0, Math.PI * 2);
  ctx.fillStyle = allyColour;
  ctx.fill();
}

/** An aid post on the minimap or the artillery map: a red cross on a white square. */
export function drawAidMark(ctx: CanvasRenderingContext2D, x: number, y: number, r: number) {
  ctx.fillStyle = "#0d1a1c";
  ctx.fillRect(x - r - 1, y - r - 1, 2 * r + 2, 2 * r + 2);
  ctx.fillStyle = "#f4f1e6";
  ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
  ctx.fillStyle = "#b3261e";
  ctx.fillRect(x - r * 0.7, y - r * 0.24, r * 1.4, r * 0.48);
  ctx.fillRect(x - r * 0.24, y - r * 0.7, r * 0.48, r * 1.4);
}
