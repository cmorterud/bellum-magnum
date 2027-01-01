// How each bolt-action rifle takes its rounds. Presentation only: the
// simulation still refills the magazine in one step when the reload timer ends,
// so every timing here is a fraction of that same timer.
//
// - charger: the SMLE's ten rounds go in from two 5-round chargers. The thumb
//   strips the first, the hand pulls the empty charger out and throws it away,
//   then the second goes in and the bolt closing flicks that one out.
// - stripper: the Gewehr 98, Kar 98 and Ottoman Mauser 1903 strip one clip,
//   and the bolt going forward flicks the empty clip out of the guides.
// - enbloc: the Berthier's 5-round packet goes in whole, clip and all.
// - single: the Tankgewehr takes one round by hand into the open action.
export type ClipLoading = "charger" | "stripper" | "enbloc" | "single";
export type ReloadAnchor = "trigger" | "bolt" | "belt" | "feed";
type V = [number, number, number];
export interface ReloadKey {
  t: number;
  at: ReloadAnchor;
  offset?: V;
  contact?: boolean;
}
// One clip's trip: fetched from the pouch, carried, put in the guide (seat),
// pressed down by the thumb, then either left, pulled out, or gone inside.
interface ClipTrip {
  carry: [number, number];
  seat: number;
  press: [number, number];
  leave: "guide" | "pulled" | "inside";
  pulled?: [number, number];
  rounds: number;
}
export interface ClipPlan {
  loading: ClipLoading;
  keys: ReloadKey[];
  trips: ClipTrip[];
  // The bolt going forward throws the last empty clip out of the guides.
  flick?: [number, number];
  boltOpen: [number, number];
  boltClose: [number, number];
  cues: { t: number; action: ReloadAction }[];
}
export type ReloadAction = "seat" | "strip" | "clipEject" | "enbloc" | "cartridge";

const press: V = [0, -0.075, 0],
  lift: V = [0, 0.05, 0.03];
// The fixed tail of every plan: the right hand returns to the bolt, closes it
// and goes back to the trigger as the rifle comes up.
const close = (t: number): ReloadKey[] => [
  { t, at: "bolt", contact: true },
  { t: 1, at: "trigger" },
];
const open: ReloadKey[] = [
  { t: 0, at: "trigger" },
  { t: 0.13, at: "bolt", contact: true },
];

const plans: Record<"charger2" | ClipLoading, ClipPlan> = {
  charger2: {
    loading: "charger",
    keys: [
      ...open,
      { t: 0.22, at: "belt" },
      { t: 0.3, at: "feed", contact: true },
      { t: 0.4, at: "feed", offset: press, contact: true },
      { t: 0.45, at: "feed", offset: lift },
      { t: 0.5, at: "belt" },
      { t: 0.53, at: "belt", offset: [0, -0.03, 0.02] },
      { t: 0.6, at: "feed", contact: true },
      { t: 0.71, at: "feed", offset: press, contact: true },
      ...close(0.82),
    ],
    trips: [
      { carry: [0.2, 0.3], seat: 0.3, press: [0.31, 0.4], leave: "pulled", pulled: [0.42, 0.49], rounds: 5 },
      { carry: [0.53, 0.6], seat: 0.6, press: [0.61, 0.71], leave: "guide", rounds: 5 },
    ],
    flick: [0.79, 0.9],
    boltOpen: [0, 0.2],
    boltClose: [0.76, 0.92],
    cues: [
      { t: 0.3, action: "seat" },
      { t: 0.33, action: "strip" },
      { t: 0.6, action: "seat" },
      { t: 0.63, action: "strip" },
      { t: 0.8, action: "clipEject" },
    ],
  },
  charger: {
    loading: "charger",
    keys: [
      ...open,
      { t: 0.3, at: "belt" },
      { t: 0.44, at: "feed", contact: true },
      { t: 0.62, at: "feed", offset: press, contact: true },
      { t: 0.68, at: "feed", offset: lift },
      ...close(0.84),
    ],
    trips: [{ carry: [0.26, 0.44], seat: 0.44, press: [0.46, 0.62], leave: "guide", rounds: 5 }],
    flick: [0.78, 0.9],
    boltOpen: [0, 0.2],
    boltClose: [0.74, 0.9],
    cues: [
      { t: 0.44, action: "seat" },
      { t: 0.48, action: "strip" },
      { t: 0.79, action: "clipEject" },
    ],
  },
  stripper: {
    loading: "stripper",
    keys: [
      ...open,
      { t: 0.3, at: "belt" },
      { t: 0.44, at: "feed", contact: true },
      { t: 0.62, at: "feed", offset: press, contact: true },
      { t: 0.68, at: "feed", offset: lift },
      ...close(0.84),
    ],
    trips: [{ carry: [0.26, 0.44], seat: 0.44, press: [0.46, 0.62], leave: "guide", rounds: 5 }],
    flick: [0.78, 0.9],
    boltOpen: [0, 0.2],
    boltClose: [0.74, 0.9],
    cues: [
      { t: 0.44, action: "seat" },
      { t: 0.48, action: "strip" },
      { t: 0.79, action: "clipEject" },
    ],
  },
  // The packet is pushed straight down into the well with the thumb; the
  // hand carries it all the way in, so it never sits in a guide.
  enbloc: {
    loading: "enbloc",
    keys: [
      ...open,
      { t: 0.3, at: "belt" },
      { t: 0.44, at: "feed", contact: true },
      { t: 0.6, at: "feed", offset: [0, -0.1, 0], contact: true },
      { t: 0.66, at: "feed", offset: lift },
      ...close(0.84),
    ],
    trips: [{ carry: [0.26, 0.6], seat: 0.44, press: [0.46, 0.6], leave: "inside", rounds: 5 }],
    boltOpen: [0, 0.2],
    boltClose: [0.74, 0.9],
    cues: [{ t: 0.58, action: "enbloc" }],
  },
  // One heavy round laid in the open action and thumbed forward.
  single: {
    loading: "single",
    keys: [
      ...open,
      { t: 0.3, at: "belt" },
      { t: 0.46, at: "feed", contact: true },
      { t: 0.62, at: "feed", offset: [0, -0.05, -0.08], contact: true },
      { t: 0.68, at: "feed", offset: lift },
      ...close(0.84),
    ],
    trips: [{ carry: [0.26, 0.62], seat: 0.46, press: [0.48, 0.62], leave: "inside", rounds: 1 }],
    boltOpen: [0, 0.2],
    boltClose: [0.74, 0.9],
    cues: [{ t: 0.6, action: "cartridge" }],
  },
};

