// The clock every host's simulation keeps (browser, server, tools): time is
// counted in ticks of a thirtieth of a second, and every rule in ticks means that.
export const ticksPerSecond = 30;
/**
 * How far a host's step carries the clock: a whole tick, or half of one. A
 * host that steps by halves runs at 60 Hz, its half steps landing on n + 0.5
 * ticks. A half is exact in floating point, so clocks still compare exactly.
 */
export type StepTicks = 1 | 0.5;
/** Steps a second of a host that steps this far. */
export const stepsPerSecond = (stepTicks: StepTicks) => ticksPerSecond / stepTicks;
