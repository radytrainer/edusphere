import { route } from "@/server/route";
import { parseFilters } from "@/lib/filters";
import { isReportKey } from "@/lib/reports";
import { assertCan } from "@/server/auth";
import { badRequest, notFound } from "@/server/errors";
import { exportReport, isFormat } from "@/server/services/exporter";
import { runReport } from "@/server/services/reports";

export const GET = route("reports.view", async ({ params, search, user }) => {
  if (!isReportKey(params.key)) throw notFound("Report");
  const filters = parseFilters(search), groupBy = search.get("groupBy"), format = search.get("format");
  if (!format) return runReport(params.key, groupBy, filters, user);
  assertCan(user, "data.export");
  if (!isFormat(format)) throw badRequest("Choose xlsx, csv or pdf");
  return exportReport(params.key, groupBy, filters, format, user);
});
