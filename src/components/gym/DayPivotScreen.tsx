"use client";

import { useEffect, useRef } from "react";
import type { Doc } from "../../../convex/_generated/dataModel";
import {
  DAY_MAP,
  DAYS,
  type DayOfWeek,
  type ThemeMode,
  type UserProfile,
} from "./constants";
import {
  type AppBarButtonItem,
  type AppBarMenuItem,
  EditIcon,
  MetroAppBar,
} from "./MetroAppBar";
import { MetroPivotHeader, type PivotHeaderItem } from "./MetroPivotHeader";
import { WorkoutChecklist } from "./WorkoutChecklist";

interface DayPivotScreenProps {
  user: UserProfile;
  theme: ThemeMode;
  day: DayOfWeek;
  todayKey: string;
  cycleRolledOver: boolean;
  workouts: Doc<"workouts">[] | undefined;
  isSynced: boolean;
  onChangeDay: (day: DayOfWeek) => void;
  onEditDay: (day: DayOfWeek) => void;
  onToggleTheme: () => void;
  onSwitchUser: () => void;
  onBack: () => void;
}

const DAY_PIVOT_ITEMS: readonly PivotHeaderItem<DayOfWeek>[] = DAYS.map(
  (item) => ({
    id: item.id,
    label: item.label,
  }),
);

function resolveContainerWidth(
  container: HTMLDivElement,
  widthRef: { current: number },
): number {
  if (widthRef.current > 0) {
    return widthRef.current;
  }
  const width = container.clientWidth;
  widthRef.current = width;
  return width;
}

