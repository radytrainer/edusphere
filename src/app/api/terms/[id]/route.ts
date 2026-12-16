import { body, route } from "@/server/route";
import { termSchema } from "@/lib/schemas";
import { deleteReference, saveTerm } from "@/server/services/academics";

export const PUT = route("academics.manage", async ({ req, params, user }) => saveTerm(params.id, await body(req, termSchema), user));
export const DELETE = route("academics.manage", ({ params, user }) => deleteReference("term", params.id, user));
