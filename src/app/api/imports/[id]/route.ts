import { route } from "@/server/route";
import { deleteImport } from "@/server/services/importer";

export const DELETE = route("data.import", ({ params, user }) => deleteImport(params.id, user));
