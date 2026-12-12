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
  onChangeDay: (day: DayOfWeek) => void;
}

interface WorkoutSlotInputProps {
  user: UserProfile;
  day: DayOfWeek;
  slot: number;
  initialName: string;
}

function WorkoutSlotInput({
  user,
  day,
  slot,
  initialName,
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
        void upsertRef
          .current({
            user: target.user,
            day: target.day,
            slot: target.slot,
            name: pendingName,
          })
          .catch(() => {});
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
        onChange={(event) => handleChange(event.target.value)}
        onBlur={handleBlur}
        placeholder={`exercise ${slot + 1}`}
        aria-label={`${day} exercise ${slot + 1}`}
        className="metro-input h-12 w-full px-3 text-[1rem] font-normal leading-none"
      />
    </div>
  );
}

export function ScheduleEditorPanel({
  user,
  day,
  workouts,
  onChangeDay,
}: ScheduleEditorPanelProps) {
  const dayConfig = DAY_MAP[day];
  const dayWorkouts = workouts.filter((w) => w.day === day);
  const filledCount = dayWorkouts.filter((w) => w.name.trim()).length;

  return (
    <div className="px-5 pt-1 pb-6">
      <div
        role="tablist"
        aria-label="select day to edit"
        className="flex items-center justify-between gap-2 border-b border-[var(--metro-divider)] pb-3"
      >
        {DAYS.map((item) => {
          const isActive = item.id === day;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => onChangeDay(item.id)}
              className={`relative py-1 text-[1rem] lowercase leading-none transition-colors duration-140 focus-visible:outline-2 focus-visible:outline-[var(--metro-accent)] focus-visible:outline-offset-2 ${
                isActive
                  ? "font-semibold text-[var(--metro-accent-text)]"
                  : "font-normal text-[var(--metro-fg-dim)] hover:text-[var(--metro-fg-sub)]"
              }`}
            >
              {item.shortLabel}
              {isActive && (
                <span className="absolute right-0 -bottom-[13px] left-0 h-[2px] bg-[var(--metro-accent)]" />
              )}
            </button>
          );
        })}
      </div>

      <div className="flex items-baseline justify-between gap-3 pt-4 pb-3.5">
        <h2 className="text-[1rem] font-semibold lowercase leading-none text-[var(--metro-fg)]">
          {dayConfig.label}
        </h2>
        <p className="text-[0.875rem] font-normal lowercase leading-none text-[var(--metro-fg-sub)] tabular-nums">
          {filledCount} of {WORKOUT_SLOTS.length} slots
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
            />
          );
        })}
      </div>
    </div>
  );
}
