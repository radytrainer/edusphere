import { body, route } from "@/server/route";
import { changePasswordSchema } from "@/lib/schemas";
import { changePassword } from "@/server/services/admin";

export const POST = route(null, async ({ req, user }) => changePassword(await body(req, changePasswordSchema), user), { allowPasswordChange: true });
