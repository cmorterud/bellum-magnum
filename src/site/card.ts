// What the loading cover says about a battle, whoever raises it: the website,
// a refreshed deploy link (src/boot.ts) or the game moving to its next battlefield.
import type { CoverCard } from "../loading-cover";
import {
  armyName,
  coverPicture,
  fieldInfo,
  fieldPreview,
  forces,
  missionPicture,
  modeOf,
  roleOf,
  sideIn,
  type Field,
  type ModeId,
  type Side,
} from "./catalogue";

export function coverCard(eyebrow: string, field: Field, mode?: ModeId, side?: Side, size?: number): CoverCard {
  const facts = [fieldInfo(field).setting];
  if (mode) facts.push(modeOf(field, mode).name);
  if (side)
    facts.push(
      [armyName(field, mode ? sideIn(field, mode, side) : side), mode && roleOf(field, mode, side).toLowerCase()]
        .filter(Boolean)
        .join(", "),
    );
  if (size) facts.push(mode ? forces(modeOf(field, mode), size) : `${size} v ${size}`);
  const mission = mode && modeOf(field, mode).mission;
  return {
    eyebrow,
    name: field.name,
    facts,
    picture: mission ? missionPicture(mission.id) : fieldPreview(field),
    large: coverPicture(mission ? `mission-${mission.id}` : field.id),
  };
}
