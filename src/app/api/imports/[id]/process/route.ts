import { route } from "@/server/route";
import { processImport } from "@/server/services/importer";

export const POST = route("data.import", ({ params, user }) => processImport(params.id, user));
