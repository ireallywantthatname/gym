"use client";

import { useMutation } from "convex/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc, Id } from "../../../convex/_generated/dataModel";
import {
  createOptimisticWorkoutId,
  DAY_MAP,
  DAYS,
  type DayOfWeek,
  getTodayDateKey,
  hasCycleRolledOver,
  type UserProfile,
  WORKOUT_SLOTS,
  type WorkoutsByDay,
} from "./constants";

function compareWorkoutsByIndexOrder(
  a: Doc<"workouts">,
  b: Doc<"workouts">,
): number {
  if (a.day !== b.day) {
    return a.day < b.day ? -1 : 1;
  }
  if (a.order !== b.order) {
    return a.order - b.order;
  }
  return a._creationTime - b._creationTime;
}

interface ScheduleEditorPanelProps {
  user: UserProfile;
  day: DayOfWeek;
  workoutsByDay: WorkoutsByDay<Doc<"workouts">>;
  isLoading: boolean;
  onChangeDay: (day: DayOfWeek) => void;
}

type UpsertWorkoutSlotFn = (args: {
  user: UserProfile;
  day: DayOfWeek;
  slot: number;
  name: string;
}) => Promise<unknown>;

interface WorkoutSlotInputProps {
  user: UserProfile;
  day: DayOfWeek;
  slot: number;
  initialName: string;
  disabled: boolean;
  onUpsertSlot: UpsertWorkoutSlotFn;
}

function WorkoutSlotInput({
  user,
  day,
  slot,
  initialName,
  disabled,
  onUpsertSlot,
}: WorkoutSlotInputProps) {
  const [name, setName] = useState(initialName);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedNameRef = useRef(initialName.trim());
  const latestNameRef = useRef(initialName);
  latestNameRef.current = name;
  const upsertRef = useRef(onUpsertSlot);
  upsertRef.current = onUpsertSlot;
  const metaRef = useRef({ user, day, slot });
  metaRef.current = { user, day, slot };

  useEffect(() => {
    const trimmedInitial = initialName.trim();
    if (trimmedInitial !== lastSyncedNameRef.current) {
      setName(initialName);
      lastSyncedNameRef.current = trimmedInitial;
    }
  }, [initialName]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      const pendingName = latestNameRef.current.trim();
      if (pendingName !== lastSyncedNameRef.current) {
        lastSyncedNameRef.current = pendingName;
        const target = metaRef.current;
        try {
          void upsertRef
            .current({
              user: target.user,
              day: target.day,
              slot: target.slot,
              name: pendingName,
            })
            .catch(() => {});
        } catch {}
      }
    };
  }, []);

  const persistSlot = async (nextName: string) => {
    const trimmedNext = nextName.trim();
    if (trimmedNext === lastSyncedNameRef.current) {
      return;
    }
    const previousSynced = lastSyncedNameRef.current;
    lastSyncedNameRef.current = trimmedNext;
    try {
      await upsertRef.current({
        user,
        day,
        slot,
        name: trimmedNext,
      });
    } catch {
      if (lastSyncedNameRef.current === trimmedNext) {
        lastSyncedNameRef.current = previousSynced;
      }
    }
  };

  const handleChange = (value: string) => {
    setName(value);
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      void persistSlot(value);
    }, 300);
  };

  const handleBlur = () => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    const trimmed = name.trim();
    if (trimmed !== name) {
      setName(trimmed);
    }
    void persistSlot(trimmed);
  };

  return (
    <div
      style={{ "--metro-i": slot + 1 } as CSSProperties}
      className="metro-item"
    >
      <input
        type="text"
        value={name}
        disabled={disabled}
        onChange={(event) => handleChange(event.target.value)}
        onBlur={handleBlur}
        placeholder={`exercise ${slot + 1}`}
        aria-label={`${day} exercise ${slot + 1}`}
        className="metro-input h-11 w-full px-3 text-[1rem] font-normal leading-none disabled:opacity-50"
      />
    </div>
  );
}

