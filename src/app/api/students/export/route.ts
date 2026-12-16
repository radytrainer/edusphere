import { route } from "@/server/route";
import { parseFilters } from "@/lib/filters";
import { badRequest } from "@/server/errors";
import { exportStudents, isFormat } from "@/server/services/exporter";

export const GET = route("data.export", async ({ search, user }) => {
  const format = search.get("format");
  if (!isFormat(format)) throw badRequest("Choose xlsx, csv or pdf");
  return exportStudents(parseFilters(search), format, search.get("sort"), user);
});
