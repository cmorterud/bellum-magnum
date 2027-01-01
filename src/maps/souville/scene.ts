import type { MapScene } from "../map-scene";
import { gateOn } from "../verdun/gate";
import { verdunScene } from "../verdun/scene";
import { souvilleCut } from "../../souville-cut";

export const souvilleScene: MapScene = {
  ...verdunScene,
  monuments: [{ kind: "fort-gate", ...gateOn({ cutAt: souvilleCut.x }) }],
  briefing: () => ({
    story: "Fleury, June 1916. Behind it a wood, and then Fort Souville, the last fort before Verdun. Watch for gas.",
    attacker: "Germany",
  }),
};
