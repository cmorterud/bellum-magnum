// What a minute of play asked of the machine, in the words the health page
// shows (docs/HEALTH.md): enough to tell a slow graphics chip from a slow
// processor or a full memory, which a frame rate alone can't.

export interface MachineMinute {
  /** The page's own time on a frame, ms. */
  workMs: number;
  /** Of that, drawing. It waits there for a graphics chip that can't keep up. */
  drawMs?: number;
  /** The canvas's width as a share of the page's. */
  picture: number;
  /** The graphics chip's time on a picture, ms, where the browser can tell. */
  chipMs?: number;
  /** Share of the minute the battle's own worker was busy. */
  battle?: number;
  /** Bytes of the page's own objects, and of what it has given the graphics card. */
  heap?: number;
  graphics: number;
  cores?: number;
  /** Gigabytes, as roughly as browsers say it. */
  memory?: number;
}

const mb = (bytes: number) => Math.round(bytes / 2 ** 20);

export function machineText(m: MachineMinute) {
  const parts = [
    `work ${m.workMs.toFixed(1)}${m.drawMs === undefined ? "" : ` (draw ${m.drawMs.toFixed(1)})`}`,
    `picture ${Math.round(100 * m.picture)}%`,
  ];
  if (m.chipMs !== undefined) parts.push(`chip ${m.chipMs.toFixed(1)}`);
  if (m.battle !== undefined) parts.push(`battle ${Math.round(100 * m.battle)}%`);
  parts.push(`memory ${m.heap ? mb(m.heap) : "?"}+${mb(m.graphics)} MB`);
  if (m.cores) parts.push(`${m.cores} cores`);
  if (m.memory) parts.push(`${m.memory} GB`);
  return parts.join(", ");
}

/** What the browser says of the machine. */
export function machineSays(nav: Navigator = navigator, perf: Performance = performance) {
  return {
    heap: (perf as Performance & { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize,
    cores: nav.hardwareConcurrency || undefined,
    memory: (nav as Navigator & { deviceMemory?: number }).deviceMemory,
  };
}
