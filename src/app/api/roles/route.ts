import { body, route } from "@/server/route";
import { roleSchema } from "@/lib/schemas";
import { listRoles, saveRole } from "@/server/services/admin";

export const GET = route("users.manage", () => listRoles());
export const POST = route("users.manage", async ({ req, user }) => saveRole(null, await body(req, roleSchema), user));
