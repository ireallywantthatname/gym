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

interface EditScheduleCarouselScreenProps {
  user: UserProfile;
  day: DayOfWeek;
  workouts: Doc<"workouts">[] | undefined;
  onChangeDay: (day: DayOfWeek) => void;
  onBack: () => void;
}

interface WorkoutSlotBlockProps {
  user: UserProfile;
  day: DayOfWeek;
  slot: number;
  initialName: string;
}

function WorkoutSlotBlock({
  user,
  day,
  slot,
  initialName,
}: WorkoutSlotBlockProps) {
  const upsertWorkoutSlot = useMutation(api.workouts.upsertWorkoutSlot);
  const [name, setName] = useState(initialName);
  const debounceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncedNameRef = useRef(initialName);

  useEffect(() => {
    if (initialName !== lastSyncedNameRef.current) {
      setName(initialName);
      lastSyncedNameRef.current = initialName;
    }
  }, [initialName]);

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
      className="metro-item flex min-h-[3.25rem] flex-1 items-center border-2 border-[var(--metro-border)] bg-[var(--metro-surface)] px-3.5 shadow-[inset_0_1px_0_0_var(--metro-edge-highlight)] transition-colors duration-150 hover:bg-[var(--metro-surface-elevated)] focus-within:bg-[var(--metro-surface-elevated)]"
    >
      <input
        type="text"
        value={name}
        onChange={(e) => handleChange(e.target.value)}
        onBlur={handleBlur}
        aria-label={`${day} workout ${slot + 1}`}
        className="h-full w-full bg-transparent text-base sm:text-lg font-medium tracking-[-0.01em] text-[var(--metro-fg)] tabular-nums focus:outline-none"
      />
    </div>
  );
}

interface DayScheduleSlideProps {
  user: UserProfile;
  day: DayOfWeek;
  workouts: Doc<"workouts">[];
}

function DayScheduleSlide({ user, day, workouts }: DayScheduleSlideProps) {
  return (
    <article
      aria-label={`${day} schedule`}
      className="no-scrollbar flex h-full w-full shrink-0 snap-center flex-col gap-2.5 overflow-y-auto px-3.5"
    >
      {WORKOUT_SLOTS.map((slot) => {
        const existing = workouts.find((w) => w.order === slot);
        return (
          <WorkoutSlotBlock
            key={`${user}-${day}-${slot}`}
            user={user}
            day={day}
            slot={slot}
            initialName={existing?.name ?? ""}
          />
        );
      })}
    </article>
  );
}

