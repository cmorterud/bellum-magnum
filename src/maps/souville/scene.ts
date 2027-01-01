import type { MapScene } from "../map-scene";
import { gateOn } from "../verdun/gate";
import { verdunScene } from "../verdun/scene";
import { souvilleCut } from "../../souville-cut";

export const souvilleScene: MapScene = {
  ...verdunScene,
  monuments: [{ kind: "fort-gate", ...gateOn({ cutAt: souvilleCut.x }) }],
  briefing: () => ({
    story: "Verdun, June 1916. Fleury, a wood, and then Fort Souville, the last fort before the town. Watch for gas.",
    attacker: "Germany",
  }),
};
