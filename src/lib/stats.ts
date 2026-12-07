import { eq, sql } from "drizzle-orm";
import { db } from "@/db";
import { userStats } from "@/db/schema";
import { indiaDay } from "@/lib/day";

export async function recordStatsEvent(
  userId: string,
  type: "command" | "session" | "demo",
): Promise<void> {
  const [stats] = await db
    .select()
    .from(userStats)
    .where(eq(userStats.userId, userId))
    .limit(1);

  if (!stats) {
    return;
  }

  const now = new Date();
  let streakDays = stats.streakDays;

  if (stats.lastActiveDate) {
    const gap = indiaDay(now) - indiaDay(stats.lastActiveDate);
    if (gap === 0) {
      // same day, keep streak
    } else if (gap === 1) {
      streakDays += 1;
    } else {
      streakDays = 1;
    }
  } else {
    streakDays = 1;
  }

  await db
    .update(userStats)
    .set({
      // Added in the database, so requests that overlap are all counted
      commandCount: sql`${userStats.commandCount} + ${type === "command" ? 1 : 0}`,
      sessionCount: sql`${userStats.sessionCount} + ${type === "session" ? 1 : 0}`,
      streakDays,
      lastActiveDate: now,
    })
    .where(eq(userStats.userId, userId));
}
