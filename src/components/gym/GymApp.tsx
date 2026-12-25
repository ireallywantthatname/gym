"use client";

import { useQuery } from "convex/react";
import { useQueryStates } from "nuqs";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  type DayOfWeek,
  deriveWorkoutCycleState,
  getMsUntilNextSriLankaMidnight,
  getTodayDateKey,
  type ThemeMode,
  type UserProfile,
} from "@/components/gym/constants";
import { DayPivotScreen } from "@/components/gym/DayPivotScreen";
import { MetroProgressBar } from "@/components/gym/MetroProgressBar";
import { PivotHubScreen } from "@/components/gym/PivotHubScreen";
import { gymSearchParams, type HubPivot } from "@/components/gym/searchParams";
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

type NavigationDirection = "forward" | "back";

interface ViewTransitionLike {
  finished: Promise<void>;
}

type StartViewTransitionFn = (
  callback: () => void | Promise<void>,
) => ViewTransitionLike;

function prefersReducedMotion(): boolean {
  return (
    typeof window !== "undefined" &&
    window.matchMedia("(prefers-reduced-motion: reduce)").matches
  );
}

function getStartViewTransition(): StartViewTransitionFn | null {
  if (typeof document === "undefined") {
    return null;
  }
  const docWithTransition = document as Document & {
    startViewTransition?: StartViewTransitionFn;
  };
  return typeof docWithTransition.startViewTransition === "function"
    ? docWithTransition.startViewTransition.bind(document)
    : null;
}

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
  const isLoading = workouts === undefined;
  const isLiveConnected = liveWorkouts !== undefined;
  const resolvedTodayKey = todayKey || (isHydrated ? getTodayDateKey() : "");
  const { workoutsByDay, cycleRolledOver, currentWorkoutDay } = useMemo(
    () => deriveWorkoutCycleState(workouts, resolvedTodayKey),
    [workouts, resolvedTodayKey],
  );
  const resolvedDay: DayOfWeek = nav.day ?? currentWorkoutDay;
  const isDayView = nav.view === "day";
  const activePivot: HubPivot = nav.view === "day" ? "today" : nav.view;
  const viewDepth = isDayView ? 1 : 0;

  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const viewTransitionResolveRef = useRef<(() => void) | null>(null);
  const viewTransitionTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );
  const viewTransitionSeqRef = useRef(0);
  const suppressEnterAnimationRef = useRef(false);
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
      if (viewTransitionTimeoutRef.current) {
        clearTimeout(viewTransitionTimeoutRef.current);
      }
      if (viewTransitionResolveRef.current) {
        viewTransitionResolveRef.current();
        viewTransitionResolveRef.current = null;
      }
      delete document.documentElement.dataset.navDirection;
    };
  }, []);

  useEffect(() => {
    if (transition !== "forward-in" && transition !== "back-in") {
      return;
    }
    const idleTimer = setTimeout(() => {
      setTransition("idle");
    }, 480);
    return () => {
      clearTimeout(idleTimer);
    };
  }, [transition]);

  useLayoutEffect(() => {
    const prevDepth = prevDepthRef.current;
    if (prevDepth === viewDepth) {
      return;
    }
    prevDepthRef.current = viewDepth;

    const wasProgrammatic =
      viewTransitionResolveRef.current !== null ||
      suppressEnterAnimationRef.current ||
      pendingInRef.current !== null;

    if (!wasProgrammatic) {
      if (viewDepth < prevDepth) {
        pushedDepthRef.current = Math.max(0, pushedDepthRef.current - 1);
      } else {
        pushedDepthRef.current += 1;
      }
    }

    if (viewTransitionResolveRef.current) {
      suppressEnterAnimationRef.current = false;
      pendingInRef.current = null;
      setTransition("idle");
      viewTransitionResolveRef.current();
      return;
    }

    if (suppressEnterAnimationRef.current || prefersReducedMotion()) {
      suppressEnterAnimationRef.current = false;
      pendingInRef.current = null;
      setTransition("idle");
      return;
    }

    if (pendingInRef.current) {
      const nextIn = pendingInRef.current;
      pendingInRef.current = null;
      setTransition(nextIn);
      return;
    }

    setTransition(viewDepth < prevDepth ? "back-in" : "forward-in");
  }, [viewDepth]);

  const runNavigation = (
    direction: NavigationDirection,
    performNavigation: () => void,
  ) => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (viewTransitionTimeoutRef.current) {
      clearTimeout(viewTransitionTimeoutRef.current);
      viewTransitionTimeoutRef.current = null;
    }
    if (viewTransitionResolveRef.current) {
      viewTransitionResolveRef.current();
      viewTransitionResolveRef.current = null;
    }

    if (prefersReducedMotion()) {
      suppressEnterAnimationRef.current = true;
      setTransition("idle");
      performNavigation();
      return;
    }

    const startViewTransition = getStartViewTransition();
    if (startViewTransition) {
      suppressEnterAnimationRef.current = true;
      setTransition("idle");
      const seq = ++viewTransitionSeqRef.current;
      document.documentElement.dataset.navDirection = direction;

      try {
        const vt = startViewTransition(
          () =>
            new Promise<void>((resolve) => {
              const finishUpdate = () => {
                if (viewTransitionTimeoutRef.current) {
                  clearTimeout(viewTransitionTimeoutRef.current);
                  viewTransitionTimeoutRef.current = null;
                }
                if (viewTransitionResolveRef.current === finishUpdate) {
                  viewTransitionResolveRef.current = null;
                }
                resolve();
              };
              viewTransitionResolveRef.current = finishUpdate;
              viewTransitionTimeoutRef.current = setTimeout(() => {
                suppressEnterAnimationRef.current = false;
                finishUpdate();
              }, 250);
              performNavigation();
            }),
        );
        void vt.finished
          .catch(() => {})
          .finally(() => {
            if (viewTransitionSeqRef.current === seq) {
              delete document.documentElement.dataset.navDirection;
            }
          });
      } catch {
        if (viewTransitionSeqRef.current === seq) {
          delete document.documentElement.dataset.navDirection;
        }
        suppressEnterAnimationRef.current = false;
        performNavigation();
      }
      return;
    }

    setTransition(direction === "forward" ? "forward-out" : "back-out");
    timerRef.current = setTimeout(() => {
      timerRef.current = null;
      pendingInRef.current = direction === "forward" ? "forward-in" : "back-in";
      performNavigation();
    }, 80);
  };

  const navigateToDay = (nextDay: DayOfWeek) => {
    runNavigation("forward", () => {
      pushedDepthRef.current += 1;
      void setNav(
        {
          view: "day",
          day: nextDay,
        },
        { history: "push" },
      );
    });
  };

  const navigateBack = () => {
    runNavigation("back", () => {
      if (pushedDepthRef.current > 0) {
        pushedDepthRef.current -= 1;
        window.history.back();
        return;
      }
      void setNav(
        {
          view: "week",
          day: null,
        },
        { history: "replace" },
      );
    });
  };

  const navigateToScheduleDay = (targetDay: DayOfWeek) => {
    if (isDayView) {
      runNavigation("back", () => {
        pushedDepthRef.current = Math.max(0, pushedDepthRef.current - 1);
        void setNav(
          {
            view: "schedule",
            day: targetDay,
          },
          { history: "replace" },
        );
      });
      return;
    }

    void setNav(
      {
        view: "schedule",
        day: targetDay,
      },
      { history: "replace" },
    );
  };

  const handleChangePivot = (nextPivot: HubPivot) => {
    void setNav(
      {
        view: nextPivot,
      },
      { history: "replace" },
    );
  };

  const handleChangeDay = (nextDay: DayOfWeek) => {
    void setNav({ day: nextDay }, { history: "replace" });
  };

  const handleToggleTheme = () => {
    const nextTheme: ThemeMode = theme === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", nextTheme);
    applyThemeColorMeta(nextTheme);
    saveDevicePreferences({ user: activeUser, theme: nextTheme });
  };

  const handleSwitchUser = () => {
    const nextUser: UserProfile = activeUser === "akash" ? "achini" : "akash";
    void setNav({ user: nextUser }, { history: "replace" });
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
            workoutsByDay={workoutsByDay}
            isLoading={isLoading}
            isSynced={isLiveConnected}
            onChangeDay={handleChangeDay}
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
            workoutsByDay={workoutsByDay}
            isLoading={isLoading}
            isSynced={isLiveConnected}
            onChangePivot={handleChangePivot}
            onSelectDay={navigateToDay}
            onChangeEditDay={handleChangeDay}
            onEditSpecificDay={navigateToScheduleDay}
            onToggleTheme={handleToggleTheme}
            onSwitchUser={handleSwitchUser}
          />
        )}
      </main>
    </>
  );
}
