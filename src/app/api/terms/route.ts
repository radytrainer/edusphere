import { body, route } from "@/server/route";
import { termSchema } from "@/lib/schemas";
import { saveTerm } from "@/server/services/academics";

export const POST = route("academics.manage", async ({ req, user }) => saveTerm(null, await body(req, termSchema), user));
