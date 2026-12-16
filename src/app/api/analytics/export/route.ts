import { route } from "@/server/route";
import { parseFilters } from "@/lib/filters";
import { assertCan } from "@/server/auth";
import { badRequest } from "@/server/errors";
import { exportDashboard, isFormat } from "@/server/services/exporter";

export const GET = route("dashboard.view", async ({ search, user }) => {
  assertCan(user, "data.export");
  const format = search.get("format");
  if (!isFormat(format)) throw badRequest("Choose xlsx, csv or pdf");
  return exportDashboard(parseFilters(search), format, user);
});
