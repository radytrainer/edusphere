import { body, route } from "@/server/route";
import { gradingSchema } from "@/lib/schemas";
import { saveScheme } from "@/server/services/academics";

export const PUT = route("academics.manage", async ({ req, params, user }) => saveScheme(params.id, await body(req, gradingSchema), user));
