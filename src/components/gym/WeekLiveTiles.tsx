"use client";

import {
  type CSSProperties,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import type { Doc } from "../../../convex/_generated/dataModel";
import {
  DAYS,
  type DayOfWeek,
  isWorkoutCompletedInCycle,
  type UserProfile,
  type WorkoutsByDay,
} from "./constants";

interface WeekLiveTilesProps {
  user: UserProfile;
  currentDay: DayOfWeek;
  todayKey: string;
  cycleRolledOver: boolean;
  workoutsByDay: WorkoutsByDay<Doc<"workouts">>;
  isActive: boolean;
  onSelectDay: (day: DayOfWeek) => void;
}

const INITIAL_TURNS: Record<DayOfWeek, number> = {
  monday: 0,
  tuesday: 0,
  wednesday: 0,
  thursday: 0,
  friday: 0,
  saturday: 0,
};

const INITIAL_BACK_TEXT: Record<DayOfWeek, string> = {
  monday: "",
  tuesday: "",
  wednesday: "",
  thursday: "",
  friday: "",
  saturday: "",
};

function randomBetween(minMs: number, maxMs: number): number {
  return Math.floor(minMs + Math.random() * (maxMs - minMs));
}

export function WeekLiveTiles({
  user,
  currentDay,
  todayKey,
  cycleRolledOver,
  workoutsByDay,
  isActive,
  onSelectDay,
}: WeekLiveTilesProps) {
  const [turns, setTurns] = useState<Record<DayOfWeek, number>>(INITIAL_TURNS);
  const [backText, setBackText] =
    useState<Record<DayOfWeek, string>>(INITIAL_BACK_TEXT);

  const statsByDay = useMemo(() => {
    const grouped: Record<
      DayOfWeek,
      {
        names: string[];
        completedCount: number;
        nextIncomplete: string | null;
      }
    > = {
      monday: { names: [], completedCount: 0, nextIncomplete: null },
      tuesday: { names: [], completedCount: 0, nextIncomplete: null },
      wednesday: { names: [], completedCount: 0, nextIncomplete: null },
      thursday: { names: [], completedCount: 0, nextIncomplete: null },
      friday: { names: [], completedCount: 0, nextIncomplete: null },
      saturday: { names: [], completedCount: 0, nextIncomplete: null },
    };

    for (const dayConfig of DAYS) {
      const bucket = grouped[dayConfig.id];
      for (const workout of workoutsByDay[dayConfig.id]) {
        const trimmed = workout.name.trim();
        if (!trimmed) {
          continue;
        }
        bucket.names.push(trimmed);
        const completed = isWorkoutCompletedInCycle(
          workout.lastCompletedDate,
          todayKey,
          cycleRolledOver,
        );
        if (completed) {
          bucket.completedCount += 1;
        } else if (bucket.nextIncomplete === null) {
          bucket.nextIncomplete = trimmed;
        }
      }
    }

    return grouped;
  }, [workoutsByDay, todayKey, cycleRolledOver]);

  const statsRef = useRef(statsByDay);
  statsRef.current = statsByDay;
  const turnsRef = useRef(turns);
  turnsRef.current = turns;
  const backTextRef = useRef(backText);
  backTextRef.current = backText;

  useEffect(() => {
    void user;
    setTurns(INITIAL_TURNS);
    setBackText(INITIAL_BACK_TEXT);
  }, [user]);

  useEffect(() => {
    if (!isActive) {
      return;
    }

    if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let schedulerTimer: ReturnType<typeof setTimeout> | null = null;
    const flipBackTimers = new Map<DayOfWeek, ReturnType<typeof setTimeout>>();

    const clearTimers = () => {
      if (schedulerTimer) {
        clearTimeout(schedulerTimer);
        schedulerTimer = null;
      }
      for (const timer of flipBackTimers.values()) {
        clearTimeout(timer);
      }
      flipBackTimers.clear();
    };

    const scheduleFlipBack = (targetDay: DayOfWeek, delayMs: number) => {
      const existingReturn = flipBackTimers.get(targetDay);
      if (existingReturn) {
        clearTimeout(existingReturn);
      }

      const returnTimer = setTimeout(() => {
        flipBackTimers.delete(targetDay);
        setTurns((prev) => {
          if (prev[targetDay] % 2 === 1) {
            return {
              ...prev,
              [targetDay]: prev[targetDay] + 1,
            };
          }
          return prev;
        });
      }, delayMs);

      flipBackTimers.set(targetDay, returnTimer);
    };

    const scheduleNextFlip = (delayMs: number) => {
      schedulerTimer = setTimeout(() => {
        schedulerTimer = null;
        if (document.visibilityState !== "visible") {
          return;
        }

        const currentStats = statsRef.current;
        const currentTurns = turnsRef.current;

        const currentlyFlippedCount = DAYS.filter(
          (d) => currentTurns[d.id] % 2 === 1,
        ).length;

        const eligibleDays = DAYS.map((d) => d.id).filter(
          (dayId) =>
            currentStats[dayId].names.length > 0 &&
            currentTurns[dayId] % 2 === 0,
        );

        if (eligibleDays.length > 0 && currentlyFlippedCount < 2) {
          const targetDay =
            eligibleDays[Math.floor(Math.random() * eligibleDays.length)];
          const dayExercises = currentStats[targetDay].names;
          const previousText = backTextRef.current[targetDay];

          const candidates =
            dayExercises.length > 1
              ? dayExercises.filter((name) => name !== previousText)
              : dayExercises;

          const pickedExercise =
            candidates[Math.floor(Math.random() * candidates.length)] ??
            dayExercises[0];

          setBackText((prev) => ({
            ...prev,
            [targetDay]: pickedExercise,
          }));

          setTurns((prev) => ({
            ...prev,
            [targetDay]: prev[targetDay] + 1,
          }));

          scheduleFlipBack(targetDay, randomBetween(3600, 5200));
        }

        scheduleNextFlip(randomBetween(2400, 4000));
      }, delayMs);
    };

    const startScheduler = () => {
      clearTimers();
      if (document.visibilityState !== "visible") {
        return;
      }
      const currentTurns = turnsRef.current;
      for (const day of DAYS) {
        if (currentTurns[day.id] % 2 === 1) {
          scheduleFlipBack(day.id, randomBetween(2000, 3600));
        }
      }
      scheduleNextFlip(1600);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible") {
        startScheduler();
      } else {
        clearTimers();
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    startScheduler();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      clearTimers();
    };
  }, [isActive]);

  return (
    <div
      data-tiles-active={isActive ? "true" : undefined}
      className="px-5 pt-1 pb-6"
    >
      <nav
        aria-label="weekly workout tiles"
        className="grid grid-cols-2 gap-2.5"
      >
        {DAYS.map((day, idx) => {
          const isCurrentDay = day.id === currentDay;
          const stats = statsByDay[day.id];
          const total = stats.names.length;
          const completed = stats.completedCount;
          const allDone = total > 0 && completed === total;
          const isEmpty = total === 0;
          const turnCount = turns[day.id];
          const preview = backText[day.id];

          const faceColorClass = isEmpty
            ? "bg-[var(--metro-chrome)] text-[var(--metro-fg-sub)]"
            : allDone
              ? "bg-[var(--metro-accent-muted)] text-[var(--metro-accent-fg)]"
              : "bg-[var(--metro-accent)] text-[var(--metro-accent-fg)]";

          const counterText =
            completed > 0 && !allDone ? `${completed}/${total}` : `${total}`;

          return (
            <div
              key={day.id}
              style={{ "--metro-i": idx } as CSSProperties}
              className="metro-item metro-live-scene aspect-square"
            >
              <button
                type="button"
                onClick={() => onSelectDay(day.id)}
                aria-label={`${day.label}, ${total} workouts`}
                className="metro-live-button relative block h-full w-full text-left"
              >
                <div
                  style={{ "--flip-turn": turnCount } as CSSProperties}
                  className="metro-live-card"
                >
                  <div
                    className={`metro-live-face metro-live-face-front flex flex-col justify-between p-3.5 ${faceColorClass}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1">
                        {isCurrentDay && !isEmpty && (
                          <span className="block line-clamp-3 text-[1rem] font-light leading-[1.2] tracking-[-0.01em] tabular-nums">
                            {allDone
                              ? "all done"
                              : (stats.nextIncomplete ?? stats.names[0])}
                          </span>
                        )}
                      </div>

                      {!isEmpty && (
                        <span className="shrink-0 text-[1.5rem] font-light leading-none tabular-nums">
                          {allDone ? (
                            <svg
                              aria-hidden="true"
                              viewBox="0 0 20 20"
                              fill="none"
                              className="h-6 w-6"
                            >
                              <path
                                d="M4 10.5L8 14.5L16 6"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="square"
                              />
                            </svg>
                          ) : (
                            counterText
                          )}
                        </span>
                      )}
                    </div>

                    <span className="text-[0.875rem] font-normal lowercase leading-none">
                      {day.label}
                    </span>
                  </div>

                  <div
                    aria-hidden="true"
                    className={`metro-live-face metro-live-face-back flex flex-col justify-between p-3.5 ${faceColorClass}`}
                  >
                    <span className="line-clamp-3 break-words text-[1rem] font-light leading-[1.2] tracking-[-0.01em] tabular-nums">
                      {preview}
                    </span>
                    <span className="text-[0.875rem] font-normal lowercase leading-none opacity-85">
                      {day.label}
                    </span>
                  </div>
                </div>
              </button>
            </div>
          );
        })}
      </nav>
    </div>
  );
}
