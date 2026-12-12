"use client";

import { useMutation } from "convex/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import {
  DAY_MAP,
  type DayOfWeek,
  getTodayDateKey,
  isWorkoutCompletedInWeek,
  type UserProfile,
} from "./constants";
import { EXERCISE_SLOTS, type ExerciseSlot } from "./searchParams";

interface DayWorkoutScreenProps {
  user: UserProfile;
  day: DayOfWeek;
  todayKey: string;
  weekStartKey: string;
  workouts: Doc<"workouts">[] | undefined;
  exercise: ExerciseSlot | null;
  onChangeExercise: (exercise: ExerciseSlot | null) => void;
  onEditDay: () => void;
  onBack: () => void;
}

function useWorkoutItemState(
  workout: Doc<"workouts">,
  todayKey: string,
  weekStartKey: string,
) {
  const updateNotes = useMutation(api.workouts.updateNotes);
  const setCompletedMutation = useMutation(
    api.workouts.setCompleted,
  ).withOptimisticUpdate((localStore, args) => {
    const currentWorkouts = localStore.getQuery(api.workouts.listByUser, {
      user: workout.user,
    });
    if (!currentWorkouts) {
      return;
    }
    localStore.setQuery(
      api.workouts.listByUser,
      { user: workout.user },
      currentWorkouts.map((item) => {
        if (item._id !== args.id) {
          return item;
        }
        if (args.completedDate === undefined) {
          const next = { ...item };
          delete next.lastCompletedDate;
          return next;
        }
        return { ...item, lastCompletedDate: args.completedDate };
      }),
    );
  });

  const [notes, setNotes] = useState(workout.notes);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedNotesRef = useRef(workout.notes);

  const isCompleted = isWorkoutCompletedInWeek(
    workout.lastCompletedDate,
    weekStartKey,
  );

  useEffect(() => {
    if (workout.notes !== lastSyncedNotesRef.current) {
      setNotes(workout.notes);
      lastSyncedNotesRef.current = workout.notes;
    }
  }, [workout.notes]);

  const persistNotes = async (id: Id<"workouts">, nextNotes: string) => {
    if (nextNotes === lastSyncedNotesRef.current) {
      return;
    }
    try {
      await updateNotes({ id, notes: nextNotes });
      lastSyncedNotesRef.current = nextNotes;
    } catch {}
  };

  const handleNotesChange = (value: string) => {
    setNotes(value);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      void persistNotes(workout._id, value);
    }, 300);
  };

  const handleBlur = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    void persistNotes(workout._id, notes);
  };

  const handleToggleCompleted = () => {
    const nextCompleted = !isCompleted;
    const completedDate = nextCompleted
      ? todayKey || getTodayDateKey()
      : undefined;
    void setCompletedMutation({
      id: workout._id,
      completedDate,
    }).catch(() => {});
  };

  return {
    notes,
    isCompleted,
    handleNotesChange,
    handleBlur,
    handleToggleCompleted,
  };
}

interface MetroCheckboxProps {
  checked: boolean;
  accentColor: string;
  label: string;
  onToggle: () => void;
}

function MetroCheckbox({
  checked,
  accentColor,
  label,
  onToggle,
}: MetroCheckboxProps) {
  return (
    <button
      type="button"
      aria-pressed={checked}
      aria-label={`Mark ${label} as ${checked ? "incomplete" : "completed"}`}
      onClick={onToggle}
      style={checked ? { backgroundColor: accentColor } : undefined}
      className={`metro-tile flex h-6 w-6 shrink-0 items-center justify-center border-2 border-[var(--metro-border)] transition-colors duration-150 ${
        checked ? "text-white" : "bg-[var(--metro-bg)] text-transparent"
      }`}
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        className="h-3.5 w-3.5"
      >
        <path
          d="M3 8.5L6.5 12L13 4.5"
          stroke="currentColor"
          strokeWidth="2.4"
          strokeLinecap="square"
        />
      </svg>
    </button>
  );
}

interface WorkoutAccordionItemProps {
  workout: Doc<"workouts">;
  index: number;
  accentColor: string;
  todayKey: string;
  weekStartKey: string;
  isExpanded: boolean;
  onToggle: () => void;
}