// A second charger only when more than five rounds are spent: the SMLE's, or a Mauser's with a big magazine (src/gun-fittings.ts).
export function clipPlan(loading: ClipLoading, need = 10): ClipPlan {
  return (loading === "charger" || loading === "stripper") && need > 5 ? plans.charger2 : plans[loading];
}

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const ease = (v: number) => {
  v = clamp(v);
  return v * v * (3 - 2 * v);
};
const within = (t: number, [a, b]: [number, number]) => t >= a && t < b;

export interface ClipState {
  // A clip in the right hand, and how many rounds are still on it.
  carrying: boolean;
  rounds: number;
  // A clip standing in the receiver's guides (not for en-bloc or single):
  // strip is how far the thumb has pushed its rounds down, 0 to 1.
  seated: { strip: number } | null;
  // 0 to 1 while the bolt throws the empty clip out, else null.
  flick: number | null;
  // The thumb is down on the rounds.
  pressing: boolean;
  // The wrist's pitch phases: fetch (reaching into the pouch) and push.
  fetch: number;
  push: number;
}

export function clipState(plan: ClipPlan, t: number): ClipState {
  let carrying = false,
    rounds = 0,
    seated: ClipState["seated"] = null,
    pressing = false,
    fetch = 0,
    push = 0;
  for (const trip of plan.trips) {
    if (within(t, trip.carry)) {
      carrying = true;
      rounds = trip.rounds;
    }
    if (trip.pulled && within(t, trip.pulled)) {
      carrying = true;
      rounds = 0;
    }
    if (within(t, trip.press)) pressing = true;
    push = Math.max(push, Math.sin(Math.PI * clamp((t - trip.press[0]) / (trip.press[1] - trip.press[0]))));
    // The hand is in the pouch for the stretch just before the clip appears.
    const reach = trip.carry[0] - 0.08;
    fetch = Math.max(fetch, ease((t - reach) / 0.06) * (1 - ease((t - trip.seat + 0.02) / 0.06)));
    if (trip.leave !== "inside" && t >= trip.seat) {
      const end = trip.leave === "pulled" ? trip.pulled![0] : (plan.flick?.[0] ?? 1);
      if (t < end) seated = { strip: ease((t - trip.press[0]) / (trip.press[1] - trip.press[0])) };
    }
  }
  const flick = plan.flick && within(t, plan.flick) ? (t - plan.flick[0]) / (plan.flick[1] - plan.flick[0]) : null;
  return { carrying, rounds, seated, flick, pressing, fetch, push };
}

// The bolt handle up and back over the plan's windows; the same shape as the
// shot-to-shot cycle: lift, then pull, then push, then turn down.
export function clipBolt(plan: ClipPlan, t: number) {
  const [o0, o1] = plan.boltOpen,
    [c0, c1] = plan.boltClose,
    span = c1 - c0;
  return {
    lift: ease((t - o0) / ((o1 - o0) * 0.6)) * (1 - ease((t - c0 - span * 0.35) / (span * 0.65))),
    pull: ease((t - o0 - (o1 - o0) * 0.5) / ((o1 - o0) * 0.6)) * (1 - ease((t - c0) / (span * 0.7))),
    // The right hand is on the knob while the bolt moves.
    reach: Math.max(ease(t / 0.08) * (1 - ease((t - o1 + 0.04) / 0.08)), ease((t - c0 + 0.04) / 0.06) * (1 - ease((t - c1) / 0.08))),
  };
}

// The sounds the reload makes between two ticks, (from, to] in ticks since it
// began (presentation timing; the simulation's own bolt open/close events
// still play from the battle events). A range, so a co-op guest that skips
// ticks between snapshots still hears every one.
export function clipCues(plan: ClipPlan, duration: number, from: number, to: number): ReloadAction[] {
  return plan.cues
    .filter((c) => {
      const at = Math.round(c.t * duration);
      return at > from && at <= to;
    })
    .map((c) => c.action);
}
