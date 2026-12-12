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
import { DayWorkoutScreen } from "@/components/gym/DayWorkoutScreen";
import {
  loadDevicePreferences,
  saveDevicePreferences,
} from "@/components/gym/db";
import { EditScheduleCarouselScreen } from "@/components/gym/EditScheduleCarouselScreen";
import { HomeScreen } from "@/components/gym/HomeScreen";
import {
  type ExerciseSlot,
  gymSearchParams,
} from "@/components/gym/searchParams";
import { api } from "../../../convex/_generated/api";

type TurnstileTransition =
  | "forward-in"
  | "forward-out"
  | "back-in"
  | "back-out";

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
  const [transition, setTransition] =
    useState<TurnstileTransition>("forward-in");

  const activeUser: UserProfile = nav.user ?? devicePrefs.user;
  const workouts = useQuery(api.workouts.listByUser, { user: activeUser });
  const weekStartKey = todayKey ? getWeekStartKey(todayKey) : "";
  const currentWorkoutDay = getCurrentWorkoutDay(workouts, weekStartKey);
  const resolvedDay: DayOfWeek = nav.day ?? currentWorkoutDay;
  const screenKey = nav.view === "day" ? `day:${resolvedDay}` : nav.view;
  const viewDepth = nav.view === "home" ? 0 : nav.view === "day" ? 1 : 2;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pushedDepthRef = useRef(0);
  const prevScreenKeyRef = useRef(screenKey);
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
      if (urlUserRef.current === null) {
        void setNavRef.current({ user: prefs.user }, { history: "replace" });
      }
    });
    return () => {
      active = false;
    };
  }, []);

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
    if (prevScreenKeyRef.current === screenKey) {
      return;
    }
    const prevDepth = prevDepthRef.current;
    prevScreenKeyRef.current = screenKey;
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
      if (viewDepth > prevDepth) {
        pushedDepthRef.current += 1;
      }
      setTransition("forward-in");
    }
  }, [screenKey, viewDepth]);

  const navigateForward = (nextView: "day" | "edit", nextDay: DayOfWeek) => {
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
          view: nextView,
          day: nextDay,
          exercise: null,
        },
        { history: "push" },
      );
    }, 150);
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
          view: "home",
          day: null,
          exercise: null,
        },
        { history: "replace" },
      );
    }, 150);
  };

  const handleToggleTheme = () => {
    const nextTheme: ThemeMode =
      devicePrefs.theme === "dark" ? "light" : "dark";
    setDevicePrefs((prev) => ({ ...prev, theme: nextTheme }));
    document.documentElement.setAttribute("data-theme", nextTheme);
    void saveDevicePreferences({ user: devicePrefs.user, theme: nextTheme });
  };

  const handleSwitchUser = () => {
    const nextUser: UserProfile = activeUser === "akash" ? "achini" : "akash";
    setDevicePrefs((prev) => ({ ...prev, user: nextUser }));
    void setNav({ user: nextUser }, { history: "replace" });
    void saveDevicePreferences({ user: nextUser, theme: devicePrefs.theme });
  };

  const handleChangeEditDay = (nextDay: DayOfWeek) => {
    void setNav({ day: nextDay }, { history: "replace" });
  };

  const handleChangeExercise = (nextExercise: ExerciseSlot | null) => {
    void setNav({ exercise: nextExercise }, { history: "replace" });
  };

  return (
    <main
      data-transition={transition}
      className="metro-stage min-h-dvh w-full bg-[var(--metro-bg)] text-[var(--metro-fg)]"
    >
      {nav.view === "home" && (
        <HomeScreen
          user={activeUser}
          currentDay={currentWorkoutDay}
          workouts={workouts}
          onSelectDay={(day) => navigateForward("day", day)}
          onOpenScheduleEditor={() =>
            navigateForward("edit", currentWorkoutDay)
          }
          onToggleTheme={handleToggleTheme}
          onSwitchUser={handleSwitchUser}
        />
      )}

      {nav.view === "day" && (
        <DayWorkoutScreen
          user={activeUser}
          day={resolvedDay}
          todayKey={todayKey}
          weekStartKey={weekStartKey}
          workouts={workouts}
          exercise={nav.exercise}
          onChangeExercise={handleChangeExercise}
          onEditDay={() => navigateForward("edit", resolvedDay)}
          onBack={navigateBack}
        />
      )}

      {nav.view === "edit" && (
        <EditScheduleCarouselScreen
          user={activeUser}
          day={resolvedDay}
          workouts={workouts}
          onChangeDay={handleChangeEditDay}
          onBack={navigateBack}
        />
      )}
    </main>
  );
}
