import { playerSquad } from "./player-squads";
import type { Game } from "./simulation";

// Friendly soldiers drawn on the corner minimap and the artillery map: your
// own side's living soldiers in the own-side blue (src/team-colors.ts), and the
// other people in a co-op squad in green, so a teammate stands out from the
// bots around them. Enemies never show. Both maps paint these onto one small
// 2D canvas each at the HUD's 20 Hz rather than one element per soldier, so
// 64 allies cost one cheap repaint, not 64 layout boxes.
export const allyColour = "#64bdd6";
export const teammateColour = "#6fe06a";

export type AllyMark = { x: number; z: number; human: boolean; id: number };

// Living soldiers on the local player's side, the local player left out;
// squadmates (co-op seats in the player's squad, src/player-squads.ts) come
// last so they draw on top; other players in a public battle mark as allies.
export function allyMarks(g: Pick<Game, "players" | "localPlayerId" | "humanPlayerIds" | "localPlayer">): AllyMark[] {
  const team = g.localPlayer?.team,
    bots: AllyMark[] = [],
    people: AllyMark[] = [];
  if (!team) return bots;
  for (const p of g.players) {
    if (p.id === g.localPlayerId || p.team !== team || p.hp <= 0) continue;
    const mark = { x: p.x, z: p.z, human: g.humanPlayerIds.includes(p.id) && playerSquad(p.id) === playerSquad(g.localPlayerId), id: p.id };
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

// One dot: bots small and blue, people larger and green with a light rim.
export function drawAllyDot(ctx: CanvasRenderingContext2D, x: number, y: number, human: boolean, size = 1) {
  ctx.beginPath();
  ctx.arc(x, y, (human ? 3.4 : 2.1) * size, 0, Math.PI * 2);
  ctx.fillStyle = human ? teammateColour : allyColour;
  ctx.fill();
  ctx.lineWidth = human ? 1.2 : 0.9;
  ctx.strokeStyle = human ? "#f4f8e8" : "#0d1a1c";
  ctx.stroke();
}
