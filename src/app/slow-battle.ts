// Tells a player whose battle crawls to check his browser's hardware
// acceleration (src/slow-watch.ts, src/slow-help.ts). Scripted browsers draw
// without a graphics chip and are left alone; ?slow=1 shows it at once anywhere.
import { inputNames } from "../input-names";
import { basicComputer, foundTooSlow, foundWeakPhone } from "../basic-computer";
import { phoneVisit } from "../phone-visit";
import { slowBattle, slowPhoneRules, SlowWatch, weakPhoneRules } from "../slow-watch";
import { columns } from "./page-shell";
import { params } from "./params";

const asked = params.has("slow");
let watch = asked || !navigator.webdriver ? new SlowWatch() : undefined;
const phone = phoneVisit.on && !navigator.webdriver ? new SlowWatch(slowPhoneRules) : undefined,
  weak = phone && new SlowWatch(weakPhoneRules);

export function watchSlowBattle(ms: number, inBattle: boolean) {
  if (inBattle && !basicComputer.on && phone?.frame(ms)) foundTooSlow();
  if (inBattle && !basicComputer.weakPhone && weak?.frame(ms)) foundWeakPhone();
  if (!watch || !inBattle || !(watch.frame(ms) || asked)) return;
  watch = undefined;
  void import("../slow-help").then(
    ({ accelerationSteps, slowHelpHTML, tellSlow }) => {
      const steps = accelerationSteps(navigator.userAgent);
      if (!steps) return;
      slowBattle.html = slowHelpHTML(steps);
      tellSlow(columns.news, inputNames.pad?.pause ?? "Esc");
    },
    // Not worth an error: the game goes on as slowly without it.
    () => {},
  );
}
