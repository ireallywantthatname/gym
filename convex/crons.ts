import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

crons.cron(
  "clear previous week workout completions",
  "0 0 * * 2",
  internal.workouts.clearPreviousWeekCompletions,
  {},
);

export default crons;
