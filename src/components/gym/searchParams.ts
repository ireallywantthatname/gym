import { parseAsStringLiteral } from "nuqs";
import { DAY_IDS, USER_PROFILES } from "./constants";

export const HUB_PIVOTS = ["today", "week", "schedule"] as const;
export type HubPivot = (typeof HUB_PIVOTS)[number];

export const VIEW_MODES = ["today", "week", "schedule", "day"] as const;
export type ViewMode = (typeof VIEW_MODES)[number];

export const EXERCISE_SLOTS = [
  "none",
  "1",
  "2",
  "3",
  "4",
  "5",
  "6",
  "7",
] as const;
export type ExerciseSlot = (typeof EXERCISE_SLOTS)[number];

export const gymSearchParams = {
  view: parseAsStringLiteral(VIEW_MODES).withDefault("today"),
  day: parseAsStringLiteral(DAY_IDS),
  user: parseAsStringLiteral(USER_PROFILES),
  exercise: parseAsStringLiteral(EXERCISE_SLOTS),
};