function WorkoutAccordionItem({
  workout,
  index,
  accentColor,
  todayKey,
  weekStartKey,
  isExpanded,
  onToggle,
}: WorkoutAccordionItemProps) {
  const {
    notes,
    isCompleted,
    handleNotesChange,
    handleBlur,
    handleToggleCompleted,
  } = useWorkoutItemState(workout, todayKey, weekStartKey);

  return (
    <article
      style={{ "--metro-i": index + 1 } as CSSProperties}
      className="metro-item border-2 border-[var(--metro-border)] bg-[var(--metro-surface)] transition-colors duration-150"
    >
      <div className="flex w-full items-center gap-3 px-3.5 pt-3.5 pb-4 hover:bg-[var(--metro-surface-elevated)]">
        <MetroCheckbox
          checked={isCompleted}
          accentColor={accentColor}
          label={workout.name}
          onToggle={handleToggleCompleted}
        />
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={isExpanded}
          className="flex flex-1 items-center justify-between gap-3 text-left"
        >
          <span
            className={`text-base sm:text-lg font-medium tracking-[-0.01em] leading-snug break-words text-balance tabular-nums transition-opacity duration-150 ${
              isCompleted
                ? "line-through text-[var(--metro-fg-muted)] opacity-60"
                : "text-[var(--metro-fg)]"
            }`}
          >
            {workout.name}
          </span>
          <svg
            aria-hidden="true"
            viewBox="0 0 16 16"
            fill="none"
            className={`h-4 w-4 shrink-0 text-[var(--metro-fg-muted)] transition-transform duration-200 ${
              isExpanded ? "rotate-180 text-[var(--metro-fg)]" : ""
            }`}
          >
            <path
              d="M3.5 6L8 10.5L12.5 6"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="square"
            />
          </svg>
        </button>
      </div>

      <div className="metro-accordion-grid" data-open={isExpanded}>
        <div className="metro-accordion-inner">
          <div className="px-3 pb-3 pt-0.5">
            <div className="border-2 border-[var(--metro-border)] bg-[var(--metro-bg)] p-2.5 transition-colors duration-150 focus-within:bg-[var(--metro-surface-elevated)]">
              <textarea
                value={notes}
                onChange={(e) => handleNotesChange(e.target.value)}
                onBlur={handleBlur}
                rows={3}
                placeholder="add notes..."
                className="w-full resize-none bg-transparent text-sm leading-relaxed text-[var(--metro-fg)] placeholder:text-[var(--metro-fg-muted)] placeholder:opacity-70 tabular-nums text-pretty focus:outline-none"
              />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}

function getExpandedWorkoutId(
  dayWorkouts: readonly Doc<"workouts">[],
  exercise: ExerciseSlot | null,
): Id<"workouts"> | null {
  if (dayWorkouts.length === 0 || exercise === "none") {
    return null;
  }
  if (exercise !== null) {
    const targetOrder = Number(exercise) - 1;
    const matched = dayWorkouts.find((w) => w.order === targetOrder);
    if (matched) {
      return matched._id;
    }
  }
  return dayWorkouts[0]._id;
}

export function DayWorkoutScreen({
  user,
  day,
  todayKey,
  weekStartKey,
  workouts,
  exercise,
  onChangeExercise,
  onEditDay,
  onBack,
}: DayWorkoutScreenProps) {
  const dayConfig = DAY_MAP[day];
  const accentColor = dayConfig.colors[user];
  const isLoading = workouts === undefined;
  const dayWorkouts = (workouts ?? []).filter((w) => w.day === day);
  const expandedId = getExpandedWorkoutId(dayWorkouts, exercise);

  return (
    <section
      aria-label={`${dayConfig.label} workouts`}
      className="flex h-dvh w-full max-w-md mx-auto flex-col px-3.5 pt-3.5 pb-4"
    >
      <header
        style={{ "--metro-i": 0 } as CSSProperties}
        className="metro-item flex items-stretch gap-2.5 pb-3.5"
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Back to home"
          className="metro-tile flex h-13 w-13 shrink-0 items-center justify-center border-2 border-[var(--metro-border)] bg-[var(--metro-surface)] text-[var(--metro-fg)] hover:bg-[var(--metro-surface-elevated)]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-5 w-5 -translate-x-[1px]"
          >
            <path
              d="M19 12H5M11 6L5 12L11 18"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="square"
            />
          </svg>
        </button>

        <div
          style={{ backgroundColor: accentColor }}
          className="metro-tile flex flex-1 items-center justify-center border-2 border-[var(--metro-border)] px-4 text-center"
        >
          <h1 className="text-2xl font-medium tracking-[-0.025em] lowercase text-white leading-none">
            {dayConfig.label}
          </h1>
        </div>
      </header>

      {isLoading ? (
        <div className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto">
          {[0, 1, 2, 3].map((slot) => (
            <div
              key={slot}
              style={{ "--metro-i": slot + 1 } as CSSProperties}
              className="metro-item h-[3.5rem] animate-pulse border-2 border-[var(--metro-border-subtle)] bg-[var(--metro-surface)]"
            />
          ))}
        </div>
      ) : dayWorkouts.length === 0 ? (
        <button
          type="button"
          onClick={onEditDay}
          aria-label={`Add workouts for ${dayConfig.label}`}
          style={{ "--metro-i": 1 } as CSSProperties}
          className="metro-item metro-tile flex flex-1 items-center justify-center border-2 border-[var(--metro-border)] bg-[var(--metro-surface)] text-[var(--metro-fg-muted)] hover:bg-[var(--metro-surface-elevated)] hover:text-[var(--metro-fg)]"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-8 w-8"
          >
            <path
              d="M12 5V19M5 12H19"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="square"
            />
          </svg>
        </button>
      ) : (
        <div className="no-scrollbar flex-1 space-y-2.5 overflow-y-auto">
          {dayWorkouts.map((workout, idx) => (
            <WorkoutAccordionItem
              key={workout._id}
              workout={workout}
              index={idx}
              accentColor={accentColor}
              todayKey={todayKey}
              weekStartKey={weekStartKey}
              isExpanded={expandedId === workout._id}
              onToggle={() => {
                if (expandedId === workout._id) {
                  onChangeExercise("none");
                  return;
                }
                if (workout._id === dayWorkouts[0]?._id) {
                  onChangeExercise(null);
                  return;
                }
                const nextSlot =
                  workout.order >= 0 && workout.order < 7
                    ? EXERCISE_SLOTS[workout.order + 1]
                    : undefined;
                onChangeExercise(nextSlot ?? null);
              }}
            />
          ))}
        </div>
      )}
    </section>
  );
}
