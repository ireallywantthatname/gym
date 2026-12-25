"use client";

import { useMutation } from "convex/react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { api } from "../../../convex/_generated/api";
import type { Doc } from "../../../convex/_generated/dataModel";
import {
  DAY_MAP,
  DAYS,
  type DayOfWeek,
  type UserProfile,
  WORKOUT_SLOTS,
} from "./constants";

interface ScheduleEditorPanelProps {
  user: UserProfile;
  day: DayOfWeek;
  workouts: readonly Doc<"workouts">[];
  isLoading: boolean;
  onChangeDay: (day: DayOfWeek) => void;
}

interface WorkoutSlotInputProps {
  user: UserProfile;
  day: DayOfWeek;
  slot: number;
  initialName: string;
  disabled: boolean;
}

function WorkoutSlotInput({
  user,
  day,
  slot,
  initialName,
  disabled,
}: WorkoutSlotInputProps) {
  const upsertWorkoutSlot = useMutation(api.workouts.upsertWorkoutSlot);
  const [name, setName] = useState(initialName);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedNameRef = useRef(initialName);
  const latestNameRef = useRef(initialName);
  latestNameRef.current = name;
  const upsertRef = useRef(upsertWorkoutSlot);
  upsertRef.current = upsertWorkoutSlot;
  const metaRef = useRef({ user, day, slot });
  metaRef.current = { user, day, slot };

  useEffect(() => {
    if (initialName !== lastSyncedNameRef.current) {
      setName(initialName);
      lastSyncedNameRef.current = initialName;
    }
  }, [initialName]);

  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
      if (latestNameRef.current !== lastSyncedNameRef.current) {
        const pendingName = latestNameRef.current;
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
    if (nextName === lastSyncedNameRef.current) {
      return;
    }
    try {
      await upsertWorkoutSlot({
        user,
        day,
        slot,
        name: nextName,
      });
      lastSyncedNameRef.current = nextName;
    } catch {}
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
    void persistSlot(name);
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
  workouts,
  isLoading,
  onChangeDay,
}: ScheduleEditorPanelProps) {
  const [isPickerOpen, setIsPickerOpen] = useState(false);
  const dayConfig = DAY_MAP[day];
  const dayWorkouts = workouts.filter((w) => w.day === day);
  const filledCount = dayWorkouts.filter((w) => w.name.trim()).length;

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
        {WORKOUT_SLOTS.map((slot) => {
          const existing = dayWorkouts.find((w) => w.order === slot);
          return (
            <WorkoutSlotInput
              key={`${user}-${day}-${slot}`}
              user={user}
              day={day}
              slot={slot}
              initialName={existing?.name ?? ""}
              disabled={isLoading}
            />
          );
        })}
      </div>
    </div>
  );
}
