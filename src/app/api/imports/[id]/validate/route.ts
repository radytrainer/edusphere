import { body, route } from "@/server/route";
import { z } from "zod";
import { validateImport } from "@/server/services/importer";

const schema = z.object({ generationId: z.uuid().nullable(), isHistorical: z.boolean(), mapping: z.record(z.string().regex(/^\d{1,3}$/), z.string()) });
export const POST = route("data.import", async ({ req, params, user }) => validateImport(params.id, await body(req, schema), user));