export function EditScheduleCarouselScreen({
  user,
  day,
  workouts,
  onChangeDay,
  onBack,
}: EditScheduleCarouselScreenProps) {
  const carouselRef = useRef<HTMLDivElement | null>(null);
  const initializedScrollRef = useRef(false);
  const lastReportedDayRef = useRef<DayOfWeek>(day);
  const programmaticTargetIndexRef = useRef<number | null>(null);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(
    null,
  );

  useEffect(() => {
    const container = carouselRef.current;
    if (!container) return;
    const index = DAYS.findIndex((d) => d.id === day);
    if (index < 0) return;

    if (!initializedScrollRef.current) {
      container.scrollLeft = index * container.clientWidth;
      initializedScrollRef.current = true;
      lastReportedDayRef.current = day;
      return;
    }

    if (day !== lastReportedDayRef.current) {
      lastReportedDayRef.current = day;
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
    programmaticTargetIndexRef.current = null;
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
  };

  const scrollToDayIndex = (index: number) => {
    const container = carouselRef.current;
    if (!container) return;
    const clampedIndex = Math.max(0, Math.min(DAYS.length - 1, index));
    const targetDay = DAYS[clampedIndex]?.id;
    if (targetDay) {
      lastReportedDayRef.current = targetDay;
      if (targetDay !== day) {
        onChangeDay(targetDay);
      }
    }
    programmaticTargetIndexRef.current = clampedIndex;
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
    }
    programmaticTimerRef.current = setTimeout(() => {
      programmaticTargetIndexRef.current = null;
      programmaticTimerRef.current = null;
    }, 450);
    container.scrollTo({
      left: clampedIndex * container.clientWidth,
      behavior: "smooth",
    });
  };

  const handleScroll = () => {
    const container = carouselRef.current;
    if (!container || container.clientWidth === 0) return;
    const index = Math.round(container.scrollLeft / container.clientWidth);
    const clampedIndex = Math.max(0, Math.min(DAYS.length - 1, index));
    if (programmaticTargetIndexRef.current !== null) {
      if (clampedIndex === programmaticTargetIndexRef.current) {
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

  const activeDayConfig = DAY_MAP[day];
  const activeDayIndex = DAYS.findIndex((d) => d.id === day);

  return (
    <section
      aria-label="edit workout schedule"
      className="flex h-dvh w-full max-w-md mx-auto flex-col pt-3.5 select-none"
    >
      <header
        style={{ "--metro-i": 0 } as CSSProperties}
        className="metro-item flex items-stretch gap-2.5 px-3.5 pb-3.5"
      >
        <button
          type="button"
          onClick={onBack}
          aria-label="Back"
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
          style={{ backgroundColor: activeDayConfig.colors[user] }}
          className="metro-tile flex flex-1 items-center justify-center border-2 border-[var(--metro-border)] px-3 text-center transition-colors duration-200"
        >
          <h1 className="text-xl sm:text-2xl font-medium tracking-[-0.025em] lowercase text-white leading-none">
            edit [{activeDayConfig.label}]
          </h1>
        </div>
      </header>

      <div
        ref={carouselRef}
        onScroll={handleScroll}
        onPointerDown={clearProgrammaticTarget}
        onTouchStart={clearProgrammaticTarget}
        className="no-scrollbar flex flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
      >
        {DAYS.map((dayConfig) => {
          const dayWorkouts = (workouts ?? []).filter(
            (w) => w.day === dayConfig.id,
          );
          return (
            <DayScheduleSlide
              key={dayConfig.id}
              user={user}
              day={dayConfig.id}
              workouts={dayWorkouts}
            />
          );
        })}
      </div>

      <div
        style={{ "--metro-i": 8 } as CSSProperties}
        className="metro-item flex items-center justify-between gap-2.5 px-3.5 pt-2.5 pb-4"
      >
        <button
          type="button"
          onClick={() => scrollToDayIndex(activeDayIndex - 1)}
          disabled={activeDayIndex <= 0}
          aria-label="Previous day"
          className="metro-tile flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[var(--metro-border)] bg-[var(--metro-surface)] text-[var(--metro-fg)] hover:bg-[var(--metro-surface-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-4 w-4"
          >
            <path
              d="M15 6L9 12L15 18"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="square"
            />
          </svg>
        </button>

        <div className="flex flex-1 items-center justify-center gap-1.5">
          {DAYS.map((dayConfig, idx) => {
            const isActive = dayConfig.id === day;
            return (
              <button
                key={dayConfig.id}
                type="button"
                onClick={() => scrollToDayIndex(idx)}
                aria-label={`Edit ${dayConfig.label}`}
                style={
                  isActive
                    ? { backgroundColor: dayConfig.colors[user] }
                    : undefined
                }
                className={`h-3 flex-1 max-w-8 border-2 border-[var(--metro-border)] transition-colors duration-150 ${
                  isActive ? "" : "bg-[var(--metro-surface)]"
                }`}
              />
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => scrollToDayIndex(activeDayIndex + 1)}
          disabled={activeDayIndex >= DAYS.length - 1}
          aria-label="Next day"
          className="metro-tile flex h-11 w-11 shrink-0 items-center justify-center border-2 border-[var(--metro-border)] bg-[var(--metro-surface)] text-[var(--metro-fg)] hover:bg-[var(--metro-surface-elevated)] disabled:cursor-not-allowed disabled:opacity-40"
        >
          <svg
            aria-hidden="true"
            viewBox="0 0 24 24"
            fill="none"
            className="h-4 w-4"
          >
            <path
              d="M9 6L15 12L9 18"
              stroke="currentColor"
              strokeWidth="2.25"
              strokeLinecap="square"
            />
          </svg>
        </button>
      </div>
    </section>
  );
}
