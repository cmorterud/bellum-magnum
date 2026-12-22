export const groupCount: number;
export const timeoutMinutes: number;
export const fastGroupCount: number;
export function fastEntries(timings: Record<string, number>): Record<string, number>;
export function renderGroups(committed: Record<string, number>, measured?: Record<string, number>, count?: number): {
  include: { group: string; maps: string; timeout: number; seconds: number }[];
};
export function blendRenderTimes(committed: Record<string, number>, used: Record<string, number>, measuredFiles: Record<string, number>[]): Record<string, number>;
export function committedTimings(): Record<string, number>;
