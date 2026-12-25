import type { Doc } from "../../../convex/_generated/dataModel";
import {
  DAY_IDS,
  isOptimisticWorkoutId,
  type ThemeMode,
  type UserProfile,
} from "./constants";

export interface DevicePreferences {
  user: UserProfile;
  theme: ThemeMode;
}

export const USER_STORAGE_KEY = "gym:user";
export const THEME_STORAGE_KEY = "gym:theme";
const WORKOUTS_STORAGE_PREFIX = "gym:workouts:";

const DAY_ID_SET = new Set<string>(DAY_IDS);

const DEFAULT_DEVICE_PREFS: DevicePreferences = {
  user: "akash",
  theme: "dark",
};

const listeners = new Set<() => void>();
let cachedPrefs: DevicePreferences | null = null;
let isListeningToStorage = false;
const cachedWorkoutsByUser: Partial<Record<UserProfile, Doc<"workouts">[]>> =
  {};
const cachedWorkoutsLoaded: Partial<Record<UserProfile, boolean>> = {};

function isValidUser(value: string | null): value is UserProfile {
  return value === "akash" || value === "achini";
}

function isValidTheme(value: string | null): value is ThemeMode {
  return value === "dark" || value === "light";
}

function isValidCachedWorkout(
  value: unknown,
  user: UserProfile,
): value is Doc<"workouts"> {
  if (typeof value !== "object" || value === null) {
    return false;
  }
  const item = value as Record<string, unknown>;
  return (
    typeof item._id === "string" &&
    item._id.length > 0 &&
    !isOptimisticWorkoutId(item._id) &&
    typeof item._creationTime === "number" &&
    Number.isFinite(item._creationTime) &&
    item.user === user &&
    typeof item.day === "string" &&
    DAY_ID_SET.has(item.day) &&
    typeof item.name === "string" &&
    typeof item.notes === "string" &&
    typeof item.order === "number" &&
    Number.isInteger(item.order) &&
    (item.lastCompletedDate === undefined ||
      typeof item.lastCompletedDate === "string")
  );
}

function getWorkoutsStorageKey(user: UserProfile): string {
  return `${WORKOUTS_STORAGE_PREFIX}${user}`;
}

export function loadCachedWorkouts(
  user: UserProfile,
): Doc<"workouts">[] | undefined {
  if (typeof window === "undefined") {
    return undefined;
  }

  if (cachedWorkoutsLoaded[user]) {
    return cachedWorkoutsByUser[user];
  }

  cachedWorkoutsLoaded[user] = true;

  try {
    const raw = window.localStorage.getItem(getWorkoutsStorageKey(user));
    if (!raw) {
      cachedWorkoutsByUser[user] = undefined;
      return undefined;
    }
    const parsed: unknown = JSON.parse(raw);
    if (
      Array.isArray(parsed) &&
      parsed.every((item) => isValidCachedWorkout(item, user))
    ) {
      cachedWorkoutsByUser[user] = parsed;
      return parsed;
    }
  } catch {}

  cachedWorkoutsByUser[user] = undefined;
  return undefined;
}

export function saveCachedWorkouts(
  user: UserProfile,
  workouts: readonly Doc<"workouts">[],
): void {
  const copy = workouts.filter((item) => !isOptimisticWorkoutId(item._id));
  cachedWorkoutsByUser[user] = copy;
  cachedWorkoutsLoaded[user] = true;

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(
        getWorkoutsStorageKey(user),
        JSON.stringify(copy),
      );
    } catch {}
  }
}

function readPreferencesFromStorage(): DevicePreferences {
  if (typeof window === "undefined") {
    return DEFAULT_DEVICE_PREFS;
  }

  let user: UserProfile = DEFAULT_DEVICE_PREFS.user;
  let theme: ThemeMode = DEFAULT_DEVICE_PREFS.theme;

  try {
    const savedUser = window.localStorage.getItem(USER_STORAGE_KEY);
    if (isValidUser(savedUser)) {
      user = savedUser;
    }
    const savedTheme = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (isValidTheme(savedTheme)) {
      theme = savedTheme;
    }
  } catch {}

  if (cachedPrefs && cachedPrefs.user === user && cachedPrefs.theme === theme) {
    return cachedPrefs;
  }

  cachedPrefs = { user, theme };
  return cachedPrefs;
}

function notifyListeners(): void {
  for (const listener of listeners) {
    listener();
  }
}

function handleStorageEvent(event: StorageEvent): void {
  if (
    event.key === null ||
    event.key === USER_STORAGE_KEY ||
    event.key === THEME_STORAGE_KEY
  ) {
    cachedPrefs = null;
    notifyListeners();
  }
  if (event.key === null || event.key.startsWith(WORKOUTS_STORAGE_PREFIX)) {
    cachedWorkoutsLoaded.akash = false;
    cachedWorkoutsLoaded.achini = false;
    cachedWorkoutsByUser.akash = undefined;
    cachedWorkoutsByUser.achini = undefined;
  }
}

export function loadDevicePreferences(): DevicePreferences {
  return readPreferencesFromStorage();
}

export function saveDevicePreferences(prefs: DevicePreferences): void {
  cachedPrefs = { user: prefs.user, theme: prefs.theme };

  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(USER_STORAGE_KEY, prefs.user);
      window.localStorage.setItem(THEME_STORAGE_KEY, prefs.theme);
    } catch {}
  }

  notifyListeners();
}

export function subscribeDevicePreferences(listener: () => void): () => void {
  listeners.add(listener);

  if (typeof window !== "undefined" && !isListeningToStorage) {
    window.addEventListener("storage", handleStorageEvent);
    isListeningToStorage = true;
  }

  return () => {
    listeners.delete(listener);
    if (
      typeof window !== "undefined" &&
      isListeningToStorage &&
      listeners.size === 0
    ) {
      window.removeEventListener("storage", handleStorageEvent);
      isListeningToStorage = false;
    }
  };
}

export function getDevicePreferencesSnapshot(): DevicePreferences {
  return readPreferencesFromStorage();
}

export function getServerDevicePreferencesSnapshot(): DevicePreferences | null {
  return null;
}
