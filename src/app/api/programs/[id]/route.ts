import { body, route } from "@/server/route";
import { programSchema } from "@/lib/schemas";
import { updateProgram } from "@/server/services/academics";

export const PUT = route("programs.manage", async ({ req, params, user }) => updateProgram(params.id, await body(req, programSchema), user));
