// What the loading cover says about a battle, whoever raises it: the website,
// a refreshed deploy link (src/boot.ts) or the game moving to its next battlefield.
import type { CoverCard } from "../loading-cover";
import { armyName, fieldInfo, fieldPreview, modeOf, roleOf, type Field, type ModeId, type Side } from "./catalogue";

export function coverCard(eyebrow: string, field: Field, mode?: ModeId, side?: Side, size?: number): CoverCard {
  const facts = [fieldInfo(field).setting];
  if (mode) facts.push(modeOf(field, mode).name);
  if (side) facts.push([armyName(field, side), mode && roleOf(field, mode, side).toLowerCase()].filter(Boolean).join(", "));
  if (size) facts.push(`${size} v ${size}`);
  return { eyebrow, name: field.name, facts, picture: fieldPreview(field) };
}
