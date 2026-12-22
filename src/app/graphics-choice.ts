// The graphics quality picked, stored or measured.
import { saveStore } from "../save-store";
import { qualityStorageKey, type QualityChoice, parseQuality, AutoQuality, type Quality } from "../graphics-quality";
import { params } from "./params";

// Graphics quality: ?quality= wins, then the stored choice, then Auto. Auto
// stores the level it settles on as "auto:<level>" so later visits start there.
const storedQuality = saveStore.get(qualityStorageKey);
export let qualityChoice: QualityChoice = parseQuality(params.get("quality")) ?? parseQuality(storedQuality?.split(":")[0]) ?? "auto";
export const setQualityChoice = (value: typeof qualityChoice) => (qualityChoice = value);
export let autoQuality = new AutoQuality();
export const setAutoQuality = (value: typeof autoQuality) => (autoQuality = value);
const settledQuality = storedQuality?.startsWith("auto:") ? parseQuality(storedQuality.slice(5)) : undefined;
if (qualityChoice === "auto" && settledQuality && settledQuality !== "auto") {
  autoQuality.quality = settledQuality;
  autoQuality.done = true;
}
export let autoQualityStored = autoQuality.done;
export const setAutoQualityStored = (value: typeof autoQualityStored) => (autoQualityStored = value);
export const activeQuality = (): Quality => (qualityChoice === "auto" ? autoQuality.quality : qualityChoice);
export const qualityLabel = (q: Quality) => q[0].toUpperCase() + q.slice(1);
export const saveQuality = (value: string) => saveStore.set(qualityStorageKey, value);
