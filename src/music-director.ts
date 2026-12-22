// Decides what the score plays (src/music-score.ts) from what is happening to
// the soldier you are: how hot his fight is, what hangs on it, and whether he
// is waiting for the whistle or lying in the mud (src/music-situation.ts
// reads that off the game).
//
// The music is meant to be missed when it stops: it rests in the quiet, when
// footsteps matter, and the full band never plays long enough to wear out.
import { barsPerPhrase, type Passage } from "./music-score";

export const directorRules = {
  /** Seconds for the heat of a fight to halve once it stops. */
  halfLife: 11,
  /** Heat at which each passage starts, and how far under it the heat falls before the passage ends. */
  stir: 0.14,
  fight: 0.42,
  climax: 0.78,
  slack: 0.08,
  /** Phrases of the tune in a row before the band drops back, and for how long. */
  climaxPhrases: 3,
  climaxRest: 2,
  /** Phrases on and off when little is happening. */
  stirPhrases: 2,
  stirRest: 1,
  lullPhrases: 1,
  lullRest: 4,
  /** Phrases of quiet once a fight has died down. */
  lullAfter: 2,
  /** The wait for the whistle swells over this many seconds. */
  muster: 12,
};

export interface Situation {
  /** Seconds until the whistle, or 0 once the battle is on. */
  waiting: number;
  /** Dead, or down and bleeding. */
  down: boolean;
  /** The least heat the moment deserves, whatever the shooting. */
  floor: number;
}

export interface BarPlan {
  passage: Passage;
  strain: 0 | 1;
  bar: number;
}

/** The band's leader: called at each bar line for the bar to come. */
export class MusicDirector {
  private heat = 0;
  private passage: Passage = "lull";
  private bar = -1;
  private strain: 0 | 1 = 0;
  /** Whole phrases of this passage so far, and phrases a quiet one still sits out. */
  private phrases = 0;
  private rest = openingRest;
  /** Phrases before the full band may play again. */
  private spent = 0;

  reset() {
    this.heat = 0;
    this.enter("lull", -1);
    this.rest = openingRest;
    this.spent = 0;
  }
  stir(amount: number) {
    this.heat = Math.min(1.15, this.heat + amount);
  }
  cool(seconds: number) {
    this.heat *= Math.pow(0.5, seconds / directorRules.halfLife);
  }
  get warmth() {
    return this.heat;
  }
  /** Over the top: the full band from the first bar of the tune. */
  charge() {
    this.heat = 1.1;
    this.spent = 0;
    this.enter("climax", -1);
  }
  private enter(passage: Passage, bar = this.bar) {
    this.passage = passage;
    this.phrases = this.rest = 0;
    if (bar <= 0) this.strain = 0;
    this.bar = bar;
  }
  private wanted(heat: number): Passage {
    const r = directorRules,
      playing = loudness.indexOf(this.passage);
    // Holding a passage takes a little less than starting it.
    const enough = (passage: Passage, from: number) => heat >= from - (playing >= loudness.indexOf(passage) ? r.slack : 0);
    if (!this.spent && enough("climax", r.climax)) return "climax";
    if (enough("fight", r.fight)) return "fight";
    return enough("stir", r.stir) ? "stir" : "lull";
  }
  next(now: Situation): BarPlan {
    const fresh = this.bar < 0,
      turn = fresh || this.bar >= barsPerPhrase - 1;
    this.bar = turn ? 0 : this.bar + 1;
    if (turn && !fresh) {
      this.phrases++;
      this.strain = this.strain ? 0 : 1;
      if (this.spent) this.spent--;
    }
    if (now.waiting > 0) {
      if (this.passage !== "muster") this.enter("muster", 0);
    } else if (now.down) {
      if (this.passage !== "hollow") this.enter("hollow", 0);
    } else this.follow(this.wanted(Math.max(this.heat, now.floor)), turn);
    // Quiet passages play and then sit out; a long wait on the ground goes quiet too.
    const quiet = this.rest > 0 || (this.passage === "hollow" && this.phrases > 0);
    return { passage: quiet ? "silent" : this.passage, strain: this.strain, bar: this.bar };
  }
  private follow(want: Passage, turn: boolean) {
    const r = directorRules,
      rise = loudness.indexOf(want) - loudness.indexOf(this.passage);
    if (this.passage === "climax" && turn && this.phrases >= r.climaxPhrases) {
      // Three times through is enough: the band steps back even if the fight doesn't.
      this.enter(want === "climax" ? "fight" : want);
      this.spent = r.climaxRest;
    } else if (this.passage === "hollow" || this.passage === "muster") {
      this.enter(want, 0);
      if (want === "lull") this.rest = r.lullAfter;
    } else if (rise > 0 && (want !== "stir" || turn || this.rest)) {
      // The fight comes to you: at the next bar, and the tune from its top.
      this.enter(want, 0);
    } else if (rise < 0 && (turn || (this.passage !== "climax" && this.bar === barsPerPhrase / 2))) {
      // It dies down at the end of a phrase, or half way through one, and the quiet after a fight is quiet first.
      this.enter(want);
      if (want === "lull") this.rest = r.lullAfter;
    } else if (turn && this.rest) this.rest--;
    else if (turn && this.passage === "lull" && this.phrases >= r.lullPhrases) this.sitOut(r.lullRest);
    else if (turn && this.passage === "stir" && this.phrases >= r.stirPhrases) this.sitOut(r.stirRest);
  }
  private sitOut(phrases: number) {
    this.rest = phrases;
    this.phrases = 0;
  }
}
// A battle opens on a phrase of quiet; the first bar line uses one up.
const openingRest = 2;
const loudness: Passage[] = ["silent", "hollow", "muster", "lull", "stir", "fight", "climax"];
