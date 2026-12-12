import { v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import schema, { dayValidator, userValidator } from "./schema";

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function getUtcWeekStartKey(timestampMs: number): string {
  const now = new Date(timestampMs);
  const utcDay = now.getUTCDay();
  const offsetFromMonday = utcDay === 0 ? -6 : 1 - utcDay;
  const monday = new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + offsetFromMonday,
    ),
  );
  const year = monday.getUTCFullYear();
  const month = String(monday.getUTCMonth() + 1).padStart(2, "0");
  const day = String(monday.getUTCDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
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
    await ctx.db.patch("workouts", args.id, {
      lastCompletedDate: args.completedDate,
    });
    return null;
  },
});

export const clearPreviousWeekCompletions = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const currentWeekStartKey = getUtcWeekStartKey(Date.now());
    for await (const workout of ctx.db.query("workouts")) {
      if (
        workout.lastCompletedDate !== undefined &&
        workout.lastCompletedDate < currentWeekStartKey
      ) {
        await ctx.db.patch("workouts", workout._id, {
          lastCompletedDate: undefined,
        });
      }
    }
    return null;
  },
});
