// One place that says when a bot's recurring jobs run and how much bot work a
// tick has done.
//
// Two things used to be scattered through the bot code: the stagger that
// spreads a periodic job over the ticks by soldier id (`tick % n === id % n`),
// and separate per-tick work counters for the jobs that can be put off (a
// village replan, a tank's route plan). They live here so that every layer of
// the bot brain draws on the same clock and the same budget, and so that the
// work a tick did can be read back as plain counts: the counts are the same on
// every machine for a seeded round, which a time in milliseconds never is.
//
// Work is counted in units. A unit is one route node expanded by a search;
// five ground samples of a walk check make a unit, as they did for the village
// replan budget (src/village-tactics.ts), and a tank hull check makes two (34
// ground samples and the obstacle tests, 20-25 µs against 7-13 µs a node,
// 2026-12-09). On the machine those were measured on a thousand units are some
// 10 ms.
export const botWorkRules = {
  samplesPerUnit: 5,
  unitsPerTankCheck: 2,
  // A tick whose bot work reaches `busy` has spent about a whole 33 ms tick
  // on bots alone; one that reaches `stall` about two, which a player feels
  // as a hitch (docs: stalls are ticks over 66 ms). The ledger counts both:
  // how often they happen says more than the one worst tick of a match.
  busy: 3300,
  stall: 6600,
  // The two limits that keep a tick's bot work under a stall. Once the tick
  // has spent `tickBudget` on bots' decisions, the bots still to decide carry
  // their last order to the next tick (no bot more than `maxCarry` ticks
  // running). And one route search by a bot opens at most `searchNodes`
  // nodes before it settles for the way toward the goal it has found so far
  // (pathfind, src/navigation.ts); Infinity leaves searches whole.
  tickBudget: 3000,
  // A game stepping 60 times a second starts on a tick's decisions half a
  // tick early, and stops for the whole tick to finish once this much is spent.
  aheadBudget: 700,
  maxCarry: 6,
  hardCarry: 15,
  // Past the ceiling at most this many overdue bots still decide in one
  // tick. With no such limit a crowd that had waited out `hardCarry`
  // together came through together: 20 to 35 soldiers at the search floor
  // each, 7,000 to 9,000 units (Ypres capture the flag, 2026-12-12). The
  // rest wait a tick more, as in the artillery and village queues.
  overdueAtOnce: 3,
  searchNodes: 3000,
  // The gate alone lets one decision that starts just under the budget run
  // several searches (a soldier weighing new posts). So each search also
  // gets only the room the tick has left under `ceiling`, and at least
  // `searchFloor` nodes: enough to find a way round the next corner.
  // Both limits count every kind of bot work the tick has done (soldiers'
  // decisions, tank route plans, the shared picture).
  ceiling: 5000,
  searchFloor: 300,
  // A decision that searches many times (eight shelters under shellfire, a
  // shortlist of posts) got the floor every time: 2,400 units past a full
  // tick from one soldier (night raid, capture the flag, 2026-12-12). All
  // the searches of one decision now share `decisionFloor` past the tick's
  // room; with that spent each gets `searchCrumb`, a look at its own corner.
  decisionFloor: 300,
  searchCrumb: 40,
};

export type BotWorkKind =
  // Everything a bot's own decision searched and walked (botCommand).
  | "think"
  // The part of it spent on village replans, which wait when the tick is busy.
  | "villageReplan"
  // Tank route plans, in units (hull checks × unitsPerTankCheck).
  | "tankRoute"
  // Redrawing a side's shared picture (src/ai/picture.ts).
  | "picture"
  // The part of thinking spent planning a way out of a barrage, which waits
  // when the tick is busy (src/artillery.ts).
  | "evade";

// True on the ticks a job with this period falls due for this id: once every
// `period` ticks, the ids spread evenly over them.
export function dueOn(tick: number, id: number, period: number): boolean {
  return period <= 1 || tick % period === id % period;
}

