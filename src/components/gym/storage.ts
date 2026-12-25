import type { ThemeMode, UserProfile } from "./constants";

export interface DevicePreferences {
  user: UserProfile;
  theme: ThemeMode;
}

export const USER_STORAGE_KEY = "gym:user";
export const THEME_STORAGE_KEY = "gym:theme";

const DEFAULT_DEVICE_PREFS: DevicePreferences = {
  user: "akash",
  theme: "dark",
};

const listeners = new Set<() => void>();
let cachedPrefs: DevicePreferences | null = null;
let isListeningToStorage = false;

function isValidUser(value: string | null): value is UserProfile {
  return value === "akash" || value === "achini";
}

function isValidTheme(value: string | null): value is ThemeMode {
  return value === "dark" || value === "light";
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