export function ScheduleEditorPanel({
  user,
  day,
  workoutsByDay,
  isLoading,
  onChangeDay,
}: ScheduleEditorPanelProps) {
  const upsertWorkoutSlot = useMutation(
    api.workouts.upsertWorkoutSlot,
  ).withOptimisticUpdate((localStore, args) => {
    const currentWorkouts = localStore.getQuery(api.workouts.listByUser, {
      user: args.user,
    });
    if (!currentWorkouts) {
      return;
    }

    const trimmed = args.name.trim();
    const matchingIndex = currentWorkouts.findIndex(
      (item) => item.day === args.day && item.order === args.slot,
    );

    if (!trimmed) {
      if (matchingIndex === -1) {
        return;
      }
      localStore.setQuery(
        api.workouts.listByUser,
        { user: args.user },
        currentWorkouts.filter(
          (item) => !(item.day === args.day && item.order === args.slot),
        ),
      );
      return;
    }

    if (matchingIndex !== -1) {
      let keptPrimary = false;
      const nextWorkouts: Doc<"workouts">[] = [];
      for (const item of currentWorkouts) {
        if (item.day === args.day && item.order === args.slot) {
          if (!keptPrimary) {
            keptPrimary = true;
            nextWorkouts.push({ ...item, name: trimmed });
          }
          continue;
        }
        nextWorkouts.push(item);
      }
      localStore.setQuery(
        api.workouts.listByUser,
        { user: args.user },
        nextWorkouts,
      );
      return;
    }

    const shouldClearCycle = hasCycleRolledOver(
      currentWorkouts,
      getTodayDateKey(),
    );
    const baseWorkouts = shouldClearCycle
      ? currentWorkouts.map((item) => {
          if (item.lastCompletedDate === undefined) {
            return item;
          }
          const cleared = { ...item };
          delete cleared.lastCompletedDate;
          return cleared;
        })
      : currentWorkouts;

    const optimisticWorkout: Doc<"workouts"> = {
      _id: createOptimisticWorkoutId(
        args.user,
        args.day,
        args.slot,
      ) as Id<"workouts">,
      _creationTime: Date.now(),
      user: args.user,
      day: args.day,
      name: trimmed,
      notes: "",
      order: args.slot,
    };

    localStore.setQuery(
      api.workouts.listByUser,
      { user: args.user },
      [...baseWorkouts, optimisticWorkout].sort(compareWorkoutsByIndexOrder),
    );
  });

  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const dayConfig = DAY_MAP[day];
  const dayWorkouts = workoutsByDay[day];
  const slotNameByOrder = new Map<number, string>();
  let filledCount = 0;
  for (const workout of dayWorkouts) {
    if (!slotNameByOrder.has(workout.order)) {
      slotNameByOrder.set(workout.order, workout.name);
    }
    if (workout.name.trim()) {
      filledCount += 1;
    }
  }

  return (
    <div className="px-5 pt-0.5 pb-6">
      <div className="pb-4">
        <span className="block pb-1.5 text-[0.875rem] font-normal lowercase leading-none text-[var(--metro-fg-sub)]">
          day
        </span>

        <div className="border-2 border-[var(--metro-fg)] bg-[var(--metro-bg)]">
          {!isPickerOpen ? (
            <button
              type="button"
              aria-haspopup="listbox"
              aria-expanded={false}
              onClick={() => setIsPickerOpen(true)}
              className="metro-tilt block w-full px-3 py-2 text-left text-[1.5rem] font-light lowercase leading-tight text-[var(--metro-fg)]"
            >
              {dayConfig.label}
            </button>
          ) : (
            <div
              role="listbox"
              aria-label="select day"
              className="flex flex-col py-1"
            >
              {DAYS.map((item) => {
                const isSelected = item.id === day;
                return (
                  <button
                    key={item.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => {
                      onChangeDay(item.id);
                      setIsPickerOpen(false);
                    }}
                    className={`metro-tilt block w-full px-3 py-2 text-left text-[1.5rem] lowercase leading-tight transition-colors duration-140 ${
                      isSelected
                        ? "font-normal text-[var(--metro-accent-text)]"
                        : "font-light text-[var(--metro-fg)]"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <p className="pt-2.5 text-[0.875rem] font-normal lowercase leading-none text-[var(--metro-fg-sub)] tabular-nums">
          {isLoading
            ? "loading schedule"
            : `${filledCount} of ${WORKOUT_SLOTS.length} slots`}
        </p>
      </div>

      <div className="flex flex-col gap-2.5">
        {WORKOUT_SLOTS.map((slot) => (
          <WorkoutSlotInput
            key={`${user}-${day}-${slot}`}
            user={user}
            day={day}
            slot={slot}
            initialName={slotNameByOrder.get(slot) ?? ""}
            disabled={isLoading}
            onUpsertSlot={upsertWorkoutSlot}
          />
        ))}
      </div>
    </div>
  );
}