export class BotScheduler {
  /**
   * How much of the limits above this battle's ticks may use. An online room's
   * server does the same work 4 to 8 times slower than the machines they were
   * measured on (2026-12-28), so there a full tick of bot work stood still for a
   * fifth of a second; its bots spread the same decisions over more ticks.
   */
  pace = 1;
  // The tick the ledger below belongs to.
  private at = -1;
  private spent: Record<BotWorkKind, number> = { think: 0, villageReplan: 0, tankRoute: 0, picture: 0, evade: 0 };
  // The tick each bot last made its own decision, by soldier id.
  private thought = new Map<number, number>();
  // Overdue bots let through this tick after the ceiling was reached.
  private overdue = 0;
  // Running totals since the round began, for tests and the perf tools.
  ticks = 0;
  total = 0;
  peak = 0;
  peakTick = -1;
  busy = 0;
  stalls = 0;

  // Starts a tick's ledger. Asking about another tick starts it too, so code
  // that runs outside Game.step (tests, tools) still sees a fresh count.
  begin(tick: number) {
    if (tick === this.at) return;
    this.close();
    this.at = tick;
    this.spent.think = this.spent.villageReplan = this.spent.tankRoute = this.spent.picture = this.spent.evade = 0;
    this.overdue = 0;
  }
  private close() {
    if (this.at < 0) return;
    const units = this.unitsThisTick();
    this.ticks++;
    this.total += units;
    if (units > this.peak) {
      this.peak = units;
      this.peakTick = this.at;
    }
    if (units >= botWorkRules.busy) this.busy++;
    if (units >= botWorkRules.stall) this.stalls++;
  }
  charge(tick: number, kind: BotWorkKind, units: number) {
    this.begin(tick);
    this.spent[kind] += units;
  }
  used(tick: number, kind: BotWorkKind): number {
    this.begin(tick);
    return this.spent[kind];
  }
  usedAll(tick: number): number {
    this.begin(tick);
    return this.unitsThisTick();
  }
  // All bot work of the current tick. A village replan is part of a bot's
  // thinking, so it isn't added twice.
  unitsThisTick(): number {
    return this.spent.think + this.spent.tankRoute + this.spent.picture;
  }
  // Totals up to and including the tick in hand.
  summary() {
    const units = this.unitsThisTick();
    const ticks = this.ticks + (this.at >= 0 ? 1 : 0);
    const peak = Math.max(this.peak, units);
    return {
      ticks,
      total: this.total + units,
      average: (this.total + units) / Math.max(1, ticks),
      peak,
      peakTick: units > this.peak ? this.at : this.peakTick,
      busy: this.busy + (units >= botWorkRules.busy ? 1 : 0),
      stalls: this.stalls + (units >= botWorkRules.stall ? 1 : 0),
    };
  }

  // In big battles each bot decides every `stride` ticks, the ids spread over
  // them, and carries its last order in between. A bot that has not decided
  // for that long (it was dead, crewing a tank, or driven by something else)
  // decides now whatever its turn.
  thinksOn(tick: number, id: number, stride: number): boolean {
    return stride <= 1 || (tick + id) % stride === 0 || tick - (this.thought.get(id) ?? -Infinity) >= stride;
  }
  // The tick has spent its share on bots' decisions, and this bot decided
  // recently enough to carry its order once more.
  crowded(tick: number, id: number): boolean {
    // All of the tick's bot work counts, a tank's route plan and the picture
    // too: they share the tick with the soldiers' thinking.
    const used = this.usedAll(tick);
    if (used < botWorkRules.tickBudget * this.pace) return false;
    const last = this.thought.get(id);
    // Past the ceiling the tick is full: only a bot that has waited
    // `hardCarry` ticks still decides, so a crowd of small decisions cannot
    // pile onto a tick two big searches already filled.
    if (last === undefined) return false;
    if (used < botWorkRules.ceiling * this.pace) return tick - last <= botWorkRules.maxCarry;
    if (tick - last <= botWorkRules.hardCarry || this.overdue >= botWorkRules.overdueAtOnce) return true;
    this.overdue++;
    return false;
  }
  thoughtOn(tick: number, id: number) {
    this.thought.set(id, tick);
  }
}
