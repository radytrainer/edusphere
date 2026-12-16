import { body, route } from "@/server/route";
import { offeringSchema } from "@/lib/schemas";
import { deleteOffering, saveOffering } from "@/server/services/academics";

export const PUT = route("academics.manage", async ({ req, params, user }) => saveOffering(params.id, await body(req, offeringSchema), user));
export const DELETE = route("academics.manage", ({ params, user }) => deleteOffering(params.id, user));
