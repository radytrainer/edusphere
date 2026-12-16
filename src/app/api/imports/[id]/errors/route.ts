import { route } from "@/server/route";
import { download } from "@/server/services/exporter";
import { importErrorReport } from "@/server/services/importer";

export const GET = route("data.import", async ({ params, user }) => {
  const { buffer, name } = await importErrorReport(params.id, user);
  return download(buffer, "xlsx", name.replace(/\.xlsx$/, ""));
});
