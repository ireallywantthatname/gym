import { v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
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

function hasCycleRolledOver(
  workouts: readonly Pick<
    Doc<"workouts">,
    "day" | "name" | "lastCompletedDate"
  >[],
  todayKey: string,
): boolean {
  if (!isValidDateKey(todayKey)) {
    return false;
  }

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

  let lastScheduledWorkouts:
    | Pick<Doc<"workouts">, "day" | "name" | "lastCompletedDate">[]
    | null = null;

  for (const day of ORDERED_DAYS) {
    if (grouped[day].length > 0) {
      lastScheduledWorkouts = grouped[day];
    }
  }

  if (!lastScheduledWorkouts) {
    return false;
  }

  let latestCompletionDate: string | null = null;
  for (const workout of lastScheduledWorkouts) {
    if (!isValidDateKey(workout.lastCompletedDate)) {
      return false;
    }
    if (
      latestCompletionDate === null ||
      workout.lastCompletedDate > latestCompletionDate
    ) {
      latestCompletionDate = workout.lastCompletedDate;
    }
  }

  if (!latestCompletionDate) {
    return false;
  }

  return todayKey >= getCycleResetDateKey(latestCompletionDate);
}

async function clearUserCycleIfRolledOver(
  ctx: MutationCtx,
  user: Doc<"workouts">["user"],
  todayKey: string,
  excludeWorkoutId?: Id<"workouts">,
): Promise<void> {
  const userWorkouts = await ctx.db
    .query("workouts")
    .withIndex("by_user", (q) => q.eq("user", user))
    .take(200);

  if (!hasCycleRolledOver(userWorkouts, todayKey)) {
    return;
  }

  for (const workout of userWorkouts) {
    if (
      workout._id !== excludeWorkoutId &&
      workout.lastCompletedDate !== undefined
    ) {
      await ctx.db.patch("workouts", workout._id, {
        lastCompletedDate: undefined,
      });
    }
  }
}

export const listByUser = query({
  args: {
    user: userValidator,
  },
  returns: v.array(schema.doc("workouts")),
  handler: async (ctx, args) => {
    const items = await ctx.db
      .query("workouts")
      .withIndex("by_user", (q) => q.eq("user", args.user))
      .take(200);

    return items.sort((a, b) => {
      if (a.day !== b.day) {
        return a.day.localeCompare(b.day);
      }
      if (a.order !== b.order) {
        return a.order - b.order;
      }
      return a._creationTime - b._creationTime;
    });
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
      for (const doc of existingInSlot) {
        await ctx.db.delete("workouts", doc._id);
      }
      return null;
    }

    if (existingInSlot.length > 0) {
      const [primary, ...duplicates] = existingInSlot;
      await ctx.db.patch("workouts", primary._id, { name: trimmed });
      for (const dup of duplicates) {
        await ctx.db.delete("workouts", dup._id);
      }
    } else {
      await clearUserCycleIfRolledOver(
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
    if (args.completedDate !== undefined) {
      await clearUserCycleIfRolledOver(
        ctx,
        existing.user,
        args.completedDate,
        args.id,
      );
    }
    await ctx.db.patch("workouts", args.id, {
      lastCompletedDate: args.completedDate,
    });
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
