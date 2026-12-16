import { body, route } from "@/server/route";
import { roleSchema } from "@/lib/schemas";
import { deleteRole, saveRole } from "@/server/services/admin";

export const PUT = route("users.manage", async ({ req, params, user }) => saveRole(params.id, await body(req, roleSchema), user));
export const DELETE = route("users.manage", ({ params, user }) => deleteRole(params.id, user));
