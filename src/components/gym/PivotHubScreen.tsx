"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Doc } from "../../../convex/_generated/dataModel";
import type { DayOfWeek, ThemeMode, UserProfile } from "./constants";
import {
  type AppBarButtonItem,
  type AppBarMenuItem,
  CheckIcon,
  EditIcon,
  MetroAppBar,
} from "./MetroAppBar";
import { MetroPivotHeader, type PivotHeaderItem } from "./MetroPivotHeader";
import { ScheduleEditorPanel } from "./ScheduleEditorPanel";
import { HUB_PIVOTS, type HubPivot } from "./searchParams";
import { WeekLiveTiles } from "./WeekLiveTiles";
import { WorkoutChecklist } from "./WorkoutChecklist";

interface PivotHubScreenProps {
  user: UserProfile;
  theme: ThemeMode;
  activePivot: HubPivot;
  currentDay: DayOfWeek;
  editDay: DayOfWeek;
  todayKey: string;
  cycleRolledOver: boolean;
  workouts: Doc<"workouts">[] | undefined;
  isSynced: boolean;
  onChangePivot: (pivot: HubPivot) => void;
  onSelectDay: (day: DayOfWeek) => void;
  onChangeEditDay: (day: DayOfWeek) => void;
  onEditSpecificDay: (day: DayOfWeek) => void;
  onToggleTheme: () => void;
  onSwitchUser: () => void;
}

const PIVOT_ITEMS: readonly PivotHeaderItem<HubPivot>[] = [
  { id: "today", label: "today" },
  { id: "week", label: "week" },
  { id: "schedule", label: "schedule" },
];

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

export function PivotHubScreen({
  user,
  theme,
  activePivot,
  currentDay,
  editDay,
  todayKey,
  cycleRolledOver,
  workouts,
  isSynced,
  onChangePivot,
  onSelectDay,
  onChangeEditDay,
  onEditSpecificDay,
  onToggleTheme,
  onSwitchUser,
}: PivotHubScreenProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const containerWidthRef = useRef(0);
  const initializedRef = useRef(false);
  const lastReportedPivotRef = useRef<HubPivot>(activePivot);
  const onChangePivotRef = useRef(onChangePivot);
  onChangePivotRef.current = onChangePivot;
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const nextUser: UserProfile = user === "akash" ? "achini" : "akash";
  const isLoading = workouts === undefined;

  const todayWorkouts = useMemo(
    () => (workouts ?? []).filter((w) => w.day === currentDay),
    [workouts, currentDay],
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
    const index = HUB_PIVOTS.indexOf(activePivot);
    if (index < 0) {
      return;
    }
    const width = resolveContainerWidth(container, containerWidthRef);

    if (!initializedRef.current) {
      container.scrollLeft = index * width;
      initializedRef.current = true;
      lastReportedPivotRef.current = activePivot;
      return;
    }

    if (activePivot !== lastReportedPivotRef.current) {
      lastReportedPivotRef.current = activePivot;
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
  }, [activePivot]);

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
      const clampedIndex = Math.max(0, Math.min(HUB_PIVOTS.length - 1, index));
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
      const nextPivot = HUB_PIVOTS[clampedIndex];
      if (nextPivot && nextPivot !== lastReportedPivotRef.current) {
        lastReportedPivotRef.current = nextPivot;
        onChangePivotRef.current(nextPivot);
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

  const handleSelectPivot = (nextPivot: HubPivot) => {
    const container = trackRef.current;
    const index = HUB_PIVOTS.indexOf(nextPivot);
    if (index < 0) {
      return;
    }
    lastReportedPivotRef.current = nextPivot;
    if (nextPivot !== activePivot) {
      onChangePivot(nextPivot);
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
    activePivot === "schedule"
      ? {
          id: "done",
          label: "done",
          icon: <CheckIcon />,
          onClick: () => handleSelectPivot("today"),
        }
      : {
          id: "edit",
          label: "edit",
          icon: <EditIcon />,
          onClick: () => onEditSpecificDay(currentDay),
        },
  ];

  const appBarMenuItems: AppBarMenuItem[] = [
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
    ...(activePivot !== "today"
      ? [
          {
            id: "go-today",
            label: "go to today",
            onClick: () => handleSelectPivot("today"),
          },
        ]
      : []),
    ...(activePivot !== "schedule"
      ? [
          {
            id: "open-schedule",
            label: "edit schedule",
            onClick: () => onEditSpecificDay(editDay),
          },
        ]
      : []),
  ];

  return (
    <section
      aria-label="gym hub"
      className="flex h-dvh w-full flex-col overflow-hidden"
    >
      <MetroPivotHeader
        items={PIVOT_ITEMS}
        activeId={activePivot}
        onSelect={handleSelectPivot}
      />

      <div
        ref={trackRef}
        onPointerDown={clearProgrammaticTarget}
        onTouchStart={clearProgrammaticTarget}
        className="no-scrollbar flex flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
      >
        <div
          role="tabpanel"
          aria-label="today workout"
          className="no-scrollbar h-full w-full shrink-0 snap-center overflow-y-auto"
        >
          <WorkoutChecklist
            user={user}
            day={currentDay}
            todayKey={todayKey}
            cycleRolledOver={cycleRolledOver}
            workouts={todayWorkouts}
            isLoading={isLoading}
            isSynced={isSynced}
            onEditDay={onEditSpecificDay}
            showDayTitle
          />
        </div>

        <div
          role="tabpanel"
          aria-label="week schedule"
          className="no-scrollbar h-full w-full shrink-0 snap-center overflow-y-auto"
        >
          <WeekLiveTiles
            user={user}
            currentDay={currentDay}
            todayKey={todayKey}
            cycleRolledOver={cycleRolledOver}
            workouts={workouts}
            isActive={activePivot === "week"}
            onSelectDay={onSelectDay}
          />
        </div>

        <div
          role="tabpanel"
          aria-label="edit schedule"
          className="no-scrollbar h-full w-full shrink-0 snap-center overflow-y-auto"
        >
          <ScheduleEditorPanel
            user={user}
            day={editDay}
            workouts={workouts ?? []}
            isLoading={isLoading}
            onChangeDay={onChangeEditDay}
          />
        </div>
      </div>

      <MetroAppBar buttons={appBarButtons} menuItems={appBarMenuItems} />
    </section>
  );
}