export function DayPivotScreen({
  user,
  theme,
  day,
  todayKey,
  cycleRolledOver,
  workouts,
  isSynced,
  onChangeDay,
  onEditDay,
  onToggleTheme,
  onSwitchUser,
  onBack,
}: DayPivotScreenProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const containerWidthRef = useRef(0);
  const initializedRef = useRef(false);
  const lastReportedDayRef = useRef<DayOfWeek>(day);
  const onChangeDayRef = useRef(onChangeDay);
  onChangeDayRef.current = onChangeDay;
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const nextUser: UserProfile = user === "akash" ? "achini" : "akash";
  const isLoading = workouts === undefined;
  const activeIndex = Math.max(
    0,
    DAYS.findIndex((item) => item.id === day),
  );

  const clearProgrammaticTarget = () => {
    programmaticTargetRef.current = null;
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
  };

  useEffect(() => {
    const container = trackRef.current;
    if (!container) {
      return;
    }

    containerWidthRef.current = container.clientWidth;

    if (typeof ResizeObserver === "undefined") {
      return;
    }

    const observer = new ResizeObserver((entries) => {
      const entry = entries[0];
      containerWidthRef.current = entry
        ? entry.contentRect.width
        : container.clientWidth;
    });

    observer.observe(container);

    return () => {
      observer.disconnect();
    };
  }, []);

  useEffect(() => {
    const container = trackRef.current;
    if (!container) {
      return;
    }
    const index = DAYS.findIndex((d) => d.id === day);
    if (index < 0) {
      return;
    }
    const width = resolveContainerWidth(container, containerWidthRef);

    if (!initializedRef.current) {
      container.scrollLeft = index * width;
      initializedRef.current = true;
      lastReportedDayRef.current = day;
      return;
    }

    if (day !== lastReportedDayRef.current) {
      lastReportedDayRef.current = day;
      programmaticTargetRef.current = index;
      if (programmaticTimerRef.current) {
        clearTimeout(programmaticTimerRef.current);
      }
      programmaticTimerRef.current = setTimeout(() => {
        programmaticTargetRef.current = null;
        programmaticTimerRef.current = null;
      }, 420);
      container.scrollTo({
        left: index * width,
        behavior: "smooth",
      });
    }
  }, [day]);

  useEffect(() => {
    const container = trackRef.current;
    if (!container) {
      return;
    }

    const syncScrollPosition = (isFinal: boolean) => {
      const width = containerWidthRef.current;
      if (width <= 0) {
        return;
      }
      const index = Math.round(container.scrollLeft / width);
      const clampedIndex = Math.max(0, Math.min(DAYS.length - 1, index));
      if (programmaticTargetRef.current !== null) {
        const matchedTarget = clampedIndex === programmaticTargetRef.current;
        if (matchedTarget || isFinal) {
          programmaticTargetRef.current = null;
          if (programmaticTimerRef.current) {
            clearTimeout(programmaticTimerRef.current);
            programmaticTimerRef.current = null;
          }
        }
        if (matchedTarget || !isFinal) {
          return;
        }
      }
      const nextDay = DAYS[clampedIndex]?.id;
      if (nextDay && nextDay !== lastReportedDayRef.current) {
        lastReportedDayRef.current = nextDay;
        onChangeDayRef.current(nextDay);
      }
    };

    if ("onscrollend" in window) {
      const handleScrollEnd = () => {
        syncScrollPosition(true);
      };
      container.addEventListener("scrollend", handleScrollEnd, {
        passive: true,
      });
      return () => {
        container.removeEventListener("scrollend", handleScrollEnd);
      };
    }

    let scrollRafId: number | null = null;
    let scrollDebounceTimer: ReturnType<typeof setTimeout> | null = null;

    const handleScroll = () => {
      if (scrollDebounceTimer) {
        clearTimeout(scrollDebounceTimer);
      }
      scrollDebounceTimer = setTimeout(() => {
        scrollDebounceTimer = null;
        if (scrollRafId !== null) {
          cancelAnimationFrame(scrollRafId);
        }
        scrollRafId = requestAnimationFrame(() => {
          scrollRafId = null;
          syncScrollPosition(true);
        });
      }, 80);
    };

    container.addEventListener("scroll", handleScroll, { passive: true });

    return () => {
      container.removeEventListener("scroll", handleScroll);
      if (scrollDebounceTimer) {
        clearTimeout(scrollDebounceTimer);
      }
      if (scrollRafId !== null) {
        cancelAnimationFrame(scrollRafId);
      }
    };
  }, []);

  useEffect(() => {
    return () => {
      if (programmaticTimerRef.current) {
        clearTimeout(programmaticTimerRef.current);
      }
    };
  }, []);

  const handleSelectDay = (nextDay: DayOfWeek) => {
    const container = trackRef.current;
    const index = DAYS.findIndex((d) => d.id === nextDay);
    if (index < 0) {
      return;
    }
    lastReportedDayRef.current = nextDay;
    if (nextDay !== day) {
      onChangeDay(nextDay);
    }
    if (container) {
      const width = resolveContainerWidth(container, containerWidthRef);
      programmaticTargetRef.current = index;
      if (programmaticTimerRef.current) {
        clearTimeout(programmaticTimerRef.current);
      }
      programmaticTimerRef.current = setTimeout(() => {
        programmaticTargetRef.current = null;
        programmaticTimerRef.current = null;
      }, 420);
      container.scrollTo({
        left: index * width,
        behavior: "smooth",
      });
    }
  };

  const appBarButtons: AppBarButtonItem[] = [
    {
      id: "edit",
      label: "edit",
      icon: <EditIcon />,
      onClick: () => onEditDay(day),
    },
  ];

  const appBarMenuItems: AppBarMenuItem[] = [
    {
      id: "edit-day",
      label: `edit ${DAY_MAP[day].label}`,
      onClick: () => onEditDay(day),
    },
    {
      id: "switch-user",
      label: `switch to ${nextUser}`,
      onClick: onSwitchUser,
    },
    {
      id: "toggle-theme",
      label: theme === "dark" ? "light theme" : "dark theme",
      onClick: onToggleTheme,
    },
    {
      id: "back-hub",
      label: "back to gym",
      onClick: onBack,
    },
  ];

  return (
    <section
      aria-label={`${DAY_MAP[day].label} workouts`}
      className="flex h-dvh w-full flex-col overflow-hidden"
    >
      <MetroPivotHeader
        items={DAY_PIVOT_ITEMS}
        activeId={day}
        onSelect={handleSelectDay}
      />

      <div
        ref={trackRef}
        onPointerDown={clearProgrammaticTarget}
        onTouchStart={clearProgrammaticTarget}
        className="no-scrollbar flex flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
      >
        {DAYS.map((item, idx) => {
          const shouldMountPanel = Math.abs(idx - activeIndex) <= 1;
          const dayWorkouts = shouldMountPanel
            ? (workouts ?? []).filter((w) => w.day === item.id)
            : [];
          return (
            <div
              key={item.id}
              role="tabpanel"
              aria-label={`${item.label} workout`}
              className="no-scrollbar h-full w-full shrink-0 snap-center overflow-y-auto"
            >
              {shouldMountPanel && (
                <WorkoutChecklist
                  user={user}
                  day={item.id}
                  todayKey={todayKey}
                  cycleRolledOver={cycleRolledOver}
                  workouts={dayWorkouts}
                  isLoading={isLoading}
                  isSynced={isSynced}
                  onEditDay={onEditDay}
                />
              )}
            </div>
          );
        })}
      </div>

      <MetroAppBar buttons={appBarButtons} menuItems={appBarMenuItems} />
    </section>
  );
}
