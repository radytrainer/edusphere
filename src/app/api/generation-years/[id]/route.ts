import { body, route } from "@/server/route";
import { generationYearSchema } from "@/lib/schemas";
import { setGenerationYear } from "@/server/services/academics";

export const PUT = route("generations.manage", async ({ req, params, user }) => setGenerationYear(params.id, (await body(req, generationYearSchema)).academicYearId, user));
