"use client";

import { useMutation } from "convex/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import {
  DAY_MAP,
  type DayOfWeek,
  getTodayDateKey,
  hasCycleRolledOver,
  isOptimisticWorkoutId,
  isWorkoutCompletedInCycle,
} from "./constants";
import { EXERCISE_SLOTS, type ExerciseSlot } from "./searchParams";

interface WorkoutChecklistProps {
  day: DayOfWeek;
  todayKey: string;
  cycleRolledOver: boolean;
  workouts: readonly Doc<"workouts">[];
  isLoading: boolean;
  isSynced: boolean;
  expandedExercise: ExerciseSlot | null;
  onChangeExercise: (exercise: ExerciseSlot | null) => void;
  onEditDay: (day: DayOfWeek) => void;
  showDayTitle?: boolean;
}

function useWorkoutRowState(
  workout: Doc<"workouts">,
  todayKey: string,
  cycleRolledOver: boolean,
  isSynced: boolean,
) {
  const isOptimistic = isOptimisticWorkoutId(workout._id);
  const updateNotes = useMutation(
    api.workouts.updateNotes,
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
      currentWorkouts.map((item) =>
        item._id === args.id ? { ...item, notes: args.notes } : item,
      ),
    );
  });
  const setCompletedMutation = useMutation(
    api.workouts.setCompleted,
  ).withOptimisticUpdate((localStore, args) => {
    const currentWorkouts = localStore.getQuery(api.workouts.listByUser, {
      user: workout.user,
    });
    if (!currentWorkouts) {
      return;
    }
    const shouldClearCycle =
      args.completedDate !== undefined &&
      hasCycleRolledOver(currentWorkouts, args.completedDate);
    localStore.setQuery(
      api.workouts.listByUser,
      { user: workout.user },
      currentWorkouts.map((item) => {
        if (item._id !== args.id) {
          if (shouldClearCycle && item.lastCompletedDate !== undefined) {
            const cleared = { ...item };
            delete cleared.lastCompletedDate;
            return cleared;
          }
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
  const [optimisticCompleted, setOptimisticCompleted] = useState<
    boolean | null
  >(null);
  const toggleSeqRef = useRef(0);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedNotesRef = useRef(workout.notes);
  const latestNotesRef = useRef(workout.notes);
  latestNotesRef.current = notes;
  const updateNotesRef = useRef(updateNotes);
  updateNotesRef.current = updateNotes;
  const workoutIdRef = useRef(workout._id);
  workoutIdRef.current = workout._id;

  const serverCompleted = isWorkoutCompletedInCycle(
    workout.lastCompletedDate,
    todayKey,
    cycleRolledOver,
  );
  const isCompleted = optimisticCompleted ?? serverCompleted;

  useEffect(() => {
    if (workout.notes !== lastSyncedNotesRef.current) {
      setNotes(workout.notes);
      lastSyncedNotesRef.current = workout.notes;
    }
  }, [workout.notes]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (
        workoutIdRef.current &&
        !isOptimisticWorkoutId(workoutIdRef.current) &&
        latestNotesRef.current !== lastSyncedNotesRef.current
      ) {
        const pendingNotes = latestNotesRef.current;
        lastSyncedNotesRef.current = pendingNotes;
        try {
          void updateNotesRef
            .current({ id: workoutIdRef.current, notes: pendingNotes })
            .catch(() => {});
        } catch {}
      }
    };
  }, []);

  const persistNotes = async (id: Id<"workouts">, nextNotes: string) => {
    if (
      !id ||
      isOptimisticWorkoutId(id) ||
      nextNotes === lastSyncedNotesRef.current
    ) {
      return;
    }
    const previousSynced = lastSyncedNotesRef.current;
    lastSyncedNotesRef.current = nextNotes;
    try {
      await updateNotes({ id, notes: nextNotes });
    } catch {
      if (lastSyncedNotesRef.current === nextNotes) {
        lastSyncedNotesRef.current = previousSynced;
      }
    }
  };

  const handleNotesChange = (value: string) => {
    if (isOptimistic) {
      return;
    }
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
    if (!workout._id || isOptimistic) {
      return;
    }
    const nextCompleted = !isCompleted;
    const completedDate = nextCompleted ? getTodayDateKey() : undefined;
    const seq = ++toggleSeqRef.current;
    if (!isSynced) {
      setOptimisticCompleted(nextCompleted);
    }
    try {
      void setCompletedMutation({
        id: workout._id,
        completedDate,
      })
        .catch(() => {})
        .finally(() => {
          if (toggleSeqRef.current === seq) {
            setOptimisticCompleted(null);
          }
        });
    } catch {
      if (toggleSeqRef.current === seq) {
        setOptimisticCompleted(null);
      }
    }
  };

  return {
    notes,
    isCompleted,
    isOptimistic,
    handleNotesChange,
    handleBlur,
    handleToggleCompleted,
  };
}

interface WorkoutRowProps {
  workout: Doc<"workouts">;
  index: number;
  todayKey: string;
  cycleRolledOver: boolean;
  isSynced: boolean;
  isExpanded: boolean;
  onToggleExpand: () => void;
}

function WorkoutRow({
  workout,
  index,
  todayKey,
  cycleRolledOver,
  isSynced,
  isExpanded,
  onToggleExpand,
}: WorkoutRowProps) {
  const {
    notes,
    isCompleted,
    isOptimistic,
    handleNotesChange,
    handleBlur,
    handleToggleCompleted,
  } = useWorkoutRowState(workout, todayKey, cycleRolledOver, isSynced);

  const notePreview = notes.trim();

  return (
    <article
      style={{ "--metro-i": index + 1 } as CSSProperties}
      className="metro-item py-2"
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          disabled={isOptimistic}
          aria-pressed={isCompleted}
          aria-label={`Mark ${workout.name} as ${isCompleted ? "incomplete" : "completed"}`}
          onClick={handleToggleCompleted}
          className="metro-tilt -ml-2 flex h-11 w-11 shrink-0 items-center justify-center disabled:opacity-50"
        >
          <span
            className={`flex h-6 w-6 items-center justify-center border-2 transition-colors duration-140 ${
              isCompleted
                ? "border-[var(--metro-accent)] bg-[var(--metro-accent)] text-[var(--metro-accent-fg)]"
                : "border-[var(--metro-border-control)] bg-transparent text-transparent"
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
          </span>
        </button>

        <button
          type="button"
          onClick={onToggleExpand}
          aria-expanded={isExpanded}
          className="metro-tilt min-w-0 flex-1 py-1.5 text-left"
        >
          <span
            className={`block text-[1.5rem] font-light leading-[1.2] tracking-[-0.015em] break-words tabular-nums transition-colors duration-140 ${
              isCompleted
                ? "text-[var(--metro-fg-sub)]"
                : "text-[var(--metro-fg)]"
            }`}
          >
            {workout.name}
          </span>
          {!isExpanded && notePreview && (
            <span className="mt-1 block truncate text-[0.875rem] font-normal leading-[1.35] text-[var(--metro-fg-sub)] tabular-nums">
              {notePreview}
            </span>
          )}
        </button>
      </div>

      <div className="metro-accordion-grid" data-open={isExpanded}>
        <div className="metro-accordion-inner">
          <div className="pt-2 pb-1 pl-[44px]">
            <textarea
              value={notes}
              disabled={isOptimistic}
              onChange={(event) => handleNotesChange(event.target.value)}
              onBlur={handleBlur}
              rows={3}
              placeholder="add notes..."
              aria-label={`Notes for ${workout.name}`}
              className="metro-input w-full resize-none px-3 py-2.5 text-[1rem] leading-[1.45] disabled:opacity-50"
            />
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
  if (dayWorkouts.length === 0 || exercise === "none" || exercise === null) {
    return null;
  }
  const targetOrder = Number(exercise) - 1;
  const matched = dayWorkouts.find((w) => w.order === targetOrder);
  return matched?._id ?? null;
}

export function WorkoutChecklist({
  day,
  todayKey,
  cycleRolledOver,
  workouts,
  isLoading,
  isSynced,
  expandedExercise,
  onChangeExercise,
  onEditDay,
  showDayTitle = false,
}: WorkoutChecklistProps) {
  const dayConfig = DAY_MAP[day];
  const completedCount = workouts.filter((w) =>
    isWorkoutCompletedInCycle(w.lastCompletedDate, todayKey, cycleRolledOver),
  ).length;
  const allCompleted =
    workouts.length > 0 && completedCount === workouts.length;
  const expandedId = getExpandedWorkoutId(workouts, expandedExercise);

  return (
    <div className="px-5 pb-6">
      <div
        style={{ "--metro-i": 0 } as CSSProperties}
        className="metro-item flex flex-col items-start gap-1 pt-0.5 pb-3"
      >
        {showDayTitle ? (
          <h2 className="text-[1rem] font-semibold lowercase leading-none text-[var(--metro-accent-text)]">
            {dayConfig.label}
          </h2>
        ) : (
          <span className="sr-only">{dayConfig.label}</span>
        )}

        <p
          className={`text-[0.875rem] lowercase leading-none tabular-nums ${
            allCompleted
              ? "font-semibold text-[var(--metro-accent-text)]"
              : "font-normal text-[var(--metro-fg-sub)]"
          }`}
        >
          {isLoading
            ? "loading schedule"
            : workouts.length === 0
              ? "no exercises"
              : allCompleted
                ? `all ${workouts.length} done`
                : `${completedCount} of ${workouts.length} done`}
        </p>
      </div>

      {isLoading ? (
        <div className="space-y-5 pt-2">
          {[0, 1, 2, 3].map((row) => (
            <div key={row} className="flex items-center gap-4">
              <div className="h-6 w-6 bg-[var(--metro-chrome)]" />
              <div className="h-6 flex-1 bg-[var(--metro-chrome)]" />
            </div>
          ))}
        </div>
      ) : workouts.length === 0 ? (
        <div
          style={{ "--metro-i": 1 } as CSSProperties}
          className="metro-item pt-3"
        >
          <p className="max-w-[30ch] text-[1.5rem] font-light leading-[1.3] text-[var(--metro-fg-sub)]">
            no workouts planned for {dayConfig.label}.
          </p>
          <button
            type="button"
            onClick={() => onEditDay(day)}
            className="metro-tilt mt-6 border-2 border-[var(--metro-fg)] px-5 py-2.5 text-[1rem] font-semibold lowercase text-[var(--metro-fg)] active:border-[var(--metro-accent)] active:bg-[var(--metro-accent)] active:text-[var(--metro-accent-fg)]"
          >
            add workouts
          </button>
        </div>
      ) : (
        <div className="flex flex-col">
          {workouts.map((workout, idx) => (
            <WorkoutRow
              key={workout._id}
              workout={workout}
              index={idx}
              todayKey={todayKey}
              cycleRolledOver={cycleRolledOver}
              isSynced={isSynced}
              isExpanded={expandedId === workout._id}
              onToggleExpand={() => {
                if (expandedId === workout._id) {
                  onChangeExercise("none");
                  return;
                }
                const nextSlot =
                  workout.order >= 0 && workout.order < 7
                    ? EXERCISE_SLOTS[workout.order + 1]
                    : undefined;
                onChangeExercise(nextSlot ?? "none");
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
