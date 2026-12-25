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

const OPTIMISTIC_WORKOUT_ID_PREFIX = "optimistic:";

export function createOptimisticWorkoutId(
  user: UserProfile,
  day: DayOfWeek,
  slot: number,
): string {
  return `${OPTIMISTIC_WORKOUT_ID_PREFIX}${user}:${day}:${slot}`;
}

export function isOptimisticWorkoutId(id: string): boolean {
  return id.startsWith(OPTIMISTIC_WORKOUT_ID_PREFIX);
}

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
const SRI_LANKA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;

export interface WorkoutProgressItem {
  day: DayOfWeek;
  name: string;
  lastCompletedDate?: string;
}

function isValidDateKey(dateKey: string | undefined): dateKey is string {
  return typeof dateKey === "string" && DATE_KEY_PATTERN.test(dateKey);
}

export function getSriLankaDateKey(timestampMs: number = Date.now()): string {
  const shifted = new Date(timestampMs + SRI_LANKA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getTodayDateKey(): string {
  return getSriLankaDateKey();
}

export function getMsUntilNextSriLankaMidnight(
  timestampMs: number = Date.now(),
): number {
  const shifted = new Date(timestampMs + SRI_LANKA_OFFSET_MS);
  const nextMidnightUtcMs =
    Date.UTC(
      shifted.getUTCFullYear(),
      shifted.getUTCMonth(),
      shifted.getUTCDate() + 1,
      0,
      0,
      0,
      0,
    ) - SRI_LANKA_OFFSET_MS;
  return Math.max(250, nextMidnightUtcMs - timestampMs + 250);
}

function parseDateKeyUtc(dateKey: string): Date {
  const [year, month, day] = dateKey.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function toUtcDateKey(date: Date): string {
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, "0");
  const day = String(date.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function shiftDateKey(dateKey: string, deltaDays: number): string {
  const date = parseDateKeyUtc(dateKey);
  date.setUTCDate(date.getUTCDate() + deltaDays);
  return toUtcDateKey(date);
}

export function getCycleResetDateKey(completionDateKey: string): string {
  const nextDateKey = shiftDateKey(completionDateKey, 1);
  return parseDateKeyUtc(nextDateKey).getUTCDay() === 0
    ? shiftDateKey(nextDateKey, 1)
    : nextDateKey;
}

export type WorkoutsByDay<T extends WorkoutProgressItem> = Record<
  DayOfWeek,
  readonly T[]
>;

export interface WorkoutCycleState<T extends WorkoutProgressItem> {
  workoutsByDay: WorkoutsByDay<T>;
  cycleRolledOver: boolean;
  currentWorkoutDay: DayOfWeek;
}

export function deriveWorkoutCycleState<T extends WorkoutProgressItem>(
  workouts: readonly T[] | undefined,
  todayKey: string,
): WorkoutCycleState<T> {
  const workoutsByDay: Record<DayOfWeek, T[]> = {
    monday: [],
    tuesday: [],
    wednesday: [],
    thursday: [],
    friday: [],
    saturday: [],
  };

  const hasScheduledByDay: Record<DayOfWeek, boolean> = {
    monday: false,
    tuesday: false,
    wednesday: false,
    thursday: false,
    friday: false,
    saturday: false,
  };

  const latestCompletionByDay: Record<DayOfWeek, string | null> = {
    monday: null,
    tuesday: null,
    wednesday: null,
    thursday: null,
    friday: null,
    saturday: null,
  };

  for (const workout of workouts ?? []) {
    const day = workout.day;
    workoutsByDay[day].push(workout);
    if (!workout.name.trim()) {
      continue;
    }
    hasScheduledByDay[day] = true;
    if (isValidDateKey(workout.lastCompletedDate)) {
      const prevLatest = latestCompletionByDay[day];
      if (prevLatest === null || workout.lastCompletedDate > prevLatest) {
        latestCompletionByDay[day] = workout.lastCompletedDate;
      }
    }
  }

  let firstScheduledDay: DayOfWeek | null = null;
  let lastScheduledDay: DayOfWeek | null = null;
  let latestCompletedDay: DayOfWeek | null = null;
  let nextScheduledAfterLatestCompleted: DayOfWeek | null = null;

  for (const dayConfig of DAYS) {
    const dayId = dayConfig.id;
    if (!hasScheduledByDay[dayId]) {
      continue;
    }
    if (firstScheduledDay === null) {
      firstScheduledDay = dayId;
    }
    lastScheduledDay = dayId;
    if (latestCompletionByDay[dayId] !== null) {
      latestCompletedDay = dayId;
      nextScheduledAfterLatestCompleted = null;
    } else if (
      latestCompletedDay !== null &&
      nextScheduledAfterLatestCompleted === null
    ) {
      nextScheduledAfterLatestCompleted = dayId;
    }
  }

  const validToday = isValidDateKey(todayKey);
  const lastScheduledLatestCompletion =
    lastScheduledDay !== null ? latestCompletionByDay[lastScheduledDay] : null;
  const cycleRolledOver =
    validToday &&
    lastScheduledLatestCompletion !== null &&
    todayKey >= getCycleResetDateKey(lastScheduledLatestCompletion);

  let currentWorkoutDay: DayOfWeek;
  if (firstScheduledDay === null) {
    currentWorkoutDay = "monday";
  } else if (!validToday || cycleRolledOver || latestCompletedDay === null) {
    currentWorkoutDay = firstScheduledDay;
  } else {
    const latestDate = latestCompletionByDay[latestCompletedDay];
    if (
      nextScheduledAfterLatestCompleted !== null &&
      latestDate !== null &&
      todayKey > latestDate
    ) {
      currentWorkoutDay = nextScheduledAfterLatestCompleted;
    } else {
      currentWorkoutDay = latestCompletedDay;
    }
  }

  return {
    workoutsByDay,
    cycleRolledOver,
    currentWorkoutDay,
  };
}

export function hasCycleRolledOver(
  workouts: readonly WorkoutProgressItem[] | undefined,
  todayKey: string,
): boolean {
  return deriveWorkoutCycleState(workouts, todayKey).cycleRolledOver;
}

export function isWorkoutCompletedInCycle(
  lastCompletedDate: string | undefined,
  todayKey: string,
  cycleRolledOver: boolean,
): boolean {
  if (!isValidDateKey(todayKey) || cycleRolledOver) {
    return false;
  }
  return isValidDateKey(lastCompletedDate);
}

export function getCurrentWorkoutDay(
  workouts: readonly WorkoutProgressItem[] | undefined,
  todayKey: string,
): DayOfWeek {
  return deriveWorkoutCycleState(workouts, todayKey).currentWorkoutDay;
}
