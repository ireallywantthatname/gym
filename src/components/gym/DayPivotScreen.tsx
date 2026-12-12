"use client";

import { useEffect, useRef } from "react";
import type { Doc } from "../../../convex/_generated/dataModel";
import {
  DAY_MAP,
  DAYS,
  type DayOfWeek,
  type ThemeMode,
  USER_ACCENTS,
  type UserProfile,
} from "./constants";
import {
  type AppBarButtonItem,
  type AppBarMenuItem,
  BackIcon,
  EditIcon,
  MetroAppBar,
} from "./MetroAppBar";
import { MetroPivotHeader, type PivotHeaderItem } from "./MetroPivotHeader";
import type { ExerciseSlot } from "./searchParams";
import { WorkoutChecklist } from "./WorkoutChecklist";

interface DayPivotScreenProps {
  user: UserProfile;
  theme: ThemeMode;
  day: DayOfWeek;
  todayKey: string;
  weekStartKey: string;
  workouts: Doc<"workouts">[] | undefined;
  expandedExercise: ExerciseSlot | null;
  onChangeDay: (day: DayOfWeek) => void;
  onChangeExercise: (exercise: ExerciseSlot | null) => void;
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

export function DayPivotScreen({
  user,
  theme,
  day,
  todayKey,
  weekStartKey,
  workouts,
  expandedExercise,
  onChangeDay,
  onChangeExercise,
  onEditDay,
  onToggleTheme,
  onSwitchUser,
  onBack,
}: DayPivotScreenProps) {
  const trackRef = useRef<HTMLDivElement | null>(null);
  const initializedRef = useRef(false);
  const lastReportedDayRef = useRef<DayOfWeek>(day);
  const programmaticTargetRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  const nextUser: UserProfile = user === "akash" ? "achini" : "akash";
  const isLoading = workouts === undefined;

  useEffect(() => {
    const container = trackRef.current;
    if (!container) {
      return;
    }
    const index = DAYS.findIndex((d) => d.id === day);
    if (index < 0) {
      return;
    }

    if (!initializedRef.current) {
      container.scrollLeft = index * container.clientWidth;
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
        left: index * container.clientWidth,
        behavior: "smooth",
      });
    }
  }, [day]);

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
    const clampedIndex = Math.max(0, Math.min(DAYS.length - 1, index));
    if (programmaticTargetRef.current !== null) {
      if (clampedIndex === programmaticTargetRef.current) {
        clearProgrammaticTarget();
      }
      return;
    }
    const nextDay = DAYS[clampedIndex]?.id;
    if (nextDay && nextDay !== lastReportedDayRef.current) {
      lastReportedDayRef.current = nextDay;
      onChangeDay(nextDay);
    }
  };

  const appBarButtons: AppBarButtonItem[] = [
    {
      id: "back",
      label: "back",
      icon: <BackIcon />,
      onClick: onBack,
    },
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
      detail: USER_ACCENTS[nextUser].accentName,
      onClick: onSwitchUser,
    },
    {
      id: "toggle-theme",
      label: theme === "dark" ? "light theme" : "dark theme",
      detail: theme === "dark" ? "white" : "black",
      onClick: onToggleTheme,
    },
  ];

  return (
    <section
      aria-label={`${DAY_MAP[day].label} workouts`}
      className="flex h-dvh w-full flex-col overflow-hidden"
    >
      <MetroPivotHeader
        appTitle="gym"
        userLabel={user}
        items={DAY_PIVOT_ITEMS}
        activeId={day}
        onSelect={handleSelectDay}
      />

      <div
        ref={trackRef}
        onScroll={handleScroll}
        onPointerDown={clearProgrammaticTarget}
        onTouchStart={clearProgrammaticTarget}
        className="no-scrollbar flex flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
      >
        {DAYS.map((item) => {
          const dayWorkouts = (workouts ?? []).filter((w) => w.day === item.id);
          return (
            <div
              key={item.id}
              role="tabpanel"
              aria-label={`${item.label} workout`}
              className="no-scrollbar h-full w-full shrink-0 snap-center overflow-y-auto"
            >
              <WorkoutChecklist
                day={item.id}
                todayKey={todayKey}
                weekStartKey={weekStartKey}
                workouts={dayWorkouts}
                isLoading={isLoading}
                expandedExercise={item.id === day ? expandedExercise : null}
                onChangeExercise={onChangeExercise}
                onEditDay={onEditDay}
              />
            </div>
          );
        })}
      </div>

      <MetroAppBar buttons={appBarButtons} menuItems={appBarMenuItems} />
    </section>
  );
}
