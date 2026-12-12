"use client";

import { useEffect, useMemo, useRef } from "react";
import type { Doc } from "../../../convex/_generated/dataModel";
import {
  DAY_MAP,
  type DayOfWeek,
  type ThemeMode,
  USER_ACCENTS,
  type UserProfile,
} from "./constants";
import {
  type AppBarButtonItem,
  type AppBarMenuItem,
  CheckIcon,
  EditIcon,
  MetroAppBar,
  ProfileIcon,
  ThemeIcon,
} from "./MetroAppBar";
import { MetroPivotHeader, type PivotHeaderItem } from "./MetroPivotHeader";
import { ScheduleEditorPanel } from "./ScheduleEditorPanel";
import { type ExerciseSlot, HUB_PIVOTS, type HubPivot } from "./searchParams";
import { WeekLiveTiles } from "./WeekLiveTiles";
import { WorkoutChecklist } from "./WorkoutChecklist";

interface PivotHubScreenProps {
  user: UserProfile;
  theme: ThemeMode;
  activePivot: HubPivot;
  currentDay: DayOfWeek;
  editDay: DayOfWeek;
  todayKey: string;
  weekStartKey: string;
  workouts: Doc<"workouts">[] | undefined;
  expandedExercise: ExerciseSlot | null;
  onChangePivot: (pivot: HubPivot) => void;
  onSelectDay: (day: DayOfWeek) => void;
  onChangeEditDay: (day: DayOfWeek) => void;
  onEditSpecificDay: (day: DayOfWeek) => void;
  onChangeExercise: (exercise: ExerciseSlot | null) => void;
  onToggleTheme: () => void;
  onSwitchUser: () => void;
}

const PIVOT_ITEMS: readonly PivotHeaderItem<HubPivot>[] = [
  { id: "today", label: "today" },
  { id: "week", label: "week" },
  { id: "schedule", label: "schedule" },
];

export function PivotHubScreen({
  user,
  theme,
  activePivot,
  currentDay,
  editDay,
  todayKey,
  weekStartKey,
  workouts,
  expandedExercise,
  onChangePivot,
  onSelectDay,
  onChangeEditDay,
  onEditSpecificDay,
  onChangeExercise,
  onToggleTheme,
  onSwitchUser,
}: PivotHubScreenProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);
  const lastReportedPivotRef = useRef<HubPivot>(activePivot);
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

  useEffect(() => {
    const container = trackRef.current;
    if (!container) {
      return;
    }
    const index = HUB_PIVOTS.indexOf(activePivot);
    if (index < 0) {
      return;
    }

    if (!initializedRef.current) {
      container.scrollLeft = index * container.clientWidth;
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
        left: index * container.clientWidth,
        behavior: "smooth",
      });
    }
  }, [activePivot]);

  useEffect(() => {
    return () => {
      if (programmaticTimerRef.current) {
        clearTimeout(programmaticTimerRef.current);
      }
    };
  }, []);

  const clearProgrammaticTarget = () => {
    programmaticTargetRef.current = null;
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
  };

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
      programmaticTargetRef.current = index;
      if (programmaticTimerRef.current) {
        clearTimeout(programmaticTimerRef.current);
      }
      programmaticTimerRef.current = setTimeout(() => {
        programmaticTargetRef.current = null;
        programmaticTimerRef.current = null;
      }, 420);
      container.scrollTo({
        left: index * container.clientWidth,
        behavior: "smooth",
      });
    }
  };

  const handleScroll = () => {
    const container = trackRef.current;
    if (!container || container.clientWidth === 0) {
      return;
    }
    const index = Math.round(container.scrollLeft / container.clientWidth);
    const clampedIndex = Math.max(0, Math.min(HUB_PIVOTS.length - 1, index));
    if (programmaticTargetRef.current !== null) {
      if (clampedIndex === programmaticTargetRef.current) {
        clearProgrammaticTarget();
      }
      return;
    }
    const nextPivot = HUB_PIVOTS[clampedIndex];
    if (nextPivot && nextPivot !== lastReportedPivotRef.current) {
      lastReportedPivotRef.current = nextPivot;
      onChangePivot(nextPivot);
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
          label: "schedule",
          icon: <EditIcon />,
          onClick: () => onEditSpecificDay(currentDay),
        },
    {
      id: "user",
      label: nextUser,
      icon: <ProfileIcon />,
      onClick: onSwitchUser,
    },
    {
      id: "theme",
      label: theme === "dark" ? "light" : "dark",
      icon: <ThemeIcon />,
      onClick: onToggleTheme,
    },
  ];

  const appBarMenuItems: AppBarMenuItem[] = [
    {
      id: "switch-user",
      label: `switch to ${nextUser}`,
      detail: USER_ACCENTS[nextUser].accentName,
      onClick: onSwitchUser,
    },
    {
      id: "toggle-theme",
      label: theme === "dark" ? "light theme" : "dark theme",
      detail: theme === "dark" ? "white" : "black",
      onClick: onToggleTheme,
    },
    ...(activePivot !== "today"
      ? [
          {
            id: "go-today",
            label: "go to today",
            detail: DAY_MAP[currentDay].label,
            onClick: () => handleSelectPivot("today"),
          },
        ]
      : []),
    ...(activePivot !== "schedule"
      ? [
          {
            id: "open-schedule",
            label: "edit schedule",
            detail: DAY_MAP[editDay].shortLabel,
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
        appTitle="gym"
        userLabel={user}
        items={PIVOT_ITEMS}
        activeId={activePivot}
        onSelect={handleSelectPivot}
      />

      <div
        ref={trackRef}
        onScroll={handleScroll}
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
            day={currentDay}
            todayKey={todayKey}
            weekStartKey={weekStartKey}
            workouts={todayWorkouts}
            isLoading={isLoading}
            expandedExercise={activePivot === "today" ? expandedExercise : null}
            onChangeExercise={onChangeExercise}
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
            weekStartKey={weekStartKey}
            workouts={workouts}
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
            onChangeDay={onChangeEditDay}
          />
        </div>
      </div>

      <MetroAppBar buttons={appBarButtons} menuItems={appBarMenuItems} />
    </section>
  );
}
