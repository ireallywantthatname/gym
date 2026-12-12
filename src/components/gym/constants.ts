export type UserProfile = "akash" | "achini";

export type DayOfWeek =
  | "monday"
  | "tuesday"
  | "wednesday"
  | "thursday"
  | "friday"
  | "saturday";

export type ThemeMode = "dark" | "light";

export type ScreenView =
  | { type: "home" }
  | { type: "day"; day: DayOfWeek }
  | {
      type: "editSchedule";
      initialDay: DayOfWeek;
      returnTo?: { type: "home" } | { type: "day"; day: DayOfWeek };
    };

export interface DayConfig {
  id: DayOfWeek;
  label: string;
  shortLabel: string;
  colors: Record<UserProfile, string>;
}

export const DAYS: readonly DayConfig[] = [
  {
    id: "monday",
    label: "monday",
    shortLabel: "mon",
    colors: {
      akash: "#1B5E91",
      achini: "#B8256E",
    },
  },
  {
    id: "tuesday",
    label: "tuesday",
    shortLabel: "tue",
    colors: {
      akash: "#128C8C",
      achini: "#C43E2F",
    },
  },
  {
    id: "wednesday",
    label: "wednesday",
    shortLabel: "wed",
    colors: {
      akash: "#1E7E48",
      achini: "#D45D18",
    },
  },
  {
    id: "thursday",
    label: "thursday",
    shortLabel: "thu",
    colors: {
      akash: "#3B4990",
      achini: "#8E287A",
    },
  },
  {
    id: "friday",
    label: "friday",
    shortLabel: "fri",
    colors: {
      akash: "#4A607A",
      achini: "#B5651D",
    },
  },
  {
    id: "saturday",
    label: "saturday",
    shortLabel: "sat",
    colors: {
      akash: "#0E7C61",
      achini: "#A82450",
    },
  },
] as const;

export const EDIT_TILE_COLORS = {
  schedule: "#128C8C",
  theme: "#D45D18",
  achini: "#B8256E",
  akash: "#1B5E91",
} as const;

export const DAY_MAP: Record<DayOfWeek, DayConfig> = {
  monday: DAYS[0],
  tuesday: DAYS[1],
  wednesday: DAYS[2],
  thursday: DAYS[3],
  friday: DAYS[4],
  saturday: DAYS[5],
};

const JS_DAY_TO_DAY_OF_WEEK: Record<number, DayOfWeek> = {
  0: "monday",
  1: "monday",
  2: "tuesday",
  3: "wednesday",
  4: "thursday",
  5: "friday",
  6: "saturday",
};

export function getCurrentDayOfWeek(): DayOfWeek {
  return JS_DAY_TO_DAY_OF_WEEK[new Date().getDay()] ?? "monday";
}

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export interface WorkoutProgressItem {
  day: DayOfWeek;
  name: string;
  lastCompletedDate?: string;
}

export function getTodayDateKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function parseDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(year, month - 1, day);
}

function toDateKey(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const date = parseDateKey(dateKey);
  date.setDate(date.getDate() + deltaDays);
  return toDateKey(date);
}

export function getWeekStartKey(dateKey: string): string {
  const date = parseDateKey(dateKey);
  const dayOfWeek = date.getDay();
  const offsetFromMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  date.setDate(date.getDate() + offsetFromMonday);
  return toDateKey(date);
}

export function isWorkoutCompletedInWeek(
  lastCompletedDate: string | undefined,
  weekStartKey: string,
): boolean {
  if (
    !lastCompletedDate ||
    !DATE_KEY_PATTERN.test(lastCompletedDate) ||
    !DATE_KEY_PATTERN.test(weekStartKey)
  ) {
    return false;
  }
  const weekEndKey = shiftDateKey(weekStartKey, 6);
  return lastCompletedDate >= weekStartKey && lastCompletedDate <= weekEndKey;
}

export function getCurrentWorkoutDay(
  workouts: readonly WorkoutProgressItem[] | undefined,
  weekStartKey: string,
): DayOfWeek {
  if (!workouts || workouts.length === 0) {
    return "monday";
  }

  const grouped: Record<DayOfWeek, WorkoutProgressItem[]> = {
    monday: [],
    tuesday: [],
    wednesday: [],
    thursday: [],
    friday: [],
    saturday: [],
  };

  for (const workout of workouts) {
    if (workout.name.trim()) {
      grouped[workout.day].push(workout);
    }
  }

  let latestCompletedIndex = -1;
  let firstScheduledDay: DayOfWeek | null = null;

  for (let i = 0; i < DAYS.length; i += 1) {
    const dayId = DAYS[i].id;
    const dayWorkouts = grouped[dayId];
    if (dayWorkouts.length === 0) {
      continue;
    }
    if (firstScheduledDay === null) {
      firstScheduledDay = dayId;
    }
    const allCompleted = dayWorkouts.every((w) =>
      isWorkoutCompletedInWeek(w.lastCompletedDate, weekStartKey),
    );
    if (allCompleted) {
      latestCompletedIndex = i;
    }
  }

  if (latestCompletedIndex >= 0) {
    const nextIndex = (latestCompletedIndex + 1) % DAYS.length;
    return DAYS[nextIndex].id;
  }

  return firstScheduledDay ?? "monday";
}
