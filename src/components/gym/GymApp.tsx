"use client";

import { useQuery } from "convex/react";
import { useQueryStates } from "nuqs";
import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type DayOfWeek,
  getCurrentWorkoutDay,
  getMsUntilNextSriLankaMidnight,
  getTodayDateKey,
  hasCycleRolledOver,
  type ThemeMode,
  type UserProfile,
} from "@/components/gym/constants";
import { DayPivotScreen } from "@/components/gym/DayPivotScreen";
import { MetroProgressBar } from "@/components/gym/MetroProgressBar";
import { PivotHubScreen } from "@/components/gym/PivotHubScreen";
import {
  type ExerciseSlot,
  gymSearchParams,
  type HubPivot,
} from "@/components/gym/searchParams";
import {
  getDevicePreferencesSnapshot,
  getServerDevicePreferencesSnapshot,
  loadCachedWorkouts,
  saveCachedWorkouts,
  saveDevicePreferences,
  subscribeDevicePreferences,
} from "@/components/gym/storage";
import { api } from "../../../convex/_generated/api";

type TurnstileTransition =
  "idle" | "forward-in" | "forward-out" | "back-in" | "back-out";

function applyThemeColorMeta(theme: ThemeMode) {
  const color = theme === "dark" ? "#000000" : "#ffffff";
  const existing = document.querySelector('meta[name="theme-color"]');
  if (existing) {
    existing.setAttribute("content", color);
  }
}

