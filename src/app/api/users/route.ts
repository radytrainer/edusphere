import { body, route } from "@/server/route";
import { userCreateSchema } from "@/lib/schemas";
import { createUser, listUsers } from "@/server/services/admin";

export const GET = route("users.manage", () => listUsers());
export const POST = route("users.manage", async ({ req, user }) => createUser(await body(req, userCreateSchema), user));
