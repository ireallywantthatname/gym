export const USER_PROFILES = ["akash", "achini"] as const;
export type UserProfile = (typeof USER_PROFILES)[number];

export const DAY_IDS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;
export type DayOfWeek = (typeof DAY_IDS)[number];

export const WORKOUT_SLOTS = [0, 1, 2, 3, 4, 5, 6] as const;

export type ThemeMode = "dark" | "light";

export interface UserAccentConfig {
  label: string;
  accentName: string;
  accentHex: string;
}

export const USER_ACCENTS: Record<UserProfile, UserAccentConfig> = {
  akash: {
    label: "akash",
    accentName: "cyan",
    accentHex: "#1BA1E2",
  },
  achini: {
    label: "achini",
    accentName: "magenta",
    accentHex: "#D80073",
  },
};

export interface DayConfig {
  id: DayOfWeek;
  label: string;
  shortLabel: string;
}

export const DAYS: readonly DayConfig[] = [
  { id: "monday", label: "monday", shortLabel: "mon" },
  { id: "tuesday", label: "tuesday", shortLabel: "tue" },
  { id: "wednesday", label: "wednesday", shortLabel: "wed" },
  { id: "thursday", label: "thursday", shortLabel: "thu" },
  { id: "friday", label: "friday", shortLabel: "fri" },
  { id: "saturday", label: "saturday", shortLabel: "sat" },
] as const;

export const DAY_MAP: Record<DayOfWeek, DayConfig> = {
  monday: DAYS[0],
  tuesday: DAYS[1],
  wednesday: DAYS[2],
  thursday: DAYS[3],
  friday: DAYS[4],
  saturday: DAYS[5],
};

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
