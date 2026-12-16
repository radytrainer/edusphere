import { body, route } from "@/server/route";
import { userUpdateSchema } from "@/lib/schemas";
import { updateUser } from "@/server/services/admin";

export const PUT = route("users.manage", async ({ req, params, user }) => updateUser(params.id, await body(req, userUpdateSchema), user));