export function GymApp() {
  const [nav, setNav] = useQueryStates(gymSearchParams);
  const storedPrefs = useSyncExternalStore(
    subscribeDevicePreferences,
    getDevicePreferencesSnapshot,
    getServerDevicePreferencesSnapshot,
  );
  const [todayKey, setTodayKey] = useState("");
  const [transition, setTransition] = useState<TurnstileTransition>("idle");

  const isHydrated = storedPrefs !== null;
  const theme: ThemeMode = storedPrefs?.theme ?? "dark";
  const activeUser: UserProfile = nav.user ?? storedPrefs?.user ?? "akash";
  const queryUser: UserProfile | null = nav.user ?? storedPrefs?.user ?? null;
  const liveWorkouts = useQuery(
    api.workouts.listByUser,
    queryUser ? { user: queryUser } : "skip",
  );
  const cachedWorkouts = isHydrated
    ? loadCachedWorkouts(activeUser)
    : undefined;
  const workouts = liveWorkouts ?? cachedWorkouts;
  const isLiveConnected = liveWorkouts !== undefined;
  const resolvedTodayKey = todayKey || (isHydrated ? getTodayDateKey() : "");
  const cycleRolledOver = hasCycleRolledOver(workouts, resolvedTodayKey);
  const currentWorkoutDay = getCurrentWorkoutDay(workouts, resolvedTodayKey);
  const resolvedDay: DayOfWeek = nav.day ?? currentWorkoutDay;
  const isDayView = nav.view === "day";
  const activePivot: HubPivot = nav.view === "day" ? "today" : nav.view;
  const viewDepth = isDayView ? 1 : 0;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushedDepthRef = useRef(0);
  const prevDepthRef = useRef(viewDepth);
  const pendingInRef = useRef<"forward-in" | "back-in" | null>(null);
  const hasSyncedUrlUserRef = useRef(false);
  const urlUserRef = useRef<UserProfile | null>(nav.user);
  urlUserRef.current = nav.user;
  const setNavRef = useRef(setNav);
  setNavRef.current = setNav;

  useLayoutEffect(() => {
    if (!storedPrefs) {
      return;
    }
    document.documentElement.setAttribute("data-theme", storedPrefs.theme);
    applyThemeColorMeta(storedPrefs.theme);
    document.documentElement.setAttribute("data-user", activeUser);
  }, [storedPrefs, activeUser]);

  useEffect(() => {
    if (!storedPrefs || hasSyncedUrlUserRef.current) {
      return;
    }
    hasSyncedUrlUserRef.current = true;
    if (urlUserRef.current === null) {
      void setNavRef.current(
        { user: storedPrefs.user },
        { history: "replace" },
      );
    }
  }, [storedPrefs]);

  useEffect(() => {
    if (queryUser && liveWorkouts !== undefined) {
      saveCachedWorkouts(queryUser, liveWorkouts);
    }
  }, [queryUser, liveWorkouts]);

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;

    const refreshToday = () => {
      setTodayKey(getTodayDateKey());
    };

    const scheduleMidnightRefresh = () => {
      if (midnightTimer) {
        clearTimeout(midnightTimer);
      }
      const delayMs = getMsUntilNextSriLankaMidnight();
      midnightTimer = setTimeout(() => {
        refreshToday();
        scheduleMidnightRefresh();
      }, delayMs);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        refreshToday();
        scheduleMidnightRefresh();
      }
    };

    const handleFocus = () => {
      refreshToday();
      scheduleMidnightRefresh();
    };

    refreshToday();
    scheduleMidnightRefresh();
    window.addEventListener("focus", handleFocus);
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      if (midnightTimer) {
        clearTimeout(midnightTimer);
      }
      window.removeEventListener("focus", handleFocus);
      document.removeEventListener("visibilitychange", handleVisibilityChange);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, []);

  useLayoutEffect(() => {
    const prevDepth = prevDepthRef.current;
    if (prevDepth === viewDepth) {
      return;
    }
    prevDepthRef.current = viewDepth;

    if (pendingInRef.current) {
      const nextIn = pendingInRef.current;
      pendingInRef.current = null;
      setTransition(nextIn);
      return;
    }

    if (viewDepth < prevDepth) {
      pushedDepthRef.current = Math.max(0, pushedDepthRef.current - 1);
      setTransition("back-in");
    } else {
      pushedDepthRef.current += 1;
      setTransition("forward-in");
    }
  }, [viewDepth]);

  const navigateToDay = (nextDay: DayOfWeek) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    setTransition("forward-out");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      pushedDepthRef.current += 1;
      pendingInRef.current = "forward-in";
      void setNav(
        {
          view: "day",
          day: nextDay,
          exercise: null,
        },
        { history: "push" },
      );
    }, 140);
  };

  const navigateBack = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
    }
    setTransition("back-out");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      pendingInRef.current = "back-in";
      if (pushedDepthRef.current > 0) {
        pushedDepthRef.current -= 1;
        window.history.back();
        return;
      }
      void setNav(
        {
          view: "week",
          day: null,
          exercise: null,
        },
        { history: "replace" },
      );
    }, 140);
  };

  const navigateToScheduleDay = (targetDay: DayOfWeek) => {
    if (isDayView) {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      setTransition("back-out");
      timerRef.current = setTimeout(() => {
        timerRef.current = null;
        pendingInRef.current = "back-in";
        pushedDepthRef.current = Math.max(0, pushedDepthRef.current - 1);
        void setNav(
          {
            view: "schedule",
            day: targetDay,
            exercise: null,
          },
          { history: "replace" },
        );
      }, 140);
      return;
    }

    void setNav(
      {
        view: "schedule",
        day: targetDay,
        exercise: null,
      },
      { history: "replace" },
    );
  };

  const handleChangePivot = (nextPivot: HubPivot) => {
    void setNav(
      {
        view: nextPivot,
        exercise: nextPivot === "today" ? nav.exercise : null,
      },
      { history: "replace" },
    );
  };

  const handleChangeDay = (nextDay: DayOfWeek) => {
    void setNav({ day: nextDay, exercise: null }, { history: "replace" });
  };

  const handleChangeExercise = (nextExercise: ExerciseSlot | null) => {
    void setNav({ exercise: nextExercise }, { history: "replace" });
  };

  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nextTheme);
    applyThemeColorMeta(nextTheme);
    saveDevicePreferences({ user: activeUser, theme: nextTheme });
  };

  const handleSwitchUser = () => {
    const nextUser: UserProfile = activeUser === "akash" ? "achini" : "akash";
    void setNav({ user: nextUser, exercise: null }, { history: "replace" });
    saveDevicePreferences({ user: nextUser, theme });
  };

  return (
    <>
      <MetroProgressBar active={liveWorkouts === undefined} />
      <main
        data-transition={transition === "idle" ? undefined : transition}
        className="metro-stage mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-[var(--metro-bg)] text-[var(--metro-fg)]"
      >
        {isDayView ? (
          <DayPivotScreen
            user={activeUser}
            theme={theme}
            day={resolvedDay}
            todayKey={resolvedTodayKey}
            cycleRolledOver={cycleRolledOver}
            workouts={workouts}
            isSynced={isLiveConnected}
            expandedExercise={nav.exercise}
            onChangeDay={handleChangeDay}
            onChangeExercise={handleChangeExercise}
            onEditDay={navigateToScheduleDay}
            onToggleTheme={handleToggleTheme}
            onSwitchUser={handleSwitchUser}
            onBack={navigateBack}
          />
        ) : (
          <PivotHubScreen
            user={activeUser}
            theme={theme}
            activePivot={activePivot}
            currentDay={currentWorkoutDay}
            editDay={resolvedDay}
            todayKey={resolvedTodayKey}
            cycleRolledOver={cycleRolledOver}
            workouts={workouts}
            isSynced={isLiveConnected}
            expandedExercise={nav.exercise}
            onChangePivot={handleChangePivot}
            onSelectDay={navigateToDay}
            onChangeEditDay={handleChangeDay}
            onEditSpecificDay={navigateToScheduleDay}
            onChangeExercise={handleChangeExercise}
            onToggleTheme={handleToggleTheme}
            onSwitchUser={handleSwitchUser}
          />
        )}
      </main>
    </>
  );
}
