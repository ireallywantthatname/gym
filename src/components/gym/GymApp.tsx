"use client";

import { useQuery } from "convex/react";
import { useQueryStates } from "nuqs";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  type DayOfWeek,
  getCurrentWorkoutDay,
  getTodayDateKey,
  getWeekStartKey,
  type ThemeMode,
  type UserProfile,
} from "@/components/gym/constants";
import { DayPivotScreen } from "@/components/gym/DayPivotScreen";
import {
  loadDevicePreferences,
  saveDevicePreferences,
} from "@/components/gym/db";
import { MetroProgressBar } from "@/components/gym/MetroProgressBar";
import { PivotHubScreen } from "@/components/gym/PivotHubScreen";
import {
  type ExerciseSlot,
  gymSearchParams,
  type HubPivot,
} from "@/components/gym/searchParams";
import { api } from "../../../convex/_generated/api";

type TurnstileTransition =
  | "idle"
  | "forward-in"
  | "forward-out"
  | "back-in"
  | "back-out";

function applyThemeColorMeta(theme: ThemeMode) {
  const color = theme === "dark" ? "#000000" : "#ffffff";
  const existing = document.querySelector('meta[name="theme-color"]');
  if (existing) {
    existing.setAttribute("content", color);
  }
}

export function GymApp() {
  const [nav, setNav] = useQueryStates(gymSearchParams);
  const [devicePrefs, setDevicePrefs] = useState<{
    user: UserProfile;
    theme: ThemeMode;
  }>({
    user: "akash",
    theme: "dark",
  });
  const [todayKey, setTodayKey] = useState("");
  const [transition, setTransition] = useState<TurnstileTransition>("idle");

  const activeUser: UserProfile = nav.user ?? devicePrefs.user;
  const workouts = useQuery(api.workouts.listByUser, { user: activeUser });
  const weekStartKey = todayKey ? getWeekStartKey(todayKey) : "";
  const currentWorkoutDay = getCurrentWorkoutDay(workouts, weekStartKey);
  const resolvedDay: DayOfWeek = nav.day ?? currentWorkoutDay;
  const isDayView = nav.view === "day";
  const activePivot: HubPivot = nav.view === "day" ? "today" : nav.view;
  const viewDepth = isDayView ? 1 : 0;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushedDepthRef = useRef(0);
  const prevDepthRef = useRef(viewDepth);
  const pendingInRef = useRef<"forward-in" | "back-in" | null>(null);
  const urlUserRef = useRef<UserProfile | null>(nav.user);
  urlUserRef.current = nav.user;
  const setNavRef = useRef(setNav);
  setNavRef.current = setNav;

  useEffect(() => {
    let active = true;
    void loadDevicePreferences().then((prefs) => {
      if (!active) return;
      setDevicePrefs({ user: prefs.user, theme: prefs.theme });
      document.documentElement.setAttribute("data-theme", prefs.theme);
      applyThemeColorMeta(prefs.theme);
      if (urlUserRef.current === null) {
        void setNavRef.current({ user: prefs.user }, { history: "replace" });
      }
    });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    document.documentElement.setAttribute("data-user", activeUser);
  }, [activeUser]);

  useEffect(() => {
    let midnightTimer: ReturnType<typeof setTimeout> | null = null;

    const refreshToday = () => {
      setTodayKey(getTodayDateKey());
    };

    const scheduleMidnightRefresh = () => {
      if (midnightTimer) {
        clearTimeout(midnightTimer);
      }
      const now = new Date();
      const nextMidnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
        0,
        0,
        1,
      );
      const delayMs = Math.max(1000, nextMidnight.getTime() - now.getTime());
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
    const nextTheme: ThemeMode =
      devicePrefs.theme === "dark" ? "light" : "dark";
    setDevicePrefs((prev) => ({ ...prev, theme: nextTheme }));
    document.documentElement.setAttribute("data-theme", nextTheme);
    applyThemeColorMeta(nextTheme);
    void saveDevicePreferences({ user: activeUser, theme: nextTheme });
  };

  const handleSwitchUser = () => {
    const nextUser: UserProfile = activeUser === "akash" ? "achini" : "akash";
    setDevicePrefs((prev) => ({ ...prev, user: nextUser }));
    void setNav({ user: nextUser, exercise: null }, { history: "replace" });
    void saveDevicePreferences({ user: nextUser, theme: devicePrefs.theme });
  };

  return (
    <>
      <MetroProgressBar active={workouts === undefined} />
      <main
        data-transition={transition === "idle" ? undefined : transition}
        className="metro-stage mx-auto flex h-dvh w-full max-w-[430px] flex-col overflow-hidden bg-[var(--metro-bg)] text-[var(--metro-fg)]"
      >
        {isDayView ? (
          <DayPivotScreen
            user={activeUser}
            theme={devicePrefs.theme}
            day={resolvedDay}
            todayKey={todayKey}
            weekStartKey={weekStartKey}
            workouts={workouts}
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
            theme={devicePrefs.theme}
            activePivot={activePivot}
            currentDay={currentWorkoutDay}
            editDay={resolvedDay}
            todayKey={todayKey}
            weekStartKey={weekStartKey}
            workouts={workouts}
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
