import { publicRoute } from "@/server/route";
import { db } from "@/server/db";

export const GET = publicRoute(async () => {
  await db.$queryRaw`SELECT 1`;
  return { status: "ok" };
});
