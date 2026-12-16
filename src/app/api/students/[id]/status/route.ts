import { body, route } from "@/server/route";
import { statusChangeSchema } from "@/lib/schemas";
import { changeStatus } from "@/server/services/students";

export const POST = route("students.edit", async ({ req, params, user }) => changeStatus(params.id, await body(req, statusChangeSchema), user));
