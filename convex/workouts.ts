import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import {
  internalMutation,
  type MutationCtx,
  mutation,
  query,
} from "./_generated/server";
import schema, { dayValidator, userValidator } from "./schema";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const SRI_LANKA_OFFSET_MS = (5 * 60 + 30) * 60 * 1000;
const USERS = ["akash", "achini"] as const;
const ORDERED_DAYS = [
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

interface CycleStateSnapshot {
  lastScheduledDay: Doc<"workouts">["day"] | undefined;
  cycleResetDate: string | undefined;
}

function isValidDateKey(dateKey: string | undefined): dateKey is string {
  return typeof dateKey === "string" && DATE_KEY_PATTERN.test(dateKey);
}

function getSriLankaDateKey(timestampMs: number): string {
  const shifted = new Date(timestampMs + SRI_LANKA_OFFSET_MS);
  const year = shifted.getUTCFullYear();
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getCycleResetDateKey(completionDateKey: string): string {
  const [year, month, day] = completionDateKey.split("-").map(Number);
  const nextDay = new Date(Date.UTC(year, month - 1, day + 1));
  if (nextDay.getUTCDay() === 0) {
    nextDay.setUTCDate(nextDay.getUTCDate() + 1);
  }
  const nextYear = nextDay.getUTCFullYear();
  const nextMonth = String(nextDay.getUTCMonth() + 1).padStart(2, "0");
  const nextDate = String(nextDay.getUTCDate()).padStart(2, "0");
  return `${nextYear}-${nextMonth}-${nextDate}`;
}

function computeCycleResetDateForDay(
  dayWorkouts: readonly Pick<Doc<"workouts">, "name" | "lastCompletedDate">[],
): string | undefined {
  let latestCompletionDate: string | null = null;
  for (const workout of dayWorkouts) {
    if (!workout.name.trim() || !isValidDateKey(workout.lastCompletedDate)) {
      continue;
    }
    if (
      latestCompletionDate === null ||
      workout.lastCompletedDate > latestCompletionDate
    ) {
      latestCompletionDate = workout.lastCompletedDate;
    }
  }
  return latestCompletionDate
    ? getCycleResetDateKey(latestCompletionDate)
    : undefined;
}

function computeCycleState(
  workouts: readonly Pick<
    Doc<"workouts">,
    "day" | "name" | "lastCompletedDate"
  >[],
): CycleStateSnapshot {
  const grouped: Record<
    Doc<"workouts">["day"],
    Pick<Doc<"workouts">, "day" | "name" | "lastCompletedDate">[]
  > = {
    monday: [],
    tuesday: [],
    wednesday: [],
    thursday: [],
    friday: [],
    saturday: [],
  };

  for (const workout of workouts) {
    if (workout.name.trim()) {
      grouped[workout.day].push(workout);
    }
  }

  let lastScheduledDay: Doc<"workouts">["day"] | undefined;
  for (const day of ORDERED_DAYS) {
    if (grouped[day].length > 0) {
      lastScheduledDay = day;
    }
  }

  if (!lastScheduledDay) {
    return { lastScheduledDay: undefined, cycleResetDate: undefined };
  }

  return {
    lastScheduledDay,
    cycleResetDate: computeCycleResetDateForDay(grouped[lastScheduledDay]),
  };
}

async function getUserCycleState(
  ctx: MutationCtx,
  user: Doc<"workouts">["user"],
): Promise<Doc<"cycleStates"> | null> {
  return await ctx.db
    .query("cycleStates")
    .withIndex("by_user", (q) => q.eq("user", user))
    .unique();
}

async function writeCycleState(
  ctx: MutationCtx,
  user: Doc<"workouts">["user"],
  existingState: Doc<"cycleStates"> | null,
  nextState: CycleStateSnapshot,
): Promise<void> {
  if (existingState) {
    if (
      existingState.lastScheduledDay === nextState.lastScheduledDay &&
      existingState.cycleResetDate === nextState.cycleResetDate
    ) {
      return;
    }
    await ctx.db.patch("cycleStates", existingState._id, {
      lastScheduledDay: nextState.lastScheduledDay,
      cycleResetDate: nextState.cycleResetDate,
    });
    return;
  }

  await ctx.db.insert("cycleStates", {
    user,
    lastScheduledDay: nextState.lastScheduledDay,
    cycleResetDate: nextState.cycleResetDate,
  });
}

async function syncUserCycleState(
  ctx: MutationCtx,
  user: Doc<"workouts">["user"],
  existingState: Doc<"cycleStates"> | null,
): Promise<void> {
  const userWorkouts = await ctx.db
    .query("workouts")
    .withIndex("by_user_and_day_and_order", (q) => q.eq("user", user))
    .take(200);
  await writeCycleState(
    ctx,
    user,
    existingState,
    computeCycleState(userWorkouts),
  );
}

async function clearUserCycleIfRolledOver(
  ctx: MutationCtx,
  user: Doc<"workouts">["user"],
  todayKey: string,
): Promise<Doc<"cycleStates"> | null> {
  const cycleState = await getUserCycleState(ctx, user);

  if (cycleState !== null) {
    if (
      !isValidDateKey(todayKey) ||
      !isValidDateKey(cycleState.cycleResetDate) ||
      todayKey < cycleState.cycleResetDate
    ) {
      return cycleState;
    }

    const userWorkouts = await ctx.db
      .query("workouts")
      .withIndex("by_user_and_day_and_order", (q) => q.eq("user", user))
      .take(200);

    for (const workout of userWorkouts) {
      if (workout.lastCompletedDate !== undefined) {
        await ctx.db.patch("workouts", workout._id, {
          lastCompletedDate: undefined,
        });
      }
    }

    const nextState: CycleStateSnapshot = {
      lastScheduledDay: computeCycleState(userWorkouts).lastScheduledDay,
      cycleResetDate: undefined,
    };
    await writeCycleState(ctx, user, cycleState, nextState);
    return {
      ...cycleState,
      lastScheduledDay: nextState.lastScheduledDay,
      cycleResetDate: nextState.cycleResetDate,
    };
  }

  const userWorkouts = await ctx.db
    .query("workouts")
    .withIndex("by_user_and_day_and_order", (q) => q.eq("user", user))
    .take(200);
  const computed = computeCycleState(userWorkouts);
  const shouldRollOver =
    isValidDateKey(todayKey) &&
    isValidDateKey(computed.cycleResetDate) &&
    todayKey >= computed.cycleResetDate;

  if (shouldRollOver) {
    for (const workout of userWorkouts) {
      if (workout.lastCompletedDate !== undefined) {
        await ctx.db.patch("workouts", workout._id, {
          lastCompletedDate: undefined,
        });
      }
    }
  }

  const finalResetDate = shouldRollOver ? undefined : computed.cycleResetDate;
  const insertedId = await ctx.db.insert("cycleStates", {
    user,
    lastScheduledDay: computed.lastScheduledDay,
    cycleResetDate: finalResetDate,
  });

  return await ctx.db.get("cycleStates", insertedId);
}

export const listByUser = query({
  args: {
    user: userValidator,
  },
  returns: v.array(schema.doc("workouts")),
  handler: async (ctx, args) => {
    return await ctx.db
      .query("workouts")
      .withIndex("by_user_and_day_and_order", (q) => q.eq("user", args.user))
      .take(200);
  },
});

export const upsertWorkoutSlot = mutation({
  args: {
    user: userValidator,
    day: dayValidator,
    slot: v.number(),
    name: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existingInSlot = await ctx.db
      .query("workouts")
      .withIndex("by_user_and_day_and_order", (q) =>
        q.eq("user", args.user).eq("day", args.day).eq("order", args.slot),
      )
      .take(10);

    const trimmed = args.name.trim();

    if (!trimmed) {
      if (existingInSlot.length === 0) {
        return null;
      }
      for (const doc of existingInSlot) {
        await ctx.db.delete("workouts", doc._id);
      }
      const existingState = await getUserCycleState(ctx, args.user);
      await syncUserCycleState(ctx, args.user, existingState);
      return null;
    }

    if (existingInSlot.length > 0) {
      const [primary, ...duplicates] = existingInSlot;
      const wasEmpty = !primary.name.trim();
      await ctx.db.patch("workouts", primary._id, { name: trimmed });
      for (const dup of duplicates) {
        await ctx.db.delete("workouts", dup._id);
      }
      const existingState = await getUserCycleState(ctx, args.user);
      if (existingState === null || wasEmpty || duplicates.length > 0) {
        await syncUserCycleState(ctx, args.user, existingState);
      }
    } else {
      const cycleState = await clearUserCycleIfRolledOver(
        ctx,
        args.user,
        getSriLankaDateKey(Date.now()),
      );
      await ctx.db.insert("workouts", {
        user: args.user,
        day: args.day,
        name: trimmed,
        notes: "",
        order: args.slot,
      });
      await syncUserCycleState(ctx, args.user, cycleState);
    }

    return null;
  },
});

export const updateNotes = mutation({
  args: {
    id: v.id("workouts"),
    notes: v.string(),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    const existing = await ctx.db.get("workouts", args.id);
    if (!existing) {
      return null;
    }
    await ctx.db.patch("workouts", args.id, {
      notes: args.notes,
    });
    return null;
  },
});

export const setCompleted = mutation({
  args: {
    id: v.id("workouts"),
    completedDate: v.optional(v.string()),
  },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (
      args.completedDate !== undefined &&
      !DATE_KEY_PATTERN.test(args.completedDate)
    ) {
      throw new Error("Invalid completedDate format");
    }

    const existing = await ctx.db.get("workouts", args.id);
    if (!existing) {
      return null;
    }

    const cycleState = await getUserCycleState(ctx, existing.user);

    if (
      cycleState === null ||
      (args.completedDate !== undefined &&
        isValidDateKey(cycleState.cycleResetDate) &&
        args.completedDate >= cycleState.cycleResetDate)
    ) {
      const userWorkouts = await ctx.db
        .query("workouts")
        .withIndex("by_user_and_day_and_order", (q) =>
          q.eq("user", existing.user),
        )
        .take(200);

      const preState =
        cycleState === null ? computeCycleState(userWorkouts) : cycleState;
      const shouldRollOver =
        args.completedDate !== undefined &&
        isValidDateKey(preState.cycleResetDate) &&
        args.completedDate >= preState.cycleResetDate;

      if (shouldRollOver) {
        for (const workout of userWorkouts) {
          if (
            workout._id !== args.id &&
            workout.lastCompletedDate !== undefined
          ) {
            await ctx.db.patch("workouts", workout._id, {
              lastCompletedDate: undefined,
            });
          }
        }
      }

      await ctx.db.patch("workouts", args.id, {
        lastCompletedDate: args.completedDate,
      });

      const updatedWorkouts = userWorkouts.map((workout) => {
        if (workout._id === args.id) {
          return { ...workout, lastCompletedDate: args.completedDate };
        }
        if (shouldRollOver && workout.lastCompletedDate !== undefined) {
          return { ...workout, lastCompletedDate: undefined };
        }
        return workout;
      });

      await writeCycleState(
        ctx,
        existing.user,
        cycleState,
        computeCycleState(updatedWorkouts),
      );
      return null;
    }

    await ctx.db.patch("workouts", args.id, {
      lastCompletedDate: args.completedDate,
    });

    if (existing.day !== cycleState.lastScheduledDay || !existing.name.trim()) {
      return null;
    }

    if (args.completedDate !== undefined) {
      const candidateResetDate = getCycleResetDateKey(args.completedDate);
      if (
        !isValidDateKey(cycleState.cycleResetDate) ||
        candidateResetDate > cycleState.cycleResetDate
      ) {
        await ctx.db.patch("cycleStates", cycleState._id, {
          cycleResetDate: candidateResetDate,
        });
        return null;
      }

      if (
        isValidDateKey(existing.lastCompletedDate) &&
        args.completedDate < existing.lastCompletedDate
      ) {
        const lastDayWorkouts = await ctx.db
          .query("workouts")
          .withIndex("by_user_and_day_and_order", (q) =>
            q.eq("user", existing.user).eq("day", existing.day),
          )
          .take(50);
        const nextResetDate = computeCycleResetDateForDay(lastDayWorkouts);
        if (nextResetDate !== cycleState.cycleResetDate) {
          await ctx.db.patch("cycleStates", cycleState._id, {
            cycleResetDate: nextResetDate,
          });
        }
      }
      return null;
    }

    if (existing.lastCompletedDate === undefined) {
      return null;
    }

    const lastDayWorkouts = await ctx.db
      .query("workouts")
      .withIndex("by_user_and_day_and_order", (q) =>
        q.eq("user", existing.user).eq("day", existing.day),
      )
      .take(50);
    const nextResetDate = computeCycleResetDateForDay(lastDayWorkouts);
    if (nextResetDate !== cycleState.cycleResetDate) {
      await ctx.db.patch("cycleStates", cycleState._id, {
        cycleResetDate: nextResetDate,
      });
    }

    return null;
  },
});

export const clearCompletedCycles = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const todayKey = getSriLankaDateKey(Date.now());
    for (const user of USERS) {
      await clearUserCycleIfRolledOver(ctx, user, todayKey);
    }
    return null;
  },
});
