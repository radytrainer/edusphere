import { db } from "./db";
import { AppError } from "./errors";

/** Fixed-window counter in PostgreSQL, so limits hold across several app instances. */
export async function rateLimit(key: string, limit: number, windowSeconds: number) {
  const resetAt = new Date(Date.now() + windowSeconds * 1000);
  const [row] = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO rate_limits (key, count, reset_at) VALUES (${key}, 1, ${resetAt})
    ON CONFLICT (key) DO UPDATE SET
      count = CASE WHEN rate_limits.reset_at < ${new Date()} THEN 1 ELSE rate_limits.count + 1 END,
      reset_at = CASE WHEN rate_limits.reset_at < ${new Date()} THEN EXCLUDED.reset_at ELSE rate_limits.reset_at END
    RETURNING count`;
  if (row.count > limit) throw new AppError(429, "Too many attempts. Please wait a few minutes and try again.");
}
export const clearRateLimit = (key: string) => db.rateLimit.deleteMany({ where: { key } });
