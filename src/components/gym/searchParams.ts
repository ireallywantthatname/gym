import { parseAsStringLiteral } from "nuqs";
import { DAY_IDS, USER_PROFILES } from "./constants";

export const VIEW_MODES = ["home", "day", "edit"] as const;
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
  view: parseAsStringLiteral(VIEW_MODES).withDefault("home"),
  day: parseAsStringLiteral(DAY_IDS),
  user: parseAsStringLiteral(USER_PROFILES),
  exercise: parseAsStringLiteral(EXERCISE_SLOTS),
};
